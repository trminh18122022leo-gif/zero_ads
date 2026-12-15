"""Explicit, bounded federated discovery. No scraping or implicit source substitution."""
from . import catalog
from .core import search_url

SOURCES = ('youtube', 'music', 'soundcloud', 'nhaccuatui')

def request(store, live, profile, query, sources=None, offset=0):
    if not isinstance(query, str) or not 1 <= len(query.strip()) <= 160:
        raise ValueError('Nhập từ khóa 1–160 ký tự.')
    query = query.strip()
    if sources is None:
        sources = list(SOURCES)
    if not isinstance(sources, list) or len(sources) > len(SOURCES) or any(not isinstance(s, str) or s not in SOURCES for s in sources) or len(set(sources)) != len(sources):
        raise ValueError('Nguồn tìm kiếm không hợp lệ.')
    if type(offset) is not int or not 0 <= offset <= 100000:
        raise ValueError('Trang không hợp lệ.')
    local = catalog.search(store, profile, query, offset)
    if offset == 0:
        catalog.record(store, profile, 'all', query)
    # Local pagination must never trigger additional remote requests.
    status = live.status(profile)
    groups = []
    for service in sources:
        row = {'service': service, 'url': search_url(service, query), 'items': [], 'status': 'web', 'error': None, 'fetched_at': None}
        kind = {'youtube': 'youtube_search'}.get(service)
        configured = service == 'youtube' and status['youtubeConfigured']
        if offset == 0 and kind and configured:
            response = live.read(profile, kind, query)
            row.update(items=response['data'] or [], status=response['status'], error=response.get('error'), fetched_at=response.get('fetched_at'))
        groups.append(row)
    return {'query':query, 'local':local, 'groups':groups, 'offset':offset}
