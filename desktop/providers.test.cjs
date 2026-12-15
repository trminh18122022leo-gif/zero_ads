'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const P = require('./policy.cjs');
const R = require('./routes.cjs');
const A = require('./ads.cjs');
const FE = require('./filter-engine.cjs');
const Cosmetic = require('./cosmetic.cjs');
const Resources = require('./content-resources.cjs');
const Scriptlets = require('./scriptlet-catalog.cjs');

test('SoundCloud and NhacCuaTui policy, isolated partitions, search URLs, and auth origins', () => {
  assert.equal(P.serviceFor('https://soundcloud.com/discover'), 'soundcloud');
  assert.equal(P.serviceFor('https://m.soundcloud.com/artist/track'), 'soundcloud');
  assert.equal(P.serviceFor('https://www.nhaccuatui.com/bai-hat/demo.abc.html'), 'nhaccuatui');
  assert.equal(P.serviceFor('https://nhaccuatui.com/'), 'nhaccuatui');
  assert.equal(P.serviceFor('https://soundcloud.com.evil.example/'), null);
  assert.equal(P.serviceFor('https://nhaccuatui.com.evil.example/'), null);
  assert.equal(P.serviceFor('https://open.spotify.com/track/abc'), null);

  assert.equal(P.partitionFor('soundcloud'), 'persist:sq-soundcloud');
  assert.equal(P.partitionFor('nhaccuatui'), 'persist:sq-nhaccuatui');
  assert.notEqual(P.partitionFor('soundcloud'), P.partitionFor('youtube'));
  assert.notEqual(P.partitionFor('nhaccuatui'), P.partitionFor('soundcloud'));
  assert.throws(() => P.partitionFor('spotify'));

  assert.equal(P.searchURL('soundcloud', 'lofi beats'), 'https://soundcloud.com/search?q=lofi+beats');
  assert.equal(P.searchURL('nhaccuatui', 'sơn tùng'), 'https://www.nhaccuatui.com/tim-kiem?q=s%C6%A1n+t%C3%B9ng');
  assert.deepEqual(P.resolveInput('youtube', 'soundcloud.com/artist/song'), {
    service: 'soundcloud',
    url: 'https://soundcloud.com/artist/song',
  });
  assert.deepEqual(P.resolveInput('youtube', 'www.nhaccuatui.com/bai-hat/test.html'), {
    service: 'nhaccuatui',
    url: 'https://www.nhaccuatui.com/bai-hat/test.html',
  });

  assert.equal(P.authNavigation('https://secure.soundcloud.com/connect'), true);
  assert.equal(P.authNavigation('https://id.nhaccuatui.com/login'), true);
  assert.equal(P.authNavigation('https://id.nhaccuatui.com.evil.example/login'), false);

  assert.equal(R.route('soundcloud', 'discover'), 'https://soundcloud.com/discover');
  assert.equal(R.route('nhaccuatui', 'charts'), 'https://www.nhaccuatui.com/bai-hat/top-20.nhac-viet.html');
});

test('SoundCloud and NhacCuaTui ad blocking preserves media CDNs and enables cosmetics', () => {
  assert.equal(A.classify('soundcloud', { url: 'https://promoted.soundcloud.com/ad', resourceType: 'xhr' }), 'promoted.soundcloud.com');
  assert.equal(A.classify('nhaccuatui', { url: 'https://media1.admicro.vn/core/adm.js', resourceType: 'script' }), 'admicro.vn');
  assert.equal(A.classify('nhaccuatui', { url: 'https://cdn.adtima.vn/banner.js', resourceType: 'script' }), 'adtima.vn');

  assert.equal(FE.protectedRequest({ url: 'https://cf-media.sndcdn.com/audio.mp3', resourceType: 'xhr' }), true);
  assert.equal(FE.protectedRequest({ url: 'https://stream.nixcdn.com/NhacCuaTui/song.mp3', resourceType: 'xhr' }), true);
  assert.equal(FE.protectedRequest({ url: 'https://media1.admicro.vn/core/adm.js', resourceType: 'script' }), false);

  assert.equal(Cosmetic.eligible('https://soundcloud.com/discover'), true);
  assert.equal(Cosmetic.eligible('https://www.nhaccuatui.com/'), true);
  assert.equal(Resources.hostFor('https://soundcloud.com/discover'), 'soundcloud.com');
  assert.equal(Resources.hostFor('https://www.nhaccuatui.com/'), 'www.nhaccuatui.com');
  assert.ok(FE.SOURCES.some(u => u.includes('abpvn.txt')), 'ABPVN Vietnamese filter list must be configured');
});

test('Brave MPL-2.0 YouTube SABR, navigation, and speed scriptlets are registered in catalog', () => {
  assert.equal(Scriptlets.isSupported('brave-yt-sabr-fix'), true);
  assert.equal(Scriptlets.isSupported('brave-youtube-navigation-fix'), true);
  assert.equal(Scriptlets.isSupported('brave-youtube-playback-speed-fix'), true);
});
