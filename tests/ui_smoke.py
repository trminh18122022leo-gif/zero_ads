"""Chromium UI integration: synthetic local fixtures, no remote playback claims."""
import tempfile, threading, wave, struct, math, json, os, re, subprocess, urllib.request, urllib.error
from urllib.parse import urlsplit
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from streamquiet.server import LocalServer
from streamquiet.core import Store
from streamquiet.live import Live

def main():
    with tempfile.TemporaryDirectory() as temp:
        root=Path(temp); store=Store(root);store.set('theme','dark'); pid=store.profiles()[0]['id'];store.save(pid,'Video kiểm thử','https://youtu.be/dQw4w9WgXcQ');store.save(pid,'Nhạc kiểm thử','https://music.youtube.com/watch?v=dQw4w9WgXcQ','Playlist demo');store.save(pid,'Spotify kiểm thử','https://open.spotify.com/track/abc123','Xem sau');store.close()
        wav=root/'tone.wav'
        with wave.open(str(wav),'wb') as w:
            w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(b''.join(struct.pack('<h',int(600*math.sin(2*math.pi*440*i/8000))) for i in range(24000)))
        from streamquiet.archive import put
        store=Store(root)
        with wav.open('rb') as f:put(store,pid,f,wav.stat().st_size,'tone.wav','Audio mẫu tự tạo','https://youtu.be/1234567890a','owned')
        store.close()
        def transport(url,headers=None,form=None):
            from urllib.parse import parse_qs
            ids=parse_qs(urlsplit(url).query).get('id',['abcdefghijk'])[0].split(',')
            return {'nextPageToken':'NEXT' if 'pageToken=' not in url and '/search?' in url else '', 'items':[{'id':v,'snippet':{'title':'Video mẫu '+str(i+1)},'statistics':{'viewCount':'100'}} for i,v in enumerate(ids)]}
        s=LocalServer(root,Live(transport=transport,yt_key='test',spotify_client=''));thread=threading.Thread(target=s.serve_forever,daemon=True);thread.start()
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True)
                page=browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
                page.route('https://www.youtube.com/embed/**',lambda r:r.fulfill(status=200,content_type='text/html',body='<html>Mock official player</html>'))
                page.route('https://open.spotify.com/embed/**',lambda r:r.fulfill(status=200,content_type='text/html',body='<html>Mock official player</html>'))
                if os.environ.get('SQ_TEST_BRIDGE')=='1':
                    # Offline source render. No network navigation; API calls are
                    # forwarded to the actual local server. Does not test browser CSP/origin.
                    web=Path(__file__).resolve().parents[1]/'streamquiet/web'
                    html=(web/'index.html').read_text().replace('__SESSION_TOKEN__',s.token)
                    html=re.sub(r'<link rel="stylesheet"[^>]*>','<style>'+ (web/'style.css').read_text()+'</style>',html)
                    html=re.sub(r'<script src="[^"\n]+" defer></script>','',html)
                    def forward(body):
                        req=urllib.request.Request(s.origin+'/api',data=body.encode(),headers={'Origin':s.origin,'X-StreamQuiet-Token':s.token,'Content-Type':'application/json'})
                        try:resp=urllib.request.urlopen(req,timeout=10)
                        except urllib.error.HTTPError as e:resp=e
                        with resp:return {'ok':resp.status==200,'data':json.load(resp)}
                    page.expose_function('sqTestApi',forward);page.set_content(html)
                    page.evaluate("""() => {window.fetch=async(url,opt)=>{if(url!='/api')throw Error('Offline fixture');const r=await window.sqTestApi(opt.body);return {ok:r.ok,json:async()=>r.data};}}""")
                    page.add_script_tag(content=(web/'media-tools.js').read_text())
                    page.add_script_tag(content=(web/'app.js').read_text())
                else:page.goto(s.origin+'/session/'+s.token)
                expect(page.get_by_role('heading',name='Video, âm nhạc. Một thư viện.')).to_be_visible();expect(page.get_by_text('Video kiểm thử',exact=True)).to_be_visible();
                # V18-specific UX: collapsed icon rail, keyboard search, collection filter and view mode.
                expect(page.locator('#menu')).to_have_attribute('aria-expanded','false');page.locator('#menu').click();expect(page.locator('#menu')).to_have_attribute('aria-expanded','true');page.keyboard.press('Escape');expect(page.locator('#menu')).to_have_attribute('aria-expanded','false');page.keyboard.press('Control+k');expect(page.locator('#search')).to_be_focused();
                page.locator('#nav [data-page=library]').click();page.get_by_role('button',name='Bộ sưu tập Xem sau, 1 mục').click();expect(page.locator('.library-content article')).to_have_count(1);page.get_by_role('button',name='Danh sách',exact=True).click();expect(page.locator('.grid.list-mode')).to_be_visible();page.get_by_role('button',name='Bộ sưu tập Tất cả, 3 mục').click();expect(page.locator('.library-content article')).to_have_count(3);page.get_by_role('button',name='Lưới',exact=True).click();expect(page.locator('.grid.list-mode')).to_have_count(0);
                page.set_viewport_size({'width':760,'height':650});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');page.set_viewport_size({'width':1440,'height':900});page.locator('#nav [data-page=home]').click();
                page.get_by_label('Tìm toàn văn').fill('kiem thu');page.get_by_role('button',name='Tìm trong kho').click();expect(page.get_by_text('Thư viện: 3 · Kho media: 0 (trang hiện tại)')).to_be_visible()
                page.get_by_role('button',name='Đối chiếu bản nhạc đã lưu').click();expect(page.get_by_text('Ứng viên theo tiêu đề',exact=False)).to_be_visible();page.get_by_label('Kênh theo dõi video mới').fill('UC'+'a'*22);page.get_by_role('button',name='Bật cập nhật kênh').click();expect(page.get_by_text('Chu kỳ 60 giây',exact=False)).to_be_visible();page.get_by_role('button',name='Tắt cập nhật kênh').click()
                if os.environ.get('SQ_SCREENSHOT'):page.screenshot(path=os.environ['SQ_SCREENSHOT'])
                page.locator('#nav [data-page=home]').click()
                page.get_by_role('button',name=re.compile(r'Lưu nội dung')).click();page.locator('#title').fill('Mục mới');page.locator('#url').fill('https://www.youtube.com/watch?v=abcdefghijk');page.locator('#save-form').get_by_role('button',name='Lưu',exact=True).click();expect(page.get_by_text('Mục mới',exact=True)).to_be_visible()
                page.locator('article').filter(has_text='Mục mới').get_by_role('button',name='+ Hàng đợi',exact=True).click();expect(page.locator('#queue-count')).to_have_text('1 trong hàng đợi')
                page.locator('article').filter(has_text='Video kiểm thử').get_by_role('button',name='Phát',exact=True).click();expect(page.locator('iframe')).to_have_attribute('src','https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0');expect(page.locator('#now-title')).to_have_text('Video kiểm thử')
                page.locator('#next').click();expect(page.locator('iframe')).to_have_attribute('src','https://www.youtube.com/embed/abcdefghijk?rel=0')
                expect(page.locator('#nav [data-page=spotify]')).to_have_count(0)
                page.locator('#nav [data-page=archive]').click();page.get_by_role('button',name='Mở file trực tiếp',exact=False).click();page.locator('input[type=file]').set_input_files(str(wav));expect(page.locator('audio')).to_be_visible();page.wait_for_function('document.querySelector("audio").readyState >= 2');assert page.locator('audio').evaluate('(a)=>a.duration')==3
                # Exercise the exact pause program against real HTMLMediaElement playback.
                pause_script=subprocess.check_output(['node','-p',"require('./desktop/audio-focus.cjs').PAUSE_SCRIPT"],cwd=Path(__file__).resolve().parents[1],text=True).strip()
                page.locator('audio').evaluate('(a)=>{a.currentTime=0;return a.play();}');page.wait_for_function("!document.querySelector('audio').paused");page.evaluate(pause_script);assert page.locator('audio').evaluate('(a)=>a.paused');
                page.get_by_label('Tốc độ phát').select_option('1.5');assert page.locator('audio').evaluate('(a)=>a.playbackRate')==1.5
                page.get_by_role('button',name='Bật Equalizer').click();expect(page.get_by_text('EQ 10 băng tần',exact=False)).to_be_visible();page.get_by_label('EQ 60 Hz').fill('4');expect(page.get_by_label('EQ 60 Hz')).to_have_value('4');page.get_by_role('button',name='EQ phẳng').click();expect(page.get_by_label('EQ 60 Hz')).to_have_value('0')
                lrc=root/'test.lrc';lrc.write_text('[00:00.00]Original test line\n[00:01.00]Second original line',encoding='utf-8');page.get_by_label('Lời bài hát LRC').set_input_files(str(lrc));expect(page.locator('.lyric-line')).to_contain_text(re.compile('Đã nạp|Original test line|Second original line'));page.locator('audio').evaluate('(a)=>{a.pause();a.currentTime=1.4;}');expect(page.locator('.lyric-line')).to_have_text('Second original line');page.get_by_role('button',name='Lặp local: Tắt').click();expect(page.get_by_role('button',name='Lặp local: Một')).to_be_visible();page.get_by_role('button',name='Ngẫu nhiên: Tắt').click();expect(page.get_by_role('button',name='Ngẫu nhiên: Bật')).to_be_visible()
                cue=root/'cue.vtt';cue.write_text('WEBVTT\n\n00:01.000 --> 00:02.000\nSponsored by test\n');page.get_by_label('Tìm phân đoạn từ phụ đề cục bộ').set_input_files(str(cue));expect(page.get_by_text('ứng viên từ từ khóa',exact=False)).to_be_visible();seg=root/'segments.json';seg.write_text('[{"start":1,"end":2}]');page.get_by_label('Phân đoạn cục bộ JSON').set_input_files(str(seg));page.get_by_role('button',name='Bật bỏ qua phân đoạn').click();page.locator('audio').evaluate('(a)=>{a.pause();a.currentTime=1.25;}');page.wait_for_function("document.querySelector('audio').currentTime>=2");
                if os.environ.get('SQ_PLAYER_SCREENSHOT'):page.screenshot(path=os.environ['SQ_PLAYER_SCREENSHOT'])
                for name in ['Trang chủ','YouTube','YouTube Music','Thư viện','Lịch sử','Cài đặt']:
                    page.locator('#nav').get_by_role('button',name=name,exact=True).click();expect(page.locator('#main h1').first).to_be_visible()
                page.get_by_placeholder('Tên hồ sơ mới').fill('Hồ sơ B');page.get_by_role('button',name='Tạo hồ sơ').click();expect(page.locator('#profile option')).to_have_count(2);page.locator('#profile').select_option(label='Hồ sơ B');page.locator('#nav').get_by_role('button',name='Thư viện').click();expect(page.get_by_text('Chưa có nội dung.',exact=False)).to_be_visible()
                page.locator('#theme').click();expect(page.locator('body')).to_have_class('light');
                page.locator('#nav [data-page=settings]').click();page.get_by_role('button',name='Live Data',exact=False).click();page.locator('#screen select').select_option('youtube_watchlist');page.get_by_placeholder('1–50 Video ID, phân cách dấu phẩy').fill('abcdefghijk,1234567890a');page.get_by_role('button',name='Lấy dữ liệu').click();expect(page.get_by_role('heading',name='Video mẫu 2')).to_be_visible(timeout=10000);expect(page.locator('#live-status')).to_contain_text('Vừa nhận dữ liệu');
                if os.environ.get('SQ_WATCHLIST_SCREENSHOT'):
                    page.wait_for_function("!document.querySelector('#toast').classList.contains('visible')",timeout=6500)
                    page.screenshot(path=os.environ['SQ_WATCHLIST_SCREENSHOT'])
                page.locator('#profile').select_option(label='Mặc định');page.locator('#nav [data-page=archive]').click();expect(page.get_by_role('heading',name='Kho lưu trữ')).to_be_visible();expect(page.get_by_role('heading',name='Audio mẫu tự tạo')).to_be_visible();expect(page.get_by_text('Chống trùng SHA-256',exact=True)).to_be_visible();
                page.locator('details[data-tool=storage-admin] summary').click();page.get_by_role('textbox',name='Thư mục kho mới').fill(str(root/'secondary-media'));page.get_by_role('button',name='Thêm vị trí lưu trữ').click();expect(page.locator('.storage-volume')).to_have_count(2);page.get_by_role('button',name='Chuyển file',exact=True).click();page.wait_for_function("document.querySelector('#toast').textContent.includes('Đã chuyển và xác minh')");expect(page.get_by_role('heading',name='Audio mẫu tự tạo')).to_be_visible();expect(page.locator('.storage-volume').filter(has_text='secondary-media')).to_contain_text('Đã lưu 46.9 KiB');
                if os.environ.get('SQ_STORAGE_SCREENSHOT'):
                    page.wait_for_function("!document.querySelector('#toast').classList.contains('visible')",timeout=6500);page.set_viewport_size({'width':1440,'height':1200});page.evaluate("window.scrollTo(0,0); document.querySelector('#main').scrollTop=0");page.screenshot(path=os.environ['SQ_STORAGE_SCREENSHOT']);page.set_viewport_size({'width':1440,'height':900})

                if os.environ.get('SQ_ARCHIVE_SCREENSHOT'):
                    page.wait_for_function("!document.querySelector('#toast').classList.contains('visible')",timeout=6500);page.set_viewport_size({'width':1440,'height':1450});page.screenshot(path=os.environ['SQ_ARCHIVE_SCREENSHOT']);page.set_viewport_size({'width':1440,'height':900})
                page.get_by_placeholder('Tìm trong kho theo tiêu đề hoặc link').fill('notfound');page.get_by_role('button',name='Tìm tất cả').click();expect(page.get_by_text('Không có media khớp.',exact=False)).to_be_visible();expect(page.get_by_role('heading',name='Kết quả trực tuyến · YouTube')).to_be_visible();expect(page.get_by_role('button',name='Trang kết quả tiếp theo')).to_be_visible();page.get_by_role('button',name='Trang kết quả tiếp theo').click();expect(page.get_by_role('button',name='Trang kết quả tiếp theo')).to_have_count(0);expect(page.get_by_role('button',name='Mở tìm kiếm chính thức')).to_be_visible();
                page.locator('details[data-tool=bulk-links] summary').click();page.get_by_role('textbox',name='Danh sách liên kết').fill('https://youtu.be/1234567890a\nhttps://youtu.be/abcdefghijk\nhttps://youtu.be/abcdefghijk\nhttps://example.org/no');page.get_by_role('button',name='Import hàng loạt').click();expect(page.get_by_text('Có media: 1 · Lưu link: 1 · Trùng: 1 · Không hợp lệ: 1')).to_be_visible();page.get_by_role('button',name='Kiểm tra kho',exact=True).click();expect(page.get_by_text('Đúng dung lượng: 1 · Thiếu: 0 · Sai kích thước: 0 · Không đọc được: 0')).to_be_visible();
                if os.environ.get('SQ_BULK_SCREENSHOT'):
                    page.set_viewport_size({'width':1440,'height':1600});page.screenshot(path=os.environ['SQ_BULK_SCREENSHOT']);page.set_viewport_size({'width':1440,'height':900})
                # P12: source navigation intent, not actual provider playback.
                page.evaluate("""() => {window.sqDesktop=true;window.sqOpened=[];document.addEventListener('click',e=>{const a=e.target.closest('a[target=_blank]');if(a){e.preventDefault();window.sqOpened.push(a.href);}},true);}""")
                page.locator('#service').select_option('music');page.locator('#search').fill('piano 2010');page.locator('#search-form button').click();page.wait_for_function("sqOpened.some(x=>x.startsWith('https://music.youtube.com/search?q=piano'))")
                expect(page.locator('#service option[value=spotify]')).to_have_count(0)
                page.locator('#nav [data-page=library]').click();page.locator('article').filter(has_text='Video kiểm thử').get_by_role('button',name='Phát',exact=True).click();page.wait_for_function("sqOpened.some(x=>x.includes('dQw4w9WgXcQ'))")
                page.locator('#service').select_option('archive');page.locator('#search').fill('Audio mẫu');page.locator('#search-form button').click();expect(page.get_by_role('heading',name='Kho lưu trữ')).to_be_visible();expect(page.get_by_role('heading',name='Audio mẫu tự tạo')).to_be_visible()
                # P15: retain navigation DOM, motion preference, official provider tab intent.
                page.evaluate("window.savedNav=document.querySelector('#nav [data-page=home]')")
                page.locator('#nav [data-page=home]').click();expect(page.locator('#nav [data-page=home]')).to_have_attribute('aria-current','page');assert page.evaluate("savedNav===document.querySelector('#nav [data-page=home]')")
                page.wait_for_function("!document.querySelector('#screen').classList.contains('page-enter')")
                page.emulate_media(reduced_motion='reduce');page.locator('#nav [data-page=archive]').click();expect(page.get_by_role('heading',name='Kho lưu trữ')).to_be_visible();assert page.evaluate("getComputedStyle(document.querySelector('#screen')).animationName==='none'");assert page.evaluate("!document.querySelector('#screen').classList.contains('page-enter')")
                page.locator('#nav [data-page=youtube]').click();page.wait_for_function("sqOpened.includes('https://www.youtube.com/')");page.locator('#nav [data-page=music]').click();page.wait_for_function("sqOpened.includes('https://music.youtube.com/')")
                # P2: new direct IPC intent, logos and dashboard shortcuts.
                page.evaluate("window.sqSelected=[];window.sqHubNavigation={selectProvider:id=>sqSelected.push(id)}")
                expect(page.locator('#nav [data-page=shorts]')).to_have_count(0)
                for service in ('youtube','music'):
                    expect(page.locator(f'#nav [data-page={service}] svg.provider-logo')).to_have_count(1)
                    page.locator(f'#nav [data-page={service}]').click();assert page.evaluate('sqSelected.at(-1)')==service
                page.locator('#nav [data-page=home]').click();page.locator('.service-row').filter(has_text='YouTube Music').click();assert page.evaluate('sqSelected.at(-1)')=='music'
                # Electron 85% approximation: render source at expanded logical viewport
                # then downsample to physical 1440x900 (not an Electron screenshot).
                if os.environ.get('SQ_P2_SHOTS'):
                    from PIL import Image
                    page.emulate_media(reduced_motion='no-preference');page.set_viewport_size({'width':1694,'height':1059})
                    for route,name in [('home','home'),('archive','archive')]:
                        page.locator(f'#nav [data-page={route}]').click();page.wait_for_timeout(550);page.evaluate("window.scrollTo(0,0);document.querySelector('#main').scrollTop=0;document.querySelector('#toast').classList.remove('visible')")
                        if route=='archive':expect(page.get_by_role('heading',name='Audio mẫu tự tạo')).to_be_visible()
                        out=Path(os.environ['SQ_P2_SHOTS'])/f'4_preview2_{name}_85.png';page.screenshot(path=str(out));im=Image.open(out);im.resize((1440,900),Image.Resampling.LANCZOS).save(out)
                assert not errors,errors
                browser.close();print('PASS: V18 rail, Ctrl+K, collection filter, grid/list, 760px layout, compact navigation, save, queue, mock YouTube embeds, real WAV decoding/speed, ten-band EQ, LRC timing, queue toggles, profile isolation, theme, batch watchlist, archive search and metrics, bulk import with mixed outcomes, archive health, add managed volume and move media; stable navigation DOM, reduced motion, direct official service tab intent; FTS, matching, bounded channel feed with mocked responses, local subtitle candidate and confirmed skip; brand icons, direct provider selection and actual DOM media pause; no JS errors')
        finally:s.shutdown();s.server_close();thread.join()
if __name__=='__main__':main()
