"""Synthetic tagged sponsor cards: only the designated containers are hidden."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import subprocess,os
root=Path(__file__).resolve().parents[1]
css=subprocess.check_output(['node','-e',"process.stdout.write(require('./desktop/cosmetic.cjs').CSS)"],cwd=root,text=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True)
 page=b.new_page();page.set_content('<ytd-ad-slot-renderer>Sponsored</ytd-ad-slot-renderer><ytd-promoted-sparkles-web-renderer>Promotion</ytd-promoted-sparkles-web-renderer><ytd-rich-item-renderer>Organic video</ytd-rich-item-renderer><video controls></video>')
 style=page.add_style_tag(content=css)
 assert not page.locator('ytd-ad-slot-renderer').is_visible();assert not page.locator('ytd-promoted-sparkles-web-renderer').is_visible();assert page.locator('ytd-rich-item-renderer').is_visible();assert page.locator('video').is_visible();style.evaluate('e=>e.remove()');assert page.locator('ytd-ad-slot-renderer').is_visible();b.close()
print('PASS: designated sample sponsored containers hidden, organic content and player unchanged, undo restores containers (synthetic only)')
