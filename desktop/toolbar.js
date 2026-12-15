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
let active='hub',hubPage='home',enabled=true,rendered='',lastActive=null,sidebarExpanded=false;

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

document.querySelector('#menu')?.addEventListener('click',toggleSidebar);
document.querySelector('#sidebar-toggle')?.addEventListener('click',toggleSidebar);
document.querySelector('#util-collapse')?.addEventListener('click',toggleSidebar);
document.querySelector('#sidebar-search-btn')?.addEventListener('click',()=>input.focus());
document.querySelector('#sidebar-profile')?.addEventListener('click',()=>send('hubPage',{page:'settings'}));
document.querySelector('#util-save')?.addEventListener('click',()=>send('hubSave'));
document.querySelector('#util-ambient')?.addEventListener('click',()=>send('ambient'));
document.querySelector('#util-settings')?.addEventListener('click',()=>send('hubPage',{page:'settings'}));

for(const b of hubPages)b.onclick=()=>send('hubPage',{page:b.dataset.hubPage});
for(const b of providerButtons)b.onclick=()=>b.dataset.id==='hub'?send('hubPage',{page:'home'}):send('select',{id:b.dataset.id});
for(const b of commands)b.onclick=()=>send(b.dataset.action);
document.querySelector('#search').onsubmit=e=>{e.preventDefault();if(input.value.trim())send('search',{query:input.value,service:serviceSelect.value});};
document.querySelector('#account').onclick=()=>send('account',{service:active==='hub'?serviceSelect.value:active});
serviceSelect.onchange=()=>input.focus();
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();input.focus();}
  if(e.key==='Escape'&&sidebarExpanded)setSidebarExpanded(false,true);
});
window.sq.onFocusSearch?.(()=>input.focus());

const theme=document.querySelector('#theme');
function toggleTheme(){
  document.body.classList.toggle('light');
  const next=document.body.classList.contains('light')?'light':'dark';
  try{localStorage.setItem('sq-theme',next);}catch{}
  send('theme',{theme:next});
}
try{document.body.classList.toggle('light',localStorage.getItem('sq-theme')!=='dark');}catch{document.body.classList.add('light');}
theme.onclick=toggleTheme;
document.querySelector('#util-theme')?.addEventListener('click',toggleTheme);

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

window.sq.onStatus(s=>{
  active=s.active;
  if(typeof s.hubPage==='string')hubPage=s.hubPage;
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

  // Unified active highlight across ALL 10 sidebar items (Home/Library/Archive/History/Settings + YouTube/Music/SoundCloud/NCT)
  const activeKey=active==='hub'?hubNavParent(hubPage):active;
  for(const b of navButtons){
    const selected=b.dataset.navKey===activeKey;
    b.setAttribute('aria-selected',String(selected));
    b.classList.toggle('active',selected);
    if(selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  }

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
window.SQFluid?.attachRail(document.querySelector('#nav'),'button[aria-selected=true]');
window.SQFluid?.attachDepth(document.querySelector('#nav'));
send('status');
