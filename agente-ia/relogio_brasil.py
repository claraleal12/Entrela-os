"""Consulta simplificada SNTP aos servidores do NTP.br e formata a hora de Brasília.

Referência visual: https://relogio.ntp.br/horacerta/glight.php
Servidores oficiais: https://ntp.br/conteudo/estrutura/

Esta implementação acadêmica não substitui chrony/ntpsec (sincronização contínua
nem autenticação NTS). Usa UDP/123; se bloqueado, consulta o cabeçalho HTTP Date
por HTTPS do site de referência, rotulando o resultado como APROXIMADO.
"""

from __future__ import annotations

import email.utils
import socket
import struct
import time
import urllib.request
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

NTP_SERVIDORES = ("a.ntp.br", "b.ntp.br", "c.ntp.br")
REFERENCIA = "https://relogio.ntp.br/horacerta/glight.php"
FUSO_BRASILIA = ZoneInfo("America/Sao_Paulo")
EPOCA_NTP = 2_208_988_800


def _empacotar_timestamp(epoch_seconds: float) -> bytes:
    ntp = epoch_seconds + EPOCA_NTP
    segundos = int(ntp)
    fracao = int((ntp - segundos) * (2**32))
    return struct.pack("!II", segundos, fracao)


def _desempacotar_timestamp(valor: bytes) -> float:
    segundos, fracao = struct.unpack("!II", valor)
    return segundos - EPOCA_NTP + fracao / (2**32)


def _interpretar_ntp(resposta: bytes, transmitido: bytes, t1: float, t4: float) -> float:
    """Valida resposta e calcula UTC aproximado usando o offset SNTP."""
    if len(resposta) < 48:
        raise ValueError("Pacote NTP incompleto")

    primeiro_byte = resposta[0]
    modo = primeiro_byte & 0b111
    leap = primeiro_byte >> 6
    estrato = resposta[1]

    if modo != 4 or leap == 3 or not (1 <= estrato <= 15):
        raise ValueError("Resposta NTP inválida ou servidor não sincronizado")
    if resposta[24:32] != transmitido:
        raise ValueError("A resposta NTP não corresponde à requisição")
    if resposta[40:48] == bytes(8) or resposta[32:40] == bytes(8):
        raise ValueError("Timestamps de servidor ausentes")

    t2 = _desempacotar_timestamp(resposta[32:40])
    t3 = _desempacotar_timestamp(resposta[40:48])
    desvio = ((t2 - t1) + (t3 - t4)) / 2.0
    return t4 + desvio


def consultar_servidor_ntp(host: str, timeout: float = 1.8) -> float:
    """Consulta o servidor NTP via UDP/123; retorna segundos UNIX (UTC)."""
    enderecos = socket.getaddrinfo(host, 123, family=socket.AF_UNSPEC, type=socket.SOCK_DGRAM)
    ultimo_erro: Exception | None = None

    for familia, tipo, protocolo, _canon, endereco in enderecos:
        try:
            with socket.socket(familia, tipo, protocolo) as cliente:
                cliente.settimeout(timeout)
                pacote = bytearray(48)
                pacote[0] = 0x23  # LI=0, versão=4, modo=3 (cliente)
                t1 = time.time()
                transmitido = _empacotar_timestamp(t1)
                pacote[40:48] = transmitido
                cliente.sendto(pacote, endereco)
                resposta, _origem = cliente.recvfrom(512)
                t4 = time.time()
                return _interpretar_ntp(resposta, transmitido, t1, t4)
        except (OSError, ValueError) as erro:
            ultimo_erro = erro

    raise OSError(f"Não foi possível consultar {host}: {ultimo_erro}")


def consultar_cabecalho_https(timeout: float = 4.0) -> float:
    """Alternativa: cabeçalho Date HTTPS (precisão menor e não equivale a NTP)."""
    req = urllib.request.Request(
        REFERENCIA,
        headers={"User-Agent": "AgenteHoraBrasil/1.0", "Cache-Control": "no-cache"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resposta:
        idade = int(resposta.headers.get("Age", "0"))
        if idade > 2:
            raise ValueError("Resposta HTTP em cache; horário não confiável")
        data_http = resposta.headers.get("Date")
        if not data_http:
            raise ValueError("O servidor HTTPS não informou a data")
        horario = email.utils.parsedate_to_datetime(data_http)
        if horario.tzinfo is None:
            horario = horario.replace(tzinfo=timezone.utc)
        return horario.timestamp()


def obter_hora_utc() -> tuple[datetime, str, bool]:
    """Devolve (data/hora UTC, fonte, aproximada). Não inventa horário offline."""
    for host in NTP_SERVIDORES:
        try:
            instante = consultar_servidor_ntp(host)
            return datetime.fromtimestamp(instante, timezone.utc), f"NTP.br ({host})", False
        except (OSError, ValueError):
            continue
    try:
        instante = consultar_cabecalho_https()
        return datetime.fromtimestamp(instante, timezone.utc), "cabeçalho HTTPS do relógio NTP.br", True
    except (OSError, ValueError) as erro:
        raise RuntimeError(
            "Não foi possível obter uma referência de hora pela rede. "
            "Verifique a conexão HTTPS e a porta UDP 123. Não posso garantir a hora correta."
        ) from erro


def formatar_hora_brasilia(hora_utc: datetime, fonte: str, aproximada: bool) -> str:
    """Apresenta data e horário com fuso explícito (Brasília, UTC-3 em 2026)."""
    hora_local = hora_utc.astimezone(FUSO_BRASILIA)
    detalhe = "estimativa aproximada via HTTPS" if aproximada else "consulta SNTP"
    return (
        f"Agora em Brasília (horário de Brasília, UTC-3): "
        f"{hora_local:%d/%m/%Y às %H:%M:%S}. "
        f"Fonte: {fonte} ({detalhe}). "
        f"Referência: {REFERENCIA}."
    )


def resposta_hora_brasilia() -> str:
    try:
        hora, fonte, aproximada = obter_hora_utc()
        return formatar_hora_brasilia(hora, fonte, aproximada)
    except RuntimeError as erro:
        return str(erro)
