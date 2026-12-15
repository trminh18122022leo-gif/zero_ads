import json,unittest
from urllib.parse import urlsplit,parse_qs
from streamquiet.live import Live
from streamquiet.discovery import canonical
from streamquiet.core import search_url

class DiscoveryTest(unittest.TestCase):
    def setUp(self):
        self.calls=[]; self.now=1000
        def transport(url,headers=None,form=None):
            q=parse_qs(urlsplit(url).query); self.calls.append(q)
            return {'items':[{'id':{'videoId':'abcdefghijk' if 'pageToken' not in q else '1234567890a'},'snippet':{'title':'Fixture'}}], 'nextPageToken':'TOKEN_2' if 'pageToken' not in q else ''}
        self.live=Live(transport=transport,yt_key='fixture',clock=lambda:self.now)
    def read(self,**kwargs):return self.live.read(1,'youtube_discover',json.dumps({'query':'science',**kwargs}))
    def test_pagination(self):
        first=self.read();self.assertEqual(first['data']['next'],'TOKEN_2');second=self.read(cursor=first['data']['next']);self.assertEqual(second['data']['items'][0]['url'],'https://www.youtube.com/watch?v=1234567890a');self.assertEqual(second['data']['next'],'');self.assertEqual(len(self.calls),2)
    def test_filters(self):
        self.read(order='date',duration='long',event='live',embeddable=True,region='VN');q=self.calls[0];self.assertEqual(q['safeSearch'],['strict']);self.assertEqual(q['order'],['date']);self.assertEqual(q['videoDuration'],['long']);self.assertEqual(q['eventType'],['live']);self.assertEqual(q['videoEmbeddable'],['true']);self.assertEqual(q['regionCode'],['VN'])
    def test_cache_and_quota(self):
        self.read();self.read(order='relevance');self.assertEqual(len(self.calls),1);self.assertEqual(self.live.counts['search'],1);self.now+=61;self.read();self.assertEqual(len(self.calls),2)
    def test_bad_filters(self):
        for kw in [{'order':'bad'},{'region':'../../'},{'cursor':'https://evil.test'},{'query':''},{'embeddable':'yes'},{'safeSearch':'none'},{'duration':[]}]:
            with self.subTest(kw=kw),self.assertRaises(ValueError):self.read(**kw)
        self.assertEqual(self.calls,[])
    def test_dates(self):
        self.read(after='2005-01-01',before='2015-01-01');q=self.calls[-1];self.assertEqual(q['publishedAfter'],['2005-01-01T00:00:00Z']);self.assertEqual(q['publishedBefore'],['2015-01-01T00:00:00Z'])
        with self.assertRaises(ValueError):self.read(after='2024-02-30')
        with self.assertRaises(ValueError):self.read(after='2020-01-01',before='2010-01-01')
    def test_music_route(self):self.assertEqual(search_url('music','hello world'),'https://music.youtube.com/search?q=hello+world')
