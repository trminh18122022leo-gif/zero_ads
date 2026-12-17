'use strict';
const {app,BrowserWindow,WebContentsView,ipcMain,shell,session,dialog,Menu,protocol,Tray,globalShortcut}=require('electron');
try{protocol?.registerSchemesAsPrivileged?.([{scheme:'sq-res',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,bypassCSP:true}}]);}catch{}
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {spawn}=require('node:child_process');
const P=require('./policy.cjs');
const F=require('./audio-focus.cjs');
const V=require('./ambient-controller.cjs');
const N=require('./native-online.cjs'), S=require('./sponsor.cjs'), I=require('./mpv-ipc.cjs');
const DeArrow=require('./dearrow.cjs'), AudioOnly=require('./audio-only.cjs'), DiscordRpc=require('./discord-rpc.cjs'), RecapTracker=require('./recap-tracker.cjs');
const sponsor=S.createController();
const dearrow=DeArrow.createController();
const audioOnly=AudioOnly.createController();
const discordRpc=DiscordRpc.createClient();
const recapTracker=RecapTracker.createTracker({getActive:()=>closing?null:active,getWebContents:id=>views.get(id)?.webContents,onTick:sample=>{const hwc=views.get('hub')?.webContents;if(hwc&&!hwc.isDestroyed())hwc.send('sq:hub-recap-tick',sample);}});
const nativeSegments=require('./native-segments.cjs').create({seek:end=>nativeOnline.control('seek',end),onStatus:()=>{if(!closing)scheduleStatus();}});let sponsorEnabled=false,sponsorStatus='Tắt',sponsorPath,sponsorSeq=0;
let dearrowEnabled=false,dearrowStatus='Tắt',dearrowSeq=0,audioOnlyEnabled=false,discordRpcEnabled=false,globalMediaKeysEnabled=false,shellPrefsPath;
function loadShellPrefs(){shellPrefsPath=path.join(app.getPath('userData'),'shell-preferences.json');try{const d=JSON.parse(fs.readFileSync(shellPrefsPath,'utf8'));dearrowEnabled=d.dearrowEnabled===true;audioOnlyEnabled=d.audioOnlyEnabled===true;discordRpcEnabled=d.discordRpcEnabled===true;globalMediaKeysEnabled=d.globalMediaKeysEnabled===true;}catch{dearrowEnabled=false;audioOnlyEnabled=false;discordRpcEnabled=false;globalMediaKeysEnabled=false;}discordRpc.setEnabled(discordRpcEnabled);}
function saveShellPrefs(){try{fs.writeFileSync(shellPrefsPath,JSON.stringify({dearrowEnabled,audioOnlyEnabled,discordRpcEnabled,globalMediaKeysEnabled}),{mode:0o600});}catch{}}
function refreshDeArrow(){const seq=++dearrowSeq;for(const [id,v] of views)if(['youtube','music'].includes(id)&&(id!==active||!dearrowEnabled))dearrow.disable(v.webContents);if(!dearrowEnabled||!['youtube','music'].includes(active)){dearrowStatus=dearrowEnabled?'Không áp dụng':'Tắt';return;}const wc=views.get(active)?.webContents;void dearrow.apply(wc,true).then(status=>{if(seq===dearrowSeq&&!closing){dearrowStatus=status;send();}});}
function refreshAudioOnly(){for(const [id,v] of views)if(id==='youtube')void audioOnly.apply(v.webContents,audioOnlyEnabled&&id===active);}
function refreshDiscordRpc(){if(!discordRpcEnabled||closing)return;const wc=views.get(active)?.webContents;discordRpc.update({service:active,title:wc&&!wc.isDestroyed()?wc.getTitle():''});}
function loadSponsor(){sponsorPath=path.join(app.getPath('userData'),'sponsor-preferences.json');try{sponsorEnabled=JSON.parse(fs.readFileSync(sponsorPath,'utf8')).enabled===true;}catch{}void nativeSegments.setEnabled(sponsorEnabled);}
function saveSponsor(){try{fs.writeFileSync(sponsorPath,JSON.stringify({enabled:sponsorEnabled}),{mode:0o600});}catch{win?.webContents.send('sq:error','Không lưu được lựa chọn SponsorBlock.');}}
function refreshSponsor(){const seq=++sponsorSeq;for(const [id,v] of views)if(['youtube','music'].includes(id)&&(id!==active||!sponsorEnabled))sponsor.disable(v.webContents);if(!sponsorEnabled||!['youtube','music'].includes(active)){sponsorStatus=sponsorEnabled?'Không áp dụng':'Tắt';return;}const wc=views.get(active)?.webContents;void sponsor.apply(wc,true).then(status=>{if(seq===sponsorSeq&&!closing){sponsorStatus=status;send();}});}
function restoreFocus(){if(closing)return;applyFocus();syncHubFocus();}
const nativeOnline=N.controller(spawn,{ipcFactory:I.create,onPlayback:state=>{if(!closing){nativeSegments.observe(state);scheduleStatus();}},onSession:id=>{if(id)void nativeSegments.start(id);else nativeSegments.stop();},mute:()=>{for(const v of views.values())F.silence(v.webContents);},unmute:restoreFocus,onState:msg=>{if(!closing){win?.webContents.send('sq:error',msg);send();}}});
async function openNative(){const owner=active,wc=views.get(owner)?.webContents;if(!wc||!['youtube','music'].includes(owner))return;const raw=wc.getURL();if(!N.videoId(raw)){win.webContents.send('sq:error','Mở một video hoặc bài hát YouTube trước.');return;}if(!nativeOnline.available()){win.webContents.send('sq:error','Chưa có mpv/yt-dlp trong gói runtime hoặc PATH. Xem BUILD_DESKTOP.md.');return;}const result=await dialog.showMessageBox(win,{type:'info',title:'Trình phát riêng (thử nghiệm)',message:'Phát nội dung công khai được phép bằng mpv?',detail:'Mở cửa sổ mpv độc lập, không dùng cookie hoặc tài khoản. Chỉ dùng cho nội dung bạn có quyền phát theo điều khoản nguồn. Không hỗ trợ DRM, nội dung trả phí, hoặc cam kết không quảng cáo. Quay lại web nếu nguồn không hỗ trợ.',buttons:['Hủy','Phát bằng mpv'],defaultId:0,cancelId:0});if(result.response!==1||closing||active!==owner||wc.getURL()!==raw)return;nativeOnline.start(raw,owner);}
async function sponsorHelp(){const result=await dialog.showMessageBox(win,{type:'info',title:'SponsorBlock',message:sponsorEnabled?'Bỏ qua tài trợ: đang bật':'Bỏ qua tài trợ: đang tắt',detail:'Dữ liệu cộng đồng cho đoạn tài trợ trong nội dung video, không phải quảng cáo YouTube. Gửi 4 ký tự đầu SHA-256 của ID đến sponsor.ajay.app (không gửi cookie). Có thể thiếu hoặc sai mốc; tắt nếu gặp lỗi.',buttons:['Đóng',sponsorEnabled?'Tắt':'Bật'],defaultId:0,cancelId:0});if(result.response===1&&!closing){sponsorEnabled=!sponsorEnabled;void nativeSegments.setEnabled(sponsorEnabled);saveSponsor();refreshSponsor();send();}}

let ambientMode='adaptive',ambientPath,ambientDialog=false,ambientSuspended=false;
let motionMode='fluid',motionPath;
function loadMotion(){motionPath=path.join(app.getPath('userData'),'motion-preferences.json');try{const m=JSON.parse(fs.readFileSync(motionPath,'utf8')).mode;motionMode=m==='reduced'?'reduced':'fluid';}catch{motionMode='fluid';}}
function saveMotion(){try{fs.writeFileSync(motionPath,JSON.stringify({mode:motionMode}),{mode:0o600});}catch{}}
function setMotionMode(next){motionMode=next==='reduced'?'reduced':'fluid';saveMotion();views.get('hub')?.webContents.send('sq:hub-motion',motionMode);send();}
function loadAmbient(){ambientPath=path.join(app.getPath('userData'),'ambient-preferences.json');try{ambientMode=V.normalize(JSON.parse(fs.readFileSync(ambientPath,'utf8')).mode);}catch{}}
function saveAmbient(){try{fs.writeFileSync(ambientPath,JSON.stringify({mode:ambientMode}),{mode:0o600});}catch{win?.webContents.send('sq:error','Không lưu được thiết lập Ambient.');}}
function refreshAmbient(){if(closing)return;for(const [id,v] of views)void V.apply(v.webContents,id,ambientMode,id===active&&!ambientSuspended,hubURL);}
async function ambientHelp(){if(ambientDialog||!win||win.isDestroyed())return;ambientDialog=true;try{const stats=await Promise.race([V.apply(views.get(active)?.webContents,active,ambientMode,!ambientSuspended,hubURL),new Promise(r=>setTimeout(()=>r(null),750))]);const labels=['Tắt','Adaptive','Eco · 12','Balanced · 24','Ultra · tối đa 60'];const result=await dialog.showMessageBox(win,{type:'info',title:'Ambient Visual Engine',message:'Ánh sáng thích ứng · '+ambientMode,detail:'Tốc độ là mục tiêu của hiệu ứng, không phải FPS video. Tự giảm chất lượng khi chậm/rớt khung hình. Chỉ chạy ở tab hiện tại; DRM/CORS có thể chỉ hiển thị màu thương hiệu. '+(stats?'Trạng thái: '+stats.state+' · '+stats.profile+' · chi phí mẫu trung bình '+Number(stats.avgCost||0).toFixed(2)+' ms · cập nhật '+Number(stats.updateFps||0).toFixed(1)+' FPS.':''),buttons:['Đóng',...labels],defaultId:0,cancelId:0});if(result.response>0&&result.response<=V.modes.length&&!closing){ambientMode=V.modes[result.response-1];saveAmbient();refreshAmbient();send();}}finally{ambientDialog=false;}}
const ZOOM=0.85;
const {RetryBudget}=require('./recovery.cjs');
const budget=new RetryBudget();let hubState='starting',retryTimer=null,startTimer=null,hubError='',hubAttempt=0;
const launchCandidates=()=>app.isPackaged?[[path.join(process.resourcesPath,'hub',process.platform==='win32'?'StreamQuietHub.exe':'StreamQuietHub'),[]]]:process.platform==='win32'?[['py',['-3']],['python',[]],['python3',[]]]:[['python3',[]],['python',[]]];
const A=require('./ads.cjs'), R=require('./routes.cjs'), M=require('./account-mode.cjs'), fs=require('node:fs');
let ads,filterEngine,settingsPath,pendingStatus,plans=M.normalize();
const cosmetic=require('./cosmetic.cjs').create({extraCss:url=>filterEngine?.cosmetics(url)||'',revision:()=>filterEngine?.snapshot().generation||0});
const procedural=require('./procedural-controller.cjs').create();
const dynamicCosmetic=require('./dom-cosmetics.cjs').create({cssFor:(url,features)=>filterEngine?.cosmetics(url,features)||'',isGenericHide:url=>filterEngine?.isGenericHide?.(url)===true});
const playerStats=new WeakMap();
function playerSender(e){try{const f=e.senderFrame,m=e.sender.mainFrame;return !!f&&!!m&&f.processId===m.processId&&f.routingId===m.routingId&&[...views.entries()].some(([id,v])=>id!=='hub'&&v.webContents===e.sender)&&!!P.serviceFor(f.url);}catch{return false;}}
ipcMain.on('sq:player-filter-policy',e=>{if(!playerSender(e)){e.returnValue={enabled:false,scriptletCalls:[],generation:0};return;}const svc=M.group(P.serviceFor(e.senderFrame.url));const a=ads?.snapshot();const enabled=!!svc&&!!a?.enabled?.[svc]&&a?.modes?.[svc]==='advanced'&&plans[svc]!=='premium';const scriptletCalls=enabled&&filterEngine?.scriptletCallsFor?filterEngine.scriptletCallsFor(e.senderFrame.url):[];e.returnValue={enabled,service:svc,scriptletCalls,generation:a?.engine?.generation||0};});
ipcMain.on('sq:player-filter-status',(e,s)=>{if(!playerSender(e)||typeof s?.hook!=='boolean'||![s.episode,s.skipCount].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000))return;playerStats.set(e.sender,{hook:s.hook,scriptletActive:s.scriptletActive===true,episode:s.episode,skipCount:s.skipCount});scheduleStatus();});
const procCache=new WeakMap();
function refreshCosmetics(snap=ads?.snapshot()){const gen=snap?.engine?.generation||0;for(const [id,v] of views){const svc=M.group(id);if(!svc)continue;const enabled=!!snap?.enabled?.[svc]&&snap?.modes?.[svc]==='advanced';void cosmetic.sync(v.webContents,enabled);dynamicCosmetic.sync(v.webContents,enabled&&id===active,gen);if(enabled&&id===active){const url=v.webContents.getURL();let cached=procCache.get(v.webContents);if(!cached||cached.url!==url||cached.gen!==gen){cached={url,gen,rules:filterEngine?.procedural(url)||[]};procCache.set(v.webContents,cached);}procedural.sync(v.webContents,cached.rules,gen);}else{procedural.sync(v.webContents,[],gen);}}}
function scheduleStatus(){if(pendingStatus)return;pendingStatus=setTimeout(()=>{pendingStatus=null;send();},250);}
const wcById=new Map();
function loadAds(){settingsPath=path.join(app.getPath('userData'),'ad-preferences.json');let initial;try{initial=JSON.parse(fs.readFileSync(settingsPath,'utf8'));}catch{}plans=M.normalize(initial?.plans);filterEngine=require('./filter-engine.cjs').create({dir:path.join(app.getPath('userData'),'content-filters'),notify:scheduleStatus,useBootstrap:true});ads=A.createController(initial?.enabled||initial,scheduleStatus,{engine:filterEngine,modes:initial?.modes,sourceFor:d=>{if(Number.isInteger(d.webContentsId)){const wc=wcById.get(d.webContentsId);if(wc&&!wc.isDestroyed())return wc.getURL();}return d.referrer;}});for(const service of ['youtube','soundcloud','nhaccuatui'])if(plans[service]==='premium')ads.set(service,false);}
let filterDialog=false;
async function exportFilterDiagnostics(){if(!win||win.isDestroyed())return;const pick=await dialog.showSaveDialog(win,{title:'Xuất chẩn đoán bộ lọc (đã ẩn danh)',defaultPath:path.join(app.getPath('downloads'),'streamquiet-runtime-diagnostics.json'),filters:[{name:'JSON',extensions:['json']}]});if(pick.canceled||!pick.filePath)return;const snap=ads?.snapshot();const payload=filterEngine?.exportDiagnostics?filterEngine.exportDiagnostics({ads:{enabled:snap?.enabled,modes:snap?.modes,counts:snap?.counts,redirected:snap?.redirected,rewritten:snap?.rewritten,guarded:snap?.guarded,dispatcher:snap?.dispatcher},player:playerStats.get(views.get(active)?.webContents)||null,plans:{...plans}}):{snapshot:snap};fs.writeFileSync(pick.filePath,JSON.stringify(payload,null,2),{mode:0o600});notice('Đã xuất chẩn đoán ẩn danh: '+path.basename(pick.filePath));}
async function filterHelp(){const service=M.group(active);if(!service||filterDialog||closing)return;filterDialog=true;try{const snap=ads.snapshot(),e=snap.engine;const result=await dialog.showMessageBox(win,{type:'info',title:'Bộ lọc nội dung',message:(snap.enabled[service]?'Đang bật':'Đang tắt')+' · '+snap.modes[service]+' · '+(e.statusCode||e.state),detail:'Engine: '+(e.engineName||'Host')+' / EasyList, EasyPrivacy, uBlock Ads/Privacy/Unbreak/Quick-Fixes, Brave Specific, ABPVN (VN). Trạng thái: '+(e.statusCode||e.state)+' ('+e.state+'). '+(e.reason||'')+(e.nativeError?' · Brave chưa sẵn sàng: '+e.nativeError+' '+(e.nativeDetail||''):'')+' · Lỗi matcher: '+(e.matchErrors||0)+' · Lần cập nhật: '+(e.updated?new Date(e.updated).toLocaleString():'chưa có')+' · Danh sách khả dụng: '+(e.lists||[]).filter(x=>x.available).length+'/'+(e.lists||[]).length+' · Đã xét: '+(e.evaluated||0)+' · Bảo vệ request: '+(snap.guarded?.[service]||0)+' · Khớp: '+(e.matched||0)+' · Redirect: '+(e.redirected||0)+' · Rewrite: '+(e.rewritten||0)+' · Resource catalog: '+(e.resourceReady?'sẵn sàng':'chưa xác minh')+' ('+(e.redirectCatalog||0)+' redirect, '+(e.scriptletCatalog||0)+' scriptlet) · Procedural native+local: '+(e.proceduralStats?.nativeBreakdown?.nativeProceduralActions||0)+'+'+(e.proceduralRules||0)+' · Scriptlet hỗ trợ: '+(e.proceduralStats?.nativeBreakdown?.nativeScriptletsSupported||0)+' · Redirect chưa hỗ trợ: '+(e.diagnostics?.outcomes?.unsupportedRedirect||0)+' · Rollback: '+(e.rollbackAvailable?'có':'không')+' · Lỗi CSS: '+(e.cosmeticErrors||0)+' · Player: '+JSON.stringify(playerStats.get(views.get(active)?.webContents)||{hook:false})+'. Đổi cấu hình cần tải lại trang để áp dụng scriptlet.',buttons:['Đóng','Nâng cao','Cơ bản','Cập nhật danh sách','Khôi phục bộ lọc trước','Xuất chẩn đoán…'],defaultId:0,cancelId:0});if(closing)return;if(result.response===1||result.response===2){ads.setMode(service,result.response===1?'advanced':'basic');saveAds();notice('Tải lại tab để áp dụng chế độ lọc player mới.');send();}else if(result.response===3){await filterEngine.refresh();send();}else if(result.response===4){const ok=await filterEngine.rollback();notice(ok?'Đã khôi phục bộ lọc trước.':'Không có bản lọc trước hoặc đang cập nhật.');send();}else if(result.response===5){await exportFilterDiagnostics();}}finally{filterDialog=false;}}
function saveAds(){try{fs.writeFileSync(settingsPath,JSON.stringify({enabled:ads.snapshot().enabled,modes:ads.snapshot().modes,plans}),{mode:0o600});}catch{win?.webContents.send('sq:error','Không lưu được cấu hình bộ lọc.');}}
const root=path.resolve(__dirname,'..'), toolbar=path.join(__dirname,'toolbar.html');
let chromeTheme=null;
let win,tray=null,active='hub',hubPage='home',sidebarExpanded=false,miniMode=false,normalBounds=null,paletteOpen=false,hubURL=null,backend,views=new Map(),closing=false,fullscreen=false;
function toggleMiniMode(next=!miniMode){
  if(!win||win.isDestroyed()||fullscreen)return;
  const target=!!next;
  if(target===miniMode)return;
  miniMode=target;
  if(miniMode){
    normalBounds=win.getBounds();
    sidebarExpanded=false;
    win.setMinimumSize(360,240);
    win.setAlwaysOnTop(true,'floating');
    const nx=Math.max(20,normalBounds.x+normalBounds.width-440);
    const ny=Math.max(20,normalBounds.y+normalBounds.height-310);
    win.setBounds({x:nx,y:ny,width:440,height:310});
  }else{
    win.setAlwaysOnTop(false);
    win.setMinimumSize(720,520);
    if(normalBounds)win.setBounds(normalBounds);
    normalBounds=null;
  }
  fit();send();
}
function dispatchMediaKey(action){
  if(closing)return;
  if(nativeOnline.running()){
    if(action==='toggle')nativeOnline.control('toggle');
    else if(action==='next'){const pos=Number(nativeOnline.status()?.position)||0;nativeOnline.control('seek',pos+10);}
    else if(action==='prev'){const pos=Number(nativeOnline.status()?.position)||0;nativeOnline.control('seek',Math.max(0,pos-10));}
    return;
  }
  const wc=views.get(active)?.webContents;
  if(!wc||wc.isDestroyed())return;
  const code=action==='toggle'
    ?"(()=>{const m=document.querySelector('video,audio');if(m){if(m.paused)m.play().catch(()=>{});else m.pause();return;}const b=document.querySelector('.ytp-play-button,tp-yt-paper-icon-button#play-pause-button,.playControl,.btn_play');b?.click();})()"
    :action==='next'
      ?"(()=>{const b=document.querySelector('.ytp-next-button,tp-yt-paper-icon-button.next-button,.skipControl__next,#next');b?.click();})()"
      :"(()=>{const b=document.querySelector('.ytp-prev-button,tp-yt-paper-icon-button.previous-button,.skipControl__previous');b?.click();})()";
  try{void wc.executeJavaScriptInIsolatedWorld?.(1018,[{code}]);}catch{}
}
function syncGlobalMediaKeys(){
  try{
    globalShortcut?.unregister?.('MediaPlayPause');
    globalShortcut?.unregister?.('MediaNextTrack');
    globalShortcut?.unregister?.('MediaPreviousTrack');
    if(globalMediaKeysEnabled){
      globalShortcut?.register?.('MediaPlayPause',()=>dispatchMediaKey('toggle'));
      globalShortcut?.register?.('MediaNextTrack',()=>dispatchMediaKey('next'));
      globalShortcut?.register?.('MediaPreviousTrack',()=>dispatchMediaKey('prev'));
    }
  }catch{}
}
function setupMediaKeysAndTray(){
  syncGlobalMediaKeys();
  try{
    const iconPath=path.join(root,'assets','icon.ico');
    if(!Tray||!fs.existsSync(iconPath))return;
    tray=new Tray(iconPath);
    tray.setToolTip('StreamQuiet 1.0.0');
    const toggleShow=()=>{if(!win||win.isDestroyed())return;if(win.isVisible()&&!win.isMinimized()){win.hide();}else{win.show();win.restore();win.focus();}};
    tray.on('click',toggleShow);
    tray.setContextMenu(Menu.buildFromTemplate([
      {label:'Hiện / Ẩn StreamQuiet',click:toggleShow},
      {label:'Mini-Player nổi (Alt+M)',click:()=>{win?.show();toggleMiniMode();}},
      {label:'Phát / Tạm dừng',click:()=>dispatchMediaKey('toggle')},
      {label:'Bài tiếp theo',click:()=>dispatchMediaKey('next')},
      {type:'separator'},
      {label:'Trang chủ (Hub)',click:()=>{win?.show();showHubPage('home');}},
      {label:'YouTube',click:()=>{win?.show();show('youtube');}},
      {label:'YouTube Music',click:()=>{win?.show();show('music');}},
      {label:'SoundCloud',click:()=>{win?.show();show('soundcloud');}},
      {label:'NhacCuaTui',click:()=>{win?.show();show('nhaccuatui');}},
      {type:'separator'},
      {label:'Thoát StreamQuiet',click:()=>app.quit()},
    ]));
  }catch{}
}
function cleanupDesktopShell(){
  try{recapTracker.stop();}catch{}
  try{discordRpc.dispose();}catch{}
  try{globalShortcut?.unregisterAll?.();}catch{}
  try{if(tray&&!tray.isDestroyed?.())tray.destroy();tray=null;}catch{}
}
// Standalone runtime. Preserve the old profile on disk, never launch Brave or import its cookies.
function loadRuntime(){try{fs.writeFileSync(path.join(app.getPath('userData'),'online-runtime.json'),JSON.stringify({mode:'embedded',pending:false}),{mode:0o600});}catch{}}
function notice(msg){if(!win||win.isDestroyed())return;win.webContents.send('sq:error',msg);views.get('hub')?.webContents.send('sq:hub-notice',msg);}
function applyFocus(options={}){if(nativeOnline.running()){for(const v of views.values())F.silence(v.webContents);}else F.applyAudioFocus(views,active,options);}
function runtimeState(filterSnap){return {mode:'embedded',pending:false,busy:false,available:true,filter:filterSnap||filterEngine?.snapshot(),player:playerStats.get(views.get(active)?.webContents)||null};}
function publishRuntime(filterSnap){views.get('hub')?.webContents.send('sq:hub-runtime',runtimeState(filterSnap));}
function syncHubFocus(){const hwc=views.get('hub')?.webContents;hwc?.send('sq:hub-focus',active==='hub'&&!nativeOnline.running());hwc?.send('sq:hub-motion',motionMode);}
let runtimeDialog=false;
async function runtimeHelp(){if(runtimeDialog||closing)return;runtimeDialog=true;try{const e=filterEngine.snapshot();const r=await dialog.showMessageBox(win,{type:'info',title:'StreamQuiet Standalone',message:'Trình phát nội bộ · '+e.engineName,detail:'Chromium đóng gói cùng StreamQuiet. Không cần Brave hoặc Chrome. Trạng thái bộ lọc: '+e.state+'. '+e.reason+' Tỷ lệ chặn quảng cáo thực tế chưa được nghiệm thu.',buttons:['Đóng','Cập nhật bộ lọc'],defaultId:0,cancelId:0});if(r.response===1&&!closing){await filterEngine.refresh();send();}}finally{runtimeDialog=false;}}
const locked=app.requestSingleInstanceLock();
if(!locked)app.quit();
const prefs={nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,webviewTag:false,navigateOnDragDrop:false};
let lastNativeLayout=false;
function send(){if(!win||win.isDestroyed())return;const adsSnap=ads?.snapshot();publishRuntime(adsSnap?.engine);refreshCosmetics(adsSnap);refreshDiscordRpc();const nativeLayout=!!nativeOnline.running();if(nativeLayout!==lastNativeLayout){lastNativeLayout=nativeLayout;fit();}const wc=views.get(active)?.webContents;win.webContents.send('sq:status',{active,hubPage,sidebarExpanded,miniMode,motionMode,hubReady:!!hubURL,hubState,hubError,hubPending:pendingHubPage?.page||null,title:wc?.getTitle()||'',back:wc?.navigationHistory.canGoBack()||false,forward:wc?.navigationHistory.canGoForward()||false,loading:wc?.isLoading()||false,fullscreen,zoom:ZOOM,audioFocus:active,theme:chromeTheme,ambientMode,sponsorEnabled,sponsorStatus:nativeOnline.running()?nativeSegments.status():sponsorStatus,dearrowEnabled,dearrowStatus,audioOnlyEnabled,discordRpcEnabled,globalMediaKeysEnabled,nativeRunning:nativeOnline.running(),nativePlayback:nativeOnline.status(),nativeEligible:!!N.videoId(wc?.getURL()),ads:adsSnap,player:playerStats.get(wc)||null,plans:{...plans}});}
function fit(){if(!win||win.isDestroyed())return;const [w,h]=win.getContentSize();for(const [id,v] of views){const selected=id===active&&!paletteOpen;if(selected)v.setBounds(P.layout(w,h,fullscreen,active,ZOOM,!!nativeOnline.running(),sidebarExpanded,miniMode));v.setVisible(selected);}}
function openSystem(raw){const u=P.externalURL(raw);if(u&&new URL(u).hostname==='open.spotify.com'){win?.webContents.send('sq:error','Spotify đã ngừng hỗ trợ.');return;}if(u)void shell.openExternal(u).catch(()=>{});}
let authWindow=null;
function openProviderAuth(raw,serviceId='youtube'){const u=P.secureURL(raw);if(!u||!P.authNavigation(u.href))return;if(authWindow&&!authWindow.isDestroyed()){authWindow.focus();return;}const partId=Object.hasOwn(P.services,serviceId)?serviceId:'youtube';const ses=session.fromPartition(P.partitionFor(partId));const w=new BrowserWindow({parent:win,width:720,height:760,title:'Đăng nhập tài khoản · StreamQuiet',webPreferences:{...prefs,session:ses}});authWindow=w;const guard=(e,d)=>{const target=typeof d==='string'?d:d?.url||e.url;if(!P.authNavigation(target)){e.preventDefault();return;}if(P.serviceFor(target)){e.preventDefault();show(P.serviceFor(target),target);w.close();}};w.webContents.on('will-navigate',guard);w.webContents.on('will-redirect',guard);w.webContents.setWindowOpenHandler(()=>({action:'deny'}));w.on('closed',()=>{authWindow=null;});void w.loadURL(u.href).catch(()=>notice('Nhà cung cấp có thể từ chối đăng nhập trong ứng dụng. Không nhập mật khẩu ở nơi khác; không có cơ chế vượt chặn.'));}
let sessionResetting=false,resetGroup=null;
async function resetProviderSession(id){
  const state=M.reset(plans,id);if(!state||sessionResetting||!win||win.isDestroyed())return;
  const labels={youtube:'YouTube và YouTube Music',soundcloud:'SoundCloud',nhaccuatui:'NhacCuaTui'};
  const label=labels[state.service]||state.service;
  sessionResetting=true;
  try{
    const answer=await dialog.showMessageBox(win,{type:'warning',title:'Xóa phiên trên thiết bị',message:'Xóa phiên '+label+' trong StreamQuiet?',detail:'Xóa cookie, cache và dữ liệu website cục bộ của dịch vụ này. Không xóa tài khoản, lịch sử trên server hoặc kho media. Phiên đăng nhập trình duyệt hệ thống không bị ảnh hưởng. Gói tự khai báo sẽ trở về chưa rõ.',buttons:['Hủy','Xóa phiên'],defaultId:0,cancelId:0});
    if(answer.response!==1||closing||win.isDestroyed())return;
    resetGroup=state.service;authWindow?.close();nativeOnline.stop();
    for(const key of M.relatedViews(id)){const v=views.get(key);if(v){win.contentView.removeChildView(v);views.delete(key);if(!v.webContents.isDestroyed())v.webContents.close();}}
    const ses=session.fromPartition(P.partitionFor(id));
    plans=state.plans;ads.set(state.service,state.enabled);saveAds();
    await ses.clearStorageData();await ses.clearCache();
    resetGroup=null;
    if(!closing&&!win.isDestroyed()){if(M.relatedViews(id).includes(active))show(active);send();win.webContents.send('sq:error','Đã xóa phiên cục bộ. Hãy đăng nhập lại bằng cách chính thức nếu được hỗ trợ.');}
  }catch{if(!closing&&!win?.isDestroyed())win.webContents.send('sq:error','Không thể xác minh đã xóa hết phiên. Hãy đóng app và thử lại.');}
  finally{resetGroup=null;sessionResetting=false;if(!closing&&!win?.isDestroyed()&&!views.has(active)&&active!=='hub')show(active);}
}
async function accountHelp(id){if(!Object.hasOwn(P.services,id))return;const service=M.group(id),titles={youtube:'YouTube / YouTube Music',soundcloud:'SoundCloud',nhaccuatui:'NhacCuaTui'},title=titles[service]||service;const loginUrls={youtube:'https://accounts.google.com/ServiceLogin?service=youtube&continue='+encodeURIComponent(P.services[id]),soundcloud:'https://soundcloud.com/signin',nhaccuatui:'https://www.nhaccuatui.com/dang-nhap'};const loginLabel=service==='youtube'?'Đăng nhập Google trong app':'Đăng nhập '+title+' trong app';const result=await dialog.showMessageBox(win,{type:'info',title:'Tài khoản '+title,message:'Tài khoản '+title,detail:'Gói tự khai báo trên thiết bị: '+plans[service]+'. Đây không phải xác nhận gói trả phí từ nhà cung cấp. Free bật bộ lọc nội dung; Premium tắt bộ lọc; Chưa rõ giữ lựa chọn thủ công. Phiên đăng nhập tách biệt an toàn theo dịch vụ, không đọc mật khẩu/cookie trong Hub.',buttons:['Đóng','Tự khai báo Free','Tự khai báo Premium','Chưa rõ gói',loginLabel,'Mở dịch vụ trong app','Xóa phiên trên thiết bị'],defaultId:0,cancelId:0});if(win?.isDestroyed()||closing)return;if(result.response>=1&&result.response<=3){const choice=M.select(plans,id,['free','premium','unknown'][result.response-1]);if(choice){plans=choice.plans;if(choice.enabled!==null)ads.set(service,choice.enabled);saveAds();send();}}if(result.response===4)openProviderAuth(loginUrls[service]||P.services[id],id);if(result.response===5)show(id);if(result.response===6)await resetProviderSession(id);}

function bindNavigation(view,id){const wc=view.webContents;
  const route=(event,raw)=>{const url=typeof raw==='string'?raw:raw?.url||event.url;if(id==='hub'&&hubURL&&P.localNavigation(url,hubURL))return;const target=P.serviceFor(url);if(id!=='hub'&&target===id)return;event.preventDefault();if(target){show(target,url);return;}if(id==='hub')openSystem(url);else openProviderAuth(url,id);};
  wc.on('will-navigate',route);wc.on('will-redirect',route);if(id!=='hub'){wc.on('did-start-navigation',(_e,_url,inPlace,main)=>{if(main&&!inPlace){playerStats.delete(wc);cosmetic.invalidate(wc);dynamicCosmetic.invalidate(wc);procedural.invalidate(wc);sponsor.disable(wc);dearrow.disable(wc);if(id===active)nativeOnline.stop();}});wc.on('did-navigate-in-page',()=>{if(id===active){nativeOnline.stop();refreshSponsor();refreshDeArrow();refreshAudioOnly();}refreshCosmetics();});}
  wc.on('before-input-event',(event,input)=>{if(id!==active||input.type!=='keyDown'||fullscreen)return;const k=input.key.toLowerCase();if((input.control||input.meta)&&!input.alt&&!input.shift&&k==='k'&&id!=='hub'){event.preventDefault();win.webContents.focus();win.webContents.send('sq:focus-search');}else if((input.control||input.meta)&&input.shift&&!input.alt&&k==='p'){event.preventDefault();win.webContents.focus();win.webContents.send('sq:toggle-palette');}else if(input.alt&&!input.control&&!input.meta&&k==='m'){event.preventDefault();toggleMiniMode();}});
  wc.setWindowOpenHandler(({url})=>{const target=P.serviceFor(url);if(target)show(target,url);else if(id==='hub')openSystem(url);else openProviderAuth(url,id);return {action:'deny'};});
  for(const ev of ['did-navigate','did-navigate-in-page','page-title-updated','did-start-loading','did-stop-loading'])wc.on(ev,send);
  wc.on('render-process-gone',()=>{if(!closing&&id===active&&win&&!win.isDestroyed())win.webContents.send('sq:error','Tiến trình trang đã dừng. Chọn Tải lại để phục hồi.');});
  wc.on('did-fail-load',(_e,code,_desc,_url,main)=>{if(main&&code!==-3&&id==='hub'&&backend){const p=backend;hubFailed(p,'Không tải được giao diện Hub');p.kill();return;}if(main&&code!==-3&&id===active&&!win.isDestroyed())win.webContents.send('sq:error','Không tải được trang. Hãy thử tải lại hoặc mở bằng trình duyệt.');});
  wc.on('enter-html-full-screen',()=>{if(id===active){fullscreen=true;fit();win.setFullScreen(true);}});
  wc.on('leave-html-full-screen',()=>{if(id===active){fullscreen=false;win.setFullScreen(false);fit();}});
}
function createView(id){const partition=id==='hub'?'sq-hub':P.partitionFor(id);const ses=session.fromPartition(partition);const svcGroup=M.group(id);if(id!=='hub'&&svcGroup)ads.attach(ses,svcGroup);ses.setPermissionRequestHandler((_wc,_permission,cb)=>cb(false));ses.setPermissionCheckHandler(()=>false);const preloadOpt=id==='hub'?{preload:path.join(__dirname,'hub-preload.cjs')}:['youtube','music','soundcloud','nhaccuatui'].includes(id)?{preload:path.join(__dirname,'player-filter-preload.cjs')}:{};const v=new WebContentsView({webPreferences:{...prefs,session:ses,...preloadOpt}});bindNavigation(v,id);F.bindAudioFocus(v.webContents,id,k=>k===active&&!nativeOnline.running());v.webContents.setZoomFactor(ZOOM);v.webContents.on('did-finish-load',()=>{if(id!=='hub'){cosmetic.invalidate(v.webContents);dynamicCosmetic.invalidate(v.webContents);procedural.invalidate(v.webContents);refreshCosmetics();}else{syncHubFocus();publishRuntime();}if(!v.webContents.isDestroyed())v.webContents.setZoomFactor(ZOOM);void V.apply(v.webContents,id,ambientMode,id===active&&!ambientSuspended,hubURL);if(id===active){refreshSponsor();refreshDeArrow();refreshAudioOnly();}});v.setVisible(false);win.contentView.addChildView(v);views.set(id,v);const wcId=v.webContents.id;if(Number.isInteger(wcId)){wcById.set(wcId,v.webContents);v.webContents.once('destroyed',()=>wcById.delete(wcId));}return v;}
const notifyNavigation=(wc,msg)=>{if(!closing&&win&&!win.isDestroyed()&&views.get(active)?.webContents===wc)win.webContents.send('sq:error',msg);};
const navigate=require('./navigation-gate.cjs').create({engine:()=>filterEngine,enabled:()=>{const a=ads?.snapshot(),g=M.group(active)||'youtube';return !!a?.enabled?.[g]&&a?.modes?.[g]==='advanced';},onWaiting:wc=>notifyNavigation(wc,'Đang chuẩn bị bộ lọc nâng cao trước khi mở trang…'),onDegraded:wc=>notifyNavigation(wc,'Bộ lọc nâng cao chưa sẵn sàng; đang dùng lọc cơ bản. Cập nhật danh sách rồi tải lại khi không phát video.')});
function show(id,url){if(resetGroup&&M.group(id)===resetGroup){win?.webContents.send('sq:error','Đang xóa phiên dịch vụ. Hãy thử lại sau.');return;}if(!Object.hasOwn(P.services,id)&&id!=='hub')return;if(id!=='hub')pendingHubPage=null;if(id==='hub'&&!hubURL){win.webContents.send('sq:error','Hub chưa khởi động. Kiểm tra cài đặt rồi mở lại app.');return;}const changed=id!==active;if(changed||url)nativeOnline.stop();if(changed&&active==='hub')views.get('hub')?.webContents.send('sq:hub-focus',false);if(changed&&fullscreen){fullscreen=false;win.setFullScreen(false);}active=id;if(changed&&!nativeOnline.running())applyFocus({pauseInactive:true});let v=views.get(id);const target=id==='hub'?hubURL:(P.serviceFor(url)===id?url:P.services[id]);if(!v){v=createView(id);navigate(v.webContents,target,id!=='hub');}else if(url&&id!=='hub'&&P.serviceFor(url)===id)navigate(v.webContents,url,true);if(nativeOnline.running()){for(const v of views.values())F.silence(v.webContents);}else applyFocus();if(changed&&id==='hub')syncHubFocus();fit();refreshAmbient();refreshSponsor();refreshDeArrow();refreshAudioOnly();send();}
const HUB_PAGES=new Set(['home','live','discovery','watch','local','archive','library','favorites','later','subscriptions','playlists','history','recap','engines','settings']);
let pendingHubPage=null;
function showHubPage(page,query=null){
 if(!HUB_PAGES.has(page))return;
 hubPage=page;
 pendingHubPage={page,query};
 if(!hubURL){if(hubState==='failed')retryHub();else if(!backend&&!retryTimer)startHub();send();return;}
 show('hub');const wc=views.get('hub')?.webContents;if(!wc)return;
 const flush=()=>{if(!wc.isDestroyed()&&active==='hub'&&pendingHubPage){const item=pendingHubPage;pendingHubPage=null;wc.send('sq:hub-page',item.page,item.query);send();}};
 if(wc.isLoadingMainFrame()||!wc.getURL())wc.once('did-finish-load',flush);else flush();
}
function removeHub(){hubURL=null;const v=views.get('hub');if(v){if(win&&!win.isDestroyed())win.contentView.removeChildView(v);if(!v.webContents.isDestroyed())v.webContents.close();views.delete('hub');}if(!closing&&win&&!win.isDestroyed()&&active==='hub'){pendingHubPage=pendingHubPage||{page:'home',query:null};fit();}}
function hubFailed(p,reason){if(backend!==p)return;backend=null;clearTimeout(startTimer);const hadURL=!!hubURL;hubError=reason||'Hub đã dừng';removeHub();if(closing)return;
 if(!hadURL&&hubAttempt+1<launchCandidates().length){hubAttempt++;startHub();return;}
 hubAttempt=0;const delay=budget.fail(Date.now());hubState=delay===null?'failed':'retrying';send();if(delay!==null)retryTimer=setTimeout(()=>{retryTimer=null;startHub();},delay);
}
function startHub(){if(closing||backend)return;clearTimeout(retryTimer);retryTimer=null;hubState='starting';send();const packaged=app.isPackaged;const [cmd,prefix]=launchCandidates()[hubAttempt];const args=packaged?['--no-open']:[...prefix,'-u','-m','streamquiet.server','--no-open'];
 const p=spawn(cmd,args,{cwd:packaged?path.dirname(cmd):root,windowsHide:true,stdio:['ignore','pipe','pipe'],shell:false,env:{...process.env,PYTHONIOENCODING:'utf-8',PYTHONUTF8:'1'}});backend=p;let buf='',errBuf='';
 p.stderr?.on('data',chunk=>{errBuf=(errBuf+chunk.toString()).slice(-4096);});
 p.stdout.on('data',chunk=>{if(hubURL||backend!==p||closing)return;buf=(buf+chunk.toString()).slice(-4096);const m=buf.match(/http:\/\/127\.0\.0\.1:\d+\/session\/[\w-]{40,64}(?=\s)/);if(m&&P.localSession(m[0])){clearTimeout(startTimer);hubURL=P.localSession(m[0]);hubState='ready';hubError='';budget.ready(Date.now());if(pendingHubPage){const {page,query}=pendingHubPage;showHubPage(page,query);}else if(active==='hub')show('hub');else send();}});
 p.on('error',e=>hubFailed(p,e?.code==='ENOENT'?'Không tìm thấy Python / Hub executable':'Không khởi chạy được Hub'));
 p.on('exit',code=>hubFailed(p,/UnicodeEncodeError/.test(errBuf)?'Lỗi mã hóa Python':/Address already in use|WinError 10048/.test(errBuf)?'Cổng Hub đang bận':/PermissionError|unable to open database/.test(errBuf)?'Không truy cập được thư mục dữ liệu':/ModuleNotFoundError/.test(errBuf)?'Thiếu module Python':`Hub đã dừng (mã ${code??'?'})`));
 startTimer=setTimeout(()=>{if(backend===p&&!hubURL){hubFailed(p,'Hub không phản hồi sau 20 giây');p.kill();}},20000);
}
function retryHub(){if(closing||backend)return;budget.reset();hubAttempt=0;startHub();}
function trustedHub(e){const v=views.get('hub');return !!(win&&!win.isDestroyed()&&v&&hubURL&&e.sender===v.webContents&&P.localNavigation(e.senderFrame?.url,hubURL));}
ipcMain.on('sq:hub-theme',(e,t)=>{if(trustedHub(e)&&['light','dark'].includes(t)){chromeTheme=t;send();}});
ipcMain.on('sq:hub-motion',(e,m)=>{if(trustedHub(e)&&['fluid','reduced'].includes(m))setMotionMode(m);});
ipcMain.on('sq:hub-page-state',(e,p)=>{if(trustedHub(e)&&HUB_PAGES.has(p)&&hubPage!==p){hubPage=p;send();}});
ipcMain.on('sq:hub-ambient',(e)=>{if(trustedHub(e)&&active==='hub')void ambientHelp().catch(()=>{});});
ipcMain.on('sq:hub-runtime-help',e=>{if(trustedHub(e))void runtimeHelp().catch(err=>notice(err.message));});
ipcMain.on('sq:hub-runtime-get',e=>{if(trustedHub(e)){publishRuntime();syncHubFocus();}});
ipcMain.on('sq:hub-open-provider',(e,url)=>{if(!trustedHub(e)||typeof url!=='string'||url.length>4096)return;const id=P.serviceFor(url);if(id)show(id,url);});
ipcMain.on('sq:hub-select',(e,id)=>{if(trustedHub(e)&&Object.hasOwn(P.services,id))show(id);});
function trusted(e){return win&&!win.isDestroyed()&&e.sender===win.webContents&&e.senderFrame?.url===pathToFileURL(toolbar).href;}
function showModes(anchor){if(!win||win.isDestroyed()||!Menu)return;const online=Object.hasOwn(P.services,active);const ytActive=['youtube','music'].includes(active);const snap=ads?.snapshot();const allowed=online&&M.canToggle(plans,active);const theme=chromeTheme==='dark'?'dark':'light';const service=online?active:'youtube';const svcGroup=M.group(service)||'youtube';const template=[
 {label:'Trình phát trực tuyến · '+'Nội bộ'+'…',click:()=>void runtimeHelp().catch(err=>notice(err.message))},
 {label:'Quay lại',enabled:!!views.get(active)?.webContents.navigationHistory.canGoBack(),click:()=>views.get(active)?.webContents.navigationHistory.goBack()},
 {label:'Tiến',enabled:!!views.get(active)?.webContents.navigationHistory.canGoForward(),click:()=>views.get(active)?.webContents.navigationHistory.goForward()},
 {label:'Tải lại',click:()=>{nativeOnline.stop();views.get(active)?.webContents.reload();}},
 {type:'separator'},
 {label:'Giao diện '+(theme==='dark'?'sáng':'tối'),click:()=>{chromeTheme=theme==='dark'?'light':'dark';views.get('hub')?.webContents.send('sq:hub-theme',chromeTheme);send();}},
 {label:'Ambient · '+ambientMode,click:()=>void ambientHelp().catch(()=>{})},
 {label:'Chuyển động mượt',type:'checkbox',checked:motionMode==='fluid',click:()=>setMotionMode(motionMode==='fluid'?'reduced':'fluid')},
 {label:'Mini-Player nổi (Alt+M)',type:'checkbox',checked:miniMode,click:()=>toggleMiniMode()},
 {label:'Bảng lệnh nhanh (Ctrl+Shift+P)',click:()=>{win?.webContents.focus();win?.webContents.send('sq:toggle-palette');}},
 {type:'separator'},
 {label:'Bộ lọc mạng',enabled:online,submenu:[{label:`${snap?.counts?.[svcGroup]||0} request đã lọc · ${snap?.engine?.ready?'Nâng cao':'Host'}`,enabled:false},{label:'Bật lọc',type:'checkbox',checked:!!snap?.enabled?.[svcGroup],enabled:allowed,click:item=>{ads.set(svcGroup,item.checked);saveAds();send();}},{label:'Cấu hình / cập nhật danh sách…',click:()=>void filterHelp().catch(()=>{})}]},
 {label:'SponsorBlock · '+(sponsorEnabled?'Bật':'Tắt'),enabled:ytActive,click:()=>void sponsorHelp().catch(()=>{})},
 {label:'DeArrow · Chuẩn hóa tiêu đề',type:'checkbox',checked:dearrowEnabled,enabled:ytActive,click:item=>{dearrowEnabled=item.checked;saveShellPrefs();refreshDeArrow();send();}},
 {label:'Chỉ nghe âm thanh (YouTube)',type:'checkbox',checked:audioOnlyEnabled,enabled:active==='youtube',click:item=>{audioOnlyEnabled=item.checked;saveShellPrefs();refreshAudioOnly();send();}},
 {label:'Discord Rich Presence',type:'checkbox',checked:discordRpcEnabled,click:item=>{discordRpcEnabled=item.checked;discordRpc.setEnabled(discordRpcEnabled);saveShellPrefs();refreshDiscordRpc();send();}},
 {label:'Phím media toàn hệ thống',type:'checkbox',checked:globalMediaKeysEnabled,click:item=>{globalMediaKeysEnabled=item.checked;saveShellPrefs();syncGlobalMediaKeys();send();}},
 {label:nativeOnline.running()?'Dừng trình phát mpv':'Phát bằng mpv (thử nghiệm)',enabled:ytActive&&(!!nativeOnline.running()||!!N.videoId(views.get(active)?.webContents.getURL())),click:()=>{if(nativeOnline.running())nativeOnline.stop();else void openNative().catch(err=>win?.webContents.send('sq:error',err.message));}},
 {type:'separator'},
 {label:'Tài khoản · '+({free:'Free',premium:'Premium',unknown:'Chưa rõ'}[plans[svcGroup]]||'Chưa rõ')+'…',click:()=>void accountHelp(service).catch(()=>{})},
 {label:'Mở trong trình duyệt',enabled:online,click:()=>openSystem(views.get(active)?.webContents.getURL()||P.services[active])},
 {label:'Khôi phục Hub',enabled:!hubURL,click:()=>showHubPage('home')}
 ];const options={window:win};if(Number.isFinite(anchor?.x)&&Number.isFinite(anchor?.y)){const [w,h]=win.getContentSize();options.x=Math.max(0,Math.min(w-1,Math.round(anchor.x*ZOOM)));options.y=Math.max(0,Math.min(h-1,Math.round(anchor.y*ZOOM)));}Menu.buildFromTemplate(template).popup(options);}
ipcMain.on('sq:command',(e,msg)=>{if(!trusted(e)||!msg||typeof msg!=='object')return;try{const wc=views.get(active)?.webContents;switch(msg.action){case 'select':show(msg.id);break;case 'hubPage':showHubPage(msg.page);break;case 'sidebar':sidebarExpanded=!!msg.expanded;fit();send();break;case 'toggleMini':toggleMiniMode(typeof msg.enabled==='boolean'?msg.enabled:!miniMode);break;case 'palette':paletteOpen=!!msg.open;fit();break;case 'dearrow':dearrowEnabled=typeof msg.enabled==='boolean'?msg.enabled:!dearrowEnabled;saveShellPrefs();refreshDeArrow();send();break;case 'audioOnly':audioOnlyEnabled=typeof msg.enabled==='boolean'?msg.enabled:!audioOnlyEnabled;saveShellPrefs();refreshAudioOnly();send();break;case 'discordRpc':discordRpcEnabled=typeof msg.enabled==='boolean'?msg.enabled:!discordRpcEnabled;discordRpc.setEnabled(discordRpcEnabled);saveShellPrefs();refreshDiscordRpc();send();break;case 'globalMediaKeys':globalMediaKeysEnabled=typeof msg.enabled==='boolean'?msg.enabled:!globalMediaKeysEnabled;saveShellPrefs();syncGlobalMediaKeys();send();break;case 'hubSave':{showHubPage('home');const hwc=views.get('hub')?.webContents;if(hwc&&!hwc.isDestroyed())hwc.send('sq:hub-action','save');break;}case 'home':if(active!=='hub')show(active,P.services[active]);break;case 'back':if(wc?.navigationHistory.canGoBack())wc.navigationHistory.goBack();break;case 'forward':if(wc?.navigationHistory.canGoForward())wc.navigationHistory.goForward();break;case 'reload':nativeOnline.stop();wc?.reload();break;case 'native':if(nativeOnline.running())nativeOnline.stop();else void openNative().catch(err=>win?.webContents.send('sq:error',err.message));break;case 'nativeControl':if(nativeOnline.running()===active)nativeOnline.control(msg.control,msg.value);break;case 'sponsor':void sponsorHelp().catch(()=>{});break;case 'external':if(active!=='hub')openSystem(wc?.getURL()||P.services[active]);break;case 'search':{if(msg.service==='all'&&typeof msg.query==='string'&&!/^(?:https?:\/\/|(?:www\.|m\.|music\.)?youtube\.com\/|youtu\.be\/|(?:www\.|m\.|on\.)?soundcloud\.com\/|(?:www\.|m\.)?nhaccuatui\.com\/|open\.spotify\.com\/)/i.test(msg.query.trim())){const q=msg.query.trim();if(!q||q.length>160)throw Error('Nhập từ khóa 1–160 ký tự.');showHubPage('discovery',q);break;}const r=P.searchTarget(active,msg.service,msg.query);show(r.service,r.url);break;}case 'account':void accountHelp(Object.hasOwn(P.services,msg.service)?msg.service:active).catch(()=>{});break;case 'route':{const url=R.route(active,msg.key);if(url)show(active,url);break;}case 'modes':showModes(msg.anchor);break;case 'filterHelp':void filterHelp().catch(()=>{});break;case 'ads':{const service=M.group(active);if(M.canToggle(plans,active)&&ads.set(service,msg.enabled)){saveAds();notice('Tải lại tab để áp dụng chế độ lọc player mới.');send();}break;}case 'theme':if(['light','dark'].includes(msg.theme)){chromeTheme=msg.theme;views.get('hub')?.webContents.send('sq:hub-theme',chromeTheme);send();}break;case 'ambient':void ambientHelp().catch(()=>{});break;case 'retryHub':retryHub();break;case 'runtimeHelp':void runtimeHelp().catch(err=>notice(err.message));break;case 'status':send();break;}}catch(err){win.webContents.send('sq:error',err.message);}});
function warmProviders(){
  try{
    app.configureHostResolver?.({enableBuiltInResolver:true,secureDnsMode:'automatic',secureDnsServers:['https://1.1.1.1/dns-query','https://8.8.8.8/dns-query']});
  }catch{}
  const targets=[
    ['youtube',['https://www.youtube.com','https://music.youtube.com','https://i.ytimg.com']],
    ['soundcloud',['https://soundcloud.com','https://a-v2.sndcdn.com','https://api-v2.soundcloud.com','https://cf-hls-media.sndcdn.com']],
    ['nhaccuatui',['https://www.nhaccuatui.com','https://www-static.nct.vn','https://stc-id.nixcdn.com','https://api.nhaccuatui.com','https://avatar-ex-swe.nixcdn.com']],
  ];
  for(const [svc,urls] of targets){
    try{
      const ses=session.fromPartition(P.partitionFor(svc));
      const svcGroup=M.group(svc);
      if(ads&&svcGroup)ads.attach(ses,svcGroup);
      for(const url of urls)ses.preconnect?.({url,numSockets:4});
    }catch{}
  }
}
if(locked)app.whenReady().then(()=>{loadRuntime();loadAds();loadAmbient();loadMotion();loadSponsor();loadShellPrefs();warmProviders();void filterEngine.start().catch(()=>{});win=new BrowserWindow({width:1440,height:900,minWidth:720,minHeight:520,backgroundColor:'#0e111a',title:'StreamQuiet',webPreferences:{...prefs,preload:path.join(__dirname,'preload.cjs')}});setupMediaKeysAndTray();recapTracker.start();win.webContents.on('before-input-event',(event,input)=>{if(input.type!=='keyDown'||fullscreen)return;const k=input.key.toLowerCase();if((input.control||input.meta)&&input.shift&&!input.alt&&k==='p'){event.preventDefault();win.webContents.send('sq:toggle-palette');}else if(input.alt&&!input.control&&!input.meta&&k==='m'){event.preventDefault();toggleMiniMode();}});win.webContents.on('will-navigate',e=>e.preventDefault());win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.on('resize',fit);win.on('minimize',()=>{ambientSuspended=true;refreshAmbient();});win.on('restore',()=>{ambientSuspended=false;refreshAmbient();});win.on('hide',()=>{ambientSuspended=true;refreshAmbient();});win.on('show',()=>{ambientSuspended=false;refreshAmbient();});win.on('leave-full-screen',()=>{fullscreen=false;fit();});win.on('closed',()=>{closing=true;cleanupDesktopShell();filterEngine?.close();nativeOnline.stop();clearTimeout(pendingStatus);clearTimeout(retryTimer);clearTimeout(startTimer);wcById.clear();for(const v of views.values())if(!v.webContents.isDestroyed())v.webContents.close();views.clear();backend?.kill();});win.webContents.setZoomFactor(ZOOM);win.webContents.once('did-finish-load',()=>{win.webContents.setZoomFactor(ZOOM);startHub();send();});void win.loadFile(toolbar);});
app.on('second-instance',()=>{if(win&&!win.isDestroyed()){if(win.isMinimized())win.restore();win.focus();}});
app.on('window-all-closed',()=>app.quit());app.on('before-quit',()=>{closing=true;cleanupDesktopShell();filterEngine?.close();nativeOnline.stop();clearTimeout(retryTimer);clearTimeout(startTimer);backend?.kill();});
