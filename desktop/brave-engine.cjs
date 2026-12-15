'use strict';
// Native matcher is selected only after positive, negative and exception probes.
const R=require('./content-resources.cjs');
function adapt(lib,cosmeticLib=null,format='text'){
 if(typeof lib?.FilterSet!=='function'||typeof lib?.Engine!=='function')throw Error('INVALID_BRAVE_API');
 return {name:'Brave Rust',format,Request:{fromRawDetails:r=>r},FiltersEngine:{parse(text,config){
  const set=new lib.FilterSet(false);set.addFilters(format==='array'?text.split(/\r?\n/).filter(Boolean):text);const engine=new lib.Engine(set,false);
  const companion=cosmeticLib?.FiltersEngine.parse(text,config);const companionReady=R.setup(companion),nativeResourceReady=R.setupNative(engine);const resourceReady=companionReady||nativeResourceReady;
  return {resourceReady,nativeResourceReady,getCosmeticsFilters(opts){if(opts.getRulesFromDOM){if(companion?.getCosmeticsFilters)return companion.getCosmeticsFilters(opts);return {styles:''};}if(typeof engine.urlCosmeticResources==='function')try{const result=engine.urlCosmeticResources(opts.url);if(Array.isArray(result?.hide_selectors))return {styles:result.hide_selectors.filter(x=>typeof x==='string'&&!/[{};<>]/.test(x)).map(x=>x+' { display: none !important; }').join('\n')};}catch{}if(companion?.getCosmeticsFilters)return companion.getCosmeticsFilters(opts);return {styles:''};},match(r){const type=r.type||'other',source=r.sourceUrl||'',method=(r.method||'GET').toLowerCase();let detail;try{detail=engine.check(r.url,source,type,method,true);}catch{detail=engine.check(r.url,source,type);}
   const result=typeof detail==='boolean'?detail:detail?.should_block;if(typeof result!=='boolean')throw Error('INVALID_BRAVE_RESULT');
   if(!result)return {match:false};
   if(typeof detail?.redirect==='string'&&R.safeRedirect(detail.redirect,type))return {match:true,redirect:detail.redirect};
   const other=companionReady?companion.match(cosmeticLib.Request.fromRawDetails(r)):null;
   if(other?.match&&other.redirect)return {match:true,redirect:other.redirect};
   // An unsupported replacement must not silently become a destructive cancellation.
   if(detail?.redirect)return {match:true,redirect:detail.redirect};
   return {match:true};}};
 }}};
}
function verify(lib){
 const e=lib.FiltersEngine.parse('||ad.sq-test.example^$script\n@@||ad.sq-test.example/allowed.js$script\n||ad.sq-test.example/track$xmlhttprequest,domain=publisher.example',{loadCosmeticFilters:false});
 const check=(url,type,source='https://publisher.example/')=>e.match(lib.Request.fromRawDetails({url,type,sourceUrl:source})).match;
 if(check('https://ad.sq-test.example/a.js','script')!==true||check('https://ad.sq-test.example/allowed.js','script')!==false||check('https://ad.sq-test.example/a.png','image')!==false||check('https://ad.sq-test.example/track','xmlhttprequest')!==true||check('https://ad.sq-test.example/track','xmlhttprequest','https://other.example/')!==false)throw Error('FILTER_SELF_TEST_FAILED');
 return lib;
}
function nativeAdapter(native,companion){const errors=[];for(const format of ['text','array'])try{return verify(adapt(native,companion,format));}catch(e){errors.push(format+': '+(e.message||e.code));}throw Error('BRAVE_API_PROBE_FAILED: '+errors.join(' | '));}
function verifyNativeResource(lib){const engine=lib.FiltersEngine.parse('||ad.sq-test.example^$script,redirect=noop.js',{loadCosmeticFilters:false});if(!engine.nativeResourceReady)throw Error('NATIVE_RESOURCE_API_UNAVAILABLE');const r=engine.match(lib.Request.fromRawDetails({url:'https://ad.sq-test.example/a.js',sourceUrl:'https://publisher.example/',type:'script'}));if(!r.match||!R.safeRedirect(r.redirect,'script'))throw Error('NATIVE_REDIRECT_PROBE_FAILED');return true;}
function select({loadBrave=()=>require('adblock-rs'),loadGhostery=()=>require('@ghostery/adblocker'),strict=false}={}){
 let nativeError='',nativeDetail='';try{const native=loadBrave();let companion;try{companion=loadGhostery();}catch{}return {lib:nativeAdapter(native,companion),name:'Brave Rust',nativeError,nativeDetail};}catch(e){nativeError=e.code||'BRAVE_LOAD_FAILED';nativeDetail=String(e.message||e).split('\n')[0].slice(0,300);if(strict)throw e;}
 return {lib:verify(loadGhostery()),name:'Ghostery',nativeError,nativeDetail};
}
module.exports={adapt,verify,nativeAdapter,verifyNativeResource,select};
