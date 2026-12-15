import io, os, shutil, tempfile, unittest, wave, math, struct
from unittest.mock import patch
from pathlib import Path
from streamquiet.core import Store
from streamquiet import archive,native

class NativeTests(unittest.TestCase):
 def setUp(self):
  self.t=tempfile.TemporaryDirectory();self.s=Store(self.t.name);self.p=self.s.profiles()[0]['id'];b=io.BytesIO()
  with wave.open(b,'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(b''.join(struct.pack('<h',int(5000*math.sin(i*2*math.pi*440/8000))) for i in range(24000)))
  raw=b.getvalue();self.id=archive.put(self.s,self.p,io.BytesIO(raw),len(raw),'a.wav','Tone','','owned')['item']['id']
 def tearDown(self):self.s.close();self.t.cleanup()
 @unittest.skipUnless(shutil.which('ffmpeg'),'Optional local ffmpeg unavailable')
 def test_actual_ffmpeg(self):
  r=native.measure(self.s,self.p,self.id);self.assertLess(r['integrated_lufs'],0);self.assertLessEqual(r['true_peak_dbtp']+r['gain_db'],-1.49)
 def test_mpv_command(self):
  class Proc:
   def poll(self):return 0
  with patch.object(native,'executable',return_value='mpv'),patch.object(native,'PLAYER',None):
   def launch(args,**kw):self.assertIn('--hwdec=auto-safe',args);self.assertEqual(args[-1],str(native.media_path(self.s,self.p,self.id)));self.assertFalse(kw['shell']);return Proc()
   self.assertTrue(native.play(self.s,self.p,self.id,launcher=launch)['started'])
 def test_profile_isolation(self):
  self.s.add_profile('B');q=self.s.profiles()[-1]['id'];self.assertRaises(FileNotFoundError,native.media_path,self.s,q,self.id)
 def test_stop_only_own_mpv(self):
  class Proc:
   def __init__(self):self.terminated=False;self.killed=False
   def poll(self):return 0 if self.terminated else None
   def terminate(self):self.terminated=True
   def wait(self,timeout):return 0
   def kill(self):self.killed=True
  proc=Proc()
  with patch.object(native,'PLAYER',proc),patch.object(native,'PLAYER_OWNER',self.p):
   self.assertFalse(native.stop(self.p+100)['stopped']);self.assertFalse(proc.terminated)
   self.assertTrue(native.stop(self.p)['stopped']);self.assertTrue(proc.terminated);self.assertFalse(proc.killed)
   self.assertFalse(native.stop(self.p)['stopped'])
