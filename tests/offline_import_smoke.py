"""Real local archive upload and byte-range read; Chromium UI with offline HTTP bridge."""
import json, os, re, tempfile, threading, urllib.request, urllib.error, wave, struct
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from streamquiet.core import Store
from streamquiet.server import LocalServer
from streamquiet.live import Live
from streamquiet import archive
ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
    root=Path(d); data=root/'data';data.mkdir();store=Store(data);pid=store.profiles()[0]['id'];store.close()
    a=root/'audio.wav';b=root/'duplicate.wav';bad=root/'bad.mp4'
    with wave.open(str(a),'wb') as w:
        w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(struct.pack('<h',500)*8000)
    b.write_bytes(a.read_bytes());bad.write_bytes(b'not a video file')
    s=LocalServer(data,Live(yt_key='',spotify_client=''));thread=threading.Thread(target=s.serve_forever,daemon=True);thread.start()
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True);page=browser.new_page(viewport={'width':1440,'height':900});page.set_default_timeout(8000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            web=ROOT/'streamquiet/web';html=(web/'index.html').read_text().replace('__SESSION_TOKEN__',s.token);html=re.sub(r'<link rel="stylesheet"[^>]*>','<style>'+(web/'style.css').read_text()+'</style>',html);html=re.sub(r'<script src="[^"\n]+" defer></script>','',html)
            def forward(url,body):
                assert url=='/api' or url.startswith('/archive/upload?')
                payload=body.encode() if isinstance(body,str) else bytes(body)
                req=urllib.request.Request(s.origin+url,data=payload,headers={'Origin':s.origin,'X-StreamQuiet-Token':s.token,'Content-Type':'application/json' if url=='/api' else 'application/octet-stream'})
                try:res=urllib.request.urlopen(req,timeout=8)
                except urllib.error.HTTPError as e:res=e
                with res:return {'ok':res.status==200,'data':json.load(res)}
            page.expose_function('sqFixture',forward);page.set_content(html);page.evaluate('''() => {window.fetch=async(url,opt)=>{if(url!='/api'&&!url.startsWith('/archive/upload?'))throw Error('Offline fixture');const body=typeof opt.body==='string'?opt.body:Array.from(new Uint8Array(await opt.body.arrayBuffer()));const r=await window.sqFixture(url,body);return {ok:r.ok,json:async()=>r.data};}}''')
            for name in ['media-tools.js','app.js']:page.add_script_tag(content=(web/name).read_text())
            expect(page.get_by_role('heading',name='Video, âm nhạc. Một thư viện.')).to_be_visible();page.locator('#nav [data-page=archive]').click();file=page.get_by_label('Chọn media lưu vào kho');file.set_input_files([str(a),str(b),str(bad)]);expect(page.get_by_placeholder('Tên media (không bắt buộc)')).to_be_disabled();page.locator('select').filter(has=page.get_by_role('option',name='Tôi sở hữu media',exact=True)).select_option('owned');page.get_by_role('button',name='Lưu file vào kho',exact=True).click();expect(page.get_by_text('Đã xử lý 3/3 · Lưu mới 1 · Trùng 1 · Lỗi 1',exact=False)).to_be_visible(timeout=15000);expect(page.get_by_role('heading',name='audio.wav',exact=True)).to_be_visible();assert not errors,errors;page.screenshot(path=str(ROOT/'screenshots/5_preview3_offline_import.png'));browser.close()
        store=Store(data);items=archive.list_items(store,pid)['items'];assert len(items)==1;item=items[0];store.close()
        req=urllib.request.Request(f'{s.origin}/archive/media/{s.token}/{pid}/{item["id"]}',headers={'Range':'bytes=0-43'})
        with urllib.request.urlopen(req,timeout=5) as res:assert res.status==206 and res.read()==a.read_bytes()[:44]
        print('PASS: Chromium bulk media UI, real local upload, SHA-256 duplicate, bad-file rejection, byte-range media read; no provider traffic')
    finally:s.shutdown();s.server_close();thread.join()
