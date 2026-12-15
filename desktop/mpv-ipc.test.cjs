'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),net=require('node:net'),{EventEmitter}=require('node:events');
const I=require('./mpv-ipc.cjs'),N=require('./native-online.cjs');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<100;i++){if(fn())return;await delay(10);}throw Error('Timed out');}
test('validated commands cannot send arbitrary IPC instructions',()=>{
 assert.deepEqual(I.actionCommand('toggle'),['cycle','pause']);assert.deepEqual(I.actionCommand('seek',2,{duration:10}),['seek',2,'absolute+exact']);assert.deepEqual(I.actionCommand('volume',80),['set_property','volume',80]);
 for(const a of [['loadfile','file:///secret'],['seek',NaN,{duration:10}],['seek',11,{duration:10}],['seek',1],['volume',101],['volume','50']])assert.throws(()=>I.actionCommand(...a));
 assert.match(I.endpoint('win32').address,/^\\\\\.\\pipe\\StreamQuiet-/);
});
test('actual local socket, split messages, playback state, whitelisted controls and cleanup',async()=>{
 const client=I.create({retryMs:20,timeout:2000,expectedSource:'https://www.youtube.com/watch?v=abcdefghijk'});let peer,buf='',messages=[];
 const server=net.createServer(s=>{peer=s;s.setEncoding('utf8');s.on('data',chunk=>{buf+=chunk;let i;while((i=buf.indexOf('\n'))>=0){messages.push(JSON.parse(buf.slice(0,i)));buf=buf.slice(i+1);}});});
 try{client.start();await delay(50);await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(client.address,resolve);});await until(()=>messages.length===8);
 assert.equal(client.snapshot().connection,'ready');assert.equal(client.snapshot().loaded,false);
 const fixture=[{event:'file-loaded'},{event:'property-change',name:'path',data:'https://www.youtube.com/watch?v=abcdefghijk'},{event:'property-change',name:'seekable',data:true},{event:'property-change',name:'duration',data:12},{event:'property-change',name:'pause',data:false},{event:'property-change',name:'time-pos',data:2.5}].map(x=>JSON.stringify(x)+'\n').join('');peer.write(fixture.slice(0,23));peer.write(fixture.slice(23));await until(()=>client.snapshot().position===2.5);
 assert.equal(client.snapshot().playing,true);assert.equal(client.snapshot().sourceMatches,true);assert.equal(client.snapshot().seekable,true);client.control('toggle');client.control('seek',5);client.control('volume',30);await until(()=>messages.length===11);assert.deepEqual(messages.slice(-3).map(x=>x.command),[['cycle','pause'],['seek',5,'absolute+exact'],['set_property','volume',30]]);
 peer.write(JSON.stringify({event:'end-file',reason:'error'})+'\n');await until(()=>!client.snapshot().loaded);assert.equal(client.snapshot().playing,false);assert.match(client.snapshot().error,/lỗi/);
 }finally{client.close();peer?.destroy();await new Promise(r=>server.close(r));}
});
test('native process exposes IPC state and closes it only on exit',()=>{
 const p=new EventEmitter(),events=[];p.kill=()=>events.push('kill');const ipc={address:'private-test',start:()=>events.push('start'),close:()=>events.push('close'),snapshot:()=>({loaded:true}),control:(...a)=>events.push(a)};
 const c=N.controller((exe,args)=>{assert.ok(args.includes('--input-ipc-server=private-test'));return p;},{find:n=>'/bin/'+n,ipcFactory:()=>ipc,mute:()=>events.push('mute'),unmute:()=>events.push('unmute')});
 c.start('https://www.youtube.com/watch?v=abcdefghijk','youtube');assert.equal(c.status().loaded,true);c.control('volume',40);c.stop();assert.deepEqual(events,['mute','start',['volume',40],'kill']);p.emit('exit',0);assert.deepEqual(events.slice(-2),['close','unmute']);assert.equal(c.status(),null);
});
