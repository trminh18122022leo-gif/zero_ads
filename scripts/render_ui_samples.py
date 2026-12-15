"""Render current compact V18 source with temporary real local backend and mock desktop IPC.
Uses the maintained navigation smoke harness rather than composing two obsolete shells.
Requires Playwright and Chromium; no online provider calls or Electron runtime.
"""
from pathlib import Path
import runpy,sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
runpy.run_path(str(ROOT/'tests/navigation_smoke.py'),run_name='__main__')
