import unittest,tempfile,threading,json,urllib.request,urllib.error,os,io,wave
from unittest.mock import patch
from urllib.parse import urlencode
from pathlib import Path
from streamquiet.server import LocalServer
from streamquiet.core import Store
from streamquiet.archive import byte_range,canonical

def wav():
    f=io.BytesIO()
    with wave.open(f,'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(b'\x00\x00'*800)
    return f.getvalue()
class ArchiveTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.env=patch.dict(os.environ,{'SQ_ARCHIVE_DIR':str(Path(self.tmp.name)/'media'),'SQ_ARCHIVE_MAX_BYTES':'100000'});self.env.start();self.s=LocalServer(self.tmp.name);self.t=threading.Thread(target=self.s.serve_forever,daemon=True);self.t.start();self.p=self.api('state')['profile'];self.data=wav()
    def tearDown(self):self.s.shutdown();self.s.server_close();self.t.join();self.env.stop();self.tmp.cleanup()
    def api(self,action,**d):
        req=urllib.request.Request(self.s.origin+'/api',data=json.dumps({'action':action,'profile':getattr(self,'p',1),**d}).encode(),headers={'Content-Type':'application/json','X-StreamQuiet-Token':self.s.token,'Origin':self.s.origin})
        with urllib.request.urlopen(req,timeout=5) as r:return json.load(r)
    def upload(self,data=None,auth=True,**d):
        params={'profile':self.p,'filename':'sample.wav','title':'Sample audio','source':'https://youtu.be/abcdefghijk','rights':'owned',**d}
        req=urllib.request.Request(self.s.origin+'/archive/upload?'+urlencode(params),data=self.data if data is None else data,headers={'Content-Type':'application/octet-stream','X-StreamQuiet-Token':self.s.token if auth else 'bad','Origin':self.s.origin})
        with urllib.request.urlopen(req,timeout=5) as r:return json.load(r)
    def test_persist_lookup_and_import(self):
        x=self.upload();self.assertFalse(x['duplicate']);self.assertEqual(self.api('archive_import_link',url='https://music.youtube.com/watch?v=abcdefghijk')['item']['id'],x['item']['id']);self.assertEqual(self.api('archive_list',query='Sample')['items'][0]['digest'],x['item']['digest']);self.assertEqual(len(self.api('state')['items']),1)
        s=Store(self.tmp.name);self.assertEqual(s.db.execute('SELECT COUNT(*) FROM archive_objects').fetchone()[0],1);s.close()
    def test_dedup(self):
        a=self.upload();b=self.upload();self.assertTrue(b['duplicate']);self.assertEqual(a['item']['id'],b['item']['id']);self.assertEqual(self.api('archive_stats')['bytes'],len(self.data))
    def test_alias_for_duplicate(self):
        a=self.upload();self.upload(source="https://youtu.be/1234567890a");self.assertEqual(self.api("archive_lookup",url="https://youtu.be/1234567890a")["item"]["id"],a["item"]["id"]);self.assertEqual(len(self.api("archive_list",query="1234567890a")["items"]),1)
    def test_range(self):
        a=self.upload()['item'];url=f'{self.s.origin}/archive/media/{self.s.token}/{self.p}/{a["id"]}'
        with urllib.request.urlopen(urllib.request.Request(url,headers={'Range':'bytes=4-11'})) as r:self.assertEqual(r.status,206);self.assertEqual(r.read(),self.data[4:12]);self.assertEqual(r.headers['Content-Type'],'audio/wav')
        with urllib.request.urlopen(url) as r:self.assertEqual(r.read(),self.data)
        with self.assertRaises(urllib.error.HTTPError) as e:urllib.request.urlopen(urllib.request.Request(url,headers={'Range':'bytes=999999-'}))
        self.assertEqual(e.exception.code,416)
    def test_bad_content(self):
        with self.assertRaises(urllib.error.HTTPError):self.upload(data=b'<html>not media</html>')
        self.assertEqual(self.api('archive_stats')['objects'],0);self.assertEqual(list(Path(os.environ['SQ_ARCHIVE_DIR']).glob('*.part')),[])
    def test_permission_required(self):
        with self.assertRaises(urllib.error.HTTPError):self.upload(rights='')
    def test_bad_token(self):
        with self.assertRaises(urllib.error.HTTPError) as e:self.upload(auth=False)
        self.assertEqual(e.exception.code,403)
    def test_isolate_profile(self):
        a=self.upload()['item'];self.api('profile',name='B');p2=self.api('state')['profiles'][-1]['id'];self.assertEqual(self.api('archive_list',profile=p2)['items'],[]);self.assertIsNone(self.api('archive_lookup',profile=p2,url=a['source'])['item']);self.assertTrue(self.upload(profile=p2)['duplicate']);self.assertEqual(self.api('archive_stats')['objects'],1)
    def test_quota(self):
        with patch.dict(os.environ,{'SQ_ARCHIVE_MAX_BYTES':'100'}):
            with self.assertRaises(urllib.error.HTTPError):self.upload()
        self.assertEqual(self.api('archive_stats')['objects'],0)
    def test_miss_import(self):
        r=self.api('archive_import_link',url='https://www.youtube.com/shorts/abcdefghijk');self.assertIsNone(r['item']);self.assertEqual(r['source'],'https://www.youtube.com/watch?v=abcdefghijk');self.assertEqual(self.api('archive_stats')['objects'],0)
        sc=self.api('archive_import_link',url='https://soundcloud.com/artist/demo-track');self.assertEqual(sc['service'],'soundcloud');self.assertEqual(sc['url'],'https://soundcloud.com/artist/demo-track')
        nct=self.api('archive_import_link',url='https://www.nhaccuatui.com/bai-hat/demo.abc123.html');self.assertEqual(nct['service'],'nhaccuatui');self.assertEqual(nct['url'],'https://www.nhaccuatui.com/bai-hat/demo.abc123.html')
    def test_invalid_url(self):
        for u in ['https://example.com/video','https://youtube.com/','https://youtube.com.evil.test/watch?v=abcdefghijk']:
            with self.assertRaises(urllib.error.HTTPError):self.api('archive_import_link',url=u)
    def test_range_parser(self):
        self.assertEqual(byte_range('bytes=-4',10),(6,9,True));self.assertEqual(byte_range('bytes=5-',10),(5,9,True))
        with self.assertRaises(ValueError):byte_range('bytes=0-1,4-5',10)
    def test_archive_crud_and_orphan_cleanup(self):
        up=self.upload(filename='song.wav',title='Old Title',source='https://youtu.be/abcdefghijk')
        item_id=up['item']['id']
        upd=self.api('archive_update',id=item_id,title='Renamed Track',source='https://soundcloud.com/artist/renamed')
        self.assertEqual(upd['item']['title'],'Renamed Track')
        self.assertEqual(upd['item']['source'],'https://soundcloud.com/artist/renamed')
        hit=self.api('archive_lookup',url='https://soundcloud.com/artist/renamed')
        self.assertEqual(hit['item']['id'],item_id)
        dl=self.api('archive_delete',id=item_id)
        self.assertTrue(dl['deleted']);self.assertTrue(dl['orphan_cleaned']);self.assertTrue(dl['removed_file'])
        self.assertEqual(self.api('archive_stats')['objects'],0)
    def test_static_asset_etag_304(self):
        req=urllib.request.Request(self.s.origin+'/style.css')
        with urllib.request.urlopen(req,timeout=3) as r:
            etag=r.headers.get('ETag');self.assertTrue(etag)
        req2=urllib.request.Request(self.s.origin+'/style.css',headers={'If-None-Match':etag})
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            urllib.request.urlopen(req2,timeout=3)
        self.assertEqual(ctx.exception.code,304)
if __name__=='__main__':unittest.main()
