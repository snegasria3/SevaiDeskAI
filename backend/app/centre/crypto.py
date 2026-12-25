"""AES-256-GCM for retained values and files. The key lives outside the data folder."""

import base64
import hashlib
import hmac
import json
import os
import re
from pathlib import Path
from secrets import token_hex

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def load_key(value: str, key_file: Path) -> bytes:
    if not value:
        if not key_file.exists():
            key_file.parent.mkdir(parents=True, exist_ok=True)
            with os.fdopen(
                os.open(key_file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w"
            ) as f:
                f.write(base64.urlsafe_b64encode(AESGCM.generate_key(256)).decode())
        value = key_file.read_text(encoding="utf-8").strip()
    key = base64.urlsafe_b64decode(value)
    if len(key) != 32:
        raise ValueError("The vault key must be 32 bytes, base64 encoded")
    return key


class Vault:
    """Every ciphertext is bound to a context, so it cannot be moved to another record."""

    def __init__(self, key: bytes, folder: Path):
        self._aead = AESGCM(key)
        self._index_key = hmac.digest(key, b"blind-index", hashlib.sha256)
        self.folder = folder

    def seal(self, data: bytes, context: str) -> bytes:
        nonce = os.urandom(12)
        return nonce + self._aead.encrypt(nonce, data, context.encode())

    def open(self, data: bytes, context: str) -> bytes:
        return self._aead.decrypt(data[:12], data[12:], context.encode())

    def seal_json(self, value, context: str) -> bytes:
        return self.seal(json.dumps(value, ensure_ascii=False).encode(), context)

    def open_json(self, data: bytes, context: str):
        return json.loads(self.open(data, context))

    def index(self, value: str, context: str) -> str:
        """Keyed hash for exact lookups without keeping the value readable."""
        return hmac.new(self._index_key, f"{context}:{value}".encode(), hashlib.sha256).hexdigest()

    def put(self, data: bytes, context: str) -> str:
        self.folder.mkdir(parents=True, exist_ok=True)
        key = token_hex(24)
        part = self.folder / (key + ".part")
        part.write_bytes(self.seal(data, context))
        part.replace(self.folder / key)
        return key

    def get(self, key: str, context: str) -> bytes:
        return self.open(self._path(key).read_bytes(), context)

    def remove(self, key: str | None) -> None:
        if key:
            self._path(key).unlink(missing_ok=True)

    def _path(self, key: str) -> Path:
        if not re.fullmatch(r"[0-9a-f]{48}", key):
            raise ValueError("Invalid storage key")
        return self.folder / key


# Verhoeff tables, used only to refuse Aadhaar numbers.
_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
    [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
    [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
    [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
    [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
    [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]
_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
    [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
    [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
    [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]


def has_aadhaar(text: str) -> bool:
    for match in re.finditer(r"(?<![0-9])[2-9][0-9]{3}[ -]?[0-9]{4}[ -]?[0-9]{4}(?![0-9])", text):
        check = 0
        for i, digit in enumerate(reversed(re.sub(r"[ -]", "", match[0]))):
            check = _D[check][_P[i % 8][int(digit)]]
        if check == 0:
            return True
    return False
