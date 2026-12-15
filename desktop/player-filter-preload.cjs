'use strict';
// Runs at document start in the sandboxed preload; no privileged API exposed to page.
// The main-world function is self-contained because Electron serializes it.
function installPlayerFilter(){
 const allowed=['www.youtube.com','youtube.com','m.youtube.com','music.youtube.com'];
 if(location.protocol!=='https:'||!allowed.includes(location.hostname)||location.port)return false;
 const fields=['adPlacements','playerAds','adSlots','adBreakHeartbeatParams'];
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 // Only ordinary successful player responses. Never touch stream URLs, DRM, login or entitlement.
 function prune(o){try{if(!o||typeof o!=='object'||Array.isArray(o)||!own(o,'videoDetails')||!own(o,'playabilityStatus')||o.playabilityStatus?.status!=='OK'||!o.videoDetails||typeof o.videoDetails.videoId!=='string'||!o.streamingData||typeof o.streamingData!=='object')return o;for(const k of fields)if(own(o,k))delete o[k];}catch{}return o;}
 // Initial player response is often assigned directly, without JSON.parse or fetch.
 // Hook only configurable ordinary own data properties; leave accessors untouched.
 try{const key='ytInitialPlayerResponse',desc=Object.getOwnPropertyDescriptor(globalThis,key);if(!desc||desc.configurable&&Object.hasOwn(desc,'value')&&desc.writable){let value=prune(desc?.value);Object.defineProperty(globalThis,key,{configurable:true,enumerable:desc?.enumerable??true,get(){return value;},set(v){value=prune(v);}});}}catch{}
 const originalParse=JSON.parse;
 const originalJson=Response.prototype.json;
 const isPlayerEndpoint=raw=>{try{const u=new URL(raw);return u.protocol==='https:'&&allowed.includes(u.hostname)&&!u.port&&u.pathname==='/youtubei/v1/player';}catch{return false;}};
 try{JSON.parse=function(...args){return prune(Reflect.apply(originalParse,this,args));};}catch{}
 try{Response.prototype.json=function(...args){const eligible=isPlayerEndpoint(this.url);const p=Reflect.apply(originalJson,this,args);return eligible?p.then(prune):p;};}catch{}
 // Some clients use XHR responseType=json. Do not change responseText or other endpoint data.
 try{if(typeof XMLHttpRequest!=='undefined'){const proto=XMLHttpRequest.prototype,d=Object.getOwnPropertyDescriptor(proto,'response');if(d?.configurable&&typeof d.get==='function')Object.defineProperty(proto,'response',{...d,get(){const result=Reflect.apply(d.get,this,[]);return this.responseType==='json'&&isPlayerEndpoint(this.responseURL)?prune(result):result;}});}}catch{}
 return JSON.parse!==originalParse||Response.prototype.json!==originalJson;
}
// Preload is also tested in a Node VM. Sandboxed Electron does not require local modules here.
if(typeof process!=='undefined'&&process.versions?.electron){
 const {contextBridge,ipcRenderer}=require('electron');
 const hosts=['www.youtube.com','youtube.com','m.youtube.com','music.youtube.com'];
 if(process.isMainFrame&&location.protocol==='https:'&&hosts.includes(location.hostname)&&!location.port){
  let policy;try{policy=ipcRenderer.sendSync('sq:player-filter-policy');}catch{}
  let hook=false;
  if(policy?.enabled){try{hook=contextBridge.executeInMainWorld({func:installPlayerFilter})===true;}catch{}}
  // Count observable ad episodes, and click only YouTube's own available skip button.
  // Never speed up, seek, or mute normal media; never count skip as ad-free.
  let seen=false,episode=0,skipCount=0,lastButton=null,lastClick=0;
  const publish=()=>ipcRenderer.send('sq:player-filter-status',{hook,episode,skipCount});
  publish();
  const inspect=()=>{if(document.visibilityState==='hidden')return;const player=document.querySelector('#movie_player,.html5-video-player');const ad=!!player&&(player.classList.contains('ad-showing')||player.classList.contains('ad-interrupting'));if(ad&&!seen){episode++;publish();}seen=ad;if(!ad){lastButton=null;return;}if(!policy?.enabled)return;const button=player.querySelector('button.ytp-ad-skip-button,button.ytp-ad-skip-button-modern,button.ytp-skip-ad-button');if(!button||button.disabled||button.getAttribute('aria-disabled')==='true'||!button.getClientRects().length||button===lastButton&&Date.now()-lastClick<2000)return;lastButton=button;lastClick=Date.now();button.click();skipCount++;publish();};
  const timer=setInterval(inspect,500);window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
 }
}
