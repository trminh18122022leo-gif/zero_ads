"""Offline Chromium with synthetic location: no YouTube network or credentials; not an Electron preload test."""
from pathlib import Path
import os, shutil
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
source=(root/'desktop/player-filter-preload.cjs').read_text(encoding='utf-8')
function=source.split('// Preload is also tested',1)[0]
with sync_playwright() as pw:
    executable=os.environ.get('SQ_CHROMIUM') or shutil.which('chromium')
    browser=pw.chromium.launch(executable_path=executable, headless=True, args=['--no-sandbox'])
    for host in ['www.youtube.com','music.youtube.com','www.youtube.com.evil.example']:
        page=browser.new_page()
        page.set_content('<html><title>local fixture</title></html>')
        # Inject a synthetic location into the function's lexical scope; no network navigation.
        page.evaluate('(location)=>{'+function+'\nwindow.sqFixtureHook = installPlayerFilter();}', {'protocol':'https:','hostname':host,'port':''})
        expected=host in ('www.youtube.com','music.youtube.com')
        assert page.evaluate('window.sqFixtureHook') is expected
        val=page.evaluate('''()=>{const p=JSON.parse('{"videoDetails":{"videoId":"fixture"},"playabilityStatus":{"status":"OK"},"streamingData":{"formats":[1]},"adSlots":[1]}');return {ad:!!p.adSlots,formats:p.streamingData.formats.length};}''')
        assert val=={'ad':not expected,'formats':1}, val
        assert page.evaluate('JSON.parse(\'{"adSlots":[1]}\').adSlots.length')==1
        page.close()
        print('PASS: local synthetic-origin fixture '+host)
    browser.close()
