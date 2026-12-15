'use strict';
// Original, inert, local resource catalog. Never execute code supplied by filter lists.
const crypto=require('node:crypto');
const GIF='R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const entries=[
 {name:'noop.js',aliases:['noopjs','noop-js','MIME_TYPE_STUB.js'],body:'/* StreamQuiet: intentionally empty */',contentType:'application/javascript'},
 {name:'noop.txt',aliases:['nooptext','empty','MIME_TYPE_STUB.txt'],body:'',contentType:'text/plain'},
 {name:'noop.json',aliases:['noopjson','MIME_TYPE_STUB.json'],body:'{}',contentType:'application/json'},
 {name:'1x1.gif',aliases:['1x1-transparent.gif','MIME_TYPE_STUB.gif'],body:GIF,contentType:'image/gif;base64'},
 {name:'noop.css',aliases:['noopcss','MIME_TYPE_STUB.css'],body:'/* intentionally empty */',contentType:'text/css'},
 {name:'empty.json',aliases:['empty-json'],body:'[]',contentType:'application/json'},
 {name:'noop.html',aliases:['empty.html'],body:'<!doctype html><title></title>',contentType:'text/html'},
 {name:'noop.xml',aliases:['empty.xml'],body:'<?xml version="1.0"?><root/>',contentType:'application/xml'},
];
// Restrict injection to a local implementation, data arguments only. The scriptlet
// is intentionally limited to reversible DOM hiding of explicit ad containers.
const catalog=JSON.stringify({scriptlets:[],redirects:entries});
const checksum=crypto.createHash('sha256').update(catalog).digest('hex');
function nativeEntries(){return entries.map(e=>({name:e.name,aliases:[...e.aliases],kind:{mime:e.contentType.split(';')[0]},content:e.contentType.includes('base64')?e.body:Buffer.from(e.body).toString('base64')}));}
function setupNative(engine){if(typeof engine?.useResources!=='function')return false;try{engine.useResources(nativeEntries());return true;}catch{return false;}}
function setup(engine){if(typeof engine?.updateResources!=='function')return false;try{engine.updateResources(catalog,checksum);return true;}catch{return false;}}
function safeRedirect(redirect,type){const raw=typeof redirect==='string'?redirect:redirect?.dataUrl;if(typeof raw!=='string'||raw.length>8192||!raw.startsWith('data:'))return null;const m=/^data:([^;,]+)(;charset=[^;,]+)?(;base64)?,(.*)$/is.exec(raw);if(!m)return null;const mime=m[1].toLowerCase();let body;try{body=m[3]?Buffer.from(m[4],'base64'):Buffer.from(decodeURIComponent(m[4]));}catch{return null;}const match=entries.find(e=>e.contentType.split(';')[0]===mime&&body.equals(e.contentType.includes('base64')?Buffer.from(e.body,'base64'):Buffer.from(e.body)));if(!match)return null;const types={'application/javascript':['script'],'text/plain':['xhr','xmlhttprequest','other'],'application/json':['xhr','xmlhttprequest'],'image/gif':['image'],'text/css':['stylesheet'],'text/html':['sub_frame','subdocument'],'application/xml':['xhr','xmlhttprequest']};return types[mime]?.includes(type)?raw:null;}
const allowedHosts=new Set(['www.youtube.com','youtube.com','m.youtube.com','music.youtube.com']);
function hostFor(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&allowedHosts.has(u.hostname)?u.hostname:null;}catch{return null;}}
// Scriptlet registry is separate from upstream executable resources: only typed local operations.
const P=require('./procedural-rules.cjs');
function compileProcedural(text){return P.compile(text).rules;}
function forPage(rules,url){const h=hostFor(url);return h?P.forHost(rules,h):[];}
module.exports={catalog,checksum,entries,nativeEntries,setupNative,setup,safeRedirect,compileProcedural,forPage,hostFor};
