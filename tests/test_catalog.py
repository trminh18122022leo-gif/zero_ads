import tempfile,unittest,io,wave
from pathlib import Path
from datetime import datetime,timezone
from streamquiet.core import Store
from streamquiet import archive,catalog,backup
from streamquiet.live import pacific_day
from streamquiet.server import dispatch

class CatalogTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);self.s=Store(self.root/'data');self.p=self.s.profiles()[0]['id'];self.s.add_profile('B');self.q=self.s.profiles()[-1]['id']
 def tearDown(self):self.s.close();self.tmp.cleanup()
 def save(self,title='Bài hát mùa đông',p=None):self.s.save(p or self.p,title,'https://youtu.be/abcdefghijk')
 def test_backfill_and_accents(self):
  self.save();self.assertEqual(len(catalog.search(self.s,self.p,'bai hat')['library']),1)
 def test_update_delete(self):
  self.save();catalog.init(self.s);self.save('Summer song');self.assertFalse(catalog.search(self.s,self.p,'mua')['library']);self.assertTrue(catalog.search(self.s,self.p,'sum')['library']);self.s.delete(self.p,self.s.items(self.p)[0]['id']);self.assertFalse(catalog.search(self.s,self.p,'summer')['library'])
 def test_isolation_and_query_safety(self):
  self.save('private song',self.q);self.assertFalse(catalog.search(self.s,self.p,'private')['library']);self.assertTrue(catalog.search(self.s,self.q,'private')['library']);self.assertFalse(catalog.search(self.s,self.q,'" OR *')['library'])
 def test_history(self):
  catalog.record(self.s,self.p,'youtube','Old song');self.assertEqual(catalog.suggestions(self.s,self.p,'old'),['Old song']);self.assertFalse(catalog.suggestions(self.s,self.q));self.s.set('history','0');self.assertFalse(catalog.suggestions(self.s,self.p));catalog.record(self.s,self.p,'youtube','no log');self.s.set('history','1');dispatch(self.s,'clear_history',{'profile':self.p});self.assertFalse(catalog.suggestions(self.s,self.p))
 def test_related(self):
  self.save('Summer piano');self.s.save(self.p,'Summer guitar','https://youtu.be/1234567890a');self.assertEqual([r['title'] for r in catalog.related(self.s,self.p,'Summer piano')],['Summer guitar'])
 def put(self):
  b=io.BytesIO();w=wave.open(b,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(b'\x00\x00'*800);w.close();raw=b.getvalue();return archive.put(self.s,self.p,io.BytesIO(raw),len(raw),'a.wav','Bản nhạc piano','','owned')['item']
 def test_archive_and_backup(self):
  catalog.init(self.s);a=self.put();self.assertEqual(catalog.search(self.s,self.p,'nhac piano')['archive'][0]['id'],a['id']);old=self.root/'b1';new=self.root/'b2';backup.create(self.s.root,old);self.save();backup.create(self.s.root,new,old);self.assertEqual(backup.verify(new)['objects'],1);dest=self.root/'restore';backup.restore(new,dest);other=Store(dest)
  try:self.assertTrue(catalog.search(other,self.p,'piano')['archive'])
  finally:other.close()
 def test_pacific_reset(self):
  for s,d in [('2026-12-08T07:59:00','2026-12-07'),('2026-12-08T08:00:00','2026-12-08'),('2026-07-08T07:00:00','2026-07-08')]:self.assertEqual(pacific_day(datetime.fromisoformat(s).replace(tzinfo=timezone.utc).timestamp()),d)
 def test_followed_isolated(self):
  cid='UC'+'a'*22;self.assertEqual(catalog.followed(self.s,self.p,[cid,cid]),[cid]);self.assertEqual(catalog.followed(self.s,self.q),[]);self.assertRaises(ValueError,catalog.followed,self.s,self.p,['bad'])
 def test_matching_version(self):
  self.save('Summer Piano');self.s.save(self.p,'Summer Piano Remix','https://youtu.be/1234567890a');r=catalog.match_local(self.s,self.p,'Summer Piano');self.assertEqual(r[0]['title'],'Summer Piano');self.assertFalse(r[0]['version_warning']);self.assertTrue(r[1]['version_warning'])
