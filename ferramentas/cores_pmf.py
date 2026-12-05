"""Paleta PMF v2 (protótipo Notifica VISAT) aplicada somente à réplica.

Substitui as cores antigas (marinho, laranja, terra, areia) pelas cores do
logotipo da Prefeitura: azul-marinho #0A1F5C, azul #0079B8 e ciano #00A8E8.
"""
import re

MAPA = {
    "112C45": "0A1F5C", "102C43": "0A1F5C", "0B315D": "0A1F5C", "173452": "0A1F5C", "003063": "0A1F5C",
    "071522": "071640", "0B1E30": "071640", "274963": "143A75", "24445C": "143A75",
    "195E8C": "0079B8", "078BC2": "0079B8", "0675A5": "0079B8", "007D9C": "0079B8", "12A8D8": "00A8E8",
    "CC6A00": "0079B8", "9B4F00": "0A1F5C", "7D4000": "0A1F5C", "8A4700": "0A1F5C", "FFA94D": "00A8E8",
    "FAF8F5": "FFFFFF", "F2F0ED": "F3F8FC", "F4EFE8": "F3F8FC", "FFF0DF": "E6F6FD", "FFF4E6": "E6F6FD",
    "FFF4E8": "E6F6FD", "FFFBF6": "F6FAFD", "DEDCD7": "CFE3F0", "DCCDBE": "CFE3F0", "D3D0CB": "CFE3F0",
    "EAD9C3": "CFE3F0", "E3DCD2": "CFE3F0", "E5E2DE": "E1ECF3",
}
_RE = re.compile(r"#(" + "|".join(MAPA) + r")\b", re.I)
_RGBA = re.compile(r"rgba\(\s*17\s*,\s*44\s*,\s*69\s*,", re.I)


def recolorir(texto: str) -> str:
    texto = _RE.sub(lambda m: "#" + MAPA[m.group(1).upper()], texto)
    return _RGBA.sub("rgba(10,31,92,", texto)
