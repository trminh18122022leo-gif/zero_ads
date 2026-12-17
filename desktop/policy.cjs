'use strict';
const services=Object.freeze({
  youtube:'https://www.youtube.com/',
  music:'https://music.youtube.com/',
  soundcloud:'https://soundcloud.com/',
  nhaccuatui:'https://www.nhaccuatui.com/',
});
const hosts={
  youtube:new Set(['www.youtube.com','youtube.com','m.youtube.com','youtu.be']),
  music:new Set(['music.youtube.com']),
  soundcloud:new Set(['soundcloud.com','www.soundcloud.com','m.soundcloud.com','on.soundcloud.com']),
  nhaccuatui:new Set(['www.nhaccuatui.com','nhaccuatui.com','m.nhaccuatui.com']),
};
const authHosts=new Set(['accounts.google.com','secure.soundcloud.com','appleid.apple.com','id.nhaccuatui.com']);
function secureURL(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u:null;}catch{return null;}}
function serviceFor(raw){const u=secureURL(raw);if(!u)return null;return Object.keys(hosts).find(k=>hosts[k].has(u.hostname))||null;}
function authNavigation(raw){const u=secureURL(raw);return !!u&&(authHosts.has(u.hostname)||!!serviceFor(raw));}
function externalURL(raw){const u=secureURL(raw);return u?u.href:null;}
function localSession(raw){try{const u=new URL(raw);return u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.port&&/^\/session\/[\w-]{40,64}$/.test(u.pathname)&&!u.username&&!u.password&&!u.search&&!u.hash?u.href:null;}catch{return null;}}
function localNavigation(raw,session){try{const u=new URL(raw),s=new URL(session);return u.origin===s.origin&&u.pathname===s.pathname&&!u.search&&!u.username&&!u.password;}catch{return false;}}
function partitionFor(k){
  if(k==='youtube'||k==='music')return 'persist:sq-youtube';
  if(k==='soundcloud')return 'persist:sq-soundcloud';
  if(k==='nhaccuatui')return 'persist:sq-nhaccuatui';
  throw Error('Unknown service');
}
function searchURL(k,q){
  if(!Object.hasOwn(services,k))throw Error('Unknown service');
  q=String(q).trim();
  if(!q||q.length>300)throw Error('Invalid search');
  const route=k==='youtube'?'/results':k==='nhaccuatui'?'/tim-kiem':'/search';
  const u=new URL(route,services[k]);
  u.searchParams.set(k==='youtube'?'search_query':'q',q);
  return u.href;
}
function layout(width,height,fullscreen=false,_active,zoom=1,native=false,expanded=false,mini=false){if(fullscreen)return {x:0,y:0,width:Math.max(0,width),height:Math.max(0,height)};const z=Number.isFinite(zoom)&&zoom>0?zoom:1,scale=n=>Math.ceil(n*z);if(mini){const pad=scale(6),top=scale(44);return {x:Math.min(pad,width),y:Math.min(top,height),width:Math.max(0,width-pad*2),height:Math.max(0,height-top-pad)};}const compact=width/z<900,x=scale(expanded?(compact?276:312):(compact?68:100)),y=scale(native?94:64),right=scale(compact?8:14),bottom=scale(10);return {x:Math.min(x,width),y:Math.min(y,height),width:Math.max(0,width-x-right),height:Math.max(0,height-y-bottom)};}
function resolveInput(service,raw){const q=String(raw).trim();if(/^(?:https?:\/\/|(?:www\.|m\.|music\.)?youtube\.com\/|youtu\.be\/|(?:www\.|m\.|on\.)?soundcloud\.com\/|(?:www\.|m\.)?nhaccuatui\.com\/|open\.spotify\.com\/)/i.test(q)){const url=q.includes("://")?q:"https://"+q;const target=serviceFor(url);if(!target)throw Error("URL không hợp lệ");return {service:target,url};}return {service,url:searchURL(service,q)};}
function searchTarget(active,selected,raw){return resolveInput(Object.hasOwn(services,selected)?selected:Object.hasOwn(services,active)?active:'youtube',raw);}
module.exports={authNavigation,searchTarget,resolveInput,services,secureURL,serviceFor,externalURL,localSession,localNavigation,partitionFor,searchURL,layout};
