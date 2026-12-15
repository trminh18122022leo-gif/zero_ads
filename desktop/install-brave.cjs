'use strict';
// Source/developer setup only. Packaged releases must include the native binary.
const {spawnSync}=require('node:child_process');
const path=require('node:path');const fs=require('node:fs');
const cwd=path.resolve(__dirname,'..');
const win=process.platform==='win32';
function run(cmd,args,env=process.env){const r=spawnSync(cmd,args,{cwd,stdio:'inherit',shell:win&&cmd.endsWith('.cmd'),env});if(r.error)console.error(r.error.message);return r.status===0;}
const npm=win?'npm.cmd':'npm';
const check=()=>run(process.execPath,[path.join(__dirname,'check-filters.cjs'),'--brave','--resources']);
if(!check()){
 for(const cmd of ['rustc','cargo'])if(!run(cmd,['--version'])){console.error('Install Rust (rustup, MSVC toolchain on Windows) and Visual Studio C++ Build Tools before source compilation. No Brave Browser needed.');process.exit(1);}
 // Pin versions in package.json; allowScripts approves only reviewed packages on new npm.
 if(!run(npm,['install','--include=optional','--foreground-scripts','--no-audit','--no-fund'])||!run(npm,['rebuild','adblock-rs','--foreground-scripts'])||!check()){console.error('Native dependency not verified. Inspect the above install/build error; optional installation alone is not success.');process.exit(1);}
}
const electron=path.join(cwd,'node_modules','electron');
if(!fs.existsSync(electron)){console.error('Electron package missing.');process.exit(1);}
if(!run(process.execPath,[path.join(__dirname,'electron-check.cjs')])){console.error('Native module or Electron binary failed verification.');process.exit(1);}
console.log('PASS: Strict source setup. Live playback acceptance still pending.');
