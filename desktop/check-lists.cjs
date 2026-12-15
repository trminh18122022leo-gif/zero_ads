'use strict';
// Explicit online diagnostic: no cookies, no browsing history, no media requests.
const {create}=require('./filter-engine.cjs');
(async()=>{const e=create();try{await e.start();const s=e.snapshot();console.log(JSON.stringify(s,null,2));if(!s.ready||s.lists.some(x=>!x.available)||s.matchErrors||(process.argv.includes('--brave')&&s.engineName!=='Brave Rust')||(process.argv.includes('--resources')&&(!s.resourceReady||(process.argv.includes('--brave')&&!s.nativeResourceReady))))process.exitCode=1;}finally{e.close();}})().catch(e=>{console.error(e.message);process.exitCode=1;});
