"""Bounded pure-Python audio metadata reader (MP3 ID3v2, FLAC Vorbis Comment, M4A)."""
from __future__ import annotations
from pathlib import Path
import struct

MAX_READ = 256 * 1024


def _clean_text(val):
    return str(val or '').replace('\x00', '').strip()[:240]


def _decode_id3_text(payload):
    if not payload:
        return ''
    enc = payload[0]
    raw = payload[1:]
    try:
        if enc == 0:
            return _clean_text(raw.decode('latin-1', errors='replace'))
        if enc == 1:
            return _clean_text(raw.decode('utf-16', errors='replace'))
        if enc == 2:
            return _clean_text(raw.decode('utf-16-be', errors='replace'))
        if enc == 3:
            return _clean_text(raw.decode('utf-8', errors='replace'))
    except Exception:
        return ''
    return _clean_text(raw.decode('utf-8', errors='replace'))


def _synchsafe(b):
    return ((b[0] & 0x7F) << 21) | ((b[1] & 0x7F) << 14) | ((b[2] & 0x7F) << 7) | (b[3] & 0x7F)


def _parse_id3v2(data):
    out = {'title': '', 'artist': '', 'album': ''}
    if len(data) < 10 or not data.startswith(b'ID3'):
        return out
    ver = data[3]
    if ver not in (3, 4):
        return out
    tag_size = min(len(data) - 10, _synchsafe(data[6:10]))
    pos = 10
    end = 10 + tag_size
    flags = data[5]
    if flags & 0x40 and pos + 4 <= end:
        ext_size = _synchsafe(data[pos:pos + 4]) if ver == 4 else struct.unpack('>I', data[pos:pos + 4])[0]
        pos += max(4, ext_size)
    while pos + 10 <= end:
        fid = data[pos:pos + 4]
        if fid == b'\x00\x00\x00\x00':
            break
        size = _synchsafe(data[pos + 4:pos + 8]) if ver == 4 else struct.unpack('>I', data[pos + 4:pos + 8])[0]
        pos += 10
        if size <= 0 or pos + size > end:
            break
        payload = data[pos:pos + size]
        pos += size
        if fid == b'TIT2' and not out['title']:
            out['title'] = _decode_id3_text(payload)
        elif fid == b'TPE1' and not out['artist']:
            out['artist'] = _decode_id3_text(payload)
        elif fid == b'TALB' and not out['album']:
            out['album'] = _decode_id3_text(payload)
        if out['title'] and out['artist'] and out['album']:
            break
    return out


def _parse_flac(data):
    out = {'title': '', 'artist': '', 'album': ''}
    if len(data) < 8 or not data.startswith(b'fLaC'):
        return out
    pos = 4
    while pos + 4 <= len(data):
        header = data[pos]
        is_last = bool(header & 0x80)
        btype = header & 0x7F
        blen = (data[pos + 1] << 16) | (data[pos + 2] << 8) | data[pos + 3]
        pos += 4
        if pos + blen > len(data):
            break
        if btype == 4:  # VORBIS_COMMENT
            block = data[pos:pos + blen]
            if len(block) >= 8:
                vlen = struct.unpack('<I', block[0:4])[0]
                cpos = 4 + vlen
                if cpos + 4 <= len(block):
                    count = min(256, struct.unpack('<I', block[cpos:cpos + 4])[0])
                    cpos += 4
                    for _ in range(count):
                        if cpos + 4 > len(block):
                            break
                        clen = struct.unpack('<I', block[cpos:cpos + 4])[0]
                        cpos += 4
                        if cpos + clen > len(block):
                            break
                        entry = block[cpos:cpos + clen].decode('utf-8', errors='replace')
                        cpos += clen
                        if '=' in entry:
                            k, v = entry.split('=', 1)
                            k = k.strip().upper()
                            if k == 'TITLE' and not out['title']:
                                out['title'] = _clean_text(v)
                            elif k == 'ARTIST' and not out['artist']:
                                out['artist'] = _clean_text(v)
                            elif k == 'ALBUM' and not out['album']:
                                out['album'] = _clean_text(v)
            break
        pos += blen
        if is_last:
            break
    return out


def _parse_mp4_atoms(data, start, end, out):
    containers = {b'moov', b'udta', b'meta', b'ilst'}
    tag_map = {b'\xa9nam': 'title', b'\xa9ART': 'artist', b'\xa9alb': 'album'}
    pos = start
    while pos + 8 <= end:
        size, kind = struct.unpack('>I4s', data[pos:pos + 8])
        if size < 8 or pos + size > end:
            break
        body_start = pos + 8
        body_end = pos + size
        if kind in containers:
            sub = body_start + 4 if kind == b'meta' else body_start
            if sub < body_end:
                _parse_mp4_atoms(data, sub, body_end, out)
        elif kind in tag_map:
            field = tag_map[kind]
            if not out[field]:
                dpos = body_start
                while dpos + 16 <= body_end:
                    dsize, dkind = struct.unpack('>I4s', data[dpos:dpos + 8])
                    if dsize < 16 or dpos + dsize > body_end:
                        break
                    if dkind == b'data':
                        out[field] = _clean_text(data[dpos + 16:dpos + dsize].decode('utf-8', errors='replace'))
                        break
                    dpos += dsize
        pos = body_end


def read_tags(path, mime=''):
    out = {'title': '', 'artist': '', 'album': ''}
    try:
        p = Path(path)
        with p.open('rb') as fp:
            head = fp.read(MAX_READ)
    except OSError:
        return out
    if not head:
        return out
    if mime == 'audio/mpeg' or head.startswith(b'ID3'):
        return _parse_id3v2(head)
    if mime == 'audio/flac' or head.startswith(b'fLaC'):
        return _parse_flac(head)
    if mime in ('audio/mp4', 'video/mp4') or (len(head) >= 12 and head[4:8] == b'ftyp'):
        _parse_mp4_atoms(head, 0, len(head), out)
        return out
    return out


def suggest_title(path, mime=''):
    tags = read_tags(path, mime)
    title = tags.get('title', '').strip()
    artist = tags.get('artist', '').strip()
    if title and artist:
        return f'{artist} - {title}'[:280]
    return title[:280]
