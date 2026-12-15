'use strict';
// Optional community-marked sponsor segments, not platform-ad detection.
const {target,createLookup}=require('./sponsor.cjs');
function create({lookup=createLookup(),seek,onStatus=()=>{}}={}){
 if(typeof seek!=='function')throw Error('Missing seek handler');
 let enabled=false,session=null,epoch=0,last=null,rows=[],status='Tắt';
 function report(s){if(status===s)return;status=s;onStatus(s);}
 function reset(){epoch++;rows=[];last=null;}
 async function load(){reset();if(!enabled||!session){report(enabled?'Chưa phát':'Tắt');return;}
 const seq=epoch,id=session;report('Đang tìm phân đoạn');try{const result=await lookup(id);if(seq!==epoch||!enabled||session!==id)return;rows=result;report(rows.length?`${rows.length} đoạn tài trợ (mpv)`:'Chưa có dữ liệu');}catch{if(seq===epoch)report('Không truy cập được dữ liệu');}}
 return {start(id){session=id;return load();},stop(){session=null;reset();report(enabled?'Chưa phát':'Tắt');},setEnabled(value){enabled=value===true;return load();},status:()=>status,observe(state){
   // Exact input source, seekable, loaded, actively playing and a finite matching duration.
   if(!enabled||!session||!rows.length||state?.connection!=='ready'||!state.loaded||!state.playing||!state.sourceMatches||!state.seekable||!Number.isFinite(state.position)||!Number.isFinite(state.duration))return;
   const end=target(rows,state.position,state.duration);if(end===null){if(last!==null&&state.position>=last-.1)last=null;return;}
   if(last!==null&&Math.abs(end-last)<.01)return;last=end;
   try{seek(end);report('Đã yêu cầu bỏ qua tài trợ đến '+end.toFixed(1)+'s');}catch{report('Không tua được phân đoạn');}
 }};
}
module.exports={create};
