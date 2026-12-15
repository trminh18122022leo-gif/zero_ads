'use strict';
// A private local control channel for the mpv process started by StreamQuiet.
// This is not a media extractor and never sends arbitrary renderer commands.
const net=require('node:net'), fs=require('node:fs'), os=require('node:os'), path=require('node:path'), crypto=require('node:crypto');
const properties=['pause','time-pos','duration','volume','idle-active','core-idle','path','seekable'];
function endpoint(platform=process.platform){
  if(platform==='win32')return {address:'\\\\.\\pipe\\StreamQuiet-'+crypto.randomUUID(),dispose(){}};
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sqmpv-'));fs.chmodSync(dir,0o700);
  return {address:path.join(dir,'ipc'),dispose(){fs.rmSync(dir,{recursive:true,force:true});}};
}
function actionCommand(action,value,state={}){
  switch(action){
    case 'toggle':return ['cycle','pause'];
    case 'seek':if(typeof value==='number'&&Number.isFinite(value)&&value>=0&&Number.isFinite(state.duration)&&state.duration>0&&value<=state.duration)return ['seek',value,'absolute+exact'];break;
    case 'volume':if(typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100)return ['set_property','volume',value];break;
  }
  throw Error('Lệnh trình phát không hợp lệ.');
}
function create({onState=()=>{},connect=net.createConnection,makeEndpoint=endpoint,timeout=12000,retryMs=150,expectedSource=null}={}){
  const ep=makeEndpoint();let socket=null,timer=null,closed=false,started=false,deadline=0,buffer='',seq=0;
  let state={connection:'waiting',loaded:false,playing:false,paused:null,position:null,duration:null,volume:null,sourceMatches:false,seekable:false,error:null};
  function update(patch){if(closed)return;state={...state,...patch};onState({...state});}
  function send(command){if(closed||state.connection!=='ready'||!socket||!socket.writable)throw Error('Kênh điều khiển mpv chưa sẵn sàng.');socket.write(JSON.stringify({command,request_id:++seq})+'\n');}
  function receive(data){
    buffer+=String(data);if(buffer.length>1024*1024){socket?.destroy();update({connection:'unavailable',error:'Phản hồi mpv quá lớn.'});return;}
    let i;while((i=buffer.indexOf('\n'))>=0){let line=buffer.slice(0,i);buffer=buffer.slice(i+1);let msg;try{msg=JSON.parse(line);}catch{continue;}
      if(!msg||typeof msg!=='object')continue;
      if(msg.event==='start-file')update({loaded:false,playing:false,position:null,duration:null,sourceMatches:false,seekable:false,error:null});
      if(msg.event==='file-loaded')update({loaded:true});
      if(msg.event==='playback-restart')update({loaded:true,playing:state.paused===false});
      if(msg.event==='end-file')update({loaded:false,playing:false,error:msg.reason==='error'?'mpv báo lỗi phát media.':null});
      if(msg.event==='property-change'&&properties.includes(msg.name)){
        const v=msg.data;
        if(msg.name==='path')update({sourceMatches:typeof expectedSource==='string'&&v===expectedSource});
        if(msg.name==='seekable')update({seekable:v===true});
        if(msg.name==='pause'&&typeof v==='boolean')update({paused:v,playing:state.loaded&&!v});
        if(msg.name==='core-idle'&&typeof v==='boolean')update({playing:state.loaded&&!v&&state.paused===false});
        if(msg.name==='idle-active'&&v===true)update({loaded:false,playing:false});
        const key={'time-pos':'position',duration:'duration',volume:'volume'}[msg.name];
        if(key)update({[key]:typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null,...(key==='position'&&Number.isFinite(v)&&v>0?{loaded:true}:{})});
      }
      if(msg.request_id&&typeof msg.error==='string'&&msg.error!=='success'&&msg.error!=='property unavailable')update({error:'mpv: '+msg.error.slice(0,100)});
    }
  }
  function attempt(){if(closed)return;if(Date.now()>=deadline){update({connection:'unavailable',error:'Không kết nối được kênh điều khiển mpv.'});return;}
    let s;try{s=connect(ep.address);}catch{timer=setTimeout(attempt,retryMs);timer.unref?.();return;}socket=s;buffer='';let ready=false;
    s.setEncoding?.('utf8');s.on('error',()=>{});s.on('data',data=>{if(socket===s&&!closed)receive(data);});
    s.once('connect',()=>{if(closed||socket!==s){s.destroy();return;}ready=true;update({connection:'ready',error:null});for(const [i,p] of properties.entries()){try{send(['observe_property',i+1,p]);}catch{break;}}});
    s.once('close',()=>{if(closed||socket!==s)return;socket=null;if(ready)update({connection:'unavailable',playing:false,error:'Kênh điều khiển mpv đã đóng.'});else{timer=setTimeout(attempt,retryMs);timer.unref?.();}});
    s.setTimeout?.(1000,()=>{if(!ready)s.destroy();});
  }
  return {address:ep.address,start(){if(closed||started)return;started=true;deadline=Date.now()+timeout;attempt();},snapshot:()=>({...state}),control(action,value){send(actionCommand(action,value,state));},close(){if(closed)return;closed=true;clearTimeout(timer);socket?.destroy();try{ep.dispose();}catch{}}};
}
module.exports={endpoint,actionCommand,create};
