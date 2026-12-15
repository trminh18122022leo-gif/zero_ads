import unittest, tempfile
from urllib.parse import parse_qs,urlsplit
from streamquiet.live import Live,watch_ids,ProviderError
from streamquiet.core import Store
from streamquiet.server import dispatch
A='abcdefghijk'; B='1234567890a'
class WatchlistTests(unittest.TestCase):
    def test_validation(self):
        self.assertEqual(watch_ids(A+' '+B+','+A),[B,A])
        for raw in ['','https://youtu.be/'+A,','.join(f'{n:011d}' for n in range(51)),'invalid']:
            with self.assertRaises(ValueError):watch_ids(raw)
    def test_batch_and_dedup_cache(self):
        calls=[];clock=[100.]
        def transport(url,headers=None):
            calls.append(parse_qs(urlsplit(url).query));return {'items':[{'id':x,'snippet':{'title':x}} for x in calls[-1]['id'][0].split(',')]}
        live=Live(transport,lambda:clock[0],'key','');r=live.read(1,'youtube_watchlist',A+','+B)
        self.assertEqual(len(r['data']),2); self.assertEqual(calls[0]['id'],[B+','+A]);clock[0]+=9
        live.read(1,'youtube_watchlist',B+' '+A);self.assertEqual(len(calls),1);clock[0]+=1
        live.read(1,'youtube_watchlist',A+' '+B);self.assertEqual(len(calls),2)
    def test_profile_storage(self):
        with tempfile.TemporaryDirectory() as d:
            s=Store(d);s.add_profile('Second');p,q=[r['id'] for r in s.profiles()];dispatch(s,'watchlist_set',{'profile':p,'ids':A});self.assertEqual(dispatch(s,'watchlist_get',{'profile':q})['ids'],'');s.close()
            s=Store(d);self.assertEqual(dispatch(s,'watchlist_get',{'profile':p})['ids'],A);dispatch(s,'watchlist_set',{'profile':p,'ids':''});self.assertEqual(dispatch(s,'watchlist_get',{'profile':p})['ids'],'');s.close()
    def test_independent_budgets(self):
        live=Live(lambda *a,**k: {'items':[]},lambda:100,'key','');live.youtube('videos',{});live.counts['search']=80;live.counts['other']=1990
        live.youtube('search',{});self.assertEqual(live.counts['search'],81)
        live.counts['other']=8000
        with self.assertRaises(ProviderError):live.youtube('videos',{})
        live.youtube('search',{});self.assertEqual(live.counts['search'],82)
    def test_403_provider_cooldown(self):
        calls=[]
        def blocked(*a,**k):calls.append(1);raise ProviderError('HTTP 403',300)
        live=Live(blocked,lambda:100,'key','');live.read(1,'youtube_watchlist',A);live.read(2,'youtube_video',B);self.assertEqual(len(calls),1)
