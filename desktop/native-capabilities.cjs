'use strict';
// Strict probe with observable results, never infer support from API names alone.
const C = require('./content-resources.cjs');

function probe(lib) {
  const filter = [
    '||ads.sq-test.example^$script',
    '@@||ads.sq-test.example/ok.js$script',
    '||publisher.example/ad.js$script,domain=publisher.example',
    'publisher.example##.sq-fixture-ad',
    'publisher.example##.sq-proc:has-text(Sponsored)',
    '##.sq-generic-ad',
    'publisher.example##+js(set, sqTestProp, undefined)',
  ].join('\n');
  const engine = lib.FiltersEngine.parse(filter, { loadCosmeticFilters: true, loadNetworkFilters: true });
  const req = (url, type = 'script', sourceUrl = 'https://publisher.example/') =>
    engine.match(lib.Request.fromRawDetails({ url, type, sourceUrl }));

  const res = {
    matcher: req('https://ads.sq-test.example/a.js').match === true,
    exception: req('https://ads.sq-test.example/ok.js').match === false,
    firstParty: req('https://publisher.example/ad.js').match === true,
    domainException: req('https://publisher.example/ad.js', 'script', 'https://other.example/').match === false,
    cosmetic: false,
    domCosmetic: false,
    procedural: false,
    scriptlets: false,
    permissionMask: false,
    serialization: false,
    resources: {},
  };

  try {
    const r = engine.getCosmeticsFilters({
      url: 'https://publisher.example/',
      hostname: 'publisher.example',
      domain: 'publisher.example',
      getBaseRules: true,
      getRulesFromHostname: true,
      getRulesFromDOM: false,
      getInjectionRules: true,
      getExtendedRules: false,
    });
    res.cosmetic = typeof r?.styles === 'string' && r.styles.includes('.sq-fixture-ad');
    res.procedural = Array.isArray(r?.proceduralActions) && r.proceduralActions.length > 0;
    res.scriptlets = typeof r?.injectedScript === 'string' && r.injectedScript.includes('sqSetConstant');
  } catch {}

  try {
    const dom = engine.getCosmeticsFilters({
      url: 'https://other.example/',
      hostname: 'other.example',
      domain: 'other.example',
      getRulesFromDOM: true,
      classes: ['sq-generic-ad'],
      ids: [],
    });
    res.domCosmetic = typeof dom?.styles === 'string' && dom.styles.includes('.sq-generic-ad');
  } catch {}

  // Verify PermissionMask strictly separates standard (0) vs uBO trusted (1)
  try {
    const untrusted = lib.FiltersEngine.parse([{ text: 'publisher.example##+js(trusted-rpfr, a, b)', permissions: 0 }]);
    const trusted = lib.FiltersEngine.parse([{ text: 'publisher.example##+js(trusted-rpfr, a, b)', permissions: 1 }]);
    const uScript = untrusted.urlCosmeticResources?.('https://publisher.example/')?.injectedScript || '';
    const tScript = trusted.urlCosmeticResources?.('https://publisher.example/')?.injectedScript || '';
    res.permissionMask = !uScript.includes('sqTrustedRpfr') && tScript.includes('sqTrustedRpfr');
  } catch {}

  // Verify native serialization round-trip
  try {
    if (typeof engine.serialize === 'function' && typeof lib.FiltersEngine.deserialize === 'function') {
      const buf = engine.serialize();
      if (buf && buf.length > 0) {
        const restored = lib.FiltersEngine.deserialize(buf);
        res.serialization = !!restored && restored.match(lib.Request.fromRawDetails({
          url: 'https://ads.sq-test.example/a.js',
          sourceUrl: 'https://publisher.example/',
          type: 'script',
        })).match === true;
      }
    }
  } catch {}

  // Independently exercise each exact local redirect. A supported resource API is not enough.
  const mimeToType = {
    'application/javascript': 'script',
    'text/css': 'stylesheet',
    'image/gif': 'image',
    'image/png': 'image',
    'text/html': 'sub_frame',
    'application/json': 'xmlhttprequest',
    'text/xml': 'xmlhttprequest',
    'application/xml': 'xmlhttprequest',
    'text/plain': 'xmlhttprequest',
    'audio/mp3': 'media',
    'video/mp4': 'media',
  };
  for (const entry of C.entries) {
    const mime = entry.contentType.split(';')[0];
    const type = mimeToType[mime];
    const ruleType = type === 'sub_frame' ? 'subdocument' : type;
    try {
      const e = lib.FiltersEngine.parse('||ads.sq-test.example^$' + ruleType + ',redirect=' + entry.name, {
        loadCosmeticFilters: false,
        loadNetworkFilters: true,
      });
      if (!e.resourceReady) C.setup(e);
      const r = e.match(lib.Request.fromRawDetails({ url: 'https://ads.sq-test.example/ad', sourceUrl: 'https://publisher.example/', type }));
      res.resources[entry.name] = !!(r.match && C.safeRedirect(r.redirect, type));
    } catch {
      res.resources[entry.name] = false;
    }
  }
  return res;
}

module.exports = { probe };
