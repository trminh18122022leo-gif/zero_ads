"""Actual Chromium verifies fixed isolated-DOM logic on a synthetic page only."""
from pathlib import Path
import os, subprocess
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
def script(enabled):
    return subprocess.check_output(['node','-e',"process.stdout.write(require('./desktop/procedural-controller.cjs').script("+('[{selector:"ytd-ad-slot-renderer",text:"Sponsor"}]' if enabled else '[]')+"))"],cwd=root,text=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True)
    page=b.new_page();page.set_content('<ytd-ad-slot-renderer id="a">Sponsor</ytd-ad-slot-renderer><ytd-ad-slot-renderer id="b">Other</ytd-ad-slot-renderer><video controls></video>')
    page.evaluate(script(True));expect(page.locator('#a')).to_be_hidden();expect(page.locator('#b')).to_be_visible();expect(page.locator('video')).to_be_visible()
    page.evaluate("document.body.insertAdjacentHTML('beforeend','<ytd-ad-slot-renderer id=c>Sponsor</ytd-ad-slot-renderer>')");expect(page.locator('#c')).to_be_hidden()
    page.evaluate(script(False));expect(page.locator('#a')).to_be_visible();expect(page.locator('#c')).to_be_visible();b.close()
print('PASS: procedural literal filtering, dynamic insertions, reversible disable and player preservation (synthetic Chromium).')
