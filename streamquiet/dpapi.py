"""Windows DPAPI local secret protection via ctypes (zero external dependencies).
Protects locally stored Google API/OAuth secrets under the current Windows user account.
Falls back transparently on non-Windows platforms.
"""
from __future__ import annotations
import base64, os

PREFIX = 'dpapi:v1:'
_AVAILABLE = False

if os.name == 'nt':
    try:
        import ctypes
        from ctypes import wintypes

        class _DATA_BLOB(ctypes.Structure):
            _fields_ = [('cbData', wintypes.DWORD), ('pbData', ctypes.POINTER(ctypes.c_char))]

        _crypt32 = ctypes.windll.crypt32
        _kernel32 = ctypes.windll.kernel32
        _crypt32.CryptProtectData.argtypes = [
            ctypes.POINTER(_DATA_BLOB), wintypes.LPCWSTR, ctypes.POINTER(_DATA_BLOB),
            ctypes.c_void_p, ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(_DATA_BLOB),
        ]
        _crypt32.CryptProtectData.restype = wintypes.BOOL
        _crypt32.CryptUnprotectData.argtypes = [
            ctypes.POINTER(_DATA_BLOB), ctypes.POINTER(wintypes.LPWSTR), ctypes.POINTER(_DATA_BLOB),
            ctypes.c_void_p, ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(_DATA_BLOB),
        ]
        _crypt32.CryptUnprotectData.restype = wintypes.BOOL
        _kernel32.LocalFree.argtypes = [ctypes.c_void_p]
        _kernel32.LocalFree.restype = ctypes.c_void_p
        _AVAILABLE = True
    except Exception:
        _AVAILABLE = False


def available() -> bool:
    return _AVAILABLE


def protect(secret: str) -> str:
    s = str(secret or '')
    if not s or not _AVAILABLE or s.startswith(PREFIX):
        return s
    raw = s.encode('utf-8')
    buf = ctypes.create_string_buffer(raw, len(raw))
    blob_in = _DATA_BLOB(len(raw), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char)))
    blob_out = _DATA_BLOB()
    # CRYPTPROTECT_UI_FORBIDDEN = 0x1
    if not _crypt32.CryptProtectData(ctypes.byref(blob_in), 'StreamQuiet', None, None, None, 0x1, ctypes.byref(blob_out)):
        return s
    try:
        enc = ctypes.string_at(blob_out.pbData, blob_out.cbData)
        return PREFIX + base64.b64encode(enc).decode('ascii')
    finally:
        if blob_out.pbData:
            _kernel32.LocalFree(blob_out.pbData)


def unprotect(stored: str) -> str:
    s = str(stored or '')
    if not s or not s.startswith(PREFIX):
        return s
    if not _AVAILABLE:
        return ''
    try:
        raw = base64.b64decode(s[len(PREFIX):].encode('ascii'))
    except Exception:
        return ''
    if not raw:
        return ''
    buf = ctypes.create_string_buffer(raw, len(raw))
    blob_in = _DATA_BLOB(len(raw), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char)))
    blob_out = _DATA_BLOB()
    if not _crypt32.CryptUnprotectData(ctypes.byref(blob_in), None, None, None, None, 0x1, ctypes.byref(blob_out)):
        return ''
    try:
        dec = ctypes.string_at(blob_out.pbData, blob_out.cbData)
        return dec.decode('utf-8')
    except Exception:
        return ''
    finally:
        if blob_out.pbData:
            _kernel32.LocalFree(blob_out.pbData)
