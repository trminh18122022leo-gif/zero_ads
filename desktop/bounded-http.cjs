'use strict';
// Bounded HTTPS reader for fixed public data endpoints.
// Supports TLS validation, bounded gzip/deflate/br decompression (zip-bomb safe),
// optional safe HTTPS-only redirects (max 3), and exponential backoff retries.
const https = require('node:https');
const zlib = require('node:zlib');

const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);

function getHttps(
  raw,
  {
    maxBytes,
    timeoutMs,
    accept = 'text/plain',
    request = https.get,
    allowedStatus = [200],
    allowCompression = false,
    allowRedirects = false,
    maxRedirects = 3,
  } = {}
) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return Promise.reject(Error('invalid HTTPS request'));
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1 ||
    !Number.isFinite(timeoutMs) ||
    timeoutMs <= 0
  ) {
    return Promise.reject(Error('invalid HTTPS request'));
  }

  return new Promise((resolve, reject) => {
    let req, res, decoder, timer, settled = false, total = 0;
    const chunks = [];
    function finish(error, result) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) {
        decoder?.destroy();
        res?.destroy();
        req?.destroy();
        reject(error);
      } else {
        resolve(result);
      }
    }
    timer = setTimeout(() => finish(Error('HTTPS deadline exceeded')), timeoutMs);
    try {
      const acceptEncoding = allowCompression ? 'gzip, deflate, br' : 'identity';
      req = request(
        url,
        {
          agent: false,
          headers: {
            Accept: accept,
            'Accept-Encoding': acceptEncoding,
            Connection: 'close',
            'User-Agent': 'StreamQuiet/6.0',
          },
        },
        r => {
          res = r;
          r.on('error', e => finish(e));
          r.on('aborted', () => finish(Error('HTTPS response aborted')));
          r.on('close', () => {
            if (!settled && !r.complete) finish(Error('HTTPS response incomplete'));
          });
          if (settled) { r.destroy(); return; }

          const status = r.statusCode;
          if (allowRedirects && REDIRECT_CODES.has(status) && r.headers.location) {
            r.destroy();
            if (maxRedirects <= 0) { finish(Error('HTTPS too many redirects')); return; }
            let nextUrl;
            try { nextUrl = new URL(r.headers.location, url); } catch { finish(Error('HTTPS invalid redirect')); return; }
            if (nextUrl.protocol !== 'https:' || nextUrl.username || nextUrl.password) {
              finish(Error('HTTPS insecure redirect rejected'));
              return;
            }
            settled = true;
            clearTimeout(timer);
            getHttps(nextUrl.href, {
              maxBytes, timeoutMs, accept, request, allowedStatus, allowCompression, allowRedirects, maxRedirects: maxRedirects - 1,
            }).then(resolve, reject);
            return;
          }

          if (!allowedStatus.includes(status)) {
            finish(Error('HTTP status ' + status));
            return;
          }
          if (status !== 200) {
            finish(null, { status, body: Buffer.alloc(0) });
            r.destroy();
            return;
          }

          const len = Number(r.headers['content-length'] || 0);
          const encoding = String(r.headers['content-encoding'] || '').toLowerCase().trim();
          const isIdentity = !encoding || encoding === 'identity';

          if (!Number.isFinite(len) || len < 0 || len > maxBytes) {
            finish(Error('HTTPS response exceeds limit or uses unsupported encoding'));
            return;
          }
          if (!isIdentity) {
            if (!allowCompression || !['gzip', 'deflate', 'br'].includes(encoding)) {
              finish(Error('HTTPS response exceeds limit or uses unsupported encoding'));
              return;
            }
            decoder = encoding === 'gzip'
              ? zlib.createGunzip()
              : encoding === 'deflate'
                ? zlib.createInflate()
                : zlib.createBrotliDecompress();
            decoder.on('error', e => finish(e));
            decoder.on('data', chunk => {
              if (settled) return;
              total += chunk.length;
              if (total > maxBytes) { finish(Error('HTTPS response too large')); return; }
              chunks.push(chunk);
            });
            decoder.on('end', () => {
              if (!r.complete) { finish(Error('HTTPS response incomplete')); return; }
              finish(null, { status, body: Buffer.concat(chunks, total) });
            });
            r.pipe(decoder);
            return;
          }

          r.on('data', chunk => {
            if (settled) return;
            total += chunk.length;
            if (total > maxBytes) { finish(Error('HTTPS response too large')); return; }
            chunks.push(chunk);
          });
          r.on('end', () => {
            if (!r.complete || (r.headers['content-length'] !== undefined && total !== len)) {
              finish(Error('HTTPS response incomplete'));
              return;
            }
            finish(null, { status, body: Buffer.concat(chunks, total) });
          });
        }
      );
      req.on('error', e => finish(e));
    } catch (e) {
      finish(e);
    }
  });
}

async function getHttpsWithRetry(raw, options = {}) {
  const attempts = Math.max(1, Math.min(4, Number(options.retries || 2)));
  const baseDelay = Math.max(100, Number(options.retryDelayMs || 600));
  let lastError;
  for (let i = 0; i < attempts; i++) {
    try {
      return await getHttps(raw, options);
    } catch (err) {
      lastError = err;
      if (i + 1 < attempts) {
        await new Promise(r => setTimeout(r, baseDelay * Math.pow(2, i)));
      }
    }
  }
  throw lastError;
}

// Injectable fetch seam for existing fixtures, never used by production callers.
async function readData(url, options, fetcher) {
  if (!fetcher) return options?.retries > 1 ? getHttpsWithRetry(url, options) : getHttps(url, options);
  const res = await fetcher(url, {
    signal: AbortSignal.timeout(options.timeoutMs),
    redirect: 'error',
    credentials: 'omit',
    headers: { Accept: options.accept },
  });
  const status = res.status, allowed = options.allowedStatus || [200];
  let reader, finished = false;
  try {
    if (!allowed.includes(status)) throw Error('HTTP status ' + status);
    if (status !== 200) return { status, body: Buffer.alloc(0) };
    if (!res.body || Number(res.headers.get('content-length') || 0) > options.maxBytes) throw Error('invalid response body');
    reader = res.body.getReader();
    let total = 0;
    const chunks = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) { finished = true; break; }
      total += value.byteLength;
      if (total > options.maxBytes) throw Error('response too large');
      chunks.push(Buffer.from(value));
    }
    return { status, body: Buffer.concat(chunks, total) };
  } finally {
    if (reader) {
      if (!finished) await reader.cancel().catch(() => {});
      reader.releaseLock();
    } else if (res.body) {
      await res.body.cancel().catch(() => {});
    }
  }
}

module.exports = { getHttps, getHttpsWithRetry, readData };
