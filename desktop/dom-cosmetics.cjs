'use strict';
// DOM-assisted cosmetics: bounded isolated-world feature collection; only CSS leaves engine.
const {hostFor}=require('./content-resources.cjs');
const SCAN=`(()=>{const classes=new Set(),ids=new Set();const w=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_ELEMENT);let n=0,el=w.currentNode;while(el&&++n<=6000){if(el.id&&el.id.length<=128&&ids.size<512)ids.add(el.id);for(const c of el.classList||[]){if(c.length<=128&&classes.size<1024)classes.add(c);if(classes.size>=1024)break;}el=w.nextNode();}return {classes:[...classes],ids:[...ids]};})()`;
function features(raw){const clean=(arr,cap)=>Array.isArray(arr)?[...new Set(arr.slice(0,cap).filter(v=>typeof v==='string'&&v.length>0&&v.length<=128&&!/[\u0000-\u001f]/.test(v)))].sort():[];return {classes:clean(raw?.classes,1024),ids:clean(raw?.ids,512)};}
function create({cssFor,isGenericHide=()=>false,interval=2500}={}){const states=new WeakMap();
 function invalidate(wc){const s=states.get(wc);if(!s)return;clearTimeout(s.timer);s.stopped=true;states.delete(wc);if(s.token)void Promise.resolve(wc.removeInsertedCSS(s.token)).catch(()=>{});}
 function sync(wc,enabled,revision){if(!wc||wc.isDestroyed?.())return;const url=wc.getURL();if(!enabled||!hostFor(url)||isGenericHide(url)||wc.isLoadingMainFrame?.()||typeof wc.executeJavaScriptInIsolatedWorld!=='function'){invalidate(wc);return;}const key=JSON.stringify([url,revision]);if(states.get(wc)?.key===key)return;invalidate(wc);const s={key,stopped:false,timer:null,token:null,signature:null,css:null};states.set(wc,s);
 const valid=()=>!s.stopped&&!wc.isDestroyed?.()&&wc.getURL()===url&&!wc.isLoadingMainFrame?.();
 async function tick(){try{if(!valid())return;const f=features(await wc.executeJavaScriptInIsolatedWorld(1015,[{code:SCAN}]));if(!valid())return;const sig=JSON.stringify(f);if(sig!==s.signature){const css=cssFor(url,f);if(css!==s.css){if(s.token){const old=s.token;s.token=null;await wc.removeInsertedCSS(old).catch(()=>{});}if(!valid())return;if(css){const token=await wc.insertCSS(css,{cssOrigin:'user'});if(!valid()){await wc.removeInsertedCSS(token).catch(()=>{});return;}s.token=token;}s.css=css;}s.signature=sig;}}catch{}finally{if(valid()){s.timer=setTimeout(tick,interval);s.timer.unref?.();}}}void tick();}
 return {sync,invalidate};}
module.exports={create,features,SCAN};
