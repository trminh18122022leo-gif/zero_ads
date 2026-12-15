'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),M=require('./account-mode.cjs');
test('legacy settings normalize to unknown, without claiming authentication',()=>a.deepEqual(M.normalize({youtube:'verified',spotify:'premium'}),{youtube:'unknown',spotify:'premium'}));
test('music and youtube share preference, spotify separate',()=>{const r=M.select({},'music','premium');a.equal(r.service,'youtube');a.deepEqual(r.plans,{youtube:'premium',spotify:'unknown'});a.equal(r.enabled,false);a.equal(M.canToggle(r.plans,'youtube'),false);a.equal(M.canToggle(r.plans,'spotify'),true);});
test('declared free enables limited filter; unknown leaves choice unchanged',()=>{a.equal(M.select({},'spotify','free').enabled,true);a.equal(M.select({},'youtube','unknown').enabled,null);});
test('invalid input rejected',()=>{a.equal(M.select({},'hub','free'),null);a.equal(M.select({},'youtube','verified'),null);a.equal(M.canToggle({},'hub'),false);});

test('reset removes declaration and restores default host filter for selected group',()=>{const r=M.reset({youtube:'premium',spotify:'free'},'music');a.deepEqual(r,{service:'youtube',plans:{youtube:'unknown',spotify:'free'},enabled:true});a.equal(M.reset({},'hub'),null);});
test('session reset groups YouTube and Music but never touches Hub or Spotify',()=>{a.deepEqual(M.relatedViews('music'),['youtube','music']);a.deepEqual(M.relatedViews('spotify'),['spotify']);a.deepEqual(M.relatedViews('hub'),[]);});
