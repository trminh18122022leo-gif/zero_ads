import io, os, tempfile, unittest, wave, shutil
from pathlib import Path
from unittest.mock import patch
from streamquiet.core import Store
from streamquiet import archive, storage, backup, storage_admin
from streamquiet.server import dispatch

def sample(v=1):
    f=io.BytesIO()
    with wave.open(f,'wb') as w:
        w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(bytes([v,0])*100)
    return f.getvalue()

class StorageTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);self.env=patch.dict(os.environ,{'SQ_ARCHIVE_DIR':str(self.root/'old'),'SQ_ARCHIVE_MAX_BYTES':'','SQ_ARCHIVE_RESERVE_BYTES':'0'});self.env.start();self.s=Store(self.root/'db');self.p=self.s.profiles()[0]['id']
    def tearDown(self):self.s.close();self.env.stop();self.tmp.cleanup()
    def put(self,v=1,source='https://youtu.be/abcdefghijk'):
        b=sample(v);return archive.put(self.s,self.p,io.BytesIO(b),len(b),'test.wav','My audio',source,'owned')['item']
    def add(self):return archive.add_volume(self.s,self.p,self.root/'new')['id']
    def test_default_uses_hardware_and_no_fixed_quota(self):
        r=archive.stats(self.s,self.p);self.assertIsNone(r['explicit_cap']);self.assertEqual(r['capacity'],r['free']);self.assertGreater(r['free'],0)
    def test_old_archive_migrates_in_place(self):
        a=self.put();f=archive.object_path(self.s,a['digest']);self.s.db.execute('DROP TABLE storage_locations');self.s.db.execute('DROP TABLE storage_volumes');self.s.db.commit();archive.init(self.s);self.assertEqual(archive.object_path(self.s,a['digest']),f);self.assertEqual(archive.lookup(self.s,self.p,a['source'])['item']['id'],a['id'])
    def test_same_device_not_counted_twice(self):
        self.add();r=archive.stats(self.s,self.p);self.assertEqual(len(r['volumes']),2);self.assertEqual(r['free'],max(x['available'] for x in r['volumes']))
    def test_new_media_uses_available_drive(self):
        v=self.add();old=storage.root_for(self.s,'default');new=storage.root_for(self.s,v);usage=shutil.disk_usage(old);unit=type(usage);actual=shutil.disk_usage
        def fake(p):return unit(1000000,999990,10) if Path(p)==old else actual(p)
        with patch('streamquiet.storage.shutil.disk_usage',side_effect=fake):a=self.put()
        self.assertEqual(a['volume'],v);self.assertTrue(archive.object_path(self.s,a['digest']).is_relative_to(new))
    def test_reserve_prevents_full_disk(self):
        with patch.dict(os.environ,{'SQ_ARCHIVE_RESERVE_BYTES':str(10**16)}):
            with self.assertRaises(ValueError):self.put()
        self.assertEqual(archive.stats(self.s,self.p)['objects'],0)
    def test_move_preserves_links_hash_and_profiles(self):
        a=self.put();v=self.add();src=archive.object_path(self.s,a['digest']);r=archive.relocate(self.s,self.p,a['id'],v);self.assertTrue(r['moved']);self.assertFalse(src.exists());self.assertEqual(archive.lookup(self.s,self.p,a['source'])['item']['volume'],v);self.assertEqual(archive.object_path(self.s,a['digest']).read_bytes(),sample());self.assertEqual(archive.stats(self.s,self.p)['objects'],1)
    def test_move_failure_keeps_source(self):
        a=self.put();v=self.add();src=archive.object_path(self.s,a['digest']);dest=storage.path_for(self.s,v,a['digest']);dest.parent.mkdir();dest.write_bytes(b'bad')
        with self.assertRaises(OSError):archive.relocate(self.s,self.p,a['id'],v)
        self.assertTrue(src.exists());self.assertEqual(archive.row(self.s,self.p,a['id'])['volume'],'default')
    def test_offline_disk_no_silent_recreation(self):
        a=self.put();v=self.add();archive.relocate(self.s,self.p,a['id'],v);root=storage.root_for(self.s,v);root.rename(self.root/'disconnected');self.assertIsNone(archive.lookup(self.s,self.p,a['source'])['item']);self.assertFalse(root.exists());self.assertFalse(next(x for x in archive.stats(self.s,self.p)['volumes'] if x['id']==v)['online']);(self.root/'disconnected').rename(root);self.assertIsNotNone(archive.lookup(self.s,self.p,a['source'])['item'])
    def test_unsafe_root_rejected(self):
        for p in ('relative',str(self.root),str(self.s.root),str(self.s.root/'nested-vol')):
            with self.assertRaises(ValueError):archive.add_volume(self.s,self.p,p)
        a=self.root/'notempty';a.mkdir();(a/'x').write_text('keep')
        with self.assertRaises(ValueError):archive.add_volume(self.s,self.p,a)
    def test_backup_strips_google_secrets(self):
        self.put()
        self.s.set_google_config(api_key='AIzaSySecretBackupKey99999',client_id='9999-test.apps.googleusercontent.com',client_secret='GOCSPX-BackupSecret99999')
        b=self.root/'backup-clean'
        backup.create(self.s.root,b)
        raw=(b/'library.sqlite3').read_bytes()
        self.assertNotIn(b'AIzaSySecretBackupKey99999',raw)
        self.assertNotIn(b'GOCSPX-BackupSecret99999',raw)
        self.assertNotIn(b'9999-test.apps.googleusercontent.com',raw)
    def test_backup_restore_multiple_volumes(self):
        a=self.put();v=self.add();archive.relocate(self.s,self.p,a['id'],v);self.put(2,'https://youtu.be/1234567890a');b=self.root/'backup';dest=self.root/'restored';r=backup.create(self.s.root,b);self.assertEqual(r['objects'],2);self.assertEqual(backup.restore(b,dest),r)
        restored=Store(dest)
        try:
            self.assertEqual(len(archive.stats(restored,self.p)['volumes']),1);self.assertEqual(archive.object_path(restored,a['digest']).read_bytes(),sample());self.assertTrue(archive.object_path(restored,a['digest']).is_relative_to(dest));self.assertIsNotNone(archive.lookup(restored,self.p,a['source'])['item'])
        finally:restored.close()
        with self.assertRaises(FileExistsError):backup.restore(b,dest)
    def test_restore_refuses_tampered(self):
        a=self.put();b=self.root/'backup';backup.create(self.s.root,b);(b/'media'/a['digest'][:2]/a['digest']).write_bytes(b'bad');dest=self.root/'restored'
        with self.assertRaises(ValueError):backup.restore(b,dest)
        self.assertFalse(dest.exists())
    def test_reattach_changed_path(self):
        a=self.put();v=self.add();archive.relocate(self.s,self.p,a['id'],v);root=storage.root_for(self.s,v);other=self.root/'renamed';root.rename(other);storage.reattach(self.s,v,other);self.assertEqual(archive.object_path(self.s,a['digest']).read_bytes(),sample())
    def test_reattach_rejects_wrong_marker(self):
        v=self.add();other=self.root/'fake';other.mkdir();(other/storage.MARKER).write_text('wrong')
        with self.assertRaises(ValueError):storage.reattach(self.s,v,other)
    def test_move_batch_resume(self):
        self.put();self.put(2,'https://youtu.be/1234567890a');v=self.add();a=storage_admin.move_batch(self.s,'default',v,1);self.assertEqual((a['moved'],a['remaining']),(1,1));b=storage_admin.move_batch(self.s,'default',v,1);self.assertEqual((b['moved'],b['remaining']),(1,0))
    def test_storage_api(self):
        r=dispatch(self.s,'archive_add_volume',{'profile':self.p,'path':str(self.root/'new')});a=self.put();x=dispatch(self.s,'archive_move',{'profile':self.p,'id':a['id'],'volume':r['id']});self.assertTrue(x['moved'])

if __name__=='__main__':unittest.main()
