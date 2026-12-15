"""Actual Chromium Canvas/HTMLVideoElement with synthetic frames; no provider or GPU benchmark."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True)
    page=browser.new_page(viewport={'width':1100,'height':730})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content('''<html><body style="background:#17131e;color:white;font:18px Arial;margin:0"><h2 style="margin:30px">StreamQuiet — Ambient Engine test fixture</h2><video muted autoplay playsinline style="position:absolute;left:230px;top:180px;width:640px;height:360px;border-radius:12px"></video><p style="position:absolute;left:230px;top:575px">Synthetic video · no provider content</p></body></html>''')
    page.add_script_tag(path=str(ROOT/'desktop/ambient-engine.js'))
    page.evaluate('''async()=>{const c=document.createElement('canvas');c.width=640;c.height=360;const ctx=c.getContext('2d');let phase=0;const paint=()=>{ctx.fillStyle='#000';ctx.fillRect(0,0,640,360);let g=ctx.createLinearGradient(0,0,640,360);g.addColorStop(0,phase?'#10b981':'#5d45d6');g.addColorStop(1,phase?'#56aaff':'#f27665');ctx.fillStyle=g;ctx.fillRect(0,26,640,308);ctx.fillStyle='#ffffffbb';ctx.font='bold 34px Arial';ctx.fillText('StreamQuiet',212,188);};paint();const video=document.querySelector('video');video.srcObject=c.captureStream(30);await video.play();window.paintTimer=setInterval(paint,33);window.change=()=>{phase=1;paint()};window.engine=SQAmbient.install(window,document,'hub');engine.configure('adaptive',true);}''')
    page.wait_for_function("engine.snapshot().samples>=5")
    first=page.locator('[data-sq-ambient]').evaluate('(e)=>e.style.boxShadow');assert 'rgba' in first or 'rgb' in first
    page.evaluate('change()');page.wait_for_timeout(1300);second=page.locator('[data-sq-ambient]').evaluate('(e)=>e.style.boxShadow');assert first!=second
    snap=page.evaluate('engine.snapshot()');assert snap['state']=='video' and snap['samples']>5;print('Synthetic video:',snap)
    page.screenshot(path=str(ROOT/'screenshots/4_preview3_ambient_fixture.png'))
    page.evaluate("engine.configure('eco',true)");page.wait_for_timeout(500);assert page.evaluate('engine.snapshot().profile')=='eco'
    page.evaluate("engine.configure('adaptive',false)");n=page.evaluate('engine.snapshot().samples');page.wait_for_timeout(500);assert page.evaluate('engine.snapshot().samples')==n;assert page.locator('[data-sq-ambient]').evaluate('(e)=>e.style.display')=='none'
    page.evaluate("engine.configure('balanced',true)");page.wait_for_function("engine.snapshot().state==='video'");page.evaluate("document.querySelector('video').pause()");page.wait_for_timeout(900);assert page.locator('[data-sq-ambient]').evaluate('(e)=>e.style.display')=='none';assert page.evaluate('engine.snapshot().state')=='idle'
    page.emulate_media(reduced_motion='reduce');page.evaluate("document.querySelector('video').play()");page.wait_for_function("engine.snapshot().state==='video'");page.wait_for_timeout(200);n=page.evaluate('engine.snapshot().samples');page.wait_for_timeout(1400);assert page.evaluate('engine.snapshot().samples')==n
    page.evaluate("engine.configure('off',true)");assert page.evaluate('engine.snapshot().state')=='off';assert not errors,errors
    print('PASS: real video sampling, palette transition, Eco, inactive, pause, reduced motion, off.')
    # Static artwork fixture and taint fallback use simulated canvas denial; no Spotify site.
    art=browser.new_page(viewport={'width':900,'height':700});art.set_content('<div data-testid="now-playing-widget"><img width="200" height="200" src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'200\' height=\'200\'%3E%3Crect width=\'200\' height=\'200\' fill=\'%2300cc66\'/%3E%3C/svg%3E"></div>');art.add_script_tag(path=str(ROOT/'desktop/ambient-engine.js'));art.evaluate("window.engine=SQAmbient.install(window,document,'spotify');engine.configure('balanced',true)");art.wait_for_function("engine.snapshot().state==='artwork'");art.evaluate("engine.configure('off',false); const old=CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData=function(){throw new DOMException('tainted','SecurityError')};engine.configure('eco',true)");art.wait_for_function("engine.snapshot().state==='fallback'");n=art.evaluate('engine.snapshot().samples');art.wait_for_timeout(2400);assert art.evaluate('engine.snapshot().samples')==n
    print('PASS: artwork fixture and no repeated pixel read after simulated CORS denial.')
    browser.close()
