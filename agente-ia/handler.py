
import os
import re
import json
import boto3

from strands import Agent, tool
from strands.models.gemini import GeminiModel
from strands.session import S3SessionManager

from relogio_brasil import resposta_hora_brasilia


BUCKET = "clara-profile-2026.2"
SEGREDO = "entrelacos/clara/gemini"


@tool
def consultar_hora_brasilia() -> str:
    """Consulta a hora atual de Brasília usando NTP.br."""
    return resposta_hora_brasilia()


def obter_chave_gemini():
    cliente = boto3.client(
        "secretsmanager",
        region_name="us-east-1"
    )

    segredo = cliente.get_secret_value(
        SecretId=SEGREDO
    )["SecretString"]

    try:
        dados = json.loads(segredo)
    except json.JSONDecodeError:
        dados = segredo

    if isinstance(dados, dict):
        chave = (
            dados.get("GEMINI_API_KEY")
            or dados.get("api_key")
            or dados.get("apiKey")
            or dados.get("key")
        )
    else:
        chave = dados

    if not chave:
        raise ValueError("Chave Gemini não encontrada")

    return chave


def handler(event, context):
    subject = str(event.get("subject", ""))
    mensagem = str(event.get("message", "")).strip()

    if not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", subject):
        raise ValueError("Identificador de usuário inválido")

    if not mensagem or len(mensagem) > 4000:
        raise ValueError("Mensagem inválida")

    # Memória persistente separada por usuário
    sessao = S3SessionManager(
        session_id=f"entrelacos-{subject}",
        bucket=BUCKET,
        prefix="strands/chat",
        region_name="us-east-1"
    )

    modelo = GeminiModel(
        client_args={"api_key": obter_chave_gemini()},
        model_id="gemini-3.1-flash-lite"
    )

    agente = Agent(
        model=modelo,
        session_manager=sessao,
        tools=[consultar_hora_brasilia],
        system_prompt=(
            "Você é o assistente Entrelaços da UFERSA. "
            "Responda em português, de forma clara e objetiva. "
            "Lembre informações anteriores do usuário. "
            "Não invente informações sobre eventos ou inscrições. "
            "Quando perguntarem a hora atual, consulte "
            "a ferramenta consultar_hora_brasilia."
        )
    )

    resposta = agente(mensagem)

    return {
        "answer": str(resposta)
    }


# WS_BRIDGE_VERSION_1
# Preserva a função original do agente.
_responder_original = handler


def handler(event, context):
    # Mantém os testes diretos da Lambda funcionando.
    if not event.get("connectionId"):
        return _responder_original(event, context)

    connection_id = event["connectionId"]
    request_id = event.get("requestId", "")

    endpoint = (
        "https://9yo3g0i735.execute-api."
        "us-east-1.amazonaws.com/prod"
    )

    try:
        resultado = _responder_original(event, context)

        mensagem = {
            "answer": resultado["answer"],
            "requestId": request_id
        }

    except Exception as erro:
        print("Erro no agente:", type(erro).__name__)

        mensagem = {
            "error": "Não foi possível consultar o assistente.",
            "requestId": request_id
        }

    # Evita ultrapassar o limite de tamanho da mensagem.
    if "answer" in mensagem:
        mensagem["answer"] = mensagem["answer"][:7000]

    cliente = boto3.client(
        "apigatewaymanagementapi",
        endpoint_url=endpoint
    )

    dados = json.dumps(
        mensagem,
        ensure_ascii=False
    ).encode("utf-8")

    try:
        cliente.post_to_connection(
            ConnectionId=connection_id,
            Data=dados
        )

        return {"enviado": True}

    except cliente.exceptions.GoneException:
        print("A conexão WebSocket já foi encerrada.")
        return {"enviado": False}

    except Exception as erro:
        print("Erro ao enviar resposta:", type(erro).__name__)
        return {"enviado": False}
