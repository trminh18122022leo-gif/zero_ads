import unittest, tempfile, os, json
from pathlib import Path
from unittest.mock import Mock
from streamquiet.core import Store,Coordinator,normalize_url,search_url
class CoreTests(unittest.TestCase):
    def setUp(self):self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name);self.store=Store(self.root);self.pid=self.store.profiles()[0]['id']
    def tearDown(self):self.store.close();self.temp.cleanup()
    def test_youtube(self):self.assertEqual(normalize_url('https://youtu.be/dQw4w9WgXcQ'),('youtube','https://www.youtube.com/watch?v=dQw4w9WgXcQ'))
    def test_music(self):self.assertEqual(normalize_url('music.youtube.com/watch?v=dQw4w9WgXcQ')[0],'music')
    def test_soundcloud_and_nhaccuatui(self):
        self.assertEqual(normalize_url('https://soundcloud.com/artist/track'),('soundcloud','https://soundcloud.com/artist/track'))
        self.assertEqual(normalize_url('nhaccuatui.com/bai-hat/demo.abc.html'),('nhaccuatui','https://nhaccuatui.com/bai-hat/demo.abc.html'))
        self.assertIn('q=son+tung',search_url('soundcloud','son tung'))
        self.assertIn('/tim-kiem?q=son+tung',search_url('nhaccuatui','son tung'))
    def test_google_config_sqlite(self):
        cfg=self.store.set_google_config(api_key='AIzaSyDemoKey1234567890',client_id='1234567890-abc.apps.googleusercontent.com',client_secret='GOCSPX-SecretValue1234')
        self.assertTrue(cfg['youtubeApiKeyConfigured']);self.assertEqual(cfg['youtubeApiKeySource'],'db')
        self.assertNotIn('DemoKey123456',cfg['youtubeApiKeyMasked']);self.assertNotIn('SecretValue',cfg['oauthClientSecretMasked'])
        if os.name=='nt' and cfg['dpapiAvailable']:
            self.assertTrue(cfg['dpapiProtected'])
            self.assertNotIn('AIzaSyDemoKey1234567890',self.store.get('google.api_key'))
            self.assertEqual(self.store.google_secrets()['youtube_api_key'],'AIzaSyDemoKey1234567890')
        cleared=self.store.set_google_config(api_key='',client_id='',client_secret='')
        self.assertFalse(cleared['youtubeApiKeyConfigured']);self.assertFalse(cleared['oauthClientIdConfigured'])
    def test_spotify(self):self.assertEqual(normalize_url('https://open.spotify.com/track/a')[0],'spotify')
    def test_bad_urls(self):
        for s in ('https://youtube.com.evil.example/','file:///etc/passwd','http://youtube.com','https://foo@youtube.com','https://youtube.com:444/','https://youtu.be/no','https://youtube.com/watch?v=no'):
            with self.subTest(s=s),self.assertRaises(ValueError):normalize_url(s)
    def test_search(self):self.assertIn('search_query=hello+world',search_url('youtube','hello world'));self.assertIn('q=hello+world',search_url('music','hello world'));self.assertIn('hello%20world',search_url('spotify','hello world'))
    def test_profiles(self):self.store.add_profile('B');self.store.save(self.pid,'A','https://youtube.com/','X');self.assertEqual(len(self.store.items(self.store.profiles()[1]['id'])),0)
    def test_duplicate(self):self.store.save(self.pid,'A','https://youtube.com/','X');self.store.save(self.pid,'B','https://youtube.com/','X');self.assertEqual(len(self.store.items(self.pid)),1);self.assertEqual(self.store.items(self.pid)[0]['title'],'B')
    def test_delete(self):self.store.save(self.pid,'A','https://youtube.com/');self.store.delete(self.pid,self.store.items(self.pid)[0]['id']);self.assertFalse(self.store.items(self.pid))
    def test_history(self):c=Coordinator(self.store,opener=Mock(return_value=True));c.open_link(self.pid,'https://youtube.com/');self.assertEqual(len(self.store.history(self.pid)),1);self.store.set('history','0');c.open_link(self.pid,'https://youtube.com/');self.assertEqual(len(self.store.history(self.pid)),1);self.store.clear_history(self.pid);self.assertFalse(self.store.history(self.pid))
    def test_browser_failure(self):c=Coordinator(self.store,opener=Mock(return_value=False));self.assertRaises(RuntimeError,c.open_link,self.pid,'https://youtube.com/');self.assertFalse(self.store.history(self.pid))
    def test_export_import(self):self.store.save(self.pid,'A','https://youtube.com/');p=self.root/'export.json';self.store.export_library(self.pid,p);self.store.add_profile('B');pid=self.store.profiles()[1]['id'];self.assertEqual(self.store.import_library(pid,p),1);self.assertEqual(self.store.items(pid)[0]['title'],'A')
    def test_import_atomic(self):p=self.root/'bad.json';p.write_text(json.dumps({'format':'streamquiet.library.v1','items':[{'title':'A','url':'https://youtube.com/','category':'X'},{'title':'B','url':'file:///a','category':'X'}]}));self.assertRaises(ValueError,self.store.import_library,self.pid,p);self.assertFalse(self.store.items(self.pid))
    def test_launch_mock(self):p=self.root/'flow.exe';p.touch();p.chmod(0o755);m=Mock();c=Coordinator(self.store,launcher=m);c.configure('flow',p);c.launch('flow');m.assert_called_once_with([str(p)],cwd=str(p.parent),shell=False)
    def test_launch_invalid(self):p=self.root/'other.exe';p.touch();p.chmod(0o755);c=Coordinator(self.store);self.assertRaises(ValueError,c.configure,'flow',p)
    def test_unc_path_rejected(self):
        c=Coordinator(self.store)
        self.assertRaises(ValueError,c.configure,'flow','\\\\evil.example\\share\\flow.exe')
        self.assertRaises(ValueError,normalize_url,None)
    def test_release(self):m=Mock(return_value=True);Coordinator(self.store,opener=m).open_release('stream');m.assert_called_once_with('https://github.com/Avaneesh-Inamdar/Stream-Tube-Desktop/releases/tag/v1.0.4')
    def test_diagnostics(self):self.assertEqual(len(Coordinator(self.store).diagnostics()),2)
if __name__=='__main__':unittest.main()
