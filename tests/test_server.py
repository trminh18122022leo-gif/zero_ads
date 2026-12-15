import unittest,tempfile,threading,json,urllib.request,urllib.error
from streamquiet.server import LocalServer
class ServerTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.s=LocalServer(self.tmp.name);self.t=threading.Thread(target=self.s.serve_forever,daemon=True);self.t.start();self.p=self.api('state')['profile']
    def tearDown(self): self.s.shutdown();self.s.server_close();self.t.join();self.tmp.cleanup()
    def api(self,action,auth=True,origin=True,**d):
        h={'Content-Type':'application/json','X-StreamQuiet-Token':self.s.token if auth else 'bad','Origin':self.s.origin if origin else 'https://example.org'}
        req=urllib.request.Request(self.s.origin+'/api',data=json.dumps({'action':action,**d}).encode(),headers=h)
        with urllib.request.urlopen(req,timeout=3) as r:return json.load(r)
    def test_state(self): self.assertEqual(len(self.api('state')['engines']),2)
    def test_session_html(self):
        with urllib.request.urlopen(self.s.origin+'/session/'+self.s.token) as r:self.assertIn(self.s.token,r.read().decode());self.assertIn('frame-ancestors',r.headers['Content-Security-Policy'])
    def test_bad_session(self):
        with self.assertRaises(urllib.error.HTTPError) as e:self.api('state',auth=False)
        self.assertEqual(e.exception.code,403)
    def test_cross_origin(self):
        with self.assertRaises(urllib.error.HTTPError) as e:self.api('state',origin=False)
        self.assertEqual(e.exception.code,403)
    def test_no_directory_traversal(self):
        with self.assertRaises(urllib.error.HTTPError) as e:urllib.request.urlopen(self.s.origin+'/../core.py')
        self.assertEqual(e.exception.code,404)
    def test_save_export(self):
        self.api('save',profile=self.p,title='demo',url='https://youtu.be/dQw4w9WgXcQ');self.assertEqual(self.api('export',profile=self.p)['items'][0]['title'],'demo')
    def test_invalid_profile(self):
        with self.assertRaises(urllib.error.HTTPError):self.api('save',profile=999,title='demo',url='https://youtube.com/')
    def test_import(self):
        self.api('import',profile=self.p,library={'format':'streamquiet.library.v1','items':[{'title':'X','url':'https://youtube.com/','category':'A'}]});self.assertEqual(len(self.api('state')['items']),1)
    def test_theme(self):
        self.api('settings',theme='light');self.assertEqual(self.api('state')['theme'],'light')
    def test_search(self):self.assertIn('hello+world',self.api('search',service='youtube',query='hello world')['url'])
    def test_history(self):
        self.api('record',profile=self.p,url='https://youtube.com/');self.assertEqual(len(self.api('state')['history']),1);self.api('clear_history',profile=self.p);self.assertFalse(self.api('state')['history'])
    def test_removed_spotify_online_actions_preserve_legacy(self):
        from streamquiet.core import Store
        st=Store(self.tmp.name);st.save(self.p,'Old item','https://open.spotify.com/track/abc');st.close()
        for action,params in [('search',{'service':'spotify','query':'song'}),('spotify_authorize',{'profile':self.p}),('live_read',{'profile':self.p,'kind':'spotify_search','arg':'song'}),('save',{'profile':self.p,'url':'https://open.spotify.com/track/abc'}),('archive_import_link',{'profile':self.p,'url':'https://open.spotify.com/track/abc'})]:
            with self.assertRaises(urllib.error.HTTPError): self.api(action,**params)
        self.assertEqual(set(self.api('providers',profile=self.p)),{'youtube','music','soundcloud','nhaccuatui'})
        self.assertIn('tim-kiem?q=hello',self.api('search',service='nhaccuatui',query='hello')['url'])
        self.assertIn('soundcloud.com/search?q=hello',self.api('search',service='soundcloud',query='hello')['url'])
        g=self.api('google_config_set',youtubeApiKey='AIzaSyTestKeyValue987654',oauthClientId='1234567890.apps.googleusercontent.com')
        self.assertTrue(g['youtubeApiKeyConfigured']);self.assertTrue(g['oauthClientIdConfigured'])
        self.assertNotIn('AIzaSyTestKeyValue987654',json.dumps(g))
        self.assertTrue(self.api('live_status',profile=self.p)['youtubeConfigured'])
        self.api('google_config_set',youtubeApiKey='',oauthClientId='',oauthClientSecret='')
        self.assertFalse(self.api('live_status',profile=self.p)['youtubeConfigured'])
        r=self.api('archive_import_bulk',profile=self.p,links=['https://open.spotify.com/track/abc','https://youtu.be/abcdefghijk']);self.assertEqual(r['counts']['invalid'],1)
        self.assertIn('Old item',[x['title'] for x in self.api('state')['items']])
        with self.assertRaises(urllib.error.HTTPError) as e: urllib.request.urlopen(self.s.origin+'/oauth/spotify')
        self.assertEqual(e.exception.code,410)
if __name__=='__main__':unittest.main()
