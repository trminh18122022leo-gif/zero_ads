'use strict';
const paths=Object.freeze({youtube:Object.freeze({home:'/',shorts:'/shorts/',subscriptions:'/feed/subscriptions',explore:'/feed/explore',history:'/feed/history',playlists:'/feed/playlists',later:'/playlist?list=WL',liked:'/playlist?list=LL'}),music:Object.freeze({home:'/',explore:'/explore',library:'/library',liked:'/playlist?list=LM'})});
const P=require('./policy.cjs');
function route(service,key){if(!Object.hasOwn(paths,service)||!Object.hasOwn(paths[service],key))return null;return new URL(paths[service][key],P.services[service]).href;}
module.exports={paths,route};
