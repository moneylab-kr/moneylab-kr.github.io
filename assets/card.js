/* =========================================================
   세후지갑 계산기 — 결과 이미지(PNG) 카드
   ---------------------------------------------------------
   HTML5 Canvas 로 요약 카드를 그려 PNG 로 저장합니다.
   - 계산은 하지 않습니다. 넘겨받은 값만 그립니다.

   MoneyCard.renderCard(spec)  범용 카드 (7개 계산기 공통)
     spec = {
       title:    '연봉 실수령액',
       subtitle: '연봉 6,000만 원 · 부양가족 1명',   // 조건 한 줄 (길면 자동 줄바꿈)
       headline: { label: '월 실수령액', value: '4,231,540원', sub: '연 50,778,480원' },
       rows:     [{label, value}, ...]  최대 6줄,
       notes:    ['...'] 최대 3줄,
       dateLabel:'2026년 12월 17일 기준'
     }
   - 캔버스를 쓸 수 없는 환경(테스트 스텁 등)에서는 조용히 실패를
     돌려주고 화면은 그대로 둡니다.
   ========================================================= */
(function (global) {
  'use strict';

  var W = 1080;
  var M = 76;              /* 카드 안쪽 여백 */
  var CARD_INSET = 40;     /* 캔버스 가장자리에서 카드까지 */

  var MoneyCard = {};

  function num(n) {
    var v = Math.round(Number(n) || 0);
    var neg = v < 0;
    var s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }

  /** 12345678 -> "1,234만 5,678원" 형태의 짧은 표기 */
  function short(n) {
    var v = Math.round(Number(n) || 0);
    var a = Math.abs(v);
    var out;
    if (a >= 100000000) {
      var eok = Math.floor(a / 100000000);
      var man = Math.floor((a % 100000000) / 10000);
      out = man > 0 ? eok + '억 ' + num(man) + '만' : eok + '억';
    } else if (a >= 10000) {
      var m = Math.floor(a / 10000);
      var rest = a % 10000;
      out = rest > 0 ? num(m) + '만 ' + num(rest) : num(m) + '만';
    } else {
      out = num(a);
    }
    return (v < 0 ? '-' : '') + out + '원';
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

  function font(size, weight) {
    return (weight || 600) + ' ' + size + "px 'Pretendard Variable', Pretendard, -apple-system, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
  }

  /** 글자 단위로 줄바꿈 (한글·URL 모두 안전) */
  function wrap(ctx, text, maxW) {
    var s = String(text == null ? '' : text);
    if (!s) return [];
    var out = [];
    var line = '';
    for (var i = 0; i < s.length; i++) {
      var next = line + s.charAt(i);
      if (line && ctx.measureText(next).width > maxW) {
        out.push(line);
        line = s.charAt(i);
      } else {
        line = next;
      }
    }
    if (line) out.push(line);
    return out;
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

  /**
   * 범용 결과 카드 캔버스를 만듭니다. (7개 계산기 공통 레이아웃)
   * @returns {HTMLCanvasElement|null}
   */
  MoneyCard.renderCard = function (spec) {
    spec = spec || {};
    var made = getCanvas();
    if (!made) return null;
    var canvas = made.canvas;
    var ctx = made.ctx;

    var innerW = W - M * 2;
    var rows = (spec.rows || []).slice(0, 6);
    var notes = (spec.notes || []).slice(0, 3);
    var headline = spec.headline || {};
    var title = String(spec.title || '세후지갑 계산 결과');

    /* --- 높이 계산 (먼저 폰트를 잡고 줄 수를 셉니다) --- */
    ctx.font = font(24, 500);
    var subLines = wrap(ctx, spec.subtitle || '', innerW);
    if (subLines.length > 3) subLines = subLines.slice(0, 3);
    ctx.font = font(21, 500);
    var noteLines = [];
    for (var n = 0; n < notes.length; n++) {
      noteLines = noteLines.concat(wrap(ctx, notes[n], innerW));
    }

    var headH = 176;
    var boxH = 214;
    var footH = 170;

    /* 그리는 순서와 같은 방식으로 y 를 따라가며 필요한 높이를 구합니다 */
    var need = CARD_INSET + 92 + headH;                  /* 제목 기준선 */
    need += 46;                                          /* 제목 */
    need += subLines.length * 34 + (subLines.length ? 4 : 0);
    need += 30 + boxH;                                   /* 핵심 결과 박스 */
    need += 44 + rows.length * 88;                       /* 요약 행 */
    if (noteLines.length) need += 26 + noteLines.length * 32;
    need += footH + CARD_INSET;                          /* 푸터·아래 여백 */
    var H = Math.round(Math.max(1120, need));

    canvas.width = W;
    canvas.height = H;

    /* --- 배경 --- */
    var bg = ctx.createLinearGradient ? ctx.createLinearGradient(0, 0, W, H) : null;
    if (bg) {
      bg.addColorStop(0, '#eef2f8');
      bg.addColorStop(1, '#e6edf7');
      ctx.fillStyle = bg;
    } else {
      ctx.fillStyle = '#eef2f8';
    }
    ctx.fillRect(0, 0, W, H);

    /* --- 카드 --- */
    ctx.save();
    if ('shadowColor' in ctx) {
      ctx.shadowColor = 'rgba(16, 24, 40, .10)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 12;
    }
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, CARD_INSET, CARD_INSET, W - CARD_INSET * 2, H - CARD_INSET * 2, 40);
    ctx.fill();
    ctx.restore();

    /* 브랜드 상단 띠 */
    ctx.save();
    roundRect(ctx, CARD_INSET, CARD_INSET, W - CARD_INSET * 2, 10, 6);
    ctx.fillStyle = '#0d9488';
    ctx.fill();
    ctx.restore();

    var x = CARD_INSET + M - 40;
    var y = CARD_INSET + 92;

    /* --- 브랜드 --- */
    ctx.fillStyle = '#0d9488';
    roundRect(ctx, x, y - 36, 56, 56, 15);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = font(32, 800);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('₩', x + 28, y - 6);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#191f28';
    ctx.font = font(31, 800);
    ctx.fillText('세후지갑', x + 74, y - 12);
    ctx.fillStyle = '#7b8794';
    ctx.font = font(21, 600);
    ctx.fillText('moneylab-kr.github.io', x + 74, y + 20);
    ctx.textBaseline = 'alphabetic';

    /* --- 제목·조건 --- */
    y = CARD_INSET + 92 + headH;
    ctx.fillStyle = '#191f28';
    ctx.font = font(40, 800);
    ctx.fillText(title, x, y);

    y += 46;
    ctx.fillStyle = '#5d6878';
    ctx.font = font(24, 500);
    for (var s = 0; s < subLines.length; s++) {
      y += 34;
      ctx.fillText(subLines[s], x, y);
    }
    if (subLines.length) y += 4;

    /* --- 핵심 결과 박스 --- */
    y += 30;
    ctx.fillStyle = '#f0fdfa';
    roundRect(ctx, x, y, innerW, boxH, 26);
    ctx.fill();
    ctx.strokeStyle = '#b9e7df';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#0f766e';
    ctx.font = font(25, 700);
    ctx.fillText(String(headline.label || '결과'), x + 38, y + 58);

    ctx.fillStyle = '#134e4a';
    ctx.font = font(62, 800);
    var valueText = String(headline.value == null ? '—' : headline.value);
    /* 값이 너무 길면 살짝 줄여서 한 줄에 담습니다 */
    while (ctx.measureText(valueText).width > innerW - 76 && valueText.length > 4) {
      var size = parseInt(/(\d+)px/.exec(ctx.font)[1], 10) - 2;
      if (size < 40) break;
      ctx.font = font(size, 800);
    }
    ctx.fillText(valueText, x + 38, y + 134);

    if (headline.sub) {
      ctx.fillStyle = '#4e5968';
      ctx.font = font(24, 600);
      ctx.fillText(String(headline.sub), x + 38, y + 180);
    }

    /* --- 요약 행 --- */
    y += boxH + 44;
    ctx.font = font(26, 500);
    for (var r = 0; r < rows.length; r++) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#5d6878';
      ctx.fillText(String(rows[r].label || ''), x, y + 30);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#191f28';
      ctx.font = font(29, 700);
      ctx.fillText(String(rows[r].value || ''), x + innerW, y + 30);
      ctx.font = font(26, 500);
      ctx.strokeStyle = '#eef2f8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y + 52);
      ctx.lineTo(x + innerW, y + 52);
      ctx.stroke();
      y += 88;
    }

    /* --- 안내 문구 --- */
    if (noteLines.length) {
      y += 26;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8b95a5';
      ctx.font = font(21, 500);
      for (var t = 0; t < noteLines.length; t++) {
        y += 32;
        ctx.fillText(noteLines[t], x, y);
      }
    }

    /* --- 푸터 --- */
    var footY = H - CARD_INSET - 122;
    ctx.strokeStyle = '#e5ebf3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, footY - 30);
    ctx.lineTo(x + innerW, footY - 30);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f766e';
    ctx.font = font(23, 700);
    ctx.fillText('세후지갑 · moneylab-kr.github.io', x, footY + 4);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#8b95a5';
    ctx.font = font(21, 500);
    ctx.fillText(String(spec.dateLabel || ''), x + innerW, footY + 4);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#a2acb9';
    ctx.font = font(19, 500);
    ctx.fillText('공개된 세율·금리 기준으로 계산한 참고용 추정치입니다.', x, footY + 44);

    return canvas;
  };

  /** 예전 이름 호환 */
  MoneyCard.build = function (spec) {
    return MoneyCard.renderCard(spec);
  };

  function download(canvas, filename) {
    var name = filename || 'moneylab-result.png';
    var url;
    try {
      url = canvas.toDataURL('image/png');
    } catch (e) {
      return { ok: false, reason: 'encode' };
    }
    if (!url) return { ok: false, reason: 'encode' };

    var doc = global.document;
    if (doc && doc.body && typeof doc.createElement === 'function') {
      try {
        var a = doc.createElement('a');
        a.href = url;
        a.download = name;
        if (a.style) a.style.display = 'none';
        doc.body.appendChild(a);
        if (typeof a.click === 'function') a.click();
        if (a.parentNode && a.parentNode.removeChild) a.parentNode.removeChild(a);
      } catch (e) {
        /* 다운로드 차단 환경 — dataUrl 은 그대로 돌려줍니다 */
      }
    }
    return { ok: true, filename: name, dataUrl: url };
  }

  /**
   * 범용 카드를 그려 PNG 로 저장합니다.
   * @returns {{ok:boolean, reason?:string, filename?:string, dataUrl?:string}}
   */
  MoneyCard.saveCard = function (spec, filename) {
    var canvas;
    try {
      canvas = MoneyCard.renderCard(spec);
    } catch (e) {
      return { ok: false, reason: 'canvas' };
    }
    if (!canvas) return { ok: false, reason: 'canvas' };
    return download(canvas, filename);
  };

  /** 예전 이름 호환 */
  MoneyCard.save = function (spec, filename) {
    return MoneyCard.saveCard(spec, filename);
  };

  MoneyCard.short = short;
  MoneyCard.num = num;
  MoneyCard.wrap = wrap;

  global.MoneyCard = MoneyCard;
})(typeof globalThis !== 'undefined' ? globalThis : this);
