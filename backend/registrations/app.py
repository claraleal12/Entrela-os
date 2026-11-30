"""API de inscrições demonstrativas persistidas em DynamoDB, autenticada por Cognito.

GET /registrations: lista IDs inscritos do usuário autenticado.
PUT /registrations: define o estado de inscrição em um evento ilustrativo.
A lista de eventos é ilustrativa. Não confirma vagas ou inscrições oficiais na UFERSA.
"""
import json
import os
import re
from datetime import datetime, timezone

import boto3
from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

TABLE_NAME = os.environ["REGISTRATIONS_TABLE"]
TABLE = boto3.resource("dynamodb").Table(TABLE_NAME)

# O catálogo da versão acadêmica do Entrelaços está em frontend/app.js.
CATALOG = {
    1: "Inteligência artificial: do conceito à prática",
    2: "Semana de ciência e inovação no Semiárido",
    3: "Encontro de arte e cultura da comunidade",
    4: "Oficina de desenvolvimento web e nuvem",
    5: "Extensão e sustentabilidade: caminhos possíveis",
    6: "Carreira e propósito: seu próximo passo",
}


def reply(status, obj):
    return {
        "statusCode": status,
        "headers": {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
        },
        "body": json.dumps(obj, ensure_ascii=False),
    }


def lambda_handler(event, context):
    claims = (event.get("requestContext") or {}).get("authorizer", {}).get("jwt", {}).get("claims", {})
    user_id = str(claims.get("sub", ""))
    if claims.get("token_use") != "access" or not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", user_id):
        return reply(401, {"message": "Entre com o Cognito para acessar suas inscrições."})

    method = (event.get("requestContext") or {}).get("http", {}).get("method")
    try:
        if method == "GET":
            result = TABLE.query(KeyConditionExpression=Key("userId").eq(user_id))
            enrolled = {int(item["eventId"]) for item in result.get("Items", []) if item.get("eventId", "").isdigit()}
            # Atualmente o catálogo contém 6 eventos; consultar páginas adicionais se houver.
            while "LastEvaluatedKey" in result:
                result = TABLE.query(KeyConditionExpression=Key("userId").eq(user_id), ExclusiveStartKey=result["LastEvaluatedKey"])
                enrolled.update(int(item["eventId"]) for item in result.get("Items", []) if item.get("eventId", "").isdigit())
            return reply(200, {"eventIds": sorted(enrolled), "illustrativeEvents": True})

        if method != "PUT":
            return reply(405, {"message": "Método não permitido."})
        if event.get("isBase64Encoded"):
            return reply(400, {"message": "Formato de envio não suportado."})
        raw = event.get("body") or ""
        if not isinstance(raw, str) or len(raw) > 1000:
            return reply(400, {"message": "Requisição inválida."})
        try:
            body = json.loads(raw)
        except (json.JSONDecodeError, TypeError):
            return reply(400, {"message": "Envie um JSON válido."})
        if not isinstance(body, dict):
            return reply(400, {"message": "Envie um objeto JSON."})

        event_id = body.get("eventId")
        registered = body.get("registered")
        if type(event_id) is not int or event_id not in CATALOG or type(registered) is not bool:
            return reply(400, {"message": "Informe um evento válido e o estado de inscrição."})

        key = {"userId": user_id, "eventId": str(event_id)}
        if registered:
            # Idempotência: clicar novamente não duplica a inscrição.
            try:
                TABLE.put_item(
                    Item={**key, "eventTitle": CATALOG[event_id], "createdAt": datetime.now(timezone.utc).isoformat()},
                    ConditionExpression="attribute_not_exists(userId)",
                )
            except ClientError as exc:
                if exc.response.get("Error", {}).get("Code") != "ConditionalCheckFailedException":
                    raise
        else:
            TABLE.delete_item(Key=key)
        return reply(200, {"eventId": event_id, "registered": registered, "illustrativeEvents": True})
    except ClientError:
        return reply(503, {"message": "Não foi possível acessar suas inscrições. Tente novamente."})
    except Exception:
        return reply(500, {"message": "Erro ao processar a inscrição."})
