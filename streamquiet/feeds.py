"""API-key-free public Atom/RSS feeds (YouTube) and oEmbed title lookup."""
from __future__ import annotations
import json, re, time, threading
import xml.etree.ElementTree as ET
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from .core import normalize_url

CHANNEL_RE = re.compile(r'^UC[A-Za-z0-9_-]{22}$')
_UNSAFE_XML_RE = re.compile(rb'<!(?:DOCTYPE|ENTITY)\b', re.IGNORECASE)
_NS = {
    'atom': 'http://www.w3.org/2005/Atom',
    'yt': 'http://www.youtube.com/xml/schemas/2015',
    'media': 'http://search.yahoo.com/mrss/',
}
_RSS_CACHE = {}
_RSS_LOCK = threading.Lock()
_RSS_TTL = 300.0
_MAX_RSS_BYTES = 512 * 1024
_MAX_OEMBED_BYTES = 64 * 1024


def _fetch_bytes(url, max_bytes, timeout=6, accept='*/*'):
    if not str(url).startswith('https://'):
        raise ValueError('Chỉ chấp nhận nguồn HTTPS.')
    req = Request(
        url,
        headers={
            'User-Agent': 'StreamQuiet/6.0 (+https://localhost)',
            'Accept': accept,
        },
    )
    with urlopen(req, timeout=timeout) as resp:
        data = resp.read(max_bytes + 1)
        if len(data) > max_bytes:
            raise ValueError('Dữ liệu phản hồi vượt quá giới hạn dung lượng.')
        return data


def parse_youtube_rss(raw_bytes):
    if isinstance(raw_bytes, str):
        raw_bytes = raw_bytes.encode('utf-8')
    if _UNSAFE_XML_RE.search(raw_bytes):
        raise ValueError('XML nguồn cấp không hợp lệ.')
    root = ET.fromstring(raw_bytes)
    channel_title = (root.findtext('atom:title', default='', namespaces=_NS) or '').strip()
    items = []
    for entry in root.findall('atom:entry', _NS)[:15]:
        vid = (entry.findtext('yt:videoId', default='', namespaces=_NS) or '').strip()
        if not re.fullmatch(r'[A-Za-z0-9_-]{11}', vid):
            continue
        title = (entry.findtext('atom:title', default='', namespaces=_NS) or '').strip()
        author = (entry.findtext('atom:author/atom:name', default='', namespaces=_NS) or channel_title).strip()
        published = (entry.findtext('atom:published', default='', namespaces=_NS) or '').strip()
        thumb_el = entry.find('media:group/media:thumbnail', _NS)
        thumb = thumb_el.attrib.get('url', '') if thumb_el is not None else f'https://i.ytimg.com/vi/{vid}/hqdefault.jpg'
        if not thumb.startswith(('https://i.ytimg.com/', 'https://i9.ytimg.com/')):
            thumb = f'https://i.ytimg.com/vi/{vid}/hqdefault.jpg'
        items.append({
            'id': vid,
            'title': title or vid,
            'url': f'https://www.youtube.com/watch?v={vid}',
            'channel': author,
            'published': published,
            'thumbnail': thumb,
            'source': 'youtube_rss',
        })
    return {'channel': channel_title, 'items': items, 'mode': 'rss'}


def channel_rss(channel_id, fetcher=None, now=None):
    cid = str(channel_id or '').strip()
    if not CHANNEL_RE.fullmatch(cid):
        raise ValueError('Channel ID phải có dạng UC + 22 ký tự.')
    ts = now() if now else time.monotonic()
    with _RSS_LOCK:
        hit = _RSS_CACHE.get(cid)
        if hit and (ts - hit[0]) < _RSS_TTL and fetcher is None:
            return hit[1]
    url = f'https://www.youtube.com/feeds/videos.xml?channel_id={cid}'
    raw = fetcher(url) if fetcher else _fetch_bytes(url, _MAX_RSS_BYTES, accept='application/atom+xml, application/xml')
    parsed = parse_youtube_rss(raw)
    parsed['channelId'] = cid
    if fetcher is None:
        with _RSS_LOCK:
            if len(_RSS_CACHE) >= 64:
                oldest = min(_RSS_CACHE.items(), key=lambda kv: kv[1][0])[0]
                _RSS_CACHE.pop(oldest, None)
            _RSS_CACHE[cid] = (ts, parsed)
    return parsed


def oembed_title(raw_url, fetcher=None):
    service, url = normalize_url(raw_url)
    if service == 'spotify':
        raise ValueError('Spotify đã ngừng hỗ trợ.')
    if service in ('youtube', 'music'):
        endpoint = 'https://www.youtube.com/oembed?' + urlencode({'url': url, 'format': 'json'})
    elif service == 'soundcloud':
        endpoint = 'https://soundcloud.com/oembed?' + urlencode({'url': url, 'format': 'json'})
    else:
        return {'service': service, 'url': url, 'title': '', 'author': '', 'supported': False}

    raw = fetcher(endpoint) if fetcher else _fetch_bytes(endpoint, _MAX_OEMBED_BYTES, timeout=5, accept='application/json')
    data = raw if isinstance(raw, dict) else json.loads(raw.decode('utf-8') if isinstance(raw, (bytes, bytearray)) else raw)
    if not isinstance(data, dict):
        raise ValueError('Phản hồi oEmbed không hợp lệ.')
    title = str(data.get('title') or '').strip()[:280]
    author = str(data.get('author_name') or '').strip()[:140]
    return {
        'service': service,
        'url': url,
        'title': title,
        'author': author,
        'supported': True,
    }
