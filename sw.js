/* =========================================================
   세후지갑 계산기 — 서비스워커 (PWA · 오프라인 기본 대응)
   ---------------------------------------------------------
   · HTML(문서 이동): network-first — 배포 즉시 새 버전 반영, 오프라인일 때만 캐시/offline.html
   · 정적 자산(assets/*): cache-first + 백그라운드 갱신, CACHE_VERSION으로 버전 관리
   · activate에서 이전 버전 캐시(moneylab-*) 삭제
   · 같은 출처(origin)만 다룸 — 애드센스·쿠팡 배너·jsdelivr 등 외부 광고/스크립트 요청은 가로채지 않음
   · fetch 실패 시 캐시 → 없으면 503/offline.html로 안전하게 처리 (예외가 페이지로 새지 않음)
   ========================================================= */
'use strict';

var CACHE_VERSION = 'v75-2026-12-31';
var STATIC_CACHE = 'moneylab-static-' + CACHE_VERSION;
var HTML_CACHE = 'moneylab-html-' + CACHE_VERSION;
var OFFLINE_URL = 'offline.html';

/* 같은 출처 정적 자산만 미리 캐시합니다. 외부(광고·쿠팡·jsdelivr woff2) URL은 넣지 않습니다. */
var PRECACHE_URLS = [
  'offline.html',
  'manifest.webmanifest',
  'assets/style.css?v=73',
  'assets/pretendard.css?v=2',
  'assets/ui.js?v=2',
  'assets/card.js?v=5',
  'assets/theme.js?v=2',
  'assets/nav.js?v=3',
  'assets/retention.js?v=3',
  'assets/share.js?v=6',
  'assets/result-reco.js?v=2',
  'assets/share-card.js?v=2',
  'assets/compare-box.js?v=2',
  'assets/qr-share.js?v=2',
  'assets/home-search.js?v=3',
  'assets/calc/base.js?v=9',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(function (cache) {
      return Promise.all(PRECACHE_URLS.map(function (url) {
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () { /* 개별 실패는 무시 */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf('moneylab-') === 0 && key !== STATIC_CACHE && key !== HTML_CACHE) {
          return caches.delete(key);
        }
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (event) {
  if (event && event.data === 'SKIP_WAITING') self.skipWaiting();
});

function isHtmlRequest(request, url) {
  if (request.mode === 'navigate') return true;
  var accept = request.headers.get('accept') || '';
  if (accept.indexOf('text/html') >= 0) return true;
  return /\.html$/.test(url.pathname) || url.pathname === '/' || url.pathname === '/index.html';
}

function isStaticAsset(url) {
  return url.pathname.indexOf('/assets/') === 0 || url.pathname === '/manifest.webmanifest';
}

function networkFirstHtml(event, request) {
  return fetch(request).then(function (res) {
    if (res && res.ok && res.type === 'basic') {
      var copy = res.clone();
      caches.open(HTML_CACHE).then(function (cache) { cache.put(request, copy); }).catch(function () {});
    }
    return res;
  }).catch(function () {
    return caches.match(request).then(function (hit) {
      if (hit) return hit;
      return caches.match(request, { ignoreSearch: true });
    }).then(function (hit) {
      if (hit) return hit;
      return caches.match(OFFLINE_URL).then(function (off) {
        if (off) return off;
        return new Response('<!doctype html><meta charset="utf-8"><title>오프라인</title><p>인터넷 연결이 없습니다. 연결 후 다시 시도해 주세요.</p>', {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
      });
    });
  });
}

function cacheFirstAsset(event, request) {
  return caches.match(request).then(function (hit) {
    var net = fetch(request).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(STATIC_CACHE).then(function (cache) { cache.put(request, copy); }).catch(function () {});
      }
      return res;
    }).catch(function () { return null; });
    if (hit) {
      event.waitUntil(net.then(function () {}, function () {}));
      return hit;
    }
    return net.then(function (res) {
      return res || new Response('', { status: 503, statusText: 'offline' });
    });
  });
}

function networkWithCacheFallback(request) {
  return fetch(request).then(function (res) {
    if (res && res.ok && res.type === 'basic') {
      var copy = res.clone();
      caches.open(STATIC_CACHE).then(function (cache) { cache.put(request, copy); }).catch(function () {});
    }
    return res;
  }).catch(function () {
    return caches.match(request).then(function (hit) {
      return hit || new Response('', { status: 503, statusText: 'offline' });
    });
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (!request || request.method !== 'GET') return;
  var url;
  try { url = new URL(request.url); } catch (e) { return; }
  /* 외부(광고·쿠팡 배너·폰트 CDN 등) 요청은 손대지 않고 브라우저 기본 처리로 통과 */
  if (url.origin !== self.location.origin) return;
  if (request.headers.get('range')) return;
  if (url.pathname === '/sw.js') return;

  if (isHtmlRequest(request, url)) {
    event.respondWith(networkFirstHtml(event, request));
    return;
  }
  if (isStaticAsset(url)) {
    event.respondWith(cacheFirstAsset(event, request));
    return;
  }
  event.respondWith(networkWithCacheFallback(request));
});
