'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{RetryBudget}=require('./recovery.cjs');
test('bounded restart attempts',()=>{const r=new RetryBudget();assert.equal(r.fail(0),1000);assert.equal(r.fail(1000),3000);assert.equal(r.fail(4000),null);});
test('brief ready state does not reset restart storm',()=>{const r=new RetryBudget();r.fail(0);r.ready(1000);assert.equal(r.fail(1200),3000);});
test('stable session renews budget',()=>{const r=new RetryBudget();r.fail(0);r.ready(1000);assert.equal(r.fail(61000),1000);});
test('manual retry resets budget',()=>{const r=new RetryBudget();r.fail(0);r.fail(1000);r.reset();assert.equal(r.fail(4000),1000);});
