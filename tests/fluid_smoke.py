"""Actual Chromium spring interruption, modal close reversal, elastic edge and contrast tokens."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True)
    page=b.new_page(viewport={'width':800,'height':600});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content('''<style>body{margin:0}nav{position:relative;width:50px;display:grid;gap:5px}nav button{height:40px;width:40px} .sq-fluid-marker{position:absolute;top:0;pointer-events:none;background:purple}main{height:180px;overflow:auto;translate:var(--sq-edge-offset,none)}dialog{width:280px}</style><nav><button class="active">One</button><button>Two</button><button>Three</button></nav><button id="open">Open</button><dialog><button id="close">Close</button><p>Example</p></dialog><main><div style="height:800px">Scrollable</div></main>''')
    page.add_script_tag(content=(root/'desktop/fluid-motion.js').read_text())
    page.evaluate('''()=>{const nav=document.querySelector('nav');SQFluid.attachRail(nav,'.active');window.pick=i=>{[...nav.querySelectorAll('button')].forEach((b,j)=>b.classList.toggle('active',i===j))};window.y=()=>new DOMMatrix(getComputedStyle(document.querySelector('.sq-fluid-marker')).transform).m42;window.d=document.querySelector('dialog');document.querySelector('#open').onclick=()=>SQFluid.openDialog(d);document.querySelector('#close').onclick=()=>SQFluid.closeDialog(d);SQFluid.bindOverscroll(document.querySelector('main'));}''')
    page.evaluate('pick(2)');page.wait_for_timeout(80);before=page.evaluate('y()');assert 0<before<90,before
    page.evaluate('pick(0)');page.wait_for_timeout(16);after=page.evaluate('y()');assert abs(after-before)<45,(before,after)
    page.wait_for_timeout(1100);assert abs(page.evaluate('y()'))<.2
    page.locator('#open').click();page.wait_for_timeout(60);page.evaluate('SQFluid.closeDialog(d)');page.wait_for_timeout(40);page.evaluate('SQFluid.openDialog(d)');page.wait_for_timeout(700);assert page.evaluate('d.open && +getComputedStyle(d).opacity>.99')
    page.keyboard.press('Escape');expect(page.locator('dialog')).to_be_hidden(timeout=1800)
    page.locator('main').dispatch_event('wheel',{'deltaY':-140,'deltaMode':0});page.wait_for_timeout(48);assert page.locator('main').evaluate("e=>getComputedStyle(e).translate!=='none'");page.wait_for_timeout(1000);assert page.locator('main').evaluate("e=>getComputedStyle(e).translate==='none'")
    page.emulate_media(reduced_motion='reduce');page.evaluate('pick(2)');page.wait_for_timeout(20);assert abs(page.evaluate('y()')-90)<.2;page.locator('#open').click();page.keyboard.press('Escape');assert not page.evaluate('d.open');page.locator('main').dispatch_event('wheel',{'deltaY':-140});assert page.locator('main').evaluate("e=>getComputedStyle(e).translate==='none'")
    assert not errors,errors;b.close()
print('PASS: mid-flight spring reversal, dialog reversal + Escape, elastic wheel edge and reduced motion')
