"""Actual Chromium HTML video, synthetic fixture; no provider traffic."""
import json, subprocess, tempfile, os, base64
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t:
    f=Path(t)/'clip.webm'
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=purple:s=160x90:r=10:d=8','-c:v','libvpx','-an','-y',str(f)],check=True)
    clip=f.read_bytes()
    code=subprocess.check_output(['node','-e',"process.stdout.write(require('./desktop/sponsor.cjs').script('abcdefghijk',[{start:1,end:4,duration:8}],true))"],cwd=ROOT,text=True)
    off=subprocess.check_output(['node','-e',"process.stdout.write(require('./desktop/sponsor.cjs').script(null,[],false))"],cwd=ROOT,text=True)
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),headless=True)
        page=b.new_page();page.set_content('<video muted></video>')
        page.evaluate("b64=>{const b=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));document.querySelector('video').src=URL.createObjectURL(new Blob([b],{type:'video/webm'}))}",base64.b64encode(clip).decode())
        page.wait_for_function('document.querySelector("video").readyState>=2');page.evaluate("code=>new Function('location','return '+code)({href:'https://www.youtube.com/watch?v=abcdefghijk',pathname:'/watch'})",code)
        page.evaluate('document.querySelector("video").play()');page.wait_for_function('document.querySelector("video").currentTime>=4',timeout=4000)
        assert page.evaluate('globalThis.__sqSponsor.stats().skipped')==1
        page.evaluate(off);assert page.evaluate('typeof globalThis.__sqSponsor')=='undefined';b.close()
print('PASS: real HTML video advanced across fixture sponsor interval, disabled timer; no provider traffic.')
