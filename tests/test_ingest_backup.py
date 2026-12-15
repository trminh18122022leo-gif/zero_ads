import unittest,tempfile,os,io,wave
from pathlib import Path
from unittest.mock import patch
from streamquiet.core import Store
from streamquiet import archive,ingest,backup
from streamquiet.server import dispatch

def tone(value=0):
    f=io.BytesIO()
    with wave.open(f,'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(bytes([value,0])*100)
    return f.getvalue()
class IngestBackupTests(unittest.TestCase):
    def setUp(self):
        self.t=tempfile.TemporaryDirectory();self.root=Path(self.t.name);self.s=Store(self.root/'db');self.p=self.s.profiles()[0]['id'];self.env=patch.dict(os.environ,{'SQ_ARCHIVE_DIR':str(self.root/'media'),'SQ_ARCHIVE_MAX_BYTES':'1000000'});self.env.start()
    def tearDown(self):self.s.close();self.env.stop();self.t.cleanup()
    def put(self,val=0,source='https://youtu.be/abcdefghijk'):
        b=tone(val);return archive.put(self.s,self.p,io.BytesIO(b),len(b),'a.wav','Test media',source,'owned')['item']
    def test_bulk_mixed(self):
        self.put();r=ingest.bulk(self.s,self.p,['https://youtu.be/abcdefghijk','https://www.youtube.com/watch?v=abcdefghijk&x=1','https://music.youtube.com/watch?v=abcdefghijk','https://open.spotify.com/track/abc123','https://example.org/a']);self.assertEqual(r['counts'],{'archived':2,'reference':1,'duplicate':1,'invalid':1});self.assertEqual(len(self.s.items(self.p)),3)
    def test_repeat_preserves_title(self):
        u='https://www.youtube.com/watch?v=abcdefghijk';self.s.save(self.p,'My title',u,ingest.CATEGORY);r=ingest.bulk(self.s,self.p,[u]);self.assertTrue(r['results'][0]['already_saved']);self.assertEqual(self.s.items(self.p)[0]['title'],'My title')
    def test_single_music(self):
        r=dispatch(self.s,'archive_import_link',{'profile':self.p,'url':'https://music.youtube.com/watch?v=abcdefghijk'});self.assertEqual(r['service'],'music');self.assertEqual(self.s.items(self.p)[0]['service'],'music');self.assertIsNone(r['item'])
    def test_invalid_batch(self):
        for x in ([],['x']*501,'https://youtu.be/abcdefghijk'):
            with self.assertRaises(ValueError):ingest.bulk(self.s,self.p,x)
    def test_health_size_missing(self):
        a=self.put();f=archive.object_path(self.s,a['digest']);self.assertEqual(ingest.health(self.s,self.p)['counts']['ok'],1);f.write_bytes(b'bad');self.assertIsNone(archive.lookup(self.s,self.p,a['source'])['item']);self.assertEqual(ingest.health(self.s,self.p)['counts']['size_mismatch'],1);f.unlink();self.assertEqual(ingest.health(self.s,self.p)['counts']['missing'],1)
    def test_alias_conflict(self):
        a=self.put();
        with self.assertRaises(ValueError):self.put(1)
        self.assertEqual(archive.lookup(self.s,self.p,a['source'])['item']['digest'],a['digest']);self.assertEqual(archive.stats(self.s,self.p)['objects'],1)
    def test_existing_corrupt_same_size(self):
        a=self.put();f=archive.object_path(self.s,a['digest']);f.write_bytes(b'X'*a['bytes'])
        with self.assertRaises(OSError):self.put()
    def test_backup_and_tampering(self):
        a=self.put();dest=self.root/'backup';r=backup.create(self.s.root,dest);self.assertEqual(r['objects'],1);self.assertEqual(backup.verify(dest),r)
        with self.assertRaises(FileExistsError):backup.create(self.s.root,dest)
        (dest/'media'/a['digest'][:2]/a['digest']).write_bytes(b'X'*a['bytes'])
        with self.assertRaises(ValueError):backup.verify(dest)
    def test_backup_missing_media_fails_cleanly(self):
        a=self.put();archive.object_path(self.s,a['digest']).unlink();dest=self.root/'backup'
        with self.assertRaises(OSError):backup.create(self.s.root,dest)
        self.assertFalse(dest.exists());self.assertEqual(list(self.root.glob('.sq-backup-*')),[])
    def test_health_profile(self):
        self.put();self.s.add_profile('B');p=self.s.profiles()[-1]['id'];self.assertEqual(ingest.health(self.s,p)['items'],[])
if __name__=='__main__':unittest.main()
