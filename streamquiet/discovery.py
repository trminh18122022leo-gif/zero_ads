"""Bounded discovery using the public YouTube Data API only."""
import json,re
from datetime import date
from .live import yt_items

ORDERS={'relevance','date','viewCount','rating'}
DURATIONS={'any','short','medium','long'}
EVENTS={'any','live','upcoming','completed'}

def canonical(raw):
    if not isinstance(raw,str) or len(raw)>2400: raise ValueError('Truy vấn không hợp lệ.')
    d=json.loads(raw)
    if not isinstance(d,dict) or set(d)-{'query','order','duration','event','cursor','region','embeddable','before','after'}: raise ValueError('Bộ lọc không hợp lệ.')
    q=d.get('query','');order=d.get('order','relevance');duration=d.get('duration','any');event=d.get('event','any');cursor=d.get('cursor','');region=d.get('region','VN');emb=d.get('embeddable',False)
    if not isinstance(q,str) or len(q.strip())>160 or not q.strip():raise ValueError('Nhập từ khóa 1–160 ký tự.')
    if not all(isinstance(v,str) for v in (order,duration,event,cursor,region)) or order not in ORDERS or duration not in DURATIONS or event not in EVENTS or not re.fullmatch('[A-Z]{2}',region) or not re.fullmatch('[A-Za-z0-9_=-]{0,512}',cursor) or type(emb) is not bool:raise ValueError('Bộ lọc không hợp lệ.')
    before=d.get('before','');after=d.get('after','')
    for value in (before,after):
        if not isinstance(value,str) or (value and (not re.fullmatch(r'\d{4}-\d{2}-\d{2}',value))):raise ValueError('Ngày không hợp lệ.')
        if value:date.fromisoformat(value)
    if before and after and before<=after:raise ValueError('Ngày kết thúc phải sau ngày bắt đầu.')
    return json.dumps({'before':before,'after':after,'query':q.strip(),'order':order,'duration':duration,'event':event,'cursor':cursor,'region':region,'embeddable':emb},sort_keys=True,ensure_ascii=False)

def fetch(live,raw):
    d=json.loads(canonical(raw));params={'part':'snippet','type':'video','q':d['query'],'order':d['order'],'safeSearch':'strict','maxResults':24,'regionCode':d['region']}
    if d['after']:params['publishedAfter']=d['after']+'T00:00:00Z'
    if d['before']:params['publishedBefore']=d['before']+'T00:00:00Z'
    if d['cursor']:params['pageToken']=d['cursor']
    if d['duration']!='any':params['videoDuration']=d['duration']
    if d['event']!='any':params['eventType']=d['event']
    if d['embeddable']:params['videoEmbeddable']='true'
    data=live.youtube('search',params);cursor=data.get('nextPageToken','')
    if not isinstance(cursor,str) or not re.fullmatch('[A-Za-z0-9_=-]{0,512}',cursor):cursor=''
    return {'items':yt_items(data),'next':cursor}
