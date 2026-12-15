'use strict';
// Deliberately narrow network filters. Never block media CDN or API/auth hosts.
const {protectedRequest}=require('./filter-engine.cjs');
const rules=Object.freeze({youtube:Object.freeze(['doubleclick.net','googlesyndication.com','googleadservices.com','adservice.google.com','pagead.l.google.com']),spotify:Object.freeze(['ads.spotify.com','adservice.spotify.com','adstudio.spotify.com','ads-fa.spotify.com'])});
const defaults=()=>({youtube:true,spotify:true});
function matchHost(host,domain){return host===domain||host.endsWith('.'+domain);}
function classify(service,details){if(!details||details.resourceType==='mainFrame')return null;try{const u=new URL(details.url);if(!['https:','http:'].includes(u.protocol))return null;return (rules[service]||[]).find(domain=>matchHost(u.hostname,domain))||null;}catch{return null;}}
function normalize(raw){const d=defaults();for(const k of Object.keys(d))if(typeof raw?.[k]==='boolean')d[k]=raw[k];return d;}
function createController(initial,onChange=()=>{},options={}){
 const enabled=normalize(initial),counts={youtube:0,spotify:0},guarded={youtube:0,spotify:0},byHost={youtube:Object.create(null),spotify:Object.create(null)},registered=new WeakSet(),advanced=options.engine;
 const modes={youtube:'advanced',spotify:'advanced'};for(const k of Object.keys(modes))if(['basic','advanced'].includes(options.modes?.[k]))modes[k]=options.modes[k];
 function snapshot(){return {enabled:{...enabled},modes:{...modes},counts:{...counts},guarded:{...guarded},byHost:{youtube:{...byHost.youtube},spotify:{...byHost.spotify}},engine:advanced?.snapshot()||{state:'basic',ready:false}};}
 function set(service,value){if(!Object.hasOwn(enabled,service)||typeof value!=='boolean')return false;enabled[service]=value;onChange();return true;}
 function setMode(service,value){if(!Object.hasOwn(modes,service)||!['basic','advanced'].includes(value))return false;modes[service]=value;onChange();return true;}
 function attach(ses,service){if(!Object.hasOwn(enabled,service)||registered.has(ses))return;ses.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(d,callback)=>{
  let host=null,redirectURL=null;try{const protectedMedia=protectedRequest(d);if(enabled[service]&&protectedMedia)guarded[service]++;if(enabled[service]&&!protectedMedia){
   if(modes[service]==='advanced'&&(advanced?.isReady?.()??advanced?.snapshot().ready)){const result=advanced.decide?advanced.decide(d,options.sourceFor?.(d)):{cancel:advanced.match(d,options.sourceFor?.(d))};if(result.cancel)host=new URL(d.url).hostname;if(result.redirectURL)redirectURL=result.redirectURL;}
   else host=classify(service,d);
  }}catch{}const cancel=Boolean(host);if(cancel){counts[service]++;const bucket=Object.hasOwn(byHost[service],host)||Object.keys(byHost[service]).length<200?host:'other';byHost[service][bucket]=(byHost[service][bucket]||0)+1;}callback(redirectURL?{cancel:false,redirectURL}:{cancel});if(cancel||redirectURL)onChange();
 });registered.add(ses);}
 return {snapshot,set,setMode,attach};
}
module.exports={rules,defaults,classify,normalize,createController};
