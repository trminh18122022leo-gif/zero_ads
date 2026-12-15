'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), P=require('./policy.cjs');
test('pasted video URL routes to YouTube',()=>assert.deepEqual(P.resolveInput('spotify','youtu.be/abcdefghijk'),{service:'youtube',url:'https://youtu.be/abcdefghijk'}));
test('pasted music URL routes to Music',()=>assert.equal(P.resolveInput('youtube','https://music.youtube.com/watch?v=abcdefghijk').service,'music'));
test('keyword remains a provider search',()=>assert.equal(P.resolveInput('music','piano').url,'https://music.youtube.com/search?q=piano'));
test('unsupported URL is rejected',()=>{for(const u of ['https://evil.test/','http://www.youtube.com/','https://youtube.com@evil.test/'])assert.throws(()=>P.resolveInput('youtube',u));});
test('main search works from Hub without API',()=>{
 assert.deepEqual(P.searchTarget('hub','youtube','video 2010'),{service:'youtube',url:'https://www.youtube.com/results?search_query=video+2010'});
 assert.equal(P.searchTarget('hub','music','piano').url,'https://music.youtube.com/search?q=piano');
 assert.equal(P.searchTarget('hub','spotify','piano').url,'https://www.youtube.com/results?search_query=piano');
});
test('direct link overrides selected service and rejects spoofed origin',()=>{
 assert.equal(P.searchTarget('hub','spotify','https://music.youtube.com/watch?v=abcdefghijk').service,'music');
 assert.throws(()=>P.searchTarget('hub','youtube','https://www.youtube.com.evil.test/x'));
});
test('safe default for missing service choice',()=>{
 assert.equal(P.searchTarget('hub',undefined,'cat').service,'youtube');
 assert.equal(P.searchTarget('music',undefined,'cat').service,'music');
});

test('Spotify links cannot open a provider',()=>assert.throws(()=>P.resolveInput('youtube','https://open.spotify.com/track/x')));
