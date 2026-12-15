'use strict';
// Small HTTPS reader for fixed public data endpoints. No Undici, redirects, cookies,
// decompression, or unbounded response buffers. TLS validation stays enabled.
const https = require('node:https');
function getHttps(raw, {maxBytes, timeoutMs, accept='text/plain', request=https.get, allowedStatus=[200]} = {}) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || !Number.isSafeInteger(maxBytes) || maxBytes<1 || !Number.isFinite(timeoutMs) || timeoutMs<=0) return Promise.reject(Error('invalid HTTPS request'));
  return new Promise((resolve,reject)=>{
    let req,res,timer,settled=false,total=0;const chunks=[];
    function finish(error,result){if(settled)return;settled=true;clearTimeout(timer);if(error){res?.destroy();req?.destroy();reject(error);}else resolve(result);}
    timer=setTimeout(()=>finish(Error('HTTPS deadline exceeded')),timeoutMs);
    try {
      req=request(url,{agent:false,headers:{Accept:accept,'Accept-Encoding':'identity',Connection:'close','User-Agent':'StreamQuiet/5.0'}},r=>{
        res=r;
        r.on('error',e=>finish(e));r.on('aborted',()=>finish(Error('HTTPS response aborted')));
        r.on('close',()=>{if(!settled&&!r.complete)finish(Error('HTTPS response incomplete'));});
        if(settled){r.destroy();return;}
        const status=r.statusCode;
        if(!allowedStatus.includes(status)){finish(Error('HTTP status '+status));return;}
        if(status!==200){finish(null,{status,body:Buffer.alloc(0)});r.destroy();return;}
        const len=Number(r.headers['content-length']||0),encoding=r.headers['content-encoding'];
        if(!Number.isFinite(len)||len<0||len>maxBytes||(encoding&&encoding!=='identity')){finish(Error('HTTPS response exceeds limit or uses unsupported encoding'));return;}
        r.on('data',chunk=>{if(settled)return;total+=chunk.length;if(total>maxBytes){finish(Error('HTTPS response too large'));return;}chunks.push(chunk);});
        r.on('end',()=>{if(!r.complete||(r.headers['content-length']!==undefined&&total!==len)){finish(Error('HTTPS response incomplete'));return;}finish(null,{status,body:Buffer.concat(chunks,total)});});
      });
      req.on('error',e=>finish(e));
    }catch(e){finish(e);}
  });
}
// Injectable fetch seam for existing fixtures, never used by production callers.
async function readData(url,options,fetcher){
  if(!fetcher)return getHttps(url,options);
  const res=await fetcher(url,{signal:AbortSignal.timeout(options.timeoutMs),redirect:'error',credentials:'omit',headers:{Accept:options.accept}});
  const status=res.status,allowed=options.allowedStatus||[200];let reader,finished=false;
  try{
    if(!allowed.includes(status))throw Error('HTTP status '+status);
    if(status!==200)return {status,body:Buffer.alloc(0)};
    if(!res.body||Number(res.headers.get('content-length')||0)>options.maxBytes)throw Error('invalid response body');
    reader=res.body.getReader();let total=0;const chunks=[];
    for(;;){const {done,value}=await reader.read();if(done){finished=true;break;}total+=value.byteLength;if(total>options.maxBytes)throw Error('response too large');chunks.push(Buffer.from(value));}
    return {status,body:Buffer.concat(chunks,total)};
  }finally{
    if(reader){if(!finished)await reader.cancel().catch(()=>{});reader.releaseLock();}
    else if(res.body)await res.body.cancel().catch(()=>{});
  }
}
module.exports={getHttps,readData};
