"""Chromium source + real local HTTP backend through offline bridge; provider data mocked."""
import json, os, re, tempfile, threading, urllib.request, urllib.error, wave, struct, math
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from streamquiet.core import Store
from streamquiet.server import LocalServer
from streamquiet.live import Live

ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
    store=Store(d);pid=store.profiles()[0]['id'];store.save(pid,'Piano cổ điển','https://youtu.be/abcdefghijk');store.close()
    calls=[]
    def transport(url,headers=None,form=None):
        calls.append(url);return {'items':[{'id':{'videoId':'1234567890a'},'snippet':{'title':'Piano từ API','channelTitle':'Fixture'}}]}
    live=Live(transport=transport,yt_key='fixture',spotify_client='');s=LocalServer(d,live);thread=threading.Thread(target=s.serve_forever,daemon=True);thread.start()
    try:
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True);page=b.new_page(viewport={'width':1440,'height':900});page.set_default_timeout(6000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            web=ROOT/'streamquiet/web';html=(web/'index.html').read_text().replace('__SESSION_TOKEN__',s.token);html=re.sub(r'<link rel="stylesheet"[^>]*>','<style>'+(web/'style.css').read_text()+'</style>',html);html=re.sub(r'<script src="[^"\n]+" defer></script>','',html)
            def forward(body):
                req=urllib.request.Request(s.origin+'/api',data=body.encode(),headers={'Origin':s.origin,'X-StreamQuiet-Token':s.token,'Content-Type':'application/json'})
                try:resp=urllib.request.urlopen(req,timeout=8)
                except urllib.error.HTTPError as e:resp=e
                with resp:return {'ok':resp.status==200,'data':json.load(resp)}
            page.expose_function('sqTestApi',forward);page.set_content(html);page.evaluate("""() => {window.fetch=async(url,opt)=>{if(url!='/api')throw Error('Offline fixture');const r=await window.sqTestApi(opt.body);return {ok:r.ok,json:async()=>r.data};};window.sqOpened=[];document.addEventListener('click',e=>{const a=e.target.closest('a[target=_blank]');if(a){e.preventDefault();window.sqOpened.push(a.href);}},true);window.sqHubNavigation={onPage:fn=>window.hubPage=fn};}""")
            for name in ['media-tools.js','app.js']:page.add_script_tag(content=(web/name).read_text())
            expect(page.get_by_role('heading',name='Video, âm nhạc. Một thư viện.')).to_be_visible();page.locator('#service').select_option('all');page.locator('#search').fill('piano');page.locator('#search-form button').click();expect(page.get_by_role('heading',name='Tìm kiếm đa nền tảng')).to_be_visible();expect(page.get_by_text('Piano từ API',exact=True)).to_be_visible();expect(page.get_by_text('Piano cổ điển',exact=True)).to_be_visible();assert len(calls)==1
            page.get_by_role('button',name='Mở tìm kiếm YouTube Music',exact=True).click();page.wait_for_function("sqOpened.some(x=>x.startsWith('https://music.youtube.com/search?q=piano'))");page.get_by_role('button',name='Lưu liên kết',exact=True).click();expect(page.locator('#dialog')).to_be_visible();expect(page.locator('#title')).to_have_value('Piano từ API');page.locator('#cancel').click()
            page.screenshot(path=str(ROOT/'screenshots/5_preview3_universal_search.png'))
            live.yt_key='';page.evaluate("hubPage('discovery','guitar')");expect(page.get_by_label('Tìm tất cả nguồn')).to_have_value('guitar');expect(page.get_by_text('Không có kết quả cục bộ.',exact=True)).to_be_visible();expect(page.get_by_role('button',name='Mở tìm kiếm Spotify',exact=True)).to_have_count(0);expect(page.get_by_role('button',name='Mở tìm kiếm YouTube Music',exact=True)).to_be_visible();assert len(calls)==1
            wav=Path(d)/'tone.wav'
            with wave.open(str(wav),'wb') as w:
                w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(b''.join(struct.pack('<h',int(1000*math.sin(2*math.pi*440*i/8000))) for i in range(32000)))
            page.locator('#nav [data-page=archive]').click();page.get_by_role('button',name='Mở file trực tiếp',exact=False).click();page.locator('input[type=file]').set_input_files(str(wav));expect(page.locator('audio')).to_be_visible();page.wait_for_function('document.querySelector("audio").readyState >= 2');page.get_by_role('button',name='Bật Equalizer').click();expect(page.get_by_text('EQ 10 băng tần',exact=False)).to_be_visible();assert page.locator('.eq-band input').count()==10
            eq=Path(d)/'fixture.txt';eq.write_text('GraphicEQ: 20 -2; 60 3; 1000 0; 12000 4; 20000 0');page.get_by_label('Preset GraphicEQ').set_input_files(str(eq));expect(page.get_by_label('EQ 60 Hz')).to_have_value('3');expect(page.get_by_label('EQ 12 kHz') if page.get_by_label('EQ 12 kHz').count() else page.get_by_label('EQ 12000 Hz')).to_have_value('4');page.locator('audio').evaluate('(a)=>a.play()');page.wait_for_function('document.querySelector("audio").currentTime > 0.1');page.get_by_role('button',name='EQ phẳng').click();expect(page.get_by_label('EQ 60 Hz')).to_have_value('0');page.screenshot(path=str(ROOT/'screenshots/5_preview3_eq.png'));assert not errors,errors;b.close();print('PASS: unified search with local + mocked API, fallback without key, provider navigation intent, save dialog, hub IPC query, WAV playback and 10-band GraphicEQ import; no online playback')
    finally:s.shutdown();s.server_close();thread.join()
