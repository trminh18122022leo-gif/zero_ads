'use strict';
// Plan is a local user declaration, NOT an authenticated provider entitlement.
const keys=Object.freeze(['youtube','soundcloud','nhaccuatui','spotify']);
const allowed=Object.freeze(['unknown','free','premium']);
function group(id){return id==='music'?'youtube':keys.includes(id)?id:null;}
function normalize(raw){return Object.fromEntries(keys.map(k=>[k,allowed.includes(raw?.[k])?raw[k]:'unknown']));}
function select(plans,id,mode){const key=group(id);if(!key||!allowed.includes(mode))return null;return {plans:{...normalize(plans),[key]:mode},service:key,enabled:mode==='unknown'?null:mode==='free'};}
function canToggle(plans,id){const key=group(id);return !!key&&normalize(plans)[key]!=='premium';}
function reset(plans,id){const service=group(id);if(!service)return null;return {service,plans:{...normalize(plans),[service]:'unknown'},enabled:true};}
function relatedViews(id){const key=group(id);return key==='youtube'?['youtube','music']:key?([key]):[];}
module.exports={group,normalize,select,canToggle,reset,relatedViews};
