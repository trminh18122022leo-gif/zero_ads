'use strict';
const path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),cli=path.join(root,'node_modules','electron','cli.js');
const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
// First invocation may only download the binary. Require an actual main-process marker.
for(let attempt=0;attempt<2;attempt++){
 const r=spawnSync(process.execPath,[cli,path.join(__dirname,'runtime-probe.cjs')],{cwd:root,env,encoding:'utf8',timeout:240000,maxBuffer:2*1024*1024});
 if(r.stdout)process.stdout.write(r.stdout);if(r.stderr)process.stderr.write(r.stderr);if(r.error){console.error(r.error.message);break;}
 if(r.status===0&&r.stdout?.includes('SQ_ELECTRON_NATIVE_PROBE_PASS'))process.exit(0);
 if(r.status!==0||!r.stdout?.includes('Downloading Electron'))break;
}
console.error('FAIL: no verified native matcher + resource result from actual Electron process.');process.exit(1);
