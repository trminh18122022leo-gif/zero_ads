"""Chromium rendering of the actual toolbar; Electron IPC simulated."""
from pathlib import Path
import re,os
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]; DESK=ROOT/'desktop'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True)
    page=b.new_page(viewport={'width':1440,'height':900});page.set_default_timeout(5000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    h=(DESK/'toolbar.html').read_text();h=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>','',h);h=re.sub(r'<link rel="stylesheet"[^>]*>','<style>'+(DESK/'toolbar.css').read_text()+'</style>',h);h=re.sub(r'<script src="[^"]+" defer></script>','',h);page.set_content(h)
    page.evaluate('''() => {window.calls=[];window.sq={command:msg=>calls.push(msg),onStatus:fn=>window.statusFn=fn,onError:fn=>window.errorFn=fn};window.emit=(id,extra={})=>statusFn({active:id,hubReady:true,hubState:'ready',title:'YouTube · Video đang xem',plans:{youtube:'unknown'},ads:{enabled:{youtube:true},modes:{youtube:'advanced'},counts:{youtube:12},engine:{ready:true,state:'ready'}},...extra});}''')
    page.add_script_tag(content=(DESK/'fluid-motion.js').read_text());page.add_script_tag(content=(DESK/'toolbar.js').read_text());page.evaluate("emit('youtube')")
    assert page.locator('.rail .provider-logo').count()==4
    assert page.locator('.rail button').count()==10
    assert page.locator('[data-id=soundcloud]').count()==1 and page.locator('[data-id=nhaccuatui]').count()==1
    assert page.locator('[data-id=spotify],#search-service option[value=spotify]').count()==0
    expect(page.locator('#modes')).to_be_visible();expect(page.locator('#native-play')).to_be_hidden();expect(page.locator('#sponsor')).to_be_hidden();expect(page.locator('#ad-toggle')).to_have_text('Nâng cao: Bật')
    page.locator('#modes').click();assert page.evaluate('calls.at(-1)')['action']=='modes';assert page.evaluate('calls.at(-1).anchor.y')>0
    page.locator('#ad-toggle').click(button='right');assert page.evaluate('calls.at(-1)')=={'action':'filterHelp'}
    page.evaluate("emit('youtube',{hubReady:false,hubState:'failed',hubError:'Không tìm thấy Python'})")
    expect(page.locator('#status')).to_contain_text('Hub lỗi');expect(page.locator('#hub-retry')).to_be_visible()
    for el in page.locator('[data-hub-page]').all():
        expect(el).to_be_enabled();key=el.get_attribute('data-hub-page');el.click();assert page.evaluate('calls.at(-1)')=={'action':'hubPage','page':key}
    page.locator('[data-id=hub]').click();assert page.evaluate('calls.at(-1)')=={'action':'hubPage','page':'home'}
    page.evaluate("emit('music')");expect(page.locator('#search-service')).to_have_value('music');page.locator('#search input').fill('piano 2010');page.locator('#search button').click();assert page.evaluate('calls.at(-1)')=={'action':'search','query':'piano 2010','service':'music'}
    page.keyboard.press('Control+k');expect(page.locator('#search input')).to_be_focused();page.evaluate("emit('music',{plans:{youtube:'premium'}})");expect(page.locator('#ad-toggle')).to_be_disabled();expect(page.locator('#plan-label')).to_contain_text('Premium')
    page.evaluate("emit('youtube',{nativeRunning:'youtube',nativePlayback:{connection:'ready',loaded:true,paused:false,duration:120,position:35,volume:55}})");expect(page.locator('#native-controls')).to_be_visible();expect(page.locator('#native-time')).to_have_text('0:35 / 2:00');page.locator('#native-toggle').click();assert page.evaluate('calls.at(-1)')=={'action':'nativeControl','control':'toggle'}
    # Pointer-driven, reversible depth on actual toolbar controls.
    page.evaluate("emit('youtube')")
    item=page.locator('[data-id=music]');item.hover();page.wait_for_timeout(380)
    depth=lambda: item.evaluate("e=>Number(e.style.getPropertyValue('--sq-depth'))")
    assert depth()>.8,depth()
    item.screenshot(path=str(ROOT/'screenshots/5_preview6_icon_hover.png'))
    page.screenshot(path=str(ROOT/'screenshots/5_preview6_hover_toolbar.png'))
    page.mouse.down();page.wait_for_timeout(320);assert depth()<-.5,depth()
    page.mouse.up();page.wait_for_timeout(360);assert depth()>.7,depth()
    page.mouse.move(600,120);page.wait_for_timeout(600);assert abs(depth())<.05,depth()
    page.emulate_media(reduced_motion='reduce');item.hover();page.wait_for_timeout(80);assert abs(depth())<.05
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate("emit('youtube')");page.locator('#search input').fill('');page.locator('#search input').blur();page.screenshot(path=str(ROOT/'screenshots/5_preview6_toolbar.png'))
    page.evaluate("emit('youtube',{theme:'dark'})");page.wait_for_timeout(350);page.screenshot(path=str(ROOT/'screenshots/5_preview6_toolbar_dark.png'));page.set_viewport_size({'width':720,'height':900});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');assert page.evaluate("document.querySelector('#ad-toggle').getBoundingClientRect().right <= innerWidth");expect(page.locator('#modes')).to_be_visible();assert not errors,errors
    page.evaluate("emit('music');emit('youtube');emit('music')");page.wait_for_timeout(950);assert page.evaluate("Math.abs(new DOMMatrix(getComputedStyle(document.querySelector('.sq-fluid-marker')).transform).m42-document.querySelector('[data-id=music]').offsetTop)<1");page.emulate_media(reduced_motion='reduce');assert page.evaluate("getComputedStyle(document.querySelector('.rail button')).transitionDuration==='0s'");b.close();print('PASS: 2 provider icons, all Hub tabs clickable when unavailable, error status, compact modes, search, premium, native transport and responsive toolbar (IPC simulated)')
