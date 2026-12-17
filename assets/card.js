/* =========================================================
   머니랩 계산기 — 결과 이미지(PNG) 카드
   ---------------------------------------------------------
   HTML5 Canvas 로 요약 카드를 그려 PNG 로 저장합니다.
   - 계산은 하지 않습니다. 넘겨받은 값만 그립니다.
   - 캔버스를 쓸 수 없는 환경(테스트 스텁 등)에서는 조용히 실패를
     돌려주고 화면은 그대로 둡니다.
   ========================================================= */
(function (global) {
  'use strict';

  var W = 1080;
  var H = 1350;
  var PAD = 72;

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

  /**
   * 요약 카드 캔버스를 만듭니다.
   * @param {Object} d
   *   targetLabel  '월 500,000원' 처럼 목표를 그대로 적은 문구
   *   targetSub    '연 6,000,000원' 보조 문구
   *   principal    필요 투자 원금(원)
   *   rows         [{label, value}] 최대 3개
   *   healthPct    건보료 기준선 대비 위치(%)
   *   compPct      종합과세 기준선 대비 위치(%)
   *   healthNote   기준선 아래 문구
   *   compNote
   *   dateLabel    '2026년 12월 17일'
   * @returns {HTMLCanvasElement|null}
   */
  MoneyCard.build = function (d) {
    d = d || {};
    var doc = global.document;
    if (!doc || typeof doc.createElement !== 'function') return null;
    var canvas = doc.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;

    canvas.width = W;
    canvas.height = H;

    // 배경
    ctx.fillStyle = '#eef2f8';
    ctx.fillRect(0, 0, W, H);

    // 카드
    ctx.save();
    ctx.shadowColor = 'rgba(16, 24, 40, .10)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, 48, 48, W - 96, H - 96, 40);
    ctx.fill();
    ctx.restore();

    var x = PAD;
    var innerW = W - PAD * 2;
    var y = 132;

    // 브랜드
    ctx.fillStyle = '#0d9488';
    roundRect(ctx, x, y - 34, 52, 52, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = font(30, 700);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('₩', x + 26, y - 6);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#191f28';
    ctx.font = font(30, 700);
    ctx.fillText('머니랩 계산기', x + 70, y - 8);
    ctx.fillStyle = '#5d6878';
    ctx.font = font(22, 500);
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('목표 배당금 역산', x + 70, y + 26);

    y += 96;

    // 제목
    ctx.fillStyle = '#0f766e';
    ctx.font = font(24, 700);
    ctx.fillText('목표 세후 배당금', x, y);
    y += 62;
    ctx.fillStyle = '#191f28';
    ctx.font = font(60, 800);
    ctx.fillText(String(d.targetLabel || '—'), x, y);
    y += 38;
    if (d.targetSub) {
      ctx.fillStyle = '#5d6878';
      ctx.font = font(24, 500);
      ctx.fillText(String(d.targetSub), x, y);
      y += 44;
    }

    y += 24;
    // 필요 원금 박스
    var boxH = 176;
    ctx.fillStyle = '#f0fdfa';
    roundRect(ctx, x, y, innerW, boxH, 24);
    ctx.fill();
    ctx.strokeStyle = '#b9e7df';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#0f766e';
    ctx.font = font(24, 700);
    ctx.fillText('필요한 투자 원금', x + 36, y + 52);
    ctx.fillStyle = '#134e4a';
    ctx.font = font(56, 800);
    ctx.fillText(String(d.principalLabel || '—'), x + 36, y + 124);

    y += boxH + 56;

    // 요약 행
    var rows = (d.rows || []).slice(0, 3);
    ctx.font = font(26, 500);
    for (var i = 0; i < rows.length; i++) {
      ctx.fillStyle = '#5d6878';
      ctx.textAlign = 'left';
      ctx.fillText(String(rows[i].label || ''), x, y);
      ctx.fillStyle = '#191f28';
      ctx.font = font(28, 700);
      ctx.textAlign = 'right';
      ctx.fillText(String(rows[i].value || ''), x + innerW, y);
      ctx.font = font(26, 500);
      y += 22;
      ctx.strokeStyle = '#eef2f8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + innerW, y);
      ctx.stroke();
      y += 44;
    }

    y += 8;

    // 기준선 게이지
    function gauge(label, pct, note, yTop) {
      var p = Math.max(0, Math.min(100, Number(pct) || 0));
      ctx.textAlign = 'left';
      ctx.fillStyle = '#191f28';
      ctx.font = font(24, 700);
      ctx.fillText(label, x, yTop);
      ctx.fillStyle = p >= 100 ? '#b45309' : '#5d6878';
      ctx.font = font(22, 600);
      ctx.textAlign = 'right';
      ctx.fillText(Math.round(p) + '%', x + innerW, yTop);
      var barY = yTop + 18;
      ctx.fillStyle = '#e5ebf3';
      roundRect(ctx, x, barY, innerW, 20, 10);
      ctx.fill();
      var w = Math.max(0, innerW * Math.min(1, p / 100));
      if (w > 6) {
        ctx.fillStyle = p >= 100 ? '#d97706' : '#0d9488';
        roundRect(ctx, x, barY, w, 20, 10);
        ctx.fill();
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = '#5d6878';
      ctx.font = font(22, 500);
      ctx.fillText(note, x, barY + 56);
      return barY + 56 + 44;
    }

    y = gauge('건강보험료 기준 1,000만 원', d.healthPct, d.healthNote || '', y);
    y = gauge('금융소득종합과세 2,000만 원', d.compPct, d.compNote || '', y);

    // 안내 문구
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4e5968';
    ctx.font = font(21, 500);
    ctx.fillText('※ 배당률이 유지된다는 가정의 계산입니다.', x, y + 6);
    ctx.fillStyle = '#8b95a5';
    ctx.font = font(21, 500);
    ctx.fillText('목표의 1.2~1.5배 원금을 잡으면 배당 삭감·주가 변동에 대비할 수 있습니다.', x, y + 38);

    // 푸터
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8b95a5';
    ctx.font = font(21, 500);
    ctx.fillText('moneylab-kr.github.io', x, H - 118);
    ctx.textAlign = 'right';
    ctx.fillText(d.dateLabel || '', x + innerW, H - 118);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8b95a5';
    ctx.font = font(19, 500);
    ctx.fillText('2026년 기준 공개 세율로 계산한 참고용 추정치 · 투자 권유가 아닙니다', x, H - 80);

    return canvas;
  };

  /**
   * 카드를 PNG 로 저장합니다.
   * @returns {{ok:boolean, reason?:string, filename?:string, dataUrl?:string}}
   */
  MoneyCard.save = function (d, filename) {
    var canvas;
    try {
      canvas = MoneyCard.build(d);
    } catch (e) {
      return { ok: false, reason: 'canvas' };
    }
    if (!canvas) return { ok: false, reason: 'canvas' };

    var name = filename || 'moneylab-result.png';
    var url;
    try {
      url = canvas.toDataURL('image/png');
    } catch (e2) {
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
        a.click();
        if (a.parentNode && a.parentNode.removeChild) a.parentNode.removeChild(a);
      } catch (e3) {
        /* 다운로드 차단 환경 — dataUrl 은 그대로 돌려줍니다 */
      }
    }
    return { ok: true, filename: name, dataUrl: url };
  };

  MoneyCard.short = short;

  global.MoneyCard = MoneyCard;
})(typeof globalThis !== 'undefined' ? globalThis : this);
