'use strict';
const test=require('node:test'),assert=require('node:assert/strict');const {step}=require('./fluid-motion.js');
test('damped spring settles for multiple refresh intervals',()=>{for(const dt of [1/30,1/60,1/120]){const s={x:0,v:0};for(let i=0;i<2/dt;i++)step(s,100,dt);assert.equal(s.x,100);assert.equal(s.v,0);}});
test('retarget preserves state and velocity, reverses naturally and settles',()=>{const s={x:0,v:0};for(let i=0;i<8;i++)step(s,100,1/60);const before={...s};step(s,0,0);assert.deepEqual(s,before);for(let i=0;i<120;i++)step(s,0,1/60);assert.equal(s.x,0);assert.equal(s.v,0);});
test('long frame clamp remains finite',()=>{const s={x:0,v:0};step(s,100,20);assert.ok(Number.isFinite(s.x)&&Number.isFinite(s.v));assert.ok(s.x<100);});
