"""Optional local-only native media tools. No provider URLs or credentials passed.
External mpv window (not libmpv embedding). Explicit user invocation only.
"""
import json, math, os, re, shutil, subprocess, threading, sys
from pathlib import Path
from . import archive

LOCK=threading.Lock()
PLAYER_LOCK=threading.Lock()
PLAYER=None
PLAYER_OWNER=None

def executable(name):
    exe=name+'.exe' if os.name=='nt' else name
    bundled=(Path(sys.executable).resolve().parent.parent/'media'/exe if getattr(sys,'frozen',False) else Path(__file__).resolve().parent.parent/'runtime'/'media'/exe)
    raw=os.getenv('SQ_'+name.upper()+'_EXE','').strip() or (str(bundled) if bundled.is_file() else shutil.which(name))
    if not raw:raise ValueError(f'Cần cài {name} và cấu hình SQ_{name.upper()}_EXE.')
    if str(raw).startswith(('\\\\','//')):raise ValueError('Không hỗ trợ đường dẫn mạng UNC.')
    p=Path(raw).expanduser().resolve(strict=True)
    if str(p).startswith(('\\\\','//')):raise ValueError('Không hỗ trợ đường dẫn mạng UNC.')
    if not p.is_file() or p.name.lower() not in (name,name+'.exe'):raise ValueError('Chọn file thực thi chính thức '+name)
    return str(p)

def capabilities():
    out={}
    for n in ('mpv','ffmpeg'):
        try:executable(n);out[n]=True
        except (OSError,ValueError):out[n]=False
    return out

def media_path(store,p,id):
    r=archive.row(store,p,int(id));f=archive.object_path(store,r['digest'])
    if not f.is_file() or f.stat().st_size!=r['bytes']:raise OSError('Media không khả dụng hoặc sai kích thước')
    return f

def play(store,p,id,launcher=subprocess.Popen):
    global PLAYER,PLAYER_OWNER
    f=media_path(store,p,id);exe=executable('mpv')
    with PLAYER_LOCK:
        if PLAYER is not None and PLAYER.poll() is None:raise ValueError('Đóng cửa sổ mpv đang phát trước.')
        PLAYER=launcher([exe,'--no-config','--load-scripts=no','--ytdl=no','--hwdec=auto-safe','--force-window=yes','--',str(f)],shell=False,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        PLAYER_OWNER=p
        return {'started':True,'mode':'external-mpv','hardware':'auto-safe (not verified)'}

def stop(p):
    """Stop only the optional external process created for this profile."""
    global PLAYER,PLAYER_OWNER
    with PLAYER_LOCK:
        if PLAYER is None or PLAYER_OWNER!=p:
            return {'stopped':False}
        if PLAYER.poll() is None:
            PLAYER.terminate()
            try: PLAYER.wait(timeout=1.5)
            except subprocess.TimeoutExpired:
                PLAYER.kill();PLAYER.wait(timeout=1.5)
        PLAYER=None;PLAYER_OWNER=None
        return {'stopped':True}

def stop_all():
    """Stop any managed external player process on server shutdown."""
    global PLAYER,PLAYER_OWNER
    with PLAYER_LOCK:
        if PLAYER is not None and PLAYER.poll() is None:
            PLAYER.terminate()
            try: PLAYER.wait(timeout=1.5)
            except subprocess.TimeoutExpired:
                PLAYER.kill()
                try: PLAYER.wait(timeout=1.5)
                except subprocess.TimeoutExpired: pass
        PLAYER=None;PLAYER_OWNER=None

def measure(store,p,id,runner=subprocess.run):
    f=media_path(store,p,id);exe=executable('ffmpeg')
    if not LOCK.acquire(blocking=False):raise ValueError('Media tool đang bận')
    try:
        r=runner([exe,'-nostdin','-hide_banner','-nostats','-protocol_whitelist','file,pipe','-i',str(f),'-map','0:a:0','-vn','-sn','-dn','-af','loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json','-f','null','-'],stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,timeout=90,shell=False)
        if r.returncode:raise ValueError('FFmpeg không đo được audio')
        raw=r.stderr.decode('utf-8','replace');m=re.search(r'\{\s*"input_i"[\s\S]*?\}',raw)
        if not m:raise ValueError('Không có kết quả loudnorm')
        d=json.loads(m.group());lufs=float(d['input_i']);peak=float(d['input_tp'])
        if not all(math.isfinite(x) for x in (lufs,peak)):raise ValueError('Audio im lặng hoặc không đo được')
        gain=max(-30,min(12,-16-lufs,-1.5-peak))
        # Attenuation beyond 30 dB is not safe to clamp; refuse instead.
        if peak+gain>-1.5+1e-6:raise ValueError('Peak vượt phạm vi gain an toàn')
        return {'integrated_lufs':lufs,'true_peak_dbtp':peak,'gain_db':round(gain,2),'target_lufs':-16,'limited':abs(lufs+gain+16)>.25}
    except subprocess.TimeoutExpired:raise ValueError('Đo vượt 90 giây; thử file ngắn hơn') from None
    finally:LOCK.release()
