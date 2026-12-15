import io,tempfile,unittest,wave
from streamquiet.core import Store
from streamquiet.archive import put
from streamquiet.server import dispatch

class EnhanceTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.store=Store(self.tmp.name);self.p=self.store.profiles()[0]['id'];self.store.add_profile('Other');self.q=self.store.profiles()[-1]['id']
        f=io.BytesIO()
        with wave.open(f,'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(b'\0\0'*800)
        f.seek(0);self.item=put(self.store,self.p,f,len(f.getvalue()),'test.wav','Original audio','','owned')['item']
    def tearDown(self):self.store.close();self.tmp.cleanup()
    def call(self,a,**d):return dispatch(self.store,a,{'profile':self.p,**d})
    def test_checkpoint_restart(self):
        self.call('progress_set',id=self.item['id'],position=25,duration=120);self.store.close();self.store=Store(self.tmp.name);self.assertEqual(self.call('progress_get',id=self.item['id'])['position'],25)
    def test_checkpoint_finish(self):
        self.call('progress_set',id=self.item['id'],position=119,duration=120);self.assertEqual(self.call('progress_get',id=self.item['id'])['position'],0)
    def test_checkpoint_validation(self):
        for t,d in [(float('nan'),10),(11,10),(-1,10),(1,0),(1,float('inf')),(True,4)]:
            with self.assertRaises(ValueError):self.call('progress_set',id=self.item['id'],position=t,duration=d)
    def test_checkpoint_profile(self):
        with self.assertRaises(FileNotFoundError):self.call('progress_get',profile=self.q,id=self.item['id'])
    def test_recommendation_profile_and_privacy(self):
        self.store.save(self.p,'Song','https://music.youtube.com/watch?v=abcdefghijk','Music');self.store.save(self.p,'Video','https://youtu.be/1234567890a','Yêu thích');self.store.save(self.q,'Private','https://youtu.be/abcdefghijk')
        for _ in range(5):self.store.record(self.p,'music','https://music.youtube.com/watch?v=abcdefghijk')
        self.assertEqual([r['title'] for r in self.call('recommendations')['items']],['Song','Video']);self.store.set('history','0');self.assertEqual(self.call('recommendations')['items'],[])
    def test_transfer_merge(self):
        self.store.save(self.p,'Original','https://youtu.be/abcdefghijk');self.store.set('watchlist.'+str(self.p),'abcdefghijk');self.store.set('secret','never export');self.store.save(self.q,'Existing','https://youtu.be/abcdefghijk');self.store.set('watchlist.'+str(self.q),'1234567890a')
        data=self.call('transfer_export');self.assertEqual(set(data),{'format','items','watchlist'});r=self.call('transfer_import',profile=self.q,transfer=data);self.assertEqual(r['added'],0);self.assertEqual(set(r['watchlist'].split(',')),{'abcdefghijk','1234567890a'});self.assertEqual(self.store.items(self.q)[0]['title'],'Existing')
    def test_transfer_invalid_atomic(self):
        data={'format':'streamquiet.transfer.v1','watchlist':'abcdefghijk','items':[{'title':'Valid','url':'https://youtu.be/abcdefghijk','category':'Test'},{'title':'Bad','url':'https://example.org','category':'Test'}]}
        with self.assertRaises(ValueError):self.call('transfer_import',transfer=data)
        self.assertEqual(self.store.items(self.p),[]);self.assertEqual(self.store.get('watchlist.'+str(self.p)), '')
    def test_transfer_new_and_idempotent(self):
        from streamquiet import catalog
        catalog.init(self.store)
        self.store.save(self.p,'Original','https://youtu.be/abcdefghijk');data=self.call('transfer_export');self.assertEqual(self.call('transfer_import',profile=self.q,transfer=data)['added'],1);self.assertEqual(self.call('transfer_import',profile=self.q,transfer=data)['added'],0)
    def test_transfer_watchlist_capacity(self):
        self.store.set('watchlist.'+str(self.p),','.join(f'{i:011}' for i in range(50)));d={'format':'streamquiet.transfer.v1','watchlist':'abcdefghijk','items':[]}
        with self.assertRaises(ValueError):self.call('transfer_import',transfer=d)
        self.assertEqual(len(self.store.get('watchlist.'+str(self.p)).split(',')),50)
    def test_loudness_cache_persists(self):
        from streamquiet import enhance
        self.assertIsNone(enhance.loudness(self.store,self.item['digest']))
        saved=enhance.loudness(self.store,self.item['digest'],{'integrated_lufs':-14.2,'true_peak_dbtp':-1.0,'gain_db':-1.8,'target_lufs':-16,'limited':False})
        self.assertTrue(saved['cached']);self.assertAlmostEqual(saved['gain_db'],-1.8)
        again=enhance.loudness(self.store,self.item['digest'])
        self.assertEqual(again['gain_db'],-1.8)
