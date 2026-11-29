"""Perfil do usuario autenticado; identidade fornecida pelo JWT authorizer."""
import base64
import binascii
import json
import os
import re
import uuid
from datetime import datetime, timezone

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

TABLE = os.environ.get("PROFILE_TABLE", "clara-message-2026.2")
BUCKET = os.environ.get("PROFILE_BUCKET", "clara-profile-2026.2")
table = boto3.resource("dynamodb").Table(TABLE)
# O nome exigido possui ponto: path-style evita incompatibilidade TLS.
s3 = boto3.client("s3", config=Config(signature_version="s3v4", s3={"addressing_style": "path"}))
MAX_PHOTO = 2 * 1024 * 1024
FIELDS = {"displayName": 120, "email": 254, "course": 120, "campus": 80, "bio": 500}


def reply(status, data):
    return {"statusCode": status, "headers": {"Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store"}, "body": json.dumps(data, ensure_ascii=False)}


def public_profile(item):
    result = {field: item.get(field, "") for field in FIELDS}
    result.update(userId=item["userId"], updatedAt=item.get("updatedAt"), version=int(item.get("version", 0)))
    if item.get("photoKey"):
        result["photoUrl"] = s3.generate_presigned_url("get_object", Params={"Bucket": BUCKET, "Key": item["photoKey"]}, ExpiresIn=300)
    return result


def photo_bytes(photo):
    if not isinstance(photo, dict) or not isinstance(photo.get("base64"), str):
        raise ValueError("Envie uma foto JPEG, PNG ou WebP.")
    encoded = photo["base64"]
    if len(encoded) > ((MAX_PHOTO + 2) // 3) * 4:
        raise ValueError("A foto deve ter no máximo 2 MB.")
    try:
        data = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise ValueError("O conteúdo da foto é inválido.") from None
    kind = photo.get("contentType")
    signatures = {"image/jpeg": data.startswith(b"\xff\xd8\xff"), "image/png": data.startswith(b"\x89PNG\r\n\x1a\n"), "image/webp": data[:4] == b"RIFF" and data[8:12] == b"WEBP"}
    if not data or len(data) > MAX_PHOTO or not signatures.get(kind):
        raise ValueError("Selecione uma foto JPEG, PNG ou WebP válida de até 2 MB.")
    return data, kind, {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[kind]


def lambda_handler(event, context):
    claims = event.get("requestContext", {}).get("authorizer", {}).get("jwt", {}).get("claims", {})
    subject = claims.get("sub", "")
    if claims.get("token_use") != "access" or not re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", subject):
        return reply(401, {"message": "Entre com Cognito para acessar seu perfil."})
    method = event.get("requestContext", {}).get("http", {}).get("method")
    try:
        if method == "GET":
            item = table.get_item(Key={"userId": subject}, ConsistentRead=True).get("Item", {"userId": subject})
            return reply(200, public_profile(item))
        if method != "PUT":
            return reply(405, {"message": "Método não permitido."})
        raw = event.get("body", "")
        if event.get("isBase64Encoded"):
            raw = base64.b64decode(raw, validate=True).decode("utf-8")
        if len(raw) > 2900000:
            return reply(413, {"message": "A foto deve ter no máximo 2 MB."})
        body = json.loads(raw)
        if not isinstance(body, dict):
            raise ValueError("Envie um objeto JSON com os dados do perfil.")
        values = {}
        for field, limit in FIELDS.items():
            value = body.get(field, "")
            if not isinstance(value, str) or len(value) > limit:
                raise ValueError(f"Campo {field} inválido (máximo {limit} caracteres).")
            values[field] = value.strip()
        if not values["displayName"]:
            raise ValueError("Informe seu nome.")
        if values["email"] and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", values["email"]):
            raise ValueError("Informe um e-mail válido.")
        version = body.get("version", 0)
        if type(version) is not int or version < 0:
            raise ValueError("Versão do perfil inválida. Atualize a página.")
        photo = photo_bytes(body["photo"]) if body.get("photo") is not None else None
        names = {"#v": "version"}
        attributes = {":version": version + 1, ":previous": version, ":now": datetime.now(timezone.utc).isoformat()}
        updates = ["#v = :version", "updatedAt = :now"]
        for field, value in values.items():
            names["#" + field] = field
            attributes[":" + field] = value
            updates.append(f"#{field} = :{field}")
        photo_key = None
        if photo:
            data, content_type, extension = photo
            photo_key = f"profiles/{subject}/{uuid.uuid4()}.{extension}"
            s3.put_object(Bucket=BUCKET, Key=photo_key, Body=data, ContentType=content_type, ServerSideEncryption="AES256", CacheControl="private, max-age=300")
            attributes[":photo"] = photo_key
            updates.append("photoKey = :photo")
        try:
            result = table.update_item(Key={"userId": subject}, UpdateExpression="SET " + ", ".join(updates), ExpressionAttributeNames=names, ExpressionAttributeValues=attributes, ConditionExpression="attribute_not_exists(#v) OR #v = :previous" if version == 0 else "#v = :previous", ReturnValues="ALL_NEW")
        except Exception:
            if photo_key:
                try:
                    s3.delete_object(Bucket=BUCKET, Key=photo_key)
                except Exception:
                    print(json.dumps({"event": "orphan_photo_cleanup_failed", "requestId": getattr(context, "aws_request_id", None)}))
            raise
        print(json.dumps({"event": "profile_updated", "requestId": getattr(context, "aws_request_id", None), "photoChanged": photo is not None}))
        return reply(200, public_profile(result["Attributes"]))
    except (ValueError, TypeError, UnicodeError, binascii.Error) as exc:
        return reply(400, {"message": str(exc) if isinstance(exc, ValueError) and not isinstance(exc, json.JSONDecodeError) else "Dados de perfil inválidos."})
    except ClientError as exc:
        if exc.response.get("Error", {}).get("Code") == "ConditionalCheckFailedException":
            return reply(409, {"message": "O perfil foi alterado em outra aba. Recarregue antes de salvar."})
        print(json.dumps({"event": "profile_storage_error", "requestId": getattr(context, "aws_request_id", None), "code": exc.response.get("Error", {}).get("Code")}))
        return reply(503, {"message": "Não foi possível salvar ou consultar o perfil. Tente novamente."})
