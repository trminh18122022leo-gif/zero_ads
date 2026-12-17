'use strict';
const send=(action,extra={})=>window.sq.command({action,...extra});
const navButtons=[...document.querySelectorAll('#nav [data-nav-key]')];
const providerButtons=[...document.querySelectorAll('#nav [data-id]')];
const hubPages=[...document.querySelectorAll('#nav [data-hub-page]')];
const commands=[...document.querySelectorAll('[data-action]')];
const input=document.querySelector('#search input');
const ad=document.querySelector('#ad-toggle');
const count=document.querySelector('#ad-count');
const routes=document.querySelector('#routes');
const serviceSelect=document.querySelector('#search-service');
let active='hub',hubPage='home',enabled=true,rendered='',lastActive=null,sidebarExpanded=false,miniMode=false,lastStatus={};

const shortcuts={
  youtube:[['home','Trang chủ'],['shorts','Shorts'],['subscriptions','Đăng ký'],['explore','Khám phá'],['history','Lịch sử'],['playlists','Playlist'],['later','Xem sau'],['liked','Đã thích']],
  music:[['home','Trang chủ'],['explore','Khám phá'],['library','Thư viện'],['liked','Đã thích']],
  soundcloud:[['home','Trang chủ'],['discover','Khám phá'],['feed','Bảng tin'],['library','Thư viện'],['likes','Đã thích']],
  nhaccuatui:[['home','Trang chủ'],['charts','BXH'],['playlist','Playlist'],['video','Video']],
  hub:[]
};
function renderRoutes(id){
  if(rendered===id)return;rendered=id;
  routes.replaceChildren(...(shortcuts[id]||[]).map(([key,title])=>{const b=document.createElement('button');b.textContent=title;b.onclick=()=>send('route',{key});return b;}));
}

function setSidebarExpanded(next,notify=true){
  sidebarExpanded=!!next;
  document.body.classList.toggle('sidebar-expanded',sidebarExpanded);
  document.querySelector('#menu')?.setAttribute('aria-expanded',String(sidebarExpanded));
  document.querySelector('#sidebar-toggle')?.setAttribute('aria-expanded',String(sidebarExpanded));
  if(notify)send('sidebar',{expanded:sidebarExpanded});
}
function toggleSidebar(){setSidebarExpanded(!sidebarExpanded,true);}
function onActivate(el,fn){
  if(!el)return;
  el.addEventListener('click',fn);
  el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fn(e);}});
}

document.querySelector('#menu')?.addEventListener('click',toggleSidebar);
onActivate(document.querySelector('#sidebar-toggle'),toggleSidebar);
onActivate(document.querySelector('#util-collapse'),toggleSidebar);
onActivate(document.querySelector('#sidebar-search-btn'),()=>input.focus());
onActivate(document.querySelector('#sidebar-profile'),()=>send('hubPage',{page:'settings'}));
onActivate(document.querySelector('#util-save'),()=>send('hubSave'));
onActivate(document.querySelector('#util-ambient'),()=>send('ambient'));
onActivate(document.querySelector('#util-settings'),()=>send('hubPage',{page:'settings'}));

for(const b of hubPages)b.onclick=()=>send('hubPage',{page:b.dataset.hubPage});
for(const b of providerButtons)b.onclick=()=>b.dataset.id==='hub'?send('hubPage',{page:'home'}):send('select',{id:b.dataset.id});
for(const b of commands)b.onclick=()=>send(b.dataset.action);
document.querySelector('#search').onsubmit=e=>{e.preventDefault();if(input.value.trim())send('search',{query:input.value,service:serviceSelect.value});};
document.querySelector('#account').onclick=()=>send('account',{service:active==='hub'?serviceSelect.value:active});
serviceSelect.onchange=()=>input.focus();
const miniToggle=document.querySelector('#mini-toggle');
miniToggle?.addEventListener('click',()=>send('toggleMini'));

const paletteEl=document.querySelector('#sq-palette');
const paletteInput=document.querySelector('#sq-palette-input');
const paletteList=document.querySelector('#sq-palette-list');
let paletteVisible=false,paletteItems=[],paletteIdx=0;
const normFold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();

function buildPaletteCommands(){
  const s=lastStatus||{};
  return [
    {label:'Trang chủ (Hub)',hint:'Tab',run:()=>send('hubPage',{page:'home'})},
    {label:'Mở YouTube',hint:'Tab',run:()=>send('select',{id:'youtube'})},
    {label:'Mở YouTube Music',hint:'Tab',run:()=>send('select',{id:'music'})},
    {label:'Mở SoundCloud',hint:'Tab',run:()=>send('select',{id:'soundcloud'})},
    {label:'Mở NhacCuaTui',hint:'Tab',run:()=>send('select',{id:'nhaccuatui'})},
    {label:'Mở Đang phát (Trình phát nội bộ)',hint:'Hub',run:()=>send('hubPage',{page:'watch'})},
    {label:'Mở Thư viện',hint:'Hub',run:()=>send('hubPage',{page:'library'})},
    {label:'Mở Kho lưu trữ',hint:'Hub',run:()=>send('hubPage',{page:'archive'})},
    {label:'Mở Lịch sử',hint:'Hub',run:()=>send('hubPage',{page:'history'})},
    {label:'Mở Cài đặt',hint:'Hub',run:()=>send('hubPage',{page:'settings'})},
    {label:'Lưu liên kết mới',hint:'Thao tác',run:()=>send('hubSave')},
    {label:(miniMode?'Thoát ':'Bật ')+'Mini-Player nổi',hint:'Alt+M',run:()=>send('toggleMini')},
    {label:'Đổi giao diện Sáng / Tối',hint:'Hiển thị',run:()=>toggleTheme()},
    {label:'Ánh sáng nền (Ambient)',hint:s.ambientMode||'adaptive',run:()=>send('ambient')},
    {label:(s.audioOnlyEnabled?'Tắt ':'Bật ')+'Chỉ nghe âm thanh (YouTube)',hint:s.audioOnlyEnabled?'Đang bật':'Tắt',run:()=>send('audioOnly',{enabled:!s.audioOnlyEnabled})},
    {label:(s.dearrowEnabled?'Tắt ':'Bật ')+'DeArrow chuẩn hóa tiêu đề',hint:s.dearrowEnabled?'Đang bật':'Tắt',run:()=>send('dearrow',{enabled:!s.dearrowEnabled})},
    {label:'Cấu hình SponsorBlock',hint:s.sponsorEnabled?'Đang bật':'Tắt',run:()=>send('sponsor')},
    {label:(s.discordRpcEnabled?'Tắt ':'Bật ')+'Discord Rich Presence',hint:s.discordRpcEnabled?'Đang bật':'Tắt',run:()=>send('discordRpc',{enabled:!s.discordRpcEnabled})},
    {label:(s.globalMediaKeysEnabled?'Tắt ':'Bật ')+'Phím media toàn hệ thống',hint:s.globalMediaKeysEnabled?'Đang bật':'Tắt',run:()=>send('globalMediaKeys',{enabled:!s.globalMediaKeysEnabled})},
    {label:'Cấu hình bộ lọc nội dung',hint:'Adblock',run:()=>send('filterHelp')},
    {label:'Tải lại trang hiện tại',hint:'Điều hướng',run:()=>send('reload')},
  ];
}

function renderPalette(){
  if(!paletteList)return;
  const q=normFold(paletteInput?.value||'').trim();
  const all=buildPaletteCommands();
  paletteItems=q?all.filter(it=>normFold(it.label+' '+it.hint).includes(q)):all;
  paletteIdx=Math.max(0,Math.min(paletteIdx,paletteItems.length-1));
  if(!paletteItems.length){
    const empty=document.createElement('div');
    empty.className='sq-palette-empty';
    empty.textContent='Không tìm thấy lệnh phù hợp.';
    paletteList.replaceChildren(empty);
    return;
  }
  paletteList.replaceChildren(...paletteItems.map((it,i)=>{
    const btn=document.createElement('button');
    btn.type='button';
    btn.className='sq-palette-item'+(i===paletteIdx?' selected':'');
    btn.setAttribute('role','option');
    btn.setAttribute('aria-selected',String(i===paletteIdx));
    const lbl=document.createElement('span');lbl.textContent=it.label;
    const hint=document.createElement('small');hint.textContent=it.hint;
    btn.append(lbl,hint);
    btn.onmouseenter=()=>{paletteIdx=i;for(const [j,el] of [...paletteList.children].entries()){el.classList.toggle('selected',j===i);el.setAttribute('aria-selected',String(j===i));}};
    btn.onclick=()=>{closePalette();it.run();};
    return btn;
  }));
}

function openPalette(){
  if(!paletteEl||paletteVisible)return;
  paletteVisible=true;paletteIdx=0;
  paletteEl.hidden=false;
  send('palette',{open:true});
  if(paletteInput){paletteInput.value='';paletteInput.focus();}
  renderPalette();
}

function closePalette(){
  if(!paletteEl||!paletteVisible)return;
  paletteVisible=false;
  paletteEl.hidden=true;
  send('palette',{open:false});
}

paletteEl?.addEventListener('click',e=>{if(e.target===paletteEl)closePalette();});
paletteInput?.addEventListener('input',()=>{paletteIdx=0;renderPalette();});
paletteInput?.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'){e.preventDefault();if(paletteItems.length){paletteIdx=(paletteIdx+1)%paletteItems.length;renderPalette();paletteList.children[paletteIdx]?.scrollIntoView({block:'nearest'});}}
  else if(e.key==='ArrowUp'){e.preventDefault();if(paletteItems.length){paletteIdx=(paletteIdx-1+paletteItems.length)%paletteItems.length;renderPalette();paletteList.children[paletteIdx]?.scrollIntoView({block:'nearest'});}}
  else if(e.key==='Enter'){e.preventDefault();const item=paletteItems[paletteIdx];if(item){closePalette();item.run();}}
  else if(e.key==='Escape'){e.preventDefault();closePalette();}
});

document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='k'){e.preventDefault();if(paletteVisible)closePalette();input.focus();}
  else if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='p'){e.preventDefault();if(paletteVisible)closePalette();else openPalette();}
  else if(e.altKey&&!e.ctrlKey&&!e.metaKey&&e.key.toLowerCase()==='m'){e.preventDefault();send('toggleMini');}
  else if(e.key==='Escape'){if(paletteVisible)closePalette();else if(sidebarExpanded)setSidebarExpanded(false,true);}
});
window.sq.onFocusSearch?.(()=>{if(paletteVisible)closePalette();input.focus();});
window.sq.onTogglePalette?.(()=>{if(paletteVisible)closePalette();else openPalette();});

const theme=document.querySelector('#theme');
function toggleTheme(){
  document.body.classList.toggle('light');
  const next=document.body.classList.contains('light')?'light':'dark';
  try{localStorage.setItem('sq-theme',next);}catch{}
  send('theme',{theme:next});
}
try{document.body.classList.toggle('light',localStorage.getItem('sq-theme')!=='dark');}catch{document.body.classList.add('light');}
theme.onclick=toggleTheme;
onActivate(document.querySelector('#util-theme'),toggleTheme);

const ambient=document.querySelector('#ambient');ambient.onclick=()=>send('ambient');
const native=document.querySelector('#native-play'),sponsor=document.querySelector('#sponsor');
native.onclick=()=>send('native');sponsor.onclick=()=>send('sponsor');
const panel=document.querySelector('#native-controls'),toggle=document.querySelector('#native-toggle'),seek=document.querySelector('#native-seek'),volume=document.querySelector('#native-volume'),nativeTime=document.querySelector('#native-time');
const fmt=v=>Number.isFinite(v)?`${Math.floor(v/60)}:${String(Math.floor(v%60)).padStart(2,'0')}`:'—';
toggle.onclick=()=>send('nativeControl',{control:'toggle'});
seek.onchange=()=>send('nativeControl',{control:'seek',value:Number(seek.value)});
volume.onchange=()=>send('nativeControl',{control:'volume',value:Number(volume.value)});

function renderNative(s){
  const p=s.nativePlayback;panel.hidden=!s.nativeRunning;document.body.classList.toggle('native-active',!!s.nativeRunning);
  const ready=p?.connection==='ready';
  toggle.disabled=!ready||!p.loaded;seek.disabled=!ready||!p.loaded||!(p.duration>0);volume.disabled=!ready;
  toggle.textContent=p?.paused===false?'Ⅱ':'▶';
  if(p?.duration>0){seek.max=String(p.duration);if(document.activeElement!==seek)seek.value=String(Math.min(p.position||0,p.duration));}
  if(Number.isFinite(p?.volume)&&document.activeElement!==volume)volume.value=String(Math.min(p.volume,100));
  nativeTime.textContent=ready?(p.loaded?`${fmt(p.position)} / ${fmt(p.duration)}`:'Đang tải media…'):(p?.connection==='unavailable'?'IPC lỗi':'Đang kết nối…');
  panel.title=p?.error||'Trạng thái từ mpv, không phải chứng nhận không quảng cáo';
}

const retry=document.querySelector('#hub-retry');
document.querySelector('#modes').onclick=()=>{const r=document.querySelector('#modes').getBoundingClientRect();send('modes',{anchor:{x:r.left,y:r.bottom}});};
retry.onclick=()=>send('retryHub');
ad.onclick=()=>send('ads',{enabled:!enabled});
ad.oncontextmenu=e=>{e.preventDefault();send('filterHelp');};
count.onclick=()=>send('filterHelp');
count.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();send('filterHelp');}};

const hubNavParent=p=>({local:'archive',live:'home',discovery:'home',recap:'settings',engines:'settings',favorites:'library',later:'library',subscriptions:'library',playlists:'library'}[p]||p);
const tintMap={hub:[110,132,245],youtube:[235,68,94],music:[218,74,142],soundcloud:[245,112,38],nhaccuatui:[38,162,245]};
const labelMap={home:'TRANG CHỦ',youtube:'YOUTUBE',music:'YT MUSIC',soundcloud:'SOUNDCLOUD',nhaccuatui:'NHACCUATUI',watch:'ĐANG PHÁT',library:'THƯ VIỆN',archive:'KHO LƯU TRỮ',history:'LỊCH SỬ',settings:'CÀI ĐẶT'};

window.sq.onStatus(s=>{
  lastStatus=s||{};
  active=s.active;
  if(typeof s.hubPage==='string')hubPage=s.hubPage;
  miniMode=!!s.miniMode;
  document.body.classList.toggle('mini-mode',miniMode);
  miniToggle?.setAttribute('aria-pressed',String(miniMode));
  miniToggle&&(miniToggle.title=miniMode?'Thoát Mini-Player (Alt+M)':'Mini-Player nổi (Alt+M)');
  if(s.motionMode==='fluid'){document.body.classList.add('sq-motion-fluid');document.body.classList.remove('sq-motion-reduced');}
  else if(s.motionMode==='reduced'){document.body.classList.add('sq-motion-reduced');document.body.classList.remove('sq-motion-fluid');}
  if(typeof s.sidebarExpanded==='boolean'&&s.sidebarExpanded!==sidebarExpanded)setSidebarExpanded(s.sidebarExpanded,false);
  renderNative(s);
  native.disabled=!s.nativeRunning&&(!s.nativeEligible||!['youtube','music'].includes(active));
  native.textContent=s.nativeRunning?'Dừng mpv':'mpv';
  native.title=s.nativeRunning?'Dừng trình phát riêng':'Phát nội dung được phép bằng mpv (thử nghiệm)';
  sponsor.disabled=!['youtube','music'].includes(active);
  sponsor.setAttribute('aria-pressed',String(!!s.sponsorEnabled));
  sponsor.title='SponsorBlock: '+(s.sponsorStatus||'Tắt');
  sponsor.textContent=s.sponsorEnabled?'Sponsor: Bật':'Sponsor';
  ambient.setAttribute('aria-pressed',String(s.ambientMode!=='off'));
  ambient.title='Ambient: '+(s.ambientMode||'adaptive');
  if(['light','dark'].includes(s.theme))document.body.classList.toggle('light',s.theme==='light');
  document.querySelector('#audio-focus').textContent=`Âm thanh: ${ {hub:'Kho',youtube:'YouTube',music:'YT Music',soundcloud:'SoundCloud',nhaccuatui:'NhacCuaTui'}[active]||active} · ${Math.round((s.zoom||.85)*100)}%`;
  retry.hidden=s.hubState!=='failed';
  for(const b of hubPages){
    b.disabled=false;b.dataset.waiting=String(!s.hubReady);
  }
  document.body.classList.toggle('loading-page',!!s.loading);
  document.body.classList.toggle('hub-active',active==='hub'&&!s.hubReady);
  renderRoutes(active);

  const activeKey=active==='hub'?hubNavParent(hubPage):active;
  for(const b of navButtons){
    const selected=b.dataset.navKey===activeKey;
    b.setAttribute('aria-selected',String(selected));
    b.classList.toggle('active',selected);
    if(selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  }
  const vLabel=document.querySelector('#sq-util-vertical-label');
  if(vLabel)vLabel.textContent=labelMap[activeKey]||'STREAMQUIET';
  const tRgb=tintMap[active]||tintMap.hub;
  window.SQShaderTint?.(tRgb[0],tRgb[1],tRgb[2]);

  for(const b of commands){
    const a=b.dataset.action;
    b.disabled=a==='back'?!s.back:a==='forward'?!s.forward:a==='external'&&active==='hub';
  }
  if(active!==lastActive&&active!=='hub')serviceSelect.value=active;
  lastActive=active;
  input.placeholder='Tìm kiếm hoặc dán link · Ctrl K';
  document.querySelector('#workspace-title').textContent=({youtube:'YouTube',music:'YT Music',soundcloud:'SoundCloud',nhaccuatui:'NhacCuaTui',hub:'StreamQuiet'})[active]||'StreamQuiet';
  const status=document.querySelector('#status');
  status.textContent=!s.hubReady&&s.hubState==='failed'?'Hub lỗi · '+(s.hubError||'Kiểm tra Python') : !s.hubReady&&s.hubPending?'Đang mở '+s.hubPending+'…':s.loading?'Đang tải…':s.title||'Sẵn sàng';
  status.title=status.textContent;
  const indicator=document.querySelector('#status-indicator');
  indicator.hidden=!(s.loading||s.hubState==='failed');
  indicator.title=status.textContent;indicator.setAttribute('aria-label',status.textContent);indicator.dataset.loading=String(!!s.loading);

  const service=active==='music'?'youtube':active;
  const plan=s.plans?.[service]||'unknown';
  document.querySelector('#plan-label').textContent=active==='hub'?'Gói: chọn dịch vụ':`Gói: ${{unknown:'chưa rõ',free:'Free',premium:'Premium'}[plan]||'chưa rõ'}`;
  ad.disabled=active==='hub'||!s.ads||plan==='premium';
  enabled=!!s.ads?.enabled?.[service];
  const advanced=s.ads?.modes?.[service]==='advanced'&&s.ads?.engine?.ready;
  const filterName=advanced?(s.ads?.engine?.quality==='fallback'?'Ghostery (dự phòng)':s.ads?.engine?.engineName||'Nâng cao'):'Host';
  document.querySelector('#filter-state').textContent=active==='hub'?'Lọc —':enabled?filterName+': Bật':'Lọc: Tắt';
  ad.setAttribute('aria-label',document.querySelector('#filter-state').textContent);
  ad.dataset.mode=advanced?'advanced':'basic';
  ad.dataset.degraded=String(enabled&&s.ads?.modes?.[service]==='advanced'&&(!advanced||s.ads?.engine?.state==='stale'||s.ads?.engine?.quality==='fallback'));
  ad.setAttribute('aria-pressed',String(enabled));
  ad.title=(plan==='premium'?'Tắt theo gói Premium tự khai báo':enabled?'Bộ lọc nội dung; quảng cáo trong luồng vẫn có thể xuất hiện':'Bộ lọc đang tắt')+' · '+filterName+' · '+(s.ads?.engine?.reason?s.ads.engine.reason+' · ':'')+(s.ads?.engine?.lists?`Danh sách: ${s.ads.engine.lists.filter(x=>x.available).length}/${s.ads.engine.lists.length} · `:'')+(s.ads?.engine?.matchErrors?`Lỗi matcher: ${s.ads.engine.matchErrors} · `:'')+(s.ads?.counts?.[service]||0)+' request lọc · Chuột phải: cấu hình';
  count.title=(s.ads?.engine?.reason||'')+' · Nhấn để cấu hình\n'+Object.entries(s.ads?.byHost?.[service]||{}).map(([host,n])=>`${host}: ${n}`).join('\n');
  count.textContent=active==='hub'?'':`${s.ads?.counts?.[service]||0} request lọc · ${s.player?s.player.episode+' quảng cáo phát hiện · ':''}${s.ads?.engine?.updating?'đang cập nhật':filterName}`;
  count.tabIndex=active==='hub'?-1:0;
});

window.sq.onError(msg=>{
  document.querySelector('#status').textContent=msg;document.querySelector('#status').title=msg;
  const b=document.querySelector('#status-indicator');b.hidden=false;b.title=msg;b.setAttribute('aria-label',msg);b.dataset.loading='false';
});
document.querySelector('#status-indicator').onclick=()=>send('modes');
window.SQFluid?.mountAmbientShader?.();
window.SQFluid?.attachRail(document.querySelector('#nav'),'button[aria-selected=true]');
window.SQFluid?.attachDepth(document.querySelector('#nav'));
send('status');
