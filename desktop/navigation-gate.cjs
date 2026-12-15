'use strict';
// Keep cold-start provider navigation pending until core lists settle or a bounded deadline.
// Never reload existing playback; a degraded navigation is explicitly reported.
function create({engine,enabled,timeout=22000,onDegraded=()=>{},onWaiting=()=>{}}){const versions=new WeakMap();return function navigate(wc,url,online){const version=(versions.get(wc)||0)+1;versions.set(wc,version);const current=()=>versions.get(wc)===version&&!wc.isDestroyed?.();const go=()=>{if(!current())return;void wc.loadURL(url).catch(()=>{});};const e=engine(),s=e?.snapshot();if(online&&enabled()&&s?.state==='loading'&&!s.ready){onWaiting(wc);const finish=ready=>{if(!current())return;if(!ready&&!e.snapshot().ready&&enabled())onDegraded(wc);go();};void e.waitForReady(timeout).then(finish,()=>finish(false));}else{if(online&&enabled()&&s&&!s.ready)onDegraded(wc);go();}};}
module.exports={create};
