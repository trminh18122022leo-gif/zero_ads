"""Actual Hub HTML/JS with real backend HTTP bridged into Chromium; simulated desktop IPC."""
import os, tempfile, threading, re, json, urllib.request, urllib.error
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from streamquiet.server import LocalServer
from streamquiet.live import Live
ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
    s=LocalServer(d,Live(yt_key='',spotify_client='')); t=threading.Thread(target=s.serve_forever,daemon=True);t.start()
    try:
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True)
            page=b.new_page(viewport={'width':1694,'height':1059});page.set_default_timeout(5000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            web=ROOT/'streamquiet/web';html=(web/'index.html').read_text().replace('__SESSION_TOKEN__',s.token);html=re.sub(r'<link rel="stylesheet"[^>]*>','<style>'+(web/'style.css').read_text()+'</style>',html);html=re.sub(r'<script src="[^"\n]+" defer></script>','',html)
            def forward(body):
                req=urllib.request.Request(s.origin+'/api',data=body.encode(),headers={'Origin':s.origin,'X-StreamQuiet-Token':s.token,'Content-Type':'application/json'})
                try:resp=urllib.request.urlopen(req,timeout=8)
                except urllib.error.HTTPError as e:resp=e
                with resp:return {'ok':resp.status==200,'data':json.load(resp)}
            page.expose_function('sqTestApi',forward);page.set_content(html);page.evaluate("""() => {window.fetch=async(url,opt)=>{if(url!='/api')throw Error('Offline fixture');const r=await window.sqTestApi(opt.body);return {ok:r.ok,json:async()=>r.data};};window.sqDesktop=true;window.selected=[];window.sqHubNavigation={onPage:fn=>window.hubPage=fn,selectProvider:id=>selected.push(id),setTheme:()=>{},onTheme:()=>{},onFocus:()=>{},ambientSettings:()=>{},runtimeHelp:()=>window.runtimeOpened=true,runtimeGet:()=>window.runtimeCb({mode:'embedded',pending:false,available:true}),onRuntime:fn=>window.runtimeCb=fn,onNotice:()=>{}};}""")
            for name in ['fluid-motion.js','media-tools.js','app.js']:page.add_script_tag(content=(web/name).read_text())
            expect(page.get_by_role('heading',name='Video, âm nhạc. Một thư viện.')).to_be_visible()
            # Runtime control is reachable even when the Hub covers the shell toolbar.
            expect(page.locator('#runtime-control')).to_have_text('Nội bộ');page.locator('#runtime-control').click();assert page.evaluate('runtimeOpened');page.evaluate("runtimeCb({mode:'embedded',pending:true,available:true})");expect(page.locator('#runtime-control')).to_have_text('Nội bộ');page.evaluate("runtimeCb({mode:'embedded',pending:false,available:true})")
            # The compact rail contains only top-level destinations.
            assert page.locator('#nav [data-page]').count()==8
            for route in ['home','watch','archive','library','history','settings']:
                page.locator(f'#nav [data-page={route}]').click();expect(page.locator('body')).to_have_attribute('data-page',route);expect(page.locator(f'#nav [data-page={route}]')).to_have_attribute('aria-current','page')
            # Secondary features remain reachable by visible controls.
            page.locator('#nav [data-page=archive]').click();page.get_by_role('button',name='Mở file trực tiếp',exact=False).click();expect(page.locator('body')).to_have_attribute('data-page','local');expect(page.locator('#nav [data-page=archive]')).to_have_attribute('aria-current','page')
            page.locator('#nav [data-page=archive]').click();assert not page.locator('details[data-tool=storage-admin]').evaluate('el=>el.open');page.locator('details[data-tool=storage-admin] summary').click();expect(page.get_by_role('heading',name='Quản lý lưu trữ trên thiết bị')).to_be_visible();page.locator('details[data-tool=storage-admin] summary').click();assert not page.locator('details[data-tool=storage-admin]').evaluate('el=>el.open')
            for route,label,parent in [('live','Live Data','home'),('recap','Thống kê','settings'),('engines','Engine & chẩn đoán','settings')]:
                page.locator('#nav [data-page=settings]').click();page.get_by_role('button',name=label,exact=False).click();expect(page.locator('body')).to_have_attribute('data-page',route);expect(page.locator(f'#nav [data-page={parent}]')).to_have_attribute('aria-current','page')
            for route,category in [('favorites','Yêu thích'),('later','Xem sau'),('subscriptions','Kênh đăng ký'),('playlists','Tất cả')]:
                page.evaluate('(r)=>hubPage(r)',route);expect(page.locator('body')).to_have_attribute('data-page','library');expect(page.locator('.collection.active')).to_contain_text(category)
            page.locator('#nav [data-page=library]').click();expect(page.locator('.collection.active')).to_contain_text('Tất cả')
            page.get_by_role('button',name='Bộ sưu tập Xem sau, 0 mục').click();expect(page.locator('.collection.active')).to_contain_text('Xem sau');page.get_by_role('button',name='+ Thêm nội dung').click();expect(page.locator('#category')).to_have_value('Xem sau');page.locator('#cancel').click()
            page.get_by_role('button',name='+ Tạo playlist').click();expect(page.locator('#category')).to_have_value('Playlist mới');page.locator('#cancel').click()
            page.evaluate("for(const r of ['home','archive','settings','library','home'])hubPage(r)");expect(page.locator('body')).to_have_attribute('data-page','home');page.wait_for_timeout(500);assert not page.locator('#screen').evaluate("el=>el.classList.contains('page-enter')")
            page.emulate_media(reduced_motion='reduce');page.evaluate("hubPage('archive')");assert page.locator('#screen').evaluate("el=>getComputedStyle(el).animationName==='none'");page.emulate_media(reduced_motion='no-preference')
            page.set_viewport_size({'width':760,'height':650});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');page.set_viewport_size({'width':1694,'height':1059})
            for route in ['youtube','music']:
                page.locator(f'#nav [data-page={route}]').click();assert page.evaluate('selected.at(-1)')==route
            expect(page.locator('#nav [data-page=spotify],#service option[value=spotify]')).to_have_count(0)
            page.evaluate("hubPage('home')");expect(page.get_by_role('heading',name='Video, âm nhạc. Một thư viện.')).to_be_visible();expect(page.locator('.service-row')).to_have_count(2)
            page.mouse.move(900,20);page.wait_for_timeout(450);page.screenshot(path=str(ROOT/'screenshots/6_preview2_home.png'))
            # Spotlight focus and stable dock, Apple-style surfaces in both themes.
            page.keyboard.press('Control+k');expect(page.locator('#search')).to_be_focused();assert page.locator('#search-form').evaluate("e=>getComputedStyle(e).boxShadow!=='none'")
            page.locator('#theme').click();expect(page.locator('body')).not_to_have_class(re.compile(r'\blight\b'));page.mouse.move(900,20);page.wait_for_timeout(450);page.screenshot(path=str(ROOT/'screenshots/6_preview2_dark.png'))
            page.locator('#theme').click();expect(page.locator('body')).to_have_class(re.compile(r'\blight\b'));page.evaluate("hubPage('archive')");expect(page.get_by_role('heading',name='Kho lưu trữ')).to_be_visible();page.mouse.move(900,20);page.wait_for_timeout(450);page.screenshot(path=str(ROOT/'screenshots/6_preview2_archive.png'))
            page.set_viewport_size({'width':720,'height':900});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');page.set_viewport_size({'width':1694,'height':1059})
            page.evaluate("hubPage('home')");page.get_by_role('button',name='＋ Lưu nội dung').click();expect(page.locator('#dialog')).to_be_visible();page.wait_for_timeout(300);page.screenshot(path=str(ROOT/'screenshots/6_preview2_dialog.png'));page.locator('#cancel').click();expect(page.locator('#dialog')).to_be_hidden()
            page.emulate_media(reduced_motion='reduce');page.evaluate("hubPage('archive')");assert page.locator('#screen').evaluate("el=>getComputedStyle(el).animationName==='none'")
            assert not errors,errors;b.close();print('PASS: bridged local HTTP backend, 8 main destinations, nested tools, legacy collection aliases, rapid switching and reduced motion, desktop bridge, two provider intents and no Spotify workspace')
    finally:s.shutdown();s.server_close();t.join()
