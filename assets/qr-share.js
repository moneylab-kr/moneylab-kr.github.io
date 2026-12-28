/* =========================================================
   세후지갑 계산기 — QR · 공유 모달 + 자체 포함 순수 JS QR 생성기
   ---------------------------------------------------------
   · 외부 QR API 호출 없음. 네트워크 요청 0.
     ISO/IEC 18004 QR Code — 바이트 모드 · 오류수정 레벨 M · 버전 1~40
     (Reed-Solomon GF(256) · 마스크 8종 페널티 평가 · quiet zone 4모듈)
   · 버튼: #result-qr-share (계산기 54종 공통 · 결과 저장·공유 줄)
     누르면 지금 계산 조건이 담긴 공유 URL(MoneyShare.shareURL)로
       ① 공유 URL 표시 + 링크 복사(토스트)
       ② 스캔 가능한 QR 코드(SVG · 흰 여백 4모듈)
       ③ QR 이미지 저장(PNG 다운로드)
       ④ navigator.share 지원 시 공유하기 버튼
   · QR 은 이 브라우저에서만 그립니다. 입력값·URL 어디에도 외부로 보내지 않습니다.
   ========================================================= */
(function (global) {
  'use strict';

  /* =========================================================
     1) QR 인코더 (바이트 모드 · 레벨 M)
     ========================================================= */
  var Q = {};

  /* ISO/IEC 18004 Table 9 — 레벨 M: 버전별 블록당 오류수정 코드워드 수 / 블록 수 (버전 1~40) */
  var ECC_PER_BLOCK = [0,
    10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26,
    26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
  var NUM_BLOCKS = [0,
    1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16,
    17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];

  var MIN_VERSION = 1;
  var MAX_VERSION = 40;
  var QUIET = 4;

  /** 버전별 전체 코드워드 수(데이터+오류수정) — ISO/IEC 18004 모듈 수 계산식 */
  function rawCodewords(ver) {
    var r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      var numAlign = Math.floor(ver / 7) + 2;
      r -= (25 * numAlign - 10) * numAlign - 55;
      if (ver >= 7) r -= 36;
    }
    return Math.floor(r / 8);
  }

  function dataCodewords(ver) {
    return rawCodewords(ver) - ECC_PER_BLOCK[ver] * NUM_BLOCKS[ver];
  }

  /** 바이트 모드에서 버전별로 담을 수 있는 최대 바이트 수 */
  function maxBytes(ver) {
    if (ver < MIN_VERSION || ver > MAX_VERSION) return -1;
    var countBits = ver <= 9 ? 8 : 16;
    return Math.floor((dataCodewords(ver) * 8 - 4 - countBits) / 8);
  }
  Q.maxBytes = maxBytes;
  Q.rawCodewords = rawCodewords;
  Q.dataCodewords = dataCodewords;

  /** 문자열 → UTF-8 바이트 배열 (서로게이트 쌍 포함) */
  function utf8Bytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < str.length) {
        var c2 = str.charCodeAt(i + 1);
        if (c2 >= 0xDC00 && c2 <= 0xDFFF) {
          c = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
          i++;
        }
      }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) { out.push(0xC0 | (c >> 6), 0x80 | (c & 63)); }
      else if (c < 0x10000) { out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); }
      else { out.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); }
    }
    return out;
  }
  Q.utf8Bytes = utf8Bytes;

  function getBit(x, i) { return ((x >>> i) & 1) != 0; }

  /* GF(256) 곱셈 — 원시 다항식 x^8 + x^4 + x^3 + x^2 + 1 (0x11D) */
  function gfMul(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11D);
      z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xFF;
  }

  /** Reed-Solomon 생성 다항식(나눗셈용 계수 배열) */
  function rsDivisor(degree) {
    var result = [];
    for (var i = 0; i < degree - 1; i++) result.push(0);
    result.push(1);
    var root = 1;
    for (var k = 0; k < degree; k++) {
      for (var j = 0; j < result.length; j++) {
        result[j] = gfMul(result[j], root);
        if (j + 1 < result.length) result[j] ^= result[j + 1];
      }
      root = gfMul(root, 2);
    }
    return result;
  }

  /** 데이터 코드워드의 Reed-Solomon 나머지(오류수정 코드워드) */
  function rsRemainder(data, divisor) {
    var result = [];
    for (var i = 0; i < divisor.length; i++) result.push(0);
    for (var d = 0; d < data.length; d++) {
      var factor = data[d] ^ result.shift();
      result.push(0);
      for (var j = 0; j < divisor.length; j++) result[j] ^= gfMul(divisor[j], factor);
    }
    return result;
  }

  function pushBits(bits, value, len) {
    for (var i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  }

  function alignmentPositions(ver) {
    if (ver == 1) return [];
    var numAlign = Math.floor(ver / 7) + 2;
    var step = (ver == 32) ? 26 : Math.ceil((ver * 4 + 4) / (numAlign * 2 - 2)) * 2;
    var result = [6];
    for (var pos = ver * 4 + 10; result.length < numAlign; pos -= step) result.splice(1, 0, pos);
    return result;
  }

  function maskBit(mask, x, y) {
    switch (mask) {
      case 0: return (x + y) % 2 == 0;
      case 1: return y % 2 == 0;
      case 2: return x % 3 == 0;
      case 3: return (x + y) % 3 == 0;
      case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 == 0;
      case 5: return (x * y) % 2 + (x * y) % 3 == 0;
      case 6: return ((x * y) % 2 + (x * y) % 3) % 2 == 0;
      case 7: return ((x + y) % 2 + (x * y) % 3) % 2 == 0;
    }
    return false;
  }

  /**
   * text 를 QR 바이트 모드 · 레벨 M 으로 인코딩합니다.
   * 반환: { ok:true, version, size, ecLevel:'M', mask, mode:'byte', bytes, text, modules:[[0|1...]] }
   *       또는 { ok:false, reason:'empty'|'too-long', ... }
   */
  Q.encode = function (text, opts) {
    var forceMask = opts && typeof opts.mask === 'number' ? opts.mask : -1;
    var str = text === null || text === undefined ? '' : String(text);
    var bytes = utf8Bytes(str);
    if (!bytes.length) return { ok: false, reason: 'empty' };

    var ver = 0;
    for (var v = MIN_VERSION; v <= MAX_VERSION; v++) {
      if (bytes.length <= maxBytes(v)) { ver = v; break; }
    }
    if (!ver) {
      return { ok: false, reason: 'too-long', length: bytes.length, max: maxBytes(MAX_VERSION) };
    }

    /* 1) 데이터 비트: 모드 표시(0100) + 문자 수 + 바이트 + 종결자 + 패딩 */
    var bits = [];
    pushBits(bits, 4, 4);
    pushBits(bits, bytes.length, ver <= 9 ? 8 : 16);
    for (var i = 0; i < bytes.length; i++) pushBits(bits, bytes[i], 8);
    var capacityBits = dataCodewords(ver) * 8;
    for (var t = 0; t < 4 && bits.length < capacityBits; t++) bits.push(0);
    while (bits.length % 8 != 0) bits.push(0);
    var data = [];
    for (var b = 0; b < bits.length; b += 8) {
      var byte = 0;
      for (var k = 0; k < 8; k++) byte = (byte << 1) | bits[b + k];
      data.push(byte);
    }
    var pad = [0xEC, 0x11];
    var padIndex = 0;
    while (data.length < dataCodewords(ver)) {
      data.push(pad[padIndex]);
      padIndex ^= 1;
    }

    /* 2) 블록 분할 + 오류수정 코드워드(Reed-Solomon) + 인터리브 */
    var numBlocks = NUM_BLOCKS[ver];
    var eccLen = ECC_PER_BLOCK[ver];
    var rawTotal = rawCodewords(ver);
    var numShortBlocks = numBlocks - rawTotal % numBlocks;
    var shortBlockLen = Math.floor(rawTotal / numBlocks);
    var shortDataLen = shortBlockLen - eccLen;
    var divisor = rsDivisor(eccLen);
    var blocks = [];
    var offset = 0;
    for (var bl = 0; bl < numBlocks; bl++) {
      var dlen = shortDataLen + (bl < numShortBlocks ? 0 : 1);
      var dat = data.slice(offset, offset + dlen);
      offset += dlen;
      blocks.push({ data: dat, ecc: rsRemainder(dat, divisor) });
    }
    var codewords = [];
    for (var di = 0; di <= shortDataLen; di++) {
      for (var bi = 0; bi < numBlocks; bi++) {
        if (di < blocks[bi].data.length) codewords.push(blocks[bi].data[di]);
      }
    }
    for (var ei = 0; ei < eccLen; ei++) {
      for (var bj = 0; bj < numBlocks; bj++) codewords.push(blocks[bj].ecc[ei]);
    }
    if (codewords.length != rawTotal) return { ok: false, reason: 'internal' };

    /* 3) 매트릭스 그리기 */
    var size = ver * 4 + 17;
    var modules = [];
    var isFunc = [];
    for (var y = 0; y < size; y++) {
      var row = [], frow = [];
      for (var x = 0; x < size; x++) { row.push(0); frow.push(false); }
      modules.push(row);
      isFunc.push(frow);
    }
    function setFunc(x, y, dark) {
      if (x < 0 || y < 0 || x >= size || y >= size) return;
      modules[y][x] = dark ? 1 : 0;
      isFunc[y][x] = true;
    }
    function drawFinder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) {
        for (var dx = -4; dx <= 4; dx++) {
          var dist = Math.max(Math.abs(dx), Math.abs(dy));
          setFunc(cx + dx, cy + dy, dist != 2 && dist != 4);
        }
      }
    }
    function drawAlign(cx, cy) {
      for (var dy = -2; dy <= 2; dy++) {
        for (var dx = -2; dx <= 2; dx++) {
          setFunc(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) != 1);
        }
      }
    }
    function drawFormat(mask) {
      var fdata = mask;  /* 레벨 M 비트 = 00 → (0<<3)|mask */
      var rem = fdata;
      for (var f = 0; f < 10; f++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      var fbits = ((fdata << 10) | rem) ^ 0x5412;
      for (var i1 = 0; i1 <= 5; i1++) setFunc(8, i1, getBit(fbits, i1));
      setFunc(8, 7, getBit(fbits, 6));
      setFunc(8, 8, getBit(fbits, 7));
      setFunc(7, 8, getBit(fbits, 8));
      for (var i2 = 9; i2 < 15; i2++) setFunc(14 - i2, 8, getBit(fbits, i2));
      for (var i3 = 0; i3 < 8; i3++) setFunc(size - 1 - i3, 8, getBit(fbits, i3));
      for (var i4 = 8; i4 < 15; i4++) setFunc(8, size - 15 + i4, getBit(fbits, i4));
      setFunc(8, size - 8, true);  /* dark module */
    }
    function drawVersion() {
      if (ver < 7) return;
      var rem = ver;
      for (var i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      var vbits = (ver << 12) | rem;
      for (var j = 0; j < 18; j++) {
        var bit = getBit(vbits, j);
        var a = size - 11 + j % 3;
        var b2 = Math.floor(j / 3);
        setFunc(a, b2, bit);
        setFunc(b2, a, bit);
      }
    }

    for (var ti = 0; ti < size; ti++) {
      setFunc(6, ti, ti % 2 == 0);
      setFunc(ti, 6, ti % 2 == 0);
    }
    drawFinder(3, 3);
    drawFinder(size - 4, 3);
    drawFinder(3, size - 4);
    var apos = alignmentPositions(ver);
    for (var ai = 0; ai < apos.length; ai++) {
      for (var aj = 0; aj < apos.length; aj++) {
        if ((ai == 0 && aj == 0) || (ai == 0 && aj == apos.length - 1) || (ai == apos.length - 1 && aj == 0)) continue;
        drawAlign(apos[ai], apos[aj]);
      }
    }
    drawFormat(0);
    drawVersion();

    /* 데이터 모듈 배치 (우측 아래부터 2열 지그재그 · 세로 타이밍 열 6 건너뜀) */
    var bitIndex = 0;
    var totalBits = codewords.length * 8;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right == 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (var jj = 0; jj < 2; jj++) {
          var mx = right - jj;
          var upward = ((right + 1) & 2) == 0;
          var my = upward ? size - 1 - vert : vert;
          if (!isFunc[my][mx] && bitIndex < totalBits) {
            modules[my][mx] = getBit(codewords[bitIndex >>> 3], 7 - (bitIndex & 7)) ? 1 : 0;
            bitIndex++;
          }
        }
      }
    }

    function applyMask(mask) {
      for (var y2 = 0; y2 < size; y2++) {
        for (var x2 = 0; x2 < size; x2++) {
          if (!isFunc[y2][x2] && maskBit(mask, x2, y2)) modules[y2][x2] ^= 1;
        }
      }
    }
    function finderAddHistory(runLength, runHistory) {
      if (runHistory[0] == 0) runLength += size;  /* 첫 런 앞의 밝은 여백 보정 */
      runHistory.pop();
      runHistory.unshift(runLength);
    }
    function finderCount(runHistory) {
      var n = runHistory[1];
      var core = n > 0 && runHistory[2] == n && runHistory[3] == n * 3 && runHistory[4] == n && runHistory[5] == n;
      return (core && runHistory[0] >= n * 4 && runHistory[6] >= n ? 1 : 0) +
             (core && runHistory[6] >= n * 4 && runHistory[0] >= n ? 1 : 0);
    }
    function finderTerminate(runColor, runLength, runHistory) {
      if (runColor) {
        finderAddHistory(runLength, runHistory);
        runLength = 0;
      }
      runLength += size;
      finderAddHistory(runLength, runHistory);
      return finderCount(runHistory);
    }
    function penalty() {
      var score = 0;
      var x3, y3;
      for (y3 = 0; y3 < size; y3++) {
        var runColor = false, runLen = 0, hist = [0, 0, 0, 0, 0, 0, 0];
        for (x3 = 0; x3 < size; x3++) {
          if ((modules[y3][x3] == 1) == runColor) {
            runLen++;
            if (runLen == 5) score += 3;
            else if (runLen > 5) score++;
          } else {
            finderAddHistory(runLen, hist);
            if (!runColor) score += finderCount(hist) * 40;
            runColor = (modules[y3][x3] == 1);
            runLen = 1;
          }
        }
        score += finderTerminate(runColor, runLen, hist) * 40;
      }
      for (x3 = 0; x3 < size; x3++) {
        var runColor2 = false, runLen2 = 0, hist2 = [0, 0, 0, 0, 0, 0, 0];
        for (y3 = 0; y3 < size; y3++) {
          if ((modules[y3][x3] == 1) == runColor2) {
            runLen2++;
            if (runLen2 == 5) score += 3;
            else if (runLen2 > 5) score++;
          } else {
            finderAddHistory(runLen2, hist2);
            if (!runColor2) score += finderCount(hist2) * 40;
            runColor2 = (modules[y3][x3] == 1);
            runLen2 = 1;
          }
        }
        score += finderTerminate(runColor2, runLen2, hist2) * 40;
      }
      for (y3 = 0; y3 < size - 1; y3++) {
        for (x3 = 0; x3 < size - 1; x3++) {
          var c = modules[y3][x3];
          if (c == modules[y3][x3 + 1] && c == modules[y3 + 1][x3] && c == modules[y3 + 1][x3 + 1]) score += 3;
        }
      }
      var dark = 0;
      for (var yy = 0; yy < size; yy++) for (var xx = 0; xx < size; xx++) if (modules[yy][xx]) dark++;
      var total = size * size;
      var kBal = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
      score += kBal * 10;
      return score;
    }

    var bestMask = 0, bestScore = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      applyMask(mask);
      drawFormat(mask);
      var score = penalty();
      if (score < bestScore) { bestScore = score; bestMask = mask; }
      applyMask(mask);
    }
    if (forceMask >= 0 && forceMask < 8) bestMask = forceMask;
    applyMask(bestMask);
    drawFormat(bestMask);

    return {
      ok: true,
      version: ver,
      size: size,
      ecLevel: 'M',
      mask: bestMask,
      penalty: bestScore,
      mode: 'byte',
      bytes: bytes.length,
      text: str,
      modules: modules
    };
  };

  /** QR 매트릭스를 SVG path d 문자열로 (quiet zone 4모듈 포함 좌표) */
  Q.toPath = function (spec, quiet) {
    var q = quiet == null ? QUIET : quiet;
    var m = spec.modules, n = spec.size;
    var parts = [];
    for (var y = 0; y < n; y++) {
      var x = 0;
      while (x < n) {
        if (m[y][x]) {
          var start = x;
          while (x < n && m[y][x]) x++;
          parts.push('M' + (start + q) + ',' + (y + q) + 'h' + (x - start) + 'v1h-' + (x - start) + 'z');
        } else {
          x++;
        }
      }
    }
    return parts.join('');
  };

  Q.darkCount = function (spec) {
    var count = 0;
    for (var y = 0; y < spec.size; y++) {
      for (var x = 0; x < spec.size; x++) if (spec.modules[y][x]) count++;
    }
    return count;
  };

  Q.quiet = QUIET;

  /** SVG 엘리먼트 생성 (흰 배경 + quiet zone 4모듈 · crispEdges) */
  Q.svg = function (doc, spec, px) {
    var quiet = Q.quiet;
    var n = spec.size + quiet * 2;
    var ns = ['http', ':', '//www.w3.org/2000/svg'].join('');
    var svg = doc.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + n + ' ' + n);
    if (px) {
      svg.setAttribute('width', px);
      svg.setAttribute('height', px);
    }
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '계산 조건 링크 QR 코드');
    svg.setAttribute('shape-rendering', 'crispEdges');
    var bg = doc.createElementNS(ns, 'rect');
    bg.setAttribute('x', 0);
    bg.setAttribute('y', 0);
    bg.setAttribute('width', n);
    bg.setAttribute('height', n);
    bg.setAttribute('fill', '#ffffff');
    svg.appendChild(bg);
    var path = doc.createElementNS(ns, 'path');
    path.setAttribute('d', Q.toPath(spec, quiet));
    path.setAttribute('fill', '#111111');
    svg.appendChild(path);
    return svg;
  };

  /** PNG 저장용 캔버스 (흰 여백 quiet zone 포함 · 정사각형) */
  Q.toCanvas = function (doc, spec, px) {
    var quiet = Q.quiet;
    var n = spec.size + quiet * 2;
    var target = px || 1024;
    var scale = Math.max(1, Math.floor(target / n));
    var dim = n * scale;
    var canvas = doc.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    var ctx = canvas.getContext ? canvas.getContext('2d') : null;
    if (!ctx) return canvas;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = '#111111';
    for (var y = 0; y < spec.size; y++) {
      for (var x = 0; x < spec.size; x++) {
        if (spec.modules[y][x]) ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
      }
    }
    return canvas;
  };

  global.MoneyQR = Q;

  /* =========================================================
     2) QR · 공유 모달 UI
     ========================================================= */
  var M = {};
  var state = { overlay: null, modal: null, box: null, urlEl: null, copyBtn: null, saveBtn: null, nativeBtn: null, noteEl: null, closeBtn: null, toastEl: null, toastTimer: null, lastFocus: null, spec: null, url: '' };

  function doc() { return global.document; }
  function str(v) { return v === null || v === undefined ? '' : String(v); }

  function make(tag, cls, text) {
    var d = doc();
    var el = d.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function toast(msg, bad) {
    var d = doc();
    if (!d || !d.body) return;
    var el = state.toastEl;
    if (!el) {
      if (typeof d.querySelector === 'function') el = d.querySelector('.ml-toast');
      if (!el) {
        el = d.createElement('div');
        el.className = 'ml-toast';
        el.setAttribute('role', 'status');
        el.setAttribute('aria-live', 'polite');
        d.body.appendChild(el);
      }
      state.toastEl = el;
    }
    el.textContent = str(msg);
    if (bad) el.classList.add('is-bad'); else el.classList.remove('is-bad');
    el.classList.add('is-on');
    if (state.toastTimer && typeof global.clearTimeout === 'function') { try { global.clearTimeout(state.toastTimer); } catch (e) { /* 무시 */ } }
    if (typeof global.setTimeout === 'function') {
      state.toastTimer = global.setTimeout(function () {
        if (el && el.classList) el.classList.remove('is-on');
      }, 2600);
    }
  }
  M.toast = toast;

  function kitNow() {
    var MS = global.MoneyShare;
    if (MS && typeof MS.kit === 'function') {
      try { var k = MS.kit(); if (k) return k; } catch (e) { /* 무시 */ }
    }
    return null;
  }

  function shareURLNow() {
    var MS = global.MoneyShare;
    var k = kitNow();
    if (MS && k && typeof MS.shareURL === 'function') {
      try { var u = MS.shareURL(k); if (u) return u; } catch (e) { /* 무시 */ }
    }
    var loc = global.location || {};
    return str(loc.href || '');
  }

  function qrFilename() {
    var k = kitNow();
    var page = k && k.page ? String(k.page) : 'result';
    var base = page.replace(/\.html$/i, '').replace(/[^a-z0-9\-]/gi, '').toLowerCase() || 'result';
    var stamp = '';
    var MS = global.MoneyShare;
    if (MS && typeof MS.stamp === 'function') { try { stamp = MS.stamp(); } catch (e) { stamp = ''; } }
    if (!stamp) {
      var d = new Date();
      var mm = d.getMonth() + 1, dd = d.getDate();
      stamp = '' + d.getFullYear() + (mm < 10 ? '0' : '') + mm + (dd < 10 ? '0' : '') + dd;
    }
    return 'moneylab-qr-' + base + '-' + stamp + '.png';
  }

  function ensureModal() {
    if (state.overlay) return state.overlay;
    var d = doc();
    if (!d || !d.body) return null;

    var overlay = make('div', 'qr-overlay');
    overlay.id = 'qr-overlay';
    overlay.hidden = true;
    overlay.addEventListener('click', function (ev) {
      if (ev && ev.target === overlay) M.close();
    });

    var modal = make('div', 'qr-modal');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'qr-title');
    modal.addEventListener('click', function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); });

    var head = make('div', 'qr-modal__head');
    var h = make('h2', 'qr-modal__title', 'QR · 공유');
    h.id = 'qr-title';
    var sub = make('p', 'qr-modal__sub', '휴대폰 카메라로 스캔하면 지금 계산 조건 그대로 열립니다.');
    var closeBtn = make('button', 'qr-modal__close', '닫기');
    closeBtn.type = 'button';
    closeBtn.id = 'qr-close';
    closeBtn.addEventListener('click', M.close);
    head.appendChild(h);
    head.appendChild(closeBtn);
    head.appendChild(sub);

    var body = make('div', 'qr-modal__body');
    var box = make('div', 'qr-box');
    box.id = 'qr-code';
    var side = make('div', 'qr-side');
    var urlLabel = make('p', 'qr-url-label', '공유 링크 (계산 조건 포함)');
    var urlEl = make('p', 'qr-url');
    urlEl.id = 'qr-url';
    var actions = make('div', 'qr-actions');
    var copyBtn = make('button', 'btn', '링크 복사');
    copyBtn.type = 'button';
    copyBtn.id = 'qr-copy';
    var saveBtn = make('button', 'btn btn--ghost', 'QR 이미지 저장 (PNG)');
    saveBtn.type = 'button';
    saveBtn.id = 'qr-save';
    var nativeBtn = make('button', 'btn btn--ghost', '공유하기');
    nativeBtn.type = 'button';
    nativeBtn.id = 'qr-native';
    nativeBtn.hidden = true;
    actions.appendChild(copyBtn);
    actions.appendChild(saveBtn);
    actions.appendChild(nativeBtn);
    side.appendChild(urlLabel);
    side.appendChild(urlEl);
    side.appendChild(actions);
    body.appendChild(box);
    body.appendChild(side);

    var note = make('p', 'qr-note', 'QR 코드는 이 브라우저에서 직접 만들며, 외부 서버로 계산 조건이나 주소를 보내지 않습니다.');
    modal.appendChild(head);
    modal.appendChild(body);
    modal.appendChild(note);
    overlay.appendChild(modal);
    d.body.appendChild(overlay);

    copyBtn.addEventListener('click', onCopy);
    saveBtn.addEventListener('click', onSave);
    nativeBtn.addEventListener('click', onNativeShare);

    state.overlay = overlay;
    state.modal = modal;
    state.box = box;
    state.urlEl = urlEl;
    state.copyBtn = copyBtn;
    state.saveBtn = saveBtn;
    state.nativeBtn = nativeBtn;
    state.noteEl = note;
    state.closeBtn = closeBtn;
    return overlay;
  }

  function onCopy() {
    if (!state.url) return;
    var MS = global.MoneyShare;
    if (MS && typeof MS.copy === 'function') {
      MS.copy(state.url, function (ok) {
        if (ok) toast('공유 링크를 복사했습니다.');
        else {
          selectUrl();
          toast('자동 복사가 막혔습니다. 주소를 길게 눌러 복사하세요.', true);
        }
      });
    } else {
      selectUrl();
      toast('주소를 길게 눌러 복사하세요.', true);
    }
  }

  function selectUrl() {
    try {
      var el = state.urlEl;
      if (el && global.getSelection) {
        var range = doc().createRange();
        range.selectNodeContents(el);
        var sel = global.getSelection();
        if (sel) { sel.removeAllRanges(); sel.addRange(range); }
      }
    } catch (e) { /* 무시 */ }
  }

  function onSave() {
    var spec = state.spec;
    if (!spec || !spec.ok) { toast('QR 코드를 만들지 못했습니다.', true); return; }
    var d = doc();
    var name = qrFilename();
    try {
      var canvas = Q.toCanvas(d, spec, 1024);
      var save = function (href, isBlob) {
        try {
          if (isBlob && global.URL && typeof global.URL.createObjectURL === 'function') {
            var blobUrl = global.URL.createObjectURL(href);
            clickDownload(blobUrl, name);
            if (typeof global.setTimeout === 'function') {
              global.setTimeout(function () { try { global.URL.revokeObjectURL(blobUrl); } catch (e) { /* 무시 */ } }, 1500);
            }
          } else {
            clickDownload(href, name);
          }
          toast('QR 이미지를 저장했습니다 · ' + name);
        } catch (e) {
          toast('QR 이미지 저장이 막혔습니다. 화면을 캡처해 주세요.', true);
        }
      };
      if (typeof canvas.toBlob === 'function' && global.Blob && global.URL && typeof global.URL.createObjectURL === 'function') {
        canvas.toBlob(function (blob) {
          if (blob) save(blob, true);
          else if (typeof canvas.toDataURL === 'function') save(canvas.toDataURL('image/png'), false);
          else toast('QR 이미지 저장이 막혔습니다. 화면을 캡처해 주세요.', true);
        }, 'image/png');
      } else if (typeof canvas.toDataURL === 'function') {
        save(canvas.toDataURL('image/png'), false);
      } else {
        toast('이 브라우저에서는 QR 이미지 저장을 지원하지 않습니다.', true);
      }
    } catch (e2) {
      toast('QR 이미지 저장이 막혔습니다. 화면을 캡처해 주세요.', true);
    }
  }

  function clickDownload(href, name) {
    var d = doc();
    var a = d.createElement('a');
    a.href = href;
    a.download = name;
    a.rel = 'noopener';
    if (a.style) { a.style.position = 'fixed'; a.style.left = '-9999px'; }
    d.body.appendChild(a);
    if (typeof a.click === 'function') a.click();
    if (a.parentNode && a.parentNode.removeChild) a.parentNode.removeChild(a);
  }

  function onNativeShare() {
    var nav = global.navigator;
    if (!nav || typeof nav.share !== 'function' || !state.url) return;
    try {
      var p = nav.share({ title: str(doc().title || '세후지갑 계산기'), text: '세후지갑 계산 결과 — 같은 조건으로 다시 열기', url: state.url });
      if (p && typeof p.then === 'function') p.then(function () { toast('공유 창을 열었습니다.'); }, function () { /* 취소 포함 — 조용히 */ });
    } catch (e) { /* 무시 */ }
  }

  function render(spec, url) {
    var d = doc();
    /* QR 영역 다시 그리기 */
    var box = state.box;
    if (box) {
      if (typeof box.removeChild === 'function') {
        while (box.firstChild) box.removeChild(box.firstChild);
      } else if (box.children) {
        box.children.length = 0;
      }
      if (spec && spec.ok) {
        box.appendChild(Q.svg(d, spec, 240));
        box.hidden = false;
      } else {
        box.appendChild(make('p', 'qr-fail', 'QR 코드를 만들지 못했습니다. 아래 링크를 복사해 주세요.'));
      }
    }
    if (state.urlEl) state.urlEl.textContent = url;
    var nav = global.navigator;
    var canNative = !!(nav && typeof nav.share === 'function');
    if (state.nativeBtn) state.nativeBtn.hidden = !canNative;
    if (state.saveBtn) state.saveBtn.disabled = !(spec && spec.ok);
    state.spec = spec;
    state.url = url;
  }

  /** 키보드 포커스 트랩 — 모달 안 버튼 사이에서만 Tab 이 돕니다 */
  function trapFocus(ev) {
    var items = [];
    var cand = [state.closeBtn, state.copyBtn, state.saveBtn, state.nativeBtn];
    for (var i = 0; i < cand.length; i++) {
      var el = cand[i];
      if (!el || el.hidden || el.disabled) continue;
      items.push(el);
    }
    if (!items.length) return;
    var d = doc();
    var active = d ? d.activeElement : null;
    var idx = -1;
    for (var j = 0; j < items.length; j++) if (items[j] === active) idx = j;
    var first = items[0], last = items[items.length - 1];
    if (ev && ev.shiftKey) {
      if (idx <= 0) { if (typeof ev.preventDefault === 'function') ev.preventDefault(); try { last.focus(); } catch (e) { /* 무시 */ } }
    } else if (idx === -1 || idx === items.length - 1) {
      if (typeof ev.preventDefault === 'function') ev.preventDefault();
      try { first.focus(); } catch (e2) { /* 무시 */ }
    }
  }

  /** 모달 열기 — 현재 계산 조건 URL 로 QR 생성 */
  M.open = function (trigger) {
    var d = doc();
    if (!d) return false;
    if (!ensureModal()) return false;
    var url = shareURLNow();
    if (!url) { toast('공유할 링크를 만들지 못했습니다.', true); return false; }
    var spec = Q.encode(url);
    render(spec, url);
    state.lastFocus = (trigger && typeof trigger.focus === 'function') ? trigger : (d.activeElement || null);
    state.overlay.hidden = false;
    if (d.body && d.body.classList) d.body.classList.add('qr-open');
    if (state.closeBtn && typeof state.closeBtn.focus === 'function') {
      try { state.closeBtn.focus(); } catch (e) { /* 무시 */ }
    }
    return true;
  };

  M.close = function () {
    if (!state.overlay || state.overlay.hidden) return;
    state.overlay.hidden = true;
    var d = doc();
    if (d && d.body && d.body.classList) d.body.classList.remove('qr-open');
    var lf = state.lastFocus;
    state.lastFocus = null;
    if (lf && typeof lf.focus === 'function') { try { lf.focus(); } catch (e) { /* 무시 */ } }
  };

  M.isOpen = function () { return !!(state.overlay && !state.overlay.hidden); };

  M.url = function () { return state.url; };
  M.spec = function () { return state.spec; };
  M.filename = qrFilename;

  function bind() {
    var d = doc();
    if (!d || typeof d.getElementById !== 'function') return false;
    var btn = d.getElementById('result-qr-share');
    if (!btn) return false;
    if (!btn.__qrBound && typeof btn.addEventListener === 'function') {
      btn.addEventListener('click', function (ev) {
        if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
        M.open(btn);
      });
      btn.__qrBound = true;
    }
    if (typeof d.addEventListener === 'function' && !M.__keyBound) {
      d.addEventListener('keydown', function (ev) {
        if (!M.isOpen() || !ev) return;
        if (ev.key === 'Escape' || ev.key === 'Esc') {
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
          M.close();
        } else if (ev.key === 'Tab') {
          trapFocus(ev);
        }
      });
      M.__keyBound = true;
    }
    return true;
  }
  M.bind = bind;

  if (typeof global.addEventListener === 'function' && global.document) {
    if (global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', bind);
    } else {
      bind();
    }
  }

  global.MoneyQRShare = M;
})(typeof globalThis !== 'undefined' ? globalThis : this);
