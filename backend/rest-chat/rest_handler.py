import json
import re

from handler import _responder_original


def resposta_http(status, dados):
    return {
        "statusCode": status,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(dados, ensure_ascii=False)
    }


def lambda_handler(event, context):
    # Identidade validada pelo autorizador Cognito
    claims = (
        event.get("requestContext", {})
        .get("authorizer", {})
        .get("claims", {})
    )
    subject = str(claims.get("sub", ""))

    if not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", subject):
        return resposta_http(401, {"message": "Nao autorizado"})

    try:
        if event.get("isBase64Encoded"):
            return resposta_http(400, {"message": "Formato nao suportado"})

        dados = json.loads(event.get("body") or "{}")

        if not isinstance(dados, dict):
            return resposta_http(400, {"message": "JSON invalido"})

        mensagem = dados.get("message")

        if not isinstance(mensagem, str) or not 1 <= len(mensagem.strip()) <= 4000:
            return resposta_http(400, {"message": "Mensagem invalida"})

        resultado = _responder_original({
            "subject": subject,
            "message": mensagem
        }, context)

        return resposta_http(200, resultado)

    except (ValueError, TypeError, json.JSONDecodeError):
        return resposta_http(400, {"message": "Requisicao invalida"})
    except Exception:
        return resposta_http(500, {"message": "Erro ao processar mensagem"})
