'use strict';
const fs=require('node:fs/promises'),crypto=require('node:crypto');
const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
function encode(entries){const payload=JSON.stringify(entries);return JSON.stringify({version:2,sha256:digest(payload),entries});}
function verify(raw){if(raw?.version!==2||!raw.entries||typeof raw.entries!=='object')return false;return raw.sha256===undefined||raw.sha256===digest(JSON.stringify(raw.entries));}
async function atomic(file,data){const tmp=file+'.tmp';try{await fs.writeFile(tmp,data,{mode:0o600});await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true}).catch(()=>{});}}
// Keep the actual previously active generation, not an arbitrary/corrupt disk file.
async function persist(file,next,previous){if(previous&&Object.keys(previous).length)await atomic(file+'.previous',encode(previous));await atomic(file,encode(next));}
module.exports={digest,encode,verify,atomic,persist};
