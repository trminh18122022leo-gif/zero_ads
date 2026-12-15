'use strict';
// Offline verification primitive. Public key must be provisioned by a trusted maintainer.
// This does NOT install, download, or automatically trust any update.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
async function digest(file){const h=crypto.createHash('sha256');for await(const c of fs.createReadStream(file))h.update(c);return h.digest('hex');}
async function verifyRelease(manifestBytes,signature,key,dir){
 if(!Buffer.isBuffer(manifestBytes)||manifestBytes.length>65536||!Buffer.isBuffer(signature)||signature.length!==64)throw Error('Invalid manifest or signature');
 const pub=crypto.createPublicKey(key);if(pub.asymmetricKeyType!=='ed25519'||!crypto.verify(null,manifestBytes,pub,signature))throw Error('Invalid signature');
 const m=JSON.parse(manifestBytes.toString('utf8'));if(m.format!=='streamquiet.release.v1'||typeof m.version!=='string'||!/^\d+\.\d+\.\d+(?:-preview\.\d+)?$/.test(m.version)||!Array.isArray(m.files)||!m.files.length||m.files.length>20)throw Error('Invalid release schema');
 const root=fs.realpathSync(dir),seen=new Set();for(const f of m.files){if(!f||typeof f.name!=='string'||!/^StreamQuiet-[A-Za-z0-9.-]+\.(?:exe|zip)$/.test(f.name)||seen.has(f.name)||!Number.isSafeInteger(f.bytes)||f.bytes<1||!/^\w{64}$/.test(f.sha256||'')||!/^[0-9a-f]{64}$/.test(f.sha256))throw Error('Invalid artifact');seen.add(f.name);const target=path.join(root,f.name),st=fs.lstatSync(target);if(!st.isFile()||st.isSymbolicLink()||st.size!==f.bytes||await digest(target)!==f.sha256)throw Error('Artifact mismatch: '+f.name);}
 return {version:m.version,verified:m.files.length};
}
if(require.main===module){const [manifest,sig,pub,dir]=process.argv.slice(2);Promise.resolve().then(()=>verifyRelease(fs.readFileSync(manifest),fs.readFileSync(sig),fs.readFileSync(pub),dir)).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e.message);process.exitCode=1;});}
module.exports={verifyRelease};
