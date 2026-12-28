/* =========================================================
   세후지갑 계산기 — 결과 공유 카드 이미지 (1080×1080 PNG)
   ---------------------------------------------------------
   순수 Canvas API 만으로 그립니다. 외부 서버 전송·외부 CDN 이미지·원격 폰트 요청 없음
   (도형·텍스트·인라인 벡터만 사용 → 캔버스 오염(tainted canvas) 없음).

   - 데이터: 각 계산기 페이지의 MoneyShare 키트가 가진 결과 카드 스펙(kit.card())을 그대로 씁니다.
     spec = { title, subtitle, headline:{label,value,sub}, rows:[{label,value}...], notes:[...], dateLabel }
   - 저장: 모바일 등 Web Share API(files) 지원 환경은 공유 시트로, 그 외에는 <a download> PNG 다운로드 + 토스트.
   - 연결: 페이지에 #result-share-card 버튼이 있으면 자동으로 바인딩됩니다(계산기 54종 공통).
   ========================================================= */
(function (global) {
  'use strict';

  var W = 1080, H = 1080, PAD = 72;
  var FONT = "'Pretendard Variable', Pretendard, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', sans-serif";

  var INK = '#191f28';
  var INK2 = '#4e5968';
  var MUTED = '#5d6878';
  var FAINT = '#8b95a5';
  var LINE = '#e5ebf3';
  var LINE_SOFT = '#eef2f8';
  var BG = '#f7f9fc';
  var SURFACE = '#ffffff';
  var PRIMARY = '#2563eb';
  var PRIMARY_DARK = '#1d4ed8';
  var PRIMARY_SOFT = '#eff6ff';
  var PRIMARY_LINE = '#c7d9fb';

  var DISCLAIMER = '입력값과 공개된 세율·제도를 바탕으로 한 참고용 추정치이며, 실제 금액은 달라질 수 있습니다.';
  var SITE_URL = 'moneylab-kr.github.io';

  var SC = {};

  function str(v) { return v === null || v === undefined ? '' : String(v); }

  function font(size, weight) {
    return (weight || 600) + ' ' + size + 'px ' + FONT;
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, rr);
      return;
    }
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  /** 글자 단위 줄바꿈. maxLines 를 넘으면 마지막 줄에 말줄임표. */
  function wrap(ctx, text, maxW, maxLines) {
    var s = str(text).replace(/\s+/g, ' ').trim();
    if (!s) return [];
    var lines = [];
    var line = '';
    for (var i = 0; i < s.length; i++) {
      var next = line + s.charAt(i);
      if (line && ctx.measureText(next).width > maxW) {
        lines.push(line);
        line = s.charAt(i);
        if (maxLines && lines.length === maxLines) { line = ''; break; }
      } else {
        line = next;
      }
    }
    if (line && (!maxLines || lines.length < maxLines)) lines.push(line);
    if (maxLines && lines.length === maxLines) {
      // 남은 글자가 있으면 마지막 줄을 말줄임표로 다듬습니다.
      var consumed = lines.join('').length;
      if (consumed < s.replace(/\s+/g, ' ').trim().length) {
        var last = lines[lines.length - 1];
        while (last.length > 1 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
        lines[lines.length - 1] = last.replace(/\s+$/, '') + '…';
      }
    }
    return lines;
  }

  /** 한 줄에 맞도록 말줄임표 처리 */
  function ellipsize(ctx, text, maxW) {
    var s = str(text).replace(/\s+/g, ' ').trim();
    if (!s) return '';
    if (ctx.measureText(s).width <= maxW) return s;
    var cut = s;
    while (cut.length > 1 && ctx.measureText(cut + '…').width > maxW) cut = cut.slice(0, -1);
    return cut.replace(/\s+$/, '') + '…';
  }

  /** maxW 에 맞을 때까지 글자 크기를 줄입니다. */
  function fitSize(ctx, text, maxW, start, min, weight) {
    var size = start;
    ctx.font = font(size, weight);
    while (size > min && ctx.measureText(text).width > maxW) {
      size -= 2;
      ctx.font = font(size, weight);
    }
    return size;
  }

  function getCanvas() {
    var doc = global.document;
    if (!doc || typeof doc.createElement !== 'function') return null;
    var canvas = doc.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    return { canvas: canvas, ctx: ctx };
  }

  function urlFor(page) {
    var p = str(page).replace(/^\/+/, '');
    if (p && p !== 'index.html' && p !== 'index') return SITE_URL + '/' + p;
    return SITE_URL;
  }

  /**
   * 공유 카드 캔버스를 만듭니다. 1080×1080 고정.
   * @param {object} spec  kit.card() 스펙 + { page }
   * @param {object} [given] 테스트용 캔버스 주입
   * @returns {HTMLCanvasElement|null}
   */
  SC.render = function (spec, given) {
    spec = spec || {};
    var made = given ? { canvas: given, ctx: given.getContext('2d') } : getCanvas();
    if (!made || !made.canvas || !made.ctx) return null;
    var canvas = made.canvas;
    var ctx = made.ctx;
    if (!ctx) return null;

    canvas.width = W;
    canvas.height = H;

    var innerW = W - PAD * 2;
    var title = str(spec.title) || '세후지갑 계산 결과';
    var subtitle = str(spec.subtitle);
    var headline = spec.headline || {};
    var rowsAll = spec.rows || [];
    var rows = rowsAll.slice(0, 6);
    var notes = spec.notes || [];
    var dateLabel = str(spec.dateLabel);
    var pageUrl = urlFor(spec.page);

    /* ---------- 배경 ---------- */
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);

    /* 상단 얇은 브랜드 띠 */
    ctx.fillStyle = PRIMARY;
    ctx.fillRect(0, 0, W, 12);

    /* ---------- 레이아웃 계산 (위에서 아래로) ---------- */
    var y = 72;

    /* 헤더: 로고 + 사이트명 + 주소 */
    var logoSize = 52;
    roundRect(ctx, PAD, y, logoSize, logoSize, 15);
    ctx.fillStyle = PRIMARY;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = font(30, 800);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('₩', PAD + logoSize / 2, y + logoSize / 2 + 1);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = INK;
    ctx.font = font(31, 800);
    ctx.fillText('세후지갑', PAD + logoSize + 18, y + 36);

    ctx.textAlign = 'right';
    ctx.fillStyle = PRIMARY_DARK;
    ctx.font = font(20, 700);
    ctx.fillText('moneylab-kr.github.io', W - PAD, y + 34);

    y += logoSize + 26;
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(PAD, y);
    ctx.lineTo(W - PAD, y);
    ctx.stroke();
    y += 32;

    /* 도구 제목 */
    var titleSize = 46;
    ctx.font = font(titleSize, 800);
    var titleLines = wrap(ctx, title, innerW, 2);
    if (titleLines.length === 2 && ctx.measureText(titleLines[0]).width > innerW * 0.94 && titleLines[1].length <= 3) {
      // 두 번째 줄이 한두 글자만 남는 경우 살짝 줄여 한 줄에 맞춥니다.
      titleSize = 40;
      ctx.font = font(titleSize, 800);
      if (ctx.measureText(title.replace(/\s+/g, ' ').trim()).width <= innerW) titleLines = [title.replace(/\s+/g, ' ').trim()];
    }
    var titleLH = Math.round(titleSize * 1.3);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    for (var t = 0; t < titleLines.length; t++) {
      y += titleLH;
      ctx.fillText(titleLines[t], PAD, y - 8);
    }
    if (!titleLines.length) y += titleLH;
    y += 12;

    /* 조건 한 줄(길면 두 줄) */
    var subLines = [];
    if (subtitle) {
      ctx.font = font(23, 500);
      subLines = wrap(ctx, subtitle, innerW, 2);
      ctx.fillStyle = MUTED;
      for (var s = 0; s < subLines.length; s++) {
        y += 33;
        ctx.fillText(subLines[s], PAD, y - 6);
      }
    }
    y += 26;

    /* ---------- 핵심 결과 패널 ---------- */
    var panelH = 208;
    roundRect(ctx, PAD, y, innerW, panelH, 28);
    ctx.fillStyle = PRIMARY_SOFT;
    ctx.fill();
    ctx.strokeStyle = PRIMARY_LINE;
    ctx.lineWidth = 2;
    ctx.stroke();

    var px = PAD + 36;
    var panelInner = innerW - 72;
    ctx.textAlign = 'left';
    ctx.fillStyle = PRIMARY_DARK;
    ctx.font = font(24, 700);
    ctx.fillText(ellipsize(ctx, str(headline.label) || '핵심 결과', panelInner), px, y + 54);

    var valueText = str(headline.value) || '—';
    var valueSize = fitSize(ctx, valueText, panelInner, 82, 42, 800);
    ctx.fillStyle = INK;
    ctx.font = font(valueSize, 800);
    ctx.fillText(valueText, px, y + 54 + 28 + valueSize * 0.72);

    if (headline.sub) {
      var subText = str(headline.sub).replace(/\s+/g, ' ').trim();
      var subSize = fitSize(ctx, subText, panelInner, 21, 15, 600);
      ctx.fillStyle = INK2;
      ctx.font = font(subSize, 600);
      ctx.fillText(subSize > 15 ? subText : ellipsize(ctx, subText, panelInner), px, y + panelH - 28 + (21 - subSize) * 0.35);
    }

    y += panelH + 24;

    /* ---------- 푸터(하단 고정) ---------- */
    var footerBottom = H - PAD;
    var footerLineY = footerBottom - 96;
    var footerMetaY = footerBottom - 46;

    /* ---------- 세부 항목 3~6줄 ---------- */
    var rowTop = y;
    var rowBottom = footerLineY - 22;
    var n = rows.length;
    if (n > 0) {
      var avail = rowBottom - rowTop;
      var rowH = Math.floor(avail / n);
      if (rowH > 86) rowH = 86;
      if (rowH < 44) rowH = 44;
      var used = rowH * n;
      var startY = rowTop + Math.max(0, Math.floor((avail - used) / 2));
      var labelMax = innerW * 0.5;
      var valueMax = innerW * 0.46;

      for (var r = 0; r < n; r++) {
        var row = rows[r] || {};
        var top = startY + r * rowH;
        var mid = top + Math.round(rowH / 2) + 9;

        ctx.textAlign = 'left';
        ctx.fillStyle = MUTED;
        ctx.font = font(24, 500);
        ctx.fillText(ellipsize(ctx, str(row.label), labelMax), PAD, mid);

        var val = str(row.value);
        var vSize = fitSize(ctx, val, valueMax, 29, 19, 700);
        ctx.textAlign = 'right';
        ctx.fillStyle = INK;
        ctx.font = font(vSize, 700);
        ctx.fillText(val, W - PAD, mid + (29 - vSize) * 0.5);

        if (r < n - 1) {
          ctx.strokeStyle = LINE_SOFT;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(PAD, top + rowH);
          ctx.lineTo(W - PAD, top + rowH);
          ctx.stroke();
        }
      }
    }

    /* ---------- 푸터 ---------- */
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(PAD, footerLineY);
    ctx.lineTo(W - PAD, footerLineY);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = MUTED;
    ctx.font = font(20, 600);
    ctx.fillText(dateLabel || '', PAD, footerMetaY);

    ctx.textAlign = 'right';
    ctx.fillStyle = PRIMARY_DARK;
    ctx.font = font(20, 700);
    ctx.fillText(pageUrl, W - PAD, footerMetaY);

    var noteText = '';
    for (var ni = 0; ni < notes.length; ni++) {
      var nt = str(notes[ni]).trim();
      if (nt && /참고|추정/.test(nt)) { noteText = nt; break; }
    }
    if (!noteText) noteText = str(notes[0]).trim();
    if (!noteText) noteText = DISCLAIMER;
    ctx.textAlign = 'left';
    ctx.fillStyle = FAINT;
    ctx.font = font(19, 500);
    ctx.fillText(ellipsize(ctx, noteText, innerW), PAD, footerBottom);

    return canvas;
  };

  /* ---------- 파일 이름 ---------- */
  SC.stamp = function () {
    var d = new Date();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return '' + d.getFullYear() + (m < 10 ? '0' : '') + m + (day < 10 ? '0' : '') + day;
  };

  /** 'dependent-credit.html' -> 'moneylab-card-dependent-credit-20261224.png' */
  SC.filename = function (page, stamp) {
    var slug = str(page).replace(/\.html$/i, '').replace(/[^a-z0-9-]/gi, '').toLowerCase();
    if (!slug || slug === 'index') slug = 'result';
    return 'moneylab-card-' + slug + '-' + (stamp || SC.stamp()) + '.png';
  };

  /* ---------- 저장/공유 ---------- */
  function anchorDownload(dataUrl, name) {
    var doc = global.document;
    if (!doc || !doc.body || typeof doc.createElement !== 'function') return false;
    try {
      var a = doc.createElement('a');
      a.href = dataUrl;
      a.download = name;
      a.rel = 'noopener';
      if (a.style) a.style.display = 'none';
      doc.body.appendChild(a);
      if (typeof a.click === 'function') a.click();
      if (a.parentNode && a.parentNode.removeChild) a.parentNode.removeChild(a);
      return true;
    } catch (e) {
      return false;
    }
  }

  function canShareFiles(nav) {
    return !!(nav && typeof nav.share === 'function' && typeof nav.canShare === 'function' && typeof global.File === 'function');
  }

  /**
   * 캔버스를 PNG 로 저장하거나(데스크톱) Web Share API 로 공유합니다(모바일 지원 환경).
   * opts = { filename, title, text, forceDownload, done(result) }
   * result = { ok, mode:'share'|'download'|'cancelled'|'error', filename, reason? }
   */
  SC.save = function (canvas, opts) {
    opts = opts || {};
    var name = opts.filename || 'moneylab-card.png';
    var done = typeof opts.done === 'function' ? opts.done : function () {};
    var nav = global.navigator;

    function download() {
      var dataUrl = '';
      try { dataUrl = canvas.toDataURL ? canvas.toDataURL('image/png') : ''; } catch (e) { dataUrl = ''; }
      if (!dataUrl) {
        var fail = { ok: false, mode: 'error', reason: 'encode', filename: name };
        done(fail);
        return fail;
      }
      anchorDownload(dataUrl, name);
      var res = { ok: true, mode: 'download', filename: name, dataUrl: dataUrl };
      done(res);
      return res;
    }

    if (!opts.forceDownload && canShareFiles(nav) && typeof canvas.toBlob === 'function') {
      try {
        canvas.toBlob(function (blob) {
          if (!blob) { download(); return; }
          var file = null;
          try { file = new global.File([blob], name, { type: 'image/png' }); } catch (e) { file = null; }
          var shareData = { files: file ? [file] : undefined, title: opts.title || '세후지갑 계산 결과', text: opts.text || '' };
          var shareable = false;
          try { shareable = file && nav.canShare({ files: [file] }); } catch (e) { shareable = false; }
          if (!shareable || typeof nav.share !== 'function') { download(); return; }
          var p;
          try { p = nav.share(shareData); } catch (e) { download(); return; }
          if (p && typeof p.then === 'function') {
            p.then(function () { done({ ok: true, mode: 'share', filename: name }); },
                   function (err) {
                     var nm = err && err.name ? String(err.name) : '';
                     if (nm === 'AbortError') { done({ ok: true, mode: 'cancelled', filename: name }); return; }
                     download();
                   });
          } else {
            done({ ok: true, mode: 'share', filename: name });
          }
        }, 'image/png');
      } catch (e) {
        return download();
      }
      return { ok: true, mode: 'share', pending: true, filename: name };
    }

    return download();
  };

  /* ---------- 토스트 ---------- */
  function toast(msg, bad) {
    var doc = global.document;
    if (!doc || !doc.body || typeof doc.createElement !== 'function') return;
    try {
      var el = doc.getElementById('ml-toast');
      if (!el) {
        el = doc.createElement('div');
        el.id = 'ml-toast';
        el.className = 'ml-toast';
        el.setAttribute('role', 'status');
        el.setAttribute('aria-live', 'polite');
        doc.body.appendChild(el);
      }
      el.textContent = msg || '';
      if (el.classList) {
        if (bad) el.classList.add('is-bad'); else el.classList.remove('is-bad');
        el.classList.add('is-on');
      }
      if (toast._t) clearTimeout(toast._t);
      toast._t = setTimeout(function () {
        if (el.classList) el.classList.remove('is-on');
      }, 2800);
    } catch (e) { /* 토스트 실패는 조용히 무시 */ }
  }
  SC.toast = toast;

  function say(kit, msg, bad) {
    try { if (kit && typeof kit.say === 'function') kit.say(msg, bad); } catch (e) { /* 무시 */ }
  }

  /**
   * 계산기 키트(kit)의 현재 결과로 카드를 만들고 저장/공유합니다.
   */
  SC.run = function (kit, spec) {
    if (!kit || !spec) {
      say(kit, '금액과 조건을 입력하면 카드 이미지를 만들 수 있습니다.', true);
      toast('금액과 조건을 입력하면 카드 이미지를 만들 수 있습니다.', true);
      return { ok: false, reason: 'empty' };
    }
    var full = {
      title: spec.title,
      subtitle: spec.subtitle,
      headline: spec.headline,
      rows: (spec.rows || []).slice(0, 6),
      notes: spec.notes || [],
      dateLabel: spec.dateLabel,
      page: kit.page || ''
    };
    var canvas;
    try { canvas = SC.render(full); } catch (e) { canvas = null; }
    if (!canvas) {
      say(kit, '이 브라우저에서는 카드 이미지를 만들 수 없습니다. 화면을 캡처해 주세요.', true);
      toast('이 브라우저에서는 카드 이미지를 만들 수 없습니다.', true);
      return { ok: false, reason: 'canvas' };
    }

    /* 미리보기 갱신 (결과 저장·공유 카드 안) */
    var doc = global.document;
    var ids = kit.ids || {};
    try {
      var dataUrl = canvas.toDataURL ? canvas.toDataURL('image/png') : '';
      var img = ids.img && doc ? doc.getElementById(ids.img) : null;
      var box = ids.preview && doc ? doc.getElementById(ids.preview) : null;
      if (img && dataUrl) {
        img.src = dataUrl;
        img.setAttribute('width', '1080');
        img.setAttribute('height', '1080');
      }
      if (box) box.hidden = false;
    } catch (e) { /* 미리보기는 실패해도 저장은 계속 */ }

    var filename = SC.filename(kit.page);
    var titleText = str(full.title) + ' — 세후지갑';
    var result = SC.save(canvas, {
      filename: filename,
      title: titleText,
      text: (full.headline && full.headline.label ? full.headline.label + ' ' : '') + str((full.headline || {}).value) + ' · 세후지갑',
      done: function (res) {
        if (!res) return;
        if (res.mode === 'share') {
          say(kit, '카드 이미지를 공유했습니다 · ' + res.filename);
          toast('카드 이미지를 공유했습니다.');
        } else if (res.mode === 'cancelled') {
          say(kit, '공유를 취소했습니다.');
        } else if (res.ok && res.mode === 'download') {
          say(kit, '카드 이미지를 저장했습니다 · ' + res.filename);
          toast('카드 이미지를 저장했습니다.');
        } else {
          say(kit, '이 브라우저에서는 이미지 저장이 막혔습니다. 화면을 캡처해 주세요.', true);
          toast('이미지 저장이 막혔습니다. 화면을 캡처해 주세요.', true);
        }
      }
    });
    return result;
  };

  /* ---------- 버튼 자동 연결 ---------- */
  function onClick(ev) {
    var kit = global.MoneyShare && typeof global.MoneyShare.kit === 'function' ? global.MoneyShare.kit() : null;
    if (!kit) {
      say(null, '페이지를 새로고침한 뒤 다시 시도해 주세요.', true);
      toast('페이지를 새로고침한 뒤 다시 시도해 주세요.', true);
      return;
    }
    var spec = null;
    try { spec = kit.card(); } catch (e) { spec = null; }
    SC.run(kit, spec);
  }

  SC.bind = function () {
    var doc = global.document;
    if (!doc || typeof doc.getElementById !== 'function') return false;
    var btn = doc.getElementById('result-share-card');
    if (!btn || btn.__shareCardBound) return false;
    if (typeof btn.addEventListener === 'function') btn.addEventListener('click', onClick);
    btn.__shareCardBound = true;
    return true;
  };

  if (typeof global.addEventListener === 'function' && global.document) {
    if (global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', SC.bind);
    } else {
      SC.bind();
    }
  }

  global.MoneyShareCard = SC;
})(typeof globalThis !== 'undefined' ? globalThis : this);
