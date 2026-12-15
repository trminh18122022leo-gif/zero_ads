'use strict';
const fs=require('node:fs'),path=require('node:path'),P=require('./policy.cjs'),E=require('./ambient-engine.js');
const source=fs.readFileSync(path.join(__dirname,'ambient-engine.js'),'utf8');
const WORLD=1012;
function allowed(id,url,hubURL){return id==='hub'?!!hubURL&&P.localNavigation(url,hubURL):P.serviceFor(url)===id;}
function script(id,mode,active){return `(()=>{if(!globalThis.__sqAmbient){${source}\n globalThis.__sqAmbient=globalThis.SQAmbient.install(window,document,${JSON.stringify(id)});}return globalThis.__sqAmbient.configure(${JSON.stringify(E.normalize(mode))},${Boolean(active)});})()`;}
function apply(wc,id,mode,active,hubURL){if(!wc||wc.isDestroyed()||!allowed(id,wc.getURL(),hubURL))return Promise.resolve(null);try{return Promise.resolve(wc.executeJavaScriptInIsolatedWorld(WORLD,[{code:script(id,mode,active)}])).catch(()=>null);}catch{return Promise.resolve(null);}}
module.exports={allowed,script,apply,normalize:E.normalize,modes:E.modes};
