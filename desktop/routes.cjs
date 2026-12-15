'use strict';
const paths=Object.freeze({
  youtube:Object.freeze({home:'/',shorts:'/shorts/',subscriptions:'/feed/subscriptions',explore:'/feed/explore',history:'/feed/history',playlists:'/feed/playlists',later:'/playlist?list=WL',liked:'/playlist?list=LL'}),
  music:Object.freeze({home:'/',explore:'/explore',library:'/library',liked:'/playlist?list=LM'}),
  soundcloud:Object.freeze({home:'/',discover:'/discover',feed:'/feed',library:'/you/library',likes:'/you/likes'}),
  nhaccuatui:Object.freeze({home:'/',charts:'/bai-hat/top-20.nhac-viet.html',playlist:'/playlist/index.html',video:'/video.html'}),
});
const P=require('./policy.cjs');
function route(service,key){if(!Object.hasOwn(paths,service)||!Object.hasOwn(paths[service],key))return null;return new URL(paths[service][key],P.services[service]).href;}
module.exports={paths,route};
