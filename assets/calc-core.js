/* =========================================================
   세후지갑 계산기 — 계산 로직 (DOM 비의존)
   ---------------------------------------------------------
   이 파일은 화면과 분리된 순수 계산 모듈입니다.
   - 브라우저: window.Calc 로 노출 (일반 <script>)
   - Node.js : require('../assets/calc-core.js')
   로직을 바꾸면 tests/calc.test.js 로 검증하세요.
   ========================================================= */
(function (root) {
  'use strict';

  /* ---------- 공통 유틸 ---------- */
  function toNum(v, fallback) {
    var n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : (fallback || 0);
  }

  function nonNeg(v) {
    var n = toNum(v, 0);
    return n < 0 ? 0 : n;
  }

  function floorTo(n, unit) {
    return Math.floor(n / unit) * unit;
  }

  /** 억/만 단위는 화면에서만 다루고, 계산은 원 단위 정수 반올림 */
  function won(n) {
    if (!isFinite(n)) return 0;
    return Math.round(n);
  }

  /** 10원 단위로 반올림 (지방세 납부 단위) */
  function roundTo10(n) {
    if (!isFinite(n)) return 0;
    return Math.round(n / 10) * 10;
  }

  /** 안내 문구에 넣을 콤마 표기 (화면 포맷터와 같은 규칙) */
  function comma(n) {
    var v = won(n);
    var neg = v < 0;
    var s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }

  /* =========================================================
     1) 배당금 · 월배당 ETF 복리 & ISA 절세 계산기
     ---------------------------------------------------------
     - 월 단위로 적립하고, 그 달의 잔액에 연 배당률/12 를 적용
     - 배당 성장률은 "연 배당률" 자체를 매년 성장시킴 (주당 배당 증가 가정)
     - DRIP ON : 배당을 재투자해 잔액을 키움
       · 일반계좌는 배당 지급 시 15.4% 원천징수되므로 세후 금액만 재투자
       · ISA는 만기까지 과세가 이연되므로 세전 금액을 재투자
     - ISA 세금: 계좌 단위 비과세 한도(일반형 200만/서민형 400만)를
       누적 순이익에 1회 적용하고, 초과분에 9.9% 분리과세 (만기 정산 가정)
     ========================================================= */
  var ACCOUNTS = {
    general: {
      key: 'general',
      label: '일반계좌',
      shortLabel: '일반',
      taxRate: 0.154,          // 소득세 14% + 지방소득세 1.4%
      exemption: 0,
      withholding: 0.154,      // 지급 시 원천징수 → 재투자 금액에서 차감
      desc: '배당마다 15.4% 원천징수'
    },
    /** 미국 배당주·ETF 직접 투자: 미국에서 15% 원천징수 (한국 신고분은 외국납부세액공제로 조정) */
    generalUS: {
      key: 'generalUS',
      label: '일반계좌 (미국 직투)',
      shortLabel: '일반(미국)',
      taxRate: 0.15,           // 미국 현지 원천징수 15%
      exemption: 0,
      withholding: 0.15,
      desc: '미국 현지 15% 원천징수'
    },
    isa200: {
      key: 'isa200',
      label: 'ISA 일반형',
      shortLabel: 'ISA 일반형',
      taxRate: 0.099,          // 9% + 지방소득세 0.9%
      exemption: 2000000,
      withholding: 0,
      desc: '200만 원 비과세, 초과분 9.9%'
    },
    isa400: {
      key: 'isa400',
      label: 'ISA 서민형·농어민형',
      shortLabel: 'ISA 서민형',
      taxRate: 0.099,
      exemption: 4000000,
      withholding: 0,
      desc: '400만 원 비과세, 초과분 9.9%'
    }
  };

  function accountOf(key) {
    return ACCOUNTS[key] || ACCOUNTS.general;
  }

  /** 누적 배당(순이익)에 대한 세금 합계 */
  function taxOnCumulative(cumulativeGross, account) {
    var acc = accountOf(account);
    var taxable = Math.max(0, cumulativeGross - acc.exemption);
    return won(taxable * acc.taxRate);
  }

  /**
   * 배당 시뮬레이션
   * @param {Object} input
   *   principal      초기 투자 원금(원)
   *   monthly        월 추가 적립금(원)
   *   annualYieldPct 연 배당률(%)
   *   growthPct      배당 성장률(%)
   *   years          투자 기간(년)
   *   drip           배당 재투자 여부
   *   account        'general' | 'isa200' | 'isa400'
   */
  function simulateDividend(input) {
    var principal = nonNeg(input.principal);
    var monthly = nonNeg(input.monthly);
    var yPct = Math.min(nonNeg(input.annualYieldPct), 100);
    var gPct = Math.max(-100, Math.min(toNum(input.growthPct, 0), 100));
    var years = Math.floor(nonNeg(input.years));
    if (years > 60) years = 60;
    var drip = !!input.drip;
    var acc = accountOf(input.account);

    var balance = principal;
    var invested = principal;
    var grossCum = 0;
    var taxCum = 0;
    var rows = [];

    for (var y = 1; y <= years; y++) {
      var yearYield = (yPct / 100) * Math.pow(1 + gPct / 100, y - 1);
      var grossYear = 0;

      for (var m = 0; m < 12; m++) {
        if (monthly > 0) {
          balance += monthly;
          invested += monthly;
        }
        var div = balance * yearYield / 12;
        if (div > 0) {
          grossYear += div;
          if (drip) balance += div * (1 - acc.withholding);
        }
      }

      grossCum += grossYear;
      var taxCumNow = taxOnCumulative(grossCum, acc.key);
      var taxYear = taxCumNow - taxCum;
      taxCum = taxCumNow;

      rows.push({
        year: y,
        invested: won(invested),
        dividendGrossYear: won(grossYear),
        dividendNetYear: won(grossYear - taxYear),
        taxYear: won(taxYear),
        dividendGrossCum: won(grossCum),
        dividendNetCum: won(grossCum - taxCum),
        taxCum: won(taxCum),
        // 원금 + 세후 배당 누적 = 세금을 내고 손에 남는 총액(주가 변동 제외)
        valueAfterTax: won(invested + (grossCum - taxCum))
      });
    }

    var last = rows[rows.length - 1] || null;
    var finalValue = won(invested + (grossCum - taxCum));

    return {
      account: acc.key,
      accountLabel: acc.label,
      years: years,
      rows: rows,
      invested: won(invested),
      dividendGross: won(grossCum),
      taxTotal: won(taxCum),
      dividendNet: won(grossCum - taxCum),
      finalValue: finalValue,
      profitAfterTax: won(grossCum - taxCum),
      lastYear: last,
      monthlyGrossLast: last ? won(last.dividendGrossYear / 12) : 0,
      monthlyNetLast: last ? won(last.dividendNetYear / 12) : 0,
      yearlyGrossLast: last ? last.dividendGrossYear : 0,
      yearlyNetLast: last ? last.dividendNetYear : 0,
      // 첫해 기준(적립을 1년 채우는 동안의 평균 흐름) 참고값
      monthlyGrossFirst: rows.length ? won(rows[0].dividendGrossYear / 12) : 0,
      monthlyNetFirst: rows.length ? won(rows[0].dividendNetYear / 12) : 0
    };
  }

  /** 네 계좌(일반 국내·일반 미국·ISA 일반형·ISA 서민형)를 같은 조건으로 비교 */
  function compareAccounts(input) {
    var keys = ['general', 'generalUS', 'isa200', 'isa400'];
    var out = {};
    for (var i = 0; i < keys.length; i++) {
      var opt = {};
      for (var k in input) if (Object.prototype.hasOwnProperty.call(input, k)) opt[k] = input[k];
      opt.account = keys[i];
      out[keys[i]] = simulateDividend(opt);
    }
    return out;
  }

  /** 선택 계좌가 일반계좌 대비 아끼는 세금 */
  function isaSaving(comparison, accountKey) {
    var base = comparison.general.taxTotal;
    var target = comparison[accountKey] || comparison.general;
    return {
      taxSaving: base - target.taxTotal,
      dividendExtra: target.dividendNet - comparison.general.dividendNet,
      valueExtra: target.finalValue - comparison.general.finalValue
    };
  }

  /**
   * 목표 월 세후 배당금에서 필요한 투자 원금 역산
   * 배당 성장률·기간과 무관한 "1년차 정상 상태" 가정으로 계산합니다.
   */
  function requiredPrincipal(input) {
    var targetMonthly = nonNeg(input.targetMonthlyNet);
    var yPct = Math.min(nonNeg(input.annualYieldPct), 100);
    var acc = accountOf(input.account);

    if (targetMonthly <= 0 || yPct <= 0) {
      return {
        feasible: false,
        reason: targetMonthly <= 0 ? 'target' : 'yield',
        targetMonthlyNet: targetMonthly,
        grossMonthly: 0,
        grossYearly: 0,
        netYearly: 0,
        principal: 0,
        principalRounded: 0,
        taxYearly: 0
      };
    }

    var netYearly = targetMonthly * 12;
    var grossYearly;

    if (acc.exemption > 0) {
      // net = gross - 9.9% x max(0, gross - 비과세한도)
      if (netYearly <= acc.exemption) grossYearly = netYearly;
      else grossYearly = (netYearly - acc.taxRate * acc.exemption) / (1 - acc.taxRate);
    } else {
      grossYearly = netYearly / (1 - acc.taxRate);
    }

    var principal = grossYearly / (yPct / 100);

    return {
      feasible: true,
      reason: null,
      account: acc.key,
      accountLabel: acc.label,
      targetMonthlyNet: won(targetMonthly),
      grossMonthly: won(grossYearly / 12),
      grossYearly: won(grossYearly),
      netYearly: won(netYearly),
      principal: won(principal),
      // 만 원 단위로 올림해서 제시 (실제로는 이보다 조금 더 필요할 수 있음)
      principalRounded: Math.ceil(principal / 10000) * 10000,
      taxYearly: won(grossYearly - netYearly)
    };
  }

  /* =========================================================
     1-a) 목표 배당금 역산 (월/연 목표 · 과세 방식 선택)
     ---------------------------------------------------------
     - 목표를 세후 기준으로 받되, 월 단위·연 단위 어느 쪽으로 넣어도
       같은 정상 상태 가정으로 필요한 투자 원금을 구합니다.
     - 과세 방식은 일반계좌 15.4% / 미국 직투 15% / ISA 9.9%
       세 가지로 단순화했습니다(ISA는 일반형 200만 원 비과세 반영).
     ========================================================= */
  var DIVIDEND_TAX_TYPES = {
    general: { key: 'general', label: '일반계좌 15.4%', shortLabel: '일반 15.4%', account: 'general', ratePct: 15.4 },
    us: { key: 'us', label: '미국 직투 15%', shortLabel: '미국 15%', account: 'generalUS', ratePct: 15 },
    isa: { key: 'isa', label: 'ISA 9.9%', shortLabel: 'ISA 9.9%', account: 'isa200', ratePct: 9.9 }
  };

  /**
   * 목표 세후 배당금에서 필요한 투자 원금 역산 (월/연 목표 공통)
   * @param {Object} input
   *   targetNet      목표 세후 배당금(원)
   *   period         'month' | 'year'
   *   annualYieldPct 예상 연 배당률(%)
   *   taxType        'general' | 'us' | 'isa'
   */
  function targetDividendPlan(input) {
    input = input || {};
    var period = input.period === 'year' ? 'year' : 'month';
    var target = nonNeg(input.targetNet);
    var taxType = DIVIDEND_TAX_TYPES[input.taxType] || DIVIDEND_TAX_TYPES.general;
    var monthlyNet = period === 'month' ? target : target / 12;

    var base = requiredPrincipal({
      targetMonthlyNet: monthlyNet,
      annualYieldPct: input.annualYieldPct,
      account: taxType.account
    });

    var grossYearly = base.feasible ? base.grossYearly : 0;
    var out = {
      feasible: base.feasible,
      reason: base.reason,
      period: period,
      taxType: taxType.key,
      taxTypeLabel: taxType.label,
      taxRatePct: taxType.ratePct,
      account: taxType.account,
      accountLabel: base.accountLabel || accountOf(taxType.account).label,
      targetNet: won(target),
      targetMonthlyNet: won(monthlyNet),
      targetYearlyNet: won(period === 'month' ? target * 12 : target),
      principal: base.principal || 0,
      principalRounded: base.principalRounded || 0,
      grossMonthly: base.grossMonthly || 0,
      grossYearly: grossYearly,
      taxMonthly: base.feasible ? won((base.grossMonthly || 0) - monthlyNet) : 0,
      taxYearly: base.taxYearly || 0
    };
    out.netMonthly = out.grossMonthly - out.taxMonthly;
    out.threshold = dividendThresholdCheck({ grossYearly: grossYearly, account: taxType.account });
    return out;
  }

  /* =========================================================
     1-b) 금융소득 기준선 (건보료 1,000만 원 · 종합과세 2,000만 원)
     ---------------------------------------------------------
     - 배당소득은 다른 소득과 합산해 연 1,000만 원을 넘으면
       지역가입자·피부양자 소득월액보험료가 부과되고,
       연 2,000만 원을 넘으면 금융소득종합과세 대상이 됩니다.
     - ISA에서 발생한 이익은 9.9% 분리과세(비과세 한도 포함)되어
       두 기준선의 합산 대상에서 빠집니다.
     - 세액 자체를 계산하지는 않고, 기준선 대비 위치와 초과액만 돌려줍니다.
     ========================================================= */
  var DIVIDEND_THRESHOLDS = {
    healthInsurance: 10000000,  // 건보료 추가 부과 기준
    comprehensive: 20000000     // 금융소득종합과세 기준
  };

  /**
   * 세전 연배당이 기준선 대비 어디에 있는지 계산
   * @param {Object} input
   *   grossYearly  세전 연배당(원)
   *   account      'general' | 'generalUS' | 'isa200' | 'isa400'
   *   rows         (선택) 연차별 결과 rows — 기준선을 처음 넘는 연차를 계산
   */
  function dividendThresholdCheck(input) {
    input = input || {};
    var acc = accountOf(input.account);
    var gross = Math.max(0, won(toNum(input.grossYearly, 0)));
    var rows = input.rows || null;
    var isa = acc.exemption > 0;

    function line(limit) {
      var crossedYear = null;
      if (rows && rows.length) {
        for (var i = 0; i < rows.length; i++) {
          if (toNum(rows[i].dividendGrossYear, 0) >= limit) {
            crossedYear = rows[i].year;
            break;
          }
        }
      }
      return {
        limit: limit,
        gross: gross,
        ratioPct: limit > 0 ? (gross / limit) * 100 : 0,
        // 기준선에 닿거나 넘으면 표시(부과 자체는 '초과'부터)
        exceeded: gross >= limit,
        over: gross > limit,
        excess: Math.max(0, gross - limit),
        remaining: Math.max(0, limit - gross),
        crossedYear: crossedYear
      };
    }

    var health = line(DIVIDEND_THRESHOLDS.healthInsurance);
    var comp = line(DIVIDEND_THRESHOLDS.comprehensive);
    var level = isa ? 'isa' : (comp.exceeded ? 'over2000' : (health.exceeded ? 'over1000' : 'safe'));

    return {
      account: acc.key,
      accountLabel: acc.label,
      grossYearly: gross,
      isa: isa,
      includedInAggregate: !isa,   // 두 기준선 합산 대상인지
      health: health,
      comprehensive: comp,
      level: level
    };
  }

  /* =========================================================
     1-c) 단순 주식 배당률·수익률 계산기
     ---------------------------------------------------------
     - 시가배당률 = 1주당 연간 배당금 / 매수가 x 100
     - 세전 배당금 = 1주당 연간 배당금 x 보유 수량
     - 세후 배당금 = 세전 x (1 - 세율)   국내 15.4% / 미국 15%
     - 매도가(현재가)를 넣으면 주가 차익까지 더한 총수익률도 계산
     ========================================================= */
  var DIVIDEND_MARKETS = {
    domestic: {
      key: 'domestic',
      label: '국내주식',
      taxRate: 0.154,
      desc: '배당소득세 15.4% (소득세 14% + 지방소득세 1.4%)'
    },
    us: {
      key: 'us',
      label: '미국주식',
      taxRate: 0.15,
      desc: '미국 현지 원천징수 15%'
    }
  };

  function marketOf(key) {
    return DIVIDEND_MARKETS[key] || DIVIDEND_MARKETS.domestic;
  }

  /**
   * 주당 배당금·보유 수량으로 배당률과 배당금 계산
   * @param {Object} input
   *   price              매수가(1주당, 원)
   *   dividendPerPayment 1회 지급 배당금(1주당, 원)
   *   payCount           연 배당 지급 횟수 (1/2/4/12)
   *   shares             보유 수량(주)
   *   market             'domestic' | 'us'
   *   currentPrice       (선택) 현재가·매도가(1주당, 원)
   */
  function dividendYieldCalc(input) {
    input = input || {};
    var price = nonNeg(input.price);
    var perPayment = nonNeg(input.dividendPerPayment);
    var payCount = Math.floor(nonNeg(input.payCount));
    if (payCount < 1) payCount = 1;
    if (payCount > 12) payCount = 12;
    var shares = Math.floor(nonNeg(input.shares));
    var mk = marketOf(input.market);

    var annualDps = perPayment * payCount;
    var buyAmount = won(price * shares);
    var grossDividend = won(annualDps * shares);
    var tax = won(grossDividend * mk.taxRate);
    var netDividend = grossDividend - tax;
    var yieldPct = price > 0 ? (annualDps / price) * 100 : 0;

    var currentPrice = nonNeg(input.currentPrice);
    var hasPrice = currentPrice > 0 && price > 0;
    var pricePnl = hasPrice ? won((currentPrice - price) * shares) : 0;
    var appraisal = hasPrice ? won(currentPrice * shares) : buyAmount;

    return {
      market: mk.key,
      marketLabel: mk.label,
      marketDesc: mk.desc,
      taxRatePct: mk.taxRate * 100,
      price: won(price),
      perPayment: won(perPayment),
      payCount: payCount,
      annualDps: won(annualDps),
      shares: shares,
      buyAmount: buyAmount,
      yieldPct: yieldPct,
      grossDividend: grossDividend,
      tax: tax,
      netDividend: netDividend,
      // 세후 배당금 기준 실효 배당률
      netYieldPct: buyAmount > 0 ? (netDividend / buyAmount) * 100 : 0,
      hasPrice: hasPrice,
      currentPrice: won(currentPrice),
      appraisal: appraisal,
      pricePnl: pricePnl,
      pricePnlPct: buyAmount > 0 ? (pricePnl / buyAmount) * 100 : 0,
      // 세전 배당 + 주가차익 기준 총수익률
      totalReturnPct: buyAmount > 0 ? ((grossDividend + pricePnl) / buyAmount) * 100 : 0,
      totalReturnNetPct: buyAmount > 0 ? ((netDividend + pricePnl) / buyAmount) * 100 : 0,
      finalValue: buyAmount + netDividend + pricePnl
    };
  }

  /* =========================================================
     1-d) 배당락일 · 마지막 매수일 계산기
     ---------------------------------------------------------
     - 국내(T+2): 배당기준일 2영업일 전까지 매수해야 결제일이 기준일과 맞아
                  주주명부에 올라갑니다. 배당락일은 기준일 1영업일 전이고,
                  그날 매도해도 결제일이 기준일 뒤라 배당은 받습니다.
     - 미국(T+1): 2024년 5월 28일부터 T+1 결제로 바뀌어, 배당락일
                  (Ex-Dividend Date)은 Record Date 1영업일 전입니다.
                  그 직전 영업일(2영업일 전)까지 매수해야 배당을 받습니다.
     - 두 시장의 날짜 계산식은 같지만 근거가 다르므로 설명을 따로 둡니다.
     - 주말만 건너뜁니다(공휴일 미반영 — 화면에서 안내).
     ========================================================= */
  var SETTLEMENT_MARKETS = {
    kr: {
      key: 'kr',
      label: '국내주식 (T+2)',
      shortLabel: '국내 T+2',
      settlement: 'T+2',
      lastBuyOffset: 2,
      exOffset: 1
    },
    us: {
      key: 'us',
      label: '미국주식 (T+1)',
      shortLabel: '미국 T+1',
      settlement: 'T+1',
      lastBuyOffset: 2,
      exOffset: 1
    }
  };

  var WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'];
  var DAY_MS = 86400000;

  /** 'YYYY-MM-DD' → UTC 기준 밀리초 (형식이 틀리면 null) */
  function parseISODate(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value == null ? '' : value).trim());
    if (!m) return null;
    var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var ms = Date.UTC(y, mo - 1, d);
    var dt = new Date(ms);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return ms;
  }

  function formatISODate(ms) {
    var d = new Date(ms);
    var m = d.getUTCMonth() + 1;
    var day = d.getUTCDate();
    return d.getUTCFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function isWeekend(ms) {
    var w = new Date(ms).getUTCDay();
    return w === 0 || w === 6;
  }

  /** n영업일 전(주말 제외). n=0이면 그날(주말이면 직전 영업일) */
  function shiftBusinessDays(ms, n) {
    var t = ms;
    var moved = 0;
    if (n <= 0) {
      while (isWeekend(t)) t -= DAY_MS;
      return t;
    }
    while (moved < n) {
      t -= DAY_MS;
      if (!isWeekend(t)) moved++;
    }
    return t;
  }

  /**
   * 배당기준일로 배당락일·마지막 매수일 계산
   * @param {Object} input
   *   recordDate  배당기준일 'YYYY-MM-DD'
   *   market      'kr' | 'us'
   *   today       (선택) 오늘 'YYYY-MM-DD' — 남은 일수 계산용
   */
  function dividendExDateCalc(input) {
    input = input || {};
    var mk = SETTLEMENT_MARKETS[input.market] || SETTLEMENT_MARKETS.kr;
    var recordMs = parseISODate(input.recordDate);
    if (recordMs === null) {
      return {
        valid: false,
        reason: 'date',
        market: mk.key,
        marketLabel: mk.label,
        settlement: mk.settlement,
        recordDate: '',
        exDate: '',
        lastBuyDate: ''
      };
    }

    var recordAdjusted = isWeekend(recordMs);
    var record = shiftBusinessDays(recordMs, 0);
    var exMs = shiftBusinessDays(record, mk.exOffset);
    var lastBuyMs = shiftBusinessDays(record, mk.lastBuyOffset);

    var todayMs = parseISODate(input.today);
    var todayBase = todayMs === null ? null : shiftBusinessDays(todayMs, 0);
    var daysToLastBuy = todayBase === null ? null : Math.round((lastBuyMs - todayBase) / DAY_MS);
    var daysToEx = todayBase === null ? null : Math.round((exMs - todayBase) / DAY_MS);

    return {
      valid: true,
      reason: null,
      market: mk.key,
      marketLabel: mk.label,
      shortLabel: mk.shortLabel,
      settlement: mk.settlement,
      recordDate: formatISODate(record),
      recordWeekday: WEEKDAY_KO[new Date(record).getUTCDay()],
      recordAdjusted: recordAdjusted,
      // 배당락일 — 이날부터 매도해도 배당을 받습니다
      exDate: formatISODate(exMs),
      exWeekday: WEEKDAY_KO[new Date(exMs).getUTCDay()],
      // 마지막 매수 가능일(결제 기준)
      lastBuyDate: formatISODate(lastBuyMs),
      lastBuyWeekday: WEEKDAY_KO[new Date(lastBuyMs).getUTCDay()],
      today: todayBase === null ? null : formatISODate(todayBase),
      daysToLastBuy: daysToLastBuy,
      daysToEx: daysToEx
    };
  }

  /* =========================================================
     2) 프리랜서 · N잡러 3.3% 원천징수 계산기
     ---------------------------------------------------------
     - 소득세 = 지급액 x 3%  (10원 미만 절사)
     - 지방소득세 = 소득세 x 10% (10원 미만 절사)
     - 2027년 1월 1일 이후 지급분은 소득세율 2% (합계 2.2%) 적용
       (2026년 12월 22일 공포 개정안, 일부 직종은 3% 유지)
     ========================================================= */
  var WITHHOLDING_RATES = {
    r33: { key: 'r33', incomeRate: 0.03, label: '3.3%', period: '2026년 12월 31일까지 지급분' },
    r22: { key: 'r22', incomeRate: 0.02, label: '2.2%', period: '2027년 1월 1일 이후 지급분' }
  };

  function withholdingOf(gross, rateKey) {
    var g = Math.max(0, toNum(gross, 0));
    var rate = (WITHHOLDING_RATES[rateKey] || WITHHOLDING_RATES.r33).incomeRate;
    var incomeTax = floorTo(g * rate, 10);       // 10원 미만 절사
    var localTax = floorTo(incomeTax * 0.1, 10); // 10원 미만 절사
    var total = incomeTax + localTax;
    return {
      gross: won(g),
      rateKey: (WITHHOLDING_RATES[rateKey] ? rateKey : 'r33'),
      incomeRatePct: rate * 100,
      incomeTax: won(incomeTax),
      localTax: won(localTax),
      totalTax: won(total),
      net: won(g - total),
      effectiveRatePct: g > 0 ? (total / g) * 100 : 0
    };
  }

  /**
   * 목표 실수령액을 만족하는 "가장 작은" 계약 금액 찾기
   * 10원 절사 때문에 실수령액이 단조 증가하지 않으므로,
   * 이진 탐색 후 앞쪽으로 되짚어 최소값을 확정합니다.
   */
  function grossFromNet(targetNet, rateKey) {
    var target = Math.max(0, Math.round(toNum(targetNet, 0)));
    if (target <= 0) {
      var zero = withholdingOf(0, rateKey);
      zero.targetNet = target;
      zero.feasible = target === 0;
      return zero;
    }

    var lo = target;
    var hi = Math.ceil(target / 0.9) + 1000;
    // 상한에서 조건 만족 보장
    var guard = 0;
    while (withholdingOf(hi, rateKey).net < target && guard < 60) {
      hi = Math.ceil(hi * 1.05) + 1000;
      guard++;
    }

    while (lo < hi) {
      var mid = Math.floor((lo + hi) / 2);
      if (withholdingOf(mid, rateKey).net >= target) hi = mid;
      else lo = mid + 1;
    }

    // 절사 구간 때문에 더 작은 금액이 답일 수 있어 최대 400원 되짚기
    var best = lo;
    for (var i = 1; i <= 400; i++) {
      var cand = best - i;
      if (cand < target) break;
      if (withholdingOf(cand, rateKey).net >= target) best = cand;
    }

    var res = withholdingOf(best, rateKey);
    res.targetNet = target;
    res.feasible = true;
    res.surplus = res.net - target;
    return res;
  }

  /* ---------- 종합소득세 기본세율 (소득세법 제55조, 2026년 귀속) ---------- */
  var INCOME_TAX_BRACKETS = [
    { limit: 14000000, rate: 0.06, deduction: 0 },
    { limit: 50000000, rate: 0.15, deduction: 1260000 },
    { limit: 88000000, rate: 0.24, deduction: 5760000 },
    { limit: 150000000, rate: 0.35, deduction: 15440000 },
    { limit: 300000000, rate: 0.38, deduction: 19940000 },
    { limit: 500000000, rate: 0.40, deduction: 25940000 },
    { limit: 1000000000, rate: 0.42, deduction: 35940000 },
    { limit: Infinity, rate: 0.45, deduction: 65940000 }
  ];

  function incomeTaxOf(taxBase) {
    var base = Math.max(0, toNum(taxBase, 0));
    for (var i = 0; i < INCOME_TAX_BRACKETS.length; i++) {
      var b = INCOME_TAX_BRACKETS[i];
      if (base <= b.limit) {
        return {
          tax: Math.max(0, won(base * b.rate - b.deduction)),
          ratePct: b.rate * 100,
          deduction: b.deduction,
          limit: b.limit
        };
      }
    }
    return { tax: 0, ratePct: 6, deduction: 0, limit: 14000000 };
  }

  /**
   * 연간 프리랜서 소득의 종합소득세 대략 정산
   * @param {Object} input
   *   annualRevenue      연간 총 수입(세전, 원)
   *   expenseRatePct     경비율(%) — 단순경비율/실제 경비율
   *   deduction          종합소득공제 합계(원)
   *   rateKey            원천징수 세율 구분 ('r33' | 'r22')
   */
  function annualSettlement(input) {
    var revenue = nonNeg(input.annualRevenue);
    var expenseRate = Math.min(Math.max(toNum(input.expenseRatePct, 0), 0), 100);
    var deduction = nonNeg(input.deduction);
    var rateKey = WITHHOLDING_RATES[input.rateKey] ? input.rateKey : 'r33';

    var expense = won(revenue * expenseRate / 100);
    var businessIncome = Math.max(0, revenue - expense);
    var taxBase = Math.max(0, businessIncome - deduction);
    var calc = incomeTaxOf(taxBase);
    var localTax = won(calc.tax * 0.1);
    var totalTax = calc.tax + localTax;

    // 기납부세액: 실제 지급 건별 절사 때문에 총액의 3.3%와 소폭 다를 수 있음
    var prepaid = withholdingOf(revenue, rateKey).totalTax;

    var diff = totalTax - prepaid; // 양수면 추가 납부, 음수면 환급

    return {
      rateKey: rateKey,
      revenue: won(revenue),
      expenseRatePct: expenseRate,
      expense: expense,
      businessIncome: businessIncome,
      deduction: won(deduction),
      taxBase: won(taxBase),
      incomeTax: calc.tax,
      marginalRatePct: calc.ratePct,
      localTax: localTax,
      totalTax: totalTax,
      prepaid: prepaid,
      settle: won(diff),
      refund: diff < 0,
      effectiveRatePct: revenue > 0 ? (totalTax / revenue) * 100 : 0
    };
  }

  /* =========================================================
     3) 전세 vs 월세 손익분기점 & 세액공제 비교
     ---------------------------------------------------------
     양쪽 모두 "1년 동안 실제로 나가는 돈"으로 비교합니다.
       전세: 전세대출 이자 + (보증금 - 대출) x 예금금리
       월세: 월세 x 12 + 관리비 차이 x 12 + 월세보증금 x 예금금리
             - 월세 세액공제
     월세 세액공제: 연 월세 1,000만 원 한도, 총급여 구간별 17%/15%
     ========================================================= */
  var RENT_CREDIT = {
    '5500': { key: '5500', rate: 0.17, label: '총급여 5,500만 원 이하 (17%)' },
    '8000': { key: '8000', rate: 0.15, label: '총급여 5,500만~8,000만 원 (15%)' },
    'over': { key: 'over', rate: 0, label: '총급여 8,000만 원 초과 (해당 없음)' }
  };

  var RENT_CREDIT_LIMIT = 10000000; // 연 1,000만 원

  function compareRent(input) {
    var jDeposit = nonNeg(input.jeonseDeposit);
    var jLoanRaw = nonNeg(input.jeonseLoan);
    var jRatePct = Math.max(0, Math.min(toNum(input.jeonseRatePct, 0), 30));
    var oppPct = Math.max(0, Math.min(toNum(input.opportunityPct, 0), 20));
    var wDeposit = nonNeg(input.monthlyDeposit);
    var wRent = nonNeg(input.monthlyRent);
    var wMaint = toNum(input.maintDiff, 0); // 관리비 차이(월). 음수 가능
    var bracket = RENT_CREDIT[input.salaryBracket] || RENT_CREDIT['5500'];
    var useCredit = input.useRentCredit !== false;

    var warnings = [];
    var jLoan = jLoanRaw;
    if (jLoan > jDeposit && jDeposit > 0) {
      jLoan = jDeposit;
      warnings.push('전세대출이 보증금보다 큽니다. 보증금과 같은 금액으로 계산했습니다.');
    }
    if (jDeposit === 0 && jLoanRaw > 0) {
      jLoan = 0;
      warnings.push('전세 보증금이 0원이면 전세대출도 0원으로 계산됩니다.');
    }

    var jInterestYear = jLoan * jRatePct / 100;
    var jOwnCapital = Math.max(0, jDeposit - jLoan);
    var jOpportunityYear = jOwnCapital * oppPct / 100;
    var jYear = jInterestYear + jOpportunityYear;

    var wRentYear = wRent * 12;
    var wMaintYear = wMaint * 12;
    var wOpportunityYear = wDeposit * oppPct / 100;
    var creditBase = Math.min(wRentYear, RENT_CREDIT_LIMIT);
    var credit = useCredit ? won(creditBase * bracket.rate) : 0;
    var creditCapped = useCredit && wRentYear > RENT_CREDIT_LIMIT;
    var wYear = wRentYear + wMaintYear + wOpportunityYear - credit;

    // 원 단위로 맞춘 뒤 비교 (부동소수 오차로 '동률'이 뒤집히지 않도록)
    var jYearR = won(jYear);
    var wYearR = won(wYear);
    var diffYear = jYearR - wYearR;   // 양수면 월세가 유리
    var diffMonth = diffYear / 12;

    // 전세대출 금리 손익분기점: 전세 총비용 == 월세 총비용 이 되는 금리
    var breakEvenRatePct = null;
    if (jLoan > 0) {
      breakEvenRatePct = ((wYearR - won(jOpportunityYear)) / jLoan) * 100;
    }

    return {
      warnings: warnings,
      jeonse: {
        deposit: won(jDeposit),
        loan: won(jLoan),
        ratePct: jRatePct,
        ownCapital: won(jOwnCapital),
        interestYear: won(jInterestYear),
        opportunityYear: won(jOpportunityYear),
        totalYear: jYearR,
        totalMonth: won(jYearR / 12)
      },
      monthly: {
        deposit: won(wDeposit),
        rent: won(wRent),
        maintDiff: won(wMaint),
        rentYear: won(wRentYear),
        maintYear: won(wMaintYear),
        opportunityYear: won(wOpportunityYear),
        credit: won(credit),
        creditRatePct: useCredit ? bracket.rate * 100 : 0,
        creditCapped: creditCapped,
        creditLimit: RENT_CREDIT_LIMIT,
        totalYear: wYearR,
        totalMonth: won(wYearR / 12)
      },
      diffYear: won(diffYear),
      diffMonth: won(diffMonth),
      // 양수면 월세가 유리, 음수면 전세가 유리
      winner: diffYear > 0 ? 'monthly' : (diffYear < 0 ? 'jeonse' : 'tie'),
      winnerAmountYear: won(Math.abs(diffYear)),
      winnerAmountMonth: won(Math.abs(diffMonth)),
      breakEvenRatePct: breakEvenRatePct === null ? null : breakEvenRatePct,
      salaryBracket: bracket.key,
      creditApplied: useCredit,
      opportunityPct: oppPct
    };
  }

  /* =========================================================
     5) 퇴직금 실수령액 (퇴직소득세)
     ---------------------------------------------------------
     - 퇴직금 = 1일 평균임금 × 30 × (재직일수 / 365)
       · 1일 평균임금 = 퇴직 전 3개월 임금 총액 ÷ 그 3개월의 총 일수
       · 계속근로 1년(365일) 미만은 법정 퇴직금 대상이 아님(0원)
     - 퇴직소득세 (소득세법 제48조·제55조, 2023년 이후 퇴직분 공제표)
       ① 근속연수공제  ② 환산급여 = (퇴직소득 − 근속연수공제) × 12 ÷ 근속연수
       ③ 환산급여공제  ④ 과세표준 × 기본세율 = 환산산출세액
       ⑤ 퇴직소득세 = 환산산출세액 × 근속연수 ÷ 12, 지방소득세 10%
       · 근속연수는 1년 미만 기간을 1년으로 올림 (소득세법 제48조)
     ========================================================= */
  var SEVERANCE_MIN_DAYS = 365;

  /** 입사일·퇴직일(UTC ms) → 근속연수(년). 1개월 미만 일수는 1개월, 1년 미만은 1년으로 올림 */
  function serviceYearsOf(startMs, endMs) {
    var s = new Date(startMs), e = new Date(endMs);
    var months = (e.getUTCFullYear() - s.getUTCFullYear()) * 12 + (e.getUTCMonth() - s.getUTCMonth());
    if (e.getUTCDate() < s.getUTCDate()) months -= 1;
    if (months < 0) months = 0;
    var anchor = addMonthsUTC(startMs, months);
    if (anchor < endMs) months += 1; // 남은 일수가 있으면 1개월로
    var years = Math.ceil(months / 12);
    return { months: months, years: years < 1 ? 1 : years };
  }

  /** UTC 기준으로 달을 더함(그 달에 없는 날짜는 말일로 맞춤) */
  function addMonthsUTC(ms, delta) {
    var d = new Date(ms);
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() + delta;
    var day = d.getUTCDate();
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return Date.UTC(y, m, Math.min(day, last));
  }

  /** 근속연수공제 (소득세법 제48조 제1항 제1호) */
  function serviceDeduction(years) {
    var n = Math.max(1, Math.ceil(toNum(years, 1)));
    if (n <= 5) return 1000000 * n;
    if (n <= 10) return 5000000 + 2000000 * (n - 5);
    if (n <= 20) return 15000000 + 2500000 * (n - 10);
    return 40000000 + 3000000 * (n - 20);
  }

  /** 환산급여공제 (소득세법 제48조 제1항 제2호) */
  function convertedSalaryDeduction(converted) {
    var x = Math.max(0, toNum(converted, 0));
    if (x <= 8000000) return x;
    if (x <= 70000000) return 8000000 + (x - 8000000) * 0.6;
    if (x <= 100000000) return 45200000 + (x - 70000000) * 0.55;
    if (x <= 300000000) return 61700000 + (x - 100000000) * 0.45;
    return 151700000 + (x - 300000000) * 0.35;
  }

  function incomeTaxBracketOf(taxBase) {
    var base = Math.max(0, toNum(taxBase, 0));
    for (var i = 0; i < INCOME_TAX_BRACKETS.length; i++) {
      if (base <= INCOME_TAX_BRACKETS[i].limit) return INCOME_TAX_BRACKETS[i];
    }
    return INCOME_TAX_BRACKETS[INCOME_TAX_BRACKETS.length - 1];
  }

  /**
   * 퇴직금·퇴직소득세 계산
   * @param {Object} input { startDate, endDate, wage3m }
   *   startDate  입사일 'YYYY-MM-DD'
   *   endDate    퇴직일 'YYYY-MM-DD'
   *   wage3m     퇴직 전 3개월 임금 총액(세전, 원)
   */
  function severanceCalc(input) {
    input = input || {};
    var startMs = parseISODate(input.startDate);
    var endMs = parseISODate(input.endDate);
    var wage3m = nonNeg(input.wage3m);
    var warnings = [];
    var valid = startMs !== null && endMs !== null && endMs >= startMs;

    if (startMs === null || endMs === null) {
      warnings.push('입사일과 퇴직일을 모두 입력하세요.');
    } else if (endMs < startMs) {
      warnings.push('퇴직일이 입사일보다 빠릅니다. 날짜를 다시 확인하세요.');
    }

    if (!valid) {
      return {
        valid: false, warnings: warnings,
        workDays: 0, days3m: 0, periodStart: null, periodEnd: null,
        wage3m: won(wage3m), avgDaily: 0, severance: 0, eligible: false,
        years: 1, serviceMonths: 0, serviceDeduction: 0, taxableRetire: 0,
        convertedSalary: 0, convertedDeduction: 0, taxBase: 0, ratePct: 6,
        progressiveDeduction: 0, convertedTax: 0, incomeTax: 0, localTax: 0,
        totalTax: 0, net: 0, effectiveRatePct: 0
      };
    }

    var workDays = Math.floor((endMs - startMs) / DAY_MS) + 1;
    // 퇴직 전 3개월: 퇴직일 3개월 전 같은 날의 다음 날 ~ 퇴직일(포함)
    var periodStartMs = addMonthsUTC(endMs, -3) + DAY_MS;
    var days3m = Math.floor((endMs - periodStartMs) / DAY_MS) + 1;
    if (days3m < 1) days3m = 1;

    var avgDaily = wage3m / days3m;
    var eligible = workDays >= SEVERANCE_MIN_DAYS && wage3m > 0;
    var severance = eligible ? won(avgDaily * 30 * (workDays / 365)) : 0;

    if (workDays < SEVERANCE_MIN_DAYS) {
      warnings.push('재직기간이 1년(365일) 미만이면 법정 퇴직금 대상이 아닙니다. (계속근로 1년 이상·4주 평균 주 15시간 이상)');
    }
    if (wage3m <= 0) {
      warnings.push('퇴직 전 3개월 임금 총액을 입력하세요.');
    }

    var yearsInfo = serviceYearsOf(startMs, endMs);
    var years = yearsInfo.years;
    var svcDed = serviceDeduction(years);
    var taxableRetire = Math.max(0, severance - svcDed);
    var convertedSalary = years > 0 ? (taxableRetire * 12 / years) : 0;
    var convDed = Math.min(convertedSalary, convertedSalaryDeduction(convertedSalary));
    var taxBase = Math.max(0, convertedSalary - convDed);
    var bracket = incomeTaxBracketOf(taxBase);
    var convertedTax = Math.max(0, taxBase * bracket.rate - bracket.deduction);
    var incomeTax = won(convertedTax * years / 12);
    var localTax = won(incomeTax * 0.1);
    var totalTax = incomeTax + localTax;
    var net = Math.max(0, severance - totalTax);

    return {
      valid: true,
      warnings: warnings,
      workDays: workDays,
      days3m: days3m,
      periodStart: formatISODate(periodStartMs),
      periodEnd: formatISODate(endMs),
      wage3m: won(wage3m),
      avgDaily: avgDaily,
      severance: severance,
      eligible: eligible,
      years: years,
      serviceMonths: yearsInfo.months,
      serviceDeduction: svcDed,
      taxableRetire: won(taxableRetire),
      convertedSalary: convertedSalary,
      convertedDeduction: convDed,
      taxBase: taxBase,
      ratePct: bracket.rate * 100,
      progressiveDeduction: bracket.deduction,
      convertedTax: convertedTax,
      incomeTax: incomeTax,
      localTax: localTax,
      totalTax: totalTax,
      net: net,
      effectiveRatePct: severance > 0 ? (totalTax / severance) * 100 : 0
    };
  }

  /* =========================================================
     6) 실업급여(구직급여) 예상 수령액
     ---------------------------------------------------------
     - 1일 구직급여액 = 이직 전 평균임금 × 60% (상·하한 적용)
       · 2026.1.1 이후 이직자: 상한 68,100원 (기초일액 상한 113,500 × 60%)
       · 하한 66,048원 = 2026년 최저임금 10,320원 × 8시간 × 80%
         (1일 소정근로시간이 8시간 미만이면 그 시간에 비례해 낮아짐)
     - 소정급여일수: 이직일 현재 만 나이와 고용보험 피보험기간 (고용보험법 별표 1)
       · 50세 미만: 120 / 150 / 180 / 210 / 240일
       · 50세 이상·장애인: 120 / 180 / 210 / 240 / 270일
     - 간편식: 1일 평균임금 = 월평균 임금 ÷ 30
     ========================================================= */
  var UNEMPLOYMENT = {
    year: 2026,
    minWageHourly: 10320,
    benefitRate: 0.6,
    lowerRate: 0.8,
    maxHours: 8,
    upperDaily: 68100,
    upperBaseDaily: 113500,
    waitDays: 7
  };

  function unemploymentDays(years, senior) {
    var y = nonNeg(years);
    if (y < 1) return 120;
    if (y < 3) return senior ? 180 : 150;
    if (y < 5) return senior ? 210 : 180;
    if (y < 10) return senior ? 240 : 210;
    return senior ? 270 : 240;
  }

  /**
   * 실업급여(구직급여) 계산
   * @param {Object} input { monthlyWage, dailyHours, age, disabled, insuredYears }
   */
  function unemploymentCalc(input) {
    input = input || {};
    var wage = nonNeg(input.monthlyWage);
    var hoursRaw = toNum(input.dailyHours, UNEMPLOYMENT.maxHours);
    var hours = Math.min(UNEMPLOYMENT.maxHours, Math.max(1, Math.ceil(hoursRaw || 1)));
    var age = Math.max(0, toNum(input.age, 35));
    var disabled = !!input.disabled;
    var senior = age >= 50 || disabled;
    var insuredYears = nonNeg(input.insuredYears);

    var avgDaily = wage / 30;
    var baseDaily = avgDaily * UNEMPLOYMENT.benefitRate;
    var lowerDaily = Math.round(UNEMPLOYMENT.minWageHourly * hours * UNEMPLOYMENT.lowerRate);
    var upperDaily = UNEMPLOYMENT.upperDaily;

    var daily = 0;
    var applied = 'none';
    if (wage > 0) {
      if (baseDaily > upperDaily) {
        daily = upperDaily;
        applied = 'upper';
      } else if (baseDaily < lowerDaily) {
        daily = lowerDaily;
        applied = 'lower';
      } else {
        daily = Math.floor(baseDaily);
        applied = 'base';
      }
    }

    var days = unemploymentDays(insuredYears, senior);
    var total = daily * days;

    return {
      valid: wage > 0,
      age: age,
      senior: senior,
      disabled: disabled,
      hours: hours,
      insuredYears: insuredYears,
      monthlyWage: won(wage),
      avgDaily: avgDaily,
      baseDaily: baseDaily,
      lowerDaily: lowerDaily,
      upperDaily: upperDaily,
      daily: daily,
      applied: applied,
      days: days,
      total: total,
      monthly30: daily * 30,
      waitDays: UNEMPLOYMENT.waitDays,
      minWageHourly: UNEMPLOYMENT.minWageHourly
    };
  }

  /* =========================================================
     6-2) 퇴직금·퇴직소득세 & 실업급여 통합 (retire.html)
     ---------------------------------------------------------
     - 퇴직금·퇴직소득세: severanceCalc(제5절) 재사용
       · 입력 2가지 — 3개월 임금 총액 직접 / 연봉 간편(연봉 ÷ 4)
       · IRP(연금계좌) 이체 시 과세이연(소득세법 제146조 제2항·시행령 제202조의2)
         → 퇴직금을 60일 이내 연금계좌로 옮기면 당장 원천징수 0원,
           연금으로 받을 때 이연퇴직소득세의 70%(연금수령 1~10년차)
           · 11~20년차 60%, 20년 초과 50% (2026.1.1. 이후 연금수령분부터)
     - 실업급여(구직급여): 고용보험법 제45·46·50조, 별표 1 (2026.1.1. 이후 이직자)
       · 기초일액 = 이직 전 3개월 임금 총액 ÷ 그 3개월 총일수(89~92일)
         → 상한 113,500원, 구직급여일액 = 기초일액 × 60% → 상한 68,100원
       · 하한 66,048원 = 2026년 최저임금 10,320원 × 8시간 × 80% (시간 비례)
       · 소정급여일수: 고용보험 가입기간 × 만 50세 이상·장애인 → 120~270일
       · 이직 사유: 비자발적만 원칙 수급 가능(자진퇴사·중대 귀책은 제외)
       · 2025.12.31. 이전 이직자는 상한 66,000원(기초일액 110,000원)
     ========================================================= */
  var RETIRE = {
    year: 2026,
    minWageHourly: 10320,
    benefitRate: 0.6,
    lowerRate: 0.8,
    maxHours: 8,
    upperBaseDaily: 113500,
    upperDaily: 68100,
    prevUpperBaseDaily: 110000,
    prevUpperDaily: 66000,
    waitDays: 7,
    claimMonths: 12,
    minInsuredDays: 180,
    insuredWindowMonths: 18,
    partTimeWindowMonths: 24,
    partTimeWeeklyHours: 15,
    irpPensionRate: 0.7,
    irpPensionRateMid: 0.6,
    irpPensionRateLate: 0.5,
    irpDeadlineDays: 60
  };

  var UNEMPLOYMENT_BANDS = [
    { key: 'lt1', band: '1년 미만', minYears: 0, maxYears: 1, under50: 120, senior: 120 },
    { key: '1to3', band: '1년 이상 ~ 3년 미만', minYears: 1, maxYears: 3, under50: 150, senior: 180 },
    { key: '3to5', band: '3년 이상 ~ 5년 미만', minYears: 3, maxYears: 5, under50: 180, senior: 210 },
    { key: '5to10', band: '5년 이상 ~ 10년 미만', minYears: 5, maxYears: 10, under50: 210, senior: 240 },
    { key: 'ge10', band: '10년 이상', minYears: 10, maxYears: null, under50: 240, senior: 270 }
  ];

  var UNEMPLOYMENT_REASONS = {
    involuntary: {
      key: 'involuntary',
      label: '권고사직·계약만료·정리해고 등 비자발적',
      eligible: true,
      note: '권고사직, 기간제 계약만료, 정리해고, 회사 폐업·도산 등은 원칙적으로 구직급여 수급 자격이 있습니다. 이직확인서의 이직 사유 코드도 확인하세요.'
    },
    voluntary: {
      key: 'voluntary',
      label: '자진퇴사 (자발적 이직)',
      eligible: false,
      note: '자진퇴사는 원칙적으로 수급 자격이 없습니다. 다만 임금체불·성희롱·질병·병역·배우자 전근 등 정당한 사유(고용보험법 시행규칙 별표 2)가 인정되면 수급할 수 있습니다.'
    },
    misconduct: {
      key: 'misconduct',
      label: '중대한 귀책사유로 해고',
      eligible: false,
      note: '중대한 귀책사유로 해고되면 수급 자격이 제한됩니다. 다만 그 사유만으로 해고한 것이 아니면 수급자격이 인정될 수 있어 고용센터 심사가 필요합니다.'
    }
  };

  function unemploymentBandOf(insuredYears) {
    var y = nonNeg(insuredYears);
    for (var i = 0; i < UNEMPLOYMENT_BANDS.length; i++) {
      var b = UNEMPLOYMENT_BANDS[i];
      if (y >= b.minYears && (b.maxYears === null || y < b.maxYears)) return b;
    }
    return UNEMPLOYMENT_BANDS[UNEMPLOYMENT_BANDS.length - 1];
  }

  /** 퇴직금 입력 정리: 연봉 간편 입력이면 3개월 임금 총액 = 연봉 ÷ 4 */
  function retireWage3m(input) {
    input = input || {};
    var mode = input.wageMode === 'salary' ? 'salary' : 'total';
    var annual = nonNeg(input.annualSalary);
    var total = nonNeg(input.wage3m);
    if (mode === 'salary') total = annual / 4;
    return { mode: mode, wage3m: total, annualSalary: annual };
  }

  /**
   * 퇴직금·퇴직소득세 (retire.html)
   * @param {Object} input { startDate, endDate, wageMode: 'total'|'salary', wage3m, annualSalary }
   */
  function retireSeveranceCalc(input) {
    input = input || {};
    var w = retireWage3m(input);
    var r = severanceCalc({ startDate: input.startDate, endDate: input.endDate, wage3m: w.wage3m });
    r.wageMode = w.mode;
    r.annualSalary = won(w.annualSalary);
    r.wage3mInput = won(w.wage3m);
    // IRP 과세이연: 연금계좌 이체 시 당장 0원, 연금 수령 1~10년차에 이연퇴직소득세의 70%
    var irpTax = won(r.incomeTax * RETIRE.irpPensionRate);
    var irpLocal = won(r.localTax * RETIRE.irpPensionRate);
    r.irpTaxLater = irpTax + irpLocal;
    r.irpSaving = Math.max(0, r.totalTax - r.irpTaxLater);
    if (w.mode === 'salary' && w.annualSalary <= 0 && r.valid) {
      r.warnings = r.warnings.concat(['연봉을 입력하면 3개월 임금 총액을 자동으로 계산합니다.']);
    }
    return r;
  }

  /**
   * 실업급여(구직급여) — 이직 사유·3개월 임금 기준 (retire.html)
   * @param {Object} input { leaveReason, wage3m, endDate, dailyHours, age, disabled, insuredYears }
   */
  function retireUnemploymentCalc(input) {
    input = input || {};
    var reasonKey = UNEMPLOYMENT_REASONS[input.leaveReason] ? input.leaveReason : 'involuntary';
    var reason = UNEMPLOYMENT_REASONS[reasonKey];
    var wage3m = nonNeg(input.wage3m);
    var endMs = parseISODate(input.endDate);
    var days3m = 90;
    var periodStart = null;
    var periodEnd = null;
    if (endMs !== null) {
      var startMs = addMonthsUTC(endMs, -3) + DAY_MS;
      days3m = Math.floor((endMs - startMs) / DAY_MS) + 1;
      if (days3m < 1) days3m = 90;
      periodStart = formatISODate(startMs);
      periodEnd = formatISODate(endMs);
    }
    var hoursRaw = toNum(input.dailyHours, RETIRE.maxHours);
    var hours = Math.min(RETIRE.maxHours, Math.max(1, Math.ceil(hoursRaw || 1)));
    var age = Math.max(0, toNum(input.age, 35));
    var disabled = !!input.disabled;
    var senior = age >= 50 || disabled;
    var insuredYears = nonNeg(input.insuredYears);

    var avgDaily = wage3m / days3m;
    var baseDaily = Math.min(avgDaily, RETIRE.upperBaseDaily);
    var benefit = baseDaily * RETIRE.benefitRate;
    var lowerDaily = Math.round(RETIRE.minWageHourly * hours * RETIRE.lowerRate);
    var upperDaily = RETIRE.upperDaily;
    var daily = 0;
    var applied = 'none';
    if (wage3m > 0) {
      if (avgDaily > RETIRE.upperBaseDaily) { daily = upperDaily; applied = 'upper'; }
      else if (benefit < lowerDaily) { daily = lowerDaily; applied = 'lower'; }
      else { daily = Math.floor(benefit); applied = 'base'; }
    }
    var band = unemploymentBandOf(insuredYears);
    var days = unemploymentDays(insuredYears, senior);
    var total = daily * days;
    var warnings = [];
    if (wage3m <= 0) warnings.push('이직 전 3개월 임금 총액을 입력하세요.');
    if (endMs === null) warnings.push('이직일을 입력하면 3개월 일수(89~92일)를 반영합니다. 지금은 90일로 계산했습니다.');
    if (!reason.eligible) warnings.push('이직 사유가 ' + reason.label + '이면 원칙적으로 구직급여를 받을 수 없습니다. 예외 사유에 해당하는지 고용센터에 확인하세요.');
    if (insuredYears < 0.5) warnings.push('수급 자격에는 이직일 전 18개월 중 피보험단위기간 180일 이상이 필요합니다. 초단시간 근로자(주 15시간 미만)는 24개월을 기준으로 봅니다.');
    if (hours < 8) warnings.push('1일 소정근로시간이 ' + hours + '시간이면 하한액은 ' + comma(lowerDaily) + '원으로 낮아집니다.');

    return {
      valid: wage3m > 0,
      warnings: warnings,
      leaveReason: reasonKey,
      reasonLabel: reason.label,
      eligibleByReason: reason.eligible,
      reasonNote: reason.note,
      age: age,
      senior: senior,
      disabled: disabled,
      hours: hours,
      insuredYears: insuredYears,
      band: band,
      wage3m: won(wage3m),
      days3m: days3m,
      periodStart: periodStart,
      periodEnd: periodEnd,
      avgDaily: avgDaily,
      baseDaily: baseDaily,
      benefit: benefit,
      lowerDaily: lowerDaily,
      upperDaily: upperDaily,
      daily: daily,
      applied: applied,
      days: days,
      total: total,
      monthly30: daily * 30,
      monthsApprox: days / 30,
      waitDays: RETIRE.waitDays,
      claimMonths: RETIRE.claimMonths,
      minWageHourly: RETIRE.minWageHourly,
      upperBaseDaily: RETIRE.upperBaseDaily
    };
  }

  /* =========================================================
     6-3) 국민연금 예상 수령액 & 조기·연기 손익분기 (national-pension.html)
     ---------------------------------------------------------
     - 2026년 국민연금 (2025년 3월 연금개혁 반영)
       · 보험료율 9.5% (2026년, 매년 0.5%p 인상 → 2033년 13%)
         사업장가입자 본인 부담 4.75%, 지역가입자 9.5%
       · 기준소득월액 하한 410,000원·상한 6,590,000원 (2026.7.1.~2027.6.30.)
       · 2026년 A값 3,193,511원, 비례상수 1.29 (소득대체율 43%)
         → 단순화를 위해 전체 가입기간에 1.29 적용
           (2025년 1.245, 2008년 1.5 등 이전 가입기간은 실제 연금액이 더 큼)
       · 기본연금액(연) = 1.29 × (A + B) × 가입기간 지급률 × (1 + 0.05 × 20년 초과 연수)
         · 10년(120개월) 미만: 노령연금 없음(반환일시금)
         · 10~20년: 50% + 1개월마다 5/12%p (1년 5%)
         · 20년 이상: 100% + 1년마다 5%
       · 지급개시연령: 1953~56년생 61세 … 1969년생 이후 65세
       · 조기노령연금: 가입 10년 이상·소득 있는 업무 미종사, 최대 5년 앞당김
         → 1개월 0.5%(연 6%) 감액, 5년 30% 감액
       · 연기연금: 정상 지급연령~최대 5년 연기 → 1개월 0.6%(연 7.2%) 가산, 5년 36%
       · 부양가족연금(2026년): 배우자 연 306,630원, 자녀·부모 연 204,360원
         (조기 감액·연기 가산 대상에서 제외)
     ========================================================= */
  var NATIONAL_PENSION = {
    year: 2026,
    aValue: 3193511,
    coefficient: 1.29,
    coefficientPrev: 1.245,
    contributionRate: 0.095,
    employeeRate: 0.0475,
    minBase: 410000,
    maxBase: 6590000,
    minInsuredMonths: 120,
    earlyRatePerYear: 0.06,
    deferRatePerYear: 0.072,
    maxAdjustYears: 5,
    spouseAnnual: 306630,
    childParentAnnual: 204360,
    ageBands: [
      { from: 0, to: 1952, normal: 60, early: 55, label: '1952년생 이전' },
      { from: 1953, to: 1956, normal: 61, early: 56, label: '1953~1956년생' },
      { from: 1957, to: 1960, normal: 62, early: 57, label: '1957~1960년생' },
      { from: 1961, to: 1964, normal: 63, early: 58, label: '1961~1964년생' },
      { from: 1965, to: 1968, normal: 64, early: 59, label: '1965~1968년생' },
      { from: 1969, to: 9999, normal: 65, early: 60, label: '1969년생 이후' }
    ]
  };

  var PENSION_BREAK_AGES = [75, 80, 85, 90, 95, 100];

  function pensionAgeBandOf(birthYear) {
    var y = toNum(birthYear, 1990);
    for (var i = 0; i < NATIONAL_PENSION.ageBands.length; i++) {
      var b = NATIONAL_PENSION.ageBands[i];
      if (y >= b.from && y <= b.to) return b;
    }
    return NATIONAL_PENSION.ageBands[NATIONAL_PENSION.ageBands.length - 1];
  }

  function normalPensionAgeOf(birthYear) {
    return pensionAgeBandOf(birthYear).normal;
  }

  /** 가입기간 지급률: 10년 미만 0, 10~20년 50%+1년 5%, 20년 초과 100%+1년 5% */
  function pensionPayoutFactor(insuredMonths) {
    var m = Math.max(0, toNum(insuredMonths, 0));
    if (m < 120) return 0;
    if (m < 240) return 0.5 + (m - 120) * (0.05 / 12);
    return 1 + (m - 240) * (0.05 / 12);
  }

  /**
   * 국민연금 노령연금 예상액·조기/연기 비교
   * @param {Object} input { monthlyIncome, insuredYears, insuredMonths, birthYear, startOffset }
   */
  function nationalPensionCalc(input) {
    input = input || {};
    var rawIncome = nonNeg(input.monthlyIncome);
    var months = input.insuredMonths != null ? nonNeg(input.insuredMonths) : Math.round(nonNeg(input.insuredYears) * 12);
    var birthYear = toNum(input.birthYear, 1990);
    var band = pensionAgeBandOf(birthYear);
    var normalAge = band.normal;

    var baseIncome = 0;
    var clampedLow = false;
    var clampedHigh = false;
    if (rawIncome > 0) {
      baseIncome = Math.min(NATIONAL_PENSION.maxBase, Math.max(NATIONAL_PENSION.minBase, rawIncome));
      clampedLow = rawIncome < NATIONAL_PENSION.minBase;
      clampedHigh = rawIncome > NATIONAL_PENSION.maxBase;
    }

    var factor = pensionPayoutFactor(months);
    var annual = (months >= NATIONAL_PENSION.minInsuredMonths && rawIncome > 0)
      ? NATIONAL_PENSION.coefficient * (NATIONAL_PENSION.aValue + baseIncome) * factor
      : 0;
    var monthlyNormal = annual / 12;

    var offsetRaw = Math.round(toNum(input.startOffset, 0));
    var offset = Math.max(-NATIONAL_PENSION.maxAdjustYears, Math.min(NATIONAL_PENSION.maxAdjustYears, offsetRaw));

    var options = [];
    for (var off = -NATIONAL_PENSION.maxAdjustYears; off <= NATIONAL_PENSION.maxAdjustYears; off++) {
      var adjRate = off < 0 ? 1 + off * NATIONAL_PENSION.earlyRatePerYear : 1 + off * NATIONAL_PENSION.deferRatePerYear;
      var startAge = normalAge + off;
      var monthly = won(monthlyNormal * adjRate);
      var breakEvenAge = null;
      if (off !== 0 && monthlyNormal > 0 && adjRate !== 1) {
        var be = (normalAge - adjRate * startAge) / (1 - adjRate);
        breakEvenAge = Math.round(be * 10) / 10;
      }
      var cums = {};
      for (var i = 0; i < PENSION_BREAK_AGES.length; i++) {
        var a = PENSION_BREAK_AGES[i];
        cums[a] = a > startAge ? monthly * 12 * (a - startAge) : 0;
      }
      options.push({
        offset: off,
        startAge: startAge,
        adjustRatePct: Math.round(adjRate * 1000) / 10,
        monthly: monthly,
        annual: monthly * 12,
        breakEvenAge: breakEvenAge,
        cum: cums,
        isEarly: off < 0,
        isDefer: off > 0
      });
    }
    var chosen = options[offset + NATIONAL_PENSION.maxAdjustYears];

    var warnings = [];
    if (rawIncome <= 0) warnings.push('월평균 소득(세전)을 입력하면 예상 연금액이 계산됩니다.');
    if (rawIncome > 0 && months < NATIONAL_PENSION.minInsuredMonths) warnings.push('가입기간이 10년(120개월) 미만이면 노령연금 대신 반환일시금을 받습니다.');
    if (clampedLow) warnings.push('월평균 소득이 기준소득월액 하한(41만 원)보다 낮아 41만 원 기준으로 계산했습니다.');
    if (clampedHigh) warnings.push('월평균 소득이 기준소득월액 상한(659만 원)을 넘어 659만 원 기준으로 계산했습니다.');

    return {
      valid: rawIncome > 0,
      warnings: warnings,
      year: NATIONAL_PENSION.year,
      monthlyIncome: won(rawIncome),
      baseIncome: baseIncome,
      clampedLow: clampedLow,
      clampedHigh: clampedHigh,
      insuredYears: months / 12,
      insuredMonths: months,
      birthYear: birthYear,
      ageBandLabel: band.label,
      normalAge: normalAge,
      earlyAge: band.early,
      factor: factor,
      payoutRatePct: factor * 100,
      aValue: NATIONAL_PENSION.aValue,
      coefficient: NATIONAL_PENSION.coefficient,
      annualBasic: annual,
      monthlyNormal: won(monthlyNormal),
      selectedOffset: offset,
      chosen: chosen,
      options: options,
      breakAges: PENSION_BREAK_AGES,
      monthlyContribution: won(baseIncome * NATIONAL_PENSION.contributionRate),
      employeeContribution: won(baseIncome * NATIONAL_PENSION.employeeRate),
      contributionRate: NATIONAL_PENSION.contributionRate,
      minBase: NATIONAL_PENSION.minBase,
      maxBase: NATIONAL_PENSION.maxBase
    };
  }

  /* =========================================================
     7) 연봉 실수령액 (4대 보험 + 근로소득세)
     ---------------------------------------------------------
     - 4대 보험 근로자 부담 (2026년 12월 기준)
       · 국민연금 9.5%의 절반 4.75% (2026년부터 매년 0.5%p 인상,
         2033년 13% 예정). 기준소득월액 하한 41만·상한 659만
         (2026.7.1.~2027.6.30. 고시) 안에서 부과
       · 건강보험 7.19%의 절반 3.595% (보수월액 기준,
         본인 부담 상한 4,591,740원·하한 10,080원)
       · 장기요양 0.9448%를 건강보험료에 곱해 산정(건강보험료의 13.14%)
       · 고용보험(실업급여) 1.8%의 절반 0.9%
     - 근로소득세: 근로소득 간이세액표(소득세법 시행령 별표 2)의 구조를
       그대로 따라 계산합니다.
         ① 총급여 = 연봉 − 비과세
         ② 근로소득공제 → 근로소득금액
         ③ 기본공제 150만 원 × 부양가족 수(본인 포함)
         ④ 특별소득공제·특별세액공제 중 일부 (간이세액표 산식)
         ⑤ 연금보험료공제(국민연금 근로자 부담 전액)
         ⑥ 과세표준 → 기본세율 → 산출세액
         ⑦ 근로소득세액공제(산출세액의 55%/30% + 총급여별 한도)
         ⑧ 자녀세액공제
         ⑨ 결정세액 ÷ 12 = 월 소득세, 지방소득세 10%
     ========================================================= */
  var PAYROLL = {
    year: 2026,
    pension: {
      totalRate: 0.095,        // 2026년 9.5% (2027년 10% 예정)
      employeeRate: 0.0475,
      minBase: 410000,         // 2026.7.1.~2027.6.30.
      maxBase: 6590000
    },
    health: {
      totalRate: 0.0719,
      employeeRate: 0.03595,
      minPremium: 10080,       // 본인 부담 하한
      maxPremium: 4591740      // 본인 부담 상한
    },
    ltc: {
      rate: 0.009448,
      // 장기요양보험료 = 건강보험료 × 0.9448% ÷ 7.19% (소수점 5자리 반올림)
      ratioOfHealth: 0.1314
    },
    employment: {
      totalRate: 0.018,
      employeeRate: 0.009
    },
    nonTaxableMealMonthly: 200000,
    basicDeductionPerPerson: 1500000,
    standardTaxCredit: 130000,
    maxDependents: 11
  };

  /** 근로소득공제 (소득세법 제47조, 2026년 귀속) */
  function earnedIncomeDeduction(gross) {
    var g = Math.max(0, toNum(gross, 0));
    var d;
    if (g <= 5000000) d = g * 0.7;
    else if (g <= 15000000) d = 3500000 + (g - 5000000) * 0.4;
    else if (g <= 45000000) d = 7500000 + (g - 15000000) * 0.15;
    else if (g <= 100000000) d = 12000000 + (g - 45000000) * 0.05;
    else d = 14750000 + (g - 100000000) * 0.02;
    if (d > 20000000) d = 20000000;   // 한도 2,000만 원
    if (d > g) d = g;
    return won(d);
  }

  /**
   * 간이세액표의 '특별소득공제·특별세액공제 중 일부' 산식
   * (소득세법 시행령 별표 2 제1호)
   */
  function simpleTableDeduction(gross, dependents) {
    var g = Math.max(0, toNum(gross, 0));
    var n = Math.floor(toNum(dependents, 1));
    if (n < 1) n = 1;

    var base;
    if (n === 1) base = 3100000;
    else if (n === 2) base = 3600000;
    else base = 5000000;

    var out;
    if (g <= 30000000) {
      out = base + g * (n >= 3 ? 0.07 : 0.04);
    } else if (g <= 45000000) {
      out = base + g * (n >= 3 ? 0.07 : 0.04) - (g - 30000000) * 0.05;
    } else if (g <= 70000000) {
      out = base + g * (n === 1 ? 0.015 : (n === 2 ? 0.02 : 0.05));
    } else if (g <= 120000000) {
      out = base + g * (n === 1 ? 0.005 : (n === 2 ? 0.01 : 0.03));
    } else {
      // 1억 2천만 원 초과 구간은 시행령에 별도 산식이 없어 마지막 구간 값을 유지
      out = base + 120000000 * (n === 1 ? 0.005 : (n === 2 ? 0.01 : 0.03));
    }
    return won(Math.max(0, out));
  }

  /** 근로소득세액공제 한도 (소득세법 제59조 제2항) */
  function wageTaxCreditLimit(gross) {
    var g = Math.max(0, toNum(gross, 0));
    if (g <= 33000000) return 740000;
    if (g <= 70000000) return Math.max(660000, 740000 - (g - 33000000) * 0.008);
    if (g <= 120000000) return Math.max(500000, 660000 - (g - 70000000) * 0.5);
    return Math.max(200000, 500000 - (g - 120000000) * 0.5);
  }

  /** 근로소득세액공제 (산출세액 130만 원까지 55%, 초과분 30%) */
  function wageTaxCredit(calculatedTax, gross) {
    var tax = Math.max(0, toNum(calculatedTax, 0));
    var credit = tax <= 1300000 ? tax * 0.55 : 715000 + (tax - 1300000) * 0.3;
    var limit = wageTaxCreditLimit(gross);
    return won(Math.min(credit, limit, tax));
  }

  /** 자녀세액공제 (소득세법 제59조의2) */
  function childTaxCredit(children) {
    var n = Math.floor(Math.max(0, toNum(children, 0)));
    if (n <= 0) return 0;
    if (n === 1) return 250000;
    if (n === 2) return 550000;
    return 550000 + (n - 2) * 400000;
  }

  /** 간이세액표 자녀 공제액(월, 8세 이상 20세 이하 자녀) */
  function childMonthlyCredit(children) {
    var n = Math.floor(Math.max(0, toNum(children, 0)));
    if (n <= 0) return 0;
    if (n === 1) return 20830;
    if (n === 2) return 45830;
    return 45830 + (n - 2) * 33330;
  }

  /** 국민연금 기준소득월액 (1,000원 미만 절사 후 상·하한 적용) */
  function pensionBase(monthlyPay) {
    var m = Math.max(0, toNum(monthlyPay, 0));
    var base = floorTo(m, 1000);
    if (base < PAYROLL.pension.minBase) base = PAYROLL.pension.minBase;
    if (base > PAYROLL.pension.maxBase) base = PAYROLL.pension.maxBase;
    return won(base);
  }

  /**
   * 연봉 실수령액 계산
   * @param {Object} input
   *   annualSalary       연봉(세전, 원) — monthlySalary 가 없을 때 사용
   *   monthlySalary      월급(세전, 원) — annualSalary 보다 우선
   *   monthlyNonTaxable  월 비과세액(원, 기본 식대 20만 원)
   *   dependents         부양가족 수(본인 포함 1~11명)
   *   children            중 20세 이하 자녀 수
   */
  function salaryNetPay(input) {
    input = input || {};
    var monthlyIn = nonNeg(input.monthlySalary);
    var annual = nonNeg(input.annualSalary);
    if (annual <= 0 && monthlyIn > 0) annual = monthlyIn * 12;
    if (monthlyIn <= 0) monthlyIn = annual / 12;

    var dependents = Math.floor(toNum(input.dependents, 1));
    if (dependents < 1) dependents = 1;
    if (dependents > PAYROLL.maxDependents) dependents = PAYROLL.maxDependents;

    var children = Math.floor(Math.max(0, toNum(input.children, 0)));
    if (children > dependents - 1) children = Math.max(0, dependents - 1);

    var monthlyGross = won(monthlyIn);
    var monthlyNonTaxable = Math.min(nonNeg(input.monthlyNonTaxable), monthlyGross);
    var annualNonTaxable = won(monthlyNonTaxable * 12);
    var grossYear = Math.max(0, won(annual - annualNonTaxable));   // 총급여

    // 보수월액 = 월급 − 비과세 (4대 보험 기준)
    var monthlyBase = Math.max(0, won(monthlyGross - monthlyNonTaxable));

    /* --- 4대 보험 (근로자 부담) --- */
    var pensionBaseMonthly = monthlyBase > 0 ? pensionBase(monthlyBase) : 0;
    var pension = monthlyBase > 0 ? floorTo(pensionBaseMonthly * PAYROLL.pension.employeeRate, 10) : 0;

    var health = monthlyBase > 0 ? floorTo(monthlyBase * PAYROLL.health.employeeRate, 10) : 0;
    if (health > PAYROLL.health.maxPremium) health = PAYROLL.health.maxPremium;
    if (monthlyBase > 0 && health < PAYROLL.health.minPremium) health = PAYROLL.health.minPremium;

    var ltc = health > 0 ? floorTo(health * PAYROLL.ltc.ratioOfHealth, 10) : 0;
    var employment = monthlyBase > 0 ? floorTo(monthlyBase * PAYROLL.employment.employeeRate, 10) : 0;

    var insurance = {
      pensionBase: pensionBaseMonthly,
      pension: won(pension),
      health: won(health),
      ltc: won(ltc),
      employment: won(employment),
      total: won(pension + health + ltc + employment)
    };

    /* --- 근로소득세 (간이세액표 구조) --- */
    var earnedDeduction = earnedIncomeDeduction(grossYear);
    var earnedIncome = Math.max(0, grossYear - earnedDeduction);
    var basicDeduction = dependents * PAYROLL.basicDeductionPerPerson;
    var tableDeduction = grossYear > 0 ? simpleTableDeduction(grossYear, dependents) : 0;
    var pensionDeduction = insurance.pension * 12;

    var taxBase = Math.max(0, earnedIncome - basicDeduction - tableDeduction - pensionDeduction);
    var bracket = incomeTaxBracketOf(taxBase);
    var calculatedTax = Math.max(0, won(taxBase * bracket.rate - bracket.deduction));
    var wageCredit = wageTaxCredit(calculatedTax, grossYear);
    var childCredit = childTaxCredit(children);
    var determinedTax = Math.max(0, calculatedTax - wageCredit - childCredit);

    // 월 원천징수액: 간이세액표처럼 10원 미만 절사, 자녀 공제액은 월액에서 차감
    var monthlyIncomeTax = floorTo(determinedTax / 12, 10);
    var monthlyChildCredit = childMonthlyCredit(children);
    if (monthlyIncomeTax > 0) monthlyIncomeTax = Math.max(0, monthlyIncomeTax - monthlyChildCredit);
    if (monthlyIncomeTax > 0) monthlyIncomeTax = floorTo(monthlyIncomeTax, 10);

    var monthlyLocalTax = floorTo(monthlyIncomeTax * 0.1, 10);
    var totalDeductionMonthly = won(insurance.total + monthlyIncomeTax + monthlyLocalTax);
    var netMonthly = Math.max(0, monthlyGross - totalDeductionMonthly);

    var annualTax = won(monthlyIncomeTax * 12 + monthlyLocalTax * 12);
    var annualInsurance = won(insurance.total * 12);
    var netAnnual = Math.max(0, monthlyGross * 12 - annualInsurance - annualTax);

    return {
      year: PAYROLL.year,
      monthlyGross: monthlyGross,
      annualGross: won(annual),
      monthlyNonTaxable: won(monthlyNonTaxable),
      annualNonTaxable: annualNonTaxable,
      monthlyBase: monthlyBase,
      dependents: dependents,
      children: children,
      insurance: insurance,
      tax: {
        gross: grossYear,
        earnedDeduction: earnedDeduction,
        earnedIncome: won(earnedIncome),
        basicDeduction: won(basicDeduction),
        tableDeduction: tableDeduction,
        pensionDeduction: won(pensionDeduction),
        taxBase: won(taxBase),
        ratePct: bracket.rate * 100,
        progressiveDeduction: bracket.deduction,
        calculatedTax: calculatedTax,
        wageCredit: wageCredit,
        childCredit: childCredit,
        determinedTax: determinedTax,
        monthlyIncomeTax: won(monthlyIncomeTax),
        monthlyLocalTax: won(monthlyLocalTax)
      },
      totalDeductionMonthly: totalDeductionMonthly,
      netMonthly: won(netMonthly),
      netAnnual: netAnnual,
      deductionRatePct: monthlyGross > 0 ? (totalDeductionMonthly / monthlyGross) * 100 : 0,
      insuranceRatePct: monthlyGross > 0 ? (insurance.total / monthlyGross) * 100 : 0,
      taxRatePct: monthlyGross > 0 ? ((monthlyIncomeTax + monthlyLocalTax) / monthlyGross) * 100 : 0,
      pensionCapApplied: monthlyBase > PAYROLL.pension.maxBase,
      healthCapApplied: monthlyBase * PAYROLL.health.employeeRate > PAYROLL.health.maxPremium,
      nonTaxableOverMeal: monthlyNonTaxable > PAYROLL.nonTaxableMealMonthly
    };
  }

  /* =========================================================
     9) 대출 이자 · 상환 방식 비교
     ---------------------------------------------------------
     세 가지 상환 방식을 같은 조건에서 회차별로 계산합니다.
       · 원리금균등 : 매월 원금+이자가 같은 금액
                      월 상환금 = P × i ÷ (1 − (1+i)^−n)
       · 원금균등   : 매월 원금을 똑같이(P/n) 갚고, 이자는 남은 잔액에 부과
       · 만기일시   : 만기까지 이자만 내고 원금은 마지막 회차에 일시 상환
     - i = 연이자율 ÷ 12 ÷ 100 (월 이자율), 이자는 그 달 초 잔액에 단리로 부과
     - 회차마다 원 단위로 반올림하고, 마지막 회차에서 남은 잔액을 정리합니다.
       (은행 분할상환 표와 같은 방식. 반올림 차이는 마지막 회차에서 흡수)
     ========================================================= */
  var LOAN_METHODS = {
    equalPayment: {
      key: 'equalPayment',
      label: '원리금균등',
      shortLabel: '원리금균등',
      desc: '매월 원금+이자를 합쳐 같은 금액을 갚습니다.'
    },
    equalPrincipal: {
      key: 'equalPrincipal',
      label: '원금균등',
      shortLabel: '원금균등',
      desc: '매월 원금을 똑같이 나눠 갚고, 이자는 남은 원금에만 붙습니다.'
    },
    interestOnly: {
      key: 'interestOnly',
      label: '만기일시',
      shortLabel: '만기일시',
      desc: '만기까지 이자만 내고 원금은 마지막에 한 번에 갚습니다.'
    }
  };

  var LOAN_METHOD_KEYS = ['equalPayment', 'equalPrincipal', 'interestOnly'];

  var LOAN_LIMITS = {
    maxMonths: 600,          // 50년
    maxRatePct: 30,
    maxPrincipal: 1000000000000  // 1조 원
  };

  function loanMethodOf(key) {
    return LOAN_METHODS[key] || LOAN_METHODS.equalPayment;
  }

  /** 기간 입력을 개월 수로 변환 (unit: 'month' | 'year') */
  function loanTermMonths(value, unit) {
    var v = nonNeg(value);
    var months = unit === 'year' ? Math.round(v * 12) : Math.round(v);
    if (!isFinite(months) || months < 1) months = 1;
    if (months > LOAN_LIMITS.maxMonths) months = LOAN_LIMITS.maxMonths;
    return months;
  }

  /**
   * 한 가지 상환 방식의 회차별 상환 스케줄과 합계
   * @param {Object} input
   *   principal  대출 원금(원)
   *   ratePct    연 이자율(%)
   *   months     대출 기간(개월)
   *   method     'equalPayment' | 'equalPrincipal' | 'interestOnly'
   */
  function loanPlan(input) {
    input = input || {};
    var method = loanMethodOf(input.method);
    var principal = nonNeg(input.principal);
    if (principal > LOAN_LIMITS.maxPrincipal) principal = LOAN_LIMITS.maxPrincipal;
    principal = won(principal);
    var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), LOAN_LIMITS.maxRatePct));
    var months = Math.round(nonNeg(input.months));
    if (months < 1) months = 1;
    if (months > LOAN_LIMITS.maxMonths) months = LOAN_LIMITS.maxMonths;

    var i = ratePct / 12 / 100;
    var balance = principal;
    var rows = [];
    var totalInterest = 0;
    var totalPayment = 0;
    var totalPrincipalPaid = 0;
    var fixedPayment = 0;
    var equalPrincipalPart = Math.floor(principal / months);

    if (method.key === 'equalPayment') {
      if (principal > 0) {
        fixedPayment = i > 0
          ? won(principal * i / (1 - Math.pow(1 + i, -months)))
          : won(principal / months);
      }
    }

    for (var m = 1; m <= months; m++) {
      var interest = won(balance * i);
      var principalPart;
      var payment;

      if (method.key === 'equalPayment') {
        if (m === months) {
          principalPart = balance;
        } else {
          principalPart = fixedPayment - interest;
          if (principalPart < 0) principalPart = 0;
          if (principalPart > balance) principalPart = balance;
        }
      } else if (method.key === 'equalPrincipal') {
        principalPart = m === months ? balance : Math.min(balance, equalPrincipalPart);
      } else {
        principalPart = m === months ? balance : 0;
      }

      payment = principalPart + interest;
      balance -= principalPart;
      totalInterest += interest;
      totalPrincipalPaid += principalPart;
      totalPayment += payment;

      rows.push({
        period: m,
        payment: won(payment),
        principal: won(principalPart),
        interest: won(interest),
        balance: won(balance)
      });
    }

    /* 연도별 요약 */
    var years = Math.ceil(months / 12);
    var yearly = [];
    for (var y = 1; y <= years; y++) {
      var from = (y - 1) * 12;
      var to = Math.min(y * 12, months);
      var yPayment = 0, yInterest = 0, yPrincipal = 0;
      for (var k = from; k < to; k++) {
        yPayment += rows[k].payment;
        yInterest += rows[k].interest;
        yPrincipal += rows[k].principal;
      }
      yearly.push({
        year: y,
        fromPeriod: from + 1,
        toPeriod: to,
        payment: won(yPayment),
        principal: won(yPrincipal),
        interest: won(yInterest),
        balance: rows[to - 1].balance
      });
    }

    var firstPayment = rows.length ? rows[0].payment : 0;
    var lastPayment = rows.length ? rows[rows.length - 1].payment : 0;
    var peakPayment = 0;
    for (var p = 0; p < rows.length; p++) {
      if (rows[p].payment > peakPayment) peakPayment = rows[p].payment;
    }

    return {
      valid: principal > 0,
      method: method.key,
      methodLabel: method.label,
      methodDesc: method.desc,
      principal: principal,
      ratePct: ratePct,
      months: months,
      years: years,
      monthlyRatePct: i * 100,
      fixedPayment: method.key === 'equalPayment' ? fixedPayment : null,
      firstPayment: won(firstPayment),
      lastPayment: won(lastPayment),
      peakPayment: won(peakPayment || firstPayment),
      avgPayment: months > 0 ? won(totalPayment / months) : 0,
      totalInterest: won(totalInterest),
      totalPrincipal: won(totalPrincipalPaid),
      totalPayment: won(totalPayment),
      interestRatioPct: totalPayment > 0 ? (totalInterest / totalPayment) * 100 : 0,
      rows: rows,
      yearly: yearly
    };
  }

  /**
   * 같은 조건에서 세 가지 상환 방식을 한 번에 계산해 비교
   * @param {Object} input { principal, ratePct, months } — months 대신 years 도 허용
   */
  function compareLoan(input) {
    input = input || {};
    var months = input.months != null && input.months !== ''
      ? Math.round(nonNeg(input.months))
      : loanTermMonths(input.years, 'year');
    if (!months || months < 1) months = 1;
    if (months > LOAN_LIMITS.maxMonths) months = LOAN_LIMITS.maxMonths;

    var base = {
      principal: nonNeg(input.principal),
      ratePct: Math.max(0, Math.min(toNum(input.ratePct, 0), LOAN_LIMITS.maxRatePct)),
      months: months
    };

    var plans = {};
    var cheapest = null;
    var priciest = null;
    var firstMin = null;
    var firstMax = null;
    for (var idx = 0; idx < LOAN_METHOD_KEYS.length; idx++) {
      var key = LOAN_METHOD_KEYS[idx];
      var opt = { principal: base.principal, ratePct: base.ratePct, months: base.months, method: key };
      var plan = loanPlan(opt);
      plans[key] = plan;
      if (cheapest === null || plan.totalInterest < plans[cheapest].totalInterest) cheapest = key;
      if (priciest === null || plan.totalInterest > plans[priciest].totalInterest) priciest = key;
      if (firstMin === null || plan.firstPayment < firstMin) firstMin = plan.firstPayment;
      if (firstMax === null || plan.firstPayment > firstMax) firstMax = plan.firstPayment;
    }

    var warnings = [];
    if (base.principal <= 0) warnings.push('대출 원금을 입력하면 상환액과 이자가 계산됩니다.');
    if (base.ratePct === 0) warnings.push('연 이자율이 0%입니다. 어느 방식이든 이자는 0원이고, 월 상환액만 달라집니다.');
    if (base.principal > 0 && base.months < 12) warnings.push('기간이 1년 미만입니다. 실제 상품은 최소 기간이 정해져 있는 경우가 많으니 약정 조건을 확인하세요.');
    if (base.principal > 0 && base.ratePct > 0 && plans.equalPayment.firstPayment <= plans.equalPayment.rows[0].interest) {
      warnings.push('원금보다 이자가 큰 조건이라 원리금균등 상환액으로는 원금이 거의 줄지 않습니다. 기간과 금리를 확인하세요.');
    }

    return {
      valid: base.principal > 0,
      principal: won(base.principal),
      ratePct: base.ratePct,
      months: base.months,
      years: Math.ceil(base.months / 12),
      monthlyRatePct: base.ratePct / 12,
      plans: plans,
      cheapest: cheapest,
      priciest: priciest,
      interestSpread: plans[priciest].totalInterest - plans[cheapest].totalInterest,
      paymentSpread: firstMax - firstMin,
      warnings: warnings
    };
  }

  /* =========================================================
     10) 예·적금 이자 (단리·월복리·세후 만기 수령액)
     ---------------------------------------------------------
     - 정기예금(거치식) : 원금을 만기까지 한 번 넣어 둡니다.
     - 정기적금(적립식) : 매월 같은 금액을 초에 납입합니다.
     - 단리   : 각 납입금에 예치 개월 수만큼 단순 이자만 붙습니다.
         · 예금 이자 = 원금 × 연이율 × 개월 ÷ 12
         · 적금 이자 = 월납입액 × (연이율 ÷ 12) × n(n+1) ÷ 2
     - 월복리 : 매월 이자가 원금에 합쳐져 다음 달 이자의 기준이 됩니다.
         · 예금 = 원금 × ((1+i)^n − 1)
         · 적금 = 월납입액 × ((1+i)^n − 1) ÷ i × (1+i)
       (i = 연이율 ÷ 12 ÷ 100, 매월 초 납입·만기 일시 지급 가정)
     - 세금은 이자에만 부과하고, 원 단위 미만은 버립니다.
       · 일반과세 15.4% = 소득세 14% + 지방소득세 1.4%
       · 세금우대 9.5%  = 소득세 9% + 농어촌특별세 0.5% (조특법 §89, 지방소득세 없음)
       · 비과세 0%      = 비과세종합저축 등 (조특법 §88의2)
       · 농특세만 1.4%  = 조합 예탁금 등 농어촌특별세만 부과
     ========================================================= */
  var SAVINGS_TYPES = {
    deposit: {
      key: 'deposit',
      label: '정기예금',
      shortLabel: '예금',
      amountLabel: '예치 원금',
      desc: '목돈을 만기까지 한 번에 맡기는 거치식 상품입니다.'
    },
    installment: {
      key: 'installment',
      label: '정기적금',
      shortLabel: '적금',
      amountLabel: '월 납입액',
      desc: '매월 같은 금액을 넣는 적립식 상품입니다.'
    }
  };

  var SAVINGS_METHODS = {
    simple: { key: 'simple', label: '단리', desc: '원금에만 이자가 붙습니다. 시중은행 정기예·적금의 기본 방식입니다.' },
    compound: { key: 'compound', label: '월복리', desc: '매월 붙은 이자가 원금에 합쳐져 다시 이자를 낳습니다.' }
  };

  var SAVINGS_METHOD_KEYS = ['simple', 'compound'];

  var SAVINGS_TAX_TYPES = {
    general: {
      key: 'general',
      label: '일반과세',
      ratePct: 15.4,
      parts: [{ name: '소득세', pct: 14 }, { name: '지방소득세', pct: 1.4 }],
      desc: '이자소득세 14% + 지방소득세 1.4%. 대부분의 은행 예·적금에 적용됩니다.'
    },
    preferential: {
      key: 'preferential',
      label: '세금우대',
      ratePct: 9.5,
      parts: [{ name: '소득세', pct: 9 }, { name: '농어촌특별세', pct: 0.5 }],
      desc: '소득세 9% + 농어촌특별세 0.5%(조특법 §89). 지방소득세는 부과하지 않습니다. 2014년 말 이후 신규 가입은 없고, 조합 예탁금 등 저율과세 상품에 준용됩니다.'
    },
    exempt: {
      key: 'exempt',
      label: '비과세',
      ratePct: 0,
      parts: [],
      desc: '비과세종합저축 등 이자 전액이 비과세되는 상품입니다(조특법 §88의2).'
    },
    farmTax: {
      key: 'farmTax',
      label: '농특세만',
      ratePct: 1.4,
      parts: [{ name: '농어촌특별세', pct: 1.4 }],
      desc: '소득세 대신 농어촌특별세 1.4%만 부과되는 조합 예탁금 등에 해당합니다.'
    }
  };

  var SAVINGS_TAX_KEYS = ['general', 'preferential', 'exempt', 'farmTax'];

  var SAVINGS_LIMITS = {
    maxMonths: 600,          // 50년
    maxRatePct: 20,
    maxAmount: 1000000000000  // 1조 원
  };

  function savingsTypeOf(key) {
    return SAVINGS_TYPES[key] || SAVINGS_TYPES.deposit;
  }

  function savingsMethodOf(key) {
    return SAVINGS_METHODS[key] || SAVINGS_METHODS.simple;
  }

  function savingsTaxOf(key) {
    return SAVINGS_TAX_TYPES[key] || SAVINGS_TAX_TYPES.general;
  }

  /** 이자(원)에 대한 세금 — 세목별로 원 단위 미만 버림 */
  function savingsTaxParts(grossInterest, taxKey) {
    var tax = savingsTaxOf(taxKey);
    var parts = [];
    var total = 0;
    for (var k = 0; k < tax.parts.length; k++) {
      var p = tax.parts[k];
      var amount = Math.floor(nonNeg(grossInterest) * p.pct / 100);
      parts.push({ name: p.name, pct: p.pct, amount: amount });
      total += amount;
    }
    return { key: tax.key, label: tax.label, ratePct: tax.ratePct, parts: parts, total: total };
  }

  /**
   * 한 가지 조건의 월별 잔액·이자 추이와 합계
   * @param {Object} input
   *   type    'deposit' | 'installment'
   *   amount  예금 원금 또는 월 납입액(원)
   *   ratePct 연 이자율(%)
   *   months  가입 기간(개월)
   *   method  'simple' | 'compound'
   *   taxKey  'general' | 'preferential' | 'exempt' | 'farmTax'
   */
  function savingsPlan(input) {
    input = input || {};
    var type = savingsTypeOf(input.type);
    var method = savingsMethodOf(input.method);
    var taxKey = savingsTaxOf(input.taxKey);

    var amount = nonNeg(input.amount);
    if (amount > SAVINGS_LIMITS.maxAmount) amount = SAVINGS_LIMITS.maxAmount;
    amount = won(amount);
    var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), SAVINGS_LIMITS.maxRatePct));
    var months = Math.round(nonNeg(input.months));
    if (months < 1) months = 1;
    if (months > SAVINGS_LIMITS.maxMonths) months = SAVINGS_LIMITS.maxMonths;

    var i = ratePct / 12 / 100;
    var balance = 0;
    var principalCum = 0;
    var interestCum = 0;
    var rows = [];
    var principalSum = 0;   // 월별 기초 원금 합 (평균 잔액 계산용)

    for (var m = 1; m <= months; m++) {
      var deposit = 0;
      if (type.key === 'installment') deposit = amount;
      else if (m === 1) deposit = amount;

      var monthInterest;
      if (method.key === 'compound') {
        var base = balance + deposit;
        monthInterest = base * i;
        balance = base + monthInterest;
      } else {
        principalCum += deposit;
        monthInterest = principalCum * i;
        balance = principalCum + interestCum + monthInterest;
      }
      if (method.key === 'compound') principalCum += deposit;
      interestCum += monthInterest;
      principalSum += principalCum;

      rows.push({
        month: m,
        deposit: deposit,
        principal: principalCum,
        interest: monthInterest,
        interestCum: interestCum,
        balance: balance
      });
    }

    var principalTotal = type.key === 'installment' ? amount * months : amount;
    var grossInterest = won(interestCum);
    var taxInfo = savingsTaxParts(grossInterest, taxKey.key);
    var netInterest = grossInterest - taxInfo.total;
    var netMaturity = principalTotal + netInterest;
    var avgPrincipal = months > 0 ? principalSum / months : 0;
    var effectiveAnnualPct = (avgPrincipal > 0 && months > 0)
      ? netInterest / avgPrincipal / (months / 12) * 100
      : 0;

    /* 연도별 요약 */
    var years = Math.ceil(months / 12);
    var yearly = [];
    for (var y = 1; y <= years; y++) {
      var from = (y - 1) * 12;
      var to = Math.min(y * 12, months);
      var yDeposit = 0, yInterest = 0;
      for (var k = from; k < to; k++) {
        yDeposit += rows[k].deposit;
        yInterest += rows[k].interest;
      }
      yearly.push({
        year: y,
        fromMonth: from + 1,
        toMonth: to,
        deposit: won(yDeposit),
        principal: rows[to - 1].principal,
        interest: won(yInterest),
        interestCum: won(rows[to - 1].interestCum),
        balance: won(rows[to - 1].balance)
      });
    }

    return {
      valid: amount > 0,
      type: type.key,
      typeLabel: type.label,
      amount: amount,
      amountLabel: type.amountLabel,
      ratePct: ratePct,
      months: months,
      years: years,
      method: method.key,
      methodLabel: method.label,
      methodDesc: method.desc,
      taxKey: taxKey.key,
      taxLabel: taxKey.label,
      taxRatePct: taxKey.ratePct,
      taxDesc: taxKey.desc,
      taxParts: taxInfo.parts,
      principalTotal: won(principalTotal),
      grossInterest: grossInterest,
      tax: taxInfo.total,
      netInterest: netInterest,
      netMaturity: won(netMaturity),
      avgPrincipal: won(avgPrincipal),
      effectiveAnnualPct: effectiveAnnualPct,
      rows: rows,
      yearly: yearly
    };
  }

  /** 같은 조건에서 단리·월복리와 과세 4종을 함께 비교 */
  function savingsCalc(input) {
    input = input || {};
    var type = savingsTypeOf(input.type);
    var taxKey = savingsTaxOf(input.taxKey);
    var base = {
      type: type.key,
      amount: nonNeg(input.amount),
      ratePct: Math.max(0, Math.min(toNum(input.ratePct, 0), SAVINGS_LIMITS.maxRatePct)),
      months: Math.round(nonNeg(input.months)),
      method: input.method,
      taxKey: taxKey.key
    };

    var plan = savingsPlan(base);

    var methods = {};
    for (var k = 0; k < SAVINGS_METHOD_KEYS.length; k++) {
      var mk = SAVINGS_METHOD_KEYS[k];
      methods[mk] = savingsPlan({
        type: base.type, amount: base.amount, ratePct: base.ratePct,
        months: base.months, method: mk, taxKey: base.taxKey
      });
    }

    /* 과세 방식 4종 비교 — 이자 규모는 단리/월복리 중 선택한 방식 기준 */
    var taxes = [];
    var taxMap = {};
    for (var t = 0; t < SAVINGS_TAX_KEYS.length; t++) {
      var tk = SAVINGS_TAX_KEYS[t];
      var info = savingsTaxParts(plan.grossInterest, tk);
      var net = plan.grossInterest - info.total;
      var row = {
        key: tk,
        label: info.label,
        ratePct: info.ratePct,
        parts: info.parts,
        tax: info.total,
        netInterest: net,
        netMaturity: plan.principalTotal + net
      };
      taxes.push(row);
      taxMap[tk] = row;
    }

    var warnings = [];
    if (base.amount <= 0) {
      warnings.push(type.key === 'installment' ? '월 납입액을 입력하면 만기 수령액이 계산됩니다.' : '예치 원금을 입력하면 만기 수령액이 계산됩니다.');
    }
    if (base.amount > 0 && base.ratePct === 0) {
      warnings.push('연 이자율이 0%입니다. 이자와 세금이 모두 0원으로 계산됩니다.');
    }
    if (base.amount > 0 && base.ratePct > 10) {
      warnings.push('연 ' + base.ratePct + '%는 실제 예·적금 상품에서는 보기 드문 금리입니다. 입력값을 확인하세요.');
    }

    return {
      valid: plan.valid,
      type: plan.type,
      typeLabel: plan.typeLabel,
      amountLabel: plan.amountLabel,
      amount: plan.amount,
      ratePct: plan.ratePct,
      months: plan.months,
      years: plan.years,
      method: plan.method,
      methodLabel: plan.methodLabel,
      taxKey: plan.taxKey,
      taxLabel: plan.taxLabel,
      plan: plan,
      methods: methods,
      methodSpread: methods.compound.netMaturity - methods.simple.netMaturity,
      taxes: taxes,
      tax: taxMap[plan.taxKey] || taxes[0],
      generalTax: taxMap.general,
      exemptTax: taxMap.exempt,
      taxSavingVsGeneral: taxMap.general.tax - (taxMap[plan.taxKey] || taxes[0]).tax,
      warnings: warnings
    };
  }

  /* ---------- 연금저축·IRP 세액공제 & 복리 수령 ---------- */
  var PENSION_LIMITS = {
    savingsLimit: 6000000,        // 연금저축 단독 세액공제 한도(연)
    combinedLimit: 9000000,       // 연금저축 + IRP 합산 세액공제 한도(연)
    annualLimit: 18000000,        // 연금계좌 연 납입한도(DC·IRP 자기부담금 포함)
    salaryThreshold: 55000000,    // 총급여 5,500만 원 기준(종합소득금액 4,500만 원)
    pensionIncomeThreshold: 15000000, // 사적연금 저율 분리과세 한도(연)
    maxAge: 100,
    minPayoutAge: 55,
    maxReturnPct: 20,
    maxPayoutYears: 50
  };

  var PENSION_CREDIT = {
    low: {
      key: 'low',
      salaryMax: 55000000,
      ratePct: 16.5,
      incomePct: 15,
      localPct: 1.5,
      label: '총급여 5,500만 원 이하 · 16.5%'
    },
    high: {
      key: 'high',
      salaryMax: Infinity,
      ratePct: 13.2,
      incomePct: 12,
      localPct: 1.2,
      label: '총급여 5,500만 원 초과 · 13.2%'
    }
  };

  /* 연금소득세 — 나이별 3.3~5.5%, 만 55세 미만은 연금 외 수령(기타소득세 16.5%) */
  var PENSION_PAYOUT_TAX = [
    { key: 'over80', minAge: 80, ratePct: 3.3, incomePct: 3, localPct: 0.3, label: '80세 이상 · 3.3%' },
    { key: '70s', minAge: 70, ratePct: 4.4, incomePct: 4, localPct: 0.4, label: '70~79세 · 4.4%' },
    { key: '55to69', minAge: 55, ratePct: 5.5, incomePct: 5, localPct: 0.5, label: '55~69세 · 5.5%' },
    { key: 'under55', minAge: 0, ratePct: 16.5, incomePct: 15, localPct: 1.5, label: '55세 미만 · 16.5% (연금 외 수령)' }
  ];

  function pensionBracketOf(salary) {
    return nonNeg(salary) > PENSION_LIMITS.salaryThreshold ? PENSION_CREDIT.high : PENSION_CREDIT.low;
  }

  function pensionPayoutTaxOf(age) {
    var a = toNum(age, PENSION_LIMITS.minPayoutAge);
    for (var i = 0; i < PENSION_PAYOUT_TAX.length; i++) {
      if (a >= PENSION_PAYOUT_TAX[i].minAge) return PENSION_PAYOUT_TAX[i];
    }
    return PENSION_PAYOUT_TAX[PENSION_PAYOUT_TAX.length - 1];
  }

  /**
   * 연금계좌 세액공제 — 연금저축 600만 원, 연금저축+IRP 합산 900만 원
   *   납입액 × 공제율(16.5% 또는 13.2%)을 소득세·지방소득세로 나눠 계산합니다.
   */
  function pensionCredit(savings, irp, salary) {
    var s = Math.min(won(nonNeg(savings)), PENSION_LIMITS.annualLimit);
    var i = Math.min(won(nonNeg(irp)), PENSION_LIMITS.annualLimit);
    var bracket = pensionBracketOf(salary);

    var savingsEligible = Math.min(s, PENSION_LIMITS.savingsLimit);
    var irpEligible = Math.min(i, PENSION_LIMITS.combinedLimit - savingsEligible);
    var eligible = savingsEligible + irpEligible;

    var incomeTax = Math.floor(eligible * bracket.incomePct / 100);
    var localTax = Math.floor(incomeTax * 0.1);
    var total = incomeTax + localTax;
    var contribution = s + i;

    return {
      bracket: bracket,
      savings: s,
      irp: i,
      contribution: contribution,
      savingsEligible: savingsEligible,
      irpEligible: irpEligible,
      eligible: eligible,
      savingsUnused: Math.max(0, s - savingsEligible),
      irpUnused: Math.max(0, i - irpEligible),
      excess: Math.max(0, contribution - eligible),
      incomeTax: incomeTax,
      localTax: localTax,
      total: total,
      effectivePct: contribution > 0 ? (total / contribution * 100) : 0
    };
  }

  /**
   * 연금저축·IRP 계산 — 세액공제 + 은퇴까지 복리 적립 + 수령 시 연금소득세
   * @param {Object} input
   *   salary      총급여(원) — 5,500만 원 초과면 13.2%
   *   savings     연금저축 연 납입액(원)
   *   irp         IRP·퇴직연금 연 납입액(원)
   *   age         현재 나이
   *   retireAge   은퇴(연금 개시) 나이
   *   ratePct     예상 연 수익률(%)
   *   payoutYears 수령 기간(년)
   */
  function pensionCalc(input) {
    input = input || {};

    var credit = pensionCredit(input.savings, input.irp, input.salary);
    var age = Math.round(Math.max(0, Math.min(toNum(input.age, 35), PENSION_LIMITS.maxAge)));
    var retireAge = Math.round(Math.max(0, Math.min(toNum(input.retireAge, 60), PENSION_LIMITS.maxAge)));
    var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), PENSION_LIMITS.maxReturnPct));
    var payoutYears = Math.round(nonNeg(input.payoutYears));
    if (payoutYears < 1) payoutYears = 1;
    if (payoutYears > PENSION_LIMITS.maxPayoutYears) payoutYears = PENSION_LIMITS.maxPayoutYears;

    var years = retireAge - age;
    if (years < 0) years = 0;

    var annual = credit.contribution;
    var r = ratePct / 100;

    /* 매년 말 납입, 연 복리 */
    function fvAt(y) {
      if (y <= 0) return 0;
      if (r > 0) return annual * (Math.pow(1 + r, y) - 1) / r;
      return annual * y;
    }

    var contributed = annual * years;
    var futureValue = won(fvAt(years));
    var growth = futureValue - contributed;

    var rows = [];
    for (var y = 0; y <= years; y++) {
      var bal = won(fvAt(y));
      var paid = won(annual * y);
      rows.push({ year: y, age: age + y, contributed: paid, balance: bal, growth: bal - paid });
    }

    var payoutMonths = payoutYears * 12;
    var monthlyGross = futureValue > 0 ? Math.floor(futureValue / payoutMonths) : 0;
    var annualPension = monthlyGross * 12;
    var overLowLimit = annualPension > PENSION_LIMITS.pensionIncomeThreshold;

    /* 연 1,500만 원을 넘으면 3.3~5.5% 저율 대신 16.5% 분리과세(또는 종합과세)가 적용됩니다. */
    var ageTax = pensionPayoutTaxOf(retireAge);
    var payoutTax = ageTax;
    if (ageTax.key !== 'under55' && overLowLimit) {
      payoutTax = {
        key: 'overLimit',
        ratePct: 16.5,
        incomePct: 15,
        localPct: 1.5,
        label: '1,500만 원 초과 · 16.5% 분리과세(또는 종합과세)'
      };
    }

    var monthlyTax = Math.floor(monthlyGross * payoutTax.ratePct / 100);
    var monthlyNet = monthlyGross - monthlyTax;
    var totalGross = monthlyGross * payoutMonths;
    var totalTax = monthlyTax * payoutMonths;
    var totalNet = totalGross - totalTax;

    /* 나이대별 연금소득세 비교(저율 3종 + 16.5% 분리과세) */
    var payoutOptions = [];
    for (var p = PENSION_PAYOUT_TAX.length - 2; p >= 0; p--) {
      var opt = PENSION_PAYOUT_TAX[p];
      var oTax = Math.floor(monthlyGross * opt.ratePct / 100);
      payoutOptions.push({
        key: opt.key,
        label: opt.label,
        ratePct: opt.ratePct,
        monthlyTax: oTax,
        monthlyNet: monthlyGross - oTax,
        totalTax: oTax * payoutMonths,
        totalNet: totalGross - oTax * payoutMonths
      });
    }
    payoutOptions.push({
      key: overLowLimit ? 'overLimit' : 'under55',
      label: overLowLimit ? '1,500만 원 초과 · 16.5% 분리과세' : '55세 미만 · 16.5%(연금 외 수령)',
      ratePct: 16.5,
      monthlyTax: Math.floor(monthlyGross * 16.5 / 100),
      monthlyNet: monthlyGross - Math.floor(monthlyGross * 16.5 / 100),
      totalTax: Math.floor(monthlyGross * 16.5 / 100) * payoutMonths,
      totalNet: totalGross - Math.floor(monthlyGross * 16.5 / 100) * payoutMonths
    });

    /* 같은 공제 대상액을 반대 구간에서 받았다면 */
    var otherBracket = credit.bracket.key === 'low' ? PENSION_CREDIT.high : PENSION_CREDIT.low;
    var otherIncome = Math.floor(credit.eligible * otherBracket.incomePct / 100);
    var otherLocal = Math.floor(otherIncome * 0.1);
    var otherTotal = otherIncome + otherLocal;

    var warnings = [];
    if (credit.contribution <= 0) {
      warnings.push('연금저축·IRP 납입액을 입력하면 세액공제액과 적립금이 계산됩니다.');
    }
    if (credit.savingsUnused > 0) {
      warnings.push('연금저축은 단독으로 연 600만 원까지만 세액공제됩니다. 600만 원을 넘긴 ' + comma(credit.savingsUnused) + '원은 공제 대상이 아닙니다.');
    }
    if (credit.irpUnused > 0) {
      warnings.push('연금저축과 IRP를 합친 공제 한도(900만 원)를 넘은 ' + comma(credit.irpUnused) + '원은 올해 세액공제 대상이 아닙니다. 계좌에 그대로 두면 과세이연 혜택은 유지됩니다.');
    }
    if (years < 1) {
      warnings.push('은퇴 나이는 현재 나이보다 커야 적립금을 계산할 수 있습니다.');
    }
    if (retireAge < PENSION_LIMITS.minPayoutAge) {
      warnings.push('만 55세 이전에는 연금으로 받을 수 없어, 연금 외 수령으로 보고 기타소득세 16.5%를 적용했습니다.');
    }
    if (overLowLimit) {
      warnings.push('연 수령액 ' + comma(annualPension) + '원이 1,500만 원을 넘어, 3.3~5.5% 저율 분리과세 대신 종합과세 또는 16.5% 분리과세를 선택해야 합니다.');
    }
    if (ratePct > 10) {
      warnings.push('연 ' + ratePct + '%는 장기 평균 수익률로 보기 어려운 값입니다. 입력값을 확인하세요.');
    }
    if (nonNeg(input.salary) <= 0) {
      warnings.push('총급여를 입력하면 16.5%·13.2% 구간이 자동으로 정해집니다. 지금은 5,500만 원 이하(16.5%)로 계산했습니다.');
    }

    return {
      valid: credit.contribution > 0 && years >= 1,
      age: age,
      retireAge: retireAge,
      years: years,
      ratePct: ratePct,
      payoutYears: payoutYears,
      payoutMonths: payoutMonths,
      credit: credit,
      savingsEligible: credit.savingsEligible,
      irpEligible: credit.irpEligible,
      eligible: credit.eligible,
      contribution: credit.contribution,
      excess: credit.excess,
      creditRatePct: credit.bracket.ratePct,
      creditLabel: credit.bracket.label,
      creditTotal: credit.total,
      creditIncomeTax: credit.incomeTax,
      creditLocalTax: credit.localTax,
      effectiveCreditPct: credit.effectivePct,
      otherBracketLabel: otherBracket.label,
      otherBracketRatePct: otherBracket.ratePct,
      otherBracketTotal: otherTotal,
      bracketDiff: credit.total - otherTotal,
      annualContribution: annual,
      contributedTotal: won(contributed),
      futureValue: futureValue,
      growth: growth,
      rows: rows,
      payoutTaxKey: payoutTax.key,
      payoutTaxLabel: payoutTax.label,
      payoutTaxRatePct: payoutTax.ratePct,
      ageTaxLabel: ageTax.label,
      ageTaxRatePct: ageTax.ratePct,
      monthlyGross: monthlyGross,
      monthlyTax: monthlyTax,
      monthlyNet: monthlyNet,
      totalGross: totalGross,
      totalTax: totalTax,
      totalNet: totalNet,
      annualPension: annualPension,
      overLowLimit: overLowLimit,
      pensionIncomeThreshold: PENSION_LIMITS.pensionIncomeThreshold,
      payoutOptions: payoutOptions,
      warnings: warnings
    };
  }

  /* ---------- 2026년 귀속 연말정산: 신용카드 등 소득공제 ---------- */
  var CARD_DEDUCTION = {
    creditRatePct: 15,
    debitRatePct: 30,
    cultureRatePct: 30,
    marketRatePct: 40,
    transitRatePct: 40,
    thresholdPct: 25,
    cultureSalaryLimit: 70000000,
    /* 2026년 사용분부터 자녀 수에 따라 기본 한도가 늘어납니다(조특법 §126의2). */
    baseLimitLow: [3000000, 3500000, 4000000],   // 총급여 7,000만 원 이하: 자녀 0·1·2명 이상
    baseLimitHigh: [2500000, 2750000, 3000000],  // 총급여 7,000만 원 초과
    extraLimitLow: 3000000,
    extraLimitHigh: 2000000
  };

  /**
   * 신용카드·체크카드·현금영수증 소득공제 (2026년 귀속)
   *   총급여의 25%(최저사용금액)를 넘는 사용액에 결제수단별 공제율을 적용하고,
   *   기본 한도를 넘으면 전통시장·대중교통·문화체육분을 추가로 공제합니다.
   */
  function cardDeductionCalc(input) {
    input = input || {};
    var salary = won(nonNeg(input.salary));
    var children = Math.round(Math.max(0, Math.min(toNum(input.children, 0), 2)));
    var credit = won(nonNeg(input.credit));
    var debit = won(nonNeg(input.debit));
    var market = won(nonNeg(input.market));
    var transit = won(nonNeg(input.transit));
    var culture = won(nonNeg(input.culture));

    var underCultureLimit = salary > 0 && salary <= CARD_DEDUCTION.cultureSalaryLimit;
    /* 총급여 7,000만 원을 넘으면 문화체육 사용분의 별도 30% 공제가 없습니다
       (결제 수단에 따라 15% 또는 30%로 계산되므로 이 계산에는 넣지 않습니다). */
    var cultureUse = underCultureLimit ? culture : 0;

    var limitIndex = children >= 2 ? 2 : children;
    var lowSalary = salary > 0 && salary <= CARD_DEDUCTION.cultureSalaryLimit;
    var baseLimit = lowSalary ? CARD_DEDUCTION.baseLimitLow[limitIndex] : CARD_DEDUCTION.baseLimitHigh[limitIndex];
    var extraCap = lowSalary ? CARD_DEDUCTION.extraLimitLow : CARD_DEDUCTION.extraLimitHigh;

    var threshold = won(salary * CARD_DEDUCTION.thresholdPct / 100);
    var totalSpent = credit + debit + cultureUse + market + transit;

    var parts = {
      credit: Math.floor(credit * CARD_DEDUCTION.creditRatePct / 100),
      debit: Math.floor(debit * CARD_DEDUCTION.debitRatePct / 100),
      culture: Math.floor(cultureUse * CARD_DEDUCTION.cultureRatePct / 100),
      market: Math.floor(market * CARD_DEDUCTION.marketRatePct / 100),
      transit: Math.floor(transit * CARD_DEDUCTION.transitRatePct / 100)
    };
    var sum = parts.credit + parts.debit + parts.culture + parts.market + parts.transit;

    /* 최저사용금액(총급여 25%)은 공제율이 낮은 신용카드 사용분부터 차감합니다(조특법 §126의2 ⑥). */
    var cut = 0;
    if (threshold <= 0) {
      cut = 0;
    } else if (threshold <= credit) {
      cut = Math.floor(threshold * CARD_DEDUCTION.creditRatePct / 100);
    } else if (threshold <= credit + debit + cultureUse) {
      cut = Math.floor(credit * CARD_DEDUCTION.creditRatePct / 100) +
        Math.floor((threshold - credit) * CARD_DEDUCTION.debitRatePct / 100);
    } else if (threshold <= totalSpent) {
      cut = Math.floor(credit * CARD_DEDUCTION.creditRatePct / 100) +
        Math.floor((debit + cultureUse) * CARD_DEDUCTION.debitRatePct / 100) +
        Math.floor((threshold - credit - debit - cultureUse) * CARD_DEDUCTION.marketRatePct / 100);
    } else {
      cut = sum;   // 사용액이 총급여의 25%를 넘지 않으면 공제 없음
    }

    var raw = Math.max(0, sum - cut);
    var baseDeduction = Math.min(raw, baseLimit);
    var excessOverLimit = Math.max(0, raw - baseLimit);
    var extraPool = parts.market + parts.transit + parts.culture;
    var extra = Math.min(excessOverLimit, extraCap, extraPool);
    var deductible = baseDeduction + extra;

    var warnings = [];
    if (salary <= 0) {
      warnings.push('총급여를 입력하면 최저사용금액(총급여의 25%)과 기본 한도가 정해집니다.');
    }
    if (salary > 0 && totalSpent < threshold) {
      warnings.push('사용액이 총급여의 25%(' + comma(threshold) + '원)에 ' + comma(threshold - totalSpent) + '원 모자라 소득공제가 0원입니다.');
    }
    if (salary > CARD_DEDUCTION.cultureSalaryLimit && culture > 0) {
      warnings.push('총급여가 7,000만 원을 넘으면 문화체육 사용분은 별도 30%로 공제되지 않습니다. 결제 수단별 금액(신용카드·체크카드)에 넣어 주세요.');
    }
    if (excessOverLimit > extra) {
      warnings.push('기본 한도를 넘은 ' + comma(excessOverLimit) + '원 가운데 ' + comma(extra) + '원만 추가공제되었습니다. 남은 ' + comma(excessOverLimit - extra) + '원은 공제되지 않습니다.');
    }

    return {
      salary: salary,
      children: children,
      credit: credit,
      debit: debit,
      market: market,
      transit: transit,
      culture: culture,
      cultureUse: cultureUse,
      underCultureLimit: underCultureLimit,
      threshold: threshold,
      totalSpent: totalSpent,
      remainingToThreshold: Math.max(0, threshold - totalSpent),
      baseLimit: baseLimit,
      extraCap: extraCap,
      parts: parts,
      cut: cut,
      raw: raw,
      baseDeduction: baseDeduction,
      excessOverLimit: excessOverLimit,
      extraPool: extraPool,
      extra: extra,
      deductible: deductible,
      effectivePct: totalSpent > 0 ? (deductible / totalSpent * 100) : 0,
      taxSaveLow: Math.round(deductible * 0.066),
      taxSaveMid: Math.round(deductible * 0.165),
      taxSaveHigh: Math.round(deductible * 0.264),
      warnings: warnings
    };
  }

  /* ---------- 2026년 귀속 연말정산: 월세 세액공제 ---------- */
  /** 월세액 세액공제 — 총급여 8,000만 원 이하, 연 1,000만 원 한도, 15%·17% */
  function rentCreditCalc(input) {
    input = input || {};
    var salary = won(nonNeg(input.salary));
    var monthlyRent = won(nonNeg(input.monthlyRent));
    var months = Math.round(nonNeg(input.months));
    if (months < 1) months = 1;
    if (months > 12) months = 12;

    var annualRent = monthlyRent * months;
    var bracket = salary <= 0 || salary > 80000000
      ? { key: 'over', rate: 0, label: '총급여 8,000만 원 초과 (해당 없음)' }
      : (salary <= 55000000
        ? { key: '5500', rate: 0.17, label: '총급여 5,500만 원 이하 (17%)' }
        : { key: '8000', rate: 0.15, label: '총급여 5,500만~8,000만 원 (15%)' });

    var creditBase = Math.min(annualRent, RENT_CREDIT_LIMIT);
    var credit = won(creditBase * bracket.rate);

    var warnings = [];
    if (salary > 80000000) {
      warnings.push('총급여가 8,000만 원을 넘으면 월세액 세액공제 대상이 아닙니다.');
    }
    if (salary <= 0) {
      warnings.push('총급여를 입력하면 17%·15% 구간이 정해집니다.');
    }
    if (annualRent > RENT_CREDIT_LIMIT) {
      warnings.push('월세액이 연 1,000만 원을 넘어, 1,000만 원까지의 월세만 공제 대상입니다(초과 ' + comma(annualRent - RENT_CREDIT_LIMIT) + '원).');
    }
    if (monthlyRent <= 0) {
      warnings.push('월세액을 입력하면 세액공제액이 계산됩니다.');
    }

    return {
      valid: monthlyRent > 0 && bracket.rate > 0,
      salary: salary,
      monthlyRent: monthlyRent,
      months: months,
      annualRent: annualRent,
      bracketKey: bracket.key,
      bracketLabel: bracket.label,
      ratePct: bracket.rate * 100,
      creditBase: won(creditBase),
      capped: annualRent > RENT_CREDIT_LIMIT,
      credit: credit,
      warnings: warnings
    };
  }

  /* =========================================================
     2026년 귀속 연말정산 — 예상 환급액 · 추가납부액 모의 계산
     ---------------------------------------------------------
     흐름: 총급여 → 근로소득공제 → 소득공제(인적·4대보험·카드)
           → 과세표준 → 산출세액 → 세액공제 → 결정세액
           → 기납부세액과 비교(환급/추가납부)
     · 모든 세액공제는 소득세 기준으로 계산하고, 지방소득세는
       결정세액(소득세)의 10%로 따로 더합니다.
       (연금계좌 16.5%·13.2%처럼 지방을 포함해 안내되는 세율은
        소득세 15%·12% + 지방 1.5%·1.2%로 나눠 적용합니다.)
     ========================================================= */
  var YEAREND = {
    year: 2026,
    basicPerPerson: 1500000,        // 기본공제 1명당 150만 원
    basicPerPersonExtra: 2000000,   // 8명 초과분 1명당 200만 원
    basicMaxCount: 8,
    maxDependents: 11,
    standardCredit: 130000,         // 표준세액공제 13만 원
    localTaxRatePct: 10,
    medicalRatePct: 15,
    medicalThresholdPct: 3,         // 총급여의 3% 초과분부터
    educationRatePct: 15,
    donationRatePct: 15,
    donationHighRatePct: 30,
    donationHighThreshold: 10000000 // 1,000만 원 초과분 30%
  };

  /** 4대 보험료(본인 부담) 소득공제 자동 추정 — 2026년 요율(PAYROLL)과 같은 기준 */
  function yearendInsuranceEstimate(gross) {
    var g = won(nonNeg(gross));
    var monthlyBase = g / 12;
    var pensionMonthly = monthlyBase > 0 ? pensionBase(monthlyBase) : 0;
    var pension = pensionMonthly * PAYROLL.pension.employeeRate * 12;
    var health = g * PAYROLL.health.employeeRate;
    if (health > PAYROLL.health.maxPremium) health = PAYROLL.health.maxPremium;
    var longTerm = health * PAYROLL.ltc.ratioOfHealth;
    var employment = g * PAYROLL.employment.employeeRate;
    var ratePct = (PAYROLL.pension.employeeRate + PAYROLL.health.employeeRate +
      PAYROLL.health.employeeRate * PAYROLL.ltc.ratioOfHealth + PAYROLL.employment.employeeRate) * 100;
    return {
      pension: won(pension),
      health: won(health),
      longTerm: won(longTerm),
      employment: won(employment),
      total: won(pension + health + longTerm + employment),
      ratePct: ratePct,
      capped: monthlyBase > PAYROLL.pension.maxBase
    };
  }

  /** 기납부 소득세 자동 추정 — 연봉 실수령액 계산기의 간이세액 구조를 그대로 사용 */
  function yearendPaidEstimate(gross, dependents, children) {
    var pay = salaryNetPay({
      annualSalary: nonNeg(gross),
      monthlyNonTaxable: 0,
      dependents: dependents,
      children: children
    });
    return won(pay.tax.monthlyIncomeTax * 12);
  }

  /**
   * 2026년 귀속 연말정산 환급·추가납부 모의 계산
   * @param {Object} input
   *   gross           총급여(비과세 제외, 원)
   *   dependents      부양가족 수(본인 포함)
   *   children        20세 이하 자녀 수
   *   paidTax         기납부 소득세(원천징수영수증)
   *   paidAuto        true면 기납부세액을 간이세액으로 추정
   *   credit/debit/market/transit/culture  카드 사용액
   *   savings/irp     연금저축·IRP 연 납입액
   *   monthlyRent/rentMonths  월세액·개월 수
   *   medical/education/donation  의료비·교육비·기부금
   *   insuranceAuto / insurance   4대 보험료 소득공제(자동/직접 입력)
   */
  function yearendSettlement(input) {
    input = input || {};
    var gross = won(nonNeg(input.gross));

    var deps = Math.round(toNum(input.dependents, 1));
    if (deps < 1) deps = 1;
    if (deps > YEAREND.maxDependents) deps = YEAREND.maxDependents;
    var children = Math.round(toNum(input.children, 0));
    if (children < 0) children = 0;
    if (children > deps - 1) children = Math.max(0, deps - 1);

    /* --- 1) 소득공제 --- */
    var earnedDeduction = earnedIncomeDeduction(gross);
    var basicCount = Math.min(deps, YEAREND.basicMaxCount);
    var personalDeduction = basicCount * YEAREND.basicPerPerson +
      Math.max(0, deps - YEAREND.basicMaxCount) * YEAREND.basicPerPersonExtra;

    var insuranceAuto = input.insuranceAuto === undefined ? true : !!input.insuranceAuto;
    var insuranceParts = yearendInsuranceEstimate(gross);
    var insurance = insuranceAuto ? insuranceParts.total : won(nonNeg(input.insurance));

    var card = cardDeductionCalc({
      salary: gross,
      children: children,
      credit: input.credit,
      debit: input.debit,
      market: input.market,
      transit: input.transit,
      culture: input.culture
    });

    var deductionTotal = earnedDeduction + personalDeduction + insurance + card.deductible;
    var taxBase = Math.max(0, gross - deductionTotal);
    var calc = incomeTaxOf(taxBase);

    /* --- 2) 세액공제 (모두 소득세 기준) --- */
    var wageCredit = wageTaxCredit(calc.tax, gross);
    var childCredit = childTaxCredit(children);
    var pension = pensionCredit(input.savings, input.irp, gross);
    var rent = rentCreditCalc({
      salary: gross,
      monthlyRent: input.monthlyRent,
      months: input.rentMonths
    });

    var medical = won(nonNeg(input.medical));
    var medicalThreshold = won(gross * YEAREND.medicalThresholdPct / 100);
    var medicalBase = Math.max(0, medical - medicalThreshold);
    var medicalCredit = Math.floor(medicalBase * YEAREND.medicalRatePct / 100);

    var education = won(nonNeg(input.education));
    var educationCredit = Math.floor(education * YEAREND.educationRatePct / 100);

    var donation = won(nonNeg(input.donation));
    var donationCredit = donation <= YEAREND.donationHighThreshold
      ? Math.floor(donation * YEAREND.donationRatePct / 100)
      : Math.floor(YEAREND.donationHighThreshold * YEAREND.donationRatePct / 100 +
        (donation - YEAREND.donationHighThreshold) * YEAREND.donationHighRatePct / 100);

    var specialCredit = medicalCredit + educationCredit + donationCredit;
    /* 특별세액공제(의료비·교육비·기부금) 합계가 13만 원보다 적으면 표준세액공제 13만 원을 대신 적용 */
    var standardCredit = specialCredit >= YEAREND.standardCredit ? 0 : YEAREND.standardCredit;

    var creditItems = [
      { key: 'wage', label: '근로소득세액공제', amount: wageCredit, note: '산출세액의 55%·30%, 총급여별 한도' },
      { key: 'child', label: '자녀세액공제', amount: childCredit, note: '자녀 ' + children + '명' },
      { key: 'pension', label: '연금계좌 세액공제', amount: pension.incomeTax, note: '공제 대상 ' + comma(pension.eligible) + '원 × ' + pension.bracket.incomePct + '%' },
      { key: 'rent', label: '월세 세액공제', amount: rent.credit, note: rent.credit > 0 ? rent.bracketLabel : (nonNeg(input.monthlyRent) > 0 ? '대상 아님' : '월세 입력 없음') },
      { key: 'medical', label: '의료비 세액공제', amount: medicalCredit, note: medical > 0 ? '총급여 3% 초과 ' + comma(medicalBase) + '원 × 15%' : '의료비 입력 없음' },
      { key: 'education', label: '교육비 세액공제', amount: educationCredit, note: education > 0 ? '공제 대상 ' + comma(education) + '원 × 15%' : '교육비 입력 없음' },
      { key: 'donation', label: '기부금 세액공제', amount: donationCredit, note: donation > 0 ? '1,000만 원 초과분 30%' : '기부금 입력 없음' },
      { key: 'standard', label: '표준세액공제', amount: standardCredit, note: '특별세액공제가 13만 원 미만일 때' }
    ];
    var creditTotal = 0;
    for (var i = 0; i < creditItems.length; i++) creditTotal += creditItems[i].amount;

    var usedCredit = Math.min(creditTotal, calc.tax);
    var unusedCredit = Math.max(0, creditTotal - calc.tax);
    var determined = Math.max(0, calc.tax - creditTotal);  // 결정세액(소득세)
    var localTax = won(determined * YEAREND.localTaxRatePct / 100);
    var determinedTotal = determined + localTax;

    /* --- 3) 기납부세액과 비교 --- */
    var paidAuto = input.paidAuto === undefined ? true : !!input.paidAuto;
    var paidEstimate = yearendPaidEstimate(gross, deps, children);
    var paidIncome = paidAuto ? paidEstimate : won(nonNeg(input.paidTax));
    var paidLocal = won(paidIncome * YEAREND.localTaxRatePct / 100);
    var paidTotal = paidIncome + paidLocal;

    var diff = paidTotal - determinedTotal;   // 양수면 환급, 음수면 추가납부
    var refund = diff > 0 ? diff : 0;
    var additional = diff < 0 ? -diff : 0;

    var deductionItems = [
      { key: 'earned', label: '근로소득공제', amount: earnedDeduction },
      { key: 'personal', label: '인적공제 (' + deps + '명)', amount: personalDeduction },
      { key: 'insurance', label: '4대 보험료' + (insuranceAuto ? ' (추정)' : ''), amount: insurance },
      { key: 'card', label: '카드 등 소득공제', amount: card.deductible }
    ];

    /* --- 4) 절세·점검 안내 --- */
    var messages = [];
    if (gross <= 0) {
      messages.push('총급여를 입력하면 예상 환급액과 추가납부액이 계산됩니다.');
    }
    if (unusedCredit > 0) {
      messages.push('세액공제 ' + comma(unusedCredit) + '원이 산출세액을 넘어 쓰이지 못했습니다. 결정세액이 0원이므로 연금저축을 더 넣어도 환급은 늘지 않습니다.');
    }
    var pensionRoom = PENSION_LIMITS.combinedLimit - pension.eligible;
    if (pensionRoom > 0 && gross > 0 && unusedCredit === 0) {
      var extraCredit = Math.floor(pensionRoom * pension.bracket.incomePct / 100);
      messages.push('연금계좌 세액공제 한도가 ' + comma(pensionRoom) + '원 남았습니다. 채우면 세금이 ' + comma(extraCredit) + '원 줄어듭니다(지방소득세 포함 시 ' + comma(won(extraCredit * 1.1)) + '원).');
    }
    if (card.remainingToThreshold > 0 && gross > 0) {
      messages.push('카드 사용액이 총급여의 25%(' + comma(card.threshold) + '원)에 ' + comma(card.remainingToThreshold) + '원 모자라 소득공제가 0원입니다. 남은 지출은 신용카드로 채우면 공제가 시작됩니다.');
    }
    if (rent.bracketKey === 'over' && nonNeg(input.monthlyRent) > 0) {
      messages.push('총급여 8,000만 원을 넘어 월세 세액공제 대상이 아닙니다. 월세는 소득공제가 아니라 세액공제라 소득이 높으면 받을 수 없습니다.');
    }
    if (medical > 0 && medicalCredit === 0) {
      messages.push('의료비가 총급여의 3%(' + comma(medicalThreshold) + '원)를 넘지 않아 세액공제가 없습니다. 3%를 넘는 금액에만 15%가 적용됩니다.');
    }
    if (additional > 0) {
      messages.push('연말정산에서 ' + comma(additional) + '원을 더 내야 합니다. 원천징수(간이세액)가 실제 공제보다 적었기 때문이니, 2월 급여에서 차감되는 금액으로 확인하세요.');
    }

    return {
      valid: gross > 0,
      year: YEAREND.year,
      gross: gross,
      dependents: deps,
      children: children,
      earnedDeduction: earnedDeduction,
      personalDeduction: personalDeduction,
      insuranceAuto: insuranceAuto,
      insurance: insurance,
      insuranceParts: insuranceParts,
      deductionItems: deductionItems,
      deductionTotal: deductionTotal,
      card: card,
      cardDeduction: card.deductible,
      taxBase: taxBase,
      calcTax: calc.tax,
      marginalRatePct: calc.ratePct,
      creditItems: creditItems,
      creditTotal: creditTotal,
      creditUsed: usedCredit,
      creditUnused: unusedCredit,
      creditDetail: {
        wage: wageCredit,
        child: childCredit,
        pension: pension.incomeTax,
        pensionLocal: pension.localTax,
        pensionEligible: pension.eligible,
        pensionBracket: pension.bracket,
        pensionExcess: pension.excess,
        rent: rent.credit,
        rentRatePct: rent.ratePct,
        rentBase: rent.creditBase,
        rentKey: rent.bracketKey,
        medical: medicalCredit,
        medicalThreshold: medicalThreshold,
        medicalBase: medicalBase,
        education: educationCredit,
        educationBase: education,
        donation: donationCredit,
        donationBase: donation,
        special: specialCredit,
        standard: standardCredit
      },
      determined: determined,
      localTax: localTax,
      determinedTotal: determinedTotal,
      paidAuto: paidAuto,
      paidEstimate: paidEstimate,
      paidIncome: paidIncome,
      paidLocal: paidLocal,
      paidTotal: paidTotal,
      netDiff: diff,
      refund: refund,
      additional: additional,
      effectiveRatePct: gross > 0 ? (determinedTotal / gross * 100) : 0,
      messages: messages
    };
  }

  /* =========================================================
     11) 주담대 DSR·스트레스 DSR 한도
     ---------------------------------------------------------
     · DSR(총부채원리금상환비율) = (기존 대출 연 원리금 + 신규 주담대 연 원리금) ÷ 연소득
       규제 한도: 은행권 40% · 2금융권(상호·저축·여전·보험) 50%
       차주단위 DSR은 총대출액이 1억 원을 초과할 때 적용
     · 스트레스 DSR — 금융위원회 「3단계 스트레스 DSR」 행정지도
       (2026년 하반기: 2026.7.1 ~ 2026.12.31 기준)
         - 수도권·규제지역 주담대: 스트레스 금리 3.0%p
         - 그 밖의 주담대(지방 비규제지역): 산출 스트레스 금리 1.5% × 50% = 0.75%p
         - 금리 유형별 반영 비율
             변동형  100%
             혼합형  고정기간 5년 미만 100 / 30% 미만 80 / 30~50% 60 / 50~70% 40 / 70% 이상 0
             주기형  고정기간 5년 미만 100 / 30% 미만 40 / 30~50% 30 / 50~70% 20 / 70% 이상 0
           (지방 비규제지역은 2단계 비율: 혼합형 60·40·20, 주기형 30·20·10)
         - 고정기간·금리변동주기 비중은 만기 대비 
         - 스트레스 금리는 한도 심사에만 쓰고 실제 이자에는 붙지 않음
     · 연간 원리금(은행업감독업무시행세칙 별표18 기준)
         - 원리금균등: 매월 상환액 × 12
         - 원금균등: 첫 12개월 실제 상환액 합계 = P × (12/n + i × (12 − 66/n))
     · 최대 한도: 스트레스 금리로 계산한 연 원리금이
       (연소득 × DSR 한도 − 기존 대출 연 원리금)에 닿는 원금
     ========================================================= */
  var DSR_REGIONS = {
    capital: { key: 'capital', label: '수도권·규제지역', stage: 3 },
    local: { key: 'local', label: '지방(비규제지역)', stage: 2 }
  };

  var DSR_RATE_TYPES = {
    variable: { key: 'variable', label: '변동금리' },
    mixed: { key: 'mixed', label: '혼합형' },
    periodic: { key: 'periodic', label: '주기형' }
  };

  var DSR_METHODS = {
    equalPayment: { key: 'equalPayment', label: '원리금균등' },
    equalPrincipal: { key: 'equalPrincipal', label: '원금균등' }
  };

  var DSR_SECTORS = {
    bank: { key: 'bank', label: '은행권', limitPct: 40 },
    nonBank: { key: 'nonBank', label: '2금융권', limitPct: 50 }
  };

  var DSR_LIMITS = {
    maxIncome: 10000000000,      // 100억 원
    maxRatePct: 30,
    minTermYears: 1,
    maxTermYears: 50,
    defaultTermYears: 30,
    fixedYearOptions: [5, 10, 15, 20, 30],
    rateDeltas: [-1.0, -0.5, 0, 0.5, 1.0]
  };

  /* 2026년 하반기(2026.7.1~12.31) 금융위원회 행정지도 기준 */
  var DSR_STRESS = {
    asOf: '2026년 하반기 (2026.7.1~12.31 시행)',
    capitalBasePct: 3.0,
    localBasePct: 1.5,
    localFactor: 0.5,
    ratios: {
      capital: {
        mixed: { lt5: 1.0, lt30: 0.8, mid: 0.6, high: 0.4, over: 0 },
        periodic: { lt5: 1.0, lt30: 0.4, mid: 0.3, high: 0.2, over: 0 }
      },
      local: {
        mixed: { lt5: 1.0, lt30: 0.6, mid: 0.4, high: 0.2, over: 0 },
        periodic: { lt5: 1.0, lt30: 0.3, mid: 0.2, high: 0.1, over: 0 }
      }
    }
  };

  function roundPct(v) {
    return Math.round((Number(v) || 0) * 1000) / 1000;
  }

  /**
   * 스트레스 금리 가산폭
   * @param {String} region    'capital' | 'local'
   * @param {String} rateType  'variable' | 'mixed' | 'periodic'
   * @param {Number} termMonths  대출 만기(개월)
   * @param {Number} fixedMonths 고정금리 기간 또는 금리변동주기(개월)
   */
  function dsrStressOf(region, rateType, termMonths, fixedMonths) {
    var reg = region === 'local' ? 'local' : 'capital';
    var type = (rateType === 'mixed' || rateType === 'periodic') ? rateType : 'variable';
    var months = Math.round(nonNeg(termMonths)) || DSR_LIMITS.defaultTermYears * 12;
    var fixed = Math.round(nonNeg(fixedMonths)) || 60;
    var base = reg === 'local'
      ? DSR_STRESS.localBasePct * DSR_STRESS.localFactor
      : DSR_STRESS.capitalBasePct;
    var ratio = 1;
    var band = 'variable';
    if (type !== 'variable') {
      var table = DSR_STRESS.ratios[reg][type];
      if (fixed < 60) {
        ratio = table.lt5;
        band = 'lt5';
      } else {
        var share = fixed / months;
        if (share >= 0.7) { ratio = table.over; band = 'over'; }
        else if (share >= 0.5) { ratio = table.high; band = 'high'; }
        else if (share >= 0.3) { ratio = table.mid; band = 'mid'; }
        else { ratio = table.lt30; band = 'lt30'; }
      }
    }
    return {
      region: reg,
      rateType: type,
      termMonths: months,
      fixedMonths: fixed,
      fixedSharePct: fixed / months * 100,
      stage: reg === 'local' ? 2 : 3,
      basePct: base,
      ratio: ratio,
      ratioPct: ratio * 100,
      addPct: roundPct(base * ratio),
      band: band
    };
  }

  /**
   * 신규 주담대의 연간 원리금 상환액 (DSR 산정 기준)
   *  - 원리금균등: 매월 상환액 × 12
   *  - 원금균등  : 첫 12개월 실제 상환액 합계 = P × (12/n + i × (12 − 66/n))
   */
  function dsrAnnualPayment(principal, ratePct, months, method) {
    var p = nonNeg(principal);
    if (p <= 0) return 0;
    var n = Math.max(12, Math.round(nonNeg(months)));
    var rate = Math.max(0, toNum(ratePct, 0));
    var i = rate / 12 / 100;
    if (method === 'equalPrincipal') {
      return p * (12 / n + i * (12 - 66 / n));
    }
    if (i <= 0) return p * 12 / n;
    var monthly = p * i / (1 - Math.pow(1 + i, -n));
    return monthly * 12;
  }

  /** 연간 원리금 예산으로 빌릴 수 있는 최대 원금 (위 공식의 역산) */
  function dsrMaxPrincipal(annualBudget, ratePct, months, method) {
    var budget = nonNeg(annualBudget);
    if (budget <= 0) return 0;
    var n = Math.max(12, Math.round(nonNeg(months)));
    var rate = Math.max(0, toNum(ratePct, 0));
    var i = rate / 12 / 100;
    if (method === 'equalPrincipal') {
      var factor = 12 / n + i * (12 - 66 / n);
      return factor > 0 ? budget / factor : 0;
    }
    if (i <= 0) return budget * n / 12;
    return budget * (1 - Math.pow(1 + i, -n)) / (12 * i);
  }

  /**
   * 주담대 DSR·스트레스 DSR 한도 계산
   * @param {Object} input
   *   income          세전 연봉(연소득, 원)
   *   existingAnnual  기존 대출의 연 원리금 상환액(원)
   *   ratePct         주담대 예상 금리(연 %)
   *   termYears       대출 만기(년) 30·40·50
   *   method          'equalPayment' | 'equalPrincipal'
   *   rateType        'variable' | 'mixed' | 'periodic'
   *   fixedYears      고정금리 기간·금리변동주기(년, 혼합·주기형)
   *   region          'capital' | 'local'
   *   sector          'bank' | 'nonBank'
   */
  function dsrLimit(input) {
    input = input || {};
    var income = won(Math.min(nonNeg(input.income), DSR_LIMITS.maxIncome));
    var existing = won(Math.min(nonNeg(input.existingAnnual), DSR_LIMITS.maxIncome));
    var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), DSR_LIMITS.maxRatePct));
    var termYears = Math.round(nonNeg(input.termYears));
    if (termYears < DSR_LIMITS.minTermYears) termYears = DSR_LIMITS.defaultTermYears;
    if (termYears > DSR_LIMITS.maxTermYears) termYears = DSR_LIMITS.maxTermYears;
    var months = termYears * 12;
    var method = input.method === 'equalPrincipal' ? 'equalPrincipal' : 'equalPayment';
    var sector = input.sector === 'nonBank' ? 'nonBank' : 'bank';
    var sectorInfo = DSR_SECTORS[sector];
    var limitPct = sectorInfo.limitPct;
    var fixedYears = Math.round(nonNeg(input.fixedYears));
    if (!fixedYears) fixedYears = 5;
    if (fixedYears > termYears) fixedYears = termYears;

    var stress = dsrStressOf(input.region, input.rateType, months, fixedYears * 12);
    var stressRatePct = roundPct(ratePct + stress.addPct);

    var annualCap = income * limitPct / 100;
    var annualBudget = Math.max(0, annualCap - existing);
    var maxLoanRaw = income > 0 ? dsrMaxPrincipal(annualBudget, stressRatePct, months, method) : 0;
    var maxLoan = Math.floor(maxLoanRaw / 10000) * 10000;

    var monthlyActual = 0;
    if (maxLoan > 0) {
      var iRate = ratePct / 12 / 100;
      if (method === 'equalPrincipal') {
        monthlyActual = maxLoan / months + maxLoan * iRate;
      } else {
        monthlyActual = iRate > 0 ? maxLoan * iRate / (1 - Math.pow(1 + iRate, -months)) : maxLoan / months;
      }
    }
    var annualActual = dsrAnnualPayment(maxLoan, ratePct, months, method);
    var annualStress = dsrAnnualPayment(maxLoan, stressRatePct, months, method);
    var generalDsrPct = income > 0 ? (existing + annualActual) / income * 100 : 0;
    var stressDsrPct = income > 0 ? (existing + annualStress) / income * 100 : 0;
    var existingDsrPct = income > 0 ? existing / income * 100 : 0;

    /* 금리 ±0.5%p·±1.0%p 변동 시 한도 */
    var comparison = [];
    for (var k = 0; k < DSR_LIMITS.rateDeltas.length; k++) {
      var delta = DSR_LIMITS.rateDeltas[k];
      var r2 = Math.max(0, roundPct(ratePct + delta));
      var sr2 = roundPct(r2 + stress.addPct);
      var raw2 = income > 0 ? dsrMaxPrincipal(annualBudget, sr2, months, method) : 0;
      var loan2 = Math.floor(raw2 / 10000) * 10000;
      comparison.push({
        deltaPct: delta,
        ratePct: r2,
        stressRatePct: sr2,
        maxLoan: loan2,
        diff: loan2 - maxLoan,
        isCurrent: delta === 0
      });
    }

    var warnings = [];
    if (income <= 0) {
      warnings.push('세전 연봉을 입력하면 DSR 한도를 계산합니다.');
    } else if (existing >= annualCap) {
      warnings.push('기존 대출의 연 원리금 상환액만으로 연소득의 ' + limitPct + '% 한도(연 ' +
        comma(Math.floor(annualCap)) + '원)를 넘습니다. 신규 주담대 한도가 0원으로 계산됩니다.');
    }

    return {
      valid: income > 0,
      income: income,
      existingAnnual: existing,
      ratePct: ratePct,
      termYears: termYears,
      termMonths: months,
      method: method,
      methodLabel: DSR_METHODS[method].label,
      sector: sector,
      sectorLabel: sectorInfo.label,
      limitPct: limitPct,
      region: stress.region,
      regionLabel: DSR_REGIONS[stress.region].label,
      rateType: stress.rateType,
      rateTypeLabel: DSR_RATE_TYPES[stress.rateType].label,
      fixedYears: fixedYears,
      fixedSharePct: stress.fixedSharePct,
      stressStage: stress.stage,
      stressBasePct: stress.basePct,
      stressRatio: stress.ratio,
      stressRatioPct: stress.ratioPct,
      stressAddPct: stress.addPct,
      stressRatePct: stressRatePct,
      annualCap: won(annualCap),
      annualBudget: won(annualBudget),
      monthlyBudget: won(annualBudget / 12),
      maxLoanRaw: won(maxLoanRaw),
      maxLoan: maxLoan,
      monthlyPayment: won(monthlyActual),
      annualPaymentActual: won(annualActual),
      annualPaymentStress: won(annualStress),
      generalDsrPct: generalDsrPct,
      stressDsrPct: stressDsrPct,
      existingDsrPct: existingDsrPct,
      comparison: comparison,
      warnings: warnings
    };
  }

  /* =========================================================
     12) 부동산 취득세 + 중개보수(복비)
     ---------------------------------------------------------
     [취득세] 2026년 지방세법·농어촌특별세법·지방세특례제한법 기준
       · 주택 유상취득 표준세율 (지방세법 제11조제1항제8호)
           6억 원 이하 1%
           6억 원 초과 9억 원 이하 (취득가액 × 2 ÷ 3억 − 3)%
             — 소수점 다섯째 자리에서 반올림해 넷째 자리까지
           9억 원 초과 3%
       · 다주택 중과 (지방세법 제13조의2)
           조정대상지역 2주택 8% · 조정대상지역 3주택 이상 12%
           비조정대상지역 3주택 8% · 비조정대상지역 4주택 이상 12%
           법인 12% (이 계산기에서는 다루지 않음)
       · 지방교육세 (지방세법 제151조제1항제1호)
           표준세율 구간: 취득세율의 10% (1% → 0.1%, 3% → 0.3%)
           중과 구간: 0.4% 고정
       · 농어촌특별세 (농어촌특별세법 제4조·제5조)
           전용 85㎡ 이하(수도권 밖 읍·면은 100㎡) 비과세
           85㎡ 초과: 표준 0.2% · 8% 중과 0.6% · 12% 중과 1.0%
           감면을 받으면 감면세액의 20%를 추가 부과
       · 생애최초 주택 구입 감면 (지방세특례제한법 제36조의3,
         2028년 12월 31일까지 취득분)
           취득당시가액 12억 원 이하, 본인·배우자 무주택, 본인 거주,
           유상거래(부담부증여 제외), 미성년자 제외
           한도 200만 원 (그 밖의 주택)
           한도 300만 원 (전용 60㎡ 이하 공동주택 중 아파트 제외·
             도시형 생활주택·다가구주택 60㎡ 이하 호 — 3억 원,
             수도권 6억 원 이하 / 인구감소지역 주택)
           감면을 받으면 중과세율 대신 1주택 표준세율을 적용하고,
           지방교육세도 같은 감면율로 함께 감면합니다.
       · 세목마다 10원 단위로 반올림해 표시합니다.
     [중개보수] 공인중개사법 시행규칙 제20조·별표 1 상한요율
       · 매매·교환: 0.6%(한도 25만) / 0.5%(한도 80만) / 0.4% /
         0.5% / 0.6% / 0.7%
       · 임대차  : 0.5%(한도 20만) / 0.4%(한도 30만) / 0.3% /
         0.4% / 0.5% / 0.6%
       · 월세 거래금액 = 보증금 + 월세 × 100,
         이 값이 5천만 원 미만이면 보증금 + 월세 × 70
       · 상한요율은 시·도 조례로 정하며 이 계산기는 시행규칙 상한을 씁니다.
       · 부가가치세: 일반과세 10% / 간이과세 4%
     ========================================================= */
  var ACQ_TAX = {
    firstTimeMaxPrice: 1200000000,   // 생애최초 감면 취득당시가액 기준
    standardMidBase: 300000000,      // 6억~9억 구간식의 기준금액(3억 원)
    standardLowPrice: 600000000,     // 1% 구간 상한
    standardHighPrice: 900000000,    // 3% 구간 시작
    eduSurchargePct: 0.4,            // 중과 구간 지방교육세율
    ruralStandardPct: 0.2,           // 85㎡ 초과 표준 농특세율
    ruralRate8Pct: 0.6,
    ruralRate12Pct: 1.0,
    reliefNormal: 2000000,           // 생애최초 감면 한도(일반)
    reliefSmall: 3000000,            // 생애최초 감면 한도(소형·인구감소지역)
    reliefRuralPct: 20               // 감면세액의 20% → 농특세
  };

  var ACQ_HOUSES = {
    one: {
      key: 'one',
      label: '1주택 · 중과 없음',
      shortLabel: '중과 없음',
      ratePct: 0,
      desc: '1주택, 일시적 2주택, 비조정대상지역 2주택은 표준세율(1~3%)입니다.'
    },
    adj2: {
      key: 'adj2',
      label: '조정대상지역 2주택',
      shortLabel: '조정 2주택',
      ratePct: 8,
      desc: '조정대상지역에서 두 번째 집을 사면 8% 중과입니다. 일시적 2주택은 표준세율입니다.'
    },
    nonAdj3: {
      key: 'nonAdj3',
      label: '비조정대상지역 3주택',
      shortLabel: '비조정 3주택',
      ratePct: 8,
      desc: '조정대상지역 밖에서 세 번째 집을 사면 8% 중과입니다.'
    },
    adj3: {
      key: 'adj3',
      label: '조정대상지역 3주택 이상',
      shortLabel: '조정 3주택 이상',
      ratePct: 12,
      desc: '조정대상지역에서 세 번째 집부터는 12% 중과입니다.'
    },
    nonAdj4: {
      key: 'nonAdj4',
      label: '비조정대상지역 4주택 이상',
      shortLabel: '비조정 4주택 이상',
      ratePct: 12,
      desc: '조정대상지역 밖에서 네 번째 집부터는 12% 중과입니다.'
    }
  };

  /**
   * 주택 유상취득 표준세율(%)
   * 6억 이하 1%, 6억~9억은 (취득가액 × 2 ÷ 3억 − 3)%, 9억 초과 3%
   */
  function standardAcqRatePct(price) {
    var p = nonNeg(price);
    if (p <= 0) return 0;
    if (p <= ACQ_TAX.standardLowPrice) return 1;
    if (p <= ACQ_TAX.standardHighPrice) {
      var r = p * 2 / ACQ_TAX.standardMidBase - 3;
      return Math.round(r * 10000) / 10000;   // 넷째 자리까지
    }
    return 3;
  }

  /**
   * 주택 취득세(취득세 + 지방교육세 + 농어촌특별세)
   * @param {Object} input
   *   price      취득가액(원)
   *   houseKey   'one' | 'adj2' | 'nonAdj3' | 'adj3' | 'nonAdj4'
   *   areaOver85 전용면적 85㎡ 초과 여부
   *   firstTime  생애최초 주택 구입 감면 대상 여부
   *   firstLimit 감면 한도(원). 생략하면 200만 원
   */
  function acquisitionTaxOf(input) {
    input = input || {};
    var price = won(nonNeg(input.price));
    var house = ACQ_HOUSES[input.houseKey] || ACQ_HOUSES.one;
    var areaOver85 = !!input.areaOver85;
    var firstTime = !!input.firstTime;
    var firstLimit = toNum(input.firstLimit, ACQ_TAX.reliefNormal);
    firstLimit = firstLimit === ACQ_TAX.reliefSmall ? ACQ_TAX.reliefSmall : ACQ_TAX.reliefNormal;

    var standardRatePct = standardAcqRatePct(price);
    var surcharge = !!house.ratePct && !firstTime;
    var ratePct = surcharge ? house.ratePct : standardRatePct;

    /* 세율을 1만분율 정수(rateUnits)로 바꿔 계산해 부동소수 오차를 없앱니다.
       2.3333% → 23333, 취득세 = 취득가액 × rateUnits ÷ 1,000,000 */
    var rateUnits = Math.round(ratePct * 10000);
    var acquisitionTax = roundTo10(price * rateUnits / 1000000);
    var eduRatePct = surcharge ? ACQ_TAX.eduSurchargePct : ratePct / 10;
    var eduUnits = surcharge ? Math.round(ACQ_TAX.eduSurchargePct * 10000) : rateUnits / 10;

    var reliefEligible = firstTime && price > 0 && price <= ACQ_TAX.firstTimeMaxPrice;
    var relief = reliefEligible ? Math.min(firstLimit, acquisitionTax) : 0;
    var taxAfterRelief = acquisitionTax - relief;
    var reliefRatio = acquisitionTax > 0 ? relief / acquisitionTax : 0;

    var educationTax = roundTo10(price * eduUnits / 1000000 * (1 - reliefRatio));

    var ruralRatePct = 0;
    if (areaOver85 && price > 0) {
      if (!surcharge) ruralRatePct = ACQ_TAX.ruralStandardPct;
      else ruralRatePct = ratePct >= 12 ? ACQ_TAX.ruralRate12Pct : ACQ_TAX.ruralRate8Pct;
    }
    var ruralTaxBase = roundTo10(price * Math.round(ruralRatePct * 10000) / 1000000);
    // 85㎡ 이하 서민주택은 감면분 농특세도 비과세입니다(농특세법 제4조).
    var ruralReliefTax = areaOver85 ? roundTo10(relief * ACQ_TAX.reliefRuralPct / 100) : 0;
    var ruralTax = ruralTaxBase + ruralReliefTax;

    var total = taxAfterRelief + educationTax + ruralTax;

    var warnings = [];
    if (price <= 0) {
      warnings.push('취득가액을 입력하면 취득세·지방교육세·농어촌특별세를 계산합니다.');
    }
    if (firstTime && price > ACQ_TAX.firstTimeMaxPrice) {
      warnings.push('생애최초 감면은 취득당시가액 12억 원 이하일 때만 받을 수 있습니다. 이 조건에서는 감면 없이 표준세율로 계산했습니다.');
    }
    if (firstTime && house.ratePct) {
      warnings.push('생애최초 감면은 본인과 배우자가 무주택일 때만 받을 수 있습니다. 주택 수 선택과 관계없이 1주택 표준세율과 감면으로 계산했습니다.');
    }
    if (relief > 0 && relief === firstLimit && acquisitionTax > firstLimit) {
      warnings.push('산출 취득세가 감면 한도(' + comma(firstLimit) + '원)를 넘어 한도만큼만 감면했습니다.');
    }
    if (relief > 0 && areaOver85) {
      warnings.push('전용 85㎡를 넘는 주택은 감면받은 세액의 20%(' + comma(ruralReliefTax) + '원)가 농어촌특별세로 다시 부과됩니다.');
    }

    return {
      valid: price > 0,
      price: price,
      houseKey: house.key,
      houseLabel: house.label,
      houseShortLabel: house.shortLabel,
      houseDesc: house.desc,
      areaOver85: areaOver85,
      surcharge: surcharge,
      standardRatePct: standardRatePct,
      ratePct: ratePct,
      eduRatePct: eduRatePct,
      ruralRatePct: ruralRatePct,
      firstTime: firstTime,
      firstLimit: firstLimit,
      reliefEligible: reliefEligible,
      relief: relief,
      reliefRatio: reliefRatio,
      acquisitionTax: acquisitionTax,
      taxAfterRelief: taxAfterRelief,
      educationTax: educationTax,
      ruralTaxBase: ruralTaxBase,
      ruralReliefTax: ruralReliefTax,
      ruralTax: ruralTax,
      total: total,
      totalRatePct: price > 0 ? total / price * 100 : 0,
      warnings: warnings
    };
  }

  /* ---------- 중개보수(복비) 상한요율 ---------- */
  var BROKER_BANDS = {
    sale: [
      { max: 50000000, ratePct: 0.6, cap: 250000, label: '5,000만 원 미만' },
      { max: 200000000, ratePct: 0.5, cap: 800000, label: '5,000만 원 이상 2억 원 미만' },
      { max: 900000000, ratePct: 0.4, cap: null, label: '2억 원 이상 9억 원 미만' },
      { max: 1200000000, ratePct: 0.5, cap: null, label: '9억 원 이상 12억 원 미만' },
      { max: 1500000000, ratePct: 0.6, cap: null, label: '12억 원 이상 15억 원 미만' },
      { max: Infinity, ratePct: 0.7, cap: null, label: '15억 원 이상' }
    ],
    rent: [
      { max: 50000000, ratePct: 0.5, cap: 200000, label: '5,000만 원 미만' },
      { max: 100000000, ratePct: 0.4, cap: 300000, label: '5,000만 원 이상 1억 원 미만' },
      { max: 600000000, ratePct: 0.3, cap: null, label: '1억 원 이상 6억 원 미만' },
      { max: 1200000000, ratePct: 0.4, cap: null, label: '6억 원 이상 12억 원 미만' },
      { max: 1500000000, ratePct: 0.5, cap: null, label: '12억 원 이상 15억 원 미만' },
      { max: Infinity, ratePct: 0.6, cap: null, label: '15억 원 이상' }
    ]
  };

  var BROKER_VAT = {
    general: { key: 'general', label: '일반과세 10%', ratePct: 10 },
    simple: { key: 'simple', label: '간이과세 4%', ratePct: 4 }
  };

  /** 월세 환산 거래금액 — 보증금 + 월세×100, 5천만 원 미만이면 보증금 + 월세×70 */
  function brokerDealAmount(input) {
    input = input || {};
    var deposit = won(nonNeg(input.deposit));
    var monthlyRent = won(nonNeg(input.monthlyRent));
    if (monthlyRent <= 0) {
      // 전세는 보증금이 그대로 거래금액입니다.
      return { amount: deposit, factor: 0, converted: false, by100: deposit };
    }
    var by100 = deposit + monthlyRent * 100;
    if (by100 < 50000000) {
      return { amount: deposit + monthlyRent * 70, factor: 70, converted: true, by100: by100 };
    }
    return { amount: by100, factor: 100, converted: true, by100: by100 };
  }

  /**
   * 중개보수 상한
   * @param {Object} input
   *   mode        'sale' | 'rent'
   *   price       매매가(원)
   *   deposit     보증금(원)
   *   monthlyRent 월세(원)
   *   vatKey      'general' | 'simple'
   */
  function brokerageFeeOf(input) {
    input = input || {};
    var mode = input.mode === 'rent' ? 'rent' : 'sale';
    var vat = BROKER_VAT[input.vatKey] || BROKER_VAT.general;
    var deal;
    var dealAmount;

    if (mode === 'rent') {
      deal = brokerDealAmount({ deposit: input.deposit, monthlyRent: input.monthlyRent });
      dealAmount = deal.amount;
    } else {
      dealAmount = won(nonNeg(input.price));
      deal = { amount: dealAmount, factor: 0, converted: false, by100: dealAmount };
    }

    var bands = BROKER_BANDS[mode];
    var band = bands[bands.length - 1];
    for (var i = 0; i < bands.length; i++) {
      if (dealAmount < bands[i].max) { band = bands[i]; break; }
    }

    var raw = dealAmount * band.ratePct / 100;
    var capApplied = band.cap != null && raw > band.cap;
    var fee = won(capApplied ? band.cap : raw);
    var vatAmount = won(fee * vat.ratePct / 100);
    var total = fee + vatAmount;

    var warnings = [];
    if (mode === 'rent' && nonNeg(input.deposit) <= 0 && nonNeg(input.monthlyRent) <= 0) {
      warnings.push('보증금이나 월세를 입력하면 중개보수 상한이 계산됩니다.');
    }
    if (mode === 'sale' && nonNeg(input.price) <= 0) {
      warnings.push('취득가액을 입력하면 중개보수 상한이 계산됩니다.');
    }

    return {
      mode: mode,
      modeLabel: mode === 'rent' ? '임대차' : '매매·교환',
      dealAmount: dealAmount,
      rentFactor: deal.factor,
      rentConverted: !!deal.converted,
      bandLabel: band.label,
      ratePct: band.ratePct,
      cap: band.cap,
      capApplied: capApplied,
      rawFee: won(raw),
      fee: fee,
      vatKey: vat.key,
      vatLabel: vat.label,
      vatRatePct: vat.ratePct,
      vat: vatAmount,
      total: total,
      effectiveRatePct: dealAmount > 0 ? fee / dealAmount * 100 : 0,
      warnings: warnings
    };
  }

  /**
   * 부동산 취득세·중개보수 한 번에 계산
   * @param {Object} input
   *   mode        'sale' | 'rent'
   *   price       매매가·취득가액(원)
   *   houseKey    주택 수·지역 구분
   *   areaOver85  전용면적 85㎡ 초과 여부
   *   firstTime   생애최초 감면 여부
   *   firstLimit  감면 한도(원)
   *   deposit     보증금(원)
   *   monthlyRent 월세(원)
   *   vatKey      'general' | 'simple'
   */
  function realestateCalc(input) {
    input = input || {};
    var mode = input.mode === 'rent' ? 'rent' : 'sale';

    var acq = acquisitionTaxOf({
      price: input.price,
      houseKey: input.houseKey,
      areaOver85: input.areaOver85,
      firstTime: input.firstTime,
      firstLimit: input.firstLimit
    });

    var fee = brokerageFeeOf({
      mode: mode,
      price: input.price,
      deposit: input.deposit,
      monthlyRent: input.monthlyRent,
      vatKey: input.vatKey
    });

    var cash = null;
    if (mode === 'sale') {
      var total = acq.price + acq.total + fee.total;
      cash = {
        price: acq.price,
        acquisitionTax: acq.taxAfterRelief,
        educationTax: acq.educationTax,
        ruralTax: acq.ruralTax,
        taxTotal: acq.total,
        fee: fee.fee,
        vat: fee.vat,
        feeTotal: fee.total,
        total: total,
        extraTotal: acq.total + fee.total,
        extraRatePct: acq.price > 0 ? (acq.total + fee.total) / acq.price * 100 : 0
      };
    }

    return {
      mode: mode,
      modeLabel: mode === 'rent' ? '전월세' : '매매',
      acq: acq,
      fee: fee,
      cash: cash,
      warnings: acq.warnings.concat(fee.warnings)
    };
  }

  /* =========================================================
     11) 증여세 · 상속세 계산기
     ---------------------------------------------------------
     - 2026년 12월 기준 상속세 및 증여세법(시행 2026. 1. 2.)과
       같은 법 시행령(시행 2026. 10. 1.)을 반영
     - 증여세: 관계별 증여재산공제(10년 합산), 혼인·출산 공제 1억 원,
       10년 이내 기증여 합산, 세대생략 할증(30%, 미성년 20억 초과 40%),
       누진세율 10~50%, 기납부세액 차감, 신고세액공제 3%
     - 상속세: 상속재산 − 공과금·채무·장례비, 일괄공제 5억 vs
       기초공제 2억+그 밖의 인적공제, 배우자 상속공제(5억~30억),
       금융재산 상속공제, 누진세율 10~50%, 신고세액공제 3%
     ========================================================= */
  var GIFT_TAX = {
    brackets: [
      { max: 100000000, ratePct: 10, deduction: 0, label: '1억 원 이하 · 10%' },
      { max: 500000000, ratePct: 20, deduction: 10000000, label: '1억 초과 5억 원 이하 · 20%' },
      { max: 1000000000, ratePct: 30, deduction: 60000000, label: '5억 초과 10억 원 이하 · 30%' },
      { max: 3000000000, ratePct: 40, deduction: 160000000, label: '10억 초과 30억 원 이하 · 40%' },
      { max: Infinity, ratePct: 50, deduction: 460000000, label: '30억 원 초과 · 50%' }
    ],
    minTaxable: 500000,                // 과세표준 50만 원 미만은 과세하지 않음(제25조②·제55조②)
    filingCreditRatePct: 3,            // 기한 내 신고세액공제 3%(제69조)
    marriageBirthDeduction: 100000000, // 혼인·출산 증여재산공제 1억 원(제53조의2)
    skipRatePct: 30,                   // 세대생략 할증(제57조)
    skipMinorRatePct: 40,              // 수증자가 미성년자이고 증여재산가액 20억 원 초과 시
    skipMinorThreshold: 2000000000,
    priorYears: 10                     // 10년 이내 기증여 합산(제47조②)
  };

  var GIFT_DEDUCTIONS = {
    spouse:   { key: 'spouse',   label: '배우자', shortLabel: '배우자', amount: 600000000 },
    ascAdult: { key: 'ascAdult', label: '직계존속 → 성인 자녀', shortLabel: '직계존속→성인', amount: 50000000 },
    ascMinor: { key: 'ascMinor', label: '직계존속 → 미성년 자녀', shortLabel: '직계존속→미성년', amount: 20000000 },
    desc:     { key: 'desc',     label: '직계비속(자녀) → 부모', shortLabel: '직계비속', amount: 50000000 },
    other:    { key: 'other',    label: '기타친족(4촌 이내 혈족·3촌 이내 인척)', shortLabel: '기타친족', amount: 10000000 }
  };

  var INHERITANCE_TAX = {
    basicDeduction: 200000000,     // 기초공제(제18조)
    lumpSumDeduction: 500000000,   // 일괄공제(제21조)
    childDeduction: 50000000,      // 자녀 1명당(제20조①1호)
    minorPerYear: 10000000,        // 미성년자 1천만 원 × 19세까지 남은 연수(제20조①2호)
    elderDeduction: 50000000,      // 65세 이상 1명당(제20조①3호)
    spouseMin: 500000000,          // 배우자 상속공제 최소 5억(제19조④)
    spouseMax: 3000000000,         // 배우자 상속공제 최대 30억(제19조①2호)
    financeThreshold: 20000000,    // 순금융재산 2천만 원(제22조)
    financeRatePct: 20,            // 2천만 원 초과 시 20%
    financeFloor: 20000000,        // 20%와 2천만 원 중 큰 금액
    financeMax: 200000000,         // 최대 2억 원
    funeralMin: 5000000,           // 장례비는 500만 원 미만이어도 500만 원(영 제9조②)
    funeralMax: 10000000,          // 직접 장례비 최대 1,000만 원
    bonganMax: 5000000             // 봉안시설·자연장지 사용료 최대 500만 원
  };

  /** 누진세율표(상속세 제26조·증여세 제56조 공통): 과세표준 → 산출세액·적용세율 */
  function bracketTaxOf(taxBase) {
    var base = Math.max(0, won(taxBase));
    var b = GIFT_TAX.brackets[GIFT_TAX.brackets.length - 1];
    for (var i = 0; i < GIFT_TAX.brackets.length; i++) {
      if (base <= GIFT_TAX.brackets[i].max) { b = GIFT_TAX.brackets[i]; break; }
    }
    var belowMin = base < GIFT_TAX.minTaxable;
    var tax = belowMin ? 0 : Math.max(0, Math.round(base * b.ratePct / 100 - b.deduction));
    return {
      taxBase: base,
      ratePct: b.ratePct,
      deduction: b.deduction,
      label: b.label,
      tax: tax,
      belowMin: belowMin
    };
  }

  /**
   * 증여세 계산
   * @param {Object} input
   *   relation       'spouse' | 'ascAdult' | 'ascMinor' | 'desc' | 'other'
   *   amount         이번 증여재산가액(원)
   *   priorAmount    10년 이내 같은 사람에게서 받은 기증여재산가액(원)
   *   priorPaid      기납부세액(원) — 종전 증여세 산출세액(할증 포함)
   *   marriageBirth  혼인·출산 증여재산공제 적용 여부(직계존속만)
   *   generationSkip 세대생략 할증(조부모 → 손자녀) 여부
   */
  function giftTaxOf(input) {
    input = input || {};
    var warnings = [];
    var relation = GIFT_DEDUCTIONS[input.relation] ? input.relation : 'ascAdult';
    var rel = GIFT_DEDUCTIONS[relation];
    var amount = nonNeg(input.amount);
    var priorAmount = nonNeg(input.priorAmount);
    var priorPaidInput = nonNeg(input.priorPaid);
    var isAsc = relation === 'ascAdult' || relation === 'ascMinor';
    var marriageBirth = !!input.marriageBirth;
    var generationSkip = !!input.generationSkip;
    var valid = amount > 0;

    if (amount <= 0) warnings.push('증여재산가액을 입력하면 증여세를 계산합니다.');
    if (marriageBirth && !isAsc) {
      warnings.push('혼인·출산 증여재산공제는 직계존속에게서 증여받을 때만 적용됩니다. 이번 계산에서는 적용하지 않았습니다.');
      marriageBirth = false;
    }
    if (generationSkip && !isAsc) {
      warnings.push('세대생략 할증은 조부모 등 직계존속이 손자녀 등에게 직접 증여할 때 적용됩니다. 이번 계산에서는 적용하지 않았습니다.');
      generationSkip = false;
    }
    if (priorPaidInput > 0 && priorAmount <= 0) {
      warnings.push('10년 이내 기증여재산가액이 없으면 기납부세액은 차감하지 않습니다.');
    }

    var totalGift = amount + priorAmount;
    var deductionLimit = rel.amount;
    var deduction = Math.min(deductionLimit, totalGift);
    var mbLimit = isAsc ? GIFT_TAX.marriageBirthDeduction : 0;
    var mbDeduction = marriageBirth ? Math.min(mbLimit, Math.max(0, totalGift - deduction)) : 0;
    var taxBase = Math.max(0, totalGift - deduction - mbDeduction);
    var bt = bracketTaxOf(taxBase);

    var surchargeRatePct = 0;
    if (generationSkip) {
      surchargeRatePct = (relation === 'ascMinor' && totalGift > GIFT_TAX.skipMinorThreshold)
        ? GIFT_TAX.skipMinorRatePct : GIFT_TAX.skipRatePct;
    }
    var surcharge = Math.round(bt.tax * surchargeRatePct / 100);
    var taxBeforeCredit = bt.tax + surcharge;

    /* 기납부세액 공제(제58조): 합산 산출세액 × 종전 과세표준 ÷ 합산 과세표준을 한도로 */
    var priorPaidCredit = 0;
    if (priorAmount > 0 && priorPaidInput > 0 && taxBeforeCredit > 0) {
      var priorTaxBase = Math.max(0, priorAmount - Math.min(deductionLimit, priorAmount));
      var priorCap = taxBase > 0 ? Math.floor(bt.tax * priorTaxBase / taxBase) : 0;
      priorPaidCredit = Math.min(priorPaidInput, priorCap, taxBeforeCredit);
    }
    var creditBase = Math.max(0, taxBeforeCredit - priorPaidCredit);
    var filingCredit = Math.round(creditBase * GIFT_TAX.filingCreditRatePct / 100);
    var finalTax = Math.max(0, taxBeforeCredit - priorPaidCredit - filingCredit);

    return {
      mode: 'gift',
      valid: valid,
      relation: relation,
      relationLabel: rel.label,
      relationShort: rel.shortLabel,
      amount: amount,
      priorAmount: priorAmount,
      totalGift: totalGift,
      deductionLimit: deductionLimit,
      deduction: deduction,
      marriageBirth: marriageBirth,
      marriageBirthLimit: mbLimit,
      marriageBirthDeduction: mbDeduction,
      taxBase: taxBase,
      bracket: bt,
      computedTax: bt.tax,
      generationSkip: generationSkip,
      surchargeRatePct: surchargeRatePct,
      surcharge: surcharge,
      taxBeforeCredit: taxBeforeCredit,
      priorPaidInput: priorPaidInput,
      priorPaidCredit: priorPaidCredit,
      filingCredit: filingCredit,
      finalTax: finalTax,
      effectiveRatePct: totalGift > 0 ? Math.round(finalTax / totalGift * 10000) / 100 : 0,
      remainingBasic: Math.max(0, deductionLimit - totalGift),
      remainingWithMb: isAsc ? Math.max(0, deductionLimit + GIFT_TAX.marriageBirthDeduction - totalGift) : Math.max(0, deductionLimit - totalGift),
      warnings: warnings
    };
  }

  /**
   * 상속세 계산
   * @param {Object} input
   *   estate        상속재산가액(원)
   *   debt          채무·공과금(원)
   *   funeral       장례비용(원) — 500만~1,000만 원 범위로 자동 조정
   *   bongan        봉안시설·자연장지 사용 여부(최대 500만 원 추가)
   *   finance       순금융재산가액(원)
   *   hasSpouse     배우자 유무
   *   spouseActual  배우자가 실제 상속받은 금액(원)
   *   children      자녀 수
   *   minorYears    미성년 자녀의 19세까지 남은 연수 합계
   *   elders        65세 이상 직계존속 수
   */
  function inheritanceTaxOf(input) {
    input = input || {};
    var warnings = [];
    var C = INHERITANCE_TAX;
    var estate = nonNeg(input.estate);
    var debt = nonNeg(input.debt);
    var funeralInput = nonNeg(input.funeral);
    var bongan = !!input.bongan;
    var finance = nonNeg(input.finance);
    var hasSpouse = !!input.hasSpouse;
    var spouseActual = nonNeg(input.spouseActual);
    var children = Math.min(10, Math.max(0, Math.round(toNum(input.children, 0))));
    var minorYears = Math.min(20, Math.max(0, Math.round(toNum(input.minorYears, 0))));
    var elders = Math.min(4, Math.max(0, Math.round(toNum(input.elders, 0))));
    var valid = estate > 0;

    if (estate <= 0) warnings.push('상속재산가액을 입력하면 상속세를 계산합니다.');

    /* 1) 상속재산가액에서 빼는 공과금·채무·장례비용 */
    var funeralDirect = funeralInput > 0 ? Math.min(C.funeralMax, Math.max(C.funeralMin, funeralInput)) : 0;
    var funeralBongan = bongan ? C.bonganMax : 0;
    var funeralDeduction = funeralDirect + funeralBongan;
    var deductibleTotal = debt + funeralDeduction;
    var fromEstate = Math.min(estate, deductibleTotal);
    if (estate > 0 && deductibleTotal > estate) {
      warnings.push('채무·장례비용이 상속재산가액보다 커서 차감은 상속재산가액까지만 반영했습니다.');
    }
    var taxableEstate = estate - fromEstate;

    /* 2) 기초공제 + 그 밖의 인적공제 vs 일괄공제 5억 */
    var childDeduction = children * C.childDeduction;
    var minorDeduction = minorYears * C.minorPerYear;
    var elderDeduction = elders * C.elderDeduction;
    var personalTotal = C.basicDeduction + childDeduction + minorDeduction + elderDeduction;
    var spouseOnly = hasSpouse && children === 0 && elders === 0;
    var lumpAllowed = !spouseOnly;   // 배우자 단독 상속이면 일괄공제 적용 불가(제21조②)
    var basicMode, basicOrLump;
    if (lumpAllowed && C.lumpSumDeduction >= personalTotal) {
      basicMode = 'lump';
      basicOrLump = C.lumpSumDeduction;
    } else {
      basicMode = 'basic';
      basicOrLump = personalTotal;
    }

    /* 3) 배우자 상속공제 — 한도금액 = (A − B + C) × D − E, 최소 5억·최대 30억 */
    var spouseShare = 0, spouseLimitRaw = 0, spouseLimit = 0, spouseDeduction = 0;
    if (hasSpouse) {
      if (children > 0) spouseShare = 1.5 / (1.5 + children);
      else if (elders > 0) spouseShare = 1.5 / (1.5 + elders);
      else spouseShare = 1;
      spouseLimitRaw = Math.floor(taxableEstate * spouseShare);
      spouseLimit = Math.min(spouseLimitRaw, C.spouseMax);
      spouseDeduction = Math.max(C.spouseMin, Math.min(spouseActual, spouseLimit));
      if (estate > 0 && spouseActual > estate) {
        warnings.push('배우자가 실제 상속받은 금액이 상속재산가액보다 큽니다. 입력값을 확인하세요.');
      }
    }

    /* 4) 금융재산 상속공제 — 순금융재산 2천만 원 이하면 전액, 초과 시 20%(2천만 원과 큰 금액), 최대 2억 */
    var financeDeduction = 0;
    if (finance > 0) {
      if (finance <= C.financeThreshold) financeDeduction = finance;
      else financeDeduction = Math.min(C.financeMax, Math.max(Math.round(finance * C.financeRatePct / 100), C.financeFloor));
    }

    var totalDeductionRaw = basicOrLump + spouseDeduction + financeDeduction;
    var totalDeduction = Math.min(taxableEstate, totalDeductionRaw);
    var deductionCapApplied = totalDeductionRaw > taxableEstate;
    var taxBase = Math.max(0, taxableEstate - totalDeduction);
    var bt = bracketTaxOf(taxBase);
    var filingCredit = Math.round(bt.tax * GIFT_TAX.filingCreditRatePct / 100);
    var finalTax = Math.max(0, bt.tax - filingCredit);

    return {
      mode: 'inherit',
      valid: valid,
      estate: estate,
      debt: debt,
      funeralInput: funeralInput,
      funeralDirect: funeralDirect,
      bongan: bongan,
      funeralBongan: funeralBongan,
      funeralDeduction: funeralDeduction,
      fromEstate: fromEstate,
      taxableEstate: taxableEstate,
      basicDeduction: C.basicDeduction,
      children: children,
      minorYears: minorYears,
      elders: elders,
      childCountText: children + '명',
      childDeduction: childDeduction,
      minorDeduction: minorDeduction,
      elderDeduction: elderDeduction,
      personalTotal: personalTotal,
      lumpSumDeduction: C.lumpSumDeduction,
      spouseOnly: spouseOnly,
      lumpAllowed: lumpAllowed,
      basicMode: basicMode,
      basicOrLump: basicOrLump,
      hasSpouse: hasSpouse,
      spouseActual: spouseActual,
      spouseShare: spouseShare,
      spouseLegalSharePct: Math.round(spouseShare * 10000) / 100,
      spouseLimitRaw: spouseLimitRaw,
      spouseLimit: spouseLimit,
      spouseDeduction: spouseDeduction,
      finance: finance,
      financeDeduction: financeDeduction,
      totalDeductionRaw: totalDeductionRaw,
      totalDeduction: totalDeduction,
      deductionCapApplied: deductionCapApplied,
      taxBase: taxBase,
      bracket: bt,
      computedTax: bt.tax,
      filingCredit: filingCredit,
      finalTax: finalTax,
      effectiveRatePct: estate > 0 ? Math.round(finalTax / estate * 10000) / 100 : 0,
      warnings: warnings
    };
  }

  /** 증여세·상속세 한 번에 계산 (mode: 'gift' | 'inherit') */
  function giftEstateCalc(input) {
    input = input || {};
    if (input.mode === 'inherit') {
      var inh = inheritanceTaxOf(input);
      return { mode: 'inherit', gift: null, inherit: inh, warnings: inh.warnings };
    }
    var g = giftTaxOf(input);
    return { mode: 'gift', gift: g, inherit: null, warnings: g.warnings };
  }

  /* =========================================================
     12) 양도소득세 (주택 · 분양권 · 조합원입주권 · 토지·일반건물)
     ---------------------------------------------------------
     2026년 12월 기준 소득세법(시행 2026. 7. 1.)·지방세법 반영
       ① 양도차익 = 양도가액 − 취득가액 − 필요경비
       ② 1세대 1주택 비과세 (소득세법 §89①3호, 시행령 §154①)
          · 양도일 현재 1세대 1주택 · 보유 2년 이상
          · 취득 당시 조정대상지역이면 보유기간 중 거주 2년 이상
          · 양도가액 12억 원 이하
       ③ 고가주택 (소득세법 §95③, 시행령 §160①)
          · 비과세 요건을 갖춘 1세대 1주택이 양도가액 12억 원 초과이면
            양도차익 × (양도가액 − 12억) ÷ 양도가액 만큼만 과세
          · 장기보유특별공제액에도 같은 비율을 곱함
       ④ 장기보유특별공제 (소득세법 §95②, 시행령 §159의4)
          · 표2 (1세대 1주택, 보유 3년 이상 + 거주 2년 이상)
            보유 연 4% (최대 40%) + 거주 연 4% (최대 40%) = 최대 80%
            거주 2년 이상 3년 미만 8%, 3년 이상은 보유 공제율과 같은 표
          · 표1 (그 밖의 주택·토지·건물, 보유 3년 이상)
            3년 6%, 매년 +2%, 15년 이상 30%
          · 조정대상지역 다주택 중과 대상과 분양권은 배제
       ⑤ 단기양도세율 (소득세법 §104①)
          · 주택·조합원입주권: 1년 미만 70%, 1~2년 미만 60%, 2년 이상 기본세율
          · 분양권: 1년 미만 70%, 1년 이상 60% (2년 이상도 60%)
          · 토지·일반건물: 1년 미만 50%, 1~2년 미만 40%, 2년 이상 기본세율
       ⑥ 다주택 중과 (소득세법 §104⑦)
          · 양도일 현재 조정대상지역 소재 주택: 2주택 +20%p, 3주택 이상 +30%p,
            장기보유특별공제 배제
          · 한시 유예(2022.5.10.~2026.5.9.) 종료 → 2026.5.10. 이후 양도분부터 적용
          · 단기양도세율과 경합하면 큰 세액을 적용
       ⑦ 기본세율 6~45% 8단계 누진공제 (소득세법 §55①)
       ⑧ 양도소득 기본공제 연 250만 원 (소득세법 §103①)
       ⑨ 지방소득세 = 양도소득세의 10% (지방세법 §103조의3)
     ---------------------------------------------------------
     2026.12.2. 국회 본회의 의결·2026.12.22. 공포 개정안은 아직 반영하지 않음
       · 2027.1.1. 이후 양도분: 10년 거주 1세대 1주택(30억 이하) 기본공제 2,500만 원
       · 2028년 양도분부터: 장기보유특별공제 → 거주 중심 장기거주 소득공제
     ========================================================= */
  var CAPITAL_GAIN = {
    basicDeduction: 2500000,
    highPriceThreshold: 1200000000,
    localTaxRatePct: 10,
    maxHoldMonths: 1200,
    surchargePct: { two: 20, three: 30 },
    surchargeEnd: '2026-05-09',   // 중과 유예 마지막 날 — 2026-05-10 이후 양도분부터 중과
    // 기본세율 (소득세법 §55①, 2026년 귀속 — 8단계)
    brackets: [
      { limit: 14000000, ratePct: 6, deduction: 0 },
      { limit: 50000000, ratePct: 15, deduction: 1260000 },
      { limit: 88000000, ratePct: 24, deduction: 5760000 },
      { limit: 150000000, ratePct: 35, deduction: 15440000 },
      { limit: 300000000, ratePct: 38, deduction: 19940000 },
      { limit: 500000000, ratePct: 40, deduction: 25940000 },
      { limit: 1000000000, ratePct: 42, deduction: 35940000 },
      { limit: Infinity, ratePct: 45, deduction: 65940000 }
    ]
  };

  var CAPITAL_ASSETS = {
    house: { key: 'house', label: '주택', shortLabel: '주택' },
    presale: { key: 'presale', label: '분양권', shortLabel: '분양권' },
    occupancy: { key: 'occupancy', label: '조합원입주권', shortLabel: '입주권' },
    other: { key: 'other', label: '토지·일반건물', shortLabel: '토지·건물' }
  };

  var CAPITAL_METHOD_LABELS = {
    exempt: '1세대 1주택 비과세',
    short: '단기양도세율',
    surcharge: '다주택 중과세율',
    basic: '기본세율',
    none: '과세 없음'
  };

  function capitalAssetOf(key) {
    return CAPITAL_ASSETS[key] || CAPITAL_ASSETS.house;
  }

  /** 기본세율 구간에 가산세율(%p)을 더해 산출세액 계산 (누진공제는 기본세율표 기준) */
  function capitalBracketTax(taxBase, addPct) {
    var base = Math.max(0, won(taxBase));
    var add = toNum(addPct, 0);
    var b = CAPITAL_GAIN.brackets[CAPITAL_GAIN.brackets.length - 1];
    for (var i = 0; i < CAPITAL_GAIN.brackets.length; i++) {
      if (base <= CAPITAL_GAIN.brackets[i].limit) { b = CAPITAL_GAIN.brackets[i]; break; }
    }
    var ratePct = b.ratePct + add;
    var tax = base > 0 ? Math.max(0, won(base * ratePct / 100 - b.deduction)) : 0;
    return {
      tax: tax,
      ratePct: ratePct,
      baseRatePct: b.ratePct,
      addPct: add,
      deduction: b.deduction,
      limit: b.limit
    };
  }

  /** 단기양도 단일세율(%) — 0이면 단기양도 대상이 아님(기본세율 등) */
  function capitalShortRatePct(asset, holdMonths) {
    var m = Math.max(0, toNum(holdMonths, 0));
    if (asset === 'presale') return m < 12 ? 70 : 60;
    if (asset === 'house' || asset === 'occupancy') {
      if (m < 12) return 70;
      if (m < 24) return 60;
      return 0;
    }
    if (m < 12) return 50;
    if (m < 24) return 40;
    return 0;
  }

  /** 표1(일반) 장기보유특별공제율(%) — 보유 3년 이상: 6%에서 매년 +2%, 15년 이상 30% */
  function capitalTable1RatePct(holdMonths) {
    if (holdMonths < 36) return 0;
    var years = Math.floor(holdMonths / 12);
    return Math.min(30, 6 + (years - 3) * 2);
  }

  /**
   * 장기보유특별공제율
   * @returns {{ratePct, holdRatePct, liveRatePct, table, eligible, excluded, reason}}
   */
  function capitalLthdOf(asset, houseCount, holdMonths, liveMonths, surcharge) {
    var out = {
      ratePct: 0, holdRatePct: 0, liveRatePct: 0, table: 0,
      eligible: false, excluded: false, reason: ''
    };
    if (surcharge) {
      out.excluded = true;
      out.reason = '조정대상지역 다주택 중과 대상이라 배제';
      return out;
    }
    if (asset === 'presale') {
      out.reason = '분양권은 장기보유특별공제 대상이 아님';
      return out;
    }
    if (holdMonths < 36) {
      out.reason = '보유 3년 미만이라 공제 없음';
      return out;
    }
    out.eligible = true;
    if (asset === 'house' && houseCount === 1 && liveMonths >= 24) {
      var hy = Math.floor(holdMonths / 12);
      var ly = Math.floor(liveMonths / 12);
      var holdRate = Math.min(40, 12 + (hy - 3) * 4);
      var liveRate = ly < 3 ? 8 : Math.min(40, 12 + (ly - 3) * 4);
      out.table = 2;
      out.holdRatePct = holdRate;
      out.liveRatePct = liveRate;
      out.ratePct = Math.min(80, holdRate + liveRate);
      out.reason = '1세대 1주택 표2 · 보유 ' + hy + '년 ' + holdRate + '% + 거주 ' + ly + '년 ' + liveRate + '%';
      return out;
    }
    out.table = 1;
    out.holdRatePct = capitalTable1RatePct(holdMonths);
    out.ratePct = out.holdRatePct;
    out.reason = '일반 표1 · 보유 ' + Math.floor(holdMonths / 12) + '년 ' + out.holdRatePct + '%';
    return out;
  }

  /**
   * 양도소득세 계산
   * @param {Object} input
   *   assetType        'house' | 'presale' | 'occupancy' | 'other'
   *   acquirePrice     취득가액(원)
   *   salePrice        양도가액(원)
   *   expense          필요경비(원) — 취득세·중개보수·자본적 지출 등
   *   holdYears, holdMonths   보유기간
   *   liveYears, liveMonths   거주기간
   *   houseCount       1 | 2 | 3 (3 = 3주택 이상)
   *   acquireAdjusted  취득 당시 조정대상지역 여부
   *   saleAdjusted     양도 당시 조정대상지역 여부
   */
  function capitalGainTax(input) {
    input = input || {};
    var warnings = [];
    var asset = CAPITAL_ASSETS[input.assetType] ? input.assetType : 'house';
    var assetInfo = CAPITAL_ASSETS[asset];
    var acquirePrice = won(nonNeg(input.acquirePrice));
    var salePrice = won(nonNeg(input.salePrice));
    var expense = won(nonNeg(input.expense));
    var holdYearsIn = Math.max(0, Math.floor(toNum(input.holdYears, 0)));
    var holdMonthsIn = Math.max(0, Math.min(11, Math.floor(toNum(input.holdMonths, 0))));
    var holdMonths = holdYearsIn * 12 + holdMonthsIn;
    if (holdMonths > CAPITAL_GAIN.maxHoldMonths) holdMonths = CAPITAL_GAIN.maxHoldMonths;
    var liveYearsIn = Math.max(0, Math.floor(toNum(input.liveYears, 0)));
    var liveMonthsIn = Math.max(0, Math.min(11, Math.floor(toNum(input.liveMonths, 0))));
    var liveMonths = liveYearsIn * 12 + liveMonthsIn;
    if (liveMonths > holdMonths) {
      if (liveMonths > 0 && holdMonths > 0) warnings.push('거주기간이 보유기간보다 길어 보유기간에 맞춰 계산했습니다.');
      liveMonths = holdMonths;
    }
    var houseCount = Math.round(toNum(input.houseCount, 1));
    if (!(houseCount >= 1)) houseCount = 1;
    if (houseCount > 3) houseCount = 3;
    var acquireAdjusted = !!input.acquireAdjusted;
    var saleAdjusted = !!input.saleAdjusted;
    var valid = acquirePrice > 0 && salePrice > 0;

    if (!valid) {
      warnings.push('취득가액과 양도가액을 모두 입력하면 양도소득세를 계산합니다.');
      return {
        valid: false,
        assetType: asset, assetLabel: assetInfo.label, assetShort: assetInfo.shortLabel,
        acquirePrice: acquirePrice, salePrice: salePrice, expense: expense, gain: 0, loss: false,
        holdYears: holdYearsIn, holdMonths: holdMonthsIn, holdTotalMonths: holdMonths,
        liveYears: liveYearsIn, liveMonths: liveMonthsIn, liveTotalMonths: liveMonths,
        houseCount: houseCount, acquireAdjusted: acquireAdjusted, saleAdjusted: saleAdjusted,
        isOneHouse: asset === 'house' && houseCount === 1,
        holdOk: false, liveOk: false, exemptEligible: false, highPrice: false, fullExempt: false,
        taxableRatio: 0, taxableRatioPct: 0, taxableGain: 0,
        surcharge: false, surchargePct: 0,
        lthd: { ratePct: 0, holdRatePct: 0, liveRatePct: 0, table: 0, eligible: false, excluded: false, reason: '' },
        lthdRatePct: 0, lthdAmount: 0,
        taxableIncome: 0, basicDeduction: 0, taxBase: 0,
        shortRatePct: 0, method: 'none', methodLabel: '',
        appliedRatePct: 0, baseRatePct: 0, addPct: 0, progressiveDeduction: 0,
        incomeTax: 0, localTax: 0, totalTax: 0, netGain: 0, effectiveRatePct: 0,
        warnings: warnings
      };
    }

    var gain = salePrice - acquirePrice - expense;
    var loss = gain < 0;
    if (loss) {
      gain = 0;
      warnings.push('양도가액이 취득가액과 필요경비의 합보다 작아 양도차익이 없습니다. 양도소득세는 0원으로 계산합니다(차손은 다른 양도소득과 통산되지 않습니다).');
    }

    var isOneHouse = asset === 'house' && houseCount === 1;
    var holdOk = holdMonths >= 24;
    var liveOk = !acquireAdjusted || liveMonths >= 24;
    var exemptEligible = isOneHouse && holdOk && liveOk;
    var highPrice = salePrice > CAPITAL_GAIN.highPriceThreshold;
    var fullExempt = exemptEligible && !highPrice;
    var taxableRatio;
    if (fullExempt) taxableRatio = 0;
    else if (exemptEligible && highPrice) taxableRatio = (salePrice - CAPITAL_GAIN.highPriceThreshold) / salePrice;
    else taxableRatio = 1;

    var taxableGain = won(gain * taxableRatio);
    var surcharge = asset === 'house' && houseCount >= 2 && saleAdjusted;
    var surchargePct = surcharge ? (houseCount >= 3 ? CAPITAL_GAIN.surchargePct.three : CAPITAL_GAIN.surchargePct.two) : 0;

    var lthd = capitalLthdOf(asset, houseCount, holdMonths, liveMonths, surcharge);
    var lthdAmount = won(taxableGain * lthd.ratePct / 100);
    var taxableIncome = Math.max(0, taxableGain - lthdAmount);
    var basicDeduction = Math.min(CAPITAL_GAIN.basicDeduction, taxableIncome);
    var taxBase = Math.max(0, taxableIncome - basicDeduction);

    var shortRatePct = capitalShortRatePct(asset, holdMonths);
    var method = 'none';
    var appliedRatePct = 0, baseRatePct = 0, addPct = 0, progressiveDeduction = 0;
    var incomeTax = 0;

    if (fullExempt) {
      method = 'exempt';
    } else if (taxBase > 0) {
      if (shortRatePct > 0) {
        var shortTax = won(taxBase * shortRatePct / 100);
        if (surcharge) {
          var sur = capitalBracketTax(taxBase, surchargePct);
          if (sur.tax > shortTax) {
            method = 'surcharge'; incomeTax = sur.tax; appliedRatePct = sur.ratePct;
            baseRatePct = sur.baseRatePct; addPct = surchargePct; progressiveDeduction = sur.deduction;
          } else {
            method = 'short'; incomeTax = shortTax; appliedRatePct = shortRatePct;
          }
        } else {
          method = 'short'; incomeTax = shortTax; appliedRatePct = shortRatePct;
        }
      } else if (surcharge) {
        var sur2 = capitalBracketTax(taxBase, surchargePct);
        method = 'surcharge'; incomeTax = sur2.tax; appliedRatePct = sur2.ratePct;
        baseRatePct = sur2.baseRatePct; addPct = surchargePct; progressiveDeduction = sur2.deduction;
      } else {
        var bt = capitalBracketTax(taxBase, 0);
        method = 'basic'; incomeTax = bt.tax; appliedRatePct = bt.ratePct;
        baseRatePct = bt.baseRatePct; progressiveDeduction = bt.deduction;
      }
    }

    var localTax = won(incomeTax * CAPITAL_GAIN.localTaxRatePct / 100);
    var totalTax = incomeTax + localTax;
    var netGain = gain - totalTax;
    var effectiveRatePct = gain > 0 ? (totalTax / gain) * 100 : 0;

    if (exemptEligible && highPrice) {
      warnings.push('양도가액 12억 원 초과 고가주택입니다. 양도차익과 장기보유특별공제액에 (양도가액 − 12억 원) ÷ 양도가액을 곱한 부분만 과세했습니다.');
    }
    if (isOneHouse && !exemptEligible) {
      var miss = [];
      if (!holdOk) miss.push('보유 2년 미만');
      if (acquireAdjusted && liveMonths < 24) miss.push('취득 당시 조정대상지역인데 거주 2년 미만');
      warnings.push('1세대 1주택 비과세 요건(' + miss.join(', ') + ')을 충족하지 못해 양도차익 전액이 과세됩니다.');
    }
    if (surcharge) {
      warnings.push('양도일 현재 조정대상지역 소재 주택을 ' + (houseCount >= 3 ? '3주택 이상' : '2주택') +
        '자가 양도해 기본세율에 ' + surchargePct + '%p를 더하고 장기보유특별공제를 배제했습니다. 다주택자 양도세 중과 유예는 2026년 5월 9일에 끝나 2026년 5월 10일 이후 양도분부터 적용됩니다.');
    }
    if (asset === 'presale') {
      warnings.push('분양권은 1년 미만 70%, 1년 이상 60%의 단일세율이 적용되고 장기보유특별공제·1세대 1주택 비과세 대상이 아닙니다. 2021년 1월 1일 이후 취득한 분양권은 주택 수에 포함됩니다.');
    }
    if (asset === 'occupancy') {
      warnings.push('조합원입주권은 보유 1년 미만 70%, 1년 이상 2년 미만 60%, 2년 이상 기본세율입니다. 장기보유특별공제는 원조합원의 관리처분계획인가 전 토지분·건물분 양도차익에만 적용되며, 입주권 자체의 1세대 1주택 비과세 특례는 반영하지 않았습니다.');
    }
    if (asset === 'other') {
      warnings.push('토지·일반건물은 보유 1년 미만 50%, 1년 이상 2년 미만 40%, 2년 이상 기본세율입니다. 비사업용 토지는 기본세율에 10%p를 더해 과세하므로 이 결과보다 세금이 커질 수 있습니다.');
    }
    if (asset === 'house' && houseCount >= 2 && !saleAdjusted) {
      warnings.push('양도일 현재 조정대상지역이 아닌 주택은 다주택자라도 중과세율 없이 기본세율과 장기보유특별공제(표1)를 적용합니다.');
    }

    return {
      valid: true,
      assetType: asset, assetLabel: assetInfo.label, assetShort: assetInfo.shortLabel,
      acquirePrice: acquirePrice, salePrice: salePrice, expense: expense, gain: gain, loss: loss,
      holdYears: holdYearsIn, holdMonths: holdMonthsIn, holdTotalMonths: holdMonths,
      liveYears: liveYearsIn, liveMonths: liveMonthsIn, liveTotalMonths: liveMonths,
      houseCount: houseCount, acquireAdjusted: acquireAdjusted, saleAdjusted: saleAdjusted,
      isOneHouse: isOneHouse, holdOk: holdOk, liveOk: liveOk,
      exemptEligible: exemptEligible, highPrice: highPrice, fullExempt: fullExempt,
      taxableRatio: taxableRatio, taxableRatioPct: taxableRatio * 100, taxableGain: taxableGain,
      surcharge: surcharge, surchargePct: surchargePct,
      lthd: lthd, lthdRatePct: lthd.ratePct, lthdAmount: lthdAmount,
      taxableIncome: taxableIncome, basicDeduction: basicDeduction, taxBase: taxBase,
      shortRatePct: shortRatePct, method: method, methodLabel: CAPITAL_METHOD_LABELS[method] || '',
      appliedRatePct: appliedRatePct, baseRatePct: baseRatePct, addPct: addPct,
      progressiveDeduction: progressiveDeduction,
      incomeTax: incomeTax, localTax: localTax, totalTax: totalTax,
      netGain: netGain, effectiveRatePct: effectiveRatePct,
      warnings: warnings
    };
  }

  /* =========================================================
     14) 종합소득세 정산 (근로 + 사업 + 기타 + 금융소득)
     ---------------------------------------------------------
     2026년 귀속(2027년 5월 신고) 소득세법 기준입니다.
       · 근로소득공제(제47조) → 근로소득금액
       · 사업소득 = 총수입 − 필요경비(업종별 단순경비율 또는 실제 경비율)
         인적용역(업종코드 940***)은 수입 4천만 원까지 기본율, 초과분은
         초과율을 적용합니다(국세청 고시 제2026-14호, 2025년 귀속 경비율).
       · 기타소득 = 총수입 − 필요경비 60% 의제(시행령 제87조).
         기타소득금액 합계 300만 원 초과면 종합과세(제14조③8호),
         이하면 원천징수 22%로 끝내는 분리과세를 고를 수 있습니다.
       · 금융소득(이자·배당) 2천만 원 초과면 금액 전체를 종합과세
         (제14조③6호). 제62조 비교과세로 ① 종합과세 방식과
         ② 분리과세 방식 중 큰 금액을 산출세액으로 씁니다.
       · 소득공제: 인적공제 1인당 150만 원(8명 초과 200만 원),
         근로자 4대 보험료(연금보험료공제 + 건강·고용보험료 특별소득공제)
       · 세액공제: 근로소득세액공제(제59조, 근로소득금액 비율로 안분),
         자녀세액공제(제59조의2), 표준세액공제(근로 13만·그 외 7만 원)
       · 지방소득세는 결정세액의 10%
       · 기납부세액(근로 연말정산 + 사업 3.3% + 기타 8.8% + 금융 15.4%)을
         결정세액에서 빼면 5월에 더 낼지 돌려받을지가 나옵니다.
     ========================================================= */
  var COMPREHENSIVE = {
    year: 2026,
    basicPerPerson: 1500000,        // 기본공제 1명당 150만 원(제50조)
    basicPerPersonExtra: 2000000,   // 8명 초과분 1명당 200만 원
    basicMaxCount: 8,
    maxDependents: 11,
    standardCreditWorker: 130000,   // 근로소득 있는 거주자 13만 원(제59조의4⑨1호)
    standardCreditOther: 70000,     // 그 외 종합소득자 7만 원(같은 항 2호 나목)
    standardCreditSincere: 120000,  // 성실사업자 12만 원(같은 호 가목)
    localRatePct: 10,
    otherExpenseRatePct: 60,        // 원고료·강연료 등 필요경비 의제율
    otherThreshold: 3000000,        // 기타소득금액 300만 원
    otherIncomeRatePct: 20,         // 기타소득 원천징수 소득세율
    otherTotalRatePct: 22,          // + 지방소득세 2% = 지급액 기준 8.8%
    financeThreshold: 20000000,     // 금융소득 종합과세 기준 2천만 원
    financeRatePct: 14,             // 이자·배당 원천징수 소득세율
    financeTotalRatePct: 15.4,      // + 지방소득세 1.4%
    businessRatePct: 3,             // 인적용역 사업소득 원천징수 3%(+지방 0.3%)
    bizSimpleBaseLimit: 40000000,   // 인적용역 단순경비율 기본율 구간
    bizSimpleMaxRevenue: 75000000   // 이 금액 이상이면 단순경비율 사용 불가
  };

  /** 인적용역·콘텐츠 업종별 2025년 귀속 단순경비율(국세청 고시 제2026-14호) */
  var BIZ_TYPES = {
    youtube:    { key: 'youtube',    code: '940306', label: '유튜버·1인미디어 창작자(인적용역)', basePct: 64.1, overPct: 49.7 },
    developer:  { key: 'developer',  code: '940909', label: '컴퓨터프로그래머·개발 프리랜서', basePct: 64.1, overPct: 49.7 },
    software:   { key: 'software',   code: '940926', label: '소프트웨어 프리랜서', basePct: 64.4, overPct: 50.2 },
    writer:     { key: 'writer',     code: '940100', label: '작가·원고료·인세', basePct: 58.7, overPct: 42.2 },
    advisor:    { key: 'advisor',    code: '940600', label: '자문·감독·지도료·고문료', basePct: 58.4, overPct: 41.8 },
    instructor: { key: 'instructor', code: '940903', label: '재단사·학원강사', basePct: 61.7, overPct: 46.4 },
    lesson:     { key: 'lesson',     code: '940920', label: '학습지·방문강사', basePct: 75.0, overPct: 65.0 },
    driver:     { key: 'driver',     code: '940913', label: '대리운전기사', basePct: 73.7, overPct: 63.2 },
    delivery:   { key: 'delivery',   code: '940918', label: '퀵서비스·배달원', basePct: 79.4, overPct: 71.2 },
    online:     { key: 'online',     code: '724000', label: '온라인정보제공업(블로그·콘텐츠 판매)', basePct: 76.0, overPct: 0 },
    media:      { key: 'media',      code: '921505', label: '미디어콘텐츠 창작업', basePct: 71.2, overPct: 0 },
    design:     { key: 'design',     code: '749910', label: '시각디자인', basePct: 78.8, overPct: 0 },
    office:     { key: 'office',     code: '749937', label: '기타 사무지원·사업서비스', basePct: 81.7, overPct: 0 },
    direct:     { key: 'direct',     code: '',       label: '직접 입력(내 업종 경비율)', basePct: 0, overPct: 0 }
  };

  function bizTypeOf(key) {
    return BIZ_TYPES[key] || BIZ_TYPES.direct;
  }

  /** 기본공제(인적공제) — 부양가족 수(본인 포함) */
  function personalDeductionOf(dependents) {
    var n = Math.round(toNum(dependents, 1));
    if (n < 1) n = 1;
    if (n > COMPREHENSIVE.maxDependents) n = COMPREHENSIVE.maxDependents;
    var main = Math.min(n, COMPREHENSIVE.basicMaxCount);
    return {
      count: n,
      amount: won(main * COMPREHENSIVE.basicPerPerson +
        Math.max(0, n - COMPREHENSIVE.basicMaxCount) * COMPREHENSIVE.basicPerPersonExtra)
    };
  }

  /**
   * 사업소득 필요경비·소득금액
   * @param {Object} input
   *   revenue   연간 총수입(원)
   *   mode      'simple' 단순경비율 | 'actual' 실제 경비율
   *   ratePct   단순경비율 기본율 또는 실제 경비율(%)
   *   overPct   인적용역 4천만 원 초과분 경비율(%) — 0이면 정액
   */
  function bizExpenseOf(input) {
    input = input || {};
    var revenue = won(nonNeg(input.revenue));
    var mode = input.mode === 'actual' ? 'actual' : 'simple';
    var ratePct = Math.min(100, Math.max(0, toNum(input.ratePct, 0)));
    var overPct = Math.min(100, Math.max(0, toNum(input.overPct, 0)));
    var baseRevenue = 0;
    var baseExpense = 0;
    var overRevenue = 0;
    var overExpense = 0;
    if (revenue > 0) {
      if (mode === 'simple' && overPct > 0) {
        baseRevenue = Math.min(revenue, COMPREHENSIVE.bizSimpleBaseLimit);
        overRevenue = Math.max(0, revenue - baseRevenue);
        baseExpense = won(baseRevenue * ratePct / 100);
        overExpense = won(overRevenue * overPct / 100);
      } else {
        baseRevenue = revenue;
        baseExpense = won(revenue * ratePct / 100);
      }
    }
    var expense = baseExpense + overExpense;
    return {
      revenue: revenue,
      mode: mode,
      ratePct: ratePct,
      overPct: overPct,
      baseRevenue: baseRevenue,
      baseExpense: baseExpense,
      overRevenue: overRevenue,
      overExpense: overExpense,
      splits: mode === 'simple' && overPct > 0 && overRevenue > 0,
      expense: expense,
      expenseRatePct: revenue > 0 ? expense / revenue * 100 : 0,
      income: Math.max(0, revenue - expense)
    };
  }

  /**
   * 근로소득만 있을 때의 연말정산 결과(원천징수된 소득세 추정)
   * 회사 연말정산은 근로소득만 대상으로 하므로, 부업 소득이 있을 때
   * 5월에 다시 계산되는 금액과 비교할 기납부세액이 됩니다.
   */
  function salaryOnlySettlement(gross, dependents, children) {
    var g = won(nonNeg(gross));
    var pd = personalDeductionOf(dependents);
    var kid = Math.max(0, Math.round(toNum(children, 0)));
    var earned = earnedIncomeDeduction(g);
    var insurance = g > 0 ? yearendInsuranceEstimate(g).total : 0;
    var taxBase = Math.max(0, g - earned - pd.amount - insurance);
    var calc = incomeTaxOf(taxBase);
    var wage = wageTaxCredit(calc.tax, g);
    var child = childTaxCredit(kid);
    var standard = COMPREHENSIVE.standardCreditWorker;
    var determined = Math.max(0, calc.tax - (wage + child + standard));
    var local = won(determined * COMPREHENSIVE.localRatePct / 100);
    return {
      gross: g,
      earnedDeduction: earned,
      personalDeduction: pd.amount,
      insurance: insurance,
      taxBase: taxBase,
      calcTax: calc.tax,
      wageCredit: wage,
      childCredit: child,
      standardCredit: standard,
      determined: determined,
      local: local,
      total: determined + local
    };
  }

  /**
   * 종합소득세 정산(환급·추가납부) 계산
   * @param {Object} input
   *   salaryGross        근로 총급여(원)
   *   dependents         부양가족 수(본인 포함)
   *   children           20세 이하 자녀 수(자녀세액공제)
   *   salaryPaidAuto     true면 근로 기납부세액을 연말정산 결과로 추정
   *   salaryPaid         근로 기납부 소득세(직접 입력)
   *   bizRevenue         사업 총수입(원)
   *   bizMode            'simple' | 'actual'
   *   bizType            BIZ_TYPES 키(업종)
   *   bizRatePct         단순경비율 기본율·실제 경비율(%)
   *   bizOverPct         4천만 원 초과분 경비율(%) — 0이면 정액
   *   bizWithhold        true면 사업소득 3.3% 원천징수
   *   otherRevenue       기타소득 총수입(원)
   *   otherInclude       기타소득금액 300만 원 이하일 때 종합과세 선택
   *   financeIncome      이자·배당 금융소득(원)
   *   extraDeduction     기타 소득공제(노란우산·지역가입 국민연금 등)
   *   extraCredit        기타 세액공제(연금계좌·보험료·의료비 등)
   */
  function comprehensiveSettlement(input) {
    input = input || {};
    var C = COMPREHENSIVE;
    var warnings = [];

    var salaryGross = won(nonNeg(input.salaryGross));
    var pd = personalDeductionOf(input.dependents);
    var deps = pd.count;
    var children = Math.max(0, Math.round(toNum(input.children, 0)));
    if (children > deps - 1) children = Math.max(0, deps - 1);

    /* --- 1) 소득별 금액 --- */
    var earnedDeduction = earnedIncomeDeduction(salaryGross);
    var salaryIncome = Math.max(0, salaryGross - earnedDeduction);

    var bizType = bizTypeOf(input.bizType);
    var biz = bizExpenseOf({
      revenue: input.bizRevenue,
      mode: input.bizMode,
      ratePct: input.bizRatePct,
      overPct: input.bizOverPct
    });

    var otherRevenue = won(nonNeg(input.otherRevenue));
    var otherExpense = won(otherRevenue * C.otherExpenseRatePct / 100);
    var otherIncome = Math.max(0, otherRevenue - otherExpense);
    var otherInclude = !!input.otherInclude;
    var otherAggregated = otherRevenue > 0 && (otherIncome > C.otherThreshold || otherInclude);

    var financeIncome = won(nonNeg(input.financeIncome));
    var financeAggregated = financeIncome > C.financeThreshold;

    var totalIncome = salaryIncome + biz.income +
      (otherAggregated ? otherIncome : 0) + (financeAggregated ? financeIncome : 0);

    /* --- 2) 소득공제 --- */
    var insurance = salaryGross > 0 ? yearendInsuranceEstimate(salaryGross) : { total: 0, pension: 0, health: 0, longTerm: 0, employment: 0 };
    var extraDeduction = won(nonNeg(input.extraDeduction));
    var deductionWanted = pd.amount + insurance.total + extraDeduction;
    var deductionTotal = Math.min(totalIncome, deductionWanted);
    var taxBase = Math.max(0, totalIncome - deductionTotal);

    /* --- 3) 산출세액 (금융소득 비교과세 포함) --- */
    var calcTax = 0;
    var financeMethod = 'none';
    var financeCompare = null;
    if (financeAggregated && financeIncome > 0) {
      var thresholdTax = won(C.financeThreshold * C.financeRatePct / 100);
      var aggregateBase = Math.max(0, taxBase - C.financeThreshold);
      var aggregateTax = incomeTaxOf(aggregateBase).tax + thresholdTax;
      var separateBase = Math.max(0, taxBase - financeIncome);
      var separateTax = incomeTaxOf(separateBase).tax + won(financeIncome * C.financeRatePct / 100);
      financeMethod = aggregateTax >= separateTax ? 'aggregate' : 'separate';
      calcTax = Math.max(aggregateTax, separateTax);
      financeCompare = {
        aggregateTax: aggregateTax,
        separateTax: separateTax,
        thresholdTax: thresholdTax,
        method: financeMethod
      };
    } else {
      calcTax = incomeTaxOf(taxBase).tax;
    }
    var bracket = incomeTaxOf(financeMethod === 'aggregate' ? Math.max(0, taxBase - C.financeThreshold) : taxBase);

    /* --- 4) 세액공제 --- */
    var wageBase = totalIncome > 0 && salaryIncome > 0 ? won(calcTax * salaryIncome / totalIncome) : 0;
    var wageCredit = salaryIncome > 0 ? wageTaxCredit(wageBase, salaryGross) : 0;
    var childCredit = childTaxCredit(children);
    var standardCredit = salaryGross > 0 ? C.standardCreditWorker : C.standardCreditOther;
    var extraCredit = won(nonNeg(input.extraCredit));
    var creditWanted = wageCredit + childCredit + standardCredit + extraCredit;
    var creditUsed = Math.min(creditWanted, calcTax);
    var determined = Math.max(0, calcTax - creditWanted);
    var localTax = won(determined * C.localRatePct / 100);
    var determinedTotal = determined + localTax;

    /* --- 5) 기납부세액 --- */
    var salaryPaidAuto = input.salaryPaidAuto === undefined ? true : !!input.salaryPaidAuto;
    var salaryOnly = salaryOnlySettlement(salaryGross, deps, children);
    var salaryPaid = salaryGross > 0
      ? (salaryPaidAuto ? salaryOnly.determined : won(nonNeg(input.salaryPaid)))
      : 0;
    var bizWithhold = input.bizWithhold === undefined ? true : !!input.bizWithhold;
    var bizPaid = bizWithhold && biz.income > 0 ? won(biz.revenue * C.businessRatePct / 100) : 0;
    var otherPaid = otherAggregated ? won(otherIncome * C.otherIncomeRatePct / 100) : 0;
    var financePaid = financeAggregated ? won(financeIncome * C.financeRatePct / 100) : 0;
    var paidIncome = salaryPaid + bizPaid + otherPaid + financePaid;
    var paidLocal = won(paidIncome * C.localRatePct / 100);
    var paidTotal = paidIncome + paidLocal;

    /* --- 6) 정산 --- */
    var diff = determinedTotal - paidTotal;   // 양수면 추가 납부, 음수면 환급
    var additional = diff > 0 ? diff : 0;
    var refund = diff < 0 ? -diff : 0;

    /* --- 7) 분리과세로 끝나는 소득 --- */
    var otherSeparateTax = otherRevenue > 0 && !otherAggregated ? won(otherIncome * C.otherTotalRatePct / 100) : 0;
    var financeSeparateTax = financeIncome > 0 && !financeAggregated ? won(financeIncome * C.financeTotalRatePct / 100) : 0;
    var separateTax = otherSeparateTax + financeSeparateTax;
    var totalBurden = determinedTotal + separateTax;
    var incomeForRate = salaryGross + biz.revenue + otherRevenue + financeIncome;

    /* --- 8) 안내 문구 --- */
    var grossTotal = salaryGross + biz.revenue + otherRevenue + financeIncome;
    var valid = grossTotal > 0;
    if (!valid) {
      warnings.push('근로·사업·기타·금융소득 중 하나 이상을 입력하면 5월 종합소득세 정산액이 계산됩니다.');
    }
    if (valid && totalIncome <= 0) {
      warnings.push('기타·금융소득이 분리과세로 종결되어 5월에 합산 신고할 종합소득이 없습니다. 다른 소득이 없는 경우 원천징수로 납세의무가 끝납니다.');
    }
    if (salaryGross > 0 && biz.revenue > 0) {
      warnings.push('근로소득과 사업소득을 합산합니다. 회사 연말정산은 근로소득만 반영하므로, 합산된 과세표준에 더 높은 세율이 적용되어 5월에 추가 납부가 생기기 쉽습니다.');
    }
    if (biz.mode === 'simple' && biz.revenue >= C.bizSimpleMaxRevenue) {
      warnings.push('사업 수입이 7,500만 원 이상이면 단순경비율을 쓸 수 없습니다(소득세법 시행령 제143조④). 실제 경비율을 입력해 다시 계산하세요.');
    }
    if (biz.mode === 'simple' && biz.overRevenue > 0) {
      warnings.push('인적용역 단순경비율은 수입 4,000만 원까지 기본율(' + biz.ratePct + '%), 넘는 금액에는 초과율(' + biz.overPct + '%)을 적용했습니다.');
    }
    if (otherRevenue > 0 && otherIncome > C.otherThreshold) {
      warnings.push('기타소득금액이 ' + comma(otherIncome) + '원으로 300만 원을 넘어 종합소득에 합산했습니다. 미리 뗀 8.8%는 기납부세액으로 빼 줍니다.');
    }
    if (otherRevenue > 0 && otherIncome <= C.otherThreshold && !otherAggregated) {
      warnings.push('기타소득금액이 300만 원 이하라 원천징수 22%(지급액의 8.8%)로 분리과세 종결했습니다. 다른 소득과 합산하면 세금이 달라질 수 있습니다.');
    }
    if (financeAggregated) {
      warnings.push('금융소득이 2,000만 원을 넘어 초과분이 아니라 금융소득 전액을 종합소득에 합산하고, 2,000만 원까지는 14%로 계산하는 비교과세를 적용했습니다(소득세법 제62조).');
    }
    if (financeIncome > 0 && !financeAggregated) {
      warnings.push('금융소득이 2,000만 원 이하라 15.4% 원천징수로 분리과세 종결했습니다. 이 금액은 5월 신고 대상이 아닙니다.');
    }
    if (refund > 0) {
      warnings.push('합산 후에도 미리 낸 세금이 더 많아 환급 방향입니다. 부업 소득의 경비율·기타소득 분리과세 여부를 바꾸면 결과가 달라집니다.');
    }
    if (additional > 0 && salaryGross > 0) {
      warnings.push('회사에서 떼지 않은 부업 소득분 세금 ' + comma(additional) + '원을 5월에 더 내야 합니다. 5월 31일까지 신고하면 무신고 가산세 20%와 납부지연 가산세를 피할 수 있습니다.');
    }

    return {
      valid: valid,
      year: C.year,
      salaryGross: salaryGross,
      salaryDeduction: earnedDeduction,
      salaryIncome: salaryIncome,
      salaryPaidAuto: salaryPaidAuto,
      salaryPaid: salaryPaid,
      salaryOnly: salaryOnly,
      business: biz,
      bizType: bizType,
      bizPaid: bizPaid,
      bizWithhold: bizWithhold,
      otherRevenue: otherRevenue,
      otherExpense: otherExpense,
      otherIncome: otherIncome,
      otherAggregated: otherAggregated,
      otherInclude: otherInclude,
      otherPaid: otherPaid,
      otherSeparateTax: otherSeparateTax,
      financeIncome: financeIncome,
      financeAggregated: financeAggregated,
      financePaid: financePaid,
      financeSeparateTax: financeSeparateTax,
      financeMethod: financeMethod,
      financeCompare: financeCompare,
      totalIncome: totalIncome,
      dependents: deps,
      children: children,
      personalDeduction: pd.amount,
      insurance: insurance.total,
      insuranceParts: insurance,
      extraDeduction: extraDeduction,
      deductionTotal: deductionTotal,
      deductionWanted: deductionWanted,
      taxBase: taxBase,
      calcTax: calcTax,
      bracket: bracket,
      ratePct: bracket.ratePct,
      wageBase: wageBase,
      wageCredit: wageCredit,
      childCredit: childCredit,
      standardCredit: standardCredit,
      extraCredit: extraCredit,
      creditWanted: creditWanted,
      creditUsed: creditUsed,
      determined: determined,
      localTax: localTax,
      determinedTotal: determinedTotal,
      paidIncome: paidIncome,
      paidLocal: paidLocal,
      paidTotal: paidTotal,
      settle: diff,
      additional: additional,
      refund: refund,
      separateTax: separateTax,
      totalBurden: totalBurden,
      effectiveRatePct: incomeForRate > 0 ? totalBurden / incomeForRate * 100 : 0,
      warnings: warnings
    };
  }

  /* =========================================================
     15) 자동차세 연납 · 취득세 계산기 (car.html)
     ---------------------------------------------------------
     · 자동차세(지방세법 제127조)
       - 비영업용 승용차: 1,000cc 이하 80원/cc, 1,600cc 이하 140원/cc,
         1,600cc 초과 200원/cc (배기량 전체에 해당 구간 세율을 곱함)
       - 차령 3년 이상: 각 기분세액 = A/2 − (A/2 × 5%)(n−2),
         12년차 이후는 12년(50%)으로 고정
       - 전기차(그 밖의 승용자동차): 비영업용 연 100,000원 정액(차령 경감 없음)
       - 지방교육세: 자동차세액의 30%(지방세법 제151조 제1항 제7호)
     · 연납 공제(지방세법 제128조 제3항, 시행령 제125조 제6항 이자율 5%)
       - 2026년 1월 1일 시행 개정: 과세기간 경과분을 차감한 연세액 ×
         (납부기한 다음 날부터 12월 31일까지 일수 ÷ 365) × 5%
       - 1월 16~31일: 334/365 × 5% ≈ 4.58%
       - 3월 16~31일: 275/365 × 5% ≈ 3.77%
       - 6월 16~30일: 제2기분 세액 × 5% = 연세액의 2.5%
       - 9월 16~30일: 제2기반 세액 × 92/184 × 5% = 연세액의 1.25%
       - 공제한도 10%, 2026·2027년 모두 평년(365일)
       - 지방교육세는 공제 후 자동차세액의 30%로 함께 줄어듦
     · 자동차 취득세(지방세법 제12조 제1항 제2호, 시행령 제18조)
       - 비영업용 승용 7%, 경차 4%, 비영업용 승합·화물 5%, 영업용 4%
       - 과세표준: 신차는 부가가치세를 뺀 사실상취득가격(판매가 ÷ 1.1)
       - 자동차 취득세에는 지방교육세·농어촌특별세가 붙지 않음
       - 감면(지방세특례제한법 제66조·제67조·제22조의2)
         · 경차: 산출 취득세 75만 원 이하 면제, 초과 시 75만 원 공제(2027.12.31까지)
         · 전기차: 2026.12.31까지 취득분 140만 원 이하 면제·초과 시 140만 원 공제
           - 2026-12-29 국회 본회의 통과(지방세특례제한법 일부개정법률안 대안, 의안 2224184)·
             2026-12-31 공포(2027-01-01 시행): 2029.12.31까지 연장, 2027년 90만 원, 2028·2029년 70만 원
         · 수소전기차: 140만 원 한도(2027.12.31까지)
         · 하이브리드: 2024.12.31 종료(감면 없음)
         · 다자녀(18세 미만): 3명 이상 140만 원 한도 면제,
           2명 140만 원 이하면 50%·초과 시 70만 원 공제(2027.12.31까지)
         · 중복 시 감면이 가장 큰 하나만(지방세특례제한법 제180조)
       - 공채(서울 도시철도공채·경기 지역개발채권, 2026년 기준 참고)
     ========================================================= */
  var CAR_TAX = {
    year: 2026,
    yearDays: 365,
    prepayRatePct: 5,        // 시행령 제125조 제6항 이자율 5%
    prepayCapPct: 10,        // 법 제128조 제3항 공제 상한 10%
    eduRatePct: 30,          // 지방교육세 = 자동차세액의 30%
    ageStart: 3,             // 차령 3년차부터 경감
    ageStepPct: 5,
    ageMaxPct: 50,
    ageMaxYears: 12,
    evAnnual: 100000,        // 전기차 비영업용 승용 연 10만 원
    tiers: [
      { maxCc: 1000, rate: 80, label: '1,000cc 이하' },
      { maxCc: 1600, rate: 140, label: '1,600cc 이하' },
      { maxCc: Infinity, rate: 200, label: '1,600cc 초과' }
    ],
    prepayPeriods: [
      { key: 'jan', label: '1월 연납', period: '1월 16~31일', days: 334, basis: '연세액', dayRate: 334 / 365 },
      { key: 'mar', label: '3월 연납', period: '3월 16~31일', days: 275, basis: '연세액', dayRate: 275 / 365 },
      { key: 'jun', label: '6월 연납', period: '6월 16~30일', days: null, basis: '제2기분', dayRate: 0.5 },
      { key: 'sep', label: '9월 연납', period: '9월 16~30일', days: 92, basis: '제2기분', dayRate: 0.5 * 92 / 184 }
    ]
  };

  function carTaxTierOf(cc) {
    for (var i = 0; i < CAR_TAX.tiers.length; i++) {
      if (cc <= CAR_TAX.tiers[i].maxCc) return CAR_TAX.tiers[i];
    }
    return CAR_TAX.tiers[CAR_TAX.tiers.length - 1];
  }

  /**
   * 자동차세 연세액 + 연납 시기별 공제 비교
   * @param {Object} input
   *   kind   'ice' 비영업용 승용(내연·하이브리드) | 'ev' 전기차
   *   cc     배기량(cc)
   *   age    차령(년차, 0~12)
   *   prepay 'jan' | 'mar' | 'jun' | 'sep'
   */
  function carTaxCalc(input) {
    input = input || {};
    var kind = input.kind === 'ev' ? 'ev' : 'ice';
    var cc = Math.round(nonNeg(input.cc));
    var ageRaw = Math.round(nonNeg(input.age));
    var age = Math.min(CAR_TAX.ageMaxYears, ageRaw);
    var warnings = [];
    var baseAnnual = 0;
    var tier = null;

    if (kind === 'ev') {
      baseAnnual = CAR_TAX.evAnnual;
    } else {
      tier = carTaxTierOf(cc);
      baseAnnual = cc > 0 ? floorTo(cc * tier.rate, 10) : 0;
    }

    var ageRatePct = 0;
    if (kind === 'ice' && age >= CAR_TAX.ageStart) {
      ageRatePct = Math.min(CAR_TAX.ageMaxPct, (age - 2) * CAR_TAX.ageStepPct);
    }
    var autoTax = baseAnnual > 0 ? floorTo(baseAnnual * (100 - ageRatePct) / 100, 10) : 0;
    var eduTax = floorTo(autoTax * CAR_TAX.eduRatePct / 100, 10);
    var totalAnnual = autoTax + eduTax;

    var schedules = CAR_TAX.prepayPeriods.map(function (p) {
      var raw = autoTax * p.dayRate * CAR_TAX.prepayRatePct / 100;
      var cap = autoTax * CAR_TAX.prepayCapPct / 100;
      var deduction = floorTo(Math.min(raw, cap), 10);
      var afterAuto = Math.max(0, autoTax - deduction);
      var afterEdu = floorTo(afterAuto * CAR_TAX.eduRatePct / 100, 10);
      var afterTotal = afterAuto + afterEdu;
      return {
        key: p.key,
        label: p.label,
        period: p.period,
        basis: p.basis,
        days: p.days,
        deduction: deduction,
        afterAuto: afterAuto,
        afterEdu: afterEdu,
        afterTotal: afterTotal,
        ratePct: autoTax > 0 ? deduction / autoTax * 100 : 0,
        totalRatePct: totalAnnual > 0 ? (totalAnnual - afterTotal) / totalAnnual * 100 : 0
      };
    });
    var chosen = schedules[0];
    for (var i = 0; i < schedules.length; i++) {
      if (schedules[i].key === input.prepay) chosen = schedules[i];
    }

    var valid = baseAnnual > 0;
    if (!valid) {
      warnings.push('배기량을 입력하면 자동차세가 계산됩니다.');
    }
    if (kind === 'ice' && ageRaw > CAR_TAX.ageMaxYears) {
      warnings.push('차령이 12년을 넘으면 12년으로 계산해 경감률 50%에서 멈춥니다(지방세법 제127조 제1항 제2호).');
    }
    if (kind === 'ev') {
      warnings.push('전기차 자동차세는 배기량·차령과 관계없이 연 100,000원 정액이며 차령 경감이 적용되지 않습니다.');
      warnings.push('연세액이 10만 원 이하라 지자체에 따라 6월 제1기분에 전액 고지(제2기분 5% 공제)될 수 있습니다.');
    }
    if (valid && autoTax <= 100000 && kind === 'ice') {
      warnings.push('연세액이 10만 원 이하인 차량은 지자체가 6월 제1기분에 전액을 부과할 수 있고, 이때 제2기분 세액의 5%를 공제합니다(지방세법 제128조 제4항).');
    }
    if (chosen.key === 'jun' || chosen.key === 'sep') {
      warnings.push('6월·9월 연납은 제2기분(7~12월)만 대상입니다. 6월 16~30일에 나오는 제1기분은 따로 납부해야 합니다.');
    }
    if (valid) {
      warnings.push('표준세율 기준입니다. 지자체 조례로 표준세율의 50%까지 더 높게 정할 수 있어 실제 고지액은 다를 수 있습니다(지방세법 제127조 제3항).');
    }

    return {
      valid: valid,
      kind: kind,
      cc: cc,
      ageYears: ageRaw,
      ageCapped: age,
      tier: tier,
      baseAnnual: baseAnnual,
      ageRatePct: ageRatePct,
      autoTax: autoTax,
      eduTax: eduTax,
      totalAnnual: totalAnnual,
      schedules: schedules,
      chosen: chosen,
      savings: totalAnnual - chosen.afterTotal,
      savingsPct: totalAnnual > 0 ? (totalAnnual - chosen.afterTotal) / totalAnnual * 100 : 0,
      warnings: warnings
    };
  }

  var CAR_ACQ = {
    year: 2026,
    vatDivisor: 1.1,             // 신차 과세표준 = 판매가(부가세 포함) ÷ 1.1
    types: {
      ice:      { key: 'ice',      label: '비영업용 승용 (내연기관)', ratePct: 7, passenger: true },
      ev:       { key: 'ev',       label: '전기차 (비영업용 승용)', ratePct: 7, passenger: true },
      hydrogen: { key: 'hydrogen', label: '수소전기차 (비영업용 승용)', ratePct: 7, passenger: true },
      compact:  { key: 'compact',  label: '경차 (1,000cc 미만·비영업용 승용)', ratePct: 4, passenger: true },
      van:      { key: 'van',      label: '비영업용 승합·화물', ratePct: 5, passenger: false },
      business: { key: 'business', label: '영업용 자동차', ratePct: 4, passenger: false }
    },
    compactLimit: 750000,
    compactUntilYear: 2027,
    // 전기차 취득세 감면 한도 — 2026-12-29 국회 본회의 통과(대안 2224184)·2026-12-31 공포(2027-01-01 시행)
    //   지방세특례제한법 제66조 제4항: 2029.12.31까지, 2026년 140만 → 2027년 90만 → 2028·2029년 70만 원
    evLimits: { 2026: 1400000, 2027: 900000, 2028: 700000, 2029: 700000 },
    evUntilYear: 2029,
    hydrogenLimit: 1400000,
    hydrogenUntilYear: 2027,
    multiChild3Limit: 1400000,
    multiChild2Limit: 700000,
    multiChildUntilYear: 2027,
    bondDiscountDefaultPct: 6    // 시세에 따라 매일 달라지는 예시값
  };

  function carTypeOf(key) {
    return CAR_ACQ.types[key] || CAR_ACQ.types.ice;
  }

  /**
   * 자동차 취득세 + 감면 + 공채 참고
   * @param {Object} input
   *   priceMode 'new' 신차(부가세 포함 가격) | 'base' 과세표준 직접
   *   price     가격 또는 과세표준(원)
   *   carType   'ice' | 'ev' | 'hydrogen' | 'compact' | 'van' | 'business'
   *   year      2026 | 2027 | 2028 | 2029 (취득 연도 — 전기차 감면 140만·90만·70만·70만 원)
   *   children  18세 미만 자녀 수(0·2·3 이상만 구분)
   *   cc        배기량(cc) — 공채 참고용
   *   bondRegion 'seoul' | 'gyeonggi' | 'other'
   *   bondDiscountPct 즉시 매도 할인율(%)
   */
  function carAcqCalc(input) {
    input = input || {};
    var T = CAR_ACQ;
    var typeKey = T.types[input.carType] ? input.carType : 'ice';
    var type = T.types[typeKey];
    var year = Math.round(toNum(input.year, 2026));
    if (year < 2026) year = 2026;
    var priceMode = input.priceMode === 'base' ? 'base' : 'new';
    var price = nonNeg(input.price);
    var base = priceMode === 'new' ? won(price / T.vatDivisor) : won(price);
    var kids = Math.round(nonNeg(input.children));
    var cc = Math.round(nonNeg(input.cc));
    var discountPct = Math.min(100, Math.max(0, toNum(input.bondDiscountPct, T.bondDiscountDefaultPct)));
    var warnings = [];

    var grossTax = base > 0 ? floorTo(base * type.ratePct / 100, 10) : 0;
    var candidates = [];

    if (typeKey === 'compact' && year <= T.compactUntilYear) {
      candidates.push({ key: 'compact', label: '경차 감면(75만 원 한도)', amount: Math.min(grossTax, T.compactLimit),
        note: '2027.12.31까지 취득분 · 1년 내 영업용 사용 시 추징' });
    }
    if (typeKey === 'ev') {
      var evLimit = T.evLimits[year] || 0;
      if (year <= T.evUntilYear && evLimit > 0) {
        candidates.push({ key: 'ev', label: '전기차 감면(' + comma(evLimit / 10000) + '만 원 한도)', amount: Math.min(grossTax, evLimit),
          note: year === 2026 ? '2026.12.31까지 취득분(인도일·잔금일 중 빠른 날)' : year + '년 취득분 · 법률 제22178호(2026-12-31 공포·2027-01-01 시행, 국회 대안 2224184)' });
      }
    }
    if (typeKey === 'hydrogen' && year <= T.hydrogenUntilYear) {
      candidates.push({ key: 'hydrogen', label: '수소전기차 감면(140만 원 한도)', amount: Math.min(grossTax, T.hydrogenLimit),
        note: '2027.12.31까지 취득분' });
    }
    if (type.passenger && kids > 0 && year <= T.multiChildUntilYear) {
      if (kids >= 3) {
        candidates.push({ key: 'child3', label: '다자녀 3명 이상 감면(140만 원 한도)', amount: Math.min(grossTax, T.multiChild3Limit),
          note: '18세 미만 자녀 3명 이상 · 6인승 이하 승용 140만 원 한도' });
      } else if (kids === 2) {
        var twoAmount = grossTax <= 1400000 ? floorTo(grossTax * 0.5, 10) : T.multiChild2Limit;
        candidates.push({ key: 'child2', label: '다자녀 2명 감면(50%·최대 70만 원)', amount: Math.min(grossTax, twoAmount),
          note: '18세 미만 자녀 2명 · 6인승 이하 승용 최대 70만 원' });
      }
    }

    var best = null;
    for (var c = 0; c < candidates.length; c++) {
      if (!best || candidates[c].amount > best.amount) best = candidates[c];
    }
    var reduction = best ? best.amount : 0;
    var reductionLabel = best ? best.label : '해당 없음';
    var tax = Math.max(0, grossTax - reduction);

    /* 공채 참고(비사업용 승용 신규등록) */
    var region = ['seoul', 'gyeonggi', 'other'].indexOf(input.bondRegion) >= 0 ? input.bondRegion : 'seoul';
    var bond = { region: region, computed: false, ratePct: 0, purchase: 0, discountPct: discountPct, discountCost: 0, note: '' };
    if (!type.passenger) {
      bond.note = '승합·화물·영업용의 공채는 지역·차종별 기준이 달라 이 계산에 포함하지 않았습니다.';
    } else if (typeKey === 'ev' || typeKey === 'hydrogen') {
      if (region === 'gyeonggi') {
        bond.computed = true;
        bond.note = '경기도는 전기·수소차 지역개발채권 매입을 면제합니다.';
      } else if (region === 'seoul') {
        bond.note = '서울은 전기·수소차를 차체 규격별(소형 9%·중형 12%·대형 20%)로 사고 250만 원까지 공제합니다. 규격을 확인해 따로 계산하세요.';
      } else {
        bond.note = '그 밖의 지역은 조례에 따라 공채 매입 기준이 다릅니다.';
      }
    } else if (region === 'seoul') {
      bond.computed = true;
      if (cc < 1000) { bond.ratePct = 0; bond.note = '경차(1,000cc 미만)는 공채 매입 대상이 아닙니다.'; }
      else if (cc < 1600) { bond.ratePct = 0; bond.note = '서울은 1,000cc 이상 1,600cc 미만 승용의 신규등록 공채를 2028.12.31까지 면제합니다.'; }
      else if (cc < 2000) { bond.ratePct = 12; bond.note = '서울 도시철도공채: 1,600cc 이상 2,000cc 미만 신규 12%'; }
      else { bond.ratePct = 20; bond.note = '서울 도시철도공채: 2,000cc 이상 신규 20%'; }
    } else if (region === 'gyeonggi') {
      bond.computed = true;
      if (cc <= 1600) { bond.ratePct = 0; bond.note = '경기도는 1,600cc 이하 승용의 지역개발채권 매입이 없습니다.'; }
      else if (cc <= 2000) { bond.ratePct = 8; bond.note = '경기 지역개발채권: 1,600cc 초과 2,000cc 이하 신규 8%'; }
      else { bond.ratePct = 12; bond.note = '경기 지역개발채권: 2,000cc 초과 신규 12%'; }
    } else {
      bond.note = '서울·경기 외 지역은 조례에 따라 0~20%로 다릅니다(부산·제주 등은 일시 면제, 대구·인천 5% 등).';
    }
    if (bond.computed) {
      bond.purchase = floorTo(base * bond.ratePct / 100, 10);
      bond.discountCost = floorTo(bond.purchase * discountPct / 100, 10);
    }
    var outlay = tax + bond.discountCost;

    var valid = base > 0;
    if (!valid) {
      warnings.push('차량 가격(또는 과세표준)을 입력하면 취득세가 계산됩니다.');
    }
    if (typeKey === 'ev' && year === 2026) {
      warnings.push('전기차 취득세 140만 원 감면은 2026년 12월 31일까지 취득분(인도일·잔금일 중 빠른 날)에 적용됩니다. 2027년 취득분부터는 2026-12-29 국회 본회의를 통과하고 2026-12-31 공포된 지방세특례제한법 일부개정(법률 제22178호, 2027-01-01 시행)에 따라 2027년 90만 원, 2028~2029년 70만 원으로 줄어 연장됩니다.');
    }
    if (typeKey === 'ev' && year >= 2027 && year <= 2029) {
      warnings.push(year + '년 전기차 취득세 감면은 2026-12-29 국회 본회의를 통과하고 2026-12-31 공포된 지방세특례제한법 일부개정(법률 제22178호·국회 대안 2224184, 2027-01-01 시행) 기준 ' + comma(T.evLimits[year] / 10000) + '만 원 한도입니다(2029년 12월 31일까지 취득분).');
    }
    if (typeKey === 'ev' && year > 2029) {
      warnings.push('전기차 취득세 감면은 2029년 12월 31일까지 취득분에만 적용됩니다.');
    }
    if (typeKey === 'ice' && candidates.length === 0) {
      warnings.push('하이브리드 취득세 감면(40만 원)은 2024.12.31에 종료되어 2026~2027년 취득분에는 감면이 없습니다.');
    }
    if (best && candidates.length > 1) {
      warnings.push('감면은 여러 개가 겹쳐도 가장 큰 것 하나만 적용됩니다(지방세특례제한법 제180조).');
    }
    if (grossTax > 0) {
      warnings.push('자동차 취득세에는 지방교육세·농어촌특별세가 붙지 않습니다. 지자체 조례로 표준세율을 ±50% 범위에서 달리 정할 수 있습니다.');
    }
    if (bond.computed && bond.purchase > 0) {
      warnings.push('공채 할인율 ' + discountPct + '%는 등록 당일 시세에 따라 달라지는 예시값입니다. 매입액 전체가 아니라 즉시 매도 시 할인 부담만 비용입니다.');
    }

    return {
      valid: valid,
      year: year,
      priceMode: priceMode,
      price: price,
      base: base,
      carType: typeKey,
      type: type,
      ratePct: type.ratePct,
      grossTax: grossTax,
      candidates: candidates,
      reduction: reduction,
      reductionLabel: reductionLabel,
      reductionNote: best ? best.note : '',
      tax: tax,
      bond: bond,
      outlay: outlay,
      warnings: warnings
    };
  }

  /* =========================================================
     16) 건강보험료 피부양자 · 임의계속가입 계산기 (insurance.html)
     ---------------------------------------------------------
     · 피부양자(2025.4.23. 개정 시행규칙 별표 1의2, 2026년 기준)
       - 소득: 합산소득(이자·배당·사업·근로·연금·기타) 연 2,000만 원 이하
       - 사업소득: 사업자등록 있으면 0원(없어야 함).
         사업자등록이 없으면 연 500만 원 이하, 장애인·국가유공자 등은
         사업자등록 여부와 관계없이 연 500만 원 이하까지 인정
       - 주택임대소득이 있으면 사업자등록 여부와 관계없이 제외
       - 재산: 재산세 과세표준 합계 5.4억 원 이하(초과~9억 이하이면 연소득
         1,000만 원 이하), 형제자매는 1.8억 원 이하
       - 부양요건: 형제자매는 미혼이며 30세 미만·65세 이상·장애인 등
     · 지역가입자(2026년)
       - 건강보험료율 7.19%, 장기요양보험료율 0.9448%(건강보험료의 13.14%)
       - 소득월액 = (사업·기타 + 이자·배당(합계 1,000만 원 초과 시 전액)
         + (근로·연금)×50%) ÷ 12 → × 7.19%
       - 소득월액 28만 원(연 336만 원) 이하: 소득분 하한 20,160원
       - 재산: 재산세 과세표준 + 무주택 전월세 평가액((보증금 + 월세×40)×30%)
         − 1억 원 − 주택금융부채 공제(최대 5,000만 원) → 60등급 점수 × 211.5원
       - 건강보험료 상한 4,591,740원, 하한 20,160원
       - 자동차 보험료는 2024년 2월분부터 폐지
     · 임의계속가입(국민건강보험법 제110조)
       - 퇴직 전 18개월 중 직장가입 기간 통산 1년 이상, 첫 지역보험료
         납부기한부터 2개월 내 신청, 퇴직 다음 날부터 최대 36개월
       - 보험료 = 최근 12개월 평균 보수월액 × 7.19% × 50%
         + 보수 외 소득 연 2,000만 원 초과분 × 7.19%(월 환산)
     ========================================================= */
  var INSURANCE = {
    year: 2026,
    ratePct: 7.19,
    ltcRatePct: 0.9448,
    pointWon: 211.5,
    incomeThreshold: 20000000,
    incomeThresholdHighProperty: 10000000,
    propertyLimit: 540000000,
    propertyLimitHigh: 900000000,
    siblingPropertyLimit: 180000000,
    businessLimit: 5000000,
    interestDividendExclude: 10000000,
    minPremium: 20160,
    maxPremium: 4591740,
    incomeMinThreshold: 3360000,
    propertyDeduction: 100000000,
    mortgageDeductionMax: 50000000,
    rentMultiplier: 40,
    rentalEvalRatePct: 30,
    siblingAgeMin: 30,
    siblingAgeMax: 65,
    voluntaryMonths: 36,
    voluntaryOtherIncomeThreshold: 20000000
  };

  /** 국민건강보험법 시행령 [별표 4] 재산보험료부과점수 (공제 후 금액, 만원) */
  var PROPERTY_POINTS = [
    [450, 22], [900, 44], [1350, 66], [1800, 97], [2250, 122], [2700, 146],
    [3150, 171], [3600, 195], [4050, 219], [4500, 244], [5020, 268], [5590, 294],
    [6220, 320], [6930, 344], [7710, 365], [8590, 386], [9570, 412], [10700, 439],
    [11900, 465], [13300, 490], [14800, 516], [16400, 535], [18300, 559], [20400, 586],
    [22700, 611], [25300, 637], [28100, 659], [31300, 681], [34900, 706], [38800, 731],
    [43200, 757], [48100, 785], [53600, 812], [59700, 841], [66500, 881], [74000, 921],
    [82400, 961], [91800, 1001], [103000, 1041], [114000, 1091], [127000, 1141], [142000, 1191],
    [158000, 1241], [176000, 1291], [196000, 1341], [218000, 1391], [242000, 1451], [270000, 1511],
    [300000, 1571], [330000, 1641], [363000, 1711], [399300, 1781], [439230, 1851], [483153, 1921],
    [531468, 1991], [584615, 2061], [643077, 2131], [707385, 2201], [778124, 2271], [Infinity, 2341]
  ];

  function propertyGradeOf(amountWon) {
    if (!(amountWon > 0)) return { grade: 0, points: 0 };
    var man = amountWon / 10000;
    for (var i = 0; i < PROPERTY_POINTS.length; i++) {
      if (man <= PROPERTY_POINTS[i][0]) return { grade: i + 1, points: PROPERTY_POINTS[i][1] };
    }
    return { grade: 60, points: 2341 };
  }

  /**
   * 피부양자 자격 판정 (2026년 기준)
   */
  function dependentCheck(input) {
    input = input || {};
    var I = INSURANCE;
    var relation = ['spouse', 'ascendant', 'descendant', 'sibling'].indexOf(input.relation) >= 0 ? input.relation : 'spouse';
    var isSibling = relation === 'sibling';
    var interestDiv = nonNeg(input.interestDiv);
    var business = nonNeg(input.business);
    var wage = nonNeg(input.wage);
    var pension = nonNeg(input.pension);
    var other = nonNeg(input.other);
    var property = nonNeg(input.propertyTaxBase);
    var disabled = !!input.disabled;
    var bizRegistered = !!input.bizRegistered;
    var rental = !!input.rentalIncome;
    var age = Math.round(nonNeg(input.age));
    var unmarried = input.unmarried !== false;

    var totalIncome = interestDiv + business + wage + pension + other;
    var checks = [];
    var reasons = [];

    /* 1) 합산소득 2,000만 원 */
    var incomePass = totalIncome <= I.incomeThreshold;
    checks.push({
      key: 'income', label: '합산소득 연 2,000만 원 이하',
      standard: '2,000만 원 이하', actual: comma(totalIncome) + '원', pass: incomePass
    });
    if (!incomePass) {
      reasons.push('합산소득이 ' + comma(totalIncome - I.incomeThreshold) + '원 초과했습니다(연 2,000만 원 이하).');
    }

    /* 2) 사업소득 */
    var businessLimit;
    var businessRule;
    if (disabled) {
      businessLimit = I.businessLimit;
      businessRule = '장애인·국가유공자 등: 사업자등록 여부와 관계없이 연 500만 원 이하';
      var bPassDisabled = business <= I.businessLimit;
      checks.push({
        key: 'business', label: '사업소득 기준',
        standard: businessRule, actual: comma(business) + '원', pass: bPassDisabled
      });
      if (!bPassDisabled) reasons.push('사업소득이 장애인·국가유공자 기준(연 500만 원)을 ' + comma(business - I.businessLimit) + '원 초과했습니다.');
      var businessPass = bPassDisabled;
    } else if (bizRegistered) {
      businessLimit = 0;
      businessRule = '사업자등록 있음: 사업소득 0원';
      var bPassReg = business <= 0;
      checks.push({
        key: 'business', label: '사업소득 기준',
        standard: businessRule, actual: comma(business) + '원', pass: bPassReg
      });
      if (!bPassReg) reasons.push('사업자등록이 있으면 사업소득이 없어야 합니다(현재 ' + comma(business) + '원).');
      businessPass = bPassReg;
    } else {
      businessLimit = I.businessLimit;
      businessRule = '사업자등록 없음: 사업소득 연 500만 원 이하';
      var bPassNo = business <= I.businessLimit;
      checks.push({
        key: 'business', label: '사업소득 기준',
        standard: businessRule, actual: comma(business) + '원', pass: bPassNo
      });
      if (!bPassNo) reasons.push('사업소득이 연 500만 원 기준을 ' + comma(business - I.businessLimit) + '원 초과했습니다(사업자등록 없음).');
      businessPass = bPassNo;
    }

    /* 3) 주택임대소득 */
    var rentalPass = !rental;
    checks.push({
      key: 'rental', label: '주택임대소득 없음',
      standard: '주택임대소득이 있으면 제외', actual: rental ? '있음' : '없음', pass: rentalPass
    });
    if (!rentalPass) {
      reasons.push('주택임대소득이 있으면 사업자등록 여부와 관계없이 피부양자에서 제외됩니다.');
    }

    /* 4) 재산 요건 */
    var propertyPass;
    var propertyStandard;
    if (isSibling) {
      propertyStandard = '형제자매: 재산세 과세표준 1.8억 원 이하';
      propertyPass = property <= I.siblingPropertyLimit;
      if (!propertyPass) {
        reasons.push('형제자매는 재산세 과세표준 합이 1.8억 원 이하여야 합니다(' + comma(property - I.siblingPropertyLimit) + '원 초과).');
      }
    } else if (property <= I.propertyLimit) {
      propertyStandard = '5.4억 원 이하';
      propertyPass = true;
    } else if (property <= I.propertyLimitHigh) {
      propertyStandard = '5.4억 초과~9억 이하: 연소득 1,000만 원 이하';
      propertyPass = totalIncome <= I.incomeThresholdHighProperty;
      if (!propertyPass) {
        reasons.push('재산세 과세표준이 5.4억 원을 넘어 연소득 1,000만 원 이하여야 합니다(' + comma(totalIncome - I.incomeThresholdHighProperty) + '원 초과).');
      }
    } else {
      propertyStandard = '9억 원 이하(5.4억 초과 시 연소득 1,000만 원 이하)';
      propertyPass = false;
      reasons.push('재산세 과세표준이 9억 원을 넘어 소득과 관계없이 피부양자 자격이 없습니다(' + comma(property - I.propertyLimitHigh) + '원 초과).');
    }
    checks.push({
      key: 'property', label: '재산세 과세표준 요건',
      standard: propertyStandard, actual: comma(property) + '원', pass: propertyPass
    });

    /* 5) 부양요건 — 형제자매 */
    var supportPass = true;
    if (isSibling) {
      var ageOk = age < I.siblingAgeMin || age >= I.siblingAgeMax || disabled;
      supportPass = unmarried && ageOk;
      checks.push({
        key: 'support', label: '형제자매 부양요건',
        standard: '미혼이며 30세 미만·65세 이상·장애인 등',
        actual: (unmarried ? '미혼' : '기혼') + ' · ' + age + '세' + (disabled ? ' · 장애인 등' : ''),
        pass: supportPass
      });
      if (!supportPass) {
        reasons.push('형제자매는 미혼이면서 30세 미만·65세 이상·장애인 등에 해당해야 피부양자가 될 수 있습니다.');
      }
    }

    var eligible = incomePass && businessPass && rentalPass && propertyPass && supportPass;
    return {
      valid: true,
      relation: relation,
      isSibling: isSibling,
      totalIncome: totalIncome,
      interestDiv: interestDiv,
      business: business,
      wage: wage,
      pension: pension,
      other: other,
      propertyTaxBase: property,
      bizRegistered: bizRegistered,
      rentalIncome: rental,
      disabled: disabled,
      age: age,
      unmarried: unmarried,
      businessLimit: businessLimit,
      businessRule: businessRule,
      incomePass: incomePass,
      businessPass: businessPass,
      rentalPass: rentalPass,
      propertyPass: propertyPass,
      supportPass: supportPass,
      eligible: eligible,
      checks: checks,
      reasons: reasons
    };
  }

  /**
   * 2026년 지역가입자 월 보험료
   */
  function regionalPremium(input) {
    input = input || {};
    var I = INSURANCE;
    var biz = nonNeg(input.bizIncome);
    var fin = nonNeg(input.finIncome);
    var wp = nonNeg(input.workPensionIncome);
    var finIncluded = fin > I.interestDividendExclude ? fin : 0;
    var evaluated = biz + finIncluded + wp * 0.5;
    var monthly = evaluated / 12;
    var floorApplied = evaluated <= I.incomeMinThreshold;
    var incomePremium = floorApplied ? I.minPremium : floorTo(monthly * I.ratePct / 100, 10);

    var jeonse = nonNeg(input.jeonseDeposit);
    var rent = nonNeg(input.monthlyRent);
    var rentalEval = won((jeonse + rent * I.rentMultiplier) * I.rentalEvalRatePct / 100);
    var mortgage = Math.min(nonNeg(input.mortgageDeduction), I.mortgageDeductionMax);
    var propertyBase = nonNeg(input.propertyTaxBase) + rentalEval - I.propertyDeduction - mortgage;
    if (propertyBase < 0) propertyBase = 0;
    var g = propertyGradeOf(propertyBase);
    var propertyPremium = floorTo(g.points * I.pointWon, 10);

    var health = incomePremium + propertyPremium;
    var capped = false;
    if (health > I.maxPremium) { health = I.maxPremium; capped = true; }
    if (health < I.minPremium) health = I.minPremium;
    var ltc = floorTo(health * I.ltcRatePct / I.ratePct, 10);
    var total = health + ltc;

    return {
      valid: true,
      evaluated: evaluated,
      incomeMonthly: monthly,
      finIncluded: finIncluded,
      incomeFloorApplied: floorApplied,
      incomePremium: incomePremium,
      rentalEval: rentalEval,
      propertyBase: won(propertyBase),
      grade: g.grade,
      points: g.points,
      propertyPremium: propertyPremium,
      health: health,
      capped: capped,
      ltc: ltc,
      total: total
    };
  }

  /**
   * 2026년 임의계속가입 월 보험료
   */
  function voluntaryContinue(input) {
    input = input || {};
    var I = INSURANCE;
    var eligible = input.eligible !== false;
    var wage = nonNeg(input.avgMonthlyWage);
    var baseHealth = floorTo(wage * I.ratePct / 100 * 0.5, 10);
    var biz = nonNeg(input.bizIncome);
    var fin = nonNeg(input.finIncome);
    var wp = nonNeg(input.workPensionIncome);
    var finIncluded = fin > I.interestDividendExclude ? fin : 0;
    var otherIncome = biz + finIncluded + wp * 0.5;
    var excess = Math.max(0, otherIncome - I.voluntaryOtherIncomeThreshold);
    var extraHealth = floorTo(excess / 12 * I.ratePct / 100, 10);
    var health = baseHealth + extraHealth;
    var ltc = floorTo(health * I.ltcRatePct / I.ratePct, 10);
    return {
      valid: wage > 0,
      eligible: eligible,
      avgMonthlyWage: wage,
      baseHealth: baseHealth,
      otherIncome: otherIncome,
      excess: excess,
      extraHealth: extraHealth,
      health: health,
      ltc: ltc,
      total: health + ltc
    };
  }

  /**
   * 지역가입자 vs 임의계속가입 비교
   */
  function insuranceCompare(input) {
    var v = voluntaryContinue(input);
    var r = regionalPremium(input);
    var comparable = v.valid && v.eligible;
    var diff = comparable ? v.total - r.total : 0;
    var cheaper = 'regional';
    if (comparable && v.total < r.total) cheaper = 'voluntary';
    return {
      valid: v.valid || nonNeg(input && input.propertyTaxBase) > 0 || nonNeg(input && input.bizIncome) > 0 || nonNeg(input && input.finIncome) > 0 || nonNeg(input && input.workPensionIncome) > 0,
      comparable: comparable,
      voluntary: v,
      regional: r,
      diff: diff,
      cheaper: cheaper,
      monthlyGap: Math.abs(diff),
      total36: Math.abs(diff) * INSURANCE.voluntaryMonths
    };
  }


  /* =========================================================
     10) 부가가치세 — 일반과세자 vs 간이과세자 (vat.html)
     ---------------------------------------------------------
     2026년 기준(부가가치세법·같은 법 시행령, 2026.1.2.·2026.4.1. 시행)
       · 일반과세자: 납부세액 = 매출세액(공급가액 × 10%)
                     − 매입세액(세금계산서 수취 공급가액 × 10%)
         - 매입세액이 매출세액보다 크면 환급세액
         - 신용카드매출전표·현금영수증 발급분 세액공제: 발급금액 × 1.3%
           (2026.12.31.까지, 연 1,000만 원 한도) — 주로 소비자 대상 사업자
           및 영수증 발급 간이과세자(법 제46조)
       · 간이과세자: 직전 연도 공급대가 1억 400만 원 미만(시행령 제109조)
         - 납부세액 = 공급대가 × 업종별 부가가치율(15·20·25·30·40%) × 10%
                       − 매입세금계산서 등 수취분 공급대가 × 0.5%
           (시행령 제111조②, 법 제63조②③)
         - 공제 합계가 납부세액을 넘는 부분은 없는 것으로 봄(환급 없음, 제63조⑥)
         - 해당 과세기간 공급대가 4,800만 원 미만 → 납부의무 면제(제69조)
       · 공급가액·부가세 분리: 합계 ÷ 1.1 → 공급가액(원 단위 반올림),
         부가세 = 합계 − 공급가액
       · 신고 일정: 일반 1기 확정 7.25 · 2기 확정 다음 해 1.25
         (예정 4.25·10.25 고지), 간이 1년분 다음 해 1.25
         (예정부과 7.25, 직전 납부세액의 50%)
     ========================================================= */
  var VAT = {
    year: 2026,
    rate: 0.10,
    simplifiedThreshold: 104000000,   // 직전 연도 공급대가 1억 400만 원 미만
    exemptionThreshold: 48000000,     // 해당 과세기간 공급대가 4,800만 원 미만 납부의무 면제
    purchaseDeductionRate: 0.005,     // 간이과세 매입세금계산서 등 수취분 공급대가 × 0.5%
    cardRate: 0.013,                  // 신용카드·현금영수증 매출 세액공제 1.3% (2027.12.31.까지 — 법률 제22149호로 1년 연장)
    cardLimit: 10000000,              // 연 1,000만 원 한도 (2027.12.31.까지)
    cardRate2028: 0.01,               // 2028.1.1.부터 1%
    cardLimit2028: 5000000,           // 2028.1.1.부터 연 500만 원
    industries: [
      { key: 'retail', label: '소매업·음식점업·재생용 재료수집 및 판매업', ratePct: 15 },
      { key: 'manufacture', label: '제조업·농업·임업·어업·소화물 전문 운송업', ratePct: 20 },
      { key: 'lodging', label: '숙박업', ratePct: 25 },
      { key: 'construction', label: '건설업·운수·창고업·정보통신업·그 밖의 서비스업', ratePct: 30 },
      { key: 'finance', label: '금융·보험·전문·과학·기술·사업시설관리·부동산 관련 서비스업·부동산임대업', ratePct: 40 }
    ]
  };

  function vatIndustryOf(key) {
    var k = String(key == null ? '' : key);
    for (var i = 0; i < VAT.industries.length; i++) {
      if (VAT.industries[i].key === k) return VAT.industries[i];
    }
    return VAT.industries[0];
  }

  /** 공급가액 ↔ 부가세 포함 금액 분리 (합계 ÷ 1.1) */
  function vatSplit(amount, mode) {
    var a = nonNeg(amount);
    var supply, vat, total;
    if (String(mode) === 'total') {
      total = won(a);
      supply = won(a / 1.1);
      vat = total - supply;
    } else {
      supply = won(a);
      vat = won(supply * VAT.rate);
      total = supply + vat;
    }
    return { supply: supply, vat: vat, total: total };
  }

  /**
   * 부가가치세 — 일반과세자 vs 간이과세자 계산
   * @param {Object} input { bizType: 'general'|'simplified', amountMode: 'supply'|'total',
   *   sales, industry, purchases, cardSales, cardEligible }
   */
  function vatCalc(input) {
    input = input || {};
    var selectedType = String(input.bizType) === 'simplified' ? 'simplified' : 'general';
    var mode = String(input.amountMode) === 'total' ? 'total' : 'supply';
    var salesInput = nonNeg(input.sales);
    var split = vatSplit(salesInput, mode);
    var supply = split.supply;
    var salesVat = split.vat;
    var total = split.total;

    var purchaseSupply = nonNeg(input.purchases);
    var purchaseVat = won(purchaseSupply * VAT.rate);
    var purchaseTotal = purchaseSupply + purchaseVat;
    var cardSales = nonNeg(input.cardSales);
    var cardEligible = input.cardEligible !== false;

    var ind = vatIndustryOf(input.industry);
    var valueRate = ind.ratePct / 100;

    /* 일반과세자 */
    var generalOutput = won(supply * VAT.rate);
    var generalDiff = generalOutput - purchaseVat;
    var cardCreditCap = cardEligible ? Math.min(won(cardSales * VAT.cardRate), VAT.cardLimit) : 0;
    var generalCardCredit = 0;
    var generalRefund = 0;
    var generalTax = 0;
    if (generalDiff < 0) {
      generalRefund = -generalDiff;
    } else {
      generalCardCredit = Math.min(cardCreditCap, generalDiff);
      generalTax = generalDiff - generalCardCredit;
    }
    var generalNet = generalTax - generalRefund;

    /* 간이과세자 */
    var simplifiedOutput = won(total * valueRate * VAT.rate);
    var simplifiedPurchaseDeduction = won(purchaseTotal * VAT.purchaseDeductionRate);
    var simplifiedReceiptIssuer = total < VAT.exemptionThreshold;
    var simplifiedBaseTax = Math.max(0, simplifiedOutput - simplifiedPurchaseDeduction);
    var simplifiedCardCredit = (cardEligible && simplifiedReceiptIssuer)
      ? Math.min(won(cardSales * VAT.cardRate), VAT.cardLimit, simplifiedBaseTax)
      : 0;
    var simplifiedBeforeExemption = simplifiedBaseTax - simplifiedCardCredit;
    if (simplifiedBeforeExemption < 0) simplifiedBeforeExemption = 0;
    var simplifiedExempt = total < VAT.exemptionThreshold;
    var simplifiedTax = simplifiedExempt ? 0 : simplifiedBeforeExemption;
    var simplifiedApplicable = total < VAT.simplifiedThreshold;

    /* 비교 */
    var diffSigned = simplifiedTax - generalNet; // < 0 이면 간이과세자가 유리
    var winner = diffSigned < 0 ? 'simplified' : (diffSigned > 0 ? 'general' : 'tie');

    var warnings = [];
    if (salesInput <= 0) {
      warnings.push('연간 매출액을 입력하면 부가가치세를 계산합니다.');
    }
    if (salesInput > 0 && total >= VAT.simplifiedThreshold) {
      warnings.push('연 매출(공급대가)이 1억 400만 원 이상입니다. 간이과세 기준(직전 연도 공급대가 1억 400만 원 미만)을 넘으면 일반과세자로 전환되므로, 간이과세 금액은 참고용 비교값입니다.');
    }
    if (salesInput > 0 && simplifiedExempt) {
      warnings.push('공급대가가 4,800만 원 미만이라 간이과세자는 납부의무가 면제됩니다(신고 의무는 남습니다).');
    }
    if (generalRefund > 0) {
      warnings.push('매입세액이 매출세액보다 많아 일반과세자는 ' + comma(generalRefund) + '원 환급 대상입니다(환급세액).');
    }
    if (cardEligible && cardSales > 0 && won(cardSales * VAT.cardRate) > VAT.cardLimit) {
      warnings.push('신용카드·현금영수증 매출 세액공제는 연 1,000만 원 한도(2026년까지)가 적용됩니다.');
    }

    return {
      valid: salesInput > 0,
      warnings: warnings,
      year: VAT.year,
      bizType: selectedType,
      amountMode: mode,
      salesInput: won(salesInput),
      supply: supply,
      salesVat: salesVat,
      total: total,
      purchaseSupply: purchaseSupply,
      purchaseVat: purchaseVat,
      purchaseTotal: purchaseTotal,
      purchaseDeduction: simplifiedPurchaseDeduction,
      cardSales: cardSales,
      cardEligible: cardEligible,
      cardCreditCap: cardCreditCap,
      cardLimit: VAT.cardLimit,
      cardRatePct: VAT.cardRate * 100,
      industryKey: ind.key,
      industryLabel: ind.label,
      valueRatePct: ind.ratePct,
      general: {
        output: generalOutput,
        inputVat: purchaseVat,
        beforeCredit: Math.max(0, generalDiff),
        cardCredit: generalCardCredit,
        tax: generalTax,
        refund: generalRefund,
        net: generalNet,
        effectivePct: total > 0 ? Math.round(generalNet / total * 10000) / 100 : 0
      },
      simplified: {
        base: total,
        output: simplifiedOutput,
        purchaseDeduction: simplifiedPurchaseDeduction,
        cardCredit: simplifiedCardCredit,
        beforeExemption: simplifiedBeforeExemption,
        exempt: simplifiedExempt,
        applicable: simplifiedApplicable,
        tax: simplifiedTax,
        net: simplifiedTax,
        effectivePct: total > 0 ? Math.round(simplifiedTax / total * 10000) / 100 : 0
      },
      winner: winner,
      diff: Math.abs(diffSigned),
      diffSigned: diffSigned,
      simplifiedThreshold: VAT.simplifiedThreshold,
      exemptionThreshold: VAT.exemptionThreshold
    };
  }

  /* =========================================================
     11) 근로장려금·자녀장려금 모의계산 (eitc.html)
     ---------------------------------------------------------
     2026년 신청(2025년 귀속) 기준 — 조세특례제한법 제100조의3~제100조의7,
     제100조의28~제100조의31, 같은 법 시행령 제100조의3·별표 11·11의2
       · 근로장려금: 단독 2,200만·홑벌이 3,200만·맞벌이 4,400만 원 미만
           - 점증: 단독 400만·홑벌이 700만·맞벌이 800만 원까지
             (최대액 × 총급여액 등 ÷ 점증 상한)
           - 평탄: 단독 900만·홑벌이 1,400만·맞벌이 1,700만 원까지 최대액
             (단독 165만·홑벌이 285만·맞벌이 330만 원)
           - 점감: 기준금액까지 최대액 × (기준금액 − 총급여액 등) ÷ (기준금액 − 평탄 상한)
       · 자녀장려금: 부양자녀(18세 미만), 총소득 7,000만 원 미만,
         자녀 1인당 100만~50만 원(홑벌이 2,100만·맞벌이 2,500만 원부터 점감)
       · 재산: 가구원 합계 2.4억 원 미만(1.7억~2.4억은 50% 감액, 부채 차감 없음)
       · 기한 후 신청: 95% 지급(5% 감액)
       · 최소 지급(제100조의7③): 감액 후 1.5만 원 미만 0원 ·
         점증 1.5만~10만 원은 10만 원 · 점감 1.5만~3만 원은 3만 원
       · 실제 결정액은 시행령 별표 11·11의2 산정표(구간별 1,000원 단위)로
         정해져 산식 계산값과 수천 원 차이가 날 수 있음 (10원 미만 절사)
     ========================================================= */
  var EITC = {
    year: 2026,
    incomeYear: 2025,
    households: [
      { key: 'single', label: '단독가구', incomeLimit: 22000000, max: 1650000, rampEnd: 4000000, flatEnd: 9000000 },
      { key: 'singleEarner', label: '홑벌이가구', incomeLimit: 32000000, max: 2850000, rampEnd: 7000000, flatEnd: 14000000 },
      { key: 'dualEarner', label: '맞벌이가구', incomeLimit: 44000000, max: 3300000, rampEnd: 8000000, flatEnd: 17000000 }
    ],
    child: {
      incomeLimit: 70000000,
      maxPerChild: 1000000,
      minPerChild: 500000,
      taperUnit: 50,
      flatEnd: { singleEarner: 21000000, dualEarner: 25000000 },
      taperDenom: { singleEarner: 4900, dualEarner: 4500 }
    },
    property: { limit: 240000000, cut: 170000000, cutRate: 0.5 },
    lateRate: 0.95,
    minAmount: 15000,
    minRamp: 100000,
    minTaper: 30000,
    preview2027: {
      single: { incomeLimit: 26000000, max: 1800000 },
      singleEarner: { incomeLimit: 37000000, max: 3100000 },
      dualEarner: { incomeLimit: 52000000, max: 3600000 }
    }
  };

  function eitcHouseholdOf(key) {
    var k = String(key == null ? '' : key);
    for (var i = 0; i < EITC.households.length; i++) {
      if (EITC.households[i].key === k) return EITC.households[i];
    }
    return EITC.households[1];
  }

  function eitcFloor10(n) {
    if (!isFinite(n)) return 0;
    return Math.floor((n + 1e-7) / 10) * 10;
  }

  function eitcSegmentOf(h, income) {
    if (income <= 0 || income >= h.incomeLimit) return 'none';
    if (income < h.rampEnd) return 'ramp';
    if (income < h.flatEnd) return 'flat';
    return 'taper';
  }

  /** 근로장려금 산정식 (조특법 제100조의5①) — 감액 전 */
  function eitcBaseCalc(h, income) {
    var segment = eitcSegmentOf(h, income);
    if (segment === 'none') return { amount: 0, segment: segment };
    var amt;
    if (segment === 'ramp') amt = h.max * income / h.rampEnd;
    else if (segment === 'flat') amt = h.max;
    else amt = h.max * (h.incomeLimit - income) / (h.incomeLimit - h.flatEnd);
    return { amount: eitcFloor10(amt), segment: segment };
  }

  /** 자녀장려금 1명당 금액 (조특법 제100조의29①) — 감액 전 */
  function eitcChildPerChild(householdKey, income) {
    var k = String(householdKey == null ? '' : householdKey);
    if (k !== 'singleEarner' && k !== 'dualEarner') return 0;
    var C = EITC.child;
    if (income <= 0 || income >= C.incomeLimit) return 0;
    var flatEnd = C.flatEnd[k];
    var denom = C.taperDenom[k];
    if (income < flatEnd) return C.maxPerChild;
    var per = C.maxPerChild - (income - flatEnd) * C.taperUnit / denom;
    if (per < C.minPerChild) per = C.minPerChild;
    return eitcFloor10(per);
  }

  /** 최소 지급 규칙 (조특법 제100조의7③) — 재산·기한 후 감액 반영 후 금액에 적용 */
  function eitcDecide(amount, segment) {
    if (amount < EITC.minAmount) return 0;
    if (segment === 'ramp' && amount < EITC.minRamp) return EITC.minRamp;
    if (segment === 'taper' && amount < EITC.minTaper) return EITC.minTaper;
    return eitcFloor10(amount);
  }

  /**
   * 근로장려금·자녀장려금 모의계산
   * @param {Object} input { household: 'single'|'singleEarner'|'dualEarner',
   *   income (총급여액 등), otherIncome (이자·배당·연금·기타), children, property, late }
   */
  function eitcCalc(input) {
    input = input || {};
    var h = eitcHouseholdOf(input.household);
    var income = nonNeg(input.income);
    var otherIncome = nonNeg(input.otherIncome);
    var totalIncome = income + otherIncome;
    var children = Math.max(0, Math.min(10, Math.round(toNum(input.children, 0))));
    var property = nonNeg(input.property);
    var late = !!input.late;
    var lateFactor = late ? EITC.lateRate : 1;

    var propertyOverLimit = property >= EITC.property.limit;
    var propertyFactor = propertyOverLimit ? 0 : (property >= EITC.property.cut ? EITC.property.cutRate : 1);

    /* 근로장려금 */
    var eitcIncomeOk = totalIncome < h.incomeLimit;
    var eitcEligible = income > 0 && eitcIncomeOk && !propertyOverLimit;
    var ebase = eitcBaseCalc(h, income);
    var eitcRaw = ebase.amount;
    var eitcAfterProperty = eitcFloor10(eitcRaw * propertyFactor);
    var eitcAfterLate = eitcFloor10(eitcAfterProperty * lateFactor);
    var eitcFinal = eitcEligible ? eitcDecide(eitcAfterLate, ebase.segment) : 0;

    /* 자녀장려금 */
    var perChild = eitcChildPerChild(h.key, income);
    var ctcIncomeOk = h.key !== 'single' && totalIncome < EITC.child.incomeLimit;
    var ctcEligible = income > 0 && children > 0 && ctcIncomeOk && !propertyOverLimit && perChild > 0;
    var ctcRaw = ctcEligible ? perChild * children : 0;
    var ctcAfterProperty = eitcFloor10(ctcRaw * propertyFactor);
    var ctcAfterLate = eitcFloor10(ctcAfterProperty * lateFactor);
    var ctcFinal = ctcEligible ? ctcAfterLate : 0;

    var total = eitcFinal + ctcFinal;

    var segmentLabels = { ramp: '점증구간', flat: '평탄구간(최대)', taper: '점감구간', none: '해당 없음' };

    var warnings = [];
    if (income <= 0) {
      warnings.push('총급여액 등(근로소득 총급여 + 사업소득×업종별 조정률 + 종교인소득)을 입력하면 예상 장려금을 계산합니다.');
    }
    if (propertyOverLimit) {
      warnings.push('가구원 재산 합계액이 2억 4천만 원 이상이라 근로·자녀장려금 신청 자격이 없습니다(부채는 차감하지 않음).');
    }
    if (income > 0 && !eitcIncomeOk) {
      warnings.push('총소득이 근로장려금 기준금액(' + comma(h.incomeLimit) + '원) 이상이라 근로장려금은 대상이 아닙니다.' +
        (ctcFinal > 0 ? ' 자녀장려금(기준 7,000만 원)은 별도로 계산했습니다.' : ''));
    }
    if (h.key === 'dualEarner' && income > 0 && income < 6000000) {
      warnings.push('맞벌이가구는 신청인과 배우자 각각의 총급여액 등이 300만 원 이상(부부 합산 600만 원 이상)이어야 합니다. 한쪽이 300만 원 미만이면 홑벌이가구로 선택하세요.');
    }
    if (h.key === 'single' && children > 0) {
      warnings.push('단독가구는 부양자녀가 있으면 단독가구가 될 수 없습니다(홑벌이·맞벌이로 선택). 자녀장려금은 단독가구에 해당하지 않습니다.');
    }
    if (propertyFactor === 0.5) {
      warnings.push('재산 합계액이 1억 7천만 원 이상 2억 4천만 원 미만이라 산정액의 50%만 지급합니다.');
    }

    /* 연간 산정액 곡선 (차트용) */
    var curve = [];
    var step = 1000000;
    var points = Math.round(h.incomeLimit / step);
    for (var i = 0; i <= points; i++) {
      var w = i * step;
      var b = eitcBaseCalc(h, w);
      var after = eitcFloor10(eitcFloor10(b.amount * propertyFactor) * lateFactor);
      var val = (w >= h.incomeLimit || propertyOverLimit) ? 0 : eitcDecide(after, b.segment);
      curve.push({ income: w, amount: val, segment: b.segment });
    }

    /* 소득 구간별 비교표 (8개 대표 소득) */
    function sampleAt(w) {
      var b2 = eitcBaseCalc(h, w);
      var eAmt = propertyOverLimit ? 0 : eitcDecide(eitcFloor10(eitcFloor10(b2.amount * propertyFactor) * lateFactor), b2.segment);
      var per = eitcChildPerChild(h.key, w);
      var cAmt = 0;
      if (!propertyOverLimit && h.key !== 'single' && children > 0 && per > 0) {
        cAmt = eitcFloor10(eitcFloor10(per * children * propertyFactor) * lateFactor);
      }
      return { income: w, segment: b2.segment, eitc: eAmt, ctc: cAmt, total: eAmt + cAmt };
    }
    var taperLen = h.incomeLimit - h.flatEnd;
    var sampleIncomes = [
      h.rampEnd / 2,
      h.rampEnd,
      (h.rampEnd + h.flatEnd) / 2,
      h.flatEnd,
      h.flatEnd + taperLen * 0.25,
      h.flatEnd + taperLen * 0.5,
      h.flatEnd + taperLen * 0.75,
      h.incomeLimit - 100000
    ];
    var samples = [];
    for (var s = 0; s < sampleIncomes.length; s++) {
      samples.push(sampleAt(Math.round(sampleIncomes[s] / 10000) * 10000));
    }

    return {
      valid: income > 0,
      warnings: warnings,
      year: EITC.year,
      incomeYear: EITC.incomeYear,
      household: h.key,
      householdLabel: h.label,
      incomeLimit: h.incomeLimit,
      maxEitc: h.max,
      rampEnd: h.rampEnd,
      flatEnd: h.flatEnd,
      income: income,
      otherIncome: otherIncome,
      totalIncome: totalIncome,
      children: children,
      property: property,
      late: late,
      lateFactor: lateFactor,
      propertyFactor: propertyFactor,
      propertyReduced: propertyFactor === 0.5,
      propertyOverLimit: propertyOverLimit,
      segment: ebase.segment,
      segmentLabel: segmentLabels[ebase.segment],
      eitc: {
        eligible: eitcEligible,
        incomeOk: eitcIncomeOk,
        raw: eitcRaw,
        afterProperty: eitcAfterProperty,
        afterLate: eitcAfterLate,
        final: eitcFinal
      },
      ctc: {
        eligible: ctcEligible,
        incomeOk: ctcIncomeOk,
        perChild: perChild,
        children: children,
        raw: ctcRaw,
        afterProperty: ctcAfterProperty,
        afterLate: ctcAfterLate,
        final: ctcFinal,
        incomeLimit: EITC.child.incomeLimit,
        flatEnd: h.key === 'single' ? 0 : EITC.child.flatEnd[h.key],
        taperDenom: h.key === 'single' ? 0 : EITC.child.taperDenom[h.key],
        maxPerChild: EITC.child.maxPerChild,
        minPerChild: EITC.child.minPerChild
      },
      total: total,
      curve: curve,
      samples: samples,
      propertyLimit: EITC.property.limit,
      propertyCut: EITC.property.cut,
      lateRate: EITC.lateRate,
      preview2027: EITC.preview2027[h.key] || null
    };
  }

  /* =========================================================
     21) 정책대출 비교 — 내집마련 디딤돌 · 신생아 특례 · 보금자리론 · 버팀목 (housing-loan.html)
     ---------------------------------------------------------
     2026년 11~12월 공시·고시 + 2027.1.1 신규 접수분 순자산 기준
       · 내집마련 디딤돌 (HF 2026-11-01 공시, 국토교통부 고시)
           일반 6,000만 / 생애최초·2자녀 이상 7,000만 / 신혼 8,500만 원 이하
           주택가격 5억(신혼·2자녀 이상 6억) 이하, 한도 2억·생애최초 2.4억·신혼·2자녀 3.2억
           LTV 70%(생애최초 80%, 수도권·규제지역 70%), DTI 60%, 만기 10·15·20·30년
       · 신생아 특례 디딤돌·버팀목 (국토교통부 고시 2026-11-26)
           접수일 기준 2년 내 출산(2023.1.1 이후 출생아), 소득 1.3억(맞벌이 2억, 각 1.3억 이하)
           디딤돌: 한도 4억, 주택 9억 이하, 특례금리 1.80~4.50%(10~30년)
           버팀목: 한도 2.4억, 보증금 수도권 5억·지방 4억 이하, 특례금리 1.30~4.30%
       · 보금자리론 아낌e (HF 2026-12-02 공시) — 특례보금자리론은 2024.1.29 종료
           소득 7,000만(신혼 8,500만·1자녀 9,000만·다자녀 1억), 주택 6억 이하
           한도 3.6억·다자녀 4억·생애최초 4.2억, LTV 70%(생애최초 80%·수도권 70%), DTI 60%, 만기 10~50년
           금리 5.00~5.30%(10~50년), 규제지역 +0.2%p(미반영)
       · 버팀목 전세대출 (국토교통부 고시 2026-10-19)
           소득 5,000만(신혼 7,500만·2자녀 이상 6,000만), 보증금 수도권 3억·지방 2억(신혼·2자녀 4억·3억)
           한도 수도권 1.2억·지방 0.8억(신혼·2자녀 2.5억·1.6억), 보증금의 70%(신혼·2자녀 80%)
           금리 2.5~3.5%(신혼부부 전용 1.9~3.3%), 지방 -0.2%p
       · 순자산 기준: 구입자금 5.11억(2026)→5.39억(2027.1.1 접수분~),
                     전월세자금 3.45억(2026)→3.74억(2027.1.1 접수분~)
       · 우대금리: 공시·상품 안내 기준을 반영(상한·하한 있음). 실제 적용은 은행 심사에 따름.
       · 체증식: 매년 3%씩 월 상환액이 늘어나는 모델(현재가치 합계 = 원금이 되도록 첫해 금액 역산).
     ========================================================= */
  var HOUSING_LOAN = {
    updated: '2026년 11~12월 공시 기준',
    graduatedStepPct: 3,
    netAsset: {
      purchase: { 2026: 511000000, 2027: 539000000 },
      rent: { 2026: 345000000, 2027: 374000000 }
    },
    products: {
      didimdol: { key: 'didimdol', mode: 'purchase', label: '내집마련 디딤돌대출', shortLabel: '내집마련 디딤돌' },
      newbornDidimdol: { key: 'newbornDidimdol', mode: 'purchase', label: '신생아 특례 디딤돌대출', shortLabel: '신생아 특례 디딤돌' },
      bogeumjari: { key: 'bogeumjari', mode: 'purchase', label: '보금자리론(아낌e)', shortLabel: '보금자리론' },
      buttimok: { key: 'buttimok', mode: 'rent', label: '버팀목 전세자금대출', shortLabel: '버팀목' },
      newbornButtimok: { key: 'newbornButtimok', mode: 'rent', label: '신생아 특례 버팀목대출', shortLabel: '신생아 특례 버팀목' }
    },
    /* 디딤돌 [10년, 15년, 20년, 30년] — HF 2026-11-01 공시 */
    didimdolRates: [
      { max: 20000000, r: [2.85, 2.95, 3.05, 3.10] },
      { max: 40000000, r: [3.20, 3.30, 3.40, 3.45] },
      { max: 70000000, r: [3.55, 3.65, 3.75, 3.85] },
      { max: 85000000, r: [3.90, 4.00, 4.10, 4.15] }
    ],
    /* 신생아 특례 디딤돌 [10년, 15년, 20년, 30년] — 2026-11-26 고시 */
    newbornDidimdolRates: [
      { max: 20000000, r: [1.80, 1.90, 2.00, 2.05] },
      { max: 40000000, r: [2.15, 2.25, 2.35, 2.40] },
      { max: 60000000, r: [2.40, 2.50, 2.60, 2.65] },
      { max: 85000000, r: [2.65, 2.75, 2.85, 2.90] },
      { max: 100000000, r: [2.90, 3.00, 3.10, 3.20] },
      { max: 130000000, r: [3.20, 3.30, 3.40, 3.50] },
      { max: 150000000, r: [3.50, 3.60, 3.70, 3.80] },
      { max: 170000000, r: [3.85, 3.95, 4.05, 4.15] },
      { max: 200000000, r: [4.20, 4.30, 4.40, 4.50] }
    ],
    /* 보금자리론 아낌e — HF 2026-12-02 공시 (u·t는 +0.1%p) */
    bogeumjariRates: { 10: 5.00, 15: 5.10, 20: 5.15, 30: 5.20, 40: 5.25, 50: 5.30 },
    /* 버팀목 일반 [보증금 5천 이하, 5천~1억, 1억 초과] — 2026-10-19 고시 */
    buttimokRates: [
      { max: 20000000, r: [2.5, 2.6, 2.7] },
      { max: 40000000, r: [2.7, 2.8, 2.9] },
      { max: 60000000, r: [3.0, 3.1, 3.2] }
    ],
    /* 신혼부부 전용 버팀목 [5천 이하, 5천~1억, 1억~1.5억, 1.5억 초과] */
    newlywedButtimokRates: [
      { max: 20000000, r: [1.9, 2.0, 2.1, 2.2] },
      { max: 40000000, r: [2.2, 2.3, 2.4, 2.5] },
      { max: 60000000, r: [2.6, 2.7, 2.8, 2.9] },
      { max: 75000000, r: [3.0, 3.1, 3.2, 3.3] }
    ],
    /* 신생아 특례 버팀목 [5천 이하, 5천~1억, 1억~1.5억, 1.5억 초과] — 2026-11-26 고시 */
    newbornButtimokRates: [
      { max: 20000000, r: [1.30, 1.40, 1.50, 1.60] },
      { max: 40000000, r: [1.60, 1.70, 1.80, 1.90] },
      { max: 60000000, r: [1.90, 2.00, 2.10, 2.20] },
      { max: 75000000, r: [2.20, 2.30, 2.40, 2.50] },
      { max: 100000000, r: [2.55, 2.65, 2.75, 2.85] },
      { max: 130000000, r: [2.90, 3.00, 3.10, 3.20] },
      { max: 150000000, r: [3.25, 3.35, 3.45, 3.55] },
      { max: 170000000, r: [3.60, 3.70, 3.80, 3.90] },
      { max: 200000000, r: [4.00, 4.10, 4.20, 4.30] }
    ]
  };

  function hlBandRate(bands, income, col) {
    if (!bands || !bands.length) return 0;
    for (var i = 0; i < bands.length; i++) {
      if (income <= bands[i].max) {
        var row = bands[i].r;
        return row[Math.min(col, row.length - 1)];
      }
    }
    var last = bands[bands.length - 1].r;
    return last[Math.min(col, last.length - 1)];
  }

  function hlYearCol(years) {
    if (years <= 10) return 0;
    if (years <= 15) return 1;
    if (years <= 20) return 2;
    return 3;
  }

  function hlDepositCol(amount) {
    if (amount <= 50000000) return 0;
    if (amount <= 100000000) return 1;
    if (amount <= 150000000) return 2;
    return 3;
  }

  function hlPrefRate(baseRate, prefPct, floorRate) {
    var r = baseRate - prefPct;
    if (r < floorRate) r = floorRate;
    if (r < 0) r = 0;
    return Math.round(r * 100) / 100;
  }

  /** DTI 60% 기준 최대 원금 (원리금균등, 기존 대출 이자 없음 가정) */
  function hlDtiLimit(income, ratePct, months) {
    var monthly = nonNeg(income) * 0.6 / 12;
    if (monthly <= 0) return 0;
    var i = Math.max(0, toNum(ratePct, 0)) / 12 / 100;
    if (i === 0) return won(monthly * months);
    return won(monthly * (1 - Math.pow(1 + i, -months)) / i);
  }

  /**
   * 정책대출 상환 스케줄 요약
   * method: equalPayment | equalPrincipal | graduated(매년 3% 체증)
   */
  function hlSchedule(principal, ratePct, months, method) {
    principal = won(nonNeg(principal));
    ratePct = Math.max(0, toNum(ratePct, 0));
    months = Math.max(1, Math.round(nonNeg(months)));
    var key = (method === 'equalPrincipal' || method === 'graduated') ? method : 'equalPayment';
    var labels = { equalPayment: '원리금균등', equalPrincipal: '원금균등', graduated: '체증식' };

    if (key === 'graduated') {
      var i = ratePct / 12 / 100;
      var g = HOUSING_LOAN.graduatedStepPct / 100;
      var factor = 0;
      for (var k = 1; k <= months; k++) {
        factor += Math.pow(1 + g, Math.floor((k - 1) / 12)) / Math.pow(1 + i, k);
      }
      var basePay = factor > 0 ? principal / factor : 0;
      var balance = principal;
      var totalInterest = 0, totalPayment = 0;
      var firstPay = 0, lastPay = 0, peak = 0, negAmort = false;
      for (var m = 1; m <= months; m++) {
        var interest = won(balance * i);
        var pay = won(basePay * Math.pow(1 + g, Math.floor((m - 1) / 12)));
        if (m === months) pay = won(balance + interest);
        var principalPart = pay - interest;
        if (principalPart < 0) {
          negAmort = true;
          balance -= principalPart;
        } else {
          balance -= principalPart;
        }
        if (balance < 0) balance = 0;
        totalInterest += interest;
        totalPayment += pay;
        if (m === 1) firstPay = pay;
        if (pay > peak) peak = pay;
        lastPay = pay;
      }
      return {
        method: key,
        methodLabel: labels[key],
        principal: principal,
        ratePct: ratePct,
        months: months,
        firstPayment: won(firstPay),
        lastPayment: won(lastPay),
        peakPayment: won(peak),
        totalInterest: won(totalInterest),
        totalPayment: won(totalPayment),
        negAmort: negAmort
      };
    }

    var plan = loanPlan({ principal: principal, ratePct: ratePct, months: months, method: key });
    return {
      method: key,
      methodLabel: labels[key],
      principal: principal,
      ratePct: ratePct,
      months: months,
      firstPayment: plan.firstPayment,
      lastPayment: plan.lastPayment,
      peakPayment: plan.peakPayment,
      totalInterest: plan.totalInterest,
      totalPayment: plan.totalPayment,
      negAmort: false
    };
  }

  function hlEvaluate(key, c) {
    var def = HOUSING_LOAN.products[key];
    var fails = [];
    var warns = [];
    var income = c.income;
    var netWorth = c.netWorth;
    var price = c.price;
    var local = c.region === 'local';
    var localAdj = local ? 0.2 : 0;
    var kids = c.children;
    var child2 = kids >= 2;

    var incomeLimit = 0, netLimit = 0, priceLimit = 0, cap = 0;
    var ltvPct = 70, dtiPct = 60;
    var maxYears = 30;
    var effYears = c.years;
    var baseRate = 0, prefPct = 0, floorRate = 0;
    var limitExtra = null;

    if (key === 'didimdol') {
      incomeLimit = c.newlywed ? 85000000 : ((c.firstTime || child2) ? 70000000 : 60000000);
      netLimit = HOUSING_LOAN.netAsset.purchase[c.intakeYear];
      priceLimit = (c.newlywed || child2) ? 600000000 : 500000000;
      cap = (c.newlywed || child2) ? 320000000 : (c.firstTime ? 240000000 : 200000000);
      ltvPct = c.firstTime ? (local ? 80 : 70) : 70;
      maxYears = 30;
      effYears = Math.min(c.years, maxYears);
      baseRate = hlBandRate(HOUSING_LOAN.didimdolRates, income, hlYearCol(effYears)) - localAdj;
      var childCredit = kids >= 3 ? 0.7 : (kids === 2 ? 0.5 : (kids === 1 ? 0.3 : 0));
      var primary = Math.max(childCredit, c.newlywed ? 0.2 : 0, c.firstTime ? 0.2 : 0);
      var savings = c.savingsYears >= 15 ? 0.5 : (c.savingsYears >= 10 ? 0.4 : (c.savingsYears >= 5 ? 0.3 : 0));
      var extra = savings + ((c.eContract && c.intakeYear === 2026) ? 0.1 : 0);
      var prefCap = Math.max(0.5, childCredit);
      prefPct = Math.round(Math.min(primary + extra, prefCap) * 100) / 100;
      floorRate = (c.firstTime && c.newlywed) ? 1.2 : 1.5;

      if (income > incomeLimit) fails.push('부부합산 연소득이 기준(' + comma(incomeLimit) + '원)을 넘습니다');
      if (netWorth > netLimit) fails.push('순자산이 기준(' + comma(netLimit) + '원)을 넘습니다');
      if (price > priceLimit) fails.push('주택가격(평가액)이 기준(' + comma(priceLimit) + '원)을 넘습니다');
    } else if (key === 'newbornDidimdol') {
      incomeLimit = c.dualIncome ? 200000000 : 130000000;
      netLimit = HOUSING_LOAN.netAsset.purchase[c.intakeYear];
      priceLimit = 900000000;
      cap = 400000000;
      ltvPct = c.firstTime ? (local ? 80 : 70) : 70;
      maxYears = 30;
      effYears = Math.min(c.years, maxYears);
      baseRate = hlBandRate(HOUSING_LOAN.newbornDidimdolRates, income, hlYearCol(effYears)) - localAdj;
      var existing = Math.max(0, kids - 1);
      var existCredit = existing >= 2 ? existing * 0.2 : existing * 0.1;
      var savings2 = c.savingsYears >= 15 ? 0.5 : (c.savingsYears >= 10 ? 0.4 : (c.savingsYears >= 5 ? 0.3 : 0));
      var extra2 = savings2 + ((c.eContract && c.intakeYear === 2026) ? 0.1 : 0);
      prefPct = Math.round(Math.min(existCredit + extra2, 0.5) * 100) / 100;
      floorRate = 1.2;

      if (!c.newborn) fails.push('접수일 기준 2년 내 출산(2023.1.1 이후 출생아) 가구만 신청할 수 있습니다');
      if (income > incomeLimit) fails.push('부부합산 연소득이 기준(' + comma(incomeLimit) + '원' + (c.dualIncome ? ', 맞벌이' : '') + ')을 넘습니다');
      if (c.dualIncome && income > 130000000) warns.push('맞벌이 기준은 부부 중 한 사람의 소득도 1억 3,000만 원 이하여야 합니다.');
      if (netWorth > netLimit) fails.push('순자산이 기준(' + comma(netLimit) + '원)을 넘습니다');
      if (price > priceLimit) fails.push('주택가격(평가액)이 기준(' + comma(priceLimit) + '원)을 넘습니다');
    } else if (key === 'bogeumjari') {
      incomeLimit = child2 ? 100000000 : (kids === 1 ? 90000000 : (c.newlywed ? 85000000 : 70000000));
      netLimit = 0;
      priceLimit = 600000000;
      cap = c.firstTime ? 420000000 : (child2 ? 400000000 : 360000000);
      ltvPct = c.firstTime ? (local ? 80 : 70) : 70;
      maxYears = 50;
      effYears = Math.min(c.years, 40);
      var bgYear = c.years <= 10 ? 10 : (c.years <= 15 ? 15 : (c.years <= 20 ? 20 : (c.years <= 30 ? 30 : 40)));
      effYears = Math.min(bgYear, 40);
      baseRate = HOUSING_LOAN.bogeumjariRates[effYears] || HOUSING_LOAN.bogeumjariRates[30];
      var prefBase = 0;
      if (c.newlywed && income <= 70000000) prefBase = Math.max(prefBase, 0.3);
      if (c.newborn && income <= 70000000) prefBase = Math.max(prefBase, 0.2);
      if (income <= 100000000) prefBase = Math.max(prefBase, kids >= 3 ? 0.7 : (kids === 2 ? 0.5 : 0));
      prefPct = Math.round(Math.min(prefBase, 1.0) * 100) / 100 + 0.1; // 아낌e 전자약정·전자등기 0.1%p 별도
      prefPct = Math.round(prefPct * 100) / 100;
      floorRate = 0;

      if (income > incomeLimit) fails.push('부부합산 연소득이 기준(' + comma(incomeLimit) + '원)을 넘습니다');
      if (price > priceLimit) fails.push('주택가격이 기준(' + comma(priceLimit) + '원)을 넘습니다');
      warns.push('보금자리론은 규제지역 담보주택이면 기본금리에 0.2%p가 가산되고, 아파트 외 주택은 LTV 65%입니다.');
    } else if (key === 'buttimok') {
      incomeLimit = c.newlywed ? 75000000 : (child2 ? 60000000 : 50000000);
      netLimit = HOUSING_LOAN.netAsset.rent[c.intakeYear];
      priceLimit = (c.newlywed || child2) ? (local ? 300000000 : 400000000) : (local ? 200000000 : 300000000);
      cap = (c.newlywed || child2) ? (local ? 160000000 : 250000000) : (local ? 80000000 : 120000000);
      var ratio = (c.newlywed || child2) ? 0.80 : 0.70;
      maxYears = kids > 0 ? 20 : 12;
      effYears = Math.min(c.years, maxYears);
      var table = c.newlywed ? HOUSING_LOAN.newlywedButtimokRates : HOUSING_LOAN.buttimokRates;
      baseRate = hlBandRate(table, income, c.newlywed ? hlDepositCol(price) : Math.min(2, hlDepositCol(price))) - localAdj;
      var childCredit3 = kids >= 3 ? 0.7 : (kids === 2 ? 0.5 : (kids === 1 ? 0.3 : 0));
      var extra3 = (c.eContract && c.intakeYear === 2026) ? 0.1 : 0;
      prefPct = Math.round(Math.min(childCredit3 + extra3, Math.max(0.5, kids >= 3 ? 0.7 : 0)) * 100) / 100;
      floorRate = 1.0;
      limitExtra = ratio;

      if (income > incomeLimit) fails.push('부부합산 연소득이 기준(' + comma(incomeLimit) + '원)을 넘습니다');
      if (netWorth > netLimit) fails.push('순자산이 기준(' + comma(netLimit) + '원)을 넘습니다');
      if (price > priceLimit) fails.push('전세보증금이 기준(' + comma(priceLimit) + '원)을 넘습니다');
    } else if (key === 'newbornButtimok') {
      incomeLimit = c.dualIncome ? 200000000 : 130000000;
      netLimit = HOUSING_LOAN.netAsset.rent[c.intakeYear];
      priceLimit = local ? 400000000 : 500000000;
      cap = 240000000;
      var ratio2 = 0.80;
      limitExtra = ratio2;
      maxYears = kids > 0 ? 20 : 12;
      effYears = Math.min(c.years, maxYears);
      baseRate = hlBandRate(HOUSING_LOAN.newbornButtimokRates, income, hlDepositCol(price)) - localAdj;
      var existing2 = Math.max(0, kids - 1);
      var existCredit2 = existing2 >= 2 ? existing2 * 0.2 : existing2 * 0.1;
      var extra4 = (c.eContract && c.intakeYear === 2026) ? 0.1 : 0;
      prefPct = Math.round(Math.min(existCredit2 + extra4, 0.5) * 100) / 100;
      floorRate = 1.0;

      if (!c.newborn) fails.push('접수일 기준 2년 내 출산(2023.1.1 이후 출생아) 가구만 신청할 수 있습니다');
      if (income > incomeLimit) fails.push('부부합산 연소득이 기준(' + comma(incomeLimit) + '원' + (c.dualIncome ? ', 맞벌이' : '') + ')을 넘습니다');
      if (netWorth > netLimit) fails.push('순자산이 기준(' + comma(netLimit) + '원)을 넘습니다');
      if (price > priceLimit) fails.push('전세보증금이 기준(' + comma(priceLimit) + '원)을 넘습니다');
    }

    var ratePct = hlPrefRate(baseRate, prefPct, floorRate);
    var months = Math.max(1, effYears * 12);
    var ltvLimit = won(price * ltvPct / 100);
    var extraLimit = 0;
    if (key === 'buttimok' || key === 'newbornButtimok') {
      extraLimit = won(price * (limitExtra || 0));
    }
    var capLimit = cap;
    var dtiLimit = (key === 'buttimok' || key === 'newbornButtimok') ? null : hlDtiLimit(income, ratePct, months);
    var limit = Math.min(capLimit, key === 'buttimok' || key === 'newbornButtimok' ? extraLimit : ltvLimit, price);
    if (dtiLimit != null) limit = Math.min(limit, dtiLimit);
    limit = Math.max(0, won(limit));

    var wish = c.loanAmount;
    var loan = wish > 0 ? Math.min(wish, limit) : limit;
    var schedule = hlSchedule(loan, ratePct, months, c.method);

    if (c.years > maxYears && (key === 'didimdol' || key === 'newbornDidimdol')) {
      warns.push('기금 대출 만기는 최대 ' + maxYears + '년이라 ' + effYears + '년으로 계산했습니다.');
    }
    if ((key === 'buttimok' || key === 'newbornButtimok') && c.years > maxYears) {
      warns.push('전세대출 기간은 2년 단위로 최장 ' + maxYears + '년이라 ' + effYears + '년으로 계산했습니다.');
    }
    if (schedule.negAmort) {
      warns.push('첫해 월 상환액이 이자보다 적어 원금이 잠시 늘어나는 구간이 있습니다(음의 상각).');
    }
    if (key === 'newbornDidimdol') warns.push('신생아 특례 디딤돌 특례금리는 기본 5년(추가 출산 시 최장 20년) 적용 후 소득 구간별 금리로 바뀝니다.');
    if (key === 'newbornButtimok') warns.push('신생아 특례 버팀목 특례금리는 기본 4년(추가 출산 시 최장 16년) 적용 후 금리로 바뀝니다.');
    if (key === 'newbornDidimdol' || key === 'newbornButtimok') {
      if (c.dualIncome && income <= 130000000) { /* 일반 기준도 충족 */ }
    }

    return {
      key: key,
      mode: def.mode,
      label: def.label,
      shortLabel: def.shortLabel,
      eligible: fails.length === 0,
      fails: fails,
      incomeLimit: incomeLimit,
      netWorthLimit: netLimit,
      priceLimit: priceLimit,
      cap: cap,
      ltvPct: ltvPct,
      dtiPct: dtiPct,
      years: effYears,
      requestedYears: c.years,
      months: months,
      baseRatePct: Math.round(baseRate * 100) / 100,
      preferencePct: prefPct,
      ratePct: ratePct,
      floorPct: floorRate,
      limit: limit,
      ltvLimit: ltvLimit,
      dtiLimit: dtiLimit,
      depositRatioPct: (key === 'buttimok' || key === 'newbornButtimok') ? Math.round((limitExtra || 0) * 100) : null,
      wish: c.loanAmount,
      loan: loan,
      limited: wish > 0 && wish > limit,
      schedule: schedule,
      warnings: warns
    };
  }

  /**
   * 정책대출 비교 계산
   * @param {Object} input
   *   mode 'purchase' | 'rent', product, income, netWorth, newlywed, newborn, firstTime,
   *   dualIncome, children(0~3), region 'metro' | 'local', price, loanAmount, years(10~40),
   *   method 'equalPayment' | 'equalPrincipal' | 'graduated', intakeYear 2026 | 2027,
   *   eContract(bool), savingsYears(0|5|10|15)
   */
  function housingLoanCalc(input) {
    input = input || {};
    var mode = input.mode === 'rent' ? 'rent' : 'purchase';
    var years = Math.round(nonNeg(input.years));
    if (!years) years = 30;
    if (years > 50) years = 50;
    var method = (input.method === 'equalPrincipal' || input.method === 'graduated') ? input.method : 'equalPayment';
    var c = {
      mode: mode,
      income: won(nonNeg(input.income)),
      netWorth: won(nonNeg(input.netWorth)),
      price: won(nonNeg(input.price)),
      loanAmount: won(nonNeg(input.loanAmount)),
      newlywed: !!input.newlywed,
      newborn: !!input.newborn,
      firstTime: !!input.firstTime,
      dualIncome: !!input.dualIncome,
      children: Math.max(0, Math.min(3, Math.round(toNum(input.children, 0)))),
      region: input.region === 'local' ? 'local' : 'metro',
      intakeYear: toNum(input.intakeYear, 2027) === 2026 ? 2026 : 2027,
      eContract: !!input.eContract,
      savingsYears: Math.round(toNum(input.savingsYears, 0)),
      years: years,
      method: method
    };
    var keys = mode === 'rent' ? ['buttimok', 'newbornButtimok'] : ['didimdol', 'newbornDidimdol', 'bogeumjari'];
    var list = [];
    for (var i = 0; i < keys.length; i++) list.push(hlEvaluate(keys[i], c));

    var selectedKey = input.product;
    if (keys.indexOf(selectedKey) < 0) selectedKey = keys[0];
    var selected = list[0];
    for (var j = 0; j < list.length; j++) if (list[j].key === selectedKey) selected = list[j];

    /* 상환방식 비교 (선택 상품 같은 조건) */
    var methodKeys = ['equalPayment', 'equalPrincipal', 'graduated'];
    var methodRows = [];
    for (var m = 0; m < methodKeys.length; m++) {
      var sch = hlSchedule(selected.loan, selected.ratePct, selected.months, methodKeys[m]);
      methodRows.push({ key: methodKeys[m], label: sch.methodLabel, schedule: sch });
    }

    /* 자격 충족 상품 중 최저 금리 */
    var bestKey = null;
    for (var b = 0; b < list.length; b++) {
      if (!list[b].eligible) continue;
      if (bestKey === null) { bestKey = list[b].key; continue; }
      var cur = list[0];
      for (var q = 0; q < list.length; q++) if (list[q].key === bestKey) cur = list[q];
      if (list[b].ratePct < cur.ratePct) bestKey = list[b].key;
    }

    var valid = c.income > 0 && c.price > 0;
    var warnings = [];
    if (!valid) {
      warnings.push(mode === 'rent'
        ? '부부합산 연소득과 전세보증금을 입력하면 상품별 자격·한도·금리·월 상환액을 계산합니다.'
        : '부부합산 연소득과 주택가격을 입력하면 상품별 자격·한도·금리·월 상환액을 계산합니다.');
    }
    if (selected.limited) {
      warnings.push('희망 대출금액이 예상 한도(' + comma(selected.limit) + '원)를 넘어 한도까지만 계산했습니다.');
    }
    warnings = warnings.concat(selected.warnings);

    return {
      valid: valid,
      mode: mode,
      years: years,
      method: method,
      children: c.children,
      region: c.region,
      intakeYear: c.intakeYear,
      netAssetBuy: HOUSING_LOAN.netAsset.purchase[c.intakeYear],
      netAssetRent: HOUSING_LOAN.netAsset.rent[c.intakeYear],
      selectedKey: selected.key,
      selected: selected,
      list: list,
      methodRows: methodRows,
      bestKey: bestKey,
      warnings: warnings
    };
  }

  /* =========================================================
     22) 부동산 중개수수료 · 취득세 · 등기비용 통합 (real-estate-fee.html)
     ---------------------------------------------------------
     · 중개보수(공인중개사법 시행규칙 제20조·별표 1·별표 2, 2026.8.28 시행)
         주택: 매매·교환 0.6/0.5/0.4/0.5/0.6/0.7%(앞 두 구간 한도 25만·80만),
               임대차 0.5/0.4/0.3/0.4/0.5/0.6%(한도 20만·30만)
         오피스텔(85㎡ 이하·주거용 시설): 매매·교환 0.5%, 임대차 0.4% 상한 (별표 2)
         그 외 오피스텔·상가·토지: 거래금액의 0.9% 이내 협의
         월세 거래금액 = 보증금 + 월세×100 (5천만 원 미만이면 보증금 + 월세×70)
         부가세: 일반과세 10% · 간이과세 4%
     · 취득세: 주택 표준세율 1~3%, 다주택 중과 8%·12%(지방세법 제11조·제13조의2),
               생애최초 감면 200만·300만 원(지방세특례제한법 제36조의3, 2028년까지),
               주택 외(오피스텔·상가) 4% + 지방교육세 0.4% + 농특세 0.2% = 4.6%
               분양권 자체에는 취득세 없음 — 준공 후 잔금(취득일)에 분양가 기준 과세,
               주택 수는 분양계약일 기준
     · 국민주택채권: 주택도시기금법 시행령 제8조 별표 매입률(서울·광역시 / 그 밖의 지역)
               × 시가표준액, 즉시매도 할인율(매일 변동)
     · 인지세(인지세법 제3조·제6조), 등기신청수수료(전자 1만·전자표준 1.5만·서면 1.8만),
       법무사 보수 기준(2026.8.20 개정) 기본보수 + 대지권 가산 2만 + 대행료 14만 + VAT 10%
     ========================================================= */
  var RE_FEE = {
    vatRates: { general: 10, simple: 4 },
    officetel: { sale: 0.5, rent: 0.4, other: 0.9 },
    commercialPct: 0.9,
    bondHouse: {
      seoulMetro: [
        { under: 20000000, rate: 0, label: '2,000만 원 미만 매입 대상 아님' },
        { under: 50000000, rate: 0.013, label: '2,000만~5,000만 원 미만 1.3%' },
        { under: 100000000, rate: 0.019, label: '5,000만~1억 원 미만 1.9%' },
        { under: 160000000, rate: 0.021, label: '1억~1억 6,000만 원 미만 2.1%' },
        { under: 260000000, rate: 0.023, label: '1억 6,000만~2억 6,000만 원 미만 2.3%' },
        { under: 600000000, rate: 0.026, label: '2억 6,000만~6억 원 미만 2.6%' },
        { under: Infinity, rate: 0.031, label: '6억 원 이상 3.1%' }
      ],
      other: [
        { under: 20000000, rate: 0, label: '2,000만 원 미만 매입 대상 아님' },
        { under: 50000000, rate: 0.013, label: '2,000만~5,000만 원 미만 1.3%' },
        { under: 100000000, rate: 0.014, label: '5,000만~1억 원 미만 1.4%' },
        { under: 160000000, rate: 0.016, label: '1억~1억 6,000만 원 미만 1.6%' },
        { under: 260000000, rate: 0.018, label: '1억 6,000만~2억 6,000만 원 미만 1.8%' },
        { under: 600000000, rate: 0.021, label: '2억 6,000만~6억 원 미만 2.1%' },
        { under: Infinity, rate: 0.026, label: '6억 원 이상 2.6%' }
      ]
    },
    bondOther: {
      seoulMetro: [
        { under: 10000000, rate: 0, label: '1,000만 원 미만 매입 대상 아님' },
        { under: 130000000, rate: 0.010, label: '1,000만~1억 3,000만 원 미만 1.0%' },
        { under: 250000000, rate: 0.016, label: '1억 3,000만~2억 5,000만 원 미만 1.6%' },
        { under: Infinity, rate: 0.020, label: '2억 5,000만 원 이상 2.0%' }
      ],
      other: [
        { under: 10000000, rate: 0, label: '1,000만 원 미만 매입 대상 아님' },
        { under: 130000000, rate: 0.008, label: '1,000만~1억 3,000만 원 미만 0.8%' },
        { under: 250000000, rate: 0.014, label: '1억 3,000만~2억 5,000만 원 미만 1.4%' },
        { under: Infinity, rate: 0.016, label: '2억 5,000만 원 이상 1.6%' }
      ]
    },
    legal: {
      basic: [
        { under: 50000000, base: 210000, rate: 0 },
        { under: 100000000, base: 210000, rate: 0.001 },
        { under: 300000000, base: 260000, rate: 0.0009 },
        { under: 500000000, base: 440000, rate: 0.0008 },
        { under: 1000000000, base: 600000, rate: 0.0007 },
        { under: 2000000000, base: 950000, rate: 0.0005 },
        { under: 20000000000, base: 1450000, rate: 0.0004 },
        { under: Infinity, base: 8650000, rate: 0.0001 }
      ],
      baseThresholds: [0, 50000000, 100000000, 300000000, 500000000, 1000000000, 2000000000, 20000000000],
      coOwnAddon: 20000,      // 대지권 있는 구분건물 소유권이전 건당
      agencyDeed: 50000,      // 등기원인증서 작성·검인, 부동산거래신고 대행
      agencyAcq: 50000,       // 취득세 신고·납부 대행
      agencyBond: 40000,      // 국민주택채권 매입·즉시매도 대행
      regFee: 10000,          // 등기신청수수료 전자신청 (서면 18,000)
      vatPct: 10
    }
  };

  function legalBasicFee(base) {
    var p = nonNeg(base);
    var rows = RE_FEE.legal.basic;
    for (var i = 0; i < rows.length; i++) {
      if (p <= rows[i].under) {
        var start = RE_FEE.legal.baseThresholds[i];
        return Math.round(rows[i].base + (p - start) * rows[i].rate);
      }
    }
    return rows[rows.length - 1].base;
  }

  function stampTaxOf(price, isHouse) {
    var p = nonNeg(price);
    if (p <= 10000000) return 0;
    if (isHouse && p <= 100000000) return 0;
    if (p <= 30000000) return 20000;
    if (p <= 50000000) return 40000;
    if (p <= 100000000) return 70000;
    if (p <= 1000000000) return 150000;
    return 350000;
  }

  function bondPurchaseOf(input) {
    input = input || {};
    var base = won(nonNeg(input.base));
    var kind = input.kind === 'house' ? 'house' : 'other';
    var area = input.area === 'seoulMetro' ? 'seoulMetro' : 'other';
    var table = (kind === 'house' ? RE_FEE.bondHouse : RE_FEE.bondOther)[area];
    var rate = 0, label = '매입 대상 아님';
    for (var i = 0; i < table.length; i++) {
      if (base < table[i].under) { rate = table[i].rate; label = table[i].label; break; }
    }
    if (base <= 0) { rate = 0; label = '시가표준액 없음'; }
    var raw = base * rate;
    var amount = 0;
    if (rate > 0 && raw > 0) {
      amount = Math.floor((raw + 5000) / 10000) * 10000;
      if (amount < 10000) amount = 10000;
    }
    var discountRate = Math.max(0, Math.min(100, toNum(input.discountPct, 15.4)));
    var discount = won(amount * discountRate / 100);
    return {
      base: base,
      kind: kind,
      area: area,
      ratePct: Math.round(rate * 10000) / 100,
      label: label,
      amount: amount,
      discountRatePct: discountRate,
      discount: discount
    };
  }

  function brokerFeeUnified(input) {
    input = input || {};
    var propertyType = input.propertyType === 'officetel' ? 'officetel' : (input.propertyType === 'commercial' ? 'commercial' : 'house');
    var dealType = (input.dealType === 'presale' || input.dealType === 'jeonse' || input.dealType === 'monthly') ? input.dealType : 'sale';
    var isRent = dealType === 'jeonse' || dealType === 'monthly';
    var vatKey = input.vatKey === 'simple' ? 'simple' : 'general';
    var vatRate = RE_FEE.vatRates[vatKey];
    var dealAmount = 0, factor = 0, converted = false, by100 = 0;

    if (dealType === 'monthly') {
      var dep = won(nonNeg(input.deposit));
      var rent = won(nonNeg(input.monthlyRent));
      by100 = dep + rent * 100;
      if (by100 < 50000000) { dealAmount = dep + rent * 70; factor = 70; }
      else { dealAmount = by100; factor = 100; }
      converted = true;
    } else if (dealType === 'jeonse') {
      dealAmount = won(nonNeg(input.deposit));
    } else {
      dealAmount = won(nonNeg(input.price));
    }

    var ratePct = 0, bandLabel = '', cap = null, capApplied = false;
    if (propertyType === 'house') {
      var bands = BROKER_BANDS[isRent ? 'rent' : 'sale'];
      var band = bands[bands.length - 1];
      for (var i = 0; i < bands.length; i++) {
        if (dealAmount < bands[i].max) { band = bands[i]; break; }
      }
      ratePct = band.ratePct;
      bandLabel = band.label;
      cap = band.cap;
    } else if (propertyType === 'officetel') {
      if (!input.areaOver85) {
        ratePct = isRent ? RE_FEE.officetel.rent : RE_FEE.officetel.sale;
        bandLabel = '오피스텔 85㎡ 이하 주거용 상한';
      } else {
        ratePct = RE_FEE.officetel.other;
        bandLabel = '오피스텔 85㎡ 초과·비주거 상한';
      }
    } else {
      ratePct = RE_FEE.commercialPct;
      bandLabel = '상가·토지 등 주택 외 상한';
    }

    var raw = dealAmount * ratePct / 100;
    if (cap != null && raw > cap) { raw = cap; capApplied = true; }
    var fee = won(raw);
    var vat = won(fee * vatRate / 100);
    return {
      propertyType: propertyType,
      dealType: dealType,
      isRent: isRent,
      dealAmount: dealAmount,
      factor: factor,
      converted: converted,
      by100: by100,
      ratePct: ratePct,
      bandLabel: bandLabel,
      capApplied: capApplied,
      fee: fee,
      vatKey: vatKey,
      vatRatePct: vatRate,
      vat: vat,
      total: fee + vat,
      effectiveRatePct: dealAmount > 0 ? fee / dealAmount * 100 : 0
    };
  }

  function acqTaxUnified(input) {
    input = input || {};
    var propertyType = input.propertyType === 'officetel' ? 'officetel' : (input.propertyType === 'commercial' ? 'commercial' : 'house');
    var dealType = (input.dealType === 'presale' || input.dealType === 'jeonse' || input.dealType === 'monthly') ? input.dealType : 'sale';
    var price = won(nonNeg(input.price));
    var applicable = dealType === 'sale' || dealType === 'presale';
    var notes = [];

    if (!applicable) {
      return {
        applicable: false, propertyType: propertyType, price: price, ratePct: 0,
        acquisitionTax: 0, taxAfterRelief: 0, educationTax: 0, ruralTax: 0, total: 0,
        relief: 0, reliefLimit: 0, reliefEligible: false, houseKey: '', houseLabel: '',
        surcharge: false, warnings: [], notes: ['전세·월세는 취득세 과세 대상이 아닙니다.']
      };
    }

    if (propertyType === 'house') {
      var adjust = !!input.adjust;
      var count = Math.max(1, Math.round(toNum(input.houseCount, 1)));
      var houseKey = 'one';
      if (!input.firstTime) {
        if (count === 2) houseKey = adjust ? 'adj2' : 'one';
        else if (count === 3) houseKey = adjust ? 'adj3' : 'nonAdj3';
        else if (count >= 4) houseKey = adjust ? 'adj3' : 'nonAdj4';
      }
      var firstLimit = (input.popDecline || input.small60 || input.under40) ? ACQ_TAX.reliefSmall : ACQ_TAX.reliefNormal;
      var acq = acquisitionTaxOf({
        price: price,
        houseKey: houseKey,
        areaOver85: !!input.areaOver85,
        firstTime: !!input.firstTime,
        firstLimit: firstLimit
      });
      return {
        applicable: true,
        propertyType: propertyType,
        price: price,
        ratePct: acq.ratePct,
        standardRatePct: acq.standardRatePct,
        acquisitionTax: acq.acquisitionTax,
        taxAfterRelief: acq.taxAfterRelief,
        educationTax: acq.educationTax,
        ruralTax: acq.ruralTax,
        total: acq.total,
        relief: acq.relief,
        reliefLimit: acq.firstLimit,
        reliefEligible: acq.reliefEligible,
        houseKey: acq.houseKey,
        houseLabel: acq.houseLabel,
        surcharge: acq.surcharge,
        warnings: acq.warnings,
        notes: notes
      };
    }

    /* 오피스텔·상가: 취득세 4% + 지방교육세 0.4% + 농어촌특별세 0.2% = 4.6% */
    var acqTax = roundTo10(price * 40000 / 1000000);
    var eduTax = roundTo10(price * 4000 / 1000000);
    var ruralTax = roundTo10(price * 2000 / 1000000);
    var ofRelief = 0, ofReliefLimit = 0, ofReliefEligible = false, ofReliefRatio = 0;
    if (propertyType === 'officetel' && input.firstTime && price > 0 && price <= ACQ_TAX.firstTimeMaxPrice) {
      /* 2026-12-29 국회 본회의 통과(지방세특례제한법 대안 2224184)·2026-12-31 공포(2027-01-01 시행):
         2027.1.1. 이후 취득분부터 주거용 오피스텔도 생애최초 감면 대상, 40세 미만 300만 원 */
      var isMetroRegion = (input.region === 'seoul' || input.region === 'incheon' || input.region === 'gyeonggi' || input.region === 'metro');
      var smallOfficetel = !!input.small60 && price <= (isMetroRegion ? 600000000 : 300000000);
      ofReliefLimit = (input.under40 || input.popDecline || smallOfficetel) ? ACQ_TAX.reliefSmall : ACQ_TAX.reliefNormal;
      ofReliefEligible = true;
      ofRelief = Math.min(ofReliefLimit, acqTax);
      ofReliefRatio = acqTax > 0 ? ofRelief / acqTax : 0;
      eduTax = roundTo10(price * 4000 / 1000000 * (1 - ofReliefRatio));
      var ofRuralRelief = roundTo10(ofRelief * ACQ_TAX.reliefRuralPct / 100);
      ruralTax += ofRuralRelief;
      notes.push('생애최초 오피스텔 감면은 2026-12-31 공포된 지방세특례제한법 일부개정(법률 제22178호, 2027-01-01 시행) 기준입니다. 감면액의 20%(' + comma(ofRuralRelief) + '원)는 농어촌특별세로 다시 부과됩니다.');
    }
    if (input.firstTime && propertyType === 'commercial') {
      notes.push('상가는 생애최초 취득세 감면 대상이 아닙니다.');
    }
    if (input.firstTime && propertyType === 'officetel' && !ofReliefEligible) {
      notes.push('생애최초 오피스텔 감면은 취득당시가액 12억 원 이하일 때만 적용됩니다. 이 조건에서는 감면 없이 4.6%로 계산했습니다.');
    }
    if (propertyType === 'commercial') {
      notes.push('상가 취득세는 건물분 기준 4.6%입니다. 토지분은 별도 과세표준으로 계산합니다.');
    }
    return {
      applicable: true,
      propertyType: propertyType,
      price: price,
      ratePct: 4,
      standardRatePct: 4,
      acquisitionTax: acqTax,
      taxAfterRelief: acqTax - ofRelief,
      educationTax: eduTax,
      ruralTax: ruralTax,
      total: acqTax - ofRelief + eduTax + ruralTax,
      relief: ofRelief,
      reliefLimit: ofReliefLimit,
      reliefEligible: ofReliefEligible,
      houseKey: 'none',
      houseLabel: '주택 외(4.6%)',
      surcharge: false,
      warnings: [],
      notes: notes
    };
  }

  function registrationRefOf(input) {
    input = input || {};
    var propertyType = input.propertyType === 'officetel' ? 'officetel' : (input.propertyType === 'commercial' ? 'commercial' : 'house');
    var dealType = (input.dealType === 'presale' || input.dealType === 'jeonse' || input.dealType === 'monthly') ? input.dealType : 'sale';
    var price = won(nonNeg(input.price));
    var applicable = dealType === 'sale' || dealType === 'presale';
    if (!applicable) {
      return { applicable: false, bond: null, stamp: 0, stampNote: '', regFee: 0, legal: null, total: 0, announced: 0 };
    }
    var announced = won(nonNeg(input.announcedPrice));
    if (!(announced > 0)) announced = won(price * 0.7);
    var region = input.region || 'other';
    var area = (region === 'seoul' || region === 'incheon' || region === 'metro') ? 'seoulMetro' : 'other';
    var bond = bondPurchaseOf({
      base: announced,
      kind: propertyType === 'house' ? 'house' : 'other',
      area: area,
      discountPct: input.bondDiscountPct
    });
    var stamp = stampTaxOf(price, propertyType === 'house');
    var regFee = RE_FEE.legal.regFee;
    var basic = legalBasicFee(price);
    var addon = propertyType === 'commercial' ? 0 : RE_FEE.legal.coOwnAddon;
    var agency = RE_FEE.legal.agencyDeed + RE_FEE.legal.agencyAcq + (bond.amount > 0 ? RE_FEE.legal.agencyBond : 0);
    var subtotal = basic + addon + agency;
    var vat = roundTo10(subtotal * RE_FEE.legal.vatPct / 100);
    var legalTotal = subtotal + vat;
    return {
      applicable: true,
      announced: announced,
      announcedEstimated: !(nonNeg(input.announcedPrice) > 0),
      bondArea: area,
      bond: bond,
      stamp: stamp,
      regFee: regFee,
      legal: { basic: basic, addon: addon, agency: agency, subtotal: subtotal, vat: vat, total: legalTotal },
      total: bond.discount + stamp + regFee + legalTotal
    };
  }

  /**
   * 부동산 중개수수료·취득세·등기비용 통합 계산
   * @param {Object} input
   *   dealType 'sale' | 'presale' | 'jeonse' | 'monthly'
   *   propertyType 'house' | 'officetel' | 'commercial'
   *   region 'seoul' | 'incheon' | 'gyeonggi' | 'metro' | 'other' | 'pop'
   *   adjust(조정대상지역), houseCount(1~4), firstTime, areaOver85, small60,
   *   price, deposit, monthlyRent, announcedPrice, vatKey 'general' | 'simple', bondDiscountPct
   */
  function realEstateFeeCalc(input) {
    input = input || {};
    var dealType = (input.dealType === 'presale' || input.dealType === 'jeonse' || input.dealType === 'monthly') ? input.dealType : 'sale';
    var propertyType = input.propertyType === 'officetel' ? 'officetel' : (input.propertyType === 'commercial' ? 'commercial' : 'house');
    var region = ['seoul', 'incheon', 'gyeonggi', 'metro', 'other', 'pop'].indexOf(input.region) >= 0 ? input.region : 'other';
    var popDecline = region === 'pop';
    var adjust = popDecline ? false : !!input.adjust;
    var houseCount = Math.max(1, Math.min(4, Math.round(toNum(input.houseCount, 1))));
    var price = won(nonNeg(input.price));
    var deposit = won(nonNeg(input.deposit));
    var monthlyRent = won(nonNeg(input.monthlyRent));

    var f = {
      dealType: dealType,
      propertyType: propertyType,
      region: region,
      adjust: adjust,
      houseCount: houseCount,
      firstTime: !!input.firstTime,
      under40: !!input.under40,
      areaOver85: !!input.areaOver85,
      small60: !!input.small60,
      popDecline: popDecline,
      price: price,
      deposit: deposit,
      monthlyRent: monthlyRent,
      announcedPrice: won(nonNeg(input.announcedPrice)),
      vatKey: input.vatKey === 'simple' ? 'simple' : 'general',
      bondDiscountPct: input.bondDiscountPct
    };

    var broker = brokerFeeUnified(f);
    var acq = acqTaxUnified(f);
    var reg = registrationRefOf(f);

    var valid = false;
    if (dealType === 'monthly') valid = (deposit + monthlyRent) > 0;
    else if (dealType === 'jeonse') valid = deposit > 0;
    else valid = price > 0;

    var warnings = [];
    if (!valid) {
      warnings.push(dealType === 'monthly' ? '보증금과 월세를 입력하면 중개보수 상한을 계산합니다.'
        : (dealType === 'jeonse' ? '전세보증금을 입력하면 중개보수 상한을 계산합니다.' : '거래금액을 입력하면 중개보수·취득세·등기비용을 계산합니다.'));
    }
    if (dealType === 'monthly' && broker.converted) {
      if (broker.factor === 70) warnings.push('보증금 + 월세×100이 5,000만 원 미만이라 월세×70으로 환산한 금액(' + comma(broker.dealAmount) + '원)을 거래금액으로 썼습니다.');
      else warnings.push('월세 거래금액은 보증금 + 월세×100 = ' + comma(broker.dealAmount) + '원입니다.');
    }
    warnings = warnings.concat(acq.warnings || []);
    if (dealType === 'presale') {
      warnings.push('분양권 자체에는 취득세가 없고, 준공 후 잔금을 치르는 취득일에 분양가 기준으로 주택 취득세를 냅니다. 다주택 중과 주택 수는 분양계약일 기준입니다.');
    }
    if (acq.applicable && acq.surcharge) {
      warnings.push('다주택 중과(취득세 ' + acq.ratePct + '%)가 적용됐습니다. 일시적 2주택 등 중과 배제 대상은 세율이 달라집니다.');
    }
    if (f.firstTime && (propertyType === 'house' || propertyType === 'officetel') && price > ACQ_TAX.firstTimeMaxPrice) {
      warnings.push('생애최초 감면은 취득당시가액 12억 원 이하 주택등만 대상입니다. 감면 없이 표준세율로 계산했습니다.');
    }
    if (f.firstTime && propertyType === 'house' && houseCount > 1) {
      warnings.push('생애최초 감면은 본인과 배우자가 무주택일 때만 받을 수 있습니다. 주택 수 선택과 관계없이 1주택 표준세율과 감면으로 계산했습니다.');
    }
    if (f.firstTime && propertyType === 'officetel' && acq.reliefEligible) {
      warnings.push('생애최초 오피스텔 감면은 2026-12-31 공포된 지방세특례제한법 일부개정(법률 제22178호, 2027-01-01 시행) 기준 ' + comma(acq.reliefLimit / 10000) + '만 원 한도입니다. 감면액의 20%(' + comma(acq.ruralTax - roundTo10(price * 2000 / 1000000)) + '원)는 농어촌특별세로 다시 부과됩니다.');
    }
    if (f.firstTime && propertyType === 'officetel') {
      warnings.push('생애최초 오피스텔 감면은 2026-12-31 공포된 지방세특례제한법 일부개정(법률 제22178호, 2027-01-01 시행)으로 2027년 1월 1일 이후 취득분부터 적용됩니다. 2026년 12월 31일까지 취득분은 종전 기준(주택만 대상)입니다.');
    }
    if (f.firstTime && propertyType === 'commercial') {
      warnings.push('상가는 생애최초 취득세 감면 대상이 아닙니다.');
    }
    if (f.firstTime && (propertyType === 'house' || propertyType === 'officetel') && acq.relief === 0 && acq.reliefEligible) { /* noop */ }
    if (propertyType === 'officetel' && !f.areaOver85 && !f.firstTime) { /* noop */ }
    if (propertyType === 'officetel') {
      warnings.push('오피스텔 85㎡ 이하 주거용(전용입식 부엌·화장실·목욕시설) 상한요율 0.5%/0.4%입니다. 요건을 갖추지 못한 오피스텔은 0.9% 이내에서 협의합니다.');
    }
    if (propertyType === 'commercial') {
      warnings.push('상가·토지 등 주택 외 중개보수는 거래금액의 0.9% 이내에서 협의하는 상한입니다.');
    }
    if (reg.applicable) {
      warnings.push('국민주택채권 즉시매도 할인율은 매일 바뀌는 시장 금리입니다. 기본 15.4%로 계산했으니 등기 당일 주택도시기금 고시(고객부담률)로 확인하세요.');
      if (reg.announcedEstimated) warnings.push('시가표준액을 비워 매매가의 70%로 추정했습니다. 실제 공시가격(시가표준액)을 넣으면 채권 매입액이 정확해집니다.');
      if (region === 'gyeonggi' || region === 'other' || region === 'pop') {
        warnings.push('국민주택채권 매입률은 서울·광역시와 그 밖의 지역이 다릅니다. 경기도·그 밖의 지역은 낮은 매입률을 적용했습니다.');
      }
      warnings.push('법무사 보수는 2026.8.20 법무사 보수기준의 기본보수 + 대지권 가산 2만 원 + 대행료(거래신고·취득세·채권) 14만 원 + VAT 10%를 반영한 참고 금액입니다.');
    }

    var totalFees = broker.total + acq.total + reg.total;
    var baseCash = 0;
    if (dealType === 'sale' || dealType === 'presale') baseCash = price;
    else if (dealType === 'jeonse') baseCash = deposit;
    else baseCash = deposit;

    return {
      valid: valid,
      dealType: dealType,
      propertyType: propertyType,
      region: region,
      adjust: adjust,
      houseCount: houseCount,
      firstTime: f.firstTime,
      under40: f.under40,
      areaOver85: f.areaOver85,
      small60: f.small60,
      popDecline: popDecline,
      price: price,
      deposit: deposit,
      monthlyRent: monthlyRent,
      broker: broker,
      acq: acq,
      reg: reg,
      totalFees: totalFees,
      baseCash: baseCash,
      totalCash: baseCash + totalFees,
      warnings: warnings
    };
  }

  /* =========================================================
     24) 4대보험료 비교 — 직장인 vs 지역가입자 vs 개인사업자 (four-insurance.html)
     ---------------------------------------------------------
     2026년(확정) · 2027년(국민연금 10%·고용보험 실업급여 2.0% 확정 — 대통령령 제37053호
     2026-12-31 공포·2027-01-01 시행, 장기요양 13.90% — 노인장기요양보험법 시행령
     대통령령 제37003호 2026-12-29 공포·2027-01-01 시행) 기준.
       · 국민연금 9.5% → 10.0% (근로자·사업주 각 1/2, 2033년 13%까지 매년 +0.5%p)
         기준소득월액 2026.7.1.~2027.6.30. 하한 41만 · 상한 659만 원
       · 건강보험 7.19% (2027년 동결), 근로자·사업주 각 3.595%
         본인 부담 상한 4,591,740원 · 하한 10,080원
       · 장기요양 건강보험료의 13.14% (2027년 13.90% = 시행령 제4조 100만분의 9,994 ÷ 건강보험료율 7.19%) — 10원 미만 절사
       · 고용보험 실업급여 1.8% (근로자·사업주 각 0.9%) → 2027년 2.0%(근로자·사업주 각 1.0%)
         — 고용보험 및 산업재해보상보험의 보험료징수 등에 관한 법률 시행령 제12조제1항제2호
         (대통령령 제37053호, 2026-12-31 공포·2027-01-01 시행) + 고용안정·직업능력개발
         0.25% (150인 미만) · 0.45% (150인 이상 우선지원) · 0.65% (1,000인 미만) · 0.85%
       · 산재보험 2026년 업종별 고시(천분율) + 출퇴근재해 0.6‰, 전액 사업주
       · 두루누리: 10인 미만 사업장, 월평균보수 270만 원 미만 신규가입자
         국민연금·고용보험료 80% 지원(지원 기준보수는 230만 원 상한)
       · 지역가입자: 국민연금 9.5%(10%) + 건강보험 소득월액 7.19%(+장기요양),
         하한 20,160원 · 상한 4,591,740원 — 재산보험료는 반영하지 않음
       · 개인사업자: 직원 없으면 지역가입자와 같고(고용·산재 임의),
         직원 1명 이상 고용 시 대표 본인 사업장가입자 전액 + 직원 1명 사업주 부담
     ========================================================= */
  var FOUR_INS = {
    year: 2026,
    years: {
      2026: {
        pensionPct: 9.5, healthPct: 7.19, ltcPctOfHealth: 13.14, ltcPct: 0.9448,
        unempPct: 1.8, unempPlanPct: 1.8,
        pensionMin: 410000, pensionMax: 6590000,
        healthMinPremium: 10080, healthMaxPremium: 4591740,
        regionalMin: 20160, regionalMax: 4591740
      },
      2027: {
        pensionPct: 10.0, healthPct: 7.19, ltcPctOfHealth: 13.90, ltcPct: 0.9994,
        unempPct: 2.0, unempPlanPct: 2.0,
        pensionMin: 410000, pensionMax: 6590000,
        healthMinPremium: 10080, healthMaxPremium: 4591740,
        regionalMin: 20160, regionalMax: 4591740
      }
    },
    durunuri: { wageLimit: 2700000, capWage: 2300000, supportRatio: 0.8 },
    sizes: [
      { key: 'under150', label: '150인 미만', pct: 0.25 },
      { key: 'priority', label: '150인 이상 우선지원대상기업', pct: 0.45 },
      { key: 'mid', label: '150인 이상 1,000인 미만', pct: 0.65 },
      { key: 'large', label: '1,000인 이상·국가·지방자치단체', pct: 0.85 }
    ],
    /** 2026년도 사업종류별 산재보험료율(고용노동부고시 제2025-91호, ‰) + 출퇴근재해 0.6‰ */
    industries: [
      { key: 'finance', label: '금융 및 보험업', pct: 0.56 },
      { key: 'professional', label: '전문·보건·교육·여가 관련 서비스업', pct: 0.66 },
      { key: 'electronics', label: '전기기계기구·정밀기구·전자제품 제조업', pct: 0.66 },
      { key: 'realestate', label: '부동산 및 임대업', pct: 0.76 },
      { key: 'electricity', label: '전기·가스·증기·수도사업', pct: 0.76 },
      { key: 'pharma', label: '의약품·화장품·연탄·석유제품 제조업', pct: 0.76 },
      { key: 'facility', label: '시설관리 및 사업지원 서비스업', pct: 0.86 },
      { key: 'otherbiz', label: '기타의 각종사업', pct: 0.86 },
      { key: 'wholesale', label: '도소매·음식·숙박업', pct: 0.86 },
      { key: 'transportservice', label: '철도·항공·창고·운수관련서비스업', pct: 0.86 },
      { key: 'telecom', label: '통신업', pct: 0.96 },
      { key: 'publishing', label: '출판·인쇄·제본업', pct: 0.96 },
      { key: 'public', label: '국가 및 지방자치단체의 사업', pct: 0.96 },
      { key: 'metalsmelt', label: '금속제련업', pct: 1.06 },
      { key: 'textile', label: '섬유 및 섬유제품 제조업', pct: 1.16 },
      { key: 'miscmfg', label: '수제품 및 기타제품 제조업', pct: 1.26 },
      { key: 'chemical', label: '화학 및 고무제품 제조업', pct: 1.36 },
      { key: 'machinery', label: '기계기구·금속·비금속광물제품 제조업', pct: 1.36 },
      { key: 'food', label: '식료품 제조업', pct: 1.66 },
      { key: 'landtransport', label: '육상 및 수상운수업', pct: 1.86 },
      { key: 'wood', label: '목재 및 종이제품 제조업', pct: 2.06 },
      { key: 'agriculture', label: '농업', pct: 2.06 },
      { key: 'shipbuilding', label: '선박건조 및 수리업', pct: 2.46 },
      { key: 'fishery', label: '어업', pct: 2.76 },
      { key: 'mining', label: '석회석·금속·비금속·기타광업', pct: 5.76 },
      { key: 'forestry', label: '임업', pct: 5.86 },
      { key: 'coalmining', label: '석탄광업 및 채석업', pct: 18.56 }
    ]
  };

  function fourInsIndustryOf(key) {
    var list = FOUR_INS.industries;
    for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
    return list[0];
  }

  function fourInsSizeOf(key) {
    var list = FOUR_INS.sizes;
    for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
    return list[0];
  }

  function fourInsuranceCalc(input) {
    input = input || {};
    var year = (input.year === 2027 || String(input.year) === '2027') ? 2027 : 2026;
    var cfg = FOUR_INS.years[year];
    var basis = input.basis === 'annual' ? 'annual' : 'monthly';
    var rawAmount = nonNeg(input.amount);
    var annualIncome = basis === 'annual' ? rawAmount : rawAmount * 12;
    var monthlyIncome = annualIncome / 12;
    var nonTaxable = Math.min(nonNeg(input.nonTaxable), monthlyIncome);
    var monthlyBase = monthlyIncome > 0 ? won(monthlyIncome - nonTaxable) : 0;   // 직장인 보수월액(비과세 제외)
    var dependents = Math.floor(Math.max(0, toNum(input.dependents, 0)));
    var industry = fourInsIndustryOf(input.industry);
    var size = fourInsSizeOf(input.size);
    var unempPct = cfg.unempPct;
    var unempEmployeePct = unempPct / 2;
    var stabPct = size.pct;
    var accidentPct = industry.pct;

    /* --- 직장인 (근로자·사업주) --- */
    var pensionBase = 0;
    if (monthlyBase > 0) {
      pensionBase = floorTo(monthlyBase, 1000);
      if (pensionBase < cfg.pensionMin) pensionBase = cfg.pensionMin;
      if (pensionBase > cfg.pensionMax) pensionBase = cfg.pensionMax;
    }
    var ePension = monthlyBase > 0 ? floorTo(pensionBase * cfg.pensionPct / 100 / 2, 10) : 0;
    var eHealth = monthlyBase > 0 ? floorTo(monthlyBase * cfg.healthPct / 100 / 2, 10) : 0;
    if (eHealth > cfg.healthMaxPremium) eHealth = cfg.healthMaxPremium;
    if (monthlyBase > 0 && eHealth < cfg.healthMinPremium) eHealth = cfg.healthMinPremium;
    var eLtc = eHealth > 0 ? floorTo(eHealth * cfg.ltcPctOfHealth / 100, 10) : 0;
    var eEmp = monthlyBase > 0 ? floorTo(monthlyBase * unempEmployeePct / 100, 10) : 0;

    var rPension = ePension;             // 사업주 국민연금 4.75% / 5.0% — 근로자와 같은 금액
    var rHealth = eHealth;
    var rLtc = eLtc;
    var rEmpBase = monthlyBase > 0 ? floorTo(monthlyBase * unempPct / 100 / 2, 10) : 0;
    var rStab = monthlyBase > 0 ? floorTo(monthlyBase * stabPct / 100, 10) : 0;
    var rAccident = monthlyBase > 0 ? floorTo(monthlyBase * accidentPct / 100, 10) : 0;

    /* --- 두루누리 사회보험료 지원 --- */
    var durunuriRequested = !!input.durunuri;
    var durunuriApplied = durunuriRequested && monthlyBase > 0 && monthlyBase < FOUR_INS.durunuri.wageLimit;
    var support = { base: 0, employeePension: 0, employeeEmp: 0, employerPension: 0, employerEmp: 0, employee: 0, employer: 0 };
    if (durunuriApplied) {
      var sBase = Math.min(monthlyBase, FOUR_INS.durunuri.capWage);
      var ratio = FOUR_INS.durunuri.supportRatio;
      support.base = sBase;
      support.employeePension = floorTo(floorTo(sBase * cfg.pensionPct / 100 / 2, 10) * ratio, 10);
      support.employeeEmp = floorTo(floorTo(sBase * unempEmployeePct / 100, 10) * ratio, 10);
      support.employerPension = support.employeePension;
      support.employerEmp = floorTo(floorTo(sBase * (unempPct / 2 + stabPct) / 100, 10) * ratio, 10);
      support.employee = support.employeePension + support.employeeEmp;
      support.employer = support.employerPension + support.employerEmp;
    }

    var employeePension = ePension - support.employeePension;
    var employeeEmp = eEmp - support.employeeEmp;
    var employeeTotal = employeePension + eHealth + eLtc + employeeEmp;
    var employerPension = rPension - support.employerPension;
    var employerEmp = rEmpBase + rStab - support.employerEmp;
    var employerTotal = employerPension + rHealth + rLtc + employerEmp + rAccident;
    var combinedTotal = employeeTotal + employerTotal;

    /* --- 지역가입자 (프리랜서·직원 없는 개인사업자) --- */
    var regPensionBase = 0;
    if (monthlyIncome > 0) {
      regPensionBase = floorTo(monthlyIncome, 1000);
      if (regPensionBase < cfg.pensionMin) regPensionBase = cfg.pensionMin;
      if (regPensionBase > cfg.pensionMax) regPensionBase = cfg.pensionMax;
    }
    var regPension = monthlyIncome > 0 ? floorTo(regPensionBase * cfg.pensionPct / 100, 10) : 0;
    var regHealth = monthlyIncome > 0 ? floorTo(monthlyIncome * cfg.healthPct / 100, 10) : 0;
    if (monthlyIncome > 0 && regHealth < cfg.regionalMin) regHealth = cfg.regionalMin;
    if (regHealth > cfg.regionalMax) regHealth = cfg.regionalMax;
    var regLtc = regHealth > 0 ? floorTo(regHealth * cfg.ltcPctOfHealth / 100, 10) : 0;
    var regTotal = regPension + regHealth + regLtc;

    /* --- 개인사업자 (직원 유무) --- */
    var hasEmployees = !!input.hasEmployees;
    var soleRep = { pension: regPension, health: regHealth, ltc: regLtc, total: regTotal };
    var soleStaffEmployer = { pension: 0, health: 0, ltc: 0, employment: 0, stab: 0, accident: 0, total: 0 };
    var soleTotal = regTotal;
    if (hasEmployees && monthlyBase > 0) {
      // 대표 본인: 사업장가입자이지만 가입자·사용자 부담을 모두 본인이 낸다
      var repPension = floorTo(pensionBase * cfg.pensionPct / 100, 10);
      var repHealth = floorTo(monthlyBase * cfg.healthPct / 100, 10);
      if (repHealth > cfg.regionalMax) repHealth = cfg.regionalMax;
      if (repHealth < cfg.healthMinPremium) repHealth = cfg.healthMinPremium;
      var repLtc = floorTo(repHealth * cfg.ltcPctOfHealth / 100, 10);
      soleRep = { pension: repPension, health: repHealth, ltc: repLtc, total: repPension + repHealth + repLtc };
      // 직원 1명(같은 보수)에 대한 사업주 부담
      soleStaffEmployer = {
        pension: employerPension, health: rHealth, ltc: rLtc,
        employment: rEmpBase, stab: rStab, accident: rAccident, total: employerTotal
      };
      soleTotal = soleRep.total + soleStaffEmployer.total;
    }

    var options = [
      {
        key: 'employee', label: '직장인 · 근로자 부담', monthly: employeeTotal, annual: employeeTotal * 12,
        items: { pension: ePension, health: eHealth, ltc: eLtc, employment: eEmp, stab: 0, accident: 0, support: -support.employee }
      },
      {
        key: 'employer', label: '직장인 · 사업주 부담', monthly: employerTotal, annual: employerTotal * 12,
        items: { pension: rPension, health: rHealth, ltc: rLtc, employment: rEmpBase, stab: rStab, accident: rAccident, support: -support.employer }
      },
      {
        key: 'combined', label: '직장인 · 회사 포함 총액', monthly: combinedTotal, annual: combinedTotal * 12,
        items: {
          pension: ePension + rPension, health: eHealth + rHealth, ltc: eLtc + rLtc,
          employment: eEmp + rEmpBase, stab: rStab, accident: rAccident,
          support: -(support.employee + support.employer)
        }
      },
      {
        key: 'regional', label: '지역가입자 (프리랜서)', monthly: regTotal, annual: regTotal * 12,
        items: { pension: regPension, health: regHealth, ltc: regLtc, employment: 0, stab: 0, accident: 0, support: 0 }
      },
      {
        key: 'sole', label: '개인사업자' + (hasEmployees ? ' (직원 1명)' : ' (직원 없음)'), monthly: soleTotal, annual: soleTotal * 12,
        items: hasEmployees ? {
          pension: soleRep.pension + rPension, health: soleRep.health + rHealth,
          ltc: soleRep.ltc + rLtc, employment: rEmpBase,
          stab: rStab, accident: rAccident, support: -support.employer
        } : { pension: regPension, health: regHealth, ltc: regLtc, employment: 0, stab: 0, accident: 0, support: 0 }
      }
    ];

    var valid = monthlyIncome > 0;
    var warnings = [];
    if (!valid) {
      warnings.push('월 보수액(또는 연간 사업소득)을 입력하면 4대보험료를 비교합니다.');
    }
    if (durunuriRequested && !durunuriApplied && monthlyBase >= FOUR_INS.durunuri.wageLimit) {
      warnings.push('두루누리는 월평균보수 270만 원 미만 근로자만 대상입니다. 현재 보수월액 ' + comma(monthlyBase) + '원으로는 지원 대상이 아닙니다.');
    }
    if (durunuriApplied) {
      warnings.push('두루누리 지원은 10인 미만 사업장의 월평균보수 270만 원 미만 신규가입자(지원 신청일 직전 1년간 국민연금·고용보험 가입 이력 없음)와 그 사업주가 대상입니다. 지원 기간은 최대 36개월이고, 지원금은 보수 230만 원 기준으로 상한이 걸립니다.');
    }
    if (basis === 'annual') {
      warnings.push('연간 사업소득 기준으로 계산했습니다. 직장인 비교 열에는 같은 연소득의 월평균에서 비과세액을 뺀 보수월액을 적용했습니다.');
    }
    warnings.push('지역가입자·직원 없는 개인사업자 건강보험은 소득분만 반영했습니다. 주택·토지·전월세 보증금 등 재산에 따른 재산보험료는 빠져 있습니다.');
    if (year === 2027) {
      warnings.push('2027년은 국민연금 10%, 고용보험 실업급여 2.0%(근로자·사업주 각 1.0%)를 반영했습니다. 고용보험 2.0%는 고용보험 및 산업재해보상보험의 보험료징수 등에 관한 법률 시행령 제12조제1항제2호(대통령령 제37053호, 2026-12-31 공포 · 2027-01-01 시행)로 확정된 요율입니다. 장기요양 13.90%(소득 대비 0.9994%)는 노인장기요양보험법 시행령 제4조(대통령령 제37003호, 2026-12-29 공포 · 2027-01-01 시행)로 확정된 요율이고, 건강보험은 7.19% 동결입니다. 산재보험 2027년 업종별 요율은 아직 고시 전이라 2026년 요율을 적용했습니다.');
      warnings.push('국민연금 기준소득월액 상·하한(41만~659만 원)은 2027년 6월 30일까지 적용됩니다. 2027년 7월 이후 상·하한은 아직 고시되지 않았습니다.');
    }
    warnings.push('직장인은 비과세 식대·차량유지비를 뺀 보수월액 기준입니다. 직장가입자의 보수 외 소득(연 2,000만 원 초과) 보험료와 연말정산은 반영하지 않았습니다.');

    return {
      valid: valid,
      year: year,
      basis: basis,
      monthlyIncome: monthlyIncome,
      annualIncome: annualIncome,
      nonTaxable: nonTaxable,
      monthlyBase: monthlyBase,
      dependents: dependents,
      pensionBase: pensionBase,
      industryKey: industry.key,
      industryLabel: industry.label,
      accidentPct: accidentPct,
      sizeKey: size.key,
      sizeLabel: size.label,
      stabPct: stabPct,
      unempPct: unempPct,
      rates: {
        pensionPct: cfg.pensionPct, healthPct: cfg.healthPct, ltcPctOfHealth: cfg.ltcPctOfHealth,
        ltcPct: cfg.ltcPct, unempPct: unempPct, stabPct: stabPct, accidentPct: accidentPct
      },
      durunuriRequested: durunuriRequested,
      durunuriApplied: durunuriApplied,
      support: support,
      employee: {
        pension: employeePension, health: eHealth, ltc: eLtc, employment: employeeEmp,
        total: employeeTotal, annual: employeeTotal * 12, ratePct: monthlyBase > 0 ? employeeTotal / monthlyBase * 100 : 0
      },
      employer: {
        pension: employerPension, health: rHealth, ltc: rLtc, employment: rEmpBase, stab: rStab,
        accident: rAccident, total: employerTotal, annual: employerTotal * 12
      },
      combined: { total: combinedTotal, annual: combinedTotal * 12 },
      regional: { pension: regPension, health: regHealth, ltc: regLtc, total: regTotal, annual: regTotal * 12 },
      sole: {
        hasEmployees: hasEmployees,
        representative: soleRep,
        staffEmployer: soleStaffEmployer,
        total: soleTotal,
        annual: soleTotal * 12
      },
      options: options,
      warnings: warnings
    };
  }

  /* =========================================================
     25) 전세사기 위험도 · 전세보증보험료 셀프 체크 (jeonse-safety.html)
     ---------------------------------------------------------
     2026년 12월 기준 HUG 전세반환보증 · HF 전세지킴보증 · SGI 전세금보장신용보험
       · HUG: 보증한도 = 주택가격 × 90% − 선순위채권
         - 아파트·노인복지주택은 KB시세·부동산원 시세, 주거용 오피스텔은 KB시세 하위평균가
         - 그 밖(연립·다세대, 단독·다가구·다중)은 공시가격 × 140% → × 90% = 공시가 × 126%
         - 보증금 상한 수도권 7억 · 그 외 5억, 선순위채권 주택가격의 60% 이내
           (단독·다가구·다중은 다른 세입자 보증금을 합쳐 80% 이내)
         - 보증료율(2025.3.31 신청분부터): 보증금 구간 × 아파트 여부 × 부채비율 70/80% —
           0.097~0.211%, 선순위채권이 주택가액의 50% 초과 시 10% 할증
         - 할인: 사회배려 60%(연소득 5천만 이하·한부모·1인 고령), 40%(신혼·다자녀 3명·장애인·고령 등)
           중 하나 + 전자계약·모바일HUG·일시납 각 3%
       · HF: HF 전세자금보증 이용자만, 주택가격 12억 이하, LTV 70% 이하 0.04% /
         80% 이하 0.11% / 90% 이하 0.18%, 우대가구 0.01~0.03%p (최저 0.02%)
       · SGI: 아파트 보증금 상한 없음·그 외 10억 이하, 아파트 0.229%·그 외 0.260%,
         LTV 50% 이하 30% 할인·60% 이하 20% 할인·80% 초과 90% 이하 20% 할증,
         공시가격 × 130% 등 넓은 가격 기준(여기서는 시세와 공시가×130% 중 큰 값으로 근사)
       · 보증료 = 보증금액 × 연 보증료율 × 계약기간(일) ÷ 365
       · 위험도: 전세가율, (보증금+선순위)/시세, HUG 126%·90% 한도, 체크리스트를 점수화
     ========================================================= */
  var JEONSE = {
    year: 2026,
    hugCap: { metro: 700000000, local: 500000000 },
    hugLtvPct: 90,
    hugPriceMultiplier: 1.4,
    hugSeniorLimitPct: 60,
    hugSurchargePct: 10,
    hugRates: {
      apt: [[0.097, 0.117, 0.137], [0.102, 0.124, 0.146], [0.107, 0.131, 0.154], [0.113, 0.138, 0.164]],
      other: [[0.111, 0.142, 0.172], [0.117, 0.151, 0.184], [0.124, 0.161, 0.197], [0.132, 0.172, 0.211]]
    },
    hfPriceCap: 1200000000,
    hfPrefPct: 0.02,
    hfMinRatePct: 0.02,
    sgiRates: { apt: 0.229, other: 0.260 },
    sgiCapOther: 1000000000,
    sgiPriceMultiplier: 1.3
  };

  function jeonseTypeLabel(key) {
    if (key === 'villa') return '연립·다세대(빌라)';
    if (key === 'officetel') return '주거용 오피스텔';
    if (key === 'house') return '단독·다가구·다중';
    return '아파트';
  }

  function jeonseSafetyCalc(input) {
    input = input || {};
    var houseType = ['apartment', 'villa', 'officetel', 'house'].indexOf(input.houseType) >= 0 ? input.houseType : 'apartment';
    var region = input.region === 'local' ? 'local' : 'metro';
    var guarantor = ['hug', 'hf', 'sgi'].indexOf(input.guarantor) >= 0 ? input.guarantor : 'hug';
    var isApt = houseType === 'apartment';
    var isVilla = houseType === 'villa';
    var isOfficetel = houseType === 'officetel';
    var isHouseType = houseType === 'house';
    var marketIn = nonNeg(input.marketPrice);
    var announced = nonNeg(input.announced);
    var deposit = nonNeg(input.deposit);
    var senior = nonNeg(input.senior);
    var years = (input.years === 1 || String(input.years) === '1') ? 1 : 2;
    var days = years * 365;

    var estimatedMarket = false;
    var marketPrice = marketIn > 0 ? marketIn : (announced > 0 ? won(announced * JEONSE.hugPriceMultiplier) : 0);
    if (marketIn <= 0 && announced > 0) estimatedMarket = true;

    // HUG·HF가 보는 주택가격
    var recognizedPrice;
    if (isApt || isOfficetel) recognizedPrice = marketPrice > 0 ? marketPrice : won(announced * JEONSE.hugPriceMultiplier);
    else recognizedPrice = announced > 0 ? won(announced * JEONSE.hugPriceMultiplier) : marketPrice;

    var sgiPrice = Math.max(marketPrice, announced > 0 ? won(announced * JEONSE.sgiPriceMultiplier) : 0);
    var valid = deposit > 0 && marketPrice > 0;

    var jeonseRatioPct = marketPrice > 0 ? deposit / marketPrice * 100 : 0;
    var totalRatioPct = marketPrice > 0 ? (deposit + senior) / marketPrice * 100 : 0;
    var totalClaim = deposit + senior;
    var hugPriceValue = recognizedPrice * JEONSE.hugLtvPct / 100;
    var hugLimit = Math.max(0, hugPriceValue - senior);
    var hug126Limit = announced > 0 ? won(announced * 126 / 100) : 0;
    var hug126Pass = valid && announced > 0 ? totalClaim <= hug126Limit + 0.5 : null;
    var hug90Pass = valid && recognizedPrice > 0 ? totalClaim <= hugPriceValue + 0.5 : false;
    var seniorLimit = recognizedPrice * JEONSE.hugSeniorLimitPct / 100;
    var seniorPass = senior <= seniorLimit + 0.5;
    var seniorRatioPct = recognizedPrice > 0 ? senior / recognizedPrice * 100 : 0;
    var depositCap = JEONSE.hugCap[region];
    var depositCapPass = deposit <= depositCap;
    var hugSurcharge = senior > hugPriceValue * 0.5;
    var debtRatioPct = hugPriceValue > 0 ? totalClaim / hugPriceValue * 100 : 0;
    var hfLtvPct = recognizedPrice > 0 ? totalClaim / recognizedPrice * 100 : 0;
    var sgiLtvPct = sgiPrice > 0 ? totalClaim / sgiPrice * 100 : 0;

    var taxDelinq = !!input.taxDelinq;
    var trust = !!input.trust;
    var illegal = !!input.illegal;
    var seizure = !!input.seizure;
    var ownerMismatch = !!input.ownerMismatch;
    var moveIn = input.moveIn !== false;       // 전입신고 완료/예정
    var fixDate = input.fixDate !== false;     // 확정일자 확보/예정
    var brokerSeal = input.brokerSeal !== false;
    var contractYear = input.contractYear !== false;
    var illegalBlock = illegal && !isApt;      // HUG는 아파트만 위반건축물 예외

    /* --- HUG 가입 요건 --- */
    var hugReasons = [];
    if (!depositCapPass) hugReasons.push('보증금이 ' + (region === 'metro' ? '수도권 7억' : '그 외 지역 5억') + ' 원 상한을 넘습니다');
    if (!hug90Pass) hugReasons.push('보증금+선순위채권이 HUG 인정가격의 90%(' + comma(hugPriceValue) + '원)를 넘습니다');
    if (!seniorPass) hugReasons.push('선순위채권이 주택가격의 60%(' + comma(seniorLimit) + '원)를 넘습니다');
    if (illegalBlock) hugReasons.push('위반건축물입니다(아파트 제외)');
    if (!contractYear) hugReasons.push('계약기간이 1년 미만입니다');
    if (!brokerSeal) hugReasons.push('공인중개사 확인·날인이 없는 계약서입니다');
    if (!moveIn) hugReasons.push('전입신고가 되어 있지 않습니다');
    if (!fixDate) hugReasons.push('확정일자를 받지 않았습니다');
    if (trust) hugReasons.push('신탁 등기 주택입니다');
    if (seizure) hugReasons.push('경매·압류 등 권리침해가 있습니다');
    if (ownerMismatch) hugReasons.push('계약서 임대인과 등기부 소유자가 다릅니다');
    var hugEligible = valid && hugReasons.length === 0;

    /* --- HF 가입 요건 --- */
    var hfReasons = [];
    if (!depositCapPass) hfReasons.push('보증금이 ' + (region === 'metro' ? '수도권 7억' : '그 외 지역 5억') + ' 원 상한을 넘습니다');
    if (recognizedPrice > JEONSE.hfPriceCap) hfReasons.push('주택가격이 12억 원을 넘습니다');
    if (!hug90Pass) hfReasons.push('보증금+선순위채권이 주택가격의 90%를 넘습니다');
    if (senior > hugPriceValue * 0.6 + 0.5) hfReasons.push('선순위채권이 주택가액(주택가격×90%)의 60%를 넘습니다');
    if (illegalBlock) hfReasons.push('위반건축물입니다');
    if (!contractYear) hfReasons.push('계약기간이 1년 미만입니다');
    if (!moveIn) hfReasons.push('전입신고가 되어 있지 않습니다');
    if (!fixDate) hfReasons.push('확정일자를 받지 않았습니다');
    if (trust) hfReasons.push('신탁 등기 주택입니다');
    if (seizure) hfReasons.push('경매·압류 등 권리침해가 있습니다');
    if (ownerMismatch) hfReasons.push('계약서 임대인과 등기부 소유자가 다릅니다');
    var hfEligible = valid && hfReasons.length === 0;

    /* --- SGI 가입 요건 --- */
    var sgiReasons = [];
    if (!isApt && deposit > JEONSE.sgiCapOther) sgiReasons.push('아파트 외 주택은 보증금 10억 원 이하만 가입할 수 있습니다');
    if (sgiPrice > 0 && totalClaim > sgiPrice + 0.5) sgiReasons.push('보증금+선순위채권이 SGI 인정가격을 넘습니다');
    if (!contractYear) sgiReasons.push('계약기간이 1년 미만입니다');
    if (!moveIn) sgiReasons.push('전입신고가 되어 있지 않습니다');
    if (!fixDate) sgiReasons.push('확정일자를 받지 않았습니다');
    if (trust) sgiReasons.push('신탁 등기 주택입니다');
    if (seizure) sgiReasons.push('경매·압류 등 권리침해가 있습니다');
    if (ownerMismatch) sgiReasons.push('계약서 임대인과 등기부 소유자가 다릅니다');
    var sgiEligible = valid && sgiReasons.length === 0;

    /* --- 보증료 --- */
    var bracket = deposit <= 100000000 ? 0 : (deposit <= 200000000 ? 1 : (deposit <= 500000000 ? 2 : 3));
    var debtCol = debtRatioPct <= 70 ? 0 : (debtRatioPct <= 80 ? 1 : 2);
    var hugRatePct = JEONSE.hugRates[isApt ? 'apt' : 'other'][bracket][debtCol];
    var social = input.social === '60' ? 0.6 : (input.social === '40' ? 0.4 : 0);
    var hugBasePremium = Math.round(deposit * hugRatePct / 100 * days / 365);
    var hugPremium = Math.round(hugBasePremium * (1 - social) *
      (input.econtract ? 0.97 : 1) * (input.mobile ? 0.97 : 1) * (input.lumpsum ? 0.97 : 1) *
      (hugSurcharge ? 1 + JEONSE.hugSurchargePct / 100 : 1));
    var hugDiscountPct = hugBasePremium > 0 ? Math.round((1 - hugPremium / hugBasePremium) * 1000) / 10 : 0;
    var hugEffRatePct = deposit > 0 && days > 0 ? hugPremium / (deposit * days / 365) * 100 : 0;

    var hfBaseRatePct = hfLtvPct <= 70 ? 0.04 : (hfLtvPct <= 80 ? 0.11 : 0.18);
    var hfRatePct = hfBaseRatePct;
    if (input.hfPref) hfRatePct = Math.max(JEONSE.hfMinRatePct, Math.round((hfRatePct - JEONSE.hfPrefPct) * 1000) / 1000);
    var hfPremium = Math.round(deposit * hfRatePct / 100 * days / 365);

    var sgiBaseRatePct = isApt ? JEONSE.sgiRates.apt : JEONSE.sgiRates.other;
    var sgiRatePct = sgiBaseRatePct;
    if (sgiLtvPct <= 50) sgiRatePct = sgiBaseRatePct * 0.7;
    else if (sgiLtvPct <= 60) sgiRatePct = sgiBaseRatePct * 0.8;
    else if (sgiLtvPct > 80 && sgiLtvPct <= 90) sgiRatePct = sgiBaseRatePct * 1.2;
    sgiRatePct = Math.round(sgiRatePct * 1000) / 1000;
    var sgiPremium = Math.round(deposit * sgiRatePct / 100 * days / 365);

    var guarantee = [
      {
        key: 'hug', label: 'HUG 전세반환보증', shortLabel: 'HUG',
        baseRatePct: hugRatePct, ratePct: Math.round(hugEffRatePct * 1000) / 1000,
        premium: hugPremium, eligible: hugEligible, reasons: hugReasons,
        note: '보증한도 ' + comma(hugLimit) + '원' + (hugSurcharge ? ' · 선순위 50% 초과 10% 할증' : '') +
          (hugDiscountPct !== 0 ? ' · 할인 반영 ' + hugDiscountPct + '%' : '')
      },
      {
        key: 'hf', label: 'HF 전세지킴보증', shortLabel: 'HF',
        baseRatePct: hfBaseRatePct, ratePct: hfRatePct,
        premium: hfPremium, eligible: hfEligible, reasons: hfReasons,
        note: 'HF 전세자금보증 이용·동시 신청자만' + (input.hfPref ? ' · 우대 0.02%p 반영' : '')
      },
      {
        key: 'sgi', label: 'SGI 전세금보장신용보험', shortLabel: 'SGI',
        baseRatePct: sgiBaseRatePct, ratePct: sgiRatePct,
        premium: sgiPremium, eligible: sgiEligible, reasons: sgiReasons,
        note: 'LTV ' + (Math.round(sgiLtvPct * 10) / 10) + '% 구간 요율 반영'
      }
    ];
    var selected = guarantee[0];
    for (var gi = 0; gi < guarantee.length; gi++) if (guarantee[gi].key === guarantor) selected = guarantee[gi];

    /* --- 위험도 점수 --- */
    var score = 0;
    var reasons = [];
    function addRisk(points, text) { score += points; reasons.push({ points: points, text: text }); }
    if (valid) {
      if (jeonseRatioPct >= 90) addRisk(45, '전세가율 ' + (Math.round(jeonseRatioPct * 10) / 10) + '% — 시세의 90% 이상(깡통전세 위험)');
      else if (jeonseRatioPct >= 80) addRisk(30, '전세가율 ' + (Math.round(jeonseRatioPct * 10) / 10) + '% — 시세의 80% 이상');
      else if (jeonseRatioPct >= 70) addRisk(15, '전세가율 ' + (Math.round(jeonseRatioPct * 10) / 10) + '% — 시세의 70% 이상');
      if (totalRatioPct >= 100) addRisk(35, '(보증금+선순위)/시세 ' + (Math.round(totalRatioPct * 10) / 10) + '% — 집값보다 채권이 큽니다');
      else if (totalRatioPct >= 90) addRisk(20, '(보증금+선순위)/시세 ' + (Math.round(totalRatioPct * 10) / 10) + '% — 90% 이상');
      else if (totalRatioPct >= 80) addRisk(10, '(보증금+선순위)/시세 ' + (Math.round(totalRatioPct * 10) / 10) + '% — 80% 이상');
      if (announced > 0 && hug126Pass === false) addRisk(20, 'HUG 공시가 126% 기준 초과 — ' + comma(totalClaim) + '원 > ' + comma(hug126Limit) + '원');
      if (!hug90Pass) addRisk(20, 'HUG 보증한도(인정가격×90% − 선순위) 초과 — 보증금 ' + comma(deposit) + '원 > 한도 ' + comma(hugLimit) + '원');
      if (!seniorPass) addRisk(15, '선순위채권이 주택가격의 60%를 넘습니다(' + comma(senior) + '원)');
      if (!depositCapPass) addRisk(10, '보증금이 ' + (region === 'metro' ? '수도권 7억' : '그 외 지역 5억') + ' 원 상한을 넘습니다');
      if (taxDelinq) addRisk(25, '임대인 국세·지방세 체납');
      if (trust) addRisk(30, '임대인 신탁 등기');
      if (illegalBlock) addRisk(20, '위반건축물(아파트 제외)');
      if (seizure) addRisk(25, '경매·압류·가압류 등 권리침해');
      if (ownerMismatch) addRisk(20, '계약서 임대인과 등기부 소유자 불일치');
      if (!moveIn) addRisk(15, '전입신고 안 됨');
      if (!fixDate) addRisk(15, '확정일자 미확보');
      if (!brokerSeal) addRisk(10, '공인중개사 확인·날인 없는 계약서');
      if (!contractYear) addRisk(10, '계약기간 1년 미만');
    }
    var grade = score >= 50 ? 'danger' : (score >= 15 ? 'caution' : 'safe');
    var gradeLabel = grade === 'danger' ? '위험' : (grade === 'caution' ? '주의' : '안전');

    var checks = [
      {
        key: 'hug126', label: 'HUG 공시가 126% 기준', group: '금액',
        detail: announced > 0
          ? '보증금+선순위 ' + comma(totalClaim) + '원 ' + (hug126Pass ? '≤' : '>') + ' 공시가×126% ' + comma(hug126Limit) + '원'
          : '공시가격을 입력하면 확인할 수 있습니다',
        state: hug126Pass === null ? 'unknown' : (hug126Pass ? 'pass' : 'fail')
      },
      {
        key: 'hug90', label: 'HUG·HF 보증한도 (인정가격×90% − 선순위)', group: '금액',
        detail: '보증금 ' + comma(deposit) + '원 ' + (deposit <= hugLimit + 0.5 ? '≤' : '>') + ' 한도 ' + comma(hugLimit) + '원',
        state: hug90Pass && deposit <= hugLimit + 0.5 ? 'pass' : 'fail'
      },
      {
        key: 'senior', label: '선순위채권 주택가격의 60% 이내', group: '금액',
        detail: '선순위 ' + comma(senior) + '원 (' + (Math.round(seniorRatioPct * 10) / 10) + '%) vs 기준 ' + comma(seniorLimit) + '원',
        state: seniorPass ? 'pass' : 'fail'
      },
      {
        key: 'cap', label: 'HUG·HF 보증금 상한', group: '금액',
        detail: (region === 'metro' ? '수도권 7억 원' : '그 외 지역 5억 원') + ' — 보증금 ' + comma(deposit) + '원',
        state: depositCapPass ? 'pass' : 'fail'
      },
      { key: 'term', label: '계약기간 1년 이상', group: '계약', detail: contractYear ? '충족' : '1년 미만', state: contractYear ? 'pass' : 'fail' },
      { key: 'broker', label: '공인중개사 확인·날인 계약서', group: '계약', detail: brokerSeal ? '확인' : '확인·날인 없음', state: brokerSeal ? 'pass' : 'fail' },
      { key: 'movein', label: '전입신고', group: '권리', detail: moveIn ? '완료·예정' : '미이행', state: moveIn ? 'pass' : 'fail' },
      { key: 'fixdate', label: '확정일자', group: '권리', detail: fixDate ? '확보·예정' : '미확보', state: fixDate ? 'pass' : 'fail' },
      { key: 'trust', label: '임대인 신탁 등기 없음', group: '임대인', detail: trust ? '신탁 등기 있음' : '없음', state: trust ? 'fail' : 'pass' },
      { key: 'seizure', label: '경매·압류 등 권리침해 없음', group: '권리', detail: seizure ? '권리침해 있음' : '없음', state: seizure ? 'fail' : 'pass' },
      { key: 'owner', label: '계약서 임대인 = 등기부 소유자', group: '임대인', detail: ownerMismatch ? '불일치' : '일치', state: ownerMismatch ? 'fail' : 'pass' },
      { key: 'illegal', label: '위반건축물 아님', group: '임대인', detail: illegal ? (isApt ? '위반건축물 (아파트는 HUG 예외)' : '위반건축물') : '아님', state: illegalBlock ? 'fail' : (illegal ? 'warn' : 'pass') },
      { key: 'tax', label: '임대인 세금 체납 없음', group: '임대인', detail: taxDelinq ? '국세·지방세 체납' : '체납 없음(안심임대인 조회 확인)', state: taxDelinq ? 'fail' : 'pass' }
    ];

    var warnings = [];
    if (!valid) warnings.push('전세보증금과 주택 시세(또는 공시가격)를 입력하면 위험도와 예상 보증료를 계산합니다.');
    if (estimatedMarket) warnings.push('시세를 비워 공시가격×140%를 시세로 추정했습니다. KB시세·실거래가를 넣으면 전세가율이 정확해집니다.');
    if (announced <= 0) warnings.push('공시가격을 넣으면 HUG 공시가 126% 기준과 빌라·단독의 HUG 인정가격을 확인할 수 있습니다.');
    if (isVilla || isHouseType) warnings.push('연립·다세대·단독·다가구는 HUG가 공시가격×140%를 주택가격으로 보고 여기에 90%를 적용합니다(공시가×126% 룰). 단독·다가구·다중은 다른 세입자 보증금을 합쳐 80% 이내인지도 봅니다.');
    if (isOfficetel) warnings.push('주거용 오피스텔은 HUG가 KB시세 하위평균가를 먼저 보고, 없으면 국세청 기준시가×140%를 적용합니다.');
    if (hugSurcharge) warnings.push('선순위채권이 주택가액(인정가격×90%)의 50%를 넘어 HUG 예상 보증료에 10% 할증을 반영했습니다.');
    if (taxDelinq) warnings.push('임대인 세금 체납은 안심전세 앱의 안심임대인 조회와 국세·지방세 완납증명서로 꼭 확인하세요. 체납이 있으면 보증금을 돌려받기 어려울 수 있습니다.');

    return {
      valid: valid,
      year: JEONSE.year,
      houseType: houseType,
      houseTypeLabel: jeonseTypeLabel(houseType),
      region: region,
      regionLabel: region === 'metro' ? '수도권' : '그 외 지역',
      guarantor: guarantor,
      years: years,
      days: days,
      marketPrice: marketPrice,
      marketInput: marketIn,
      announced: announced,
      estimatedMarket: estimatedMarket,
      recognizedPrice: recognizedPrice,
      sgiPrice: sgiPrice,
      deposit: deposit,
      senior: senior,
      totalClaim: totalClaim,
      jeonseRatioPct: jeonseRatioPct,
      totalRatioPct: totalRatioPct,
      debtRatioPct: debtRatioPct,
      hfLtvPct: hfLtvPct,
      sgiLtvPct: sgiLtvPct,
      seniorRatioPct: seniorRatioPct,
      hugPriceValue: hugPriceValue,
      hugLimit: hugLimit,
      hug126Limit: hug126Limit,
      hug126Pass: hug126Pass,
      hug90Pass: hug90Pass,
      seniorPass: seniorPass,
      seniorLimit: seniorLimit,
      depositCap: depositCap,
      depositCapPass: depositCapPass,
      hugSurcharge: hugSurcharge,
      hugEligible: hugEligible,
      hfEligible: hfEligible,
      sgiEligible: sgiEligible,
      hugReasons: hugReasons,
      hfReasons: hfReasons,
      sgiReasons: sgiReasons,
      hugRatePct: hugRatePct,
      hugBasePremium: hugBasePremium,
      hugPremium: hugPremium,
      hugDiscountPct: hugDiscountPct,
      hugEffRatePct: hugEffRatePct,
      hfRatePct: hfRatePct,
      hfPremium: hfPremium,
      sgiRatePct: sgiRatePct,
      sgiPremium: sgiPremium,
      guarantee: guarantee,
      selected: selected,
      score: score,
      grade: grade,
      gradeLabel: gradeLabel,
      reasons: reasons,
      checks: checks,
      warnings: warnings
    };
  }


  /* =========================================================
     25) ISA 중개형 · 청년도약계좌 · 청년미래적금 · 청년내일저축계좌 만기 비교 (isa-youth.html)
     ---------------------------------------------------------
     - 매월 초에 같은 금액을 납입하고, 만기 이자는 단리로 계산합니다.
         적금 이자 = 월 납입액 × (연 이율 ÷ 12) × n(n+1) ÷ 2
       (정부기여금 이자도 같은 방식으로 계산합니다.)
     - ISA 중개형: 비과세 한도(일반형 200만 / 서민·농어민형 400만)까지 비과세,
       초과 수익은 9.9% 분리과세(지방소득세 포함). 의무가입 3년, 연 2,000만·총 1억 원 한도.
       2027년 1월 신규 가입·연장분부터 만기 최장 5년 제한이 시행될 예정입니다.
     - 청년도약계좌: 5년 만기, 월 최대 70만 원. 소득구간별 정부기여금(2025년 1월 납입분부터):
         총급여 2,400만 원 이하 : 월 40만 원까지 6.0% + 40~70만 원 3.0% → 월 최대 33,000원
         2,400~3,600만 원       : 월 50만 원까지 4.6% + 50~70만 원 3.0% → 월 최대 29,000원
         3,600~4,800만 원       : 월 60만 원까지 3.7% + 60~70만 원 3.0% → 월 최대 25,200원
         4,800~6,000만 원       : 월 70만 원까지 3.0%                  → 월 최대 21,000원
         6,000~7,500만 원       : 기여금 없음(이자 소득 비과세만)
       3년 이상 유지 후 중도해지하면 이자 비과세는 유지되고 기여금은 60%를 받습니다.
       신규 가입은 2025년 12월 31일 종료되어 기존 가입자 만기 계산용입니다.
     - 청년미래적금: 3년 만기, 월 최대 50만 원. 일반형 6% / 우대형 12% / 기여금 미대상 0%.
       납입금과 기여금의 이자 소득은 비과세입니다.
     - 청년내일저축계좌: 3년 만기, 본인 월 10~50만 원. 월 10만 원 이상 납입하면 근로소득장려금
       월 30만 원이 정액으로 적립됩니다(이자는 본인 저축액에만 붙고 일반과세 15.4%).
     - 일반 과세 예적금: 이자 전액에 15.4%(소득세 14% + 지방소득세 1.4%).
     - 실질 연환산 수익률 = (최종 수령액 − 본인 납입 원금) ÷ 평균 잔액 ÷ (기간 연수) × 100,
       평균 잔액 = 월 납입액 × (개월 + 1) ÷ 2.
     ========================================================= */
  var ISA_YOUTH = {
    maxRatePct: 20,
    maxMonthly: 10000000,
    generalTaxPct: 15.4,
    isaTaxPct: 9.9,
    isaAnnualLimit: 20000000,
    isaTotalLimit: 100000000,
    leapMonthlyLimit: 700000,
    leapEarlyGovPct: 60,
    leapEarlyMonths: 36,
    leapFullMonths: 60,
    futureMonthlyLimit: 500000,
    futureMonths: 36,
    tomorrowMinMonthly: 100000,
    tomorrowMaxMonthly: 500000,
    tomorrowGovMonthly: 300000,
    tomorrowMonths: 36,
    products: [
      { key: 'isa-general', label: 'ISA 중개형 · 일반형', shortLabel: 'ISA 일반형', type: 'isa', isaType: 'general', nonTaxable: 2000000 },
      { key: 'isa-seomin', label: 'ISA 중개형 · 서민·농어민형', shortLabel: 'ISA 서민·농어민형', type: 'isa', isaType: 'seomin', nonTaxable: 4000000 },
      { key: 'leap', label: '청년도약계좌 (5년)', shortLabel: '청년도약계좌', type: 'leap' },
      { key: 'future-general', label: '청년미래적금 · 일반형 (기여금 6%)', shortLabel: '청년미래적금 일반형', type: 'future', futureType: 'general', contribPct: 6 },
      { key: 'future-preferred', label: '청년미래적금 · 우대형 (기여금 12%)', shortLabel: '청년미래적금 우대형', type: 'future', futureType: 'preferred', contribPct: 12 },
      { key: 'tomorrow', label: '청년내일저축계좌 (월 30만 원 지원)', shortLabel: '청년내일저축계좌', type: 'tomorrow' },
      { key: 'general', label: '일반 과세 예적금 (15.4%)', shortLabel: '일반 과세 예적금', type: 'general' }
    ],
    leapTiers: [
      { key: 'b1', label: '총급여 2,400만 원 이하 (월 40만 원까지 6.0% + 초과분 3.0%)', baseLimit: 400000, basePct: 6.0, extraPct: 3.0 },
      { key: 'b2', label: '총급여 2,400~3,600만 원 (월 50만 원까지 4.6% + 초과분 3.0%)', baseLimit: 500000, basePct: 4.6, extraPct: 3.0 },
      { key: 'b3', label: '총급여 3,600~4,800만 원 (월 60만 원까지 3.7% + 초과분 3.0%)', baseLimit: 600000, basePct: 3.7, extraPct: 3.0 },
      { key: 'b4', label: '총급여 4,800~6,000만 원 (월 70만 원까지 3.0%)', baseLimit: 700000, basePct: 3.0, extraPct: 3.0 },
      { key: 'b5', label: '총급여 6,000~7,500만 원 (기여금 없음 · 이자 비과세만)', baseLimit: 0, basePct: 0, extraPct: 0 }
    ]
  };

  function isaYouthProductOf(key) {
    for (var i = 0; i < ISA_YOUTH.products.length; i++) {
      if (ISA_YOUTH.products[i].key === key) return ISA_YOUTH.products[i];
    }
    return ISA_YOUTH.products[0];
  }

  function isaYouthLeapTierOf(key) {
    for (var i = 0; i < ISA_YOUTH.leapTiers.length; i++) {
      if (ISA_YOUTH.leapTiers[i].key === key) return ISA_YOUTH.leapTiers[i];
    }
    return ISA_YOUTH.leapTiers[1];
  }

  /** 적립식 단리 이자: 매월 초 납입, n개월째 납입금은 1개월치 이자 */
  function isaYouthSimpleInterest(monthly, months, ratePct) {
    if (!(monthly > 0) || !(months > 0) || !(ratePct > 0)) return 0;
    return monthly * (ratePct / 100 / 12) * months * (months + 1) / 2;
  }

  /** 청년도약계좌 월 정부기여금 (2025년 1월 납입분부터 월 70만 원까지 매칭) */
  function isaYouthLeapMonthly(tier, monthly) {
    var capped = Math.min(nonNeg(monthly), ISA_YOUTH.leapMonthlyLimit);
    if (capped <= 0 || !tier) return 0;
    var base = Math.min(capped, tier.baseLimit);
    var extra = Math.max(0, capped - tier.baseLimit);
    return base * tier.basePct / 100 + extra * tier.extraPct / 100;
  }

  function isaYouthCalc(input) {
    input = input || {};
    var years = Math.round(toNum(input.years, 3)) === 5 ? 5 : 3;
    var months = years * 12;
    var monthlyIn = nonNeg(input.monthly);
    if (monthlyIn > ISA_YOUTH.maxMonthly) monthlyIn = ISA_YOUTH.maxMonthly;
    monthlyIn = won(monthlyIn);
    var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), ISA_YOUTH.maxRatePct));
    var generalRatePct = (input.generalRatePct === '' || input.generalRatePct == null)
      ? ratePct
      : Math.max(0, Math.min(toNum(input.generalRatePct, ratePct), ISA_YOUTH.maxRatePct));
    var product = isaYouthProductOf(input.product);
    var tier = isaYouthLeapTierOf(input.leapIncome);
    var valid = monthlyIn > 0;

    function avgOf(monthly, n) { return monthly * (n + 1) / 2; }
    function annualOf(net, principal, avg, n) {
      if (!(avg > 0) || !(n > 0)) return 0;
      return (net - principal) / avg / (n / 12) * 100;
    }

    function buildRow(p, index) {
      var n = months;
      var y = years;
      var monthly = monthlyIn;
      var principal = 0;
      var interest = 0;
      var tax = 0;
      var gov = 0;
      var taxNote = '비과세';
      var termNote = years + '년';
      var contribMonthly = 0;
      var capped = false;

      if (p.type === 'isa') {
        principal = monthly * n;
        interest = isaYouthSimpleInterest(monthly, n, ratePct);
        var taxable = Math.max(0, interest - p.nonTaxable);
        tax = won(taxable * ISA_YOUTH.isaTaxPct / 100);
        taxNote = interest <= p.nonTaxable ? '비과세 (한도 이내)' : '분리과세 9.9%';
      } else if (p.type === 'leap') {
        n = years === 3 ? ISA_YOUTH.leapEarlyMonths : ISA_YOUTH.leapFullMonths;
        y = n / 12;
        capped = monthlyIn > ISA_YOUTH.leapMonthlyLimit;
        monthly = Math.min(monthlyIn, ISA_YOUTH.leapMonthlyLimit);
        principal = monthly * n;
        interest = isaYouthSimpleInterest(monthly, n, ratePct);
        contribMonthly = isaYouthLeapMonthly(tier, monthly);
        var govGross = contribMonthly * n + isaYouthSimpleInterest(contribMonthly, n, ratePct);
        if (years === 3) {
          gov = won(govGross * ISA_YOUTH.leapEarlyGovPct / 100);
          termNote = '3년 시점 (기여금 60%)';
        } else {
          gov = won(govGross);
          termNote = '5년 만기';
        }
        tax = 0;
        taxNote = '비과세';
      } else if (p.type === 'future') {
        n = ISA_YOUTH.futureMonths;
        y = 3;
        capped = monthlyIn > ISA_YOUTH.futureMonthlyLimit;
        monthly = Math.min(monthlyIn, ISA_YOUTH.futureMonthlyLimit);
        principal = monthly * n;
        interest = isaYouthSimpleInterest(monthly, n, ratePct);
        contribMonthly = monthly * p.contribPct / 100;
        gov = won(contribMonthly * n + isaYouthSimpleInterest(contribMonthly, n, ratePct));
        tax = 0;
        taxNote = '비과세';
        termNote = '3년 만기';
      } else if (p.type === 'tomorrow') {
        n = ISA_YOUTH.tomorrowMonths;
        y = 3;
        capped = monthlyIn > ISA_YOUTH.tomorrowMaxMonthly;
        monthly = Math.min(monthlyIn, ISA_YOUTH.tomorrowMaxMonthly);
        principal = monthly * n;
        interest = isaYouthSimpleInterest(monthly, n, ratePct);
        tax = won(interest * ISA_YOUTH.generalTaxPct / 100);
        taxNote = '일반과세 15.4%';
        gov = monthly >= ISA_YOUTH.tomorrowMinMonthly ? ISA_YOUTH.tomorrowGovMonthly * n : 0;
        termNote = '3년 만기';
      } else {
        n = months;
        y = years;
        principal = monthly * n;
        interest = isaYouthSimpleInterest(monthly, n, generalRatePct);
        tax = won(interest * ISA_YOUTH.generalTaxPct / 100);
        taxNote = '일반과세 15.4%';
      }

      interest = won(interest);
      var avg = avgOf(monthly, n);
      var net = won(principal + interest - tax + gov);
      return {
        key: p.key,
        label: p.label,
        shortLabel: p.shortLabel,
        type: p.type,
        isaType: p.isaType || null,
        futureType: p.futureType || null,
        index: index,
        ratePct: p.type === 'future' ? p.contribPct : (p.type === 'general' ? generalRatePct : ratePct),
        months: n,
        years: y,
        termNote: termNote,
        monthly: monthly,
        capped: capped,
        contribMonthly: contribMonthly,
        principal: won(principal),
        interest: interest,
        tax: tax,
        taxNote: taxNote,
        gov: won(gov),
        net: net,
        avgPrincipal: won(avg),
        annualizedPct: annualOf(net, principal, avg, n)
      };
    }

    var rows = [];
    for (var i = 0; i < ISA_YOUTH.products.length; i++) {
      rows.push(buildRow(ISA_YOUTH.products[i], i));
    }
    var byKey = {};
    for (var j = 0; j < rows.length; j++) byKey[rows[j].key] = rows[j];

    var productRows = [];
    for (var k = 0; k < rows.length; k++) {
      if (rows[k].key !== 'general') productRows.push(rows[k]);
    }
    var ranked = productRows.slice().sort(function (a, b) {
      if (b.net !== a.net) return b.net - a.net;
      return a.index - b.index;
    });
    var selected = byKey[product.key] || rows[0];
    var best = ranked[0];
    var rank = 1;
    for (var r = 0; r < ranked.length; r++) {
      if (ranked[r].key === selected.key) { rank = r + 1; break; }
    }

    /* 선택한 상품과 같은 기간·같은 월 납입액을 일반 과세 예적금에 넣었을 때와 비교 */
    var compInterest = won(isaYouthSimpleInterest(selected.monthly, selected.months, generalRatePct));
    var compTax = won(compInterest * ISA_YOUTH.generalTaxPct / 100);
    var compNet = won(selected.principal + compInterest - compTax);
    var diffVsGeneral = selected.net - compNet;
    var generalRow = byKey.general;

    var warnings = [];
    if (!valid) warnings.push('월 납입액을 입력하면 상품별 만기 수령액과 실질 연환산 수익률을 비교합니다.');
    if (valid && ratePct === 0 && generalRatePct === 0) warnings.push('연 수익률이 0%이면 이자·수익은 0원으로 계산됩니다.');
    if (valid && ratePct > 12) warnings.push('연 ' + ratePct + '%는 예·적금·절세계좌에서 흔치 않은 수익률입니다. 입력값을 확인하세요.');
    if (valid && monthlyIn * 12 > ISA_YOUTH.isaAnnualLimit) {
      warnings.push('ISA 연 납입한도는 2,000만 원입니다. 월 ' + comma(Math.ceil(ISA_YOUTH.isaAnnualLimit / 12)) + '원을 넘는 납입분은 세제혜택 한도 밖입니다.');
    }
    if (valid && monthlyIn * months > ISA_YOUTH.isaTotalLimit) {
      warnings.push('ISA 총 납입한도는 1억 원입니다. 선택한 기간 납입액이 1억 원을 넘으면 초과분은 세제혜택 대상이 아닙니다.');
    }
    if (valid && monthlyIn > ISA_YOUTH.leapMonthlyLimit) {
      warnings.push('청년도약계좌는 월 70만 원까지만 납입·기여금 매칭됩니다(70만 원 기준으로 계산).');
    }
    if (valid && monthlyIn > ISA_YOUTH.futureMonthlyLimit) {
      warnings.push('청년미래적금은 월 50만 원까지만 납입·기여금 매칭됩니다(50만 원 기준으로 계산).');
    }
    if (valid && monthlyIn > ISA_YOUTH.tomorrowMaxMonthly) {
      warnings.push('청년내일저축계좌 본인 저축은 월 50만 원까지입니다(50만 원 기준으로 계산).');
    }
    if (valid && monthlyIn < ISA_YOUTH.tomorrowMinMonthly) {
      warnings.push('청년내일저축계좌는 월 10만 원 이상 납입해야 근로소득장려금(월 30만 원)이 적립됩니다.');
    }
    if (valid && years === 3) {
      warnings.push('청년도약계좌는 5년 만기 상품이라 3년 선택 시 3년 이상 유지 후 중도해지 기준(기여금 60%·이자 비과세)으로 계산했습니다.');
    }
    if (valid && years === 5) {
      warnings.push('청년미래적금·청년내일저축계좌는 3년 만기 상품이라 5년 선택 시에도 3년 만기 기준으로 표시합니다(실질 연환산 수익률로 비교).');
    }
    if (valid && tier.key === 'b5' && (selected.type === 'leap' || product.key === 'leap')) {
      warnings.push('총급여 6,000만 원 초과~7,500만 원 이하는 청년도약계좌 정부기여금이 없고 이자 소득 비과세만 적용됩니다.');
    }
    if (valid && product.key === 'future-preferred') {
      warnings.push('청년미래적금 우대형(12%)은 중소기업 재직자·신규 취업자·소상공인 등 요건과 소득·가구소득 기준을 충족해야 합니다.');
    }
    if (valid && product.key === 'isa-seomin') {
      warnings.push('ISA 서민·농어민형은 직전 연도 총급여 5,000만 원(종합소득 3,800만 원) 이하 등 요건을 충족해야 비과세 한도 400만 원이 적용됩니다.');
    }
    if (valid && product.key === 'tomorrow') {
      warnings.push('청년내일저축계좌는 기준 중위소득 50% 이하 가구의 만 15~39세 청년이 대상이며, 만기 지급은 근로활동 유지·교육 이수·자금사용계획서 제출 등의 요건을 충족해야 합니다.');
    }

    return {
      valid: valid,
      years: years,
      months: months,
      monthly: monthlyIn,
      ratePct: ratePct,
      generalRatePct: generalRatePct,
      product: product.key,
      productLabel: product.label,
      leapTier: tier.key,
      leapTierLabel: tier.label,
      leapMonthlyContribution: won(isaYouthLeapMonthly(tier, Math.min(monthlyIn, ISA_YOUTH.leapMonthlyLimit))),
      rows: rows,
      byKey: byKey,
      selected: selected,
      best: best,
      bestKey: best.key,
      rank: rank,
      ranked: ranked,
      generalRow: generalRow,
      comparisonNet: compNet,
      diffVsGeneral: diffVsGeneral,
      warnings: warnings
    };
  }

  /* =========================================================
     26) 대환대출 갈아타기 손익분기 계산기 (refinance.html)
     ---------------------------------------------------------
     - 기존 대출과 새 대출 모두 같은 잔액·같은 남은 기간·같은 상환방식으로
       회차별 스케줄(loanPlan)을 다시 만들어 남은 이자를 비교합니다.
     - 이자 절감액 = 기존 총 잔여이자 − 새 대출 총이자
     - 초기 갈아타기 비용 = 중도상환수수료 + 인지세(차주 50%) + 설정·말소 등 부대비용
     - 중도상환수수료(기본): 잔액 × 수수료율 × (부과기간 − 경과일수) ÷ 부과기간
         · 부과기간 = 대출기간과 3년(1,095일) 중 짧은 쪽 (금소법상 3년 제한)
         · 경과일수 = 경과 개월 × 365 ÷ 12 (윤년·실제 날짜는 따지지 않음)
         · '잔여기간 비례'를 끄면 잔액 × 수수료율 전액, '면제'를 켜면 0원
     - 인지세(인지세법 §3·§6): 5천만 원 이하 0원, ~1억 7만, ~10억 15만, 10억 초과 35만 원,
       은행 가계대출 표준약정서에 따라 차주와 은행이 각 50% 부담
     - 손익분기 회수 개월 = 회차별 (기존 이자 − 새 이자)를 누적해 초기 비용을 처음 넘는 달
     - 판정: 순이익(총 이자 절감 − 초기 비용) > 0이면 갈아타기 유리, 그 외 불리
     ========================================================= */
  var REFINANCE = {
    maxMonths: 600,
    maxRatePct: 30,
    maxPrepayRatePct: 10,
    feeCapMonths: 36,
    feeCapDays: 1095,
    stampBorrowerSharePct: 50,
    stampBrackets: [
      { max: 50000000, total: 0, label: '5천만 원 이하 비과세' },
      { max: 100000000, total: 70000, label: '5천만 원 초과~1억 원 이하 7만 원' },
      { max: 1000000000, total: 150000, label: '1억 원 초과~10억 원 이하 15만 원' },
      { max: Infinity, total: 350000, label: '10억 원 초과 35만 원' }
    ]
  };

  function refinanceStampTaxOf(amount) {
    var a = nonNeg(amount);
    var bracket = REFINANCE.stampBrackets[REFINANCE.stampBrackets.length - 1];
    for (var i = 0; i < REFINANCE.stampBrackets.length; i++) {
      if (a <= REFINANCE.stampBrackets[i].max) { bracket = REFINANCE.stampBrackets[i]; break; }
    }
    var share = won(bracket.total * REFINANCE.stampBorrowerSharePct / 100);
    return { amount: a, total: bracket.total, share: share, borrowerSharePct: REFINANCE.stampBorrowerSharePct, label: bracket.label };
  }

  function refinanceCalc(input) {
    input = input || {};
    var balanceRaw = nonNeg(input.balance);
    if (balanceRaw > 1000000000000) balanceRaw = 1000000000000;
    var balance = won(balanceRaw);
    var oldRatePct = Math.max(0, Math.min(toNum(input.oldRatePct, 0), REFINANCE.maxRatePct));
    var newRatePct = Math.max(0, Math.min(toNum(input.newRatePct, 0), REFINANCE.maxRatePct));
    var months = Math.round(nonNeg(input.months));
    if (months > REFINANCE.maxMonths) months = REFINANCE.maxMonths;
    var method = loanMethodOf(input.method);
    var prepayRatePct = Math.max(0, Math.min(toNum(input.prepayRatePct, 0), REFINANCE.maxPrepayRatePct));
    var prepayWaived = !!input.prepayWaived;
    var prepayProrate = input.prepayProrate !== false && input.prepayProrate !== '0' && input.prepayProrate !== 0;
    var elapsedMonths = Math.round(nonNeg(input.elapsedMonths));
    if (elapsedMonths > REFINANCE.maxMonths) elapsedMonths = REFINANCE.maxMonths;
    var extraCost = won(nonNeg(input.extraCost));

    var valid = balance > 0 && months >= 1;

    var oldPlan = loanPlan({ principal: balance, ratePct: oldRatePct, months: months || 1, method: method.key });
    var newPlan = loanPlan({ principal: balance, ratePct: newRatePct, months: months || 1, method: method.key });

    var totalInterestSaved = oldPlan.totalInterest - newPlan.totalInterest;
    var totalPaymentSaved = oldPlan.totalPayment - newPlan.totalPayment;
    var monthlyDiffFirst = oldPlan.firstPayment - newPlan.firstPayment;
    var monthlyDiffAvg = oldPlan.avgPayment - newPlan.avgPayment;
    var monthlyDiffLast = oldPlan.lastPayment - newPlan.lastPayment;

    /* 중도상환수수료 */
    var feeInfo = { amount: 0, waived: prepayWaived, prorated: prepayProrate, ratePct: prepayRatePct, elapsedDays: 0, feePeriodDays: 0, remainingDays: 0, ratioPct: 0 };
    if (balance > 0 && prepayRatePct > 0) {
      feeInfo.elapsedDays = Math.round(elapsedMonths * 365 / 12);
      var termMonths = elapsedMonths + Math.max(months, 0);
      feeInfo.feePeriodDays = Math.min(REFINANCE.feeCapDays, Math.round(termMonths * 365 / 12));
      if (prepayWaived) {
        feeInfo.amount = 0;
      } else if (feeInfo.feePeriodDays <= 0) {
        feeInfo.amount = 0;
      } else if (!prepayProrate) {
        feeInfo.amount = won(balance * prepayRatePct / 100);
        feeInfo.remainingDays = feeInfo.feePeriodDays;
        feeInfo.ratioPct = 100;
      } else {
        feeInfo.remainingDays = Math.max(0, feeInfo.feePeriodDays - feeInfo.elapsedDays);
        feeInfo.ratioPct = feeInfo.remainingDays / feeInfo.feePeriodDays * 100;
        feeInfo.amount = feeInfo.remainingDays > 0
          ? won(balance * prepayRatePct / 100 * feeInfo.remainingDays / feeInfo.feePeriodDays)
          : 0;
      }
    }

    var stamp = refinanceStampTaxOf(balance);
    var upfrontCost = feeInfo.amount + stamp.share + extraCost;
    var netSavings = totalInterestSaved - upfrontCost;

    /* 손익분기 회수 개월: 매달 줄어드는 이자를 누적해 초기 비용을 처음 넘는 회차 */
    var breakEvenMonths = null;
    var cumulative = 0;
    var cumulativeRows = [];
    if (valid) {
      for (var m = 1; m <= oldPlan.rows.length; m++) {
        var savedThisMonth = oldPlan.rows[m - 1].interest - newPlan.rows[m - 1].interest;
        cumulative += savedThisMonth;
        cumulativeRows.push({ month: m, saved: savedThisMonth, cumulative: cumulative });
      }
      if (totalInterestSaved > 0 && netSavings >= 0) {
        if (upfrontCost <= 0) {
          breakEvenMonths = 0;
        } else {
          for (var c = 0; c < cumulativeRows.length; c++) {
            if (cumulativeRows[c].cumulative >= upfrontCost) { breakEvenMonths = cumulativeRows[c].month; break; }
          }
        }
      }
    }

    var verdict = 'none';
    var verdictLabel = '—';
    if (valid) {
      if (totalInterestSaved <= 0) { verdict = 'bad'; verdictLabel = '갈아타기 불리'; }
      else if (netSavings > 0) { verdict = 'good'; verdictLabel = '갈아타기 유리'; }
      else if (netSavings === 0) { verdict = 'same'; verdictLabel = '본전 (차이 없음)'; }
      else { verdict = 'bad'; verdictLabel = '갈아타기 불리'; }
    }

    var warnings = [];
    if (balance <= 0) warnings.push('기존 대출 잔액을 입력하면 월 상환액 차이와 손익분기를 계산합니다.');
    if (valid && months < 1) warnings.push('남은 기간을 1개월 이상 입력하세요.');
    if (valid && newRatePct >= oldRatePct) warnings.push('새 금리(' + newRatePct + '%)가 기존 금리(' + oldRatePct + '%)보다 낮지 않아 이자 절감이 없습니다.');
    if (valid && newRatePct < oldRatePct && netSavings <= 0) warnings.push('금리는 낮아지지만 초기 갈아타기 비용(' + comma(upfrontCost) + '원)이 남은 기간 이자 절감액(' + comma(totalInterestSaved) + '원)보다 커서 손익분기 전에 대출이 끝납니다.');
    if (valid && prepayRatePct > 2) warnings.push('중도상환수수료율이 2%를 넘습니다. 2025년 이후 신규 대출은 실비용 기준으로 주담대 약 0.55~0.75%, 신용대출 약 0.11~0.18% 수준입니다. 약정서의 요율을 확인하세요.');
    if (valid && !prepayWaived && elapsedMonths >= REFINANCE.feeCapMonths) warnings.push('대출 경과 36개월이 지나 중도상환수수료가 0원으로 계산되었습니다(금소법상 3년 제한, 상품별 예외 있음).');
    if (valid && elapsedMonths === 0 && prepayProrate && !prepayWaived && prepayRatePct > 0) warnings.push('대출 실행 직후(경과 0개월)라 중도상환수수료가 최대치(잔액 × 수수료율)로 계산되었습니다.');
    if (valid && extraCost === 0) warnings.push('설정·말소 부대비용을 0원으로 두었습니다. 국민주택채권 할인·근저당 말소·법무사 보수 등 실제 고지액을 넣으면 손익분기가 더 정확해집니다.');
    if (valid && method.key === 'interestOnly') warnings.push('만기일시상환은 만기까지 원금이 그대로라 매월 이자 차이만큼 절감되고, 만기에 원금을 한 번에 갚습니다.');
    if (valid && method.key === 'equalPrincipal') warnings.push('원금균등상환은 첫 달 상환액 차이가 가장 크고 매달 줄어듭니다. 월 평균 차이도 함께 표시했습니다.');

    return {
      valid: valid,
      balance: balance,
      oldRatePct: oldRatePct,
      newRatePct: newRatePct,
      rateDiffPct: oldRatePct - newRatePct,
      months: months,
      years: months / 12,
      elapsedMonths: elapsedMonths,
      method: method.key,
      methodLabel: method.label,
      oldPlan: oldPlan,
      newPlan: newPlan,
      totalInterestSaved: totalInterestSaved,
      totalPaymentSaved: totalPaymentSaved,
      monthlyDiffFirst: monthlyDiffFirst,
      monthlyDiffAvg: monthlyDiffAvg,
      monthlyDiffLast: monthlyDiffLast,
      prepayRatePct: prepayRatePct,
      prepayWaived: prepayWaived,
      prepayProrate: prepayProrate,
      feeInfo: feeInfo,
      prepayFee: feeInfo.amount,
      stamp: stamp,
      stampShare: stamp.share,
      extraCost: extraCost,
      upfrontCost: upfrontCost,
      netSavings: netSavings,
      breakEvenMonths: breakEvenMonths,
      verdict: verdict,
      verdictLabel: verdictLabel,
      cumulativeRows: cumulativeRows,
      warnings: warnings
    };
  }


  /* =========================================================
     32) 전세 vs 월세·반전세 손익 비교 + 월세 세액공제 (rent-vs-jeonse.html)
     ---------------------------------------------------------
     - 전세: 전세대출 = max(0, 전세보증금 − 보유 현금), 자기자본 = 보증금 − 대출
       연 비용 = 대출 이자 + 자기자본 기회비용 + 전세보증보험료
       전세보증보험료 = 전세보증금 × 연 보증료율 (거주 기간만큼 부담)
     - 월세(반전세):
       연 비용 = 월세 × 12 + 관리비 차이 × 12 + 월세 보증금 대출이자
                 + (월세 보증금 − 대출) 기회비용 − 월세 세액공제
       월세 세액공제 = min(연 월세, 1,000만 원) × 17%(총급여 5,500만 이하) / 15%(~8,000만 이하)
     - 거주 기간(년) 총액 = 연 비용 × 거주 기간
     - 전월세 전환율 = 월세 × 12 ÷ (전세보증금 − 월세보증금) × 100
       법정 전환율 = min(한국은행 기준금리 + 2%p, 10%)   (주택임대차보호법 제7조의2)
     - 월 평균 비용 차이가 1만 원 미만이면 '거의 동일'로 판정
     ========================================================= */
  var RENT_VS = {
    year: 2026,
    baseRatePct: 3.25,           // 한국은행 기준금리 (2026.11.26 기준)
    legalSpreadPct: 2,
    legalCapPct: 10,
    creditLimit: 10000000,       // 연 월세 세액공제 한도
    creditRates: { '17': 0.17, '15': 0.15, 'none': 0 },
    guaranteeDefaultPct: 0.128,  // 전세보증보험료율 기본값(연, 참고)
    defaultOppPct: 3.0,
    tieMonthly: 10000,           // 월 평균 차이 1만 원 미만 → 거의 동일
    maxRatePct: 30,
    maxGuaranteePct: 5,
    maxOppPct: 20,
    maxBaseRatePct: 10,
    minYears: 0.5,
    maxYears: 10
  };

  function rentVsJeonseCalc(input) {
    input = input || {};
    var jDeposit = nonNeg(input.jeonseDeposit);
    var jCashRaw = nonNeg(input.jeonseCash);
    var jRatePct = Math.max(0, Math.min(toNum(input.jeonseRatePct, 0), RENT_VS.maxRatePct));
    var gRatePct = Math.max(0, Math.min(toNum(input.jeonseGuaranteeRatePct, RENT_VS.guaranteeDefaultPct), RENT_VS.maxGuaranteePct));
    var wDeposit = nonNeg(input.monthlyDeposit);
    var wRentMonthly = nonNeg(input.monthlyRent);
    var maintDiff = toNum(input.maintDiff, 0);
    var wLoanRaw = nonNeg(input.monthlyLoan);
    var wLoanRatePct = Math.max(0, Math.min(toNum(input.monthlyLoanRatePct, 0), RENT_VS.maxRatePct));
    var oppPct = Math.max(0, Math.min(toNum(input.opportunityPct, RENT_VS.defaultOppPct), RENT_VS.maxOppPct));
    var baseRatePct = Math.max(0, Math.min(toNum(input.baseRatePct, RENT_VS.baseRatePct), RENT_VS.maxBaseRatePct));
    var termYearsIn = toNum(input.termYears, 2);
    var termYears = termYearsIn > 0 ? Math.min(Math.max(termYearsIn, RENT_VS.minYears), RENT_VS.maxYears) : 2;
    var creditKey = String(input.creditKey == null ? '17' : input.creditKey);
    if (!Object.prototype.hasOwnProperty.call(RENT_VS.creditRates, creditKey)) creditKey = '17';
    var creditRate = RENT_VS.creditRates[creditKey];

    var warnings = [];
    var valid = jDeposit > 0 && (wRentMonthly > 0 || wDeposit > 0);

    /* --- 전세 --- */
    var jLoan = Math.max(0, jDeposit - jCashRaw);
    if (jDeposit > 0 && jCashRaw > jDeposit) {
      warnings.push('보유 현금이 전세 보증금보다 큽니다. 자기자본은 전세 보증금(' + comma(jDeposit) + '원)까지만 반영했습니다.');
    }
    var jOwn = jDeposit - jLoan;
    var jInterestYear = jLoan * jRatePct / 100;
    var jOpportunityYear = jOwn * oppPct / 100;
    var jGuaranteeYear = jDeposit * gRatePct / 100;
    var jYearR = won(jInterestYear + jOpportunityYear + jGuaranteeYear);

    /* --- 월세(반전세) --- */
    var wLoan = Math.min(wLoanRaw, wDeposit);
    if (wDeposit > 0 && wLoanRaw > wDeposit) {
      warnings.push('월세 보증금 대출이 보증금보다 큽니다. 보증금과 같은 금액으로 계산했습니다.');
    }
    var wOwn = wDeposit - wLoan;
    var wInterestYear = wLoan * wLoanRatePct / 100;
    var wOpportunityYear = wOwn * oppPct / 100;
    var wRentYear = wRentMonthly * 12;
    var wMaintYear = maintDiff * 12;
    var creditBase = Math.min(wRentYear, RENT_VS.creditLimit);
    var credit = creditRate > 0 ? won(creditBase * creditRate) : 0;
    var creditCapped = creditRate > 0 && wRentYear > RENT_VS.creditLimit;
    var wYearR = won(wRentYear + wMaintYear + wInterestYear + wOpportunityYear - credit);
    if (maintDiff < 0) {
      warnings.push('관리비 차이가 음수입니다. 월세 쪽 관리비가 전세 쪽보다 적다는 뜻으로 넣었습니다.');
    }

    var diffYear = jYearR - wYearR;          // 양수면 전세가 비쌈 → 월세 유리
    var diffMonthRaw = diffYear / 12;
    var tie = Math.abs(diffMonthRaw) < RENT_VS.tieMonthly;
    var winner = tie ? 'tie' : (diffYear > 0 ? 'monthly' : 'jeonse');
    var winnerLabel = winner === 'monthly' ? '월세 유리' : (winner === 'jeonse' ? '전세 유리' : '거의 동일');
    var jTotal = won(jYearR * termYears);
    var wTotal = won(wYearR * termYears);
    var diffTerm = jTotal - wTotal;

    /* --- 전월세 전환율 --- */
    var conversionBase = jDeposit - wDeposit;
    var conversionRatePct = conversionBase > 0 ? (wRentMonthly * 12) / conversionBase * 100 : null;
    var legalRatePct = Math.min(baseRatePct + RENT_VS.legalSpreadPct, RENT_VS.legalCapPct);
    var legalMonthlyRent = conversionBase > 0 ? won(conversionBase * legalRatePct / 100 / 12) : null;

    if (!valid) {
      warnings.push('전세 보증금과 월세(또는 월세 보증금)를 입력하면 두 조건의 주거비를 비교합니다.');
    }

    return {
      year: RENT_VS.year,
      valid: valid,
      warnings: warnings,
      termYears: termYears,
      termMonths: Math.round(termYears * 12),
      jeonse: {
        deposit: won(jDeposit),
        cash: won(jCashRaw),
        loan: won(jLoan),
        ownCapital: won(jOwn),
        ratePct: jRatePct,
        guaranteeRatePct: gRatePct,
        interestYear: won(jInterestYear),
        opportunityYear: won(jOpportunityYear),
        guaranteeYear: won(jGuaranteeYear),
        guaranteeTotal: won(jGuaranteeYear * termYears),
        totalYear: jYearR,
        totalMonth: won(jYearR / 12),
        totalTerm: jTotal
      },
      monthly: {
        deposit: won(wDeposit),
        loan: won(wLoan),
        ownCapital: won(wOwn),
        loanRatePct: wLoanRatePct,
        rentMonthly: won(wRentMonthly),
        rentYear: won(wRentYear),
        maintDiff: won(maintDiff),
        maintYear: won(wMaintYear),
        interestYear: won(wInterestYear),
        opportunityYear: won(wOpportunityYear),
        creditBase: won(creditBase),
        creditRatePct: creditRate * 100,
        credit: won(credit),
        creditCapped: creditCapped,
        creditLimit: RENT_VS.creditLimit,
        totalYear: wYearR,
        totalMonth: won(wYearR / 12),
        totalTerm: wTotal
      },
      diffYear: won(diffYear),
      diffMonth: won(diffMonthRaw),
      diffTerm: won(diffTerm),
      winner: winner,
      winnerLabel: winnerLabel,
      savingsYear: won(Math.abs(diffYear)),
      savingsMonth: won(Math.abs(diffMonthRaw)),
      savingsTerm: won(Math.abs(diffTerm)),
      conversionBase: won(conversionBase),
      conversionRatePct: conversionRatePct,
      legalRatePct: legalRatePct,
      legalMonthlyRent: legalMonthlyRent,
      baseRatePct: baseRatePct,
      creditKey: creditKey,
      creditApplied: creditRate > 0,
      opportunityPct: oppPct
    };
  }

  /* =========================================================
     33) 연봉 인상률·성과급 실수령액 + 이직 연봉 협상 (salary-raise.html)
     ---------------------------------------------------------
     - 현재 연봉과 변경 후 연봉(또는 연봉 + 성과급)을 각각 salaryNetPay 로 계산해
       실제 월·연 실수령액 증가액을 구합니다.
     - 비과세 식대(월 20만 원) 포함 여부는 monthlyNonTaxable 로 넘깁니다.
     - 실효 한계공제율 = (명목 증가액 − 실수령 증가액) ÷ 명목 증가액 × 100
     - 성과급 모드: 연봉은 그대로 두고 연간 총급여에 성과급을 더해
       세금·4대보험 증가분(원천징수 예상)과 연말정산 기준 최종 실수령 증가액을 계산합니다.
     ========================================================= */
  var SALARY_RAISE = {
    year: 2026,
    mealMonthly: 200000,
    maxAnnual: 10000000000,
    maxRatePct: 100,
    minRatePct: -100,
    maxDependents: 11,
    modeLabels: { rate: '연봉 인상률', offer: '희망 이직 연봉', bonus: '성과급·상여금' }
  };

  function salaryRaiseCalc(input) {
    input = input || {};
    var currentAnnual = Math.min(nonNeg(input.currentAnnual), SALARY_RAISE.maxAnnual);
    var dependents = Math.floor(toNum(input.dependents, 1));
    if (dependents < 1) dependents = 1;
    if (dependents > SALARY_RAISE.maxDependents) dependents = SALARY_RAISE.maxDependents;
    var mealRaw = input.mealIncluded;
    var meal = !(mealRaw === false || mealRaw === 0 || mealRaw === '0' || mealRaw === 'false' || mealRaw === 'no');
    var monthlyNonTaxable = meal ? SALARY_RAISE.mealMonthly : 0;
    var mode = ['rate', 'offer', 'bonus'].indexOf(input.mode) >= 0 ? input.mode : 'rate';

    var warnings = [];
    var valid = currentAnnual > 0;

    var before = salaryNetPay({ annualSalary: currentAnnual, monthlyNonTaxable: monthlyNonTaxable, dependents: dependents, children: 0 });

    var newAnnual = currentAnnual;
    var nominalIncrease = 0;
    var raisePct = 0;
    var offerAnnual = null;
    var bonus = 0;

    if (mode === 'rate') {
      raisePct = Math.max(SALARY_RAISE.minRatePct, Math.min(toNum(input.raisePct, 0), SALARY_RAISE.maxRatePct));
      newAnnual = won(currentAnnual * (1 + raisePct / 100));
      nominalIncrease = newAnnual - currentAnnual;
    } else if (mode === 'offer') {
      offerAnnual = Math.min(nonNeg(input.offerAnnual), SALARY_RAISE.maxAnnual);
      newAnnual = won(offerAnnual);
      nominalIncrease = newAnnual - currentAnnual;
      raisePct = currentAnnual > 0 ? nominalIncrease / currentAnnual * 100 : 0;
      if (offerAnnual <= 0) warnings.push('희망 이직 연봉을 입력하면 현재 연봉과 비교합니다.');
      if (offerAnnual > 0 && offerAnnual < currentAnnual) warnings.push('희망 연봉이 현재 연봉보다 낮습니다. 이직 시 연봉이 내려가는 조건입니다.');
    } else {
      bonus = Math.min(nonNeg(input.bonus), SALARY_RAISE.maxAnnual);
      newAnnual = currentAnnual;
      nominalIncrease = won(bonus);
      raisePct = currentAnnual > 0 ? nominalIncrease / currentAnnual * 100 : 0;
    }

    var afterAnnual = mode === 'bonus' ? currentAnnual + nominalIncrease : newAnnual;
    var after = salaryNetPay({ annualSalary: afterAnnual, monthlyNonTaxable: monthlyNonTaxable, dependents: dependents, children: 0 });

    var netIncreaseAnnual = after.netAnnual - before.netAnnual;
    var netIncreaseMonthly = after.netMonthly - before.netMonthly;
    var insuranceIncreaseAnnual = (after.insurance.total - before.insurance.total) * 12;
    var taxIncreaseAnnual = (after.tax.monthlyIncomeTax + after.tax.monthlyLocalTax - before.tax.monthlyIncomeTax - before.tax.monthlyLocalTax) * 12;
    var deductionIncreaseAnnual = nominalIncrease - netIncreaseAnnual;

    var direction = nominalIncrease > 0 ? 'up' : (nominalIncrease < 0 ? 'down' : 'same');
    var effectiveDeductionRatePct = nominalIncrease > 0 ? (deductionIncreaseAnnual / nominalIncrease) * 100 : null;
    var takeHomeRatePct = nominalIncrease > 0 ? (netIncreaseAnnual / nominalIncrease) * 100 : null;

    var bonusInfo = null;
    if (mode === 'bonus') {
      bonusInfo = {
        gross: won(nominalIncrease),
        withholdingTax: won(taxIncreaseAnnual),
        withholdingInsurance: won(insuranceIncreaseAnnual),
        withholdingTotal: won(taxIncreaseAnnual + insuranceIncreaseAnnual),
        immediateNet: won(nominalIncrease - taxIncreaseAnnual - insuranceIncreaseAnnual),
        settlementNet: won(netIncreaseAnnual)
      };
    }

    if (!valid) warnings.push('현재 연봉을 입력하면 인상 후 실수령액을 계산합니다.');

    return {
      year: SALARY_RAISE.year,
      valid: valid,
      warnings: warnings,
      mode: mode,
      modeLabel: SALARY_RAISE.modeLabels[mode],
      currentAnnual: won(currentAnnual),
      newAnnual: won(newAnnual),
      totalAnnualAfter: won(afterAnnual),
      monthlyNonTaxable: won(monthlyNonTaxable),
      mealIncluded: meal,
      dependents: dependents,
      offerAnnual: offerAnnual === null ? null : won(offerAnnual),
      raisePct: raisePct,
      nominalIncrease: won(nominalIncrease),
      nominalPct: currentAnnual > 0 ? nominalIncrease / currentAnnual * 100 : 0,
      before: before,
      after: after,
      netIncreaseAnnual: won(netIncreaseAnnual),
      netIncreaseMonthly: won(netIncreaseMonthly),
      insuranceIncreaseAnnual: won(insuranceIncreaseAnnual),
      taxIncreaseAnnual: won(taxIncreaseAnnual),
      deductionIncreaseAnnual: won(deductionIncreaseAnnual),
      effectiveDeductionRatePct: effectiveDeductionRatePct,
      takeHomeRatePct: takeHomeRatePct,
      direction: direction,
      bonusInfo: bonusInfo
    };
  }

  /* =========================================================
     신용카드 vs 체크카드 소득공제 최적화 (card-deduction.html)
     ---------------------------------------------------------
     - cardDeductionCalc(기존 함수)로 지금까지 사용액의 소득공제를 먼저 구하고
     - 남은 기간 추가 소비 예정액을 신용카드·체크카드(현금영수증)에 어떻게 나눠 쓸 때
       소득공제가 가장 커지는지(황금비율)를 비교합니다.
     - 최저사용금액(총급여 25%)은 공제율이 낮은 신용카드 사용분부터 차감됩니다.
       그래서 신용카드 사용액을 문턱(총급여 25%) 이내로 두는 한 남은 금액을
       신용카드로 쓰든 체크카드로 쓰든 소득공제는 같고, 문턱을 넘는 신용카드
       사용분부터는 15%만 적용되어 체크카드·현금영수증(30%)보다 불리합니다.
     ========================================================= */
  var CARD_OPT = {
    year: 2026,
    rateOptions: [6, 15, 24, 35, 38, 42, 45],
    incomeDeductionBasic: 1500000,
    localTaxRatePct: 10,
    strategyLabels: {
      golden: '문턱까지 신용 + 나머지 체크 (추천)',
      allCredit: '전부 신용카드',
      allDebit: '전부 체크카드·현금영수증',
      keepMix: '지금 비율 유지'
    }
  };

  /** 총급여로 추정한 한계세율(%) — 근로소득공제와 본인 기본공제 150만 원만 반영 */
  function estimatedMarginalRatePct(salary) {
    var g = nonNeg(salary);
    if (g <= 0) return 6;
    var base = Math.max(0, g - earnedIncomeDeduction(g) - CARD_OPT.incomeDeductionBasic);
    return incomeTaxBracketOf(base).rate * 100;
  }

  /** 소득공제액 → 예상 절세액 (소득세 + 지방소득세 10%) */
  function deductionTaxSaveOf(deductible, ratePct) {
    var d = Math.max(0, toNum(deductible, 0));
    var r = Math.max(0, toNum(ratePct, 0));
    var income = Math.round(d * r / 100);
    var local = Math.round(income * CARD_OPT.localTaxRatePct / 100);
    return {
      ratePct: r,
      effectivePct: r * (1 + CARD_OPT.localTaxRatePct / 100),
      income: income,
      local: local,
      total: income + local
    };
  }

  /**
   * 카드 소득공제 최적화 계산
   * @param {Object} input { salary, children, credit, debit, market, transit, culture,
   *                         remaining, marginalRatePct }
   *   remaining         남은 기간 추가 소비 예정액(원)
   *   marginalRatePct   한계세율(%) 직접 선택값. 0·미입력이면 총급여로 자동 추정
   */
  function cardDeductionOptimizeCalc(input) {
    input = input || {};
    var salary = won(nonNeg(input.salary));
    var children = Math.round(Math.max(0, Math.min(toNum(input.children, 0), 2)));
    var credit = won(nonNeg(input.credit));
    var debit = won(nonNeg(input.debit));
    var market = won(nonNeg(input.market));
    var transit = won(nonNeg(input.transit));
    var culture = won(nonNeg(input.culture));
    var remaining = won(nonNeg(input.remaining));

    var before = cardDeductionCalc({
      salary: salary, children: children, credit: credit, debit: debit,
      market: market, transit: transit, culture: culture
    });

    var manualRate = toNum(input.marginalRatePct, 0);
    var autoRate = estimatedMarginalRatePct(salary);
    var ratePct = manualRate > 0 ? manualRate : autoRate;
    var rateSource = manualRate > 0 ? 'manual' : 'auto';
    var beforeSave = deductionTaxSaveOf(before.deductible, ratePct);

    var threshold = before.threshold;
    var spent = before.totalSpent;

    /* 황금비율: 신용카드 사용액은 총급여 25% 문턱 이내까지만, 나머지는 체크카드·현금영수증 */
    var creditRoom = Math.max(0, threshold - credit);
    var goldenCredit = Math.min(remaining, creditRoom);
    var goldenDebit = remaining - goldenCredit;

    var mixTotal = credit + debit;
    var keepCredit = mixTotal > 0 ? Math.round(remaining * credit / mixTotal) : Math.round(remaining / 2);
    if (keepCredit > remaining) keepCredit = remaining;
    if (keepCredit < 0) keepCredit = 0;

    var defs = [
      { key: 'golden', label: CARD_OPT.strategyLabels.golden, creditAdd: goldenCredit, debitAdd: goldenDebit },
      { key: 'allCredit', label: CARD_OPT.strategyLabels.allCredit, creditAdd: remaining, debitAdd: 0 },
      { key: 'allDebit', label: CARD_OPT.strategyLabels.allDebit, creditAdd: 0, debitAdd: remaining },
      { key: 'keepMix', label: CARD_OPT.strategyLabels.keepMix, creditAdd: keepCredit, debitAdd: remaining - keepCredit }
    ];

    var rows = [];
    var bestDeductible = before.deductible;
    var goldenCalc = null;
    var goldenSave = beforeSave;
    for (var i = 0; i < defs.length; i++) {
      var d = defs[i];
      var c = cardDeductionCalc({
        salary: salary, children: children, credit: credit + d.creditAdd, debit: debit + d.debitAdd,
        market: market, transit: transit, culture: culture
      });
      var save = deductionTaxSaveOf(c.deductible, ratePct);
      if (c.deductible > bestDeductible) bestDeductible = c.deductible;
      if (d.key === 'golden') { goldenCalc = c; goldenSave = save; }
      rows.push({
        key: d.key,
        label: d.label,
        creditAdd: d.creditAdd,
        debitAdd: d.debitAdd,
        deductible: c.deductible,
        extraDeductible: c.deductible - before.deductible,
        taxSaveTotal: save.total,
        extraTaxSave: save.total - beforeSave.total,
        afterTotalSpent: c.totalSpent,
        isBest: false
      });
    }
    for (var j = 0; j < rows.length; j++) rows[j].isBest = rows[j].deductible >= bestDeductible;

    var maxTotalDeductible = before.baseLimit + Math.min(before.extraCap, before.extraPool);
    var capReached = before.deductible >= maxTotalDeductible;
    var exceededAfter = threshold > 0 && goldenCalc.totalSpent >= threshold;
    var afterShortfall = Math.max(0, threshold - goldenCalc.totalSpent);
    var thresholdReachable = threshold <= 0 || spent + remaining >= threshold;

    var warnings = before.warnings.slice();
    if (remaining > 0 && afterShortfall > 0) {
      warnings.push('남은 금액을 모두 써도 최저사용금액에 ' + comma(afterShortfall) + '원 모자라 소득공제는 0원입니다.');
    }
    if (threshold > 0 && credit > threshold) {
      warnings.push('이미 신용카드 사용액이 최저사용금액을 넘어 추가 신용카드 사용분은 15%만 적용됩니다. 남은 금액은 체크카드·현금영수증(30%)이 유리합니다.');
    }
    if (remaining > 0 && capReached) {
      warnings.push('이미 소득공제 한도(기본 한도 + 추가 한도)를 채워 남은 금액은 소득공제가 더 늘지 않습니다.');
    }

    return {
      year: CARD_OPT.year,
      valid: salary > 0,
      salary: salary,
      children: children,
      credit: credit,
      debit: debit,
      market: market,
      transit: transit,
      culture: culture,
      remaining: remaining,
      threshold: threshold,
      spentTotal: spent,
      remainingToThreshold: before.remainingToThreshold,
      exceeded: threshold > 0 && spent >= threshold,
      spentAfter: goldenCalc.totalSpent,
      exceededAfter: exceededAfter,
      afterShortfall: afterShortfall,
      thresholdReachable: thresholdReachable,
      creditRoom: creditRoom,
      goldenCreditAdd: goldenCredit,
      goldenDebitAdd: goldenDebit,
      goldenCreditSharePct: remaining > 0 ? goldenCredit / remaining * 100 : 0,
      baseLimit: before.baseLimit,
      extraCap: before.extraCap,
      extraPool: before.extraPool,
      maxTotalDeductible: maxTotalDeductible,
      capReached: capReached,
      underCultureLimit: before.underCultureLimit,
      parts: before.parts,
      cut: before.cut,
      raw: before.raw,
      baseDeduction: before.baseDeduction,
      extra: before.extra,
      deductibleBefore: before.deductible,
      deductibleAfter: goldenCalc.deductible,
      extraDeductible: goldenCalc.deductible - before.deductible,
      taxSaveBefore: beforeSave,
      taxSaveAfter: goldenSave,
      extraTaxSave: goldenSave.total - beforeSave.total,
      marginalRatePct: ratePct,
      marginalRateSource: rateSource,
      autoRatePct: autoRate,
      rows: rows,
      warnings: warnings
    };
  }

  /* =========================================================
     주택청약 가점(84점) · 특별공급 자격 체크 · 청약저축 소득공제 (subscription-score.html)
     ---------------------------------------------------------
     근거:
       - 주택공급에 관한 규칙 별표 1 가점제 적용기준(2024.12.18 개정)
       - 같은 규칙 제35조의3(신생아)·제41조(신혼부부)·제43조(생애최초)
         (2026.6.15 개정, 2026.11.24 시행)
       - 조세특례제한법 제87조 주택청약종합저축 소득공제
         (총급여 7,000만 원 이하 무주택 세대주·배우자, 연 300만 원 한도 40%)
     ========================================================= */
  var SUBSCRIPTION = {
    year: 2026,
    maxScore: 84,
    noHouseMax: 32,
    dependentsMax: 35,
    accountMax: 17,
    spouseAccountMax: 3,
    savings: {
      ratePct: 40,
      monthlyLimit: 250000,
      annualLimit: 3000000,
      salaryLimit: 70000000,
      combinedLimit: 4000000
    },
    /* 2026년 청약홈 당첨자 발표 기준(해당지역 1순위·가점제 주택형) 참고 커트라인 */
    guide: {
      year: 2026,
      nationalMedian: 54,
      seoul: { label: '서울', median: 64, low: 62, high: 67 },
      gyeonggi: { label: '경기', median: 47, low: 38, high: 54 },
      incheon: { label: '인천', median: 43, low: 35, high: 54 },
      localNote: '지방은 광역시·도별 중간값 29~52점(부산 45·대전 51·경남 52·울산 40·충남 36·강원 32·광주 29)으로 편차가 큽니다.'
    }
  };

  /** 무주택기간 점수 — minor(30세 미만 미혼) 0점, lt1 2점, n년 이상~n+1년 미만 2+2n점, 15년 이상 32점 */
  function subscriptionNoHouseOf(key) {
    var k = String(key == null ? '' : key);
    if (k === 'minor' || k === '0') {
      return { key: 'minor', score: 0, label: '만 30세 미만 미혼 (기간 시작 전)' };
    }
    if (k === 'lt1') {
      return { key: 'lt1', score: 2, label: '1년 미만 (무주택자)' };
    }
    var n = Math.floor(toNum(k, NaN));
    if (isNaN(n) || n < 1) n = 1;
    if (n >= 15) return { key: '15', score: 32, label: '15년 이상' };
    return { key: String(n), score: 2 + 2 * n, label: n + '년 이상~' + (n + 1) + '년 미만' };
  }

  /** 부양가족 수 점수 — 0명 5점에서 1명마다 5점, 6명 이상 35점 */
  function subscriptionDependentsOf(count) {
    var n = Math.floor(toNum(count, 0));
    if (n < 0) n = 0;
    if (n > 6) n = 6;
    return { count: n, score: 5 + 5 * n, label: n >= 6 ? '6명 이상' : n + '명' };
  }

  /** 청약통장 가입기간 점수 — 6개월 미만 1점, 6개월~1년 2점, 1년 이상은 년수+2점, 15년 이상 17점 */
  function subscriptionAccountOf(key) {
    var k = String(key == null ? '' : key);
    if (k === 'lt6m') return { key: 'lt6m', score: 1, label: '6개월 미만' };
    if (k === '6m') return { key: '6m', score: 2, label: '6개월 이상~1년 미만' };
    var n = Math.floor(toNum(k, NaN));
    if (isNaN(n) || n < 1) n = 1;
    if (n >= 15) return { key: '15', score: 17, label: '15년 이상' };
    return { key: String(n), score: n + 2, label: n + '년 이상~' + (n + 1) + '년 미만' };
  }

  /** 배우자 통장 합산 — 배우자 가입기간의 1/2을 같은 표로 매겨 최대 3점 */
  function subscriptionSpouseAccountOf(key) {
    var k = String(key == null ? '' : key);
    if (k === 'lt1') return { key: 'lt1', score: 1, label: '배우자 1년 미만 (+1점)' };
    if (k === '1to2') return { key: '1to2', score: 2, label: '배우자 1년 이상~2년 미만 (+2점)' };
    if (k === '2plus') return { key: '2plus', score: 3, label: '배우자 2년 이상 (+3점·상한)' };
    return { key: 'none', score: 0, label: '합산 없음' };
  }

  /**
   * 주택청약 가점·특별공급·청약저축 소득공제 계산
   * @param {Object} input { noHouse, dependents, account, spouseAccount, salary, monthlySaving,
   *                         householder, firstHome, newlywed, newborn, marginalRatePct }
   */
  function subscriptionScoreCalc(input) {
    input = input || {};
    var noHouse = subscriptionNoHouseOf(input.noHouse);
    var dependents = subscriptionDependentsOf(input.dependents);
    var account = subscriptionAccountOf(input.account);
    var spouse = subscriptionSpouseAccountOf(input.spouseAccount);
    var accountScore = Math.min(SUBSCRIPTION.accountMax, account.score + spouse.score);
    var spouseBonus = accountScore - account.score;
    var total = noHouse.score + dependents.score + accountScore;
    var g = SUBSCRIPTION.guide;

    var verdictKey, verdictLabel;
    if (total >= g.seoul.high) { verdictKey = 'seoul-top'; verdictLabel = '서울 주력 단지 당첨권'; }
    else if (total >= g.seoul.median) { verdictKey = 'seoul'; verdictLabel = '서울 일부 단지 도전'; }
    else if (total >= g.gyeonggi.high) { verdictKey = 'metro-top'; verdictLabel = '수도권 상위·서울 외곽 일부 도전'; }
    else if (total >= g.gyeonggi.median) { verdictKey = 'metro'; verdictLabel = '수도권 일반 단지 도전'; }
    else if (total >= 35) { verdictKey = 'local'; verdictLabel = '지방 중소 단지·추첨제 검토'; }
    else { verdictKey = 'low'; verdictLabel = '추첨제·특별공급 중심으로 검토'; }

    function regionRow(region) {
      var status, statusText;
      if (total >= region.high) { status = 'high'; statusText = '여유'; }
      else if (total >= region.median) { status = 'mid'; statusText = '도전 가능'; }
      else if (total >= region.low) { status = 'low'; statusText = '하위권'; }
      else { status = 'below'; statusText = '어려움'; }
      return {
        key: region.label,
        label: region.label,
        median: region.median,
        low: region.low,
        high: region.high,
        status: status,
        statusText: statusText
      };
    }
    var guides = [regionRow(g.seoul), regionRow(g.gyeonggi), regionRow(g.incheon)];

    var houseOk = !!input.householder;
    var special = [];

    function pushSpecial(key, label, checked, items, note, eligibleLabel) {
      if (!checked) {
        special.push({ key: key, label: label, checked: false, status: 'na', statusLabel: '해당 없음', items: [], note: '' });
        return;
      }
      var ok = houseOk;
      var rows = [{ ok: houseOk ? true : false, text: '무주택세대구성원 (세대원 전원 무주택·분양권 포함)' }].concat(items);
      special.push({
        key: key,
        label: label,
        checked: true,
        status: ok ? 'eligible' : 'check',
        statusLabel: ok ? (eligibleLabel || '가능성 있음') : '요건 확인 필요',
        items: rows,
        note: note
      });
    }

    pushSpecial('firstHome', '생애최초 특별공급', !!input.firstHome, [
      { ok: null, text: '생애 최초 주택 구입 — 세대원 전원 과거 주택 소유 이력 없음' },
      { ok: null, text: '1순위 통장 — 수도권 12개월·12회 이상(수도권 외 6개월·6회), 저축액 600만 원 이상' },
      { ok: null, text: '근로자·자영업자로 통산 5년 이상 소득세 납부' },
      { ok: null, text: '혼인 중이거나 자녀 있음 (미혼·무자녀면 소득 기준 충족 시 신청 가능)' },
      { ok: null, text: '소득 — 전년도 도시근로자 월평균소득 160% 이하(민영 85㎡ 이하)·130% 이하(국민)' },
      { ok: null, text: '단독세대주·세대원은 전용 60㎡ 이하 주택만 신청 가능' }
    ], '민영 85㎡ 이하 공급량의 17%(공공택지 외 7%), 국민주택 20%를 추첨으로 공급합니다. 우선공급 50%는 소득 130%(민영)·100%(국민) 이하입니다.');

    pushSpecial('newlywed', '신혼부부 특별공급', !!input.newlywed, [
      { ok: null, text: '혼인기간 7년 이내 (혼인신고일 기준·재혼 포함, 예비신혼부부는 공고일부터 1년 내 혼인 증빙)' },
      { ok: null, text: '소득 — 월평균소득 140% 이하(배우자 소득 있으면 160% 이하), 초과 시 부동산가액 기준' },
      { ok: null, text: '1순위 — 혼인기간 중 자녀 출산(임신·입양 포함) / 2순위 — 그 외' },
      { ok: null, text: '입주자저축 가입 6개월·납입 6회 이상' }
    ], '민영 85㎡ 이하 15%, 국민주택 20%를 공급합니다. 우선공급 50%는 소득 100%(배우자 소득 있으면 120%) 이하입니다.');

    pushSpecial('newborn', '신생아 특별공급', !!input.newborn, [
      { ok: null, text: '입주자모집공고일 현재 2세 미만 자녀(2세가 되는 날 포함, 태아·입양 포함)' },
      { ok: null, text: '소득 — 월평균소득 160% 이하(민영)·130% 이하(국민), 공공분양은 140%(맞벌이 200%) 이하' },
      { ok: null, text: '1순위 통장 — 가입 6개월·납입 6회 이상' }
    ], '민영 85㎡ 이하 10%, 국민주택 15%를 추첨으로 공급합니다. 우선공급 50%는 소득 130%(민영)·100%(국민) 이하입니다.');

    var salary = won(nonNeg(input.salary));
    var monthly = won(nonNeg(input.monthlySaving));
    var S = SUBSCRIPTION.savings;
    var annualPaid = monthly * 12;
    var eligibleAnnual = Math.min(annualPaid, S.annualLimit);
    var salaryEmpty = salary <= 0;
    var salaryOver = salary > S.salaryLimit;
    var savingsEligible = !salaryEmpty && !salaryOver && houseOk;
    var deductible = savingsEligible ? Math.floor(eligibleAnnual * S.ratePct / 100) : 0;

    var manualRate = toNum(input.marginalRatePct, 0);
    var autoRate = estimatedMarginalRatePct(salary);
    var ratePct = manualRate > 0 ? manualRate : autoRate;
    var rateSource = manualRate > 0 ? 'manual' : 'auto';
    var taxSave = deductionTaxSaveOf(deductible, ratePct);

    var warnings = [];
    if (salaryEmpty) warnings.push('총급여를 입력하면 청약저축 소득공제액과 절세액이 계산됩니다.');
    if (salaryOver) warnings.push('총급여가 7,000만 원을 넘어 청약저축 소득공제 대상이 아닙니다.');
    if (!houseOk) warnings.push('무주택 세대주(또는 세대주의 배우자)가 아니면 청약저축 소득공제를 받을 수 없습니다.');
    if (!salaryEmpty && monthly <= 0) warnings.push('월 납입액을 입력하면 청약저축 소득공제액이 계산됩니다.');
    if (monthly > S.monthlyLimit) {
      warnings.push('월 25만 원(연 300만 원)을 넘는 납입액은 소득공제 대상이 아닙니다. 소득공제에 반영되지 않는 금액은 ' + comma(annualPaid - S.annualLimit) + '원입니다.');
    }

    return {
      year: SUBSCRIPTION.year,
      maxScore: SUBSCRIPTION.maxScore,
      noHouse: noHouse,
      dependents: dependents,
      account: account,
      spouseAccount: spouse,
      accountScore: accountScore,
      spouseBonus: spouseBonus,
      total: total,
      pctOfMax: total / SUBSCRIPTION.maxScore * 100,
      verdictKey: verdictKey,
      verdictLabel: verdictLabel,
      guides: guides,
      guideYear: g.year,
      guideNationalMedian: g.nationalMedian,
      guideLocalNote: g.localNote,
      scoreRows: [
        { key: 'noHouse', label: '무주택기간', score: noHouse.score, max: SUBSCRIPTION.noHouseMax, detail: noHouse.label },
        { key: 'dependents', label: '부양가족 수', score: dependents.score, max: SUBSCRIPTION.dependentsMax, detail: dependents.label },
        { key: 'account', label: '청약통장 가입기간', score: accountScore, max: SUBSCRIPTION.accountMax, detail: account.label + (spouseBonus > 0 ? ' · 배우자 +' + spouseBonus + '점' : '') }
      ],
      houseOk: houseOk,
      firstHome: !!input.firstHome,
      newlywed: !!input.newlywed,
      newborn: !!input.newborn,
      special: special,
      salary: salary,
      monthlySaving: monthly,
      annualPaid: annualPaid,
      monthlyLimit: S.monthlyLimit,
      annualLimit: S.annualLimit,
      combinedLimit: S.combinedLimit,
      eligibleAnnual: eligibleAnnual,
      savingsEligible: savingsEligible,
      salaryEmpty: salaryEmpty,
      salaryOver: salaryOver,
      savingsRatePct: S.ratePct,
      deductible: deductible,
      marginalRatePct: ratePct,
      marginalRateSource: rateSource,
      autoRatePct: autoRate,
      taxSave: taxSave,
      warnings: warnings
    };
  }

  /* =========================================================
     34) 건보료 피부양자 탈락 · 지역가입자 전환 건강보험료 (health-ins-dep.html)
     ---------------------------------------------------------
     · 피부양자 요건(2026년): dependentCheck 와 같은 기준
       - 합산소득(이자·배당·사업·근로·공적연금·기타) 연 2,000만 원 이하
       - 사업자등록 있으면 사업소득 0원, 없으면 연 500만 원 이하
         (장애인·국가유공자 등은 등록 여부와 관계없이 500만 원 이하)
       - 주택임대소득이 있으면 제외
       - 재산세 과세표준 5.4억 원 이하 / 5.4억 초과~9억 이하 + 연소득 1,000만 원 이하 / 9억 초과 탈락
     · 지역가입자 전환 시 월 보험료(2026년, regionalPremium 과 같은 산식)
       - 건강보험료율 7.19%, 장기요양보험료율 0.9448%(건강보험료의 13.14%)
       - 소득분: (사업·기타 + 이자·배당 1,000만 원 초과 시 전액 + (근로·공적연금)×50%) ÷ 12 × 7.19%
       - 재산분: (재산세 과세표준 − 기본공제 1억 원 − 주택금융부채 공제 최대 5,000만 원)
         → 60등급 재산점수 × 211.5원
         ※ 2024.2.13. 시행령 개정으로 재산 기본공제는 5,000만 원 → 1억 원
       - 소득분 하한 20,160원(연 336만 원 이하), 건강보험료 상한 4,591,740원
       - 장기요양보험료 = 건강보험료 × 0.9448% ÷ 7.19%
     ========================================================= */
  function healthInsDepCalc(input) {
    input = input || {};
    var I = INSURANCE;
    var interestDiv = won(nonNeg(input.interestDiv));
    var business = won(nonNeg(input.business));
    var wage = won(nonNeg(input.wage));
    var pension = won(nonNeg(input.pension));
    var property = won(nonNeg(input.propertyTaxBase));
    var mortgageRaw = won(nonNeg(input.mortgageDeduction));
    var mortgage = Math.min(mortgageRaw, I.mortgageDeductionMax);
    var bizRegistered = !!input.bizRegistered;
    var rental = !!input.rentalIncome;
    var disabled = !!input.disabled;
    var valid = (interestDiv + business + wage + pension + property) > 0 || bizRegistered || rental;

    var dep = dependentCheck({
      relation: 'spouse',
      interestDiv: interestDiv,
      business: business,
      bizRegistered: bizRegistered,
      rentalIncome: rental,
      wage: wage,
      pension: pension,
      other: 0,
      propertyTaxBase: property,
      disabled: disabled
    });

    var reg = regionalPremium({
      bizIncome: business,
      finIncome: interestDiv,
      workPensionIncome: wage + pension,
      propertyTaxBase: property,
      jeonseDeposit: 0,
      monthlyRent: 0,
      mortgageDeduction: mortgage
    });

    var totalIncome = dep.totalIncome;
    var overIncome = Math.max(0, totalIncome - I.incomeThreshold);
    var incomeMargin = Math.max(0, I.incomeThreshold - totalIncome);
    var reasons = dep.reasons.slice();
    var reasonLine;
    if (dep.eligible) {
      reasonLine = '합산소득 ' + comma(totalIncome) + '원·재산세 과표 ' + comma(property) + '원으로 피부양자 요건을 모두 충족합니다.';
    } else if (reasons.length > 1) {
      reasonLine = reasons[0] + ' 외 ' + (reasons.length - 1) + '건';
    } else {
      reasonLine = reasons[0] || '피부양자 요건을 충족하지 못합니다.';
    }

    var tips = [];
    tips.push('ISA 계좌로 이자·배당을 옮기면 비과세(일반형 200만·서민형 400만 원)와 초과분 9.9% 분리과세 구조가 되어 피부양자 합산소득(2,000만 원) 기준선에서 빠집니다.');
    tips.push('배우자의 금융소득은 부부 합산하지 않습니다. 부부 공동자금이라도 배우자 명의 계좌로 나누면 각자 2,000만 원 이하로 관리할 수 있습니다.');
    tips.push('연금저축·IRP에 납입하면 세액공제와 과세이연을 받고, 연금으로 받기 전까지는 합산소득에 잡히지 않습니다.');
    if (totalIncome > 0 && totalIncome <= I.incomeThreshold) {
      tips.push('지금 합산소득은 2,000만 원까지 ' + comma(incomeMargin) + '원 여유가 있습니다. 이자·배당이 늘어날 때는 ISA 전환·배우자 분산을 먼저 검토하세요.');
    }
    if (!dep.eligible) {
      tips.push('지역가입자로 전환되면 소득분 보험료는 사업소득 100%, 이자·배당 1,000만 원 초과 시 전액, 근로·공적연금 50%가 반영됩니다.');
    }
    if (business > 0 && bizRegistered) {
      tips.push('사업자등록이 있으면 사업소득이 0원이어야 피부양자가 될 수 있습니다. 폐업 신고나 사업소득 정리로 기준선 아래로 내릴 수 있는지 확인하세요.');
    }
    if (property > I.propertyLimit) {
      tips.push('재산세 과세표준이 5.4억 원을 넘으면 연소득 1,000만 원 이하여야 하고, 9억 원을 넘으면 소득과 관계없이 피부양자가 될 수 없습니다. 주택금융부채 공제 신청(최대 5,000만 원)을 확인하세요.');
    }

    var warnings = reasons.slice();
    if (mortgageRaw > I.mortgageDeductionMax) {
      warnings.push('주택금융부채 공제는 최대 5,000만 원까지만 반영합니다(입력 ' + comma(mortgageRaw) + '원 → 반영 ' + comma(mortgage) + '원).');
    }

    return {
      valid: valid,
      year: I.year,
      ratePct: I.ratePct,
      ltcRatePct: I.ltcRatePct,
      pointWon: I.pointWon,
      interestDiv: interestDiv,
      business: business,
      wage: wage,
      pension: pension,
      totalIncome: totalIncome,
      propertyTaxBase: property,
      mortgageDeduction: mortgage,
      mortgageCapped: mortgageRaw > I.mortgageDeductionMax,
      bizRegistered: bizRegistered,
      rentalIncome: rental,
      disabled: disabled,
      eligible: dep.eligible,
      verdict: dep.eligible ? '유지 가능' : '탈락 위험',
      badge: dep.eligible ? '피부양자 유지 가능' : '피부양자 탈락 위험 (지역가입자 전환)',
      reasons: reasons,
      reasonLine: reasonLine,
      checks: dep.checks,
      overIncome: overIncome,
      incomeMargin: incomeMargin,
      incomeThreshold: I.incomeThreshold,
      propertyLimit: I.propertyLimit,
      propertyLimitHigh: I.propertyLimitHigh,
      regional: reg,
      monthlyHealth: reg.health,
      monthlyLtc: reg.ltc,
      monthlyTotal: reg.total,
      annualTotal: reg.total * 12,
      additionalAnnual: dep.eligible ? 0 : reg.total * 12,
      tips: tips,
      warnings: warnings
    };
  }

  /* =========================================================
     35) 금융소득종합과세(연 2,000만 원 초과) 추가 세금 (fin-income-tax.html)
     ---------------------------------------------------------
     2026년 귀속 소득세법 기준
       · 금융소득(이자+배당) 합계 2,000만 원 초과 → 전체 종합과세
         기준 판단은 배당가산(Gross-up) 전 금액(제14조④)
       · 2,000만 원까지는 14% 원천징수세율, 초과분은 다른 종합소득과 합산해 기본세율
       · 제62조 비교과세: ① 종합과세 방식과 ② 분리과세 방식(금융소득 14%) 중 큰 세액
       · 국내 법인 배당의 2,000만 원 초과분은 10% 배당가산(Gross-up, 2027년부터 11%)
         → 배당세액공제 = min(배당가산액, 산출세액 − 분리과세 방식 산출세액)
       · 세액공제: 근로소득세액공제(안분), 표준세액공제(근로 13만·그 외 7만 원)
       · 지방소득세 10%, 기납부세액 = 금융소득 × 15.4% 원천징수 가정
       · 추가 납부(환급) = 금융소득 합산으로 늘어난 총 세액 − 15.4% 기납부세액
     ========================================================= */
  var FIN_TAX = {
    year: 2026,
    threshold: 20000000,
    grossUpPct: 10,
    grossUpPctFrom2027: 11,
    financeRatePct: 14,
    financeTotalRatePct: 15.4,
    localRatePct: 10,
    standardCreditWorker: 130000,
    standardCreditOther: 70000
  };

  /** 과세표준이 속한 기본세율 구간 */
  function taxBracketDetail(base) {
    var b = Math.max(0, toNum(base, 0));
    var lower = 0;
    for (var i = 0; i < INCOME_TAX_BRACKETS.length; i++) {
      var row = INCOME_TAX_BRACKETS[i];
      if (b <= row.limit) {
        return {
          ratePct: row.rate * 100,
          lower: lower,
          upper: row.limit,
          label: (row.rate * 100) + '% 구간 (' + (lower > 0 ? comma(lower) + ' 초과~' : '') +
            (isFinite(row.limit) ? comma(row.limit) + ' 이하' : '10억 초과') + ')'
        };
      }
      lower = row.limit;
    }
    return { ratePct: 45, lower: 1000000000, upper: Infinity, label: '45% 구간 (10억 초과)' };
  }

  function finIncomeTaxCalc(input) {
    input = input || {};
    var F = FIN_TAX;
    var warnings = [];

    var interest = won(nonNeg(input.interest));
    var dividendDomestic = won(nonNeg(input.dividendDomestic));
    var dividendForeign = won(nonNeg(input.dividendForeign));
    var actualFin = interest + dividendDomestic + dividendForeign;
    var grossUp = input.grossUp === undefined ? true : !!input.grossUp;
    var modeRaw = String(input.otherIncomeMode || 'salary');
    var mode = (modeRaw === 'direct' || modeRaw === 'none') ? modeRaw : 'salary';
    var salaryGross = mode === 'salary' ? won(nonNeg(input.salaryGross)) : 0;
    var pd = personalDeductionOf(input.dependents);

    if (actualFin <= 0) {
      return {
        valid: false,
        year: F.year,
        mode: mode,
        warnings: ['이자·배당소득(세전)을 입력하면 2,000만 원 초과 여부와 추가 납부(환급) 세액을 계산합니다.']
      };
    }

    /* 1) 다른 종합소득 과세표준 */
    var earnedDeduction = 0;
    var salaryIncome = 0;
    var salaryInsurance = { total: 0, pension: 0, health: 0, longTerm: 0, employment: 0 };
    var otherTaxBase = 0;
    var hasSalary = salaryGross > 0;
    if (mode === 'salary' && hasSalary) {
      earnedDeduction = earnedIncomeDeduction(salaryGross);
      salaryIncome = Math.max(0, salaryGross - earnedDeduction);
      salaryInsurance = yearendInsuranceEstimate(salaryGross);
      otherTaxBase = Math.max(0, salaryIncome - pd.amount - salaryInsurance.total);
    } else if (mode === 'direct') {
      otherTaxBase = won(nonNeg(input.otherTaxBase));
    }

    /* 2) 2,000만 원 초과 판정 — 배당가산 전 금액 기준 */
    var aggregated = actualFin > F.threshold;
    var overThreshold = Math.max(0, actualFin - F.threshold);
    var remainingToThreshold = Math.max(0, F.threshold - actualFin);

    /* 3) 배당가산(Gross-up) — 2,000만 원까지 이자 → 가산 제외 배당 순서로 채움 */
    var grossUpBase = 0;
    var grossUpAmount = 0;
    var financialIncomeForTax = actualFin;
    if (aggregated && grossUp && dividendDomestic > 0) {
      var remainingThreshold = Math.max(0, F.threshold - interest - dividendForeign);
      grossUpBase = Math.max(0, dividendDomestic - remainingThreshold);
      grossUpAmount = won(grossUpBase * F.grossUpPct / 100);
      financialIncomeForTax = actualFin + grossUpAmount;
    }

    var totalBase = otherTaxBase + financialIncomeForTax;
    var bracketBefore = taxBracketDetail(otherTaxBase);

    /* 4) 금융소득이 없을 때의 세액(다른 종합소득만) */
    var baseCalcTax = incomeTaxOf(otherTaxBase).tax;
    var baseWageCredit = hasSalary ? wageTaxCredit(baseCalcTax, salaryGross) : 0;
    var baseStandard = hasSalary ? F.standardCreditWorker : F.standardCreditOther;
    var baseCredits = baseWageCredit + baseStandard;
    var baseDetermined = Math.max(0, baseCalcTax - baseCredits);
    var baseLocal = won(baseDetermined * F.localRatePct / 100);
    var baseTotal = baseDetermined + baseLocal;

    /* 5) 기납부세액 — 금융소득 15.4% 원천징수 가정 */
    var withholdingIncome = won(actualFin * F.financeRatePct / 100);
    var withholdingLocal = won(actualFin * (F.financeTotalRatePct - F.financeRatePct) / 100);
    var withholding = won(actualFin * F.financeTotalRatePct / 100);

    /* 6) 종합과세(제62조 비교과세) */
    var thresholdTax = won(F.threshold * F.financeRatePct / 100);
    var aggregateBase = 0;
    var compareA = 0;
    var compareB = 0;
    var calcTax = 0;
    var method = 'separate';
    var dividendCredit = 0;
    var withDivTax = 0;
    var wageCreditBase = 0;
    var wageCredit = 0;
    var standardCredit = 0;
    var credits = 0;
    var determined = 0;
    var localTax = 0;
    var totalWithFin = 0;
    var separateTax = withholding;
    var financeTaxBurden = separateTax;
    var diff = 0;

    if (aggregated) {
      aggregateBase = Math.max(0, otherTaxBase + financialIncomeForTax - F.threshold);
      compareA = incomeTaxOf(aggregateBase).tax + thresholdTax;
      compareB = incomeTaxOf(otherTaxBase).tax + won(actualFin * F.financeRatePct / 100);
      method = compareA >= compareB ? 'aggregate' : 'separate';
      calcTax = Math.max(compareA, compareB);
      if (grossUpAmount > 0) {
        dividendCredit = Math.min(grossUpAmount, Math.max(0, calcTax - compareB));
      }
      if (method === 'separate') dividendCredit = 0;

      withDivTax = Math.max(0, calcTax - dividendCredit);
      var totalIncomeShare = salaryIncome + financialIncomeForTax;
      wageCreditBase = (hasSalary && totalIncomeShare > 0) ? won(withDivTax * salaryIncome / totalIncomeShare) : 0;
      wageCredit = hasSalary ? wageTaxCredit(wageCreditBase, salaryGross) : 0;
      standardCredit = hasSalary ? F.standardCreditWorker : F.standardCreditOther;
      credits = wageCredit + standardCredit;
      determined = Math.max(0, withDivTax - credits);
      localTax = won(determined * F.localRatePct / 100);
      totalWithFin = determined + localTax;
      financeTaxBurden = totalWithFin - baseTotal;
      diff = financeTaxBurden - withholding;
    }

    /* 적용된 과세 방식의 과세표준 구간 — 종합과세 방식은 2,000만 원을 뺀 금액에 기본세율 */
    var bracketAfterBase = aggregated ? (method === 'aggregate' ? aggregateBase : otherTaxBase) : otherTaxBase;
    var bracketAfter = taxBracketDetail(bracketAfterBase);

    var additional = diff > 0 ? diff : 0;
    var refund = diff < 0 ? -diff : 0;
    var totalTaxBurden = aggregated ? totalWithFin : (baseTotal + separateTax);
    var otherGross = hasSalary ? salaryGross : otherTaxBase;
    var incomeForRate = otherGross + actualFin;
    var effectiveFinRatePct = actualFin > 0 ? financeTaxBurden / actualFin * 100 : 0;
    var effectiveTotalRatePct = incomeForRate > 0 ? totalTaxBurden / incomeForRate * 100 : 0;

    /* 7) 누진세율 구간 안내 */
    var bracketNote;
    if (!aggregated) {
      bracketNote = '금융소득이 2,000만 원 이하라 종합소득에 합산되지 않아 다른 소득 구간(' + bracketBefore.label + ')이 그대로 유지됩니다.';
    } else if (method === 'separate') {
      bracketNote = '제62조 비교과세 결과 분리과세 방식이 적용되어 다른 소득 구간(' + bracketBefore.label + ') 변화는 없고, 금융소득은 14% 원천징수세율로 계산합니다.';
    } else if (bracketAfter.ratePct > bracketBefore.ratePct) {
      bracketNote = '다른 소득만: ' + bracketBefore.label + ' → 금융소득 합산 후: ' + bracketAfter.label +
        ' (한계세율 ' + bracketBefore.ratePct + '% → ' + bracketAfter.ratePct + '%)';
    } else if (bracketAfter.ratePct < bracketBefore.ratePct) {
      bracketNote = '다른 소득만과 합산 후 ' + bracketAfter.label + '으로 구간이 낮아졌습니다.';
    } else {
      bracketNote = '다른 소득만과 합산 후 모두 ' + bracketAfter.label + '으로 구간 변화는 없습니다.';
    }

    /* 8) 안내 문구 */
    if (aggregated) {
      warnings.push('금융소득이 2,000만 원을 초과해 이자·배당 전액이 종합소득에 합산됩니다(소득세법 제14조·제62조). 2,000만 원까지는 14% 원천징수세율, 초과분은 다른 종합소득과 합산한 기본세율을 적용합니다.');
      if (method === 'separate') {
        warnings.push('제62조 비교과세 결과 분리과세 방식(금융소득 × 14% + 다른 소득 × 기본세율)이 더 커서 그 금액을 산출세액으로 적용했습니다.');
      }
      if (grossUpAmount > 0) {
        warnings.push('국내 법인 배당 중 2,000만 원 초과분 ' + comma(grossUpBase) + '원에 배당가산(Gross-up) 10%(' + comma(grossUpAmount) + '원)를 더하고, 배당세액공제 ' + comma(dividendCredit) + '원을 산출세액에서 뺐습니다(2027년 귀속부터 가산율 11%).');
        if (dividendCredit < grossUpAmount) {
          warnings.push('배당세액공제는 산출세액과 분리과세 방식 산출세액의 차이를 한도로 해서 가산액 전부(' + comma(grossUpAmount) + '원)를 공제하지 못했습니다.');
        }
      } else if (!grossUp && dividendDomestic > 0) {
        warnings.push('배당가산(Gross-up)을 꺼서 국내 법인 배당도 실제 배당액만 합산했습니다. ISA·해외 배당·ETF 분배금 등 가산 대상이 아닌 배당만 이 설정을 쓰세요.');
      }
      warnings.push('금융소득이 2,000만 원을 넘으면 직장가입자의 피부양자 자격이 상실되고 지역가입자 건강보험료가 소득·재산을 합산해 별도로 부과됩니다. 건강보험료 피부양자 탈락 계산기에서 확인하세요.');
    } else {
      warnings.push('금융소득이 2,000만 원 이하라 15.4% 원천징수로 분리과세 종결됩니다. 국내 원천징수분은 5월 종합소득세 신고 대상이 아닙니다.');
      if (remainingToThreshold <= 5000000) {
        warnings.push('2,000만 원 기준까지 ' + comma(remainingToThreshold) + '원 남았습니다. 이자·배당이 조금만 늘어도 종합과세와 건보료 피부양자 탈락 대상이 됩니다.');
      }
    }
    if (dividendForeign > 0) {
      warnings.push('해외 배당은 배당가산 대상이 아닙니다. 국내 증권사가 원천징수한 경우로 보고 15.4%를 기납부세액에 넣었지만, 해외에서 직접 받은 배당은 5월에 별도로 신고·납부해야 합니다.');
    }
    if (mode === 'salary' && hasSalary) {
      warnings.push('연봉 입력 시 과세표준은 근로소득공제, 기본공제(부양가족 ' + pd.count + '명), 4대보험료만 반영한 추정치입니다. 실제 과세표준은 다른 소득공제·세액공제에 따라 달라집니다.');
    }
    if (mode === 'direct') {
      warnings.push('과세표준 직접 입력은 사업·연금 등 다른 종합소득의 과세표준(소득금액 − 소득공제)을 그대로 쓰는 방식입니다. 근로소득세액공제는 반영하지 않았습니다.');
    }

    return {
      valid: true,
      year: F.year,
      threshold: F.threshold,
      interest: interest,
      dividendDomestic: dividendDomestic,
      dividendForeign: dividendForeign,
      actualFin: actualFin,
      grossUp: grossUp,
      grossUpBase: grossUpBase,
      grossUpAmount: grossUpAmount,
      financialIncomeForTax: financialIncomeForTax,
      aggregated: aggregated,
      overThreshold: overThreshold,
      remainingToThreshold: remainingToThreshold,
      mode: mode,
      salaryGross: salaryGross,
      earnedDeduction: earnedDeduction,
      salaryIncome: salaryIncome,
      salaryInsurance: salaryInsurance,
      dependents: pd.count,
      personalDeduction: pd.amount,
      otherTaxBase: otherTaxBase,
      totalBase: totalBase,
      aggregateBase: aggregateBase,
      bracketBefore: bracketBefore,
      bracketAfter: bracketAfter,
      bracketNote: bracketNote,
      thresholdTax: thresholdTax,
      compareA: compareA,
      compareB: compareB,
      method: method,
      methodLabel: aggregated ? (method === 'aggregate' ? '종합과세 방식' : '분리과세 방식(비교과세)') : '분리과세 15.4% 종결',
      calcTax: calcTax,
      dividendCredit: dividendCredit,
      withDivTax: withDivTax,
      wageCreditBase: wageCreditBase,
      wageCredit: wageCredit,
      standardCredit: standardCredit,
      credits: credits,
      determined: determined,
      localTax: localTax,
      totalWithFin: totalWithFin,
      baseCalcTax: baseCalcTax,
      baseWageCredit: baseWageCredit,
      baseStandard: baseStandard,
      baseDetermined: baseDetermined,
      baseLocal: baseLocal,
      baseTotal: baseTotal,
      separateTax: separateTax,
      withholding: withholding,
      withholdingIncome: withholdingIncome,
      withholdingLocal: withholdingLocal,
      financeTaxBurden: financeTaxBurden,
      totalTaxBurden: totalTaxBurden,
      diff: diff,
      additional: additional,
      refund: refund,
      effectiveFinRatePct: effectiveFinRatePct,
      effectiveTotalRatePct: effectiveTotalRatePct,
      verdict: aggregated ? '금융소득종합과세 대상' : '분리과세(15.4%) 종결',
      warnings: warnings
    };
  }

  /* =========================================================
     36) 육아휴직 급여 · 6+6 부모육아휴직제 · 부모급여 (parental-leave.html)
     ---------------------------------------------------------
     2026년 기준 (고용보험법 시행령 제95조·제95조의3, 2025.1.1 개편)
       · 일반 육아휴직 급여
           1~3개월: 통상임금 100%, 월 상한 250만·하한 70만
           4~6개월: 통상임금 100%, 월 상한 200만·하한 70만
           7개월~ : 통상임금 80%,  월 상한 160만·하한 70만
       · 6+6 부모육아휴직제: 생후 18개월 이내 같은 자녀, 부모 모두 육아휴직
           부모가 공통으로 사용한 기간(최대 6개월)까지 부모 각자 월 상한
           1개월 250만 · 2개월 250만 · 3개월 300만 · 4개월 350만 ·
           5개월 400만 · 6개월 450만 (통상임금 100%, 하한 70만)
           7개월~은 일반과 동일(통상임금 80%, 상한 160만)
       · 사후지급금 폐지(2025.1.1 이후 사용분): 전액 매월 지급
       · 부모급여(2026): 만 0세 월 100만, 만 1세 월 50만(가정양육 현금)
       · 한부모 근로자: 1~3개월 상한 300만(참고)
     ========================================================= */
  var PARENTAL = {
    year: 2026,
    maxMonths: 18,
    floor: 700000,
    general: [
      { from: 1, to: 3, ratePct: 100, cap: 2500000 },
      { from: 4, to: 6, ratePct: 100, cap: 2000000 },
      { from: 7, to: 18, ratePct: 80, cap: 1600000 }
    ],
    sixSixCaps: [2500000, 2500000, 3000000, 3500000, 4000000, 4500000],
    benefit: { none: 0, age0: 1000000, age1: 500000 },
    benefitLabels: { none: '포함하지 않음', age0: '만 0세 월 100만 원', age1: '만 1세 월 50만 원' },
    singleParentFirst3Cap: 3000000,
    afterPay: 0,
    orderLabels: { first: '내가 먼저 사용(첫 번째 부모)', second: '배우자 다음 사용(두 번째 부모)' }
  };

  function parentalGeneralMonth(wage, month) {
    var w = won(nonNeg(wage));
    var m = Math.max(1, Math.round(toNum(month, 1)));
    var band = PARENTAL.general[PARENTAL.general.length - 1];
    for (var i = 0; i < PARENTAL.general.length; i++) {
      if (m >= PARENTAL.general[i].from && m <= PARENTAL.general[i].to) {
        band = PARENTAL.general[i];
        break;
      }
    }
    var raw = w * band.ratePct / 100;
    var amount = Math.min(raw, band.cap);
    if (amount < PARENTAL.floor) amount = PARENTAL.floor;
    return {
      amount: won(amount),
      raw: won(raw),
      ratePct: band.ratePct,
      cap: band.cap,
      capped: raw > band.cap,
      floored: raw < PARENTAL.floor
    };
  }

  /** 6+6 부모육아휴직제 월별 급여. 부모 공통 사용 개월까지만 6+6 상한 적용, 이후는 일반 기준 */
  function parentalSixSixMonth(wage, month, commonMonths) {
    var w = won(nonNeg(wage));
    var m = Math.max(1, Math.round(toNum(month, 1)));
    var common = Math.max(0, Math.min(6, Math.round(toNum(commonMonths, 0))));
    if (m <= 6 && m <= common) {
      var cap = PARENTAL.sixSixCaps[m - 1];
      var amount = Math.min(w, cap);
      if (amount < PARENTAL.floor) amount = PARENTAL.floor;
      return {
        applied: true,
        amount: won(amount),
        raw: w,
        ratePct: 100,
        cap: cap,
        capped: w > cap,
        floored: w < PARENTAL.floor
      };
    }
    var g = parentalGeneralMonth(w, m);
    g.applied = false;
    return g;
  }

  function parentalLeaveCalc(input) {
    input = input || {};
    var P = PARENTAL;
    var warnings = [];

    var wage = won(nonNeg(input.wage));
    var monthsRaw = Math.round(toNum(input.months, 12));
    if (!isFinite(monthsRaw) || monthsRaw < 1) monthsRaw = 1;
    var months = Math.min(P.maxMonths, monthsRaw);
    if (monthsRaw > P.maxMonths) {
      warnings.push('육아휴직 급여는 최대 18개월(부모 모두 3개월 이상 사용 등 요건 충족 시 1년 6개월)까지 지급됩니다. 18개월로 계산했습니다.');
    }
    var use66 = input.use66 === undefined ? true : !!input.use66;
    var spouseMonths = Math.max(0, Math.min(18, Math.round(toNum(input.spouseMonths, 0))));
    var order = String(input.order) === 'second' ? 'second' : 'first';
    var netInput = won(nonNeg(input.net));
    var benefitKey = String(input.benefit || 'none');
    if (!Object.prototype.hasOwnProperty.call(P.benefit, benefitKey)) benefitKey = 'none';

    if (wage <= 0) {
      return {
        valid: false,
        year: P.year,
        warnings: ['월 통상임금을 입력하면 육아휴직 급여와 6+6 부모육아휴직제 수령액을 계산합니다.']
      };
    }

    var commonMonths = use66 ? Math.min(months, spouseMonths, 6) : 0;
    var sixSixActive = use66 && commonMonths > 0;
    var benefitMonthly = P.benefit[benefitKey] || 0;

    var schedule = [];
    var generalTotal = 0, sixSixTotal = 0;
    var first6General = 0, first6Six = 0, after7General = 0, after7Six = 0;
    var peak = 0, peakMonth = 1;

    for (var m = 1; m <= months; m++) {
      var g = parentalGeneralMonth(wage, m);
      var s = parentalSixSixMonth(wage, m, commonMonths);
      generalTotal += g.amount;
      sixSixTotal += s.amount;
      if (m <= 6) { first6General += g.amount; first6Six += s.amount; }
      else { after7General += g.amount; after7Six += s.amount; }
      var chosen = sixSixActive ? s : g;
      if (chosen.amount > peak) { peak = chosen.amount; peakMonth = m; }
      schedule.push({
        month: m,
        general: g,
        sixSix: s,
        amount: chosen.amount,
        benefit: benefitMonthly,
        cashflow: chosen.amount + benefitMonthly
      });
    }

    var selectedTotal = sixSixActive ? sixSixTotal : generalTotal;
    var sixSixDiff = sixSixTotal - generalTotal;
    var benefitTotal = benefitMonthly * months;
    var householdTotal = selectedTotal + benefitTotal;
    var avgMonthly = won(selectedTotal / months);
    var avgCashflow = won(householdTotal / months);
    var firstCashflow = schedule[0].cashflow;
    var refNet = netInput > 0 ? netInput : wage;
    var replacementPct = refNet > 0 ? avgMonthly / refNet * 100 : 0;
    var firstMonthReplacementPct = refNet > 0 ? schedule[0].amount / refNet * 100 : 0;
    var grossReplacementPct = wage > 0 ? avgMonthly / wage * 100 : 0;

    /* 안내·주의 */
    if (use66 && spouseMonths <= 0) {
      warnings.push('6+6 부모육아휴직제는 부모 모두 같은 자녀에 대해 육아휴직을 사용해야 적용됩니다. 배우자 사용 개월이 0이라 일반 육아휴직 기준으로 계산했습니다.');
    } else if (sixSixActive && commonMonths < Math.min(6, months)) {
      warnings.push('부모가 공통으로 사용한 ' + commonMonths + '개월까지만 6+6 부모육아휴직제 상한(최대 월 450만 원)이 적용되고, 그 이후 개월은 일반 육아휴직 기준(4~6개월 상한 200만·7개월 이후 160만 원)으로 계산했습니다.');
    }
    if (months > 12 && spouseMonths < 3) {
      warnings.push('육아휴직을 12개월 넘게(최대 18개월) 쓰려면 같은 자녀에 대해 부모가 모두 3개월 이상 육아휴직을 사용해야 합니다(또는 한부모·중증장애 아동 요건).');
    }
    if (wage < P.floor) {
      warnings.push('통상임금이 월 70만 원보다 낮아 법정 하한액 월 70만 원을 적용했습니다.');
    }
    if (sixSixActive && months > 6) {
      warnings.push('6+6도 7개월째부터는 통상임금의 80%, 월 상한 160만 원(하한 70만 원)이 적용됩니다.');
    }
    if (sixSixActive && order === 'second') {
      warnings.push('두 번째 부모도 자녀가 생후 18개월이 되기 전에 육아휴직을 시작해야 6+6 부모육아휴직제 대상입니다. 시작 뒤 자녀가 18개월을 넘겨도 첫 6개월 상한은 그대로 적용됩니다.');
    }
    if (benefitKey !== 'none') {
      warnings.push('부모급여는 선택한 금액(' + P.benefitLabels[benefitKey] + ')이 육아휴직 기간 동안 매월 지급된다고 단순 가정했습니다. 자녀 개월 수가 바뀌거나 어린이집을 이용하면 보육료를 뺀 차액만 현금으로 지급됩니다.');
    }
    warnings.push('2025년 1월 1일 이후 사용분부터 사후지급금 제도가 폐지되어 육아휴직 급여 전액을 매월 지급받습니다(사후지급금 0원).');

    var tips = [
      '6+6 부모육아휴직제는 부모가 동시에 쓰지 않아도 되고 순서대로 써도 공통으로 사용한 개월만큼 적용됩니다. 두 번째 부모는 자녀 생후 18개월 전에 휴직을 시작해야 합니다.',
      '육아휴직 급여는 고용보험 피보험 단위기간이 180일 이상이어야 받을 수 있고, 휴직 시작일 이후 1개월부터 휴직 종료일 이후 12개월 이내에 신청해야 합니다.',
      '한부모 근로자는 1~3개월 상한이 월 300만 원으로 더 높습니다. 부모 모두 3개월 이상 쓰면 육아휴직 기간이 최대 1년 6개월로 늘어납니다.',
      '통상임금은 실제 급여명세서와 고용센터 산정이 다를 수 있습니다. 최종 수급액은 고용24 모의계산과 관할 고용센터로 확인하세요.'
    ];

    return {
      valid: true,
      year: P.year,
      wage: wage,
      months: months,
      use66: use66,
      spouseMonths: spouseMonths,
      commonMonths: commonMonths,
      sixSixActive: sixSixActive,
      order: order,
      orderLabel: P.orderLabels[order],
      net: refNet,
      netProvided: netInput > 0,
      benefitKey: benefitKey,
      benefitLabel: P.benefitLabels[benefitKey],
      benefitMonthly: benefitMonthly,
      benefitTotal: benefitTotal,
      generalTotal: generalTotal,
      sixSixTotal: sixSixTotal,
      sixSixDiff: sixSixDiff,
      selectedTotal: selectedTotal,
      selectedIs66: sixSixActive,
      first6General: first6General,
      first6Six: first6Six,
      after7General: after7General,
      after7Six: after7Six,
      avgMonthly: avgMonthly,
      peak: peak,
      peakMonth: peakMonth,
      replacementPct: replacementPct,
      firstMonthReplacementPct: firstMonthReplacementPct,
      grossReplacementPct: grossReplacementPct,
      firstCashflow: firstCashflow,
      avgCashflow: avgCashflow,
      householdTotal: householdTotal,
      afterPay: P.afterPay,
      verdict: sixSixActive ? '6+6 부모육아휴직제 적용' : '일반 육아휴직 급여',
      floor: P.floor,
      sixSixCaps: P.sixSixCaps,
      tips: tips,
      warnings: warnings,
      schedule: schedule
    };
  }

  /* =========================================================
     37) 카드 할부(무이자·유이자) vs 일시불 · 리볼빙 비교 (installment-vs-cash.html)
     ---------------------------------------------------------
       · 카드 할부 수수료: 여신금융협회 방식 — 할부잔액 × 연 수수료율 × 이용일수 ÷ 365
         (원금 균등 상환, 월 계산은 연 12개월로 단순화)
       · 일시불 기회비용: 매달 갚아 나가는 원금만큼 파킹·예금에 남아 있으면
         받는 이자 = 원금 × 연 이율 × (개월 + 1) ÷ 24
       · 일시불 대비 순손익 = 파킹 이자 − 할부 이자 − 일시불 할인·포인트
         (양수면 할부 유리, 음수면 일시불 유리)
       · 리볼빙·현금서비스·카드론 금리: 2026년 11월 여신금융협회 공시(전업카드사 8곳) 기준
         700점 이하 평균: 리볼빙 18.9% · 현금서비스 19.3% · 카드론 17.6%
         법정 최고금리 연 20%
     ========================================================= */
  var INSTALLMENT = {
    year: 2026,
    minMonths: 2,
    maxMonths: 24,
    defaultOppPct: 3.0,
    legalMaxPct: 20,
    interestTaxPct: 15.4,
    riskRates: [
      { key: 'revolving', label: '리볼빙 (일부결제금액이월)', lowPct: 16.1, highPct: 18.6, repPct: 17.5, sub: '700점 이하 평균 18.9%' },
      { key: 'cash', label: '현금서비스 (단기카드대출)', lowPct: 16.5, highPct: 18.8, repPct: 18.3, sub: '700점 이하 평균 19.3%' },
      { key: 'cardloan', label: '카드론 (장기카드대출)', lowPct: 10.8, highPct: 15.6, repPct: 14.2, sub: '700점 이하 평균 17.6%' }
    ]
  };

  /** 원금 균등 상환 스케줄. 월 이자 = 잔액 × 연이율 ÷ 12 */
  function installmentSchedule(amount, months, annualRatePct) {
    var P = won(nonNeg(amount));
    var n = Math.max(1, Math.round(toNum(months, 1)));
    var rate = Math.max(0, toNum(annualRatePct, 0));
    var per = P / n;
    var remain = P;
    var rows = [];
    var totalInterestExact = 0;
    for (var m = 1; m <= n; m++) {
      var princ = (m === n) ? remain : per;
      var interest = remain * rate / 100 / 12;
      totalInterestExact += interest;
      var nextRemain = Math.max(0, remain - princ);
      rows.push({
        month: m,
        principal: won(princ),
        interest: won(interest),
        payment: won(princ + interest),
        balanceAfter: won(nextRemain)
      });
      remain = nextRemain;
    }
    var totalInterest = won(totalInterestExact);
    return {
      amount: P,
      months: n,
      ratePct: rate,
      rows: rows,
      monthlyPrincipal: won(per),
      firstPayment: rows[0] ? rows[0].payment : 0,
      lastPayment: rows.length ? rows[rows.length - 1].payment : 0,
      avgPayment: won((P + totalInterest) / n),
      totalInterest: totalInterest,
      totalPayment: P + totalInterest
    };
  }

  function installmentCalc(input) {
    input = input || {};
    var I = INSTALLMENT;
    var warnings = [];

    var amount = won(nonNeg(input.amount));
    var monthsRaw = Math.round(toNum(input.months, 6));
    var months = Math.max(I.minMonths, Math.min(I.maxMonths, monthsRaw));
    if (monthsRaw !== months) {
      warnings.push('할부 개월 수는 ' + I.minMonths + '~' + I.maxMonths + '개월 범위로 계산합니다. ' + months + '개월을 적용했습니다.');
    }
    var type = String(input.type || 'free') === 'paid' ? 'paid' : 'free';
    var rateInput = Math.max(0, Math.min(100, toNum(input.ratePct, 0)));
    var ratePct = type === 'free' ? 0 : rateInput;
    if (type === 'paid' && ratePct > I.legalMaxPct) {
      warnings.push('카드 할부 수수료율은 법정 최고금리 연 20%를 넘을 수 없습니다. 실제 적용 이율은 카드사 이용대금명세서에서 확인하세요.');
    }
    var oppPct = Math.max(0, toNum(input.oppPct, I.defaultOppPct));
    var discountPct = Math.max(0, Math.min(100, toNum(input.discountPct, 0)));

    if (amount <= 0) {
      return {
        valid: false,
        year: I.year,
        warnings: ['결제 금액을 입력하면 할부와 일시불의 손익, 리볼빙 이자 위험을 계산합니다.']
      };
    }

    var main = installmentSchedule(amount, months, ratePct);
    var fee = main.totalInterest;
    var oppInterest = won(amount * oppPct / 100 * (months + 1) / 24);
    var oppInterestAfterTax = won(oppInterest * (1 - I.interestTaxPct / 100));
    var cashDiscount = won(amount * discountPct / 100);
    var net = oppInterest - fee - cashDiscount;
    var breakevenDiscountPct = amount > 0 ? (oppInterest - fee) / amount * 100 : 0;
    var breakevenText = breakevenDiscountPct <= 0
      ? '할인 없이도 이미 일시불 유리'
      : breakevenDiscountPct.toFixed(2) + '% 이상이면 일시불 유리';

    /* 무이자·유이자·일시불 3가지 비교 */
    var freePlan = installmentSchedule(amount, months, 0);
    var paidPlan = installmentSchedule(amount, months, rateInput);
    var cashCost = amount - cashDiscount;
    var scenarios = [
      {
        key: 'free', label: '무이자 할부 (0%)',
        fee: 0, opp: oppInterest, discount: 0,
        nominal: amount, effective: amount - oppInterest, net: oppInterest - cashDiscount,
        highlighted: type === 'free'
      },
      {
        key: 'paid', label: '유이자 할부 (연 ' + rateInput + '%)',
        fee: paidPlan.totalInterest, opp: oppInterest, discount: 0,
        nominal: paidPlan.totalPayment, effective: paidPlan.totalPayment - oppInterest,
        net: oppInterest - paidPlan.totalInterest - cashDiscount,
        highlighted: type === 'paid'
      },
      {
        key: 'cash', label: '일시불' + (discountPct > 0 ? ' (할인 ' + discountPct + '%)' : ''),
        fee: 0, opp: 0, discount: cashDiscount,
        nominal: cashCost, effective: cashCost, net: 0,
        highlighted: false
      }
    ];

    /* 리볼빙·현금서비스·카드론 위험 비교 */
    var risk = [];
    for (var i = 0; i < I.riskRates.length; i++) {
      var x = I.riskRates[i];
      var yearInterest = won(amount * x.repPct / 100);
      risk.push({
        key: x.key,
        label: x.label,
        lowPct: x.lowPct,
        highPct: x.highPct,
        repPct: x.repPct,
        sub: x.sub,
        yearInterest: yearInterest,
        multiple: fee > 0 ? (Math.round(yearInterest / fee * 10) / 10) : 0,
        extraVsMine: yearInterest - fee,
        isMine: false
      });
    }
    var installment12 = installmentSchedule(amount, 12, ratePct);
    risk.push({
      key: 'mine',
      label: '내 카드 할부 (' + months + '개월' + (ratePct === 0 ? ', 무이자' : ', 연 ' + ratePct + '%') + ')',
      lowPct: ratePct,
      highPct: ratePct,
      repPct: ratePct,
      sub: '실제 할부 이자 총액 ' + comma(fee) + '원 (매달 원금을 갚아 이자가 줄어듦)',
      yearInterest: fee,
      multiple: fee > 0 ? 1 : 0,
      extraVsMine: 0,
      isMine: true
    });
    var installment12Interest = installment12.totalInterest;
    var revolvingYear = won(amount * I.riskRates[0].repPct / 100);

    /* 판정 */
    var verdict, verdictKey;
    if (net > 0) {
      verdict = fee === 0 ? '무이자 할부 이득' : '할부 유리';
      verdictKey = 'gain';
    } else if (net < 0) {
      verdict = fee === 0 ? '일시불 유리 (할인·포인트)' : '일시불 유리';
      verdictKey = 'cash';
    } else {
      verdict = '손익 같음';
      verdictKey = 'even';
    }

    if (type === 'paid' && ratePct > 0) {
      if (ratePct > oppPct) {
        warnings.push('유이자 할부 수수료율(연 ' + ratePct + '%)이 파킹·예금 기회비용 금리(연 ' + oppPct + '%)보다 높아 이자만큼 손해입니다. 여유자금이 있다면 일시불이 유리합니다.');
      } else if (ratePct === oppPct) {
        warnings.push('할부 수수료율과 파킹 금리가 같아 이자만큼은 상쇄됩니다. 일시불 할인·포인트가 있으면 일시불이, 없으면 비슷합니다.');
      }
    }
    if (type === 'free' && discountPct > 0) {
      if (net < 0) {
        warnings.push('일시불 할인·포인트 ' + discountPct + '%(' + comma(cashDiscount) + '원)가 파킹 이자보다 커서 일시불이 유리합니다.');
      } else if (net > 0) {
        warnings.push('무이자 할부의 파킹 이자(' + comma(oppInterest) + '원)가 일시불 할인·포인트(' + comma(cashDiscount) + '원)보다 큽니다.');
      }
    }
    warnings.push('리볼빙·현금서비스·카드론으로 돌리면 연 14~19% 수수료가 붙어 같은 금액 1년 이자만 ' + comma(revolvingYear) + '원(리볼빙 평균 17.5%)에 달합니다. 법정 최고금리는 연 20%입니다.');
    warnings.push('카드 할부는 매달 원금을 똑같이 갚아 나가 남은 잔액에만 수수료가 붙습니다(여신금융협회: 할부잔액 × 수수료율 × 이용일수 ÷ 365). 월 계산은 연 12개월로 단순화했습니다.');
    warnings.push('파킹통장 이자는 이자소득세 15.4%를 떼기 전 기준입니다. 세후 기준으로는 ' + comma(oppInterestAfterTax) + '원입니다.');

    return {
      valid: true,
      year: I.year,
      amount: amount,
      months: months,
      type: type,
      rateInput: rateInput,
      ratePct: ratePct,
      oppPct: oppPct,
      discountPct: discountPct,
      monthlyPrincipal: main.monthlyPrincipal,
      firstPayment: main.firstPayment,
      lastPayment: main.lastPayment,
      avgPayment: main.avgPayment,
      fee: fee,
      totalPayment: main.totalPayment,
      oppInterest: oppInterest,
      oppInterestAfterTax: oppInterestAfterTax,
      cashDiscount: cashDiscount,
      net: net,
      breakevenDiscountPct: breakevenDiscountPct,
      breakevenText: breakevenText,
      verdict: verdict,
      verdictKey: verdictKey,
      schedule: main.rows,
      scenarios: scenarios,
      risk: risk,
      revolvingYear: revolvingYear,
      installment12Interest: installment12Interest,
      legalMaxPct: I.legalMaxPct,
      riskRates: I.riskRates,
      warnings: warnings
    };
  }

  /* =========================================================
     15-2) 연금저축·IRP 세액공제 & 수령세율 계산기 (pension-tax.html)
     ---------------------------------------------------------
     · 세액공제: 연금저축 연 600만 원, 연금저축+IRP 합산 900만 원
       총급여 5,500만 원 이하 16.5%(소득세 15%+지방세 1.5%),
       초과 13.2%(소득세 12%+지방세 1.2%) — pensionCredit 재사용
     · 55세 이후 연금수령: 나이별 연금소득세 5.5/4.4/3.3%
       연 1,500만 원 초과 시 16.5% 분리과세(또는 종합과세)
     · 중도해지·연금 외 수령: 세액공제 받은 납입원금 + 운용수익 × 16.5%
     · 납입 기간(년)을 곱해 누적 세액공제 환급액과 수령 방식별 세금 비교
     ========================================================= */
  var PENSION_TAX = {
    yearsMin: 1,
    yearsMax: 40,
    terminationRatePct: 16.5,
    overLimitRatePct: 16.5,
    incomeThreshold: PENSION_LIMITS.pensionIncomeThreshold
  };

  function pensionTaxCalc(input) {
    input = input || {};
    var warnings = [];
    var yearsRaw = Math.round(toNum(input.years, 5));
    var years = Math.max(PENSION_TAX.yearsMin, Math.min(PENSION_TAX.yearsMax, yearsRaw));
    if (yearsRaw !== years) {
      warnings.push('납입 기간은 ' + PENSION_TAX.yearsMin + '~' + PENSION_TAX.yearsMax + '년 범위로 계산합니다. ' + years + '년을 적용했습니다.');
    }

    var credit = pensionCredit(input.savings, input.irp, input.salary);
    var ageKey = String(input.ageKey || '55to69');
    var ageTax = null;
    for (var i = 0; i < PENSION_PAYOUT_TAX.length; i++) {
      if (PENSION_PAYOUT_TAX[i].key === ageKey) { ageTax = PENSION_PAYOUT_TAX[i]; break; }
    }
    if (!ageTax || ageTax.key === 'under55') ageTax = PENSION_PAYOUT_TAX[2];

    var annualPension = won(nonNeg(input.annualPension));
    var gain = won(nonNeg(input.gain));
    var overLimit = annualPension > PENSION_TAX.incomeThreshold;
    var pensionRatePct = overLimit ? PENSION_TAX.overLimitRatePct : ageTax.ratePct;

    var valid = credit.contribution > 0;
    var eligibleTotal = credit.eligible * years;
    var contributionTotal = credit.contribution * years;
    var excessTotal = credit.excess * years;
    var taxableBalance = eligibleTotal + gain;
    var totalBalance = contributionTotal + gain;
    var creditTotal = credit.total * years;
    var terminationTax = won(taxableBalance * PENSION_TAX.terminationRatePct / 100);
    var pensionTotalTax = won(taxableBalance * pensionRatePct / 100);
    var pensionAnnualTax = won(annualPension * pensionRatePct / 100);
    var pensionAnnualNet = annualPension - pensionAnnualTax;
    var netPension = creditTotal - pensionTotalTax;
    var netTerm = creditTotal - terminationTax;
    var savingVsTerm = terminationTax - pensionTotalTax;
    var payoutYears = (annualPension > 0 && totalBalance > 0) ? Math.ceil(totalBalance / annualPension) : 0;

    var otherBracket = credit.bracket.key === 'low' ? PENSION_CREDIT.high : PENSION_CREDIT.low;
    var otherIncome = Math.floor(credit.eligible * otherBracket.incomePct / 100);
    var otherLocal = Math.floor(otherIncome * 0.1);
    var otherTotal = otherIncome + otherLocal;

    var ageOptions = [];
    for (var a = 2; a >= 0; a--) {
      var opt = PENSION_PAYOUT_TAX[a];
      var oAnnual = won(annualPension * opt.ratePct / 100);
      ageOptions.push({
        key: opt.key,
        label: opt.label,
        ratePct: opt.ratePct,
        annualTax: oAnnual,
        annualNet: annualPension - oAnnual,
        totalTax: won(taxableBalance * opt.ratePct / 100),
        highlighted: !overLimit && opt.key === ageTax.key
      });
    }
    ageOptions.push({
      key: 'overLimit',
      label: '연 1,500만 원 초과 · 16.5% 분리과세(또는 종합과세)',
      ratePct: PENSION_TAX.overLimitRatePct,
      annualTax: won(annualPension * PENSION_TAX.overLimitRatePct / 100),
      annualNet: annualPension - won(annualPension * PENSION_TAX.overLimitRatePct / 100),
      totalTax: won(taxableBalance * PENSION_TAX.overLimitRatePct / 100),
      highlighted: overLimit
    });

    var verdict, verdictKey;
    if (!valid) {
      verdict = '입력 대기';
      verdictKey = 'none';
    } else if (overLimit) {
      verdict = '연 1,500만 원 초과 · 16.5%';
      verdictKey = 'over';
    } else {
      verdict = ageTax.ratePct + '% 연금수령 유리';
      verdictKey = 'safe';
    }

    if (credit.contribution <= 0) {
      warnings.push('연금저축·IRP 납입액을 입력하면 세액공제액과 수령 방식별 세금을 계산합니다.');
    }
    if (credit.savingsUnused > 0) {
      warnings.push('연금저축은 단독으로 연 600만 원까지만 세액공제됩니다. 600만 원을 넘긴 ' + comma(credit.savingsUnused) + '원은 올해 세액공제 대상이 아닙니다(과세이연 효과는 유지).');
    }
    if (credit.irpUnused > 0) {
      warnings.push('연금저축과 IRP를 합친 공제 한도(900만 원)를 넘은 ' + comma(credit.irpUnused) + '원은 올해 세액공제 대상이 아닙니다.');
    }
    if (nonNeg(input.salary) <= 0) {
      warnings.push('총급여를 입력하면 16.5%·13.2% 구간이 자동으로 정해집니다. 지금은 5,500만 원 이하(16.5%)로 계산했습니다.');
    }
    if (overLimit) {
      warnings.push('연간 연금 수령액 ' + comma(annualPension) + '원이 1,500만 원을 넘어, 3.3~5.5% 저율 분리과세 대신 16.5% 분리과세 또는 종합과세를 선택해야 합니다.');
    }
    if (annualPension <= 0) {
      warnings.push('연간 연금 수령액을 입력하면 나이대별 연금소득세와 1,500만 원 한도 적용 여부를 계산합니다.');
    }
    if (gain > 0 && credit.eligible <= 0) {
      warnings.push('세액공제 받은 납입금이 없으면 중도해지 시 운용수익에만 기타소득세가 붙습니다.');
    }

    return {
      valid: valid,
      years: years,
      salary: won(nonNeg(input.salary)),
      annualPension: annualPension,
      gain: gain,
      ageKey: ageTax.key,
      ageLabel: ageTax.label,
      ageRatePct: ageTax.ratePct,
      overLimit: overLimit,
      incomeThreshold: PENSION_TAX.incomeThreshold,
      pensionRatePct: pensionRatePct,
      credit: credit,
      bracket: credit.bracket,
      otherBracketLabel: otherBracket.label,
      otherBracketRatePct: otherBracket.ratePct,
      otherBracketTotal: otherTotal,
      bracketDiff: credit.total - otherTotal,
      eligible: credit.eligible,
      contribution: credit.contribution,
      excess: credit.excess,
      savings: credit.savings,
      irp: credit.irp,
      savingsEligible: credit.savingsEligible,
      irpEligible: credit.irpEligible,
      savingsUnused: credit.savingsUnused,
      irpUnused: credit.irpUnused,
      creditRatePct: credit.bracket.ratePct,
      creditLabel: credit.bracket.label,
      creditIncomeTax: credit.incomeTax,
      creditLocalTax: credit.localTax,
      creditTotal: credit.total,
      creditEffectivePct: credit.effectivePct,
      remainingLimit: Math.max(0, PENSION_LIMITS.combinedLimit - credit.eligible),
      eligibleTotal: eligibleTotal,
      contributionTotal: contributionTotal,
      excessTotal: excessTotal,
      taxableBalance: taxableBalance,
      totalBalance: totalBalance,
      creditTotalCumulative: creditTotal,
      terminationTax: terminationTax,
      pensionTotalTax: pensionTotalTax,
      pensionAnnualTax: pensionAnnualTax,
      pensionAnnualNet: pensionAnnualNet,
      netPension: netPension,
      netTerm: netTerm,
      savingVsTerm: savingVsTerm,
      payoutYears: payoutYears,
      ageOptions: ageOptions,
      verdict: verdict,
      verdictKey: verdictKey,
      limits: PENSION_LIMITS,
      warnings: warnings
    };
  }

  /* =========================================================
     15-3) 1세대 1주택 양도세 비과세 & 생애최초 취득세 감면 (housing-tax-benefit.html)
     ---------------------------------------------------------
     [양도세 비과세]
       · 1세대 1주택: 보유 2년 이상, 취득 당시 조정대상지역이면 거주 2년 이상
       · 일시적 2주택: 종전 주택 취득 후 1년 이상 지난 뒤 신규 취득,
         신규 취득일부터 3년 이내(종전·신규 모두 조정대상지역이면 2년) 종전 주택 양도
         (소득세법 시행령 제155조)
       · 양도가액 12억 원 초과 고가주택: 양도차익 × (양도가액 − 12억) ÷ 양도가액 안분
     [생애최초 취득세 감면] — 2026-12-29 국회 본회의 통과(지방세특례제한법 일부개정법률안
       대안, 의안 2224184)·2026-12-31 공포(2027-01-01 시행)
       · 지방세특례제한법 제36조의3 (2028.12.31까지 취득분)
       · 취득당시가액 12억 원 이하 주택등(주택 + 주택법 제2조 제4호 오피스텔),
         본인·배우자 무주택, 성인·대한민국 국민, 유상취득(부담부증여 제외), 본인 거주 목적
       · 2026.1.1. 개정으로 3개월 내 전입·3년 상시거주 요건 삭제,
         취득일부터 3년 이내 매각·증여·임대 시 감면 추징
       · 한도(개정): 40세 미만이 취득하는 주택등 300만 원,
         소형(전용 60㎡ 이하·3억/수도권 6억 이하) 오피스텔 포함·인구감소지역 주택등 300만 원,
         그 밖의 주택등 200만 원
       · 제3항 제7호 신설: 전용 40㎡ 이하·시가표준액 2억(수도권 4억) 이하 주택등(아파트 제외)을
         1채 처분한 경우 무주택으로 봄(둘 이상 처분은 제외)
       · 오피스텔은 취득세율 제11조제1항제7호나목 4% + 지방교육세 0.4% + 농어촌특별세 0.2%,
         감면세액의 20%는 농어촌특별세로 다시 부과
     ========================================================= */
  var HOUSING_BENEFIT = {
    exemptLimit: 1200000000,
    minHoldMonths: 24,
    minLiveMonths: 24,
    tempLimitYears: 3,
    tempBothAdjLimitYears: 2,
    tempGapYears: 1,
    firstMaxPrice: 1200000000,
    firstReliefNormal: 2000000,
    firstReliefSmall: 3000000,
    firstReliefUnder40: 3000000,
    firstDeadline: '2028-12-31',
    officetelRatePct: 4,
    officetelEduRatePct: 0.4,
    officetelRuralRatePct: 0.2,
    firstEduSharePct: 20
  };

  function housingTaxBenefitTransfer(input) {
    input = input || {};
    var H = HOUSING_BENEFIT;
    var warnings = [];
    var sale = won(nonNeg(input.salePrice));
    var acq = won(nonNeg(input.acquirePrice));
    var hY = Math.max(0, Math.floor(toNum(input.holdYears, 0)));
    var hM = Math.max(0, Math.min(11, Math.floor(toNum(input.holdMonths, 0))));
    var holdMonths = hY * 12 + hM;
    if (holdMonths > 1200) holdMonths = 1200;
    var lY = Math.max(0, Math.floor(toNum(input.liveYears, 0)));
    var lM = Math.max(0, Math.min(11, Math.floor(toNum(input.liveMonths, 0))));
    var liveMonths = lY * 12 + lM;
    if (liveMonths > holdMonths) {
      if (liveMonths > 0 && holdMonths > 0) warnings.push('거주기간이 보유기간보다 길어 보유기간에 맞춰 계산했습니다.');
      liveMonths = holdMonths;
    }
    var caseKey = String(input.caseKey || 'one');
    if (caseKey !== 'one' && caseKey !== 'temp' && caseKey !== 'multi') caseKey = 'one';
    var sameHousehold = (input.sameHousehold === undefined) ? true : !!input.sameHousehold;
    var acquiredAdjusted = !!input.acquiredAdjusted;
    var tempYears = Math.max(0, toNum(input.tempYears, 0));
    var tempBothAdjusted = !!input.tempBothAdjusted;
    var tempGapOk = (input.tempGapOk === undefined) ? true : !!input.tempGapOk;
    var tempLimit = tempBothAdjusted ? H.tempBothAdjLimitYears : H.tempLimitYears;
    var tempOk = caseKey === 'temp' ? (tempGapOk && tempYears <= tempLimit) : (caseKey === 'one');
    var householdOk = sameHousehold && caseKey !== 'multi';
    var holdOk = holdMonths >= H.minHoldMonths;
    var liveOk = !acquiredAdjusted || liveMonths >= H.minLiveMonths;
    var valid = sale > 0 && acq > 0;
    var eligible = valid && householdOk && tempOk && holdOk && liveOk;
    var gain = Math.max(0, sale - acq);
    var highPrice = sale > H.exemptLimit;
    var overAmount = Math.max(0, sale - H.exemptLimit);
    var taxableRatio, exemptGain, taxableGain, fullExempt;
    if (eligible) {
      if (highPrice) {
        taxableRatio = overAmount / sale;
        taxableGain = won(gain * taxableRatio);
        exemptGain = gain - taxableGain;
        fullExempt = false;
      } else {
        taxableRatio = 0;
        taxableGain = 0;
        exemptGain = gain;
        fullExempt = true;
      }
    } else {
      taxableRatio = 1;
      taxableGain = gain;
      exemptGain = 0;
      fullExempt = false;
    }

    var checks = [];
    checks.push({
      label: '1세대 구성',
      pass: sameHousehold,
      detail: sameHousehold ? '양도일 현재 1세대' : '양도일 현재 1세대가 아님'
    });
    if (caseKey === 'temp') {
      checks.push({
        label: '일시적 2주택 처분기한',
        pass: tempOk,
        detail: '처분까지 ' + (Math.round(tempYears * 100) / 100) + '년 · 기준 ' + tempLimit + '년' + (tempBothAdjusted ? ' (둘 다 조정대상지역)' : '')
      });
      checks.push({
        label: '신규 주택 취득 요건',
        pass: tempGapOk,
        detail: '종전 주택 취득 후 1년 이상 지난 뒤 신규 주택 취득'
      });
    } else if (caseKey === 'multi') {
      checks.push({ label: '주택 수', pass: false, detail: '다주택은 1세대 1주택 비과세 대상이 아님' });
    } else {
      checks.push({ label: '1세대 1주택', pass: sameHousehold, detail: '국내 주택 1채 보유' });
    }
    checks.push({
      label: '보유 2년 이상',
      pass: holdOk,
      detail: '보유 ' + Math.floor(holdMonths / 12) + '년 ' + (holdMonths % 12) + '개월'
    });
    checks.push({
      label: '거주 2년 이상 (취득 당시 조정대상지역)',
      pass: liveOk,
      detail: acquiredAdjusted
        ? '거주 ' + Math.floor(liveMonths / 12) + '년 ' + (liveMonths % 12) + '개월'
        : '취득 당시 조정대상지역 아님 — 거주 요건 없음'
    });
    checks.push({
      label: '양도가액 12억 원 이하 (초과 시 초과분만 과세)',
      pass: !highPrice,
      detail: highPrice ? '12억 원 초과 ' + comma(overAmount) + '원 — 초과분 비율만큼 과세' : '12억 원 이하 — 전액 비과세'
    });

    var verdict, verdictKey;
    if (!valid) {
      verdict = '입력 대기';
      verdictKey = 'none';
    } else if (gain <= 0) {
      verdict = '양도차익 없음';
      verdictKey = 'safe';
    } else if (fullExempt) {
      verdict = '전액 비과세';
      verdictKey = 'safe';
    } else if (eligible && highPrice) {
      verdict = '고가주택 부분 과세';
      verdictKey = 'warn';
    } else {
      verdict = '비과세 대상 아님';
      verdictKey = 'over';
    }

    if (!valid) {
      warnings.push('양도가액과 취득가액을 입력하면 비과세 판정과 고가주택 안분 과세를 계산합니다.');
    } else if (!eligible) {
      var miss = [];
      if (!sameHousehold) miss.push('1세대 구성');
      if (caseKey === 'multi') miss.push('다주택');
      if (caseKey === 'temp' && !tempOk) miss.push('일시적 2주택 처분기한(또는 신규 취득 요건)');
      if (!holdOk) miss.push('보유 2년 미만');
      if (!liveOk) miss.push('취득 당시 조정대상지역인데 거주 2년 미만');
      warnings.push('1세대 1주택 비과세 요건(' + miss.join(', ') + ')을 충족하지 못해 양도차익 전액이 과세됩니다.');
    } else if (highPrice) {
      warnings.push('양도가액이 12억 원을 넘는 고가주택입니다. 양도차익 ' + comma(gain) + '원 × (양도가액 − 12억 원) ÷ 양도가액 = 과세대상 양도차익 ' + comma(taxableGain) + '원만 과세합니다.');
    }
    if (caseKey === 'temp' && tempBothAdjusted) {
      warnings.push('종전·신규 주택이 모두 조정대상지역이면 종전 주택 처분기한은 3년이 아니라 2년입니다.');
    }
    if (caseKey === 'multi') {
      warnings.push('다주택은 1세대 1주택 비과세 대상이 아닙니다. 양도일 현재 조정대상지역 주택이면 다주택 중과(+20%p·+30%p) 여부를 양도소득세 계산기에서 확인하세요.');
    }

    return {
      valid: valid,
      sale: sale,
      acquire: acq,
      gain: gain,
      holdYears: hY,
      holdMonthsPart: hM,
      holdTotalMonths: holdMonths,
      liveYears: Math.floor(liveMonths / 12),
      liveMonthsPart: liveMonths % 12,
      liveTotalMonths: liveMonths,
      caseKey: caseKey,
      sameHousehold: sameHousehold,
      acquiredAdjusted: acquiredAdjusted,
      tempYears: tempYears,
      tempBothAdjusted: tempBothAdjusted,
      tempGapOk: tempGapOk,
      tempLimit: tempLimit,
      tempOk: tempOk,
      householdOk: householdOk,
      holdOk: holdOk,
      liveOk: liveOk,
      highPrice: highPrice,
      overAmount: overAmount,
      exemptEligible: eligible,
      fullExempt: fullExempt,
      taxableRatio: taxableRatio,
      taxableRatioPct: taxableRatio * 100,
      exemptGain: exemptGain,
      taxableGain: taxableGain,
      checks: checks,
      verdict: verdict,
      verdictKey: verdictKey,
      threshold: H.exemptLimit,
      warnings: warnings
    };
  }

  function housingTaxBenefitFirst(input) {
    input = input || {};
    var H = HOUSING_BENEFIT;
    var warnings = [];
    var price = won(nonNeg(input.price));
    var priceOk = price > 0 && price <= H.firstMaxPrice;
    var propertyType = input.propertyType === 'officetel' ? 'officetel' : 'house';
    var isOfficetel = propertyType === 'officetel';
    var under40 = !!input.under40;
    var disposedSmall = !!input.disposedSmall;
    var noHouseRaw = (input.noHouse === undefined) ? true : !!input.noHouse;
    var noHouse = noHouseRaw || disposedSmall;   // 제3항 제7호: 소형 주택등 1채 처분 → 무주택으로 봄
    var adult = (input.adult === undefined) ? true : !!input.adult;
    var paid = (input.paid === undefined) ? true : !!input.paid;
    var reside3 = (input.reside3 === undefined) ? true : !!input.reside3;
    var areaOver85 = !!input.areaOver85;
    var small = !!input.small;
    var limit = (under40 || small) ? H.firstReliefSmall : H.firstReliefNormal;
    if (under40) limit = H.firstReliefUnder40;
    var limitBasis = under40 ? '40세 미만' : (small ? '소형·인구감소지역' : '그 밖의 주택등');
    var valid = price > 0;
    var eligible = valid && priceOk && noHouse && adult && paid && reside3;

    var acq;
    if (isOfficetel) {
      /* 주택법 제2조 제4호 오피스텔: 취득세 4%(지방세법 제11조제1항제7호나목) + 지방교육세 0.4% + 농특세 0.2%
         생애최초 감면은 2027.1.1. 이후 취득분부터 적용(2026-12-29 국회 본회의 통과·2026-12-31 공포(2027-01-01 시행) */
      var ofRateUnits = Math.round(H.officetelRatePct * 10000);
      var ofGross = roundTo10(price * ofRateUnits / 1000000);
      var ofRelief = eligible ? Math.min(limit, ofGross) : 0;
      var ofRatio = ofGross > 0 ? ofRelief / ofGross : 0;
      var ofEdu = roundTo10(price * Math.round(H.officetelEduRatePct * 10000) / 1000000 * (1 - ofRatio));
      var ofRuralBase = roundTo10(price * Math.round(H.officetelRuralRatePct * 10000) / 1000000);
      var ofRuralRelief = roundTo10(ofRelief * H.firstEduSharePct / 100);
      var ofRural = ofRuralBase + ofRuralRelief;
      acq = {
        ratePct: H.officetelRatePct,
        standardRatePct: H.officetelRatePct,
        acquisitionTax: ofGross,
        relief: ofRelief,
        reliefEligible: eligible,
        firstLimit: limit,
        taxAfterRelief: ofGross - ofRelief,
        educationTax: ofEdu,
        ruralTaxBase: ofRuralBase,
        ruralReliefTax: ofRuralRelief,
        ruralTax: ofRural,
        total: ofGross - ofRelief + ofEdu + ofRural
      };
    } else {
      acq = acquisitionTaxOf({
        price: price,
        houseKey: 'one',
        areaOver85: areaOver85,
        firstTime: eligible,
        firstLimit: limit
      });
    }

    var checks = [];
    checks.push({
      label: '취득당시가액 12억 원 이하',
      pass: priceOk,
      detail: price > 0 ? comma(price) + '원' : '취득가액 입력 필요'
    });
    checks.push({
      label: '생애최초 주택등 — 본인·배우자 무주택',
      pass: noHouse,
      detail: disposedSmall
        ? '전용 40㎡ 이하·시가표준액 2억(수도권 4억) 이하 주택등 1채 처분 → 무주택으로 보는 특례(제3항 제7호) 적용'
        : (noHouse ? '취득일 현재 본인·배우자 모두 주택 소유 없음' : '본인 또는 배우자가 주택을 소유한 적 있음')
    });
    checks.push({
      label: '성인·대한민국 국민',
      pass: adult,
      detail: adult ? '미성년자 아님' : '미성년자는 감면 대상이 아님'
    });
    checks.push({
      label: '유상취득',
      pass: paid,
      detail: paid ? '매매·분양 등 유상거래 (부담부증여 제외)' : '상속·증여·부담부증여는 감면 대상이 아님'
    });
    checks.push({
      label: '본인 거주 목적 · 3년 내 처분·임대 없음',
      pass: reside3,
      detail: reside3 ? '취득일부터 3년 이내 매각·증여·임대하지 않음' : '3년 이내 매각·증여·임대 시 감면액 추징'
    });
    checks.push({
      label: isOfficetel ? '주거용 오피스텔 포함 (2027.1.1. 시행 예정)' : '주택 대상',
      pass: true,
      detail: isOfficetel
        ? '주택법 제2조 제4호 오피스텔 — 지방세특례제한법 일부개정(법률 제22178호, 2026-12-31 공포·2027-01-01 시행)'
        : '지방세법 제11조제1항제8호 주택'
    });
    checks.push({
      label: '40세 미만 300만 원 한도 (2027.1.1. 시행 예정)',
      pass: true,
      detail: under40 ? '만 40세 미만 취득 — 300만 원 한도 적용' : '만 40세 이상 — 기본 한도 적용'
    });
    checks.push({
      label: '2028년 12월 31일까지 취득',
      pass: true,
      detail: '2027.1.1. 이후 취득분부터 개정 적용(법률 제22178호, 2026-12-31 공포)'
    });
    checks.push({
      label: '감면 한도',
      pass: eligible,
      detail: comma(limit) + '원 (' + limitBasis + (isOfficetel ? ' · 오피스텔' : '') + ')'
    });

    var verdict, verdictKey;
    if (!valid) {
      verdict = '입력 대기';
      verdictKey = 'none';
    } else if (eligible) {
      verdict = '생애최초 감면 대상';
      verdictKey = 'safe';
    } else {
      verdict = '감면 대상 아님';
      verdictKey = 'over';
    }

    if (!valid) {
      warnings.push('취득가액을 입력하면 생애최초 취득세 감면 요건과 감면액을 계산합니다.');
    } else if (!eligible) {
      var miss = [];
      if (!priceOk) miss.push('취득당시가액 12억 원 초과');
      if (!noHouse) miss.push('본인·배우자 무주택 아님');
      if (!adult) miss.push('성인·대한민국 국민 아님');
      if (!paid) miss.push('유상취득 아님');
      if (!reside3) miss.push('3년 내 처분·임대 계획');
      warnings.push('생애최초 취득세 감면 요건(' + miss.join(', ') + ')을 충족하지 못해 감면 없이 표준세율로 계산했습니다.');
    } else if (acq.relief > 0 && acq.relief === limit && acq.acquisitionTax > limit) {
      warnings.push('산출 취득세가 감면 한도(' + comma(limit) + '원)를 넘어 한도만큼만 감면했습니다.');
    } else if (acq.relief > 0 && acq.acquisitionTax <= limit) {
      warnings.push('산출 취득세가 감면 한도보다 작아 취득세 전액(' + comma(acq.relief) + '원)을 감면했습니다.');
    }
    if (isOfficetel && eligible) {
      warnings.push('오피스텔은 주택이 아니어서 취득세 4%·지방교육세 0.4%·농어촌특별세 0.2%가 적용되고, 감면받은 세액의 20%(' + comma(acq.ruralReliefTax) + '원)가 농어촌특별세로 다시 부과됩니다. 지방교육세는 감면 비율만큼 함께 감면했습니다(지자체 고지 방식에 따라 원 단위 차이 가능).');
    }
    if (isOfficetel && valid) {
      warnings.push('오피스텔 생애최초 감면은 2026-12-29 국회 본회의를 통과한 개정(법률 제22178호, 2026-12-31 공포)으로 2027년 1월 1일 이후 취득분부터 적용됩니다. 2026년 12월 31일까지 취득분은 종전 기준(주택만 대상)입니다.');
    }
    if (under40 && valid) {
      warnings.push('40세 미만 300만 원 한도는 2026-12-29 국회 본회의를 통과한 개정(법률 제22178호, 2026-12-31 공포)으로 2027년 1월 1일 이후 취득분부터 적용됩니다(취득일 현재 만 40세 미만).');
    }
    if (disposedSmall && valid && eligible) {
      warnings.push('소형 주택등 처분 특례(제3항 제7호)는 전용 40㎡ 이하·시가표준액 2억 원(수도권 4억 원) 이하 주택등(아파트 제외)을 1채 처분한 경우에만 적용되며, 둘 이상 처분하면 해당되지 않습니다.');
    }
    if (eligible && !isOfficetel && areaOver85) {
      warnings.push('전용 85㎡를 넘는 주택은 감면받은 세액의 20%(' + comma(acq.ruralTax - acq.ruralTaxBase) + '원)가 농어촌특별세로 다시 부과됩니다.');
    }

    return {
      valid: valid,
      price: price,
      priceOk: priceOk,
      propertyType: propertyType,
      under40: under40,
      disposedSmall: disposedSmall,
      noHouse: noHouse,
      adult: adult,
      paid: paid,
      reside3: reside3,
      areaOver85: areaOver85,
      small: small,
      limit: limit,
      limitBasis: limitBasis,
      eligible: eligible,
      acq: acq,
      ratePct: acq.ratePct,
      acquisitionTax: acq.acquisitionTax,
      relief: acq.relief,
      taxAfterRelief: acq.taxAfterRelief,
      educationTax: acq.educationTax,
      ruralTax: acq.ruralTax,
      total: acq.total,
      checks: checks,
      verdict: verdict,
      verdictKey: verdictKey,
      warnings: warnings
    };
  }

  /**
   * 1세대 1주택 양도세 비과세 & 생애최초 취득세 감면 판정
   * @param {Object} input
   *   tab 'transfer' | 'first'
   *   양도세: salePrice, acquirePrice, holdYears, holdMonths, liveYears, liveMonths,
   *           caseKey('one'|'temp'|'multi'), sameHousehold, acquiredAdjusted,
   *           tempYears, tempBothAdjusted, tempGapOk
   *   취득세: price, areaOver85, small, noHouse, adult, paid, reside3,
   *           propertyType('house'|'officetel'), under40, disposedSmall
   */
  function housingTaxBenefitCalc(input) {
    input = input || {};
    var tab = String(input.tab) === 'first' ? 'first' : 'transfer';
    var transfer = housingTaxBenefitTransfer(input);
    var first = housingTaxBenefitFirst(input);
    return {
      tab: tab,
      transfer: transfer,
      first: first,
      valid: tab === 'first' ? first.valid : transfer.valid
    };
  }

  /* =========================================================
     15-4) 차량 할부 vs 리스 vs 장기렌트 총비용 비교 (car-finance.html)
     ---------------------------------------------------------
     [할부 구입]
       · 월 할부금 = 원리금균등: (차량가 − 선수금) × i ÷ (1 − (1+i)^−n)
         (i = 연 금리 ÷ 12 ÷ 100, n = 이용 개월)
       · 총 지출 = 선수금 + 월 할부금 × n + 취득세·등록비 + 보험료·자동차세 × n/12
       · 만기 자산가치 = 잔존가치(내 차)
       · 순비용 = 총 지출 − 만기 자산가치
     [리스]
       · 보증금은 만기에 반환 → 순비용 = 월 리스료 × n + 보험료·자동차세 × n/12
       · 총 지출(환급 전) = 보증금 + 월 리스료 × n + 보험료·자동차세 × n/12
       · 만기 차량 반환(자산가치 0) → 순비용 = 총 지출 − 보증금 반환
     [장기렌트]
       · 보증금 반환 → 순비용 = 월 렌트료 × n + 보험료·자동차세 × n/12
       · 만기 차량 반환(자산가치 0)
     · 월 실질 부담액 = 순비용 ÷ n
     · 사업자 모드: 업무용 승용차 감가상각비(상당액) 연 800만 원 한도
       - 할부: 차량가 ÷ 5년 정액
       - 리스: 월 리스료 × 12 (보험료·자동차세 제외)
       - 장기렌트: 월 렌트료 × 12 × 70%
       (운행기록 없으면 관련비용 연 1,500만 원 한도, 승용차 부가세 매입세액 불공제)
     ========================================================= */
  var CAR_FINANCE = {
    terms: [36, 48, 60],
    minTerm: 12,
    maxTerm: 84,
    maxRatePct: 30,
    businessDepYears: 5,
    businessDepLimit: 8000000,
    businessRelatedLimit: 15000000,
    rentDepRatioPct: 70
  };

  function carFinanceCalc(input) {
    input = input || {};
    var warnings = [];
    var price = won(nonNeg(input.price));
    var downPayment = won(nonNeg(input.downPayment));
    if (downPayment > price && price > 0) {
      warnings.push('선수금이 차량가보다 커 차량가에 맞춰 계산했습니다.');
      downPayment = price;
    }
    var deposit = won(nonNeg(input.deposit));
    var termRaw = Math.round(toNum(input.termMonths, 48));
    var termMonths = Math.max(CAR_FINANCE.minTerm, Math.min(CAR_FINANCE.maxTerm, termRaw));
    if (termRaw !== termMonths) {
      warnings.push('이용기간은 ' + CAR_FINANCE.minTerm + '~' + CAR_FINANCE.maxTerm + '개월 범위로 계산합니다. ' + termMonths + '개월을 적용했습니다.');
    }
    var rateRaw = nonNeg(input.ratePct);
    var ratePct = Math.min(rateRaw, CAR_FINANCE.maxRatePct);
    if (rateRaw > CAR_FINANCE.maxRatePct) {
      warnings.push('할부금리는 연 ' + CAR_FINANCE.maxRatePct + '%까지만 반영합니다.');
    }
    var leaseMonthly = won(nonNeg(input.leaseMonthly));
    var rentMonthly = won(nonNeg(input.rentMonthly));
    var insuranceAnnual = won(nonNeg(input.insuranceAnnual));
    var resaleValue = won(nonNeg(input.resaleValue));
    var acqTax = won(nonNeg(input.acqTax));
    var userType = String(input.userType) === 'business' ? 'business' : 'personal';
    var businessMode = userType === 'business';
    var insuranceTotal = won(insuranceAnnual * termMonths / 12);

    /* --- 할부 구입 --- */
    var loanPrincipal = Math.max(0, price - downPayment);
    var monthlyRate = ratePct / 100 / 12;
    var installmentMonthly = 0;
    if (loanPrincipal > 0 && termMonths > 0) {
      if (monthlyRate > 0) {
        installmentMonthly = won(loanPrincipal * monthlyRate / (1 - Math.pow(1 + monthlyRate, -termMonths)));
      } else {
        installmentMonthly = won(loanPrincipal / termMonths);
      }
    }
    var installmentTermPay = installmentMonthly * termMonths;
    var installmentInterest = Math.max(0, installmentTermPay - loanPrincipal);
    var installmentOutflow = downPayment + installmentTermPay + acqTax + insuranceTotal;
    var installmentAsset = resaleValue;
    var installmentNet = installmentOutflow - installmentAsset;
    var installmentBurden = termMonths > 0 ? won(installmentNet / termMonths) : 0;

    /* --- 리스 --- */
    var leaseTermPay = leaseMonthly * termMonths;
    var leaseOutflow = deposit + leaseTermPay + insuranceTotal;
    var leaseNet = leaseOutflow - deposit;
    var leaseBurden = termMonths > 0 ? won(leaseNet / termMonths) : 0;

    /* --- 장기렌트 --- */
    var rentTermPay = rentMonthly * termMonths;
    var rentOutflow = deposit + rentTermPay + insuranceTotal;
    var rentNet = rentOutflow - deposit;
    var rentBurden = termMonths > 0 ? won(rentNet / termMonths) : 0;

    var methods = [
      {
        key: 'installment',
        label: '할부 구입',
        shortLabel: '할부',
        monthlyPayment: installmentMonthly,
        upfront: downPayment,
        upfrontLabel: '선수금',
        termPayment: installmentTermPay,
        acqTax: acqTax,
        paymentTotal: downPayment + installmentTermPay + acqTax,
        insuranceTotal: insuranceTotal,
        totalOutflow: installmentOutflow,
        refundAsset: installmentAsset,
        assetValue: installmentAsset,
        depositRefund: 0,
        netCost: installmentNet,
        monthlyBurden: installmentBurden,
        interest: installmentInterest,
        loanPrincipal: loanPrincipal
      },
      {
        key: 'lease',
        label: '리스',
        shortLabel: '리스',
        monthlyPayment: leaseMonthly,
        upfront: deposit,
        upfrontLabel: '보증금',
        termPayment: leaseTermPay,
        acqTax: 0,
        paymentTotal: deposit + leaseTermPay,
        insuranceTotal: insuranceTotal,
        totalOutflow: leaseOutflow,
        refundAsset: deposit,
        assetValue: 0,
        depositRefund: deposit,
        netCost: leaseNet,
        monthlyBurden: leaseBurden,
        interest: 0,
        loanPrincipal: 0
      },
      {
        key: 'rent',
        label: '장기렌트',
        shortLabel: '렌트',
        monthlyPayment: rentMonthly,
        upfront: deposit,
        upfrontLabel: '보증금',
        termPayment: rentTermPay,
        acqTax: 0,
        paymentTotal: deposit + rentTermPay,
        insuranceTotal: insuranceTotal,
        totalOutflow: rentOutflow,
        refundAsset: deposit,
        assetValue: 0,
        depositRefund: deposit,
        netCost: rentNet,
        monthlyBurden: rentBurden,
        interest: 0,
        loanPrincipal: 0
      }
    ];

    /* 순위: 순비용이 작을수록 유리 (같으면 할부→리스→렌트 순) */
    var best = methods[0];
    var worst = methods[0];
    for (var i = 1; i < methods.length; i++) {
      if (methods[i].netCost < best.netCost) best = methods[i];
      if (methods[i].netCost > worst.netCost) worst = methods[i];
    }
    var order = methods.slice().sort(function (a, b) { return a.netCost - b.netCost; });
    for (var r = 0; r < order.length; r++) {
      order[r].rank = r + 1;
      order[r].diffFromBest = order[r].netCost - best.netCost;
      order[r].isBest = (order[r].key === best.key);
    }

    /* --- 사업자 경비 인정 참고 (업무사용 100%·운행기록 작성 가정) --- */
    var business = null;
    if (businessMode) {
      var years = termMonths / 12;
      var depBase = {
        installment: won(price / CAR_FINANCE.businessDepYears),
        lease: won(leaseMonthly * 12),
        rent: won(rentMonthly * 12 * CAR_FINANCE.rentDepRatioPct / 100)
      };
      var depBasisLabel = {
        installment: '차량가 ÷ 5년',
        lease: '월 리스료 × 12',
        rent: '월 렌트료 × 12 × 70%'
      };
      var bRows = [];
      for (var j = 0; j < methods.length; j++) {
        var m = methods[j];
        var base = depBase[m.key];
        var recognized = Math.min(base, CAR_FINANCE.businessDepLimit);
        var carry = Math.max(0, base - CAR_FINANCE.businessDepLimit);
        bRows.push({
          key: m.key,
          label: m.label,
          depBase: base,
          depBasisLabel: depBasisLabel[m.key],
          depRecognized: recognized,
          depCarry: carry,
          depCapped: carry > 0,
          related: insuranceAnnual,
          annualRecognized: recognized + insuranceAnnual,
          periodRecognized: won((recognized + insuranceAnnual) * years)
        });
      }
      business = {
        userType: 'business',
        depLimit: CAR_FINANCE.businessDepLimit,
        relatedLimit: CAR_FINANCE.businessRelatedLimit,
        rows: bRows
      };
      warnings.push('사업자 모드: 업무용 승용차 감가상각비(리스·렌트는 감가상각비 상당액)는 연 800만 원 한도로 업무사용분만 경비로 인정되고, 초과분은 다음 해로 이월됩니다.');
      warnings.push('운행기록부를 작성하지 않으면 업무용 승용차 관련비용은 연 1,500만 원까지만 업무사용으로 인정됩니다. 업무전용자동차보험 가입 여부도 확인하세요.');
      warnings.push('일반 승용차(개별소비세 과세 차량)는 구입·임차·유지에 대한 부가가치세 매입세액을 공제받지 못합니다.');
    }

    var valid = price > 0;
    if (!valid) {
      warnings.push('차량가를 입력하면 할부·리스·장기렌트 세 방식의 총 지출과 만기 자산가치를 뺀 순비용을 비교합니다.');
    }
    if (valid && leaseMonthly <= 0) {
      warnings.push('리스 월 납입금이 0원이라 리스가 가장 저렴한 것처럼 계산됩니다. 실제 견적의 월 납입금을 입력하세요.');
    }
    if (valid && rentMonthly <= 0) {
      warnings.push('장기렌트 월 납입금이 0원이라 장기렌트가 가장 저렴한 것처럼 계산됩니다. 실제 견적의 월 납입금을 입력하세요.');
    }
    if (valid && resaleValue > price) {
      warnings.push('잔존가치가 차량가보다 큽니다. 만기 시 시세를 다시 확인하세요.');
    }
    var verdict, verdictKey;
    if (!valid) {
      verdict = '입력 대기';
      verdictKey = 'none';
    } else {
      verdict = best.shortLabel + '가 가장 유리';
      verdictKey = 'safe';
    }

    return {
      valid: valid,
      termMonths: termMonths,
      userType: businessMode ? 'business' : 'personal',
      businessMode: businessMode,
      price: price,
      downPayment: downPayment,
      deposit: deposit,
      ratePct: ratePct,
      leaseMonthly: leaseMonthly,
      rentMonthly: rentMonthly,
      insuranceAnnual: insuranceAnnual,
      insuranceTotal: insuranceTotal,
      resaleValue: resaleValue,
      acqTax: acqTax,
      loanPrincipal: loanPrincipal,
      installmentMonthly: installmentMonthly,
      installmentInterest: installmentInterest,
      methods: methods,
      ranked: order,
      bestKey: best.key,
      bestLabel: best.label,
      bestNetCost: best.netCost,
      bestMonthlyBurden: best.monthlyBurden,
      worstKey: worst.key,
      worstLabel: worst.label,
      worstNetCost: worst.netCost,
      gap: worst.netCost - best.netCost,
      gapPct: best.netCost > 0 ? (worst.netCost - best.netCost) / best.netCost * 100 : 0,
      business: business,
      verdict: verdict,
      verdictKey: verdictKey,
      warnings: warnings
    };
  }

  /* =========================================================
     15-5) 중소기업 취업자 소득세 감면 (sme-tax-reduction.html)
     ---------------------------------------------------------
     조세특례제한법 제30조 · 같은 법 시행령 제27조 (2026년 귀속)
       · 청년(근로계약 체결일 현재 만 15~34세): 5년간 산출세액의 90%
         — 병역 복무기간은 최대 6년(72개월)까지 나이에서 차감
           (현역병·사회복무요원·현역 장교·준사관·부사관만.
            전문연구요원·산업기능요원은 차감하지 않음)
       · 60세 이상·장애인 등·경력단절 근로자: 3년간 산출세액의 70%
       · 과세기간별 한도 200만 원
       · 감면기간은 최초 감면 취업일부터 5년(3년)이 되는 날이 속하는 달까지
       · 산출세액은 총급여 − 근로소득공제 − 인적공제(1인 150만) −
         4대보험료(국민연금·건강보험·장기요양·고용보험 근로자 부담)
         → 기본세율 6~45%로 추정
       · 감면 시 근로소득세액공제 = 감면 전 공제액 × (1 − 감면세액 ÷ 산출세액)
         (시행령 제27조 제9항) → 실제 결정세액 감소는 감면세액보다 작을 수 있음
       · 지방소득세는 감면 후 소득세의 10% → 실제 감소분의 10%도 함께 줄어듦
       · 경정청구: 법정신고기한이 지난 후 5년 이내 (국세기본법 제45조의2)
     ========================================================= */
  var SME_TAX = {
    annualLimit: 2000000,
    militaryCapMonths: 72,
    youthMinAge: 15,
    youthMaxAge: 34,
    seniorMinAge: 60,
    missedMaxYears: 5,
    types: {
      youth: { key: 'youth', label: '청년', longLabel: '청년 (만 15~34세)', ratePct: 90, years: 5 },
      senior: { key: 'senior', label: '60세 이상', longLabel: '60세 이상', ratePct: 70, years: 3 },
      disabled: { key: 'disabled', label: '장애인 등', longLabel: '장애인 등', ratePct: 70, years: 3 },
      career: { key: 'career', label: '경력단절 근로자', longLabel: '경력단절 근로자', ratePct: 70, years: 3 }
    }
  };

  function smeTypeOf(key) {
    return SME_TAX.types[key] || SME_TAX.types.youth;
  }

  /** 한 가지 감면율·기간에 대해 연간/기간 감면세액과 실제 절감액(근로소득세액공제 재계산 반영)을 계산 */
  function smeReductionFor(calculatedTax, gross, ratePct, years) {
    var rawAnnual = calculatedTax * ratePct / 100;
    var rawAnnualWon = Math.floor(rawAnnual);
    var annualReduction = calculatedTax > 0 ? Math.min(rawAnnualWon, SME_TAX.annualLimit, calculatedTax) : 0;
    var capped = calculatedTax > 0 && rawAnnual > SME_TAX.annualLimit;
    var wageCreditBefore = calculatedTax > 0 ? wageTaxCredit(calculatedTax, gross) : 0;
    var remainingRatio = calculatedTax > 0 ? (calculatedTax - annualReduction) / calculatedTax : 0;
    var wageCreditAfter = calculatedTax > 0 ? Math.floor(wageCreditBefore * remainingRatio + 1e-9) : 0;
    var creditLoss = wageCreditBefore - wageCreditAfter;
    var netIncomeReduction = Math.max(0, annualReduction - creditLoss);
    var localReduction = Math.floor(netIncomeReduction * 0.1);
    var annualNetSaving = netIncomeReduction + localReduction;
    return {
      ratePct: ratePct,
      years: years,
      rawAnnual: rawAnnualWon,
      annualReduction: annualReduction,
      capped: capped,
      totalReduction: annualReduction * years,
      wageCreditBefore: wageCreditBefore,
      wageCreditAfter: wageCreditAfter,
      wageCreditLost: creditLoss,
      netIncomeReduction: netIncomeReduction,
      localReduction: localReduction,
      annualNetSaving: annualNetSaving,
      totalNetSaving: annualNetSaving * years
    };
  }

  function smeTaxReductionCalc(input) {
    input = input || {};
    var warnings = [];
    var gross = won(nonNeg(input.salary));
    var depsRaw = Math.round(toNum(input.dependents, 1));
    var dependents = Math.max(1, Math.min(PAYROLL.maxDependents, depsRaw));
    if (depsRaw !== dependents) {
      warnings.push('부양가족 수(본인 포함)는 1~' + PAYROLL.maxDependents + '명 범위로 계산합니다. ' + dependents + '명을 적용했습니다.');
    }

    var typeKey = String(input.typeKey || 'youth');
    if (!SME_TAX.types[typeKey]) typeKey = 'youth';
    var type = smeTypeOf(typeKey);

    var ageRaw = nonNeg(input.age);
    var milRaw = Math.max(0, Math.round(toNum(input.militaryMonths, 0)));
    var milCountable = (input.militaryCountable === undefined) ? true : !!input.militaryCountable;
    var milCapped = milCountable && milRaw > SME_TAX.militaryCapMonths;
    var milDeduct = milCountable ? Math.min(milRaw, SME_TAX.militaryCapMonths) : 0;
    var ageMonths = Math.round(ageRaw * 12);
    var adjustedMonths = Math.max(0, ageMonths - milDeduct);
    var adjustedYears = Math.floor(adjustedMonths / 12);
    var adjustedRemMonths = adjustedMonths % 12;

    var youthEligible = adjustedMonths >= SME_TAX.youthMinAge * 12 && adjustedMonths < (SME_TAX.youthMaxAge + 1) * 12;
    var seniorEligible = ageRaw >= SME_TAX.seniorMinAge;
    var typeEligible;
    if (typeKey === 'youth') typeEligible = youthEligible;
    else if (typeKey === 'senior') typeEligible = seniorEligible;
    else typeEligible = true; /* 장애인·경력단절은 유형 선택 시 요건 충족으로 보고, 확인 안내를 출력 */

    /* --- 산출세액 추정: 총급여 → 근로소득공제 → 인적공제·4대보험료 공제 → 과세표준 → 기본세율 --- */
    var earnedDeduction = gross > 0 ? earnedIncomeDeduction(gross) : 0;
    var earnedIncome = Math.max(0, gross - earnedDeduction);
    var basicDeduction = gross > 0 ? Math.min(earnedIncome, dependents * PAYROLL.basicDeductionPerPerson) : 0;

    var pensionAnnual = 0, healthAnnual = 0, ltcAnnual = 0, employmentAnnual = 0, insuranceDeduction = 0;
    if (gross > 0) {
      var monthlyGross = gross / 12;
      var pBase = pensionBase(monthlyGross);
      var pensionMonthly = floorTo(pBase * PAYROLL.pension.employeeRate, 10);
      var healthMonthly = floorTo(monthlyGross * PAYROLL.health.employeeRate, 10);
      if (healthMonthly > PAYROLL.health.maxPremium) healthMonthly = PAYROLL.health.maxPremium;
      if (healthMonthly < PAYROLL.health.minPremium) healthMonthly = PAYROLL.health.minPremium;
      var ltcMonthly = floorTo(healthMonthly * PAYROLL.ltc.ratioOfHealth, 10);
      var empMonthly = floorTo(monthlyGross * PAYROLL.employment.employeeRate, 10);
      pensionAnnual = pensionMonthly * 12;
      healthAnnual = healthMonthly * 12;
      ltcAnnual = ltcMonthly * 12;
      employmentAnnual = empMonthly * 12;
      insuranceDeduction = pensionAnnual + healthAnnual + ltcAnnual + employmentAnnual;
      if (basicDeduction + insuranceDeduction > earnedIncome) {
        insuranceDeduction = Math.max(0, earnedIncome - basicDeduction);
      }
    }
    var taxBase = Math.max(0, earnedIncome - basicDeduction - insuranceDeduction);
    var bracket = incomeTaxOf(taxBase);
    var calculatedTax = gross > 0 ? bracket.tax : 0;

    var eligible = gross > 0 && typeEligible;
    var main = smeReductionFor(calculatedTax, gross, type.ratePct, type.years);
    var annualReduction = eligible ? main.annualReduction : 0;
    var totalReduction = eligible ? main.totalReduction : 0;
    var netIncomeReduction = eligible ? main.netIncomeReduction : 0;
    var localReduction = eligible ? main.localReduction : 0;
    var annualNetSaving = eligible ? main.annualNetSaving : 0;
    var totalNetSaving = eligible ? main.totalNetSaving : 0;
    var wageCreditBefore = main.wageCreditBefore;
    var wageCreditAfter = eligible ? main.wageCreditAfter : wageCreditBefore;
    var wageCreditLost = wageCreditBefore - wageCreditAfter;
    var determinedBefore = Math.max(0, calculatedTax - wageCreditBefore);
    var determinedAfter = Math.max(0, calculatedTax - annualReduction - wageCreditAfter);

    /* --- 올해 감면 유형별 비교 --- */
    var youthMain = smeReductionFor(calculatedTax, gross, SME_TAX.types.youth.ratePct, SME_TAX.types.youth.years);
    var otherMain = smeReductionFor(calculatedTax, gross, SME_TAX.types.senior.ratePct, SME_TAX.types.senior.years);
    var typeOptions = [
      {
        key: 'youth',
        label: '청년 (만 15~34세)',
        ratePct: SME_TAX.types.youth.ratePct,
        years: SME_TAX.types.youth.years,
        annualReduction: youthMain.annualReduction,
        totalReduction: youthMain.totalReduction,
        annualNetSaving: youthMain.annualNetSaving,
        totalNetSaving: youthMain.totalNetSaving,
        capped: youthMain.capped,
        highlighted: typeKey === 'youth'
      },
      {
        key: 'other',
        label: '60세 이상·장애인 등·경력단절',
        ratePct: SME_TAX.types.senior.ratePct,
        years: SME_TAX.types.senior.years,
        annualReduction: otherMain.annualReduction,
        totalReduction: otherMain.totalReduction,
        annualNetSaving: otherMain.annualNetSaving,
        totalNetSaving: otherMain.totalNetSaving,
        capped: otherMain.capped,
        highlighted: typeKey !== 'youth'
      }
    ];

    /* --- 감면 놓친 과거 연도(경정청구 대상) --- */
    var missedRaw = Math.round(nonNeg(input.missedYears));
    var missedMax = Math.min(type.years, SME_TAX.missedMaxYears);
    var missedYears = Math.max(0, Math.min(missedMax, missedRaw));
    if (missedRaw !== missedYears) {
      warnings.push('놓친 연도는 감면기간과 경정청구 기한(5년) 안에서 ' + missedMax + '년까지 계산합니다. ' + missedYears + '년을 적용했습니다.');
    }
    var refundIncome = eligible ? netIncomeReduction * missedYears : 0;
    var refundLocal = eligible ? localReduction * missedYears : 0;
    var refundTotal = eligible ? annualNetSaving * missedYears : 0;

    /* --- 연차별 표 (같은 총급여가 매년 반복된다고 가정) --- */
    var yearly = [];
    if (gross > 0 && eligible) {
      for (var y = 1; y <= type.years; y++) {
        yearly.push({
          year: y,
          calculatedTax: calculatedTax,
          annualReduction: annualReduction,
          capped: main.capped,
          wageCreditBefore: wageCreditBefore,
          wageCreditAfter: wageCreditAfter,
          wageCreditLost: wageCreditLost,
          netIncomeReduction: netIncomeReduction,
          localReduction: localReduction,
          annualNetSaving: annualNetSaving,
          cumulativeNetSaving: annualNetSaving * y,
          cumulativeReduction: annualReduction * y
        });
      }
    }

    /* --- 배지 --- */
    var verdict, verdictKey;
    if (gross <= 0) {
      verdict = '입력 대기';
      verdictKey = 'none';
    } else if (!typeEligible) {
      verdict = typeKey === 'youth' ? '청년 요건 미달' : '60세 미만 · 요건 미달';
      verdictKey = 'warn';
    } else if (calculatedTax <= 0) {
      verdict = '산출세액 없음';
      verdictKey = 'warn';
    } else if (main.capped) {
      verdict = type.label + ' ' + type.ratePct + '% · 200만 원 한도';
      verdictKey = 'over';
    } else {
      verdict = type.label + ' ' + type.ratePct + '% · ' + type.years + '년 대상';
      verdictKey = 'safe';
    }

    /* --- 안내 문구 --- */
    if (gross <= 0) {
      warnings.push('총급여를 입력하면 산출세액을 추정해 연간·기간 감면 예상액을 계산합니다.');
    }
    if (gross > 0 && typeKey === 'youth' && !youthEligible) {
      if (!milCountable && milRaw > 0) {
        warnings.push('전문연구요원·산업기능요원 등 병역대체 복무기간은 청년 나이에서 차감하지 않습니다. 계약일 만 ' + ageRaw + '세로 청년 요건(만 15~34세)에 해당하지 않습니다.');
      } else if (adjustedMonths < SME_TAX.youthMinAge * 12) {
        warnings.push('병역 반영 나이 ' + adjustedYears + '세로 청년 최소 연령(만 15세)에 해당하지 않습니다.');
      } else {
        warnings.push('병역 반영 나이 ' + adjustedYears + '세' + (adjustedRemMonths > 0 ? ' ' + adjustedRemMonths + '개월' : '') + '로 청년 요건(만 15~34세)에 해당하지 않습니다.' + (milCapped ? ' 병역 복무기간은 최대 6년(72개월)까지만 차감합니다.' : ''));
      }
    }
    if (gross > 0 && typeKey === 'senior' && !seniorEligible) {
      warnings.push('근로계약 체결일 현재 만 60세 이상이어야 60세 이상 감면 대상입니다. 입력 나이 만 ' + ageRaw + '세.');
    }
    if (gross > 0 && eligible && calculatedTax <= 0) {
      warnings.push('산출세액이 0원이면 감면할 세금이 없어 감면액도 0원입니다.');
    }
    if (gross > 0 && eligible && main.capped) {
      warnings.push('연간 감면 한도 200만 원에 걸렸습니다. 산출세액의 ' + type.ratePct + '%는 ' + comma(main.rawAnnual) + '원이지만 200만 원까지만 감면됩니다.');
    }
    if (gross > 0 && eligible && main.wageCreditLost > 0) {
      warnings.push('감면을 적용하면 근로소득세액공제가 공제액 × (1 − 감면세액 ÷ 산출세액)로 다시 계산되어 ' + comma(main.wageCreditLost) + '원 줄어듭니다. 그래서 실제 결정세액 감소는 감면세액보다 작습니다.');
    }
    if (gross > 0 && eligible && milCapped && typeKey === 'youth') {
      warnings.push('병역 복무기간은 최대 6년(72개월)까지만 나이에서 차감했습니다.');
    }
    if (gross > 0 && typeKey === 'disabled') {
      warnings.push('장애인은 장애인복지법상 장애인, 국가유공 상이자, 5·18민주화운동부상자, 고엽제후유의증 장애등급 판정자 등이 해당합니다.');
    }
    if (gross > 0 && typeKey === 'career') {
      warnings.push('경력단절 근로자는 같은 기업에서 1년 이상 근무 후 결혼·임신·출산·육아·자녀교육·가족돌봄으로 퇴직하고, 퇴직일부터 2년 이상 15년 미만 지난 뒤 동종업종 중소기업에 취업한 사람입니다(2025.3.14. 이후 남성도 포함).');
    }
    return {
      valid: gross > 0,
      salary: gross,
      dependents: dependents,
      typeKey: type.key,
      typeLabel: type.label,
      typeLongLabel: type.longLabel,
      ratePct: type.ratePct,
      years: type.years,
      annualLimit: SME_TAX.annualLimit,
      ageInput: ageRaw,
      militaryMonths: milRaw,
      militaryCountable: milCountable,
      militaryDeductMonths: milDeduct,
      militaryCapped: milCapped,
      adjustedMonths: adjustedMonths,
      adjustedYears: adjustedYears,
      adjustedRemMonths: adjustedRemMonths,
      adjustedAgeText: adjustedYears + '세' + (adjustedRemMonths > 0 ? ' ' + adjustedRemMonths + '개월' : ''),
      youthEligible: youthEligible,
      seniorEligible: seniorEligible,
      typeEligible: typeEligible,
      eligible: eligible,
      earnedDeduction: earnedDeduction,
      earnedIncome: earnedIncome,
      basicDeduction: basicDeduction,
      pensionDeduction: pensionAnnual,
      healthDeduction: healthAnnual,
      ltcDeduction: ltcAnnual,
      employmentDeduction: employmentAnnual,
      insuranceDeduction: insuranceDeduction,
      taxBase: taxBase,
      taxRatePct: bracket.ratePct,
      taxDeduction: bracket.deduction,
      calculatedTax: calculatedTax,
      rawAnnualReduction: eligible ? main.rawAnnual : 0,
      annualReduction: annualReduction,
      capped: eligible && main.capped,
      totalReduction: totalReduction,
      wageCreditBefore: wageCreditBefore,
      wageCreditAfter: wageCreditAfter,
      wageCreditLost: wageCreditLost,
      determinedBefore: determinedBefore,
      determinedAfter: determinedAfter,
      netIncomeReduction: netIncomeReduction,
      localReduction: localReduction,
      annualNetSaving: annualNetSaving,
      totalNetSaving: totalNetSaving,
      missedYears: missedYears,
      refundIncome: refundIncome,
      refundLocal: refundLocal,
      refundTotal: refundTotal,
      yearly: yearly,
      typeOptions: typeOptions,
      verdict: verdict,
      verdictKey: verdictKey,
      warnings: warnings
    };
  }

  /* =========================================================
     15-6) 퇴직연금 DB형 vs DC형 vs IRP 비교 (retirement-pension.html)
     ---------------------------------------------------------
     [공통]
       · n = 근속 예정 연수(총 재직기간), 현재 연봉(월급 × 12)
       · 임금상승률 g: 1년차 연봉 = 현재 연봉, t년차 연봉 = 현재 연봉 × (1+g)^(t−1)
     [DB형]
       · 퇴직 직전 월급 = 현재 월급 × (1+g)^(n−1)
       · DB 퇴직금 = 퇴직 직전 월급 × n (1년당 1개월분, 퇴직 전 3개월 평균임금 단순화)
     [DC형]
       · 매년 연간 임금총액의 1/12을 부담금으로 적립(근로자퇴직급여 보장법 제20조)
       · t년차 부담금 = 연봉_t ÷ 12, 연초 납입 후 (n−t+1)년 동안 (1+r) 복리
       · DC 퇴직금(r) = Σ 부담금_t × (1+r)^(n−t+1)
       · 손익분기 수익률 r*: DC(r*) = DB (0~50% 구간 이분법)
     [퇴직소득세] 소득세법 제48조·제55조
       · 근속연수공제 → 환산급여 = (퇴직소득 − 근속연수공제) × 12 ÷ n
       · 환산급여공제 → 과세표준 × 기본세율 = 환산산출세액
       · 퇴직소득세 = 환산산출세액 × n ÷ 12, 지방소득세 10%
     [연금 수령 감면] 소득세법 제129조·시행령(2026. 1. 1. 시행)
       · 이연퇴직소득을 IRP에서 연금으로 수령할 때 실제 연금수령연차
         1~10년차 30%, 11~20년차 40%, 21년차 이상 50% 감면(퇴직소득세 기준)
     [IRP]
       · DC 퇴직금을 IRP로 이체해 연금 수령 + 매년 개인 추가납입(연 900만 원까지 세액공제)
       · 추가납입 적립액 = Σ 추가납입 × (1+r)^(n−t+1)
       · 세액공제 = 연금계좌 세액공제(총급여 5,500만 원 이하 16.5%, 초과 13.2%) × n년
       · 추가납입·운용수익 연금 수령 시 연금소득세: 55~69세 5.5%, 70~79세 4.4%, 80세 이상 3.3%
     ========================================================= */
  var RETIREMENT_PENSION = {
    minYears: 1,
    maxYears: 40,
    maxWageGrowthPct: 20,
    maxReturnPct: 20,
    payoutAgeMin: 55,
    payoutAgeMax: 90,
    payoutYearsMin: 1,
    payoutYearsMax: 40,
    irpExtraMax: 18000000,
    breakevenMaxPct: 50,
    reductionTiers: [
      { maxYear: 10, pct: 30, label: '연금수령 1~10년차 · 30% 감면' },
      { maxYear: 20, pct: 40, label: '연금수령 11~20년차 · 40% 감면' },
      { maxYear: 9999, pct: 50, label: '연금수령 21년차 이상 · 50% 감면' }
    ]
  };

  function retirementPensionReductionOf(payoutYears) {
    var y = Math.max(1, Math.round(toNum(payoutYears, 10)));
    for (var i = 0; i < RETIREMENT_PENSION.reductionTiers.length; i++) {
      if (y <= RETIREMENT_PENSION.reductionTiers[i].maxYear) return RETIREMENT_PENSION.reductionTiers[i];
    }
    return RETIREMENT_PENSION.reductionTiers[RETIREMENT_PENSION.reductionTiers.length - 1];
  }

  /** 퇴직소득세 (근속연수공제·환산급여공제·기본세율) — 퇴직금과 근속연수만으로 계산 */
  function retireIncomeTaxOf(amount, years) {
    var amt = won(nonNeg(amount));
    var n = Math.max(1, Math.round(toNum(years, 1)));
    var svcDed = serviceDeduction(n);
    var taxableRetire = Math.max(0, amt - svcDed);
    var converted = taxableRetire * 12 / n;
    var convDed = Math.min(converted, convertedSalaryDeduction(converted));
    var taxBase = Math.max(0, converted - convDed);
    var bracket = incomeTaxBracketOf(taxBase);
    var convertedTax = Math.max(0, taxBase * bracket.rate - bracket.deduction);
    var incomeTax = won(convertedTax * n / 12);
    var localTax = won(incomeTax * 0.1);
    var totalTax = incomeTax + localTax;
    return {
      amount: amt,
      years: n,
      serviceDeduction: svcDed,
      taxableRetire: taxableRetire,
      convertedSalary: converted,
      convertedDeduction: convDed,
      taxBase: taxBase,
      ratePct: bracket.rate * 100,
      progressiveDeduction: bracket.deduction,
      convertedTax: convertedTax,
      incomeTax: incomeTax,
      localTax: localTax,
      totalTax: totalTax,
      net: Math.max(0, amt - totalTax),
      effectiveRatePct: amt > 0 ? Math.round(totalTax / amt * 10000) / 100 : 0
    };
  }

  function retirementPensionCalc(input) {
    input = input || {};
    var warnings = [];
    var P = RETIREMENT_PENSION;
    var payMode = String(input.payMode) === 'monthly' ? 'monthly' : 'annual';
    var pay = won(nonNeg(input.pay));
    var annualSalary = payMode === 'monthly' ? pay * 12 : pay;
    var monthlySalary = annualSalary / 12;

    var yearsRaw = Math.round(toNum(input.years, 20));
    var years = Math.max(P.minYears, Math.min(P.maxYears, yearsRaw));
    if (yearsRaw !== years) {
      warnings.push('근속 예정 연수는 ' + P.minYears + '~' + P.maxYears + '년 범위로 계산합니다. ' + years + '년을 적용했습니다.');
    }
    var growthRaw = nonNeg(input.wageGrowthPct);
    var growthPct = Math.min(growthRaw, P.maxWageGrowthPct);
    if (growthRaw > P.maxWageGrowthPct) warnings.push('임금상승률은 연 ' + P.maxWageGrowthPct + '%까지만 반영합니다.');
    var returnRaw = nonNeg(input.returnPct);
    var returnPct = Math.min(returnRaw, P.maxReturnPct);
    if (returnRaw > P.maxReturnPct) warnings.push('운용수익률은 연 ' + P.maxReturnPct + '%까지만 반영합니다.');

    var payoutAgeRaw = Math.round(toNum(input.payoutAge, 60));
    var payoutAge = Math.max(P.payoutAgeMin, Math.min(P.payoutAgeMax, payoutAgeRaw));
    if (payoutAgeRaw !== payoutAge) {
      warnings.push('연금 수령 시작 나이는 만 ' + P.payoutAgeMin + '~' + P.payoutAgeMax + '세 범위로 계산합니다.');
    }
    var payoutYearsRaw = Math.round(toNum(input.payoutYears, 10));
    var payoutYears = Math.max(P.payoutYearsMin, Math.min(P.payoutYearsMax, payoutYearsRaw));
    if (payoutYearsRaw !== payoutYears) {
      warnings.push('연금 수령 연차는 ' + P.payoutYearsMin + '~' + P.payoutYearsMax + '년차 범위로 계산합니다.');
    }
    var irpExtraRaw = won(nonNeg(input.irpExtra));
    var irpExtra = Math.min(irpExtraRaw, P.irpExtraMax);
    if (irpExtraRaw > P.irpExtraMax) {
      warnings.push('IRP 납입한도는 연 1,800만 원(세액공제는 연금저축 합산 900만 원)이라 연 1,800만 원까지만 반영합니다.');
    }

    var valid = annualSalary > 0;
    var g = growthPct / 100;
    var r = returnPct / 100;

    /* --- DB형 --- */
    var finalMonthly = monthlySalary * Math.pow(1 + g, years - 1);
    var dbLump = valid ? won(finalMonthly * years) : 0;

    /* --- DC형: t년차 부담금(연봉_t ÷ 12)을 연초에 넣고 (n−t+1)년 복리 --- */
    var dcPrincipalRaw = 0;
    var dcBalanceRaw = 0;
    var yearly = [];
    for (var t = 1; t <= years; t++) {
      var salaryT = annualSalary * Math.pow(1 + g, t - 1);
      var contribution = salaryT / 12;
      dcPrincipalRaw += contribution;
      dcBalanceRaw = (dcBalanceRaw + contribution) * (1 + r);
      yearly.push({
        year: t,
        salary: won(salaryT),
        contribution: won(contribution),
        balance: valid ? won(dcBalanceRaw) : 0
      });
    }
    var dcPrincipal = valid ? won(dcPrincipalRaw) : 0;
    var dcLump = valid ? won(dcBalanceRaw) : 0;
    var dcGain = dcLump - dcPrincipal;

    /* --- 손익분기 수익률 r*: DC(r*) = DB --- */
    function dcAt(rate) {
      var rr = rate / 100;
      var s = 0;
      for (var tt = 1; tt <= years; tt++) {
        s += (annualSalary * Math.pow(1 + g, tt - 1) / 12) * Math.pow(1 + rr, years - tt + 1);
      }
      return s;
    }
    var breakevenPct = null;
    var breakevenOverMax = false;
    if (valid) {
      if (dcAt(0) >= dbLump) {
        breakevenPct = 0;
      } else if (dcAt(P.breakevenMaxPct) < dbLump) {
        breakevenPct = null;
        breakevenOverMax = true;
      } else {
        var lo = 0, hi = P.breakevenMaxPct;
        for (var it = 0; it < 100; it++) {
          var mid = (lo + hi) / 2;
          if (dcAt(mid) >= dbLump) hi = mid; else lo = mid;
        }
        breakevenPct = Math.round(hi * 100) / 100;
      }
    }

    /* --- 퇴직소득세 + 연금 수령 감면 --- */
    var dbTax = retireIncomeTaxOf(dbLump, years);
    var dcTax = retireIncomeTaxOf(dcLump, years);
    var tier = retirementPensionReductionOf(payoutYears);
    function reducedTax(baseTax) {
      var income = won(baseTax.incomeTax * (1 - tier.pct / 100));
      var local = won(income * 0.1);
      var total = income + local;
      return {
        reductionPct: tier.pct,
        tierLabel: tier.label,
        incomeTax: income,
        localTax: local,
        totalTax: total,
        savedTax: baseTax.totalTax - total,
        net: Math.max(0, baseTax.amount - total)
      };
    }
    var dbPension = reducedTax(dbTax);
    var dcPension = reducedTax(dcTax);

    /* --- IRP: DC 퇴직금 이체 + 매년 개인 추가납입 --- */
    var extraBalanceRaw = 0;
    for (var e = 1; e <= years; e++) {
      extraBalanceRaw += irpExtra * Math.pow(1 + r, years - e + 1);
    }
    var irpExtraBalance = valid ? won(extraBalanceRaw) : 0;
    var credit = pensionCredit(0, irpExtra, annualSalary);
    var creditAnnual = credit.total;
    var creditTotal = valid ? creditAnnual * years : 0;
    var payoutTax = pensionPayoutTaxOf(payoutAge);
    var extraTax = valid ? won(irpExtraBalance * payoutTax.ratePct / 100) : 0;
    var irpTotal = dcLump + irpExtraBalance;
    var irpPensionTax = dcPension.totalTax + extraTax;
    var irpNet = Math.max(0, irpTotal - irpPensionTax);
    var irpNetWithCredit = irpNet + creditTotal;

    /* --- 비교 --- */
    var diff = dcLump - dbLump;
    var diffPct = dbLump > 0 ? Math.round(diff / dbLump * 10000) / 100 : 0;
    var diffNetLump = dcTax.net - dbTax.net;
    var diffNetPension = dcPension.net - dbPension.net;

    var verdict, verdictKey;
    if (!valid) {
      verdict = '입력 대기';
      verdictKey = 'none';
      warnings.push('현재 연봉(또는 월급)을 입력하면 DB형·DC형·IRP를 비교합니다.');
    } else if (diff > 0) {
      verdict = 'DC형 유리';
      verdictKey = 'dc';
    } else if (diff < 0) {
      verdict = 'DB형 유리';
      verdictKey = 'db';
    } else {
      verdict = '두 방식 동일';
      verdictKey = 'equal';
    }
    if (valid && breakevenOverMax) {
      warnings.push('운용수익률 ' + P.breakevenMaxPct + '% 이내에서는 DC형이 DB형을 넘지 못합니다. 임금상승률이 높거나 근속연수가 길수록 DB형이 유리합니다.');
    }

    return {
      valid: valid,
      warnings: warnings,
      payMode: payMode,
      pay: pay,
      annualSalary: annualSalary,
      monthlySalary: monthlySalary,
      years: years,
      wageGrowthPct: growthPct,
      returnPct: returnPct,
      payoutAge: payoutAge,
      payoutYears: payoutYears,
      reductionPct: tier.pct,
      reductionLabel: tier.label,
      breakevenPct: breakevenPct,
      breakevenOverMax: breakevenOverMax,
      db: {
        finalMonthly: valid ? won(finalMonthly) : 0,
        lump: dbLump,
        tax: dbTax,
        pension: dbPension,
        netLump: dbTax.net,
        netPension: dbPension.net
      },
      dc: {
        principal: dcPrincipal,
        lump: dcLump,
        gain: dcGain,
        tax: dcTax,
        pension: dcPension,
        netLump: dcTax.net,
        netPension: dcPension.net,
        yearly: yearly
      },
      irp: {
        extra: irpExtra,
        extraBalance: irpExtraBalance,
        creditRatePct: credit.bracket.ratePct,
        creditEligibleAnnual: credit.eligible,
        creditAnnual: creditAnnual,
        creditTotal: creditTotal,
        payoutTaxLabel: payoutTax.label,
        payoutTaxRatePct: payoutTax.ratePct,
        extraTax: extraTax,
        dcLump: dcLump,
        dcPensionTax: dcPension.totalTax,
        total: irpTotal,
        pensionTax: irpPensionTax,
        net: irpNet,
        netWithCredit: irpNetWithCredit
      },
      diff: diff,
      diffPct: diffPct,
      diffNetLump: diffNetLump,
      diffNetPension: diffNetPension,
      verdict: verdict,
      verdictKey: verdictKey
    };
  }

  /* =========================================================
     15-7) 상속·증여 절세 분할 시뮬레이터 (gift-tax-plan.html)
     ---------------------------------------------------------
     상속세 및 증여세법(시행 2026. 1. 2.) 기준
       · 증여재산공제(제53조, 수증자별 10년 합산): 배우자 6억,
         직계존속→성인 자녀 5천만, 미성년 자녀 2천만, 기타친족(사위·며느리) 1천만
       · 혼인·출산 증여재산공제(제53조의2): 직계존속→자녀 1억(평생 합산 1억)
       · 세율(제26조·제56조): 1억 이하 10% … 30억 초과 50%, 과세표준 50만 원 미만 비과세
       · 기한 내 신고세액공제 3%(제69조)
     전략
       ① 한 번에 증여: 총 이전 재산을 수증자 수로 균등 분배
       ② 10년 단위 분할 증여: 회차마다 공제·세율 구간을 새로 적용(10년 경과 가정)
       ③ 사전증여 + 상속 혼합: 사전증여 비율만큼 지금 증여, 나머지는 상속
          — 상속세 과세가액에 10년 내 사전증여 합산(제13조)
          — 일괄공제 5억과 기초공제 2억+자녀 1인 5천만 중 큰 금액
          — 배우자 상속공제(법정지분 1.5/(1.5+자녀), 최소 5억·최대 30억)
          — 기납부 증여세액 공제(제28조) 후 신고세액공제 3%
     ========================================================= */
  var GIFT_PLAN = {
    maxRounds: 5,
    filingCreditRatePct: 3,
    adultMax: 5,
    minorMax: 5,
    inlawMax: 4,
    deductions: {
      spouse: 600000000,
      adultChild: 50000000,
      minorChild: 20000000,
      inlaw: 10000000
    },
    marriageBirthDeduction: 100000000,
    inheritBasicDeduction: 200000000,
    inheritLumpSumDeduction: 500000000,
    inheritChildDeduction: 50000000,
    spouseInheritMin: 500000000,
    spouseInheritMax: 3000000000
  };

  /** 총액을 n명에게 균등 분배(1원 단위 나머지는 첫 번째 수증자에게) */
  function giftPlanShares(total, n) {
    var out = [];
    if (n <= 0) return out;
    var base = Math.floor(total / n);
    var rem = total - base * n;
    for (var i = 0; i < n; i++) out.push(base + (i === 0 ? rem : 0));
    return out;
  }

  /** 수증자 1명에 대한 증여세: 공제 → 과세표준 → 누진세율 → 신고세액공제 3% */
  function giftPlanTaxOf(amount, deduction) {
    var amt = won(nonNeg(amount));
    var ded = nonNeg(deduction);
    var taxable = Math.max(0, amt - ded);
    var bt = bracketTaxOf(taxable);
    var computed = bt.tax;
    var filing = Math.round(computed * GIFT_PLAN.filingCreditRatePct / 100);
    return {
      amount: amt,
      deduction: ded,
      taxable: taxable,
      ratePct: bt.ratePct,
      bracketLabel: bt.label,
      computedTax: computed,
      filingCredit: filing,
      tax: computed - filing
    };
  }

  function giftTaxPlanCalc(input) {
    input = input || {};
    var warnings = [];
    var G = GIFT_PLAN;

    var total = won(nonNeg(input.total));
    var spouseRaw = Math.round(toNum(input.spouse, 0));
    var spouse = spouseRaw > 0 ? 1 : 0;
    var adultRaw = Math.round(toNum(input.adultChildren, 0));
    var adult = Math.max(0, Math.min(G.adultMax, adultRaw));
    if (adultRaw !== adult) warnings.push('성인 자녀는 0~' + G.adultMax + '명 범위로 계산합니다. ' + adult + '명을 적용했습니다.');
    var minorRaw = Math.round(toNum(input.minorChildren, 0));
    var minor = Math.max(0, Math.min(G.minorMax, minorRaw));
    if (minorRaw !== minor) warnings.push('미성년 자녀는 0~' + G.minorMax + '명 범위로 계산합니다. ' + minor + '명을 적용했습니다.');
    var inlawRaw = Math.round(toNum(input.inlaws, 0));
    var inlaw = Math.max(0, Math.min(G.inlawMax, inlawRaw));
    if (inlawRaw !== inlaw) warnings.push('사위·며느리는 0~' + G.inlawMax + '명 범위로 계산합니다. ' + inlaw + '명을 적용했습니다.');
    var marriageBirth = !!input.marriageBirth;

    var roundsRaw = Math.round(toNum(input.rounds, 2));
    var rounds = Math.max(2, Math.min(G.maxRounds, roundsRaw));
    if (roundsRaw !== rounds) warnings.push('10년 단위 분할 횟수는 2~' + G.maxRounds + '회 범위로 계산합니다. ' + rounds + '회를 적용했습니다.');
    var pctRaw = Math.round(toNum(input.preGiftPct, 50));
    var preGiftPct = Math.max(0, Math.min(100, pctRaw));
    if (pctRaw !== preGiftPct) warnings.push('사전증여 비율은 0~100% 범위로 계산합니다. ' + preGiftPct + '%를 적용했습니다.');

    /* --- 수증자 목록 --- */
    var recipients = [];
    if (spouse) {
      recipients.push({ type: 'spouse', label: '배우자', deduction: G.deductions.spouse, mb: 0, heir: true });
    }
    for (var a = 1; a <= adult; a++) {
      recipients.push({ type: 'adultChild', label: '성인 자녀 ' + a, deduction: G.deductions.adultChild,
        mb: marriageBirth ? G.marriageBirthDeduction : 0, heir: true });
    }
    for (var m = 1; m <= minor; m++) {
      recipients.push({ type: 'minorChild', label: '미성년 자녀 ' + m, deduction: G.deductions.minorChild,
        mb: marriageBirth ? G.marriageBirthDeduction : 0, heir: true });
    }
    for (var l = 1; l <= inlaw; l++) {
      recipients.push({ type: 'inlaw', label: '사위·며느리 ' + l, deduction: G.deductions.inlaw, mb: 0, heir: false });
    }
    for (var ri = 0; ri < recipients.length; ri++) {
      recipients[ri].deductionTotal = recipients[ri].deduction + recipients[ri].mb;
    }
    var peopleCount = recipients.length;
    var heirCount = spouse + adult + minor;
    var valid = total > 0 && peopleCount > 0;

    if (total <= 0) warnings.push('총 이전 재산을 입력하면 세 가지 전략의 세금을 비교합니다.');
    if (peopleCount === 0) warnings.push('수증자를 1명 이상 지정해야 증여세를 계산할 수 있습니다.');
    if (valid && marriageBirth && adult + minor === 0) {
      warnings.push('혼인·출산 증여재산공제는 직계존속이 자녀에게 증여할 때만 적용됩니다. 자녀가 없어 반영하지 않았습니다.');
    }

    function taxForRecipients(amount) {
      var shares = giftPlanShares(amount, peopleCount);
      var rows = [];
      var sumTax = 0, sumComputed = 0, sumBase = 0, sumDeduction = 0;
      for (var i = 0; i < peopleCount; i++) {
        var rec = recipients[i];
        var row = giftPlanTaxOf(shares[i], rec.deductionTotal);
        rows.push({
          label: rec.label,
          type: rec.type,
          amount: row.amount,
          deduction: row.deduction,
          taxable: row.taxable,
          computedTax: row.computedTax,
          filingCredit: row.filingCredit,
          tax: row.tax
        });
        sumTax += row.tax;
        sumComputed += row.computedTax;
        sumBase += row.taxable;
        sumDeduction += row.deduction;
      }
      return { amount: amount, rows: rows, tax: sumTax, computedTax: sumComputed, taxBase: sumBase, deductionTotal: sumDeduction };
    }

    /* --- 전략 ① 한 번에 증여 --- */
    var oneTax, oneComputed, oneBase, oneRows;
    if (valid) {
      var one = taxForRecipients(total);
      oneTax = one.tax; oneComputed = one.computedTax; oneBase = one.taxBase; oneRows = one.rows;
    } else {
      oneTax = 0; oneComputed = 0; oneBase = 0; oneRows = [];
    }

    /* --- 전략 ② 10년 단위 분할 증여 --- */
    var splitRounds = [];
    var splitTax = 0, splitComputed = 0, splitBase = 0;
    if (valid) {
      var perRound = Math.floor(total / rounds);
      for (var rd = 1; rd <= rounds; rd++) {
        var roundAmount = (rd === rounds) ? (total - perRound * (rounds - 1)) : perRound;
        var rr = taxForRecipients(roundAmount);
        splitTax += rr.tax;
        splitComputed += rr.computedTax;
        splitBase += rr.taxBase;
        splitRounds.push({
          round: rd,
          amount: roundAmount,
          tax: rr.tax,
          computedTax: rr.computedTax,
          taxBase: rr.taxBase,
          cumulativeTax: splitTax,
          rows: rr.rows
        });
      }
    }

    /* --- 전략 ③ 사전증여 + 상속 혼합 --- */
    function mixedAt(pct) {
      var p = Math.max(0, Math.min(100, Math.round(pct)));
      var preGift = Math.floor(total * p / 100);
      var remaining = total - preGift;
      var pre = valid ? taxForRecipients(preGift) : { amount: 0, rows: [], tax: 0, computedTax: 0, taxBase: 0, deductionTotal: 0 };
      var out = {
        pct: p,
        preGift: preGift,
        remaining: remaining,
        preGiftTax: pre.tax,
        preGiftComputedTax: pre.computedTax,
        preGiftTaxBase: pre.taxBase,
        preRows: pre.rows,
        inheritTaxBase: 0,
        inheritComputedTax: 0,
        basicOrLump: 0,
        personalTotal: 0,
        baseMode: 'lump',
        spouseDeduction: 0,
        totalDeduction: 0,
        priorCredit: 0,
        inhFilingCredit: 0,
        inheritTax: 0,
        totalTax: pre.tax
      };
      if (!valid) return out;
      if (remaining <= 0) return out;

      if (heirCount === 0) {
        /* 상속 대상자가 없으면 상속세를 계산하지 않고, 남은 재산은 전액 증여로 계산 */
        var allNow = taxForRecipients(total);
        out.preGiftTax = allNow.tax;
        out.preGiftComputedTax = allNow.computedTax;
        out.preGiftTaxBase = allNow.taxBase;
        out.preRows = allNow.rows;
        out.remaining = 0;
        out.totalTax = allNow.tax;
        out.noHeirFallback = true;
        return out;
      }

      /* 상속세 과세가액 = 상속재산(remaining) + 10년 내 사전증여(preGift) */
      var estateAggregate = remaining + preGift;
      var childCount = adult + minor;
      var personalTotal = G.inheritBasicDeduction + childCount * G.inheritChildDeduction;
      var spouseOnly = spouse === 1 && childCount === 0;
      var lumpAllowed = !spouseOnly;
      var basicOrLump = Math.max(personalTotal, lumpAllowed ? G.inheritLumpSumDeduction : 0);

      var spouseDeduction = 0;
      if (spouse === 1) {
        var share = childCount > 0 ? 1.5 / (1.5 + childCount) : 1;
        var spouseActual = Math.floor(remaining * share);
        var spouseLimit = Math.min(G.spouseInheritMax, Math.floor(estateAggregate * share));
        spouseDeduction = Math.max(G.spouseInheritMin, Math.min(spouseActual, spouseLimit));
      }
      var totalDeduction = Math.min(estateAggregate, basicOrLump + spouseDeduction);
      var inheritTaxBase = Math.max(0, estateAggregate - totalDeduction);
      var inhBracket = bracketTaxOf(inheritTaxBase);
      var inheritComputed = inhBracket.tax;

      /* 기납부 증여세액 공제(제28조): 산출세액 × 사전증여 과세표준 ÷ 상속세 과세표준, 기납부 증여세 한도 */
      var priorCap = inheritTaxBase > 0 ? Math.floor(inheritComputed * pre.taxBase / inheritTaxBase) : 0;
      var priorCredit = Math.min(pre.computedTax, priorCap, inheritComputed);
      var afterCredit = inheritComputed - priorCredit;
      var inhFiling = Math.round(afterCredit * G.filingCreditRatePct / 100);
      var inheritTax = afterCredit - inhFiling;

      out.inheritTaxBase = inheritTaxBase;
      out.inheritComputedTax = inheritComputed;
      out.personalTotal = personalTotal;
      out.basicOrLump = basicOrLump;
      out.baseMode = (lumpAllowed && G.inheritLumpSumDeduction >= personalTotal) ? 'lump' : 'basic';
      out.spouseDeduction = spouseDeduction;
      out.totalDeduction = totalDeduction;
      out.priorCredit = priorCredit;
      out.inhFilingCredit = inhFiling;
      out.inheritTax = inheritTax;
      out.totalTax = pre.tax + inheritTax;
      return out;
    }

    var mixed = valid ? mixedAt(preGiftPct) : mixedAt(50);
    if (valid && heirCount === 0) {
      warnings.push('배우자·자녀가 없어 상속 대상이 없습니다. 사전증여+상속 혼합은 전액 한 번에 증여로 계산했습니다.');
    }

    /* --- 상속만(사전증여 0%)과 최적 사전증여 비율 --- */
    var inheritOnlyTax = 0;
    var bestMixPct = null, bestMixTax = null;
    if (valid && heirCount > 0) {
      inheritOnlyTax = mixedAt(0).totalTax;
      for (var p = 0; p <= 100; p += 5) {
        var mm = mixedAt(p).totalTax;
        if (bestMixTax === null || mm < bestMixTax) { bestMixTax = mm; bestMixPct = p; }
      }
    } else if (valid) {
      inheritOnlyTax = 0;
    }

    /* --- 판정 --- */
    var options = [
      { key: 'one', label: '한 번에 증여', tax: oneTax },
      { key: 'split', label: '10년 단위 분할 증여', tax: splitTax },
      { key: 'mixed', label: '사전증여+상속 혼합', tax: mixed.totalTax }
    ];
    var best = options[0];
    for (var oi = 1; oi < options.length; oi++) {
      if (options[oi].tax < best.tax) best = options[oi];
    }
    var bestSaving = oneTax - best.tax;
    var verdict, verdictKey;
    if (!valid) {
      verdict = '입력 대기';
      verdictKey = 'none';
    } else if (best.key === 'one' || bestSaving <= 0) {
      verdict = '한 번에 증여가 그대로 최선';
      verdictKey = 'one';
      bestSaving = 0;
    } else if (best.key === 'split') {
      verdict = '10년 단위 분할 증여가 유리';
      verdictKey = 'split';
    } else {
      verdict = '사전증여+상속 혼합이 유리';
      verdictKey = 'mixed';
    }

    if (valid && spouse === 1 && mixed.remaining > 0 && oneRows.length) {
      var spouseRow = oneRows[0];
      if (spouseRow.type === 'spouse' && spouseRow.amount < G.deductions.spouse) {
        warnings.push('한 번에 증여할 때 배우자에게 배정된 금액(' + comma(spouseRow.amount) + '원)이 배우자 공제 한도 6억 원보다 적어 공제가 일부 남습니다. 배우자 몫을 늘리는 배분은 세금이 더 줄 수 있습니다.');
      }
    }

    if (valid && heirCount > 0 && bestMixPct !== null && (bestMixTax < mixed.totalTax)) {
      warnings.push('이 구성에서는 사전증여 ' + bestMixPct + '%·상속 ' + (100 - bestMixPct) + '%일 때 세금이 가장 적습니다(' + comma(bestMixTax) + '원).');
    }

    return {
      valid: valid,
      warnings: warnings,
      total: total,
      spouse: spouse,
      adultChildren: adult,
      minorChildren: minor,
      inlaws: inlaw,
      marriageBirth: marriageBirth,
      peopleCount: peopleCount,
      heirCount: heirCount,
      rounds: rounds,
      preGiftPct: preGiftPct,
      one: {
        tax: oneTax,
        computedTax: oneComputed,
        taxBase: oneBase,
        rows: oneRows,
        netAfterTax: total - oneTax,
        effectiveRatePct: total > 0 ? Math.round(oneTax / total * 10000) / 100 : 0
      },
      split: {
        rounds: splitRounds,
        tax: splitTax,
        computedTax: splitComputed,
        taxBase: splitBase,
        saving: oneTax - splitTax,
        netAfterTax: total - splitTax
      },
      mixed: mixed,
      mixedSaving: oneTax - mixed.totalTax,
      inheritOnlyTax: inheritOnlyTax,
      bestMixPct: bestMixPct,
      bestMixTax: bestMixTax,
      bestKey: best.key,
      bestLabel: best.label,
      bestTax: best.tax,
      bestSaving: bestSaving,
      verdict: verdict,
      verdictKey: verdictKey
    };
  }

  /* =========================================================
     55) 대출 중도상환수수료 · 갈아타기 실익 계산기 (prepayment-fee.html)
     ---------------------------------------------------------
     · 중도상환수수료 (금소법 §20, 2025.1.13 실비용 개편, 2026.1.1 상호금융 확대)
         = (상환금액 − 면제금액) × 수수료율 × (잔존일수 ÷ 부과기간일수)
         - 부과기간: 대출기간(경과 + 남은)과 3년(1,095일) 중 짧은 쪽 (금소법상 최대 3년)
         - 경과일수 = 경과 개월 × 365 ÷ 12, 잔존일수 = 부과기간 − 경과일수
         - 3년(1,095일)이 지나면 0원
     · 면제 한도(연): 최초 대출원금 × 면제율 (연 10% — 주요 시중은행 주담대 관행, 약정별 상이)
         - 면제금액 = min(상환금액, 최초 대출원금 × 면제율)
     · 갈아타기: 같은 잔액·남은 기간으로 기존 금리 vs 새 금리 대출을 다시 계산
         - 절감 이자 = 기존 총 잔여이자 − 새 대출 총이자
     · 조기상환: 같은 금리·같은 남은 기간에서 상환금액만큼 원금을 줄여 다시 계산
         - 절감 이자 = 상환 전 총 잔여이자 − 상환 후 총 잔여이자
     · 순이익 = 절감 이자 − (중도상환수수료 + 기타 비용)
     · 손익분기 개월 = 매달 줄어드는 이자를 누적해 초기 비용을 처음 넘는 달
     ========================================================= */
  var PREPAYMENT = {
    maxMonths: 600,
    maxAmount: 1000000000000,
    maxRatePct: 30,
    maxFeeRatePct: 10,
    maxExemptPct: 100,
    feeCapMonths: 36,
    feeCapDays: 1095,
    exemptRateOptions: [0, 5, 10, 30]
  };

  /** 중도상환수수료: 부과 대상 금액 × 수수료율 × 잔존일수 ÷ 부과기간일수 */
  function prepaymentFeeOf(baseAmount, feeRatePct, remainingDays, feePeriodDays) {
    if (!(baseAmount > 0) || !(feeRatePct > 0) || !(remainingDays > 0) || !(feePeriodDays > 0)) return 0;
    return won(baseAmount * feeRatePct / 100 * remainingDays / feePeriodDays);
  }

  function prepaymentFeeCalc(input) {
    input = input || {};
    var mode = input.mode === 'prepay' ? 'prepay' : 'switch';
    var modeLabel = mode === 'prepay' ? '조기상환' : '갈아타기';

    var balanceRaw = nonNeg(input.balance);
    if (balanceRaw > PREPAYMENT.maxAmount) balanceRaw = PREPAYMENT.maxAmount;
    var balance = won(balanceRaw);

    var originalRaw = nonNeg(input.originalPrincipal);
    if (originalRaw <= 0) originalRaw = balance;
    if (originalRaw > PREPAYMENT.maxAmount) originalRaw = PREPAYMENT.maxAmount;
    var originalPrincipal = won(originalRaw);

    var repayInput = won(Math.min(nonNeg(input.repayAmount), balance));
    var repayAmount = mode === 'prepay' ? repayInput : balance;

    var elapsedMonths = Math.round(nonNeg(input.elapsedMonths));
    if (elapsedMonths > PREPAYMENT.maxMonths) elapsedMonths = PREPAYMENT.maxMonths;
    var remainingMonths = Math.round(nonNeg(input.remainingMonths));
    if (remainingMonths > PREPAYMENT.maxMonths) remainingMonths = PREPAYMENT.maxMonths;
    var method = loanMethodOf(input.method);

    var feeRatePct = Math.max(0, Math.min(toNum(input.feeRatePct, 0), PREPAYMENT.maxFeeRatePct));
    var exemptRatePct = Math.max(0, Math.min(toNum(input.exemptRatePct, 0), PREPAYMENT.maxExemptPct));
    var oldRatePct = Math.max(0, Math.min(toNum(input.oldRatePct, 0), PREPAYMENT.maxRatePct));
    var newRatePct = Math.max(0, Math.min(toNum(input.newRatePct, 0), PREPAYMENT.maxRatePct));
    var extraCost = mode === 'switch' ? won(nonNeg(input.extraCost)) : 0;

    var valid = balance > 0 && remainingMonths >= 1;

    /* 부과기간·잔존일수: 대출기간(경과 + 남은)과 3년(1,095일) 중 짧은 쪽 */
    var elapsedDays = Math.round(elapsedMonths * 365 / 12);
    var totalTermMonths = elapsedMonths + remainingMonths;
    var feePeriodDays = Math.min(PREPAYMENT.feeCapDays, Math.round(totalTermMonths * 365 / 12));
    if (feePeriodDays < 0) feePeriodDays = 0;
    var remainingDays = Math.max(0, feePeriodDays - elapsedDays);
    var remainingRatioPct = feePeriodDays > 0 ? remainingDays / feePeriodDays * 100 : 0;

    var exemptionLimit = Math.floor(originalPrincipal * exemptRatePct / 100);
    var exemptAmount = Math.min(repayAmount, exemptionLimit);
    var feeBase = Math.max(0, repayAmount - exemptAmount);
    var feeBeforeExempt = prepaymentFeeOf(repayAmount, feeRatePct, remainingDays, feePeriodDays);
    var fee = prepaymentFeeOf(feeBase, feeRatePct, remainingDays, feePeriodDays);
    var exemptedFee = feeBeforeExempt - fee;

    /* 기존·변경 후 상환 스케줄 */
    var oldPlan = loanPlan({ principal: balance, ratePct: oldRatePct, months: remainingMonths || 1, method: method.key });
    var newPlan;
    if (mode === 'prepay') {
      newPlan = loanPlan({ principal: Math.max(0, balance - repayAmount), ratePct: oldRatePct, months: remainingMonths || 1, method: method.key });
    } else {
      newPlan = loanPlan({ principal: balance, ratePct: newRatePct, months: remainingMonths || 1, method: method.key });
    }

    var interestSaved = oldPlan.totalInterest - newPlan.totalInterest;
    /* 총 상환액 차이: 조기상환은 지금 내는 상환금액을 더해 비교해야 실제 절감액이 된다 */
    var totalPaymentSaved = mode === 'prepay'
      ? oldPlan.totalPayment - (repayAmount + newPlan.totalPayment)
      : oldPlan.totalPayment - newPlan.totalPayment;
    var monthlyDiffFirst = oldPlan.firstPayment - newPlan.firstPayment;
    var monthlyDiffAvg = oldPlan.avgPayment - newPlan.avgPayment;
    var monthlyDiffLast = oldPlan.lastPayment - newPlan.lastPayment;

    var upfrontCost = fee + extraCost;
    var netSavings = interestSaved - upfrontCost;

    var cumulativeRows = [];
    var breakEvenMonths = null;
    if (valid) {
      var cumulative = 0;
      for (var m = 1; m <= oldPlan.rows.length; m++) {
        var savedThisMonth = oldPlan.rows[m - 1].interest - newPlan.rows[m - 1].interest;
        cumulative += savedThisMonth;
        cumulativeRows.push({ month: m, saved: savedThisMonth, cumulative: cumulative });
      }
      if (interestSaved > 0 && netSavings >= 0) {
        if (upfrontCost <= 0) {
          breakEvenMonths = 0;
        } else {
          for (var c = 0; c < cumulativeRows.length; c++) {
            if (cumulativeRows[c].cumulative >= upfrontCost) { breakEvenMonths = cumulativeRows[c].month; break; }
          }
        }
      }
    }

    var verdictKey = 'none';
    var verdictLabel = '—';
    if (valid) {
      if (interestSaved <= 0) {
        verdictKey = 'bad';
        verdictLabel = mode === 'prepay' ? '조기상환 이득 없음' : '갈아타기 불리';
      } else if (netSavings > 0) {
        verdictKey = 'good';
        verdictLabel = mode === 'prepay' ? '조기상환 유리' : '갈아타기 유리';
      } else if (netSavings === 0) {
        verdictKey = 'same';
        verdictLabel = '본전 (차이 없음)';
      } else {
        verdictKey = 'bad';
        verdictLabel = mode === 'prepay' ? '조기상환 불리' : '갈아타기 불리';
      }
    }

    /* 면제 한도별 수수료 비교 (0·5·10·30%) */
    var exemptOptions = [];
    if (valid) {
      for (var e = 0; e < PREPAYMENT.exemptRateOptions.length; e++) {
        var rateOpt = PREPAYMENT.exemptRateOptions[e];
        var limitOpt = Math.floor(originalPrincipal * rateOpt / 100);
        var exemptOpt = Math.min(repayAmount, limitOpt);
        var feeOpt = prepaymentFeeOf(Math.max(0, repayAmount - exemptOpt), feeRatePct, remainingDays, feePeriodDays);
        exemptOptions.push({
          ratePct: rateOpt,
          limit: limitOpt,
          exemptAmount: exemptOpt,
          fee: feeOpt,
          netSavings: interestSaved - feeOpt - extraCost,
          selected: rateOpt === exemptRatePct
        });
      }
    }

    var warnings = [];
    if (balance <= 0) warnings.push('대출 잔액을 입력하면 중도상환수수료와 남은 기간 절감 이자를 계산합니다.');
    if (balance > 0 && remainingMonths < 1) warnings.push('남은 대출 기간을 1개월 이상 입력하세요.');
    if (valid && feeRatePct > 0 && remainingDays <= 0) warnings.push('대출 실행 3년(36개월)이 지나 중도상환수수료가 0원입니다(금소법상 3년 제한).');
    if (valid && elapsedMonths === 0 && feeRatePct > 0 && remainingDays > 0) warnings.push('대출 실행 직후(경과 0개월)라 중도상환수수료가 최대치로 계산됩니다.');
    if (valid && feeRatePct > 2) warnings.push('수수료율이 2%를 넘습니다. 2025년 1월 13일 이전에 받은 대출은 1.2~1.4% 수준이었고, 이후 신규 대출은 실비용 기준(주담대 약 0.55~0.95%)입니다. 약정서 요율을 확인하세요.');
    if (valid && mode === 'prepay' && repayAmount <= 0) warnings.push('중도상환 금액을 입력하면 조기상환으로 아끼는 이자를 계산합니다.');
    if (valid && mode === 'prepay' && repayAmount >= balance && balance > 0) warnings.push('대출 잔액 전액을 상환하는 경우로 계산했습니다.');
    if (valid && mode === 'switch' && newRatePct >= oldRatePct) warnings.push('갈아탈 금리(' + comma(newRatePct) + '%)가 기존 금리(' + comma(oldRatePct) + '%)보다 낮지 않아 이자 절감이 없습니다.');
    if (valid && mode === 'switch' && newRatePct < oldRatePct && netSavings <= 0) warnings.push('금리는 낮아지지만 수수료·비용(' + comma(upfrontCost) + '원)이 남은 기간 이자 절감액(' + comma(interestSaved) + '원)보다 커서 손익분기 전에 대출이 끝납니다.');
    if (valid && mode === 'switch' && extraCost === 0) warnings.push('인지세·설정비 등 기타 비용을 0원으로 두었습니다. 실제 갈아타기 비용을 넣으면 순이익이 더 정확해집니다.');
    if (valid && exemptRatePct > 0 && exemptionLimit > 0 && repayAmount > exemptionLimit) warnings.push('면제 한도(연 ' + exemptRatePct + '%, ' + comma(exemptionLimit) + '원)를 넘는 ' + comma(repayAmount - exemptionLimit) + '원에는 수수료가 붙습니다. 한도는 해마다 새로 생기고 이월되지 않습니다.');
    if (valid && exemptRatePct > 0 && exemptionLimit === 0) warnings.push('최초 대출금액을 입력하면 연 면제 한도(최초 대출원금 × 면제율)를 계산합니다.');
    if (valid && method.key === 'equalPrincipal') warnings.push('원금균등상환은 첫 달 상환액 차이가 가장 크고 매달 줄어듭니다. 월 평균 차이도 함께 표시했습니다.');
    if (valid && method.key === 'interestOnly') warnings.push('만기일시상환은 만기까지 원금이 그대로라 매월 이자 차이만큼 절감됩니다.');

    return {
      valid: valid,
      mode: mode,
      modeLabel: modeLabel,
      balance: balance,
      originalPrincipal: originalPrincipal,
      repayAmount: repayAmount,
      repayInput: repayInput,
      elapsedMonths: elapsedMonths,
      remainingMonths: remainingMonths,
      method: method.key,
      methodLabel: method.label,
      feeRatePct: feeRatePct,
      exemptRatePct: exemptRatePct,
      exemptionLimit: exemptionLimit,
      exemptAmount: exemptAmount,
      feeBase: feeBase,
      elapsedDays: elapsedDays,
      feePeriodDays: feePeriodDays,
      remainingDays: remainingDays,
      remainingRatioPct: remainingRatioPct,
      feeBeforeExempt: feeBeforeExempt,
      fee: fee,
      exemptedFee: exemptedFee,
      oldRatePct: oldRatePct,
      newRatePct: newRatePct,
      rateDiffPct: oldRatePct - newRatePct,
      oldPlan: oldPlan,
      newPlan: newPlan,
      interestSaved: interestSaved,
      totalPaymentSaved: totalPaymentSaved,
      monthlyDiffFirst: monthlyDiffFirst,
      monthlyDiffAvg: monthlyDiffAvg,
      monthlyDiffLast: monthlyDiffLast,
      extraCost: extraCost,
      upfrontCost: upfrontCost,
      netSavings: netSavings,
      breakEvenMonths: breakEvenMonths,
      verdict: verdictLabel,
      verdictKey: verdictKey,
      verdictLabel: verdictLabel,
      cumulativeRows: cumulativeRows,
      exemptOptions: exemptOptions,
      warnings: warnings
    };
  }

  /* =========================================================
     56) 월 상환액 기준 대출 한도 역산기 (mortgage-reverse.html)
     ---------------------------------------------------------
     · 원리금균등: 월 상환액 M = P × i ÷ (1 − (1+i)^(−n))
                      → P = M × (1 − (1+i)^(−n)) ÷ i
     · 원금균등  : 첫 달 상환액 M = P ÷ n + P × i
                      → P = M ÷ (1 ÷ n + i)
         (i = 연 금리 ÷ 12 ÷ 100, n = 기간 × 12개월, 금리 0%면 P = M × n)
     · 한도는 만원 단위로 내림 — 입력한 월 상환액을 넘지 않게 보수적으로 잡습니다.
     · 총이자·총상환액·연도별 스케줄은 loanPlan 으로 같은 원금을 다시 상환해 계산
     · DSR 기준 연봉 = 연 원리금 상환액(첫 12개월 합계) ÷ DSR 비율
         - 안전 권장 30% · 은행권 주담대 40% · 2금융권 50%
         - 스트레스 DSR 40%: 수도권 변동금리 기준 +3.0%p (2026년 하반기 행정지도)
     ========================================================= */
  var MORTGAGE_REVERSE = {
    maxMonthly: 1000000000,
    maxRatePct: 30,
    minYears: 1,
    maxYears: 50,
    defaultYears: 30,
    floorUnit: 10000,
    dsrSafePct: 30,
    dsrBankPct: 40,
    dsrNonBankPct: 50,
    stressAddPct: 3.0,
    rateDeltas: [-1.0, -0.5, 0, 0.5, 1.0]
  };

  /** 월 상환액 → 빌릴 수 있는 최대 원금 (만원 내림 전 원 단위) */
  function mortgageReversePrincipal(monthly, ratePct, months, method) {
    var m = nonNeg(monthly);
    if (m <= 0) return 0;
    var n = Math.max(1, Math.round(nonNeg(months)));
    var i = Math.max(0, toNum(ratePct, 0)) / 12 / 100;
    if (method === 'equalPrincipal') {
      var factor = 1 / n + i;
      return factor > 0 ? m / factor : 0;
    }
    if (i <= 0) return m * n;
    return m * (1 - Math.pow(1 + i, -n)) / i;
  }

  function mortgageReverseSummary(p) {
    return {
      key: p.key,
      label: p.label,
      maxPrincipalRaw: p.maxPrincipalRaw,
      maxPrincipal: p.maxPrincipal,
      firstPayment: p.firstPayment,
      lastPayment: p.lastPayment,
      avgPayment: p.avgPayment,
      totalInterest: p.totalInterest,
      totalPayment: p.totalPayment,
      interestRatioPct: p.interestRatioPct,
      annualPayment: p.annualPayment,
      requiredIncome40: p.requiredIncome40,
      requiredIncome50: p.requiredIncome50,
      safeIncome: p.safeIncome
    };
  }

  function mortgageReverseCalc(input) {
    input = input || {};
    var monthly = won(Math.min(nonNeg(input.monthly), MORTGAGE_REVERSE.maxMonthly));
    var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), MORTGAGE_REVERSE.maxRatePct));
    var years = Math.round(nonNeg(input.years));
    if (years < MORTGAGE_REVERSE.minYears) years = MORTGAGE_REVERSE.defaultYears;
    if (years > MORTGAGE_REVERSE.maxYears) years = MORTGAGE_REVERSE.maxYears;
    var months = years * 12;
    var method = input.method === 'equalPrincipal' ? 'equalPrincipal' : 'equalPayment';
    var valid = monthly > 0;

    function planFor(methodKey) {
      var raw = valid ? mortgageReversePrincipal(monthly, ratePct, months, methodKey) : 0;
      var principal = raw > 0 ? floorTo(raw, MORTGAGE_REVERSE.floorUnit) : 0;
      if (principal < 0) principal = 0;
      var plan = loanPlan({ principal: principal, ratePct: ratePct, months: months, method: methodKey });
      var annual = 0;
      var first = Math.min(12, plan.rows.length);
      for (var k = 0; k < first; k++) annual += plan.rows[k].payment;
      return {
        key: methodKey,
        label: loanMethodOf(methodKey).label,
        maxPrincipalRaw: won(raw),
        maxPrincipal: principal,
        firstPayment: plan.firstPayment,
        lastPayment: plan.lastPayment,
        avgPayment: plan.avgPayment,
        totalInterest: plan.totalInterest,
        totalPayment: plan.totalPayment,
        interestRatioPct: plan.interestRatioPct,
        annualPayment: won(annual),
        requiredIncome40: Math.ceil(annual * 100 / MORTGAGE_REVERSE.dsrBankPct),
        requiredIncome50: Math.ceil(annual * 100 / MORTGAGE_REVERSE.dsrNonBankPct),
        safeIncome: Math.ceil(annual * 100 / MORTGAGE_REVERSE.dsrSafePct),
        plan: plan,
        yearly: plan.yearly
      };
    }

    var eqPay = planFor('equalPayment');
    var eqPrin = planFor('equalPrincipal');
    var sel = method === 'equalPrincipal' ? eqPrin : eqPay;
    var plan = sel.plan;

    var stressRatePct = roundPct(ratePct + MORTGAGE_REVERSE.stressAddPct);
    var stressAnnual = sel.maxPrincipal > 0 ? dsrAnnualPayment(sel.maxPrincipal, stressRatePct, months, method) : 0;
    var stressIncome40 = Math.ceil(stressAnnual * 100 / MORTGAGE_REVERSE.dsrBankPct);

    var rateScenarios = [];
    for (var d = 0; d < MORTGAGE_REVERSE.rateDeltas.length; d++) {
      var delta = MORTGAGE_REVERSE.rateDeltas[d];
      var r2 = Math.max(0, roundPct(ratePct + delta));
      var raw2 = valid ? mortgageReversePrincipal(monthly, r2, months, method) : 0;
      var p2 = raw2 > 0 ? floorTo(raw2, MORTGAGE_REVERSE.floorUnit) : 0;
      rateScenarios.push({
        deltaPct: delta,
        ratePct: r2,
        maxPrincipal: p2,
        diff: p2 - sel.maxPrincipal,
        isCurrent: delta === 0
      });
    }

    var verdictKey = 'none';
    var verdictLabel = '—';
    if (valid) {
      if (eqPay.maxPrincipal > eqPrin.maxPrincipal) { verdictKey = 'equalPayment'; verdictLabel = '원리금균등 한도 우위'; }
      else if (eqPrin.maxPrincipal > eqPay.maxPrincipal) { verdictKey = 'equalPrincipal'; verdictLabel = '원금균등 한도 우위'; }
      else { verdictKey = 'equal'; verdictLabel = '두 방식 동일'; }
    }

    var warnings = [];
    if (monthly <= 0) warnings.push('매달 갚을 수 있는 금액(월 상환액)을 입력하면 빌릴 수 있는 최대 대출 원금을 계산합니다.');
    if (valid && ratePct === 0) warnings.push('금리가 0%라 이자가 0원입니다. 이 경우 원리금균등과 원금균등의 한도가 같습니다.');
    if (valid && ratePct >= 20) warnings.push('금리가 20%를 넘습니다. 실제 주담대 금리(2026년 시중은행 약 3~5%대)와 약정 금리를 확인하세요.');
    if (valid && method === 'equalPrincipal') warnings.push('원금균등은 첫 달 상환액이 가장 커서 첫 달 기준으로 역산했습니다. 매달 상환액이 줄어듭니다.');
    if (valid) warnings.push('DSR 기준 연봉은 기존 대출이 없다고 가정했습니다. 기존 대출이 있으면 그 연 원리금 상환액을 빼고 계산하세요.');
    if (valid) warnings.push('실제 은행 심사는 스트레스 금리를 더한 DSR 40%로 한도를 줄입니다. 스트레스 DSR 기준 필요 연봉도 함께 표시했습니다.');

    return {
      valid: valid,
      monthly: monthly,
      ratePct: ratePct,
      years: years,
      months: months,
      method: method,
      methodLabel: loanMethodOf(method).label,
      maxPrincipalRaw: sel.maxPrincipalRaw,
      maxPrincipal: sel.maxPrincipal,
      firstPayment: sel.firstPayment,
      lastPayment: sel.lastPayment,
      avgPayment: sel.avgPayment,
      totalInterest: sel.totalInterest,
      totalPayment: sel.totalPayment,
      interestRatioPct: sel.interestRatioPct,
      annualPayment: sel.annualPayment,
      safeIncome: sel.safeIncome,
      requiredIncome40: sel.requiredIncome40,
      requiredIncome50: sel.requiredIncome50,
      stressRatePct: stressRatePct,
      stressAnnualPayment: won(stressAnnual),
      stressIncome40: stressIncome40,
      methods: { equalPayment: mortgageReverseSummary(eqPay), equalPrincipal: mortgageReverseSummary(eqPrin) },
      otherMethod: method === 'equalPrincipal' ? 'equalPayment' : 'equalPrincipal',
      verdict: verdictLabel,
      verdictKey: verdictKey,
      verdictLabel: verdictLabel,
      rateScenarios: rateScenarios,
      yearly: plan.yearly,
      warnings: warnings
    };
  }


  /* =========================================================
     43) 해외주식 양도소득세 · 연말 손익통산 절세 계산기 (overseas-stock-tax.html)
     ---------------------------------------------------------
     근거: 소득세법 제94조 제1항 제3호 다목(국외주식), 제102조(주식 손익통산),
           제103조(양도소득 기본공제 연 250만 원), 제104조 제1항 제12호(20%),
           지방세법 제103조의3(지방소득세 10% → 합계 22%),
           제98조(양도 시기 = 대금을 청산한 날 = 결제일)
     2024.12.31. 공포·2025.1.1. 시행 소득세법 개정으로 금융투자소득세(금투세) 폐지
     ---------------------------------------------------------
     · 과세표준 = max(0, 실현 손익 합계(국내 과세 주식 포함) − 기본공제)
       → 소득세 20% + 지방소득세 2% = 22%
     · 보유 종목을 입력한 매도 비율만큼 실현(손익통산)했을 때의 세액·절감액
     · 세금 0원(기본공제 250만 원 한도)에 맞추기 위한 추가 손실 역산과
       보유 손실 종목별 매도 비율·매도 금액(원·달러)
     ========================================================= */
  var OVERSEAS_STOCK = {
    maxAmount: 1000000000000,
    defaultDeduct: 2500000,
    maxDeduct: 10000000,
    taxRatePct: 20,
    localRatePct: 2,
    defaultFx: 1450,
    minFx: 500,
    maxFx: 5000,
    maxSellPct: 100,
    rowCount: 3
  };

  /** 과세표준 → 소득세 20% · 지방소득세 2% (원 단위 반올림) */
  function overseasStockTaxOf(taxable) {
    if (!(taxable > 0)) return { incomeTax: 0, localTax: 0, total: 0 };
    var incomeTax = won(taxable * OVERSEAS_STOCK.taxRatePct / 100);
    var localTax = won(taxable * OVERSEAS_STOCK.localRatePct / 100);
    return { incomeTax: incomeTax, localTax: localTax, total: incomeTax + localTax };
  }

  function overseasStockTaxCalc(input) {
    input = input || {};
    var fx = toNum(input.fx, OVERSEAS_STOCK.defaultFx);
    if (!(fx > 0)) fx = OVERSEAS_STOCK.defaultFx;
    if (fx < OVERSEAS_STOCK.minFx) fx = OVERSEAS_STOCK.minFx;
    if (fx > OVERSEAS_STOCK.maxFx) fx = OVERSEAS_STOCK.maxFx;

    var deductRaw = input.deduct;
    var deduct = (deductRaw === undefined || deductRaw === null || deductRaw === '')
      ? OVERSEAS_STOCK.defaultDeduct : nonNeg(deductRaw);
    if (deduct > OVERSEAS_STOCK.maxDeduct) deduct = OVERSEAS_STOCK.maxDeduct;
    deduct = won(deduct);

    function clampPnl(v) {
      var n = toNum(v, 0);
      if (n < -OVERSEAS_STOCK.maxAmount) n = -OVERSEAS_STOCK.maxAmount;
      if (n > OVERSEAS_STOCK.maxAmount) n = OVERSEAS_STOCK.maxAmount;
      return won(n);
    }
    function clampAmt(v) {
      return won(Math.min(nonNeg(v), OVERSEAS_STOCK.maxAmount));
    }
    function cleanName(v, fallback) {
      var s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
      if (!s) s = fallback;
      if (s.length > 24) s = s.slice(0, 24);
      return s;
    }

    var anyData = false;
    var realizedRows = [];
    var realizedTotal = 0;
    for (var i = 1; i <= OVERSEAS_STOCK.rowCount; i++) {
      var rName = cleanName(input['r' + i + 'n'], '종목 ' + i);
      var rPnl = clampPnl(input['r' + i]);
      if (Math.abs(rPnl) > 0) anyData = true;
      realizedRows.push({ name: rName, pnl: rPnl, usd: Math.round(rPnl / fx) });
      realizedTotal += rPnl;
    }
    var domestic = clampPnl(input.domestic);
    if (Math.abs(domestic) > 0) anyData = true;

    var holdingRows = [];
    var availableLoss = 0;
    var totalUnrealized = 0;
    for (var j = 1; j <= OVERSEAS_STOCK.rowCount; j++) {
      var hName = cleanName(input['h' + j + 'n'], '보유 ' + j);
      var hValue = clampAmt(input['h' + j + 'v']);
      var hPnl = clampPnl(input['h' + j + 'p']);
      var sellPct = toNum(input['h' + j + 's'], 0);
      if (sellPct < 0) sellPct = 0;
      if (sellPct > OVERSEAS_STOCK.maxSellPct) sellPct = OVERSEAS_STOCK.maxSellPct;
      sellPct = Math.round(sellPct * 10) / 10;
      if (hValue > 0 || Math.abs(hPnl) > 0 || sellPct > 0) anyData = true;
      var soldPnl = won(hPnl * sellPct / 100);
      var soldAmount = won(hValue * sellPct / 100);
      if (hPnl < 0) availableLoss += -hPnl;
      totalUnrealized += hPnl;
      holdingRows.push({
        name: hName, value: hValue, pnl: hPnl, sellPct: sellPct,
        usdValue: Math.round(hValue / fx), usdPnl: Math.round(hPnl / fx),
        soldPnl: soldPnl, soldAmount: soldAmount, soldUsd: Math.round(soldAmount / fx)
      });
    }

    /* (1) 지금 확정 세액 — 실현 손익만 반영 */
    var netRealized = realizedTotal + domestic;
    var taxableBefore = Math.max(0, netRealized - deduct);
    var deductionUsedBefore = Math.min(Math.max(0, netRealized), deduct);
    var before = overseasStockTaxOf(taxableBefore);

    /* (2) 입력한 매도 비율로 손익통산 후 */
    var harvestPnl = 0;
    for (var k = 0; k < holdingRows.length; k++) harvestPnl += holdingRows[k].soldPnl;
    var netAfter = netRealized + harvestPnl;
    var taxableAfter = Math.max(0, netAfter - deduct);
    var deductionUsedAfter = Math.min(Math.max(0, netAfter), deduct);
    var after = overseasStockTaxOf(taxableAfter);
    var saving = before.total - after.total;
    var savingRatePct = before.total > 0 ? saving / before.total * 100 : 0;

    /* (3) 손실 종목 전부 매도 (평가이익 종목은 그대로) */
    var allLossPnl = 0;
    for (var a = 0; a < holdingRows.length; a++) {
      if (holdingRows[a].pnl < 0) allLossPnl += holdingRows[a].pnl;
    }
    var netAll = netRealized + allLossPnl;
    var taxableAll = Math.max(0, netAll - deduct);
    var all = overseasStockTaxOf(taxableAll);
    var savingAll = before.total - all.total;

    /* (4) 절세 한도(250만 원 공제) 맞춤 — 세금 0원까지 필요한 추가 손실 역산 */
    var requiredLoss = Math.max(0, netRealized - deduct);
    var feasible = availableLoss >= requiredLoss;
    var shortfall = Math.max(0, requiredLoss - availableLoss);
    var alloc = [];
    var remaining = Math.min(requiredLoss, availableLoss);
    for (var b = 0; b < holdingRows.length; b++) {
      var h = holdingRows[b];
      var lossAbs = h.pnl < 0 ? -h.pnl : 0;
      var take = 0;
      if (lossAbs > 0 && remaining > 0) {
        take = Math.min(lossAbs, remaining);
        remaining -= take;
      }
      var ratioPct = lossAbs > 0 ? take / lossAbs * 100 : 0;
      var saleAmount = won(h.value * ratioPct / 100);
      alloc.push({
        name: h.name, lossAbs: lossAbs, value: h.value, take: take,
        ratioPct: ratioPct, saleAmount: saleAmount, saleUsd: Math.round(saleAmount / fx),
        needed: take > 0
      });
    }
    var targetNet = netRealized - Math.min(requiredLoss, availableLoss);
    var taxableTarget = Math.max(0, targetNet - deduct);
    var taxTarget = overseasStockTaxOf(taxableTarget).total;
    var maxSaving = before.total - taxTarget;
    var extraNeeded = Math.max(0, netAfter - deduct);

    var verdictKey = 'none';
    var verdictLabel = '—';
    if (anyData) {
      if (saving > 0) {
        verdictKey = 'good';
        verdictLabel = '절세 ' + comma(saving) + '원';
      } else if (saving < 0) {
        verdictKey = 'over';
        verdictLabel = '세금 ' + comma(-saving) + '원 증가';
      } else if (before.total === 0) {
        verdictKey = 'safe';
        verdictLabel = '공제 한도 이내';
      } else {
        verdictKey = 'warn';
        verdictLabel = '변동 없음';
      }
    }

    var warnings = [];
    if (anyData) {
      if (netRealized < 0) {
        warnings.push('올해 실현 손익이 순손실 ' + comma(-netRealized) + '원입니다. 양도차손은 다음 해로 이월되지 않습니다.');
      }
      if (before.total === 0 && netRealized >= 0) {
        warnings.push('이미 기본공제 ' + comma(deduct) + '원 범위 안이라 낼 세금이 없습니다. 쓰지 않은 공제는 다음 해로 넘어가지 않습니다.');
      }
      if (saving < 0) {
        warnings.push('매도 비율을 올린 이익 종목의 평가이익이 손실보다 커서 과세표준이 늘었습니다. 이익 종목 매도는 손실 통산 뒤에 검토하세요.');
      }
      if (requiredLoss > 0 && !feasible) {
        warnings.push('세금 0원까지 손실 ' + comma(requiredLoss) + '원이 필요한데 보유 손실은 ' + comma(availableLoss) + '원뿐입니다(' + comma(shortfall) + '원 부족). 국내 과세 주식(대주주·비상장) 손실이나 다른 해외주식 손실을 함께 검토하세요.');
      }
      if (requiredLoss > 0 && feasible && taxableAfter > 0) {
        warnings.push('지금 매도 비율이면 과세표준이 ' + comma(taxableAfter) + '원 남습니다. 아래 절세 한도 역산표를 참고해 손실 ' + comma(extraNeeded) + '원을 더 실현하면 세금이 0원이 됩니다.');
      }
      if (requiredLoss > 0 && feasible && taxableAfter === 0) {
        warnings.push('매도 비율을 맞춰 과세표준이 0원이 됐습니다. 기본공제 ' + comma(deduct) + '원을 다 채우고 세금을 0원으로 만들었습니다.');
      }
      if (deduct === 0) {
        warnings.push('기본공제를 0원으로 두어 250만 원 공제 없이 계산했습니다.');
      }
      for (var w = 0; w < holdingRows.length; w++) {
        if (holdingRows[w].pnl > 0 && holdingRows[w].sellPct > 0) {
          warnings.push('"' + holdingRows[w].name + '"은(는) 평가이익 종목입니다. 매도 비율 ' + holdingRows[w].sellPct + '%만큼 과세표준이 늘어납니다.');
        }
      }
    }

    return {
      valid: anyData,
      fx: fx,
      deduct: deduct,
      domestic: domestic,
      realizedRows: realizedRows,
      realizedTotal: realizedTotal,
      netRealized: netRealized,
      usdNetRealized: Math.round(netRealized / fx),
      deductionUsedBefore: deductionUsedBefore,
      taxableBefore: taxableBefore,
      incomeTaxBefore: before.incomeTax,
      localTaxBefore: before.localTax,
      taxBefore: before.total,
      usdTaxBefore: Math.round(before.total / fx),
      harvestPnl: harvestPnl,
      netAfter: netAfter,
      usdNetAfter: Math.round(netAfter / fx),
      deductionUsedAfter: deductionUsedAfter,
      taxableAfter: taxableAfter,
      incomeTaxAfter: after.incomeTax,
      localTaxAfter: after.localTax,
      taxAfter: after.total,
      usdTaxAfter: Math.round(after.total / fx),
      saving: saving,
      usdSaving: Math.round(saving / fx),
      savingRatePct: savingRatePct,
      allLossPnl: allLossPnl,
      netAll: netAll,
      taxableAll: taxableAll,
      taxAll: all.total,
      savingAll: savingAll,
      requiredLoss: requiredLoss,
      availableLoss: availableLoss,
      feasible: feasible,
      shortfall: shortfall,
      targetNet: targetNet,
      taxableTarget: taxableTarget,
      taxTarget: taxTarget,
      maxSaving: maxSaving,
      extraNeeded: extraNeeded,
      totalUnrealized: totalUnrealized,
      holdingRows: holdingRows,
      alloc: alloc,
      verdict: verdictLabel,
      verdictKey: verdictKey,
      verdictLabel: verdictLabel,
      warnings: warnings
    };
  }

  /* =========================================================
     44) 연차수당 · 미사용 연차 보상금 계산기 (annual-leave-pay.html)
     ---------------------------------------------------------
     근거: 근로기준법 제60조(연차 유급휴가)
           ① 1년간 80% 이상 출근 15일 ② 1년 미만·80% 미만 출근 1개월 개근 시 1일
           ④ 3년 이상 근속: 최초 1년 초과 계속 근로 연수 매 2년마다 1일 가산 (최대 25일)
           제61조(사용 촉진) · 제36조(퇴직 시 14일 이내 지급) · 제11조(5인 미만 미적용)
           시행령 제6조(통상임금) → 월급제 주 40시간제 통상시급 = 월 통상임금 ÷ 209시간
     · 1년 미만: 개근한 개월 수(최대 11일) / 1년 이상: 15 + floor((근속연수−1)/2), 최대 25일
     · 연차수당 = 미사용 연차 일수 × 1일 통상임금(통상시급 × 1일 소정근로시간)
     ========================================================= */
  var ANNUAL_LEAVE = {
    maxYears: 60,
    firstYearMaxDays: 11,
    baseDays: 15,
    maxDays: 25,
    defaultMonthHours: 209,
    maxMonthHours: 400,
    maxDayHours: 24,
    maxUnusedDays: 60,
    maxWage: 1000000000000
  };

  function alDaysInMonth(y, m) { /* m: 1~12 */ return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

  /** 'YYYY-MM-DD' UTC ms + n개월 (말일 보정: 1/31 + 1개월 → 2/28) */
  function alAddMonths(ms, n) {
    var d = new Date(ms);
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth();
    var day = d.getUTCDate();
    var total = m + n;
    var ny = y + Math.floor(total / 12);
    var nm = ((total % 12) + 12) % 12;
    var nd = Math.min(day, alDaysInMonth(ny, nm + 1));
    return Date.UTC(ny, nm, nd);
  }

  function alAddYears(ms, n) { return alAddMonths(ms, n * 12); }

  /** 근속연수별 법정 연차 일수 — 1년 15일, 3년 이상 매 2년 1일 가산, 최대 25일 */
  function annualLeaveDaysOf(years) {
    var y = Math.floor(toNum(years, 0));
    if (y < 1) return 0;
    var days = ANNUAL_LEAVE.baseDays + Math.floor((y - 1) / 2);
    if (days > ANNUAL_LEAVE.maxDays) days = ANNUAL_LEAVE.maxDays;
    return days;
  }

  /** 입사일·기준일 → 연차 발생 일수와 이번 연차연도 기간 (입사일 기준) */
  function annualLeaveAccrual(hire, base) {
    var hireMs = parseISODate(hire);
    var baseMs = parseISODate(base);
    if (hireMs === null || baseMs === null || baseMs < hireMs) return { valid: false };

    var fullYears = 0;
    var guard = 0;
    while (guard < ANNUAL_LEAVE.maxYears && alAddYears(hireMs, fullYears + 1) <= baseMs) {
      fullYears++;
      guard++;
    }

    var anchor = alAddYears(hireMs, fullYears);
    var fullMonths = 0;
    while (fullMonths < 11 && alAddMonths(anchor, fullMonths + 1) <= baseMs) fullMonths++;
    var monthAnchor = alAddMonths(anchor, fullMonths);
    var extraDays = Math.floor((baseMs - monthAnchor) / DAY_MS);

    var firstYear = fullYears < 1;
    var accruedDays;
    var periodStartMs;
    var nextMs;
    if (firstYear) {
      var monthsElapsed = 0;
      while (monthsElapsed < 11 && alAddMonths(hireMs, monthsElapsed + 1) <= baseMs) monthsElapsed++;
      accruedDays = Math.min(ANNUAL_LEAVE.firstYearMaxDays, monthsElapsed);
      periodStartMs = hireMs;
      nextMs = alAddYears(hireMs, 1);
    } else {
      accruedDays = annualLeaveDaysOf(fullYears);
      periodStartMs = alAddYears(hireMs, fullYears);
      nextMs = alAddYears(hireMs, fullYears + 1);
    }
    return {
      valid: true,
      hire: formatISODate(hireMs),
      base: formatISODate(baseMs),
      firstYear: firstYear,
      anniversaryCount: fullYears,
      accruedDays: accruedDays,
      nextAccrualDays: annualLeaveDaysOf(fullYears + 1),
      periodStart: formatISODate(periodStartMs),
      periodEnd: formatISODate(nextMs - DAY_MS),
      nextAccrualDate: formatISODate(nextMs),
      daysToNext: Math.floor((nextMs - baseMs) / DAY_MS),
      serviceYears: fullYears,
      serviceMonths: fullMonths,
      serviceDays: extraDays,
      totalDays: Math.floor((baseMs - hireMs) / DAY_MS)
    };
  }

  function annualLeavePayCalc(input) {
    input = input || {};
    var hire = String(input.hire == null ? '' : input.hire).trim();
    var base = String(input.base == null ? '' : input.base).trim();
    var mode = input.mode === 'daily' ? 'daily' : 'monthly';

    var dayHours = toNum(input.dayHours, 8);
    if (!(dayHours > 0)) dayHours = 8;
    if (dayHours > ANNUAL_LEAVE.maxDayHours) dayHours = ANNUAL_LEAVE.maxDayHours;
    var monthHours = toNum(input.monthHours, ANNUAL_LEAVE.defaultMonthHours);
    if (!(monthHours > 0)) monthHours = ANNUAL_LEAVE.defaultMonthHours;
    if (monthHours > ANNUAL_LEAVE.maxMonthHours) monthHours = ANNUAL_LEAVE.maxMonthHours;

    var monthlyWage = Math.min(nonNeg(input.monthlyWage), ANNUAL_LEAVE.maxWage);
    var dailyWageInput = Math.min(nonNeg(input.dailyWage), ANNUAL_LEAVE.maxWage);

    var unusedRaw = toNum(input.unusedDays, 0);
    if (unusedRaw < 0) unusedRaw = 0;
    if (unusedRaw > ANNUAL_LEAVE.maxUnusedDays) unusedRaw = ANNUAL_LEAVE.maxUnusedDays;
    var unusedDays = Math.round(unusedRaw * 10) / 10;

    var size = input.size === 'underFive' ? 'underFive' : 'fivePlus';
    var promote = !!input.promote;
    var quit = !!input.quit;

    var acc = annualLeaveAccrual(hire, base);
    var wage = mode === 'daily' ? dailyWageInput : monthlyWage;
    var valid = acc.valid && wage > 0;

    var hourlyWage = mode === 'daily' ? (dailyWageInput / dayHours) : (monthlyWage / monthHours);
    var dailyWage = mode === 'daily' ? dailyWageInput : hourlyWage * dayHours;
    var monthlyWageEquiv = mode === 'daily' ? (dailyWageInput * monthHours / dayHours) : monthlyWage;

    if (!valid) {
      var invalidReason = !acc.valid
        ? ((parseISODate(hire) === null || parseISODate(base) === null) ? 'date' : 'order')
        : 'wage';
      return {
        valid: false,
        reason: invalidReason,
        hire: hire,
        base: base,
        mode: mode,
        dayHours: dayHours,
        monthHours: monthHours,
        unusedDays: unusedDays,
        size: size,
        promote: promote,
        quit: quit,
        accruedDays: acc.valid ? acc.accruedDays : 0,
        firstYear: acc.valid ? acc.firstYear : false,
        serviceYears: acc.valid ? acc.serviceYears : 0,
        serviceMonths: acc.valid ? acc.serviceMonths : 0,
        serviceDays: acc.valid ? acc.serviceDays : 0,
        hourlyWage: 0,
        hourlyWageWon: 0,
        dailyWage: 0,
        dailyWageWon: 0,
        monthlyWageEquiv: 0,
        annualLeavePay: 0,
        usedDays: 0,
        overAccrued: false,
        verdict: '—',
        verdictKey: 'none',
        verdictLabel: '—',
        warnings: []
      };
    }

    var dailyWageWon = won(dailyWage);
    var pay = won(dailyWageWon * unusedDays);
    var usedDays = Math.max(0, Math.round((acc.accruedDays - unusedDays) * 10) / 10);
    var overAccrued = unusedDays > acc.accruedDays;

    var verdictKey = 'good';
    var verdictLabel = '청구 가능';
    if (size === 'underFive') {
      verdictKey = 'over';
      verdictLabel = '5인 미만 제외';
    } else if (unusedDays <= 0) {
      verdictKey = 'warn';
      verdictLabel = '미사용 없음';
    } else if (quit) {
      verdictKey = 'good';
      verdictLabel = '퇴직 정산 대상';
    } else if (promote) {
      verdictKey = 'warn';
      verdictLabel = '사용촉진 주의';
    }

    var warnings = [];
    if (size === 'underFive') {
      warnings.push('상시 5명 미만 사업장은 근로기준법 제60조 연차 유급휴가 의무가 적용되지 않습니다(근로기준법 제11조). 취업규칙·근로계약에서 정한 휴가가 있으면 그 기준으로 계산하세요.');
    }
    if (acc.firstYear) {
      warnings.push('입사 1년 미만은 매월 개근 시 1일씩 최대 11일이 발생하고, 입사일로부터 1년 안에 쓰지 않으면 소멸합니다. 1년이 되는 날 새로 15일이 발생합니다.');
    }
    if (overAccrued) {
      warnings.push('미사용 연차 ' + unusedDays + '일이 이번 연차연도 발생 일수 ' + acc.accruedDays + '일보다 많습니다. 회계연도 기준이거나 이월된 연차가 있다면 발생 일수를 확인하세요.');
    }
    if (promote && !quit && unusedDays > 0) {
      warnings.push('회사가 근로기준법 제61조 사용촉진 절차(서면 촉구·통보)를 적법하게 마쳤다면 쓰지 않은 연차의 보상 의무가 없습니다. 절차 없이 소멸시켰다면 수당을 청구할 수 있습니다.');
    }
    if (!promote && unusedDays > 0 && !quit && size !== 'underFive') {
      warnings.push('재직 중 미사용 연차는 발생일로부터 1년이 지나면 소멸합니다. 회사의 사용촉진이 없었다면 미사용 연차수당을 청구할 수 있고, 청구권 소멸시효는 3년입니다.');
    }
    if (quit && unusedDays > 0) {
      warnings.push('퇴사하면 남은 연차는 수당으로 정산받습니다. 퇴직일부터 14일 이내 지급이 원칙입니다(근로기준법 제36조).');
    }
    if (dayHours !== 8 || monthHours !== ANNUAL_LEAVE.defaultMonthHours) {
      warnings.push('소정근로시간을 기본값(1일 8시간·월 209시간)과 다르게 적용했습니다. 단시간·교대 근무는 실제 소정근로시간을 넣으세요.');
    }

    return {
      valid: true,
      hire: acc.hire,
      base: acc.base,
      mode: mode,
      dayHours: dayHours,
      monthHours: monthHours,
      monthlyWage: monthlyWage,
      dailyWageInput: dailyWageInput,
      unusedDays: unusedDays,
      size: size,
      promote: promote,
      quit: quit,
      firstYear: acc.firstYear,
      anniversaryCount: acc.anniversaryCount,
      accruedDays: acc.accruedDays,
      usedDays: usedDays,
      overAccrued: overAccrued,
      periodStart: acc.periodStart,
      periodEnd: acc.periodEnd,
      nextAccrualDate: acc.nextAccrualDate,
      nextAccrualDays: acc.nextAccrualDays,
      daysToNext: acc.daysToNext,
      serviceYears: acc.serviceYears,
      serviceMonths: acc.serviceMonths,
      serviceDays: acc.serviceDays,
      totalDays: acc.totalDays,
      hourlyWage: hourlyWage,
      hourlyWageWon: won(hourlyWage),
      dailyWage: dailyWage,
      dailyWageWon: dailyWageWon,
      monthlyWageEquiv: won(monthlyWageEquiv),
      annualLeavePay: pay,
      verdict: verdictLabel,
      verdictKey: verdictKey,
      verdictLabel: verdictLabel,
      warnings: warnings
    };
  }

  /* =========================================================
     월세 세액공제 · 전세대출 이자 소득공제 비교 (rent-tax-credit.html)
     ---------------------------------------------------------
     - 조세특례제한법 제95조의2(2026년 귀속): 총급여 8,000만 원·종합소득금액 7,000만 원 이하
       공제율 17%(총급여 5,500만·종합소득 4,500만 원 이하) / 15%, 월세 연 1,000만 원 한도
     - 2027.1.1. 지급분부터 한도 1,400만 원, 청년(만 15~34세) 17%(2026.12.2. 국회 통과)
     - 전세대출: 소득세법 제52조 제4항 — 주택임차차입금 원리금 상환액의 40%,
       주택청약종합저축 소득공제와 합산 연 400만 원 한도
     ========================================================= */
  var RENT_TAX_CREDIT = {
    salaryLimit: 80000000,
    salaryHighRateLimit: 55000000,
    comprehensiveLimit: 70000000,
    comprehensiveHighRateLimit: 45000000,
    rateHighPct: 17,
    rateLowPct: 15,
    rentCap: 10000000,
    nextRentCap: 14000000,
    youthAgeMin: 15,
    youthAgeMax: 34,
    localTaxRatePct: 10,
    jeonseDeductRatePct: 40,
    jeonseDeductCap: 4000000
  };

  function rentHouseholdOf(v) {
    var s = String(v == null ? 'head' : v);
    if (s === 'member' || s === 'owner') return s;
    return 'head';
  }

  /** 전세대출(주택임차차입금) 원리금 상환액 소득공제 — 원리금의 40%, 청약저축 공제와 합산 연 400만 원 */
  function jeonseLoanDeductCalc(input) {
    input = input || {};
    var repay = Math.max(0, toNum(input.repay, 0));
    var savings = Math.max(0, Math.min(RENT_TAX_CREDIT.jeonseDeductCap, toNum(input.savings, 0)));
    var ratePct = Math.max(0, Math.min(45, toNum(input.marginalRatePct, 15)));
    var raw = won(repay * RENT_TAX_CREDIT.jeonseDeductRatePct / 100);
    var capRemain = Math.max(0, RENT_TAX_CREDIT.jeonseDeductCap - savings);
    var deduct = Math.min(raw, capRemain);
    var capped = raw > capRemain;
    var income = Math.round(deduct * ratePct / 100);
    var local = Math.round(income * RENT_TAX_CREDIT.localTaxRatePct / 100);
    return {
      repay: repay,
      raw: raw,
      savings: savings,
      capRemain: capRemain,
      deduct: won(deduct),
      capped: capped,
      marginalRatePct: ratePct,
      income: income,
      local: local,
      total: income + local,
      valid: repay > 0
    };
  }

  function rentTaxCreditCalc(input) {
    input = input || {};
    var salary = Math.max(0, toNum(input.salary, 0));
    var otherIncome = Math.max(0, toNum(input.otherIncome, 0));
    var rentMonthly = Math.max(0, toNum(input.rentMonthly, 0));
    var months = Math.floor(Math.max(0, Math.min(12, toNum(input.months, 12))));
    var household = rentHouseholdOf(input.household);
    var memberEligible = !!input.memberEligible;
    var houseOk = (input.houseOk == null) ? true : !!input.houseOk;
    var threeKids = !!input.threeKids;
    var movedIn = (input.movedIn == null) ? true : !!input.movedIn;
    var age = Math.max(0, toNum(input.age, 0));
    var taxDue = Math.max(0, toNum(input.taxDue, 0));
    var marginalRaw = input.marginalRate;
    var marginalAuto = (marginalRaw == null || marginalRaw === '' || String(marginalRaw) === 'auto');
    var marginalRatePct = marginalAuto
      ? (salary > 0 ? estimatedMarginalRatePct(salary) : 15)
      : Math.max(0, Math.min(45, toNum(marginalRaw, 15)));
    var jeonseRepay = Math.max(0, toNum(input.jeonseRepay, 0));
    var jeonseSavings = Math.max(0, toNum(input.jeonseSavings, 0));

    if (!(salary > 0) || !(rentMonthly > 0) || !(months > 0)) {
      return {
        valid: false,
        reason: !(salary > 0) ? 'salary' : 'rent',
        salary: salary, rentMonthly: rentMonthly, months: months,
        warnings: [], verdictKey: 'none', verdictLabel: '—'
      };
    }

    var earnedDeduction = earnedIncomeDeduction(salary);
    var earnedIncome = Math.max(0, salary - earnedDeduction);
    var comprehensive = earnedIncome + otherIncome;
    var salaryOK = salary <= RENT_TAX_CREDIT.salaryLimit;
    var compOK = comprehensive <= RENT_TAX_CREDIT.comprehensiveLimit;
    var incomeOK = salaryOK && compOK;
    var ratePct = 0;
    if (incomeOK) {
      ratePct = (salary <= RENT_TAX_CREDIT.salaryHighRateLimit && comprehensive <= RENT_TAX_CREDIT.comprehensiveHighRateLimit)
        ? RENT_TAX_CREDIT.rateHighPct : RENT_TAX_CREDIT.rateLowPct;
    }
    var householdOK = household === 'head' || (household === 'member' && memberEligible);
    var houseFinal = houseOk || threeKids;
    var annualRent = rentMonthly * months;
    var cappedRent = Math.min(annualRent, RENT_TAX_CREDIT.rentCap);
    var capApplied = annualRent > RENT_TAX_CREDIT.rentCap;
    var eligible = incomeOK && householdOK && houseFinal && movedIn;
    var credit = eligible ? won(cappedRent * ratePct / 100) : 0;
    var appliedCredit = credit;
    var taxLimited = false;
    if (eligible && taxDue > 0 && credit > taxDue) {
      appliedCredit = taxDue;
      taxLimited = true;
    }
    var localSave = Math.round(appliedCredit * RENT_TAX_CREDIT.localTaxRatePct / 100);
    var totalSave = appliedCredit + localSave;

    /* 2027년 1월 1일 이후 지급분 미리보기 — 한도 1,400만 원, 청년(만 15~34세) 17% */
    var youth = age >= RENT_TAX_CREDIT.youthAgeMin && age <= RENT_TAX_CREDIT.youthAgeMax;
    var nextCappedRent = Math.min(annualRent, RENT_TAX_CREDIT.nextRentCap);
    var nextRatePct = youth ? RENT_TAX_CREDIT.rateHighPct : ratePct;
    var nextCredit = eligible ? won(nextCappedRent * nextRatePct / 100) : 0;

    var jeonse = jeonseLoanDeductCalc({ repay: jeonseRepay, savings: jeonseSavings, marginalRatePct: marginalRatePct });
    var hasJeonse = jeonse.deduct > 0;
    var better = 'none';
    if (eligible && totalSave > 0 && hasJeonse) {
      better = totalSave > jeonse.total ? 'rent' : (jeonse.total > totalSave ? 'jeonse' : 'tie');
    } else if (eligible && totalSave > 0) {
      better = 'rent';
    } else if (hasJeonse) {
      better = 'jeonse';
    }

    var warnings = [];
    if (household === 'owner') {
      warnings.push('2026년 12월 31일 기준 무주택 세대가 아니면 공제 대상이 아닙니다. 연도 중 주택을 취득하면 그해 월세 전액이 공제 대상에서 빠집니다.');
    }
    if (household === 'member' && !memberEligible) {
      warnings.push('세대원은 세대주가 주택 관련 공제(월세 세액공제·주택임차차입금·장기주택저당·청약저축)를 받지 않는 경우에만 공제받을 수 있습니다.');
    }
    if (!houseFinal) {
      warnings.push('공제 대상 주택은 전용면적 85㎡ 이하(수도권·도시지역 외 읍·면 100㎡) 또는 기준시가 4억 원 이하입니다. 자녀·손자녀가 3명 이상이면 100㎡ 이하까지 인정됩니다.');
    }
    if (!movedIn) {
      warnings.push('임대차계약증서 주소지와 주민등록표 등본 주소지가 같아야 합니다(전입신고 필수).');
    }
    if (!salaryOK) {
      warnings.push('총급여가 8,000만 원을 초과해 월세 세액공제 대상이 아닙니다.');
    } else if (!compOK) {
      warnings.push('종합소득금액이 7,000만 원을 초과해 대상이 아닙니다(근로 외 소득 포함).');
    } else if (ratePct === RENT_TAX_CREDIT.rateLowPct) {
      if (salary > RENT_TAX_CREDIT.salaryHighRateLimit) {
        warnings.push('총급여가 5,500만 원을 초과해 공제율 15%가 적용됩니다.');
      } else {
        warnings.push('종합소득금액이 4,500만 원을 초과해 공제율 15%가 적용됩니다.');
      }
    }
    if (capApplied) {
      warnings.push('연간 월세가 1,000만 원을 넘어 초과분 ' + comma(annualRent - cappedRent) + '원은 공제 대상에서 제외했습니다(한도 연 1,000만 원).');
    }
    if (taxLimited) {
      warnings.push('공제 전 결정세액(' + comma(taxDue) + '원)이 공제액보다 적어 실제 세액공제는 결정세액까지만 적용됩니다.');
    }

    var verdictKey = 'none';
    var verdictLabel = '—';
    if (eligible) {
      verdictKey = 'safe';
      verdictLabel = ratePct + '% 적용';
    } else {
      verdictKey = 'over';
      verdictLabel = '공제 대상 아님';
    }

    return {
      valid: true,
      salary: salary,
      otherIncome: otherIncome,
      earnedDeduction: earnedDeduction,
      earnedIncome: earnedIncome,
      comprehensive: won(comprehensive),
      salaryOK: salaryOK,
      compOK: compOK,
      incomeOK: incomeOK,
      household: household,
      householdOK: householdOK,
      memberEligible: memberEligible,
      houseOk: houseOk,
      threeKids: threeKids,
      houseFinal: houseFinal,
      movedIn: movedIn,
      eligible: eligible,
      ratePct: ratePct,
      rentMonthly: rentMonthly,
      months: months,
      annualRent: annualRent,
      cappedRent: cappedRent,
      capApplied: capApplied,
      credit: appliedCredit,
      creditFull: credit,
      taxDue: taxDue,
      taxLimited: taxLimited,
      localSave: localSave,
      totalSave: totalSave,
      age: age,
      youth: youth,
      nextCappedRent: nextCappedRent,
      nextRatePct: nextRatePct,
      nextCredit: nextCredit,
      marginalRatePct: marginalRatePct,
      marginalAuto: marginalAuto,
      jeonse: jeonse,
      hasJeonse: hasJeonse,
      better: better,
      warnings: warnings,
      verdictKey: verdictKey,
      verdictLabel: verdictLabel
    };
  }

  /* =========================================================
     학자금대출 상환 (student-loan.html)
     ---------------------------------------------------------
     - 취업 후 상환(ICL): 취업 후 학자금 상환 특별법 제18조, 같은 법 시행령 제10조
       의무상환액 = (연간 소득금액 − 상환기준소득) × 상환율(학부 20%·대학원 25%)
                    − 해당 소득 귀속연도의 자발적 상환액
       소득금액이 기준을 넘으면 최소 연 36만 원(최소부담의무상환액), 남은 원리금 한도
       2026년 귀속: 총급여 3,037만 원 = 소득금액 2,056만 원(교육부 고시 제2026-12호)
       2027년 귀속: 총급여 3,240만 원(국무조정실 2026.12.11.), 소득금액 환산 2,229만 원(고시 전 추정)
     - 일반 상환: 거치기간 이자만 납부, 상환기간 원리금균등·원금균등(거치 10년+상환 10년 이내)
       금리 1.70% 고정(2026학년도 2학기 고시, 2027학년도 1학기 미고시)
     ========================================================= */
  var STUDENT_LOAN = {
    ratePctDefault: 1.7,
    iclUndergradPct: 20,
    iclGradPct: 25,
    iclMinAnnual: 360000,
    maxGraceYears: 10,
    maxRepayYears: 10,
    years: {
      '2026': { key: '2026', label: '2026년 귀속', grossThreshold: 30370000, incomeThreshold: 20560000, official: true },
      '2027': { key: '2027', label: '2027년 귀속', grossThreshold: 32400000, incomeThreshold: 22290000, official: false }
    }
  };

  function iclAnnualFor(cfg, annualIncome, ratePct, voluntary, remaining) {
    var excess = Math.max(0, annualIncome - cfg.incomeThreshold);
    var over = annualIncome > cfg.incomeThreshold;
    var rawAmount = over ? Math.round(excess * ratePct / 100) : 0;
    var minApplied = over && rawAmount < STUDENT_LOAN.iclMinAnnual;
    var base = over ? Math.max(rawAmount, STUDENT_LOAN.iclMinAnnual) : 0;
    var afterVoluntary = Math.max(0, base - voluntary);
    var cappedByRemaining = remaining > 0 && afterVoluntary > remaining;
    var finalAnnual = cappedByRemaining ? remaining : afterVoluntary;
    return {
      excess: excess, over: over, rawAmount: rawAmount, minApplied: minApplied,
      base: base, afterVoluntary: afterVoluntary, cappedByRemaining: cappedByRemaining,
      finalAnnual: finalAnnual
    };
  }

  function studentLoanIclCalc(input) {
    input = input || {};
    var year = String(input.year) === '2026' ? '2026' : '2027';
    var gross = Math.max(0, toNum(input.grossSalary, 0));
    var other = Math.max(0, toNum(input.otherIncome, 0));
    var grad = !!input.grad;
    var voluntary = Math.max(0, toNum(input.voluntary, 0));
    var remaining = Math.max(0, toNum(input.remaining, 0));
    var ratePct = grad ? STUDENT_LOAN.iclGradPct : STUDENT_LOAN.iclUndergradPct;
    var earnedDeduction = gross > 0 ? earnedIncomeDeduction(gross) : 0;
    var earnedIncome = Math.max(0, gross - earnedDeduction);
    var annualIncome = earnedIncome + other;

    if (!(annualIncome > 0)) {
      return {
        valid: false, reason: 'income', year: year, grad: grad, ratePct: ratePct,
        warnings: [], verdictKey: 'none', verdictLabel: '—'
      };
    }

    var cfg = STUDENT_LOAN.years[year];
    var cur = iclAnnualFor(cfg, annualIncome, ratePct, voluntary, remaining);
    var otherKey = year === '2027' ? '2026' : '2027';
    var otherCfg = STUDENT_LOAN.years[otherKey];
    var otherRes = iclAnnualFor(otherCfg, annualIncome, ratePct, voluntary, remaining);
    var monthly = Math.round(cur.finalAnnual / 12);
    var changed = otherRes.finalAnnual - cur.finalAnnual;

    var warnings = [];
    if (year === '2027') {
      warnings.push('2027년 상환기준소득 3,240만 원(총급여 기준, 국무조정실 2026.12.11.)의 소득금액 환산치 2,229만 원은 교육부 고시 전 추정치입니다. 고시가 나오면 달라질 수 있습니다.');
    }
    if (!cur.over) {
      warnings.push('연간 소득금액 ' + comma(annualIncome) + '원이 상환기준소득 ' + comma(cfg.incomeThreshold) +
        '원 이하라 의무상환액은 0원입니다(총급여 기준 약 ' + comma(cfg.grossThreshold) + '원).');
    } else if (cur.minApplied) {
      warnings.push('계산한 의무상환액 ' + comma(cur.rawAmount) + '원이 최소부담의무상환액(연 36만 원)보다 적어 연 36만 원이 적용됩니다.');
    }
    if (cur.over && voluntary > 0 && cur.base <= voluntary) {
      warnings.push('자발적 상환액(' + comma(voluntary) + '원)이 의무상환액 이상이라 올해 통지되는 의무상환액은 0원입니다.');
    }
    if (cur.cappedByRemaining) {
      warnings.push('남은 대출원리금(' + comma(remaining) + '원) 한도 안에서만 상환하므로 ' + comma(cur.finalAnnual) + '원을 적용했습니다.');
    }
    if (grad) {
      warnings.push('대학원 대출은 상환율 25%입니다. 학부·대학원 대출이 모두 남아 있으면 원칙적으로 25%를 적용하고, 대학원 원리금을 먼저 상환해 잔액이 25% 계산액보다 작아지면 20%를 적용합니다(시행령 제10조).');
    }

    var verdictKey = 'none';
    var verdictLabel = '—';
    if (cur.finalAnnual > 0) {
      verdictKey = 'warn';
      verdictLabel = '의무상환 대상';
    } else {
      verdictKey = 'safe';
      verdictLabel = '의무상환 없음';
    }

    return {
      valid: true,
      year: year,
      yearLabel: cfg.label,
      otherYear: otherKey,
      grossSalary: gross,
      otherIncome: other,
      earnedDeduction: earnedDeduction,
      earnedIncome: earnedIncome,
      annualIncome: annualIncome,
      threshold: cfg.incomeThreshold,
      grossThreshold: cfg.grossThreshold,
      thresholdOfficial: cfg.official,
      ratePct: ratePct,
      grad: grad,
      excess: cur.excess,
      over: cur.over,
      rawAmount: cur.rawAmount,
      minApplied: cur.minApplied,
      base: cur.base,
      voluntary: voluntary,
      afterVoluntary: cur.afterVoluntary,
      cappedByRemaining: cur.cappedByRemaining,
      finalAnnual: cur.finalAnnual,
      monthly: monthly,
      otherFinal: otherRes.finalAnnual,
      changeAmount: changed,
      warnings: warnings,
      verdictKey: verdictKey,
      verdictLabel: verdictLabel
    };
  }

  function studentLoanRepayCalc(input) {
    input = input || {};
    var principal = Math.max(0, toNum(input.principal, 0));
    var ratePct = Math.max(0, Math.min(20, toNum(input.ratePct, STUDENT_LOAN.ratePctDefault)));
    var graceYears = Math.max(0, Math.min(STUDENT_LOAN.maxGraceYears, Math.floor(toNum(input.graceYears, 0))));
    var repayYears = Math.max(1, Math.min(STUDENT_LOAN.maxRepayYears, Math.floor(toNum(input.repayYears, 10))));
    var method = String(input.method) === 'equalPrincipal' ? 'equalPrincipal' : 'equalPayment';

    if (!(principal > 0)) {
      return { valid: false, reason: 'principal', method: method, warnings: [], verdictKey: 'none', verdictLabel: '—' };
    }

    var i = ratePct / 100 / 12;
    var n = repayYears * 12;
    var monthly, firstMonthly, lastMonthly, phaseInterest;
    if (method === 'equalPrincipal') {
      var pr = principal / n;
      firstMonthly = pr + principal * i;
      lastMonthly = pr + pr * i;
      monthly = firstMonthly;
      phaseInterest = principal * i * (n + 1) / 2;
    } else {
      monthly = i === 0 ? principal / n : principal * i / (1 - Math.pow(1 + i, -n));
      firstMonthly = monthly;
      lastMonthly = monthly;
      phaseInterest = monthly * n - principal;
    }
    var graceMonthlyInterest = principal * i;
    var graceInterest = graceMonthlyInterest * graceYears * 12;
    var totalInterest = Math.round(phaseInterest + graceInterest);
    var totalPay = Math.round(principal) + totalInterest;

    var warnings = [];
    if (graceYears > 0) {
      warnings.push('거치기간 ' + graceYears + '년 동안에는 원금은 그대로이고 이자만 매달 납부합니다(월 ' + comma(Math.round(graceMonthlyInterest)) + '원, 거치기간 이자 합계 ' + comma(Math.round(graceInterest)) + '원).');
    }
    if (ratePct === 0) {
      warnings.push('금리 0%로 가정했습니다. 실제 학자금대출 기본금리는 연 1.7%(2026학년도 2학기 고시)입니다.');
    }

    var verdictKey = 'safe';
    var verdictLabel = method === 'equalPrincipal'
      ? '첫 달 ' + comma(Math.round(firstMonthly)) + '원'
      : '월 ' + comma(Math.round(monthly)) + '원';

    return {
      valid: true,
      principal: principal,
      ratePct: ratePct,
      graceYears: graceYears,
      repayYears: repayYears,
      method: method,
      months: n,
      monthly: Math.round(monthly),
      firstMonthly: Math.round(firstMonthly),
      lastMonthly: Math.round(lastMonthly),
      graceMonthlyInterest: Math.round(graceMonthlyInterest),
      phaseInterest: Math.round(phaseInterest),
      graceInterest: Math.round(graceInterest),
      totalInterest: totalInterest,
      totalPay: totalPay,
      warnings: warnings,
      verdictKey: verdictKey,
      verdictLabel: verdictLabel
    };
  }

  /* =========================================================
     축의금 · 부의금(경조사비) 적정액 (congrat-money.html)
     ---------------------------------------------------------
     - 결혼식 축의금 / 장례식 부의금
     - 관계별 기본액(참석+식사): 가족·친척 30만 / 절친 20만 / 직장동료 15만(부의금 10만) /
       지인·동창 10만 / 거래처·업무 20만
     - 식사 안 하면 식대 차감(축의금 5만·부의금 3만), 불참이면 기본액의 60%(부의금 50%)
     - 연령·상황: 학생 50% · 사회초년생 70% · 직장인 100% · 여유(고소득) 125%
     - 받은 이력: 내가 받은 금액 이상은 돌려주는 것을 기본으로 함
     - 관용 금액 래더(3·5·7·10·15·20·30·50·100만) / 홀수 관행 래더(3·5·7·9·11·15·21·31·51·101만)
     ========================================================= */
  var CONGRAT = {
    events: {
      wedding: {
        key: 'wedding', label: '축의금', title: '결혼식 축의금', korean: '축 결혼',
        mealCut: 50000, absentRate: 0.6,
        envelope: '祝 結婚 · 축 결혼', envelopeAlt: '祝 華婚 · 축 화혼',
        tip: '흰색 봉투 앞면 중앙에 "축 결혼"을 세로로 쓰고, 뒷면 왼쪽 아래에 소속과 이름을 적습니다.'
      },
      funeral: {
        key: 'funeral', label: '부의금', title: '장례식 부의금', korean: '근조',
        mealCut: 30000, absentRate: 0.5,
        envelope: '謹弔 · 근조', envelopeAlt: '哀悼 · 애도',
        tip: '흰색 봉투 앞면에 "근조" 또는 "삼가 고인의 명복을 빕니다"를 쓰고, 뒷면 왼쪽 아래에 소속과 이름을 적습니다.'
      }
    },
    relations: {
      wedding: [
        { key: 'family', label: '가족·친척', base: 300000, note: '형제·자매, 가까운 친척' },
        { key: 'best', label: '절친·친구', base: 200000, note: '오래된 친구·가까운 친척' },
        { key: 'colleague', label: '직장동료', base: 150000, note: '같은 팀·자주 보는 동료' },
        { key: 'acquaintance', label: '지인·동창', base: 100000, note: '가끔 연락하는 사이' },
        { key: 'business', label: '거래처·업무', base: 200000, note: '직무 관련이면 청탁금지법 주의' }
      ],
      funeral: [
        { key: 'family', label: '가족·친척', base: 300000, note: '형제·자매, 가까운 친척' },
        { key: 'best', label: '절친·친구', base: 200000, note: '오래된 친구·가까운 친척' },
        { key: 'colleague', label: '직장동료', base: 100000, note: '같은 팀·자주 보는 동료' },
        { key: 'acquaintance', label: '지인·동창', base: 100000, note: '가끔 연락하는 사이' },
        { key: 'business', label: '거래처·업무', base: 200000, note: '직무 관련이면 청탁금지법 주의' }
      ]
    },
    status: [
      { key: 'student', label: '학생', mult: 0.5 },
      { key: 'junior', label: '사회초년생', mult: 0.7 },
      { key: 'general', label: '직장인', mult: 1 },
      { key: 'senior', label: '여유(고소득)', mult: 1.25 }
    ],
    ladder: [30000, 50000, 70000, 100000, 150000, 200000, 300000, 500000, 1000000],
    oddLadder: [30000, 50000, 70000, 90000, 110000, 150000, 210000, 310000, 510000, 1010000],
    minAmount: 30000,
    receivedLadder: [50000, 100000, 150000, 200000, 300000, 500000]
  };

  function congratRelationOf(eventKey, relKey) {
    var list = CONGRAT.relations[eventKey] || CONGRAT.relations.wedding;
    var key = String(relKey == null ? 'colleague' : relKey);
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) return list[i];
    }
    return list[2];
  }

  function congratStatusOf(statusKey) {
    var key = String(statusKey == null ? 'general' : statusKey);
    for (var i = 0; i < CONGRAT.status.length; i++) {
      if (CONGRAT.status[i].key === key) return CONGRAT.status[i];
    }
    return CONGRAT.status[2];
  }

  /** 금액을 래더의 다음 금액 이상으로 올림. 래더 최대액을 넘으면 10만 원 단위로 올림 */
  function congratSnap(amount, ladder) {
    for (var i = 0; i < ladder.length; i++) {
      if (ladder[i] >= amount) return ladder[i];
    }
    return Math.ceil(amount / 100000) * 100000;
  }

  function congratMoneyCalc(input) {
    input = input || {};
    var eventKey = input.event === 'funeral' ? 'funeral' : 'wedding';
    var ev = CONGRAT.events[eventKey];
    var rel = congratRelationOf(eventKey, input.relation);
    var st = congratStatusOf(input.status);
    var attend = input.attend !== false;
    var meal = input.meal !== false;
    var odd = !!input.odd;
    var received = Math.max(0, won(toNum(input.received, 0)));

    var base = rel.base;
    var afterMeal;
    if (!attend) afterMeal = won(base * ev.absentRate);
    else if (!meal) afterMeal = Math.max(CONGRAT.minAmount, base - ev.mealCut);
    else afterMeal = base;
    var afterStatus = Math.max(CONGRAT.minAmount, won(afterMeal * st.mult));
    var beforeHistory = afterStatus;
    var historyFloor = received > 0 ? congratSnap(received, odd ? CONGRAT.oddLadder : CONGRAT.ladder) : 0;
    var target = Math.max(afterStatus, received);
    var ladder = odd ? CONGRAT.oddLadder : CONGRAT.ladder;
    var recommended = Math.max(congratSnap(target, ladder), historyFloor);
    var idx = ladder.indexOf(recommended);
    var minAmount, maxAmount;
    if (idx >= 0) {
      minAmount = idx > 0 ? ladder[idx - 1] : recommended;
      maxAmount = idx < ladder.length - 1 ? ladder[idx + 1] : recommended;
    } else {
      minAmount = ladder[ladder.length - 1];
      maxAmount = recommended;
    }
    var raisedByHistory = received > 0 && recommended > congratSnap(afterStatus, ladder);
    var historyApplied = raisedByHistory;

    var warnings = [];
    if (eventKey === 'wedding' && rel.key === 'business') {
      warnings.push('거래처·업무 관계라면 상대가 공직자·교원·언론인 등일 때 청탁금지법상 허용되는 축의금·조의금은 5만 원(화환·조화 10만 원)입니다. 공공기관은 기관별로 더 엄격한 기준을 둘 수 있습니다.');
    }
    if (!attend) {
      warnings.push('참석하지 못하는 경우에는 기본액의 ' + Math.round(ev.absentRate * 100) + '%로 계산했습니다. 식사 여부는 반영하지 않았습니다.');
    }
    if (raisedByHistory) {
      warnings.push('내가 받은 금액(' + comma(received) + '원) 이상으로 맞추느라 ' + comma(recommended) + '원을 권합니다.');
    }
    if (odd) {
      warnings.push('홀수 관행(3·5·7·9만 원…)은 지역·가족관습에 따라 다릅니다. 받은 금액이 홀수 관습 금액과 다르면 그 금액 이상으로 올려 계산했습니다.');
    }
    if (st.key === 'student') {
      warnings.push('학생·미취업자는 관계와 참석 여부에 따라 3만~5만 원 수준도 충분합니다.');
    }

    return {
      valid: true,
      event: eventKey,
      eventLabel: ev.label,
      eventTitle: ev.title,
      eventKorean: ev.korean,
      relation: rel.key,
      relationLabel: rel.label,
      relationBase: base,
      attend: attend,
      meal: meal,
      status: st.key,
      statusLabel: st.label,
      statusMult: st.mult,
      afterMeal: afterMeal,
      afterStatus: afterStatus,
      beforeHistory: beforeHistory,
      received: received,
      odd: odd,
      ladder: ladder,
      target: target,
      recommended: recommended,
      minAmount: minAmount,
      maxAmount: maxAmount,
      historyApplied: historyApplied,
      raisedByHistory: raisedByHistory,
      envelope: ev.envelope,
      envelopeAlt: ev.envelopeAlt,
      tip: ev.tip,
      verdictKey: 'safe',
      verdictLabel: ev.label + ' ' + comma(recommended) + '원',
      warnings: warnings
    };
  }

  /* =========================================================
     기준 중위소득 · 복지 지원금 자격 간편 체크 (median-income.html)
     ---------------------------------------------------------
     - 2026년: 보건복지부 고시 제2025-135호 (2026.1.1. 시행)
       1인 2,564,238 / 2인 4,199,292 / 3인 5,359,036 / 4인 6,494,738 /
       5인 7,556,719 / 6인 8,555,952 / 7인 9,515,150, 8인 이상 +959,198원/인
     - 2027년: 보건복지부 고시 제2026-157호 (2027.1.1. 시행, 6.70% 인상)
       1인 2,736,042 / 2인 4,480,645 / 3인 5,718,091 / 4인 6,929,885 /
       5인 8,063,019 / 6인 9,129,201 / 7인 10,152,665, 8인 이상 +1,023,464원/인
     - 급여 선정기준: 생계급여 32% · 의료급여 40% · 주거급여 48% · 교육급여 50% ·
       차상위계층 50%(수급자 제외)
     ========================================================= */
  var MEDIAN_INCOME = {
    years: {
      '2026': { label: '2026년', source: '보건복지부 고시 제2025-135호',
        base: [0, 2564238, 4199292, 5359036, 6494738, 7556719, 8555952, 9515150], step: 959198 },
      '2027': { label: '2027년', source: '보건복지부 고시 제2026-157호',
        base: [0, 2736042, 4480645, 5718091, 6929885, 8063019, 9129201, 10152665], step: 1023464 }
    },
    rates: [
      { key: 'basic', pct: 32, label: '생계급여', full: '생계급여 대상' },
      { key: 'medical', pct: 40, label: '의료급여', full: '의료급여 대상' },
      { key: 'housing', pct: 48, label: '주거급여', full: '주거급여 대상' },
      { key: 'education', pct: 50, label: '교육급여·차상위', full: '교육급여·차상위 구간' },
      { key: 'b60', pct: 60, label: '60% 이하', full: '중위 60% 이하 구간' },
      { key: 'b100', pct: 100, label: '100% 이하', full: '중위 100% 이하 구간' },
      { key: 'b150', pct: 150, label: '150% 이하', full: '중위 150% 이하 구간' }
    ],
    maxHousehold: 10
  };

  function medianIncomeBase(yearKey, household) {
    var y = MEDIAN_INCOME.years[String(yearKey)] || MEDIAN_INCOME.years['2027'];
    var n = Math.floor(toNum(household, 1));
    if (!(n >= 1)) n = 1;
    if (n > MEDIAN_INCOME.maxHousehold) n = MEDIAN_INCOME.maxHousehold;
    if (n <= 7) return y.base[n];
    return y.base[7] + y.step * (n - 7);
  }

  function medianIncomeThreshold(yearKey, household, pct) {
    var base = medianIncomeBase(yearKey, household);
    return Math.round(base * toNum(pct, 0) / 100);
  }

  function medianIncomeCalc(input) {
    input = input || {};
    var yearKey = String(input.year) === '2026' ? '2026' : '2027';
    var otherKey = yearKey === '2027' ? '2026' : '2027';
    var y = MEDIAN_INCOME.years[yearKey];
    var household = Math.floor(toNum(input.household, 1));
    if (!(household >= 1)) household = 1;
    if (household > MEDIAN_INCOME.maxHousehold) household = MEDIAN_INCOME.maxHousehold;
    var income = won(nonNeg(input.income));
    if (income <= 0) return { valid: false, reason: 'income' };

    var base = medianIncomeBase(yearKey, household);
    var baseOther = medianIncomeBase(otherKey, household);
    var raiseAmount = base - baseOther;
    var raisePct = Math.round((base / baseOther - 1) * 1000) / 10;

    var thresholds = {};
    var eligible = {};
    for (var i = 0; i < MEDIAN_INCOME.rates.length; i++) {
      var r = MEDIAN_INCOME.rates[i];
      thresholds[r.key] = medianIncomeThreshold(yearKey, household, r.pct);
      eligible[r.key] = income <= thresholds[r.key];
    }
    eligible.semi = income <= thresholds.education;

    var ratioPct = Math.round((income / base * 100) * 10) / 10;

    var bandIndex = -1;
    for (var b = 0; b < MEDIAN_INCOME.rates.length; b++) {
      if (eligible[MEDIAN_INCOME.rates[b].key]) { bandIndex = b; break; }
    }
    var band = bandIndex >= 0 ? MEDIAN_INCOME.rates[bandIndex] : null;
    var bandKey = band ? band.key : 'over';
    var bandLabel = band ? band.full : '중위 150% 초과';
    var bandPct = band ? band.pct : null;
    var bandThreshold = band ? thresholds[band.key] : thresholds.b150;

    var nextPct = null, nextThreshold = null, nextGap = null, nextLabel = null;
    if (bandIndex >= 0 && bandIndex < MEDIAN_INCOME.rates.length - 1) {
      var nb = MEDIAN_INCOME.rates[bandIndex + 1];
      nextPct = nb.pct;
      nextThreshold = thresholds[nb.key];
      nextGap = Math.max(0, nextThreshold - income);
      nextLabel = nb.label;
    } else if (bandIndex === -1) {
      nextPct = 150;
      nextThreshold = thresholds.b150;
      nextGap = 0;
      nextLabel = '150% 이하';
    }

    var verdictKey = bandIndex === -1 ? 'over' : (bandIndex <= 2 ? 'safe' : 'warn');
    var verdictLabel = bandLabel;

    var youthPct = yearKey === '2026' ? 60 : 100;
    var youthThreshold = medianIncomeThreshold(yearKey, household, youthPct);
    var welfare = eligible.basic || eligible.medical || eligible.housing || eligible.education;

    var programs = [
      { key: 'basic', name: '생계급여', pct: 32, threshold: thresholds.basic, ok: eligible.basic,
        desc: '소득인정액이 선정기준 이하이면 생계급여 = 선정기준액 − 소득인정액. 부양의무자 연 소득 1.3억·일반재산 12억 초과 시 제외.' },
      { key: 'medical', name: '의료급여', pct: 40, threshold: thresholds.medical, ok: eligible.medical,
        desc: '소득인정액이 선정기준 이하이고 부양의무자 기준을 충족하면 의료비 본인부담금 외 비용 지원.' },
      { key: 'housing', name: '주거급여', pct: 48, threshold: thresholds.housing, ok: eligible.housing,
        desc: '부양의무자 기준 없이 소득인정액만 봅니다. 임차가구는 월차임(임차급여), 자가가구는 보수(수선유지급여).' },
      { key: 'education', name: '교육급여', pct: 50, threshold: thresholds.education, ok: eligible.education,
        desc: '부양의무자 기준 없음. 초·중·고 자녀가 있으면 교육활동지원비·입학금·수업료 지원.' },
      { key: 'semi', name: '차상위계층', pct: 50, threshold: thresholds.education, ok: eligible.semi,
        desc: '수급자가 아니면서 소득인정액이 중위 50% 이하 — 차상위 본인부담경감, 통신·전기요금 감면, 문화누리카드 등.' },
      { key: 'job', name: '국민취업지원제도 I유형', pct: 60, threshold: thresholds.b60, ok: eligible.b60,
        desc: '중위 60% 이하 등 요건을 갖춘 구직자에게 취업지원서비스와 수당 지원(연령·취업경험 등 추가 요건 확인).' },
      { key: 'youth', name: yearKey === '2026' ? '청년월세 지원 (2026년 기준)' : '청년월세 지원 (2027년 기준)',
        pct: youthPct, threshold: youthThreshold, ok: income <= youthThreshold,
        desc: yearKey === '2026'
          ? '청년가구 60% 이하·원가구 100% 이하, 19~34세 무주택·보증금 5천만·월세 60만 원 이하. 월 최대 20만 원×24개월.'
          : '2027년은 1인 가구 기준 월 274만 원(중위 100%) 이하로 완화(국토교통부 확정 예산 설명). 원가구 140%·재산 기준은 사업안이므로 모집공고에서 최종 확인.' },
      { key: 'culture', name: '문화누리카드', pct: 50, threshold: thresholds.education, ok: eligible.semi,
        desc: '기초수급자·차상위(중위 50% 이하) 대상. 2026년 1인당 연 15만 원.' },
      { key: 'energy', name: '에너지바우처', pct: null, threshold: null, ok: welfare,
        desc: '생계·의료·주거·교육급여 수급자 중 노인·영유아·장애인·임산부·중증질환·한부모·다자녀 세대(차상위는 연탄전환만).' },
      { key: 'pension', name: '기초연금', pct: null, threshold: null, ok: null,
        desc: '만 65세 이상 + 소득인정액 선정기준액 이하(2026년 단독 월 247만·부부 395.2만 원, 2027년 고시 전).' },
      { key: 'eitc', name: '근로장려금·자녀장려금', pct: null, threshold: null, ok: null,
        desc: '중위소득 기준이 아닙니다. 가구 합산소득과 재산(2.4억 원 등) 기준 — 근로·자녀장려금 계산기에서 확인하세요.' }
    ];

    var warnings = [];
    if (household > 7) {
      warnings.push('7인 초과 가구는 「7인 기준 중위소득 + (7인−6인 차액) × 초과 인원」으로 계산했습니다.');
    }
    if (bandIndex === 3) {
      warnings.push('주거급여(48%)는 넘지만 50% 이하입니다 — 교육급여·차상위계층 기준 안에 듭니다. 차상위는 수급자가 아닐 때 인정됩니다.');
    }
    if (bandIndex === -1 && income <= Math.round(thresholds.b150 * 1.05)) {
      warnings.push('중위 150% 기준을 조금 넘었습니다. 일부 지자체·복지사업은 150% 초과도 기준으로 삼으니 지자체 안내를 확인하세요.');
    }

    return {
      valid: true,
      year: yearKey,
      yearLabel: y.label,
      source: y.source,
      otherYear: otherKey,
      otherLabel: MEDIAN_INCOME.years[otherKey].label,
      household: household,
      base: base,
      baseOther: baseOther,
      raiseAmount: raiseAmount,
      raisePct: raisePct,
      income: income,
      ratioPct: ratioPct,
      thresholds: thresholds,
      eligible: eligible,
      bandKey: bandKey,
      bandLabel: bandLabel,
      bandPct: bandPct,
      bandThreshold: bandThreshold,
      nextPct: nextPct,
      nextThreshold: nextThreshold,
      nextGap: nextGap,
      nextLabel: nextLabel,
      verdictKey: verdictKey,
      verdictLabel: verdictLabel,
      programs: programs,
      warnings: warnings
    };
  }

  /* =========================================================
     국내 주식 양도소득세 · 증권거래세 · 배당 실수익 (capital-gains-stock.html)
     ---------------------------------------------------------
     - 소득세법 제94조·제104조(2026.7.1 시행), 시행령 제157조(2026.12.3 시행)
       상장 대주주: 코스피 1%·코스닥 2%·코넥스 4% 이상 또는 종목당 시가총액 50억 원 이상
       (직전 사업연도 종료일, 결제일 T+2 기준)
     - 대주주 양도세: 3억 원 이하 20% · 초과 6,000만 원 + 초과액 25%,
       1년 미만 보유 중소기업 외 법인 30% (+지방소득세 10%)
     - 대주주 아닌 자(비상장·장외): 중소기업 10% · 그 외 20% (+지방소득세 10%)
     - 기본공제 연 250만 원 (양도소득 합산 1회)
     - 증권거래세(2026): 코스피 0.05% + 농어촌특별세 0.15% = 0.20%,
       코스닥 0.20%, 코넥스 0.10%, 비상장(장외) 0.35%, ETF 면제
     - 국내주식형 ETF 매매차익 비과세, 기타 ETF 매매차익 보유기간과세 15.4%
     - 배당소득세 15.4% (소득세 14% + 지방소득세 1.4%), 금융소득 연 2,000만 원 초과 시 종합과세
     ========================================================= */
  var STOCK_GAIN = {
    basicDeduction: 2500000,
    localPct: 10,
    highThreshold: 300000000,
    dividendTaxPct: 15.4,
    dividendThreshold: 20000000,
    maxAmount: 1000000000000,
    majorCap: 5000000000,
    markets: {
      kospi: { key: 'kospi', label: '코스피(유가증권)', short: '코스피', transferPct: 0.20,
               transferNote: '증권거래세 0.05% + 농어촌특별세 0.15%', listed: true, etf: false, majorSharePct: 1 },
      kosdaq: { key: 'kosdaq', label: '코스닥', short: '코스닥', transferPct: 0.20,
                transferNote: '증권거래세 0.20%', listed: true, etf: false, majorSharePct: 2 },
      konex: { key: 'konex', label: '코넥스', short: '코넥스', transferPct: 0.10,
               transferNote: '증권거래세 0.10%', listed: true, etf: false, majorSharePct: 4 },
      unlisted: { key: 'unlisted', label: '비상장주식(장외)', short: '비상장', transferPct: 0.35,
                  transferNote: '증권거래세 0.35%', listed: false, etf: false, majorSharePct: 4 },
      etfDomestic: { key: 'etfDomestic', label: '국내주식형 ETF', short: '국내주식형 ETF', transferPct: 0,
                     transferNote: 'ETF는 증권거래세 면제', listed: true, etf: true, majorSharePct: null },
      etfOther: { key: 'etfOther', label: '기타 ETF(해외·채권·레버리지 등)', short: '기타 ETF', transferPct: 0,
                  transferNote: 'ETF는 증권거래세 면제', listed: true, etf: true, majorSharePct: null },
      overseas: { key: 'overseas', label: '해외주식(국외주식)', short: '해외주식', transferPct: 0,
                  transferNote: '해외주식은 증권거래세 없음', listed: false, etf: false, majorSharePct: null }
    },
    scenarios: [
      { key: 'kospiMinor', market: 'kospi', major: false, sme: false, shortTerm: false, label: '코스피 소액주주 (장내)' },
      { key: 'kosdaqMinor', market: 'kosdaq', major: false, sme: false, shortTerm: false, label: '코스닥 소액주주 (장내)' },
      { key: 'kospiMajor', market: 'kospi', major: true, sme: false, shortTerm: false, label: '코스피 대주주 (1년 이상)' },
      { key: 'unlistedSme', market: 'unlisted', major: false, sme: true, shortTerm: false, label: '비상장 소액주주 · 중소기업' },
      { key: 'unlistedOther', market: 'unlisted', major: false, sme: false, shortTerm: false, label: '비상장 소액주주 · 중소기업 외' },
      { key: 'etfDomestic', market: 'etfDomestic', major: false, sme: false, shortTerm: false, label: '국내주식형 ETF' },
      { key: 'etfOther', market: 'etfOther', major: false, sme: false, shortTerm: false, label: '기타 ETF (해외·채권 등)' },
      { key: 'overseas', market: 'overseas', major: true, sme: false, shortTerm: false, label: '해외주식 직접투자 (22%·250만 원 공제)' }
    ]
  };

  function stockGainMarketOf(key) {
    var k = String(key == null ? 'kospi' : key);
    return STOCK_GAIN.markets[k] || STOCK_GAIN.markets.kospi;
  }

  /** 과세 구조별 양도세·거래세 계산 (본 계산과 비교표에서 재사용) */
  function stockGainTaxBreakdown(opts) {
    var m = stockGainMarketOf(opts.market);
    var gain = opts.gain;
    var ratePct = 0, incomeTax = 0, localTax = 0, taxBase = 0;
    var kind = 'exemptListed', taxable = false, rateLabel = '0% (비과세)';
    if (m.etf) {
      if (m.key === 'etfDomestic') {
        kind = 'etfDomestic'; taxable = false; ratePct = 0; rateLabel = '0% (매매차익 비과세)';
      } else {
        var basis = opts.basisGain;
        var taxableGain = Math.max(0, Math.min(Math.max(0, gain), basis));
        kind = 'etfOther'; taxable = taxableGain > 0; ratePct = STOCK_GAIN.dividendTaxPct;
        taxBase = taxableGain;
        incomeTax = won(taxableGain * 14 / 100);
        localTax = won(taxableGain * 1.4 / 100);
        rateLabel = '15.4% (배당소득세)';
      }
    } else if (m.listed && !opts.major) {
      kind = 'exemptListed'; taxable = false; ratePct = 0; rateLabel = '0% (양도세 비과세)';
    } else if (!(gain > 0)) {
      kind = opts.major ? 'major' : 'minorUnlisted'; taxable = false; ratePct = 0; taxBase = 0;
      rateLabel = '양도차손 (0%)';
    } else {
      taxable = true;
      kind = opts.major ? 'major' : 'minorUnlisted';
      taxBase = Math.max(0, gain - STOCK_GAIN.basicDeduction);
      if (opts.major && opts.shortTerm && !opts.sme) {
        ratePct = 30;
        incomeTax = won(taxBase * 30 / 100);
        rateLabel = '30% + 지방소득세 10% = 33%';
      } else if (opts.major) {
        if (taxBase <= STOCK_GAIN.highThreshold) {
          ratePct = 20;
          incomeTax = won(taxBase * 20 / 100);
          rateLabel = '20% + 지방소득세 2% = 22%';
        } else {
          ratePct = 25;
          incomeTax = won(60000000 + (taxBase - STOCK_GAIN.highThreshold) * 25 / 100);
          rateLabel = '25% + 지방소득세 2.5% = 27.5%';
        }
      } else {
        ratePct = opts.sme ? 10 : 20;
        incomeTax = won(taxBase * ratePct / 100);
        rateLabel = opts.sme ? '10% + 지방소득세 1% = 11%' : '20% + 지방소득세 2% = 22%';
      }
      localTax = won(incomeTax * STOCK_GAIN.localPct / 100);
    }
    var transferTax = m.etf ? 0 : won(opts.sell * m.transferPct / 100);
    return {
      kind: kind, taxable: taxable, taxBase: taxBase, ratePct: ratePct, rateLabel: rateLabel,
      incomeTax: incomeTax, localTax: localTax, capitalTax: incomeTax + localTax,
      transferTax: transferTax, totalTax: incomeTax + localTax + transferTax
    };
  }

  function stockGainCalc(input) {
    input = input || {};
    var m = stockGainMarketOf(input.market);
    var sell = Math.min(nonNeg(input.sell), STOCK_GAIN.maxAmount);
    if (!(sell > 0)) return { valid: false, reason: 'sell' };
    var buy = Math.min(nonNeg(input.buy), STOCK_GAIN.maxAmount);
    var expense = Math.min(nonNeg(input.expense), STOCK_GAIN.maxAmount);
    var gain = won(sell - buy - expense);
    var major = !!input.major && !m.etf;
    var sme = !!input.sme;
    var shortTerm = !!input.shortTerm;
    var basisRaw = input.basisGain;
    var basisGain = (basisRaw === undefined || basisRaw === null || basisRaw === '')
      ? Math.max(0, gain) : Math.min(nonNeg(basisRaw), STOCK_GAIN.maxAmount);

    var r = stockGainTaxBreakdown({
      market: m.key, major: major, sme: sme, shortTerm: shortTerm,
      gain: gain, sell: sell, basisGain: basisGain
    });

    var dividend = Math.min(nonNeg(input.dividend), STOCK_GAIN.maxAmount);
    var dividendTax = won(dividend * STOCK_GAIN.dividendTaxPct / 100);
    var dividendNet = dividend - dividendTax;
    var dividendOver = dividend > STOCK_GAIN.dividendThreshold;

    var netProfit = gain - r.totalTax;
    var exempt = r.kind === 'exemptListed' || r.kind === 'etfDomestic';

    var verdictKey = 'safe';
    var verdictLabel = '양도세 비과세';
    if (r.kind === 'etfDomestic') {
      verdictKey = 'safe'; verdictLabel = '매매차익 비과세';
    } else if (r.kind === 'etfOther') {
      verdictKey = 'warn'; verdictLabel = '배당소득세 15.4%';
    } else if (r.kind === 'exemptListed') {
      verdictKey = 'safe'; verdictLabel = '양도세 비과세';
    } else if (!(gain > 0)) {
      verdictKey = 'warn'; verdictLabel = '양도차손 · 양도세 0원';
    } else if (r.ratePct >= 25) {
      verdictKey = 'over'; verdictLabel = '세금 ' + comma(r.totalTax) + '원';
    } else {
      verdictKey = 'warn'; verdictLabel = '세금 ' + comma(r.totalTax) + '원';
    }

    var scenarios = [];
    for (var i = 0; i < STOCK_GAIN.scenarios.length; i++) {
      var sc = STOCK_GAIN.scenarios[i];
      var sr = stockGainTaxBreakdown({
        market: sc.market, major: sc.major, sme: sc.sme, shortTerm: sc.shortTerm,
        gain: gain, sell: sell, basisGain: basisGain
      });
      scenarios.push({
        key: sc.key, label: sc.label, ratePct: sr.ratePct,
        capitalTax: sr.capitalTax, transferTax: sr.transferTax,
        totalTax: sr.totalTax, netProfit: gain - sr.totalTax
      });
    }

    var warnings = [];
    if (m.key === 'kospi' || m.key === 'kosdaq') {
      warnings.push('2026년부터 증권거래세율이 코스피 0.05%(농어촌특별세 0.15% 포함 총 0.20%)·코스닥 0.20%로 인상되었습니다(증권거래세법 시행령 제5조, 2025.12.29. 체결분부터).');
    }
    if (m.listed && !m.etf && major) {
      warnings.push('대주주 여부는 양도일이 속한 해의 직전 사업연도 종료일(12월 결산 법인은 12월 31일) 현재 종목당 시가총액 50억 원 이상이거나 지분율이 코스피 1%·코스닥 2%·코넥스 4% 이상이면 해당합니다. 상장주식은 결제일(T+2) 기준으로 보유분을 셉니다.');
    }
    if (m.listed && !m.etf && !major) {
      warnings.push('소액주주가 증권시장에서 장내 매도한 상장주식의 양도차익은 양도소득세가 비과세입니다. 다만 아래 증권거래세는 매도할 때 부과되고, 장외거래로 넘긴 경우에는 양도소득세가 과세됩니다.');
    }
    if (m.key === 'unlisted') {
      warnings.push('비상장주식은 대주주가 아니어도 양도소득세가 과세됩니다. 세율 판정용 대주주는 지분율 4% 이상 또는 시가총액 10억 원 이상(벤처기업 K-OTC 40억 원) 기준이고, 아니면 중소기업 10%·그 외 20%(지방소득세 포함 11%·22%)입니다.');
    }
    if (major && shortTerm && !sme) {
      warnings.push('대주주가 1년 미만 보유한 중소기업 외 법인 주식을 양도하면 20%·25% 대신 30%(지방소득세 포함 33%)가 적용됩니다.');
    }
    if (r.taxable && r.taxBase > STOCK_GAIN.highThreshold) {
      warnings.push('과세표준이 3억 원을 넘어 초과분에 25%(지방소득세 포함 27.5%)가 적용됩니다.');
    }
    if (!(gain > 0) && !exempt) {
      warnings.push('양도차손입니다. 같은 해 다른 국내 과세 주식·해외주식 양도차익과 손익통산할 수 있고, 양도차손은 다음 해로 이월되지 않습니다.');
    }
    if (r.kind === 'etfOther') {
      warnings.push('기타 ETF의 매매차익은 실제 매매차익과 보유기간 중 과표기준가 상승분 중 적은 금액에 배당소득세 15.4%가 과세됩니다(보유기간과세). 과표기준가 상승분을 모르면 매매차익 전액을 과세 대상으로 계산합니다.');
    }
    if (r.kind === 'etfDomestic') {
      warnings.push('국내주식형 ETF는 매매차익이 비과세이고 증권거래세도 면제됩니다. 다만 분배금에는 배당소득세 15.4%가 붙습니다.');
    }
    if (dividendOver) {
      warnings.push('배당소득이 연 2,000만 원을 넘습니다. 이자소득과 합산한 금융소득이 2,000만 원을 초과하면 금융소득종합과세 대상이 되어 다음 해 5월 다른 소득과 합산 신고합니다.');
    }
    if (dividend > 0) {
      warnings.push('국내 상장주식 현금배당은 배당소득세 15.4%(소득세 14% + 지방소득세 1.4%)가 원천징수된 뒤 입금됩니다.');
    }

    return {
      valid: true,
      market: m.key,
      marketLabel: m.label,
      marketShort: m.short,
      transferPct: m.transferPct,
      transferNote: m.transferNote,
      major: major,
      sme: sme,
      shortTerm: shortTerm,
      buy: buy,
      sell: sell,
      expense: expense,
      gain: gain,
      basisGain: basisGain,
      kind: r.kind,
      taxable: r.taxable,
      taxBase: r.taxBase,
      ratePct: r.ratePct,
      rateLabel: r.rateLabel,
      incomeTax: r.incomeTax,
      localTax: r.localTax,
      capitalTax: r.capitalTax,
      transferTax: r.transferTax,
      totalTax: r.totalTax,
      netProfit: netProfit,
      exempt: exempt,
      dividend: dividend,
      dividendTax: dividendTax,
      dividendNet: dividendNet,
      dividendOver: dividendOver,
      verdictKey: verdictKey,
      verdictLabel: verdictLabel,
      scenarios: scenarios,
      warnings: warnings
    };
  }

  /* =========================================================
     알바 주휴수당 · 최저시급 실수령 (parttime-weekly.html)
     ---------------------------------------------------------
     - 근로기준법 제55조 제1항·제18조 제3항, 시행령 제30조 제1항
       주휴수당 = 1주 소정근로시간 ÷ 40 × 8 × 시급 (최대 8시간),
       4주 평균 1주 소정근로시간 15시간 이상 + 그 주 소정근로일 개근
     - 2026년 최저임금 10,320원 (고용노동부 고시 제2025-47호, 2025.8.5.)
       2027년 최저임금 10,700원 (고용노동부 고시 제2026-60호, 2026.8.5., 3.7% 인상)
     - 월 환산: (주 소정근로시간 + 주휴시간) × 365 ÷ 7 ÷ 12 (주 40시간 → 209시간)
     - 실수령: 근로자 4대보험·근로소득세(연봉 실수령 계산 재사용) / 프리랜서 3.3% / 공제 없음
     ========================================================= */
  var PARTTIME = {
    years: {
      '2026': { label: '2026년', minWage: 10320, prevWage: 10030, raisePct: 2.9,
                source: '고용노동부 고시 제2025-47호 (2025.8.5.)', monthlyMin: 2156880 },
      '2027': { label: '2027년', minWage: 10700, prevWage: 10320, raisePct: 3.7,
                source: '고용노동부 고시 제2026-60호 (2026.8.5.)', monthlyMin: 2236300 }
    },
    wageHistory: [
      { year: '2024년', wage: 9860, raisePct: 2.5 },
      { year: '2025년', wage: 10030, raisePct: 1.7 },
      { year: '2026년', wage: 10320, raisePct: 2.9 },
      { year: '2027년', wage: 10700, raisePct: 3.7 }
    ],
    thresholdHours: 15,
    fullHours: 40,
    maxHolidayHours: 8,
    maxWeeklyHours: 168,
    maxWage: 1000000,
    withholdingPct: 3.3,
    tableHours: [14, 15, 20, 25, 30, 35, 40]
  };

  function parttimeHolidayHours(weeklyHours, attend) {
    if (attend === false) return 0;
    if (!(weeklyHours >= PARTTIME.thresholdHours)) return 0;
    var h = weeklyHours / PARTTIME.fullHours * PARTTIME.maxHolidayHours;
    if (h > PARTTIME.maxHolidayHours) h = PARTTIME.maxHolidayHours;
    return Math.round(h * 100) / 100;
  }

  function parttimeCalc(input) {
    input = input || {};
    var yearKey = String(input.year) === '2026' ? '2026' : '2027';
    var y = PARTTIME.years[yearKey];
    var wage = toNum(input.wage, y.minWage);
    if (!(wage > 0)) return { valid: false, reason: 'wage' };
    if (wage > PARTTIME.maxWage) wage = PARTTIME.maxWage;
    wage = won(wage);
    var weeklyHours = toNum(input.hours, 20);
    if (!(weeklyHours > 0)) return { valid: false, reason: 'hours' };
    if (weeklyHours > PARTTIME.maxWeeklyHours) weeklyHours = PARTTIME.maxWeeklyHours;
    weeklyHours = Math.round(weeklyHours * 100) / 100;
    var attend = input.attend !== false;
    var mode = input.mode === 'freelance' ? 'freelance' : (input.mode === 'none' ? 'none' : 'employee');

    var under15 = weeklyHours < PARTTIME.thresholdHours;
    var holidayHours = parttimeHolidayHours(weeklyHours, attend);
    var eligible = attend && !under15;
    var holidayPay = won(holidayHours * wage);
    var weeklyBasePay = won(weeklyHours * wage);
    var weeklyTotal = weeklyBasePay + holidayPay;
    var effectiveHourly = won(weeklyTotal / weeklyHours);

    var weekFactor = 365 / 7 / 12;
    var monthlyWorkHours = Math.round(weeklyHours * weekFactor);
    var monthlyHours = Math.round((weeklyHours + holidayHours) * weekFactor);
    var monthlyHolidayHours = monthlyHours - monthlyWorkHours;
    if (monthlyHolidayHours < 0) monthlyHolidayHours = 0;
    var monthlyGross = won(monthlyHours * wage);
    var monthlyHolidayPay = won(monthlyHolidayHours * wage);
    var monthlyWorkPay = monthlyGross - monthlyHolidayPay;

    var effectiveMode = mode;
    if (mode === 'employee' && under15) effectiveMode = 'none';
    var insurance = { pensionBase: 0, pension: 0, health: 0, ltc: 0, employment: 0, total: 0 };
    var incomeTax = 0, localTax = 0, withholding = 0, netMonthly = monthlyGross;
    if (effectiveMode === 'employee') {
      var pay = salaryNetPay({ monthlySalary: monthlyGross, monthlyNonTaxable: 0, dependents: 1, children: 0 });
      insurance = pay.insurance;
      incomeTax = pay.tax.monthlyIncomeTax;
      localTax = pay.tax.monthlyLocalTax;
      netMonthly = pay.netMonthly;
    } else if (effectiveMode === 'freelance') {
      withholding = won(monthlyGross * PARTTIME.withholdingPct / 100);
      netMonthly = monthlyGross - withholding;
    }
    var totalDeduction = monthlyGross - netMonthly;
    var deductionRatePct = monthlyGross > 0 ? Math.round(totalDeduction / monthlyGross * 1000) / 10 : 0;

    var belowMin = wage < y.minWage;
    var shortfall = Math.max(0, y.minWage - wage);

    var verdictKey = 'safe';
    var verdictLabel = '주휴수당 대상';
    if (belowMin) { verdictKey = 'over'; verdictLabel = '최저임금 미달'; }
    else if (under15) { verdictKey = 'warn'; verdictLabel = '주 15시간 미만'; }
    else if (!attend) { verdictKey = 'warn'; verdictLabel = '결근 — 이번 주 없음'; }

    var hoursTable = [];
    for (var i = 0; i < PARTTIME.tableHours.length; i++) {
      var h = PARTTIME.tableHours[i];
      var hh = parttimeHolidayHours(h, true);
      var hp = won(hh * wage);
      var mh = Math.round((h + hh) * weekFactor);
      hoursTable.push({
        hours: h, holidayHours: hh, holidayPay: hp,
        weeklyBase: won(h * wage), weeklyTotal: won(h * wage) + hp,
        monthlyHours: mh, monthlyGross: won(mh * wage), eligible: h >= PARTTIME.thresholdHours
      });
    }

    var netCompare = [];
    var empPay = salaryNetPay({ monthlySalary: monthlyGross, monthlyNonTaxable: 0, dependents: 1, children: 0 });
    netCompare.push({
      key: 'employee', label: '근로자 (4대보험·근로소득세)',
      deduction: monthlyGross - empPay.netMonthly, netMonthly: empPay.netMonthly,
      note: under15 ? '주 15시간 미만은 4대보험 가입 대상이 아닐 수 있음' : '국민연금·건강보험·장기요양·고용보험 + 근로소득세 추정'
    });
    var frWithhold = won(monthlyGross * PARTTIME.withholdingPct / 100);
    netCompare.push({
      key: 'freelance', label: '프리랜서 (3.3% 원천징수)',
      deduction: frWithhold, netMonthly: monthlyGross - frWithhold,
      note: '사업소득 3%(지방소득세 0.3%) 원천징수, 다음 해 5월 종합소득세 정산'
    });
    netCompare.push({
      key: 'none', label: '공제 없음 (단기·무보험)',
      deduction: 0, netMonthly: monthlyGross,
      note: '4대보험·세금 공제 없이 받는 세전 금액 그대로'
    });

    var warnings = [];
    if (belowMin) {
      warnings.push('입력한 시급 ' + comma(wage) + '원은 ' + y.label + ' 최저시급 ' + comma(y.minWage) + '원보다 ' + comma(shortfall) + '원 낮습니다. 최저임금법 위반(3년 이하 징역 또는 2,000만 원 이하 벌금)에 해당할 수 있으니 고용노동부 상담 1350에 문의하세요.');
    } else if (wage === y.minWage) {
      warnings.push(y.label + ' 최저시급 그대로입니다. 주휴수당을 포함하면 주 15~40시간 기준 실질 시급은 ' + comma(won(wage * 1.2)) + '원(120%)이 됩니다.');
    }
    if (under15) {
      warnings.push('4주 평균 1주 소정근로시간이 15시간 미만이면 주휴수당과 연차유급휴가가 적용되지 않습니다(근로기준법 제18조 제3항). 4주 평균이 15시간 이상이면 15시간 미만인 주가 섞여도 대상이니 계약서·스케줄표로 확인하세요.');
    } else if (!attend) {
      warnings.push('그 주 소정근로일에 결근이 있으면 그 주의 주휴수당은 발생하지 않습니다(근로기준법 시행령 제30조 제1항). 지각·조퇴·외출은 결근이 아니어서 개근으로 인정됩니다.');
    }
    if (weeklyHours > PARTTIME.fullHours) {
      warnings.push('주 소정근로시간이 40시간을 넘어도 주휴시간은 최대 8시간까지만 인정됩니다. 40시간을 넘는 연장근로는 가산수당(5인 이상 사업장)을 따로 확인하세요.');
    }
    if (mode === 'employee' && under15) {
      warnings.push('주 15시간 미만은 4대보험 가입 대상이 아닌 경우가 많아 공제 없이 계산했습니다. 실제로 국민연금·건강보험·고용보험이 적용되는지는 사업장에 확인하세요.');
    } else if (effectiveMode === 'employee') {
      warnings.push('4대보험료와 근로소득세는 월 급여를 연간으로 환산해 연봉 실수령 계산식으로 추정한 값입니다. 부양가족·비과세·건강보험 최저보험료 등에 따라 실제 공제액은 달라질 수 있습니다.');
    }
    if (eligible) {
      warnings.push('주휴수당은 5인 미만 사업장·아르바이트·계약직에도 모두 적용됩니다. 주휴수당이 월급에 포함돼 있는지 근로계약서의 소정근로시간이 209시간 기준인지 확인하세요.');
    }

    return {
      valid: true,
      year: yearKey,
      yearLabel: y.label,
      source: y.source,
      minWage: y.minWage,
      prevWage: y.prevWage,
      raisePct: y.raisePct,
      monthlyMin: y.monthlyMin,
      wage: wage,
      belowMin: belowMin,
      shortfall: shortfall,
      weeklyHours: weeklyHours,
      attend: attend,
      eligible: eligible,
      holidayHours: holidayHours,
      holidayPay: holidayPay,
      weeklyBasePay: weeklyBasePay,
      weeklyTotal: weeklyTotal,
      effectiveHourly: effectiveHourly,
      monthlyWorkHours: monthlyWorkHours,
      monthlyHolidayHours: monthlyHolidayHours,
      monthlyHours: monthlyHours,
      monthlyGross: monthlyGross,
      monthlyHolidayPay: monthlyHolidayPay,
      monthlyWorkPay: monthlyWorkPay,
      mode: mode,
      effectiveMode: effectiveMode,
      insurance: insurance,
      incomeTax: incomeTax,
      localTax: localTax,
      withholding: withholding,
      totalDeduction: totalDeduction,
      deductionRatePct: deductionRatePct,
      netMonthly: netMonthly,
      verdictKey: verdictKey,
      verdictLabel: verdictLabel,
      hoursTable: hoursTable,
      netCompare: netCompare,
      wageHistory: PARTTIME.wageHistory,
      warnings: warnings
    };
  }



  /** 지방세·국세 10원 미만 버림 (국고금 관리법 제47조·지방회계법 제55조) */
  function floor10(n) {
    if (!isFinite(n)) return 0;
    return Math.floor(n / 10 + 1e-9) * 10;
  }

  /* =========================================================
     16-a) 재산세 (주택) — 2026년도분 / 2027년
     ---------------------------------------------------------
     - 과세표준 = 공시가격 × 공정시장가액비율
       2026년: 주택 60%, 1세대 1주택은 공시 3억 이하 43%·6억 이하 44%·초과 45%
       2027년: 60%(43~45%는 2026년도분 한시) — 특례세율(제111조의2)은 2026-12-31 공포된 법률 제22177호로 2029.12.31까지 연장
     - 세율(지방세법 제111조): 6천만 이하 0.1% ~ 3억 초과 0.4%(누진)
       1세대 1주택 공시 9억 이하 특례세율(제111조의2): 0.05% ~ 0.35%(0.05%p 인하)
     - 도시지역분 = 과세표준 × 0.14%, 지방교육세 = 재산세(본세) × 20%
     - 주택분은 7월 16~31일·9월 16~30일 절반씩. 10원 미만 버림.
     ========================================================= */
  var PROPERTY_TAX = {
    years: {
      '2026': { label: '2026년', specialAllowed: true,
        source: '지방세법 제111조·제111조의2, 시행령 제109조(2026.5.29. 개정)' },
      '2027': { label: '2027년', specialAllowed: true,
        source: '지방세법 제111조·제111조의2(법률 제22177호, 2026-12-31 공포, 2029.12.31 성립분까지 특례 연장)·시행령 제109조(2027년 비율 60%)' }
    },
    cityRatePct: 0.14,
    eduRatePct: 20,
    priceTable: [300000000, 500000000, 600000000, 800000000, 900000000, 1200000000],
    maxPrice: 10000000000000
  };

  function propertyTaxStandardOf(base) {
    if (!(base > 0)) return 0;
    if (base <= 60000000) return base * 0.001;
    if (base <= 150000000) return 60000 + (base - 60000000) * 0.0015;
    if (base <= 300000000) return 195000 + (base - 150000000) * 0.0025;
    return 570000 + (base - 300000000) * 0.004;
  }

  function propertyTaxSpecialOf(base) {
    if (!(base > 0)) return 0;
    if (base <= 60000000) return base * 0.0005;
    if (base <= 150000000) return 30000 + (base - 60000000) * 0.001;
    if (base <= 300000000) return 120000 + (base - 150000000) * 0.002;
    return 420000 + (base - 300000000) * 0.0035;
  }

  /** 1세대 1주택이면 공시가격 구간별 공정시장가액비율(43~45%), 아니면 60% */
  function propertyTaxRatioPct(yearKey, oneHouse, price) {
    if (String(yearKey) === '2026' && oneHouse) {
      if (price <= 300000000) return 43;
      if (price <= 600000000) return 44;
      return 45;
    }
    return 60;
  }

  function propertyTaxCalc(input) {
    input = input || {};
    var year = String(input.year) === '2027' ? '2027' : '2026';
    var y = PROPERTY_TAX.years[year];
    var price = toNum(input.price, 0);
    if (!(price > 0)) return { valid: false, reason: 'price' };
    if (price > PROPERTY_TAX.maxPrice) price = PROPERTY_TAX.maxPrice;
    price = floor10(price);
    var oneHouse = input.oneHouse === true || input.oneHouse === '1' || input.oneHouse === 'y';
    var city = !(input.city === false || input.city === '0' || input.city === 'n');
    var ratioPct = propertyTaxRatioPct(year, oneHouse, price);
    var base = floor10(price * ratioPct / 100);
    var specialRate = oneHouse && price <= 900000000;
    var tax = floor10(specialRate ? propertyTaxSpecialOf(base) : propertyTaxStandardOf(base));
    var cityTax = city ? floor10(base * PROPERTY_TAX.cityRatePct / 100) : 0;
    var eduTax = floor10(tax * PROPERTY_TAX.eduRatePct / 100);
    var total = tax + cityTax + eduTax;
    var sep = floor10(total / 2);
    var july = total - sep;
    var jan = 0;

    var rateLabel = specialRate ? '1세대 1주택 특례세율' : '표준세율';
    var verdictKey = specialRate ? 'safe' : 'warn';
    var verdictLabel = specialRate ? '1세대 1주택 특례' : (oneHouse ? '1세대 1주택 · 일반세율' : '표준세율');

    var warnings = [];
    if (year === '2027') {
      warnings.push('2027년 6월 1일 성립분은 지방세법 제111조의2 1세대 1주택 특례세율(공시 9억 원 이하, 0.05%p 인하)이 2026-12-31 공포된 법률 제22177호로 2029년 12월 31일 성립분까지 연장됐습니다. 다만 공정시장가액비율 43~45% 인하는 2026년도분 한시 조항이라 2027년은 시행령 제109조에 따라 60%를 적용했습니다(2027년 비율은 시행령 개정에 따라 달라질 수 있습니다).');
    } else if (oneHouse && price > 900000000) {
      warnings.push('공시가격 9억 원 초과 1세대 1주택은 특례세율(0.05%p 인하)이 적용되지 않아 표준세율로 계산했습니다.' + (year === '2026' ? ' 2026년은 공정시장가액비율 45%가 적용됩니다.' : ' 2027년 공정시장가액비율은 60%입니다.'));
    }
    if (year === '2026' && specialRate) {
      warnings.push('1세대 1주택 공시가격 9억 원 이하 특례세율(지방세법 제111조의2)은 2026-12-31 공포된 법률 제22177호로 2029년 12월 31일 성립분까지 적용됩니다. 43~45% 공정시장가액비율(시행령 제109조)은 2026년도분 한시 적용입니다.');
    }
    warnings.push('지역자원시설세(소방분, 건축물 0.04~0.12%), 과세표준상한(직전 연도 과세표준 상당액 + 올해 과세표준의 5% 이내), 지자체 조례 감면·세율 가감(±50%), 도시지역분 조례 세율(0.14~0.23%)은 반영하지 않았습니다. 세액은 10원 미만 버림입니다.');
    if (!city) warnings.push('도시지역분을 제외했습니다. 지자체가 고시한 도시지역 안 주택은 과세표준의 0.14%(조례 0.23% 이내)가 붙습니다.');

    var table = [];
    for (var i = 0; i < PROPERTY_TAX.priceTable.length; i++) {
      var p = PROPERTY_TAX.priceTable[i];
      var rp = propertyTaxRatioPct(year, oneHouse, p);
      var b = floor10(p * rp / 100);
      var sp = oneHouse && p <= 900000000;
      var t = floor10(sp ? propertyTaxSpecialOf(b) : propertyTaxStandardOf(b));
      var c = city ? floor10(b * PROPERTY_TAX.cityRatePct / 100) : 0;
      var e = floor10(t * PROPERTY_TAX.eduRatePct / 100);
      table.push({ price: p, ratioPct: rp, base: b, tax: t, cityTax: c, eduTax: e, total: t + c + e });
    }

    return {
      valid: true,
      year: year,
      yearLabel: y.label,
      source: y.source,
      price: price,
      oneHouse: oneHouse,
      city: city,
      ratioPct: ratioPct,
      base: base,
      specialRate: specialRate,
      rateLabel: rateLabel,
      tax: tax,
      cityTax: cityTax,
      eduTax: eduTax,
      total: total,
      july: july,
      september: sep,
      verdictKey: verdictKey,
      verdictLabel: verdictLabel,
      priceTable: table,
      warnings: warnings
    };
  }

  /* =========================================================
     16-b) 종합부동산세 (주택분) — 2026년 현행 / 2027년 개정
     ---------------------------------------------------------
     - 2026년(종합부동산세법 법률 제21224호): 공정시장가액비율 60%
       1세대 1주택 12억 공제, 그 외 개인 9억 공제
       2주택 이하 0.5~2.7%, 3주택 이상 0.5~5.0%(누진)
       1세대 1주택 세액공제: 고령자(20/30/40%) + 보유기간(20/40/50%), 합계 80% 한도(금액 한도 없음)
     - 2027년(법률 제22153호, 2026.12.22. 공포, 2027.1.1. 시행): 공정시장가액비율 70%
       납세의무 기준 1세대 1주택 공시 14억 초과, 그 외 개인 9억 초과
       1세대 1주택 공제: 거주 14억·비거주 12억 / 그 외 개인: 4억 + 5억 × 거주주택 가액 비중
       세율(1·2주택): 0.5/0.7/1.3/1.5/2.0/2.7/3.5%, 3주택 이상은 2026년과 같음
       1세대 1주택 세액공제: 고령자 + 기간(보유 10/20/25%와 거주 20/40/50% 중 큰 금액), 80%·연 800만 원 한도
     - 재산세 공제 = 주택분 재산세 × (종부세 과표 × 재산세 공정시장가액비율 × 재산세 표준세율) ÷ (공시가격 전체 × 재산세 표준세율)
     - 농어촌특별세 = 결정 종부세액 × 20%
     ========================================================= */
  var JONGBU_TAX = {
    years: {
      '2026': { label: '2026년', ratioPct: 60,
        source: '종합부동산세법(법률 제21224호)·시행령 제2조의4 (2026년)' },
      '2027': { label: '2027년', ratioPct: 70,
        source: '종합부동산세법 일부개정(법률 제22153호, 2026.12.22. 공포, 2027.1.1. 시행)' }
    },
    brackets: {
      two: {
        '2026': [[300000000, 0.005], [600000000, 0.007], [1200000000, 0.010], [2500000000, 0.013],
                 [5000000000, 0.015], [9400000000, 0.020], [Infinity, 0.027]],
        '2027': [[300000000, 0.005], [600000000, 0.007], [1200000000, 0.013], [2500000000, 0.015],
                 [5000000000, 0.020], [9400000000, 0.027], [Infinity, 0.035]]
      },
      three: [[300000000, 0.005], [600000000, 0.007], [1200000000, 0.010], [2500000000, 0.020],
              [5000000000, 0.030], [9400000000, 0.040], [Infinity, 0.050]]
    },
    ageRates: { none: 0, 60: 20, 65: 30, 70: 40 },
    holdRates2026: { none: 0, y5: 20, y10: 40, y15: 50 },
    holdRates2027: { none: 0, y5: 10, y10: 20, y15: 25 },
    liveRates2027: { none: 0, y5: 20, y10: 40, y15: 50 },
    creditCapPct: 80,
    creditLimit2027: 8000000,
    ruralRatePct: 20,
    priceTable: [1500000000, 2000000000, 3000000000, 5000000000]
  };

  function jongbuBracketTax(base, yearKey, threePlus) {
    if (!(base > 0)) return 0;
    var rates = threePlus ? JONGBU_TAX.brackets.three : JONGBU_TAX.brackets.two[String(yearKey) === '2027' ? '2027' : '2026'];
    var prev = 0, tax = 0;
    for (var i = 0; i < rates.length; i++) {
      if (base <= prev) break;
      var top = Math.min(base, rates[i][0]);
      tax += (top - prev) * rates[i][1];
      prev = rates[i][0];
      if (base <= rates[i][0]) break;
    }
    return tax;
  }

  function jongbuAgeRatePct(age) {
    if (age >= 70) return 40;
    if (age >= 65) return 30;
    if (age >= 60) return 20;
    return 0;
  }

  function jongbuHoldRatePct(years, yearKey) {
    var r = String(yearKey) === '2027' ? JONGBU_TAX.holdRates2027 : JONGBU_TAX.holdRates2026;
    if (years >= 15) return r.y15;
    if (years >= 10) return r.y10;
    if (years >= 5) return r.y5;
    return 0;
  }

  function jongbuLiveRatePct(liveYears) {
    var r = JONGBU_TAX.liveRates2027;
    if (liveYears >= 15) return r.y15;
    if (liveYears >= 10) return r.y10;
    if (liveYears >= 5) return r.y5;
    return 0;
  }

  function jongbuTaxCalc(input) {
    input = input || {};
    var year = String(input.year) === '2027' ? '2027' : '2026';
    var y = JONGBU_TAX.years[year];
    var price = toNum(input.price, 0);
    if (!(price > 0)) return { valid: false, reason: 'price' };
    if (price > 10000000000000) price = 10000000000000;
    price = floor10(price);
    var household = input.household === 'two' || input.household === 'three' ? input.household : 'one';
    var one = household === 'one';
    var threePlus = household === 'three';
    var resident = !(input.resident === false || input.resident === '0' || input.resident === 'n');
    var age = Math.max(0, toNum(input.age, 0));
    var years = Math.max(0, toNum(input.years, 0));
    var liveYears = Math.max(0, toNum(input.liveYears, years));
    var sharePct = Math.min(100, Math.max(0, toNum(input.sharePct, 0)));
    var actualPropertyTax = nonNeg(input.actualPropertyTax);

    var deduction;
    if (one) {
      if (year === '2027') deduction = resident ? 1400000000 : 1200000000;
      else deduction = 1200000000;
    } else {
      if (year === '2027') deduction = floor10(400000000 + 500000000 * sharePct / 100);
      else deduction = 900000000;
    }
    var threshold = 0;
    if (year === '2027') threshold = one ? 1400000000 : 900000000;
    var belowThreshold = threshold > 0 && price <= threshold;

    var ratioPct = y.ratioPct;
    var base = belowThreshold ? 0 : floor10(Math.max(0, price - deduction) * ratioPct / 100);
    var grossTax = belowThreshold ? 0 : floor10(jongbuBracketTax(base, year, threePlus));

    var propRatioPct = propertyTaxRatioPct(year, one, price);
    var propBaseWhole = floor10(price * propRatioPct / 100);
    var propTaxWhole = floor10(propertyTaxStandardOf(propBaseWhole));
    var propBasePart = floor10(base * propRatioPct / 100);
    var propTaxPart = floor10(propertyTaxStandardOf(propBasePart));
    var propertyCredit = 0;
    if (grossTax > 0) {
      if (actualPropertyTax > 0 && propTaxWhole > 0) {
        propertyCredit = floor10(actualPropertyTax * propTaxPart / propTaxWhole);
      } else {
        propertyCredit = propTaxPart;
      }
      if (propertyCredit > grossTax) propertyCredit = grossTax;
    }
    var afterProperty = Math.max(0, grossTax - propertyCredit);

    var ageRatePct = 0, holdRatePct = 0, liveRatePct = 0, periodRatePct = 0, creditRatePct = 0;
    var taxCredit = 0, creditLimit = year === '2027' ? JONGBU_TAX.creditLimit2027 : 0;
    if (one && afterProperty > 0) {
      ageRatePct = jongbuAgeRatePct(age);
      holdRatePct = jongbuHoldRatePct(years, year);
      if (year === '2027') {
        liveRatePct = resident ? jongbuLiveRatePct(liveYears) : 0;
        periodRatePct = Math.max(holdRatePct, liveRatePct);
      } else {
        periodRatePct = holdRatePct;
      }
      creditRatePct = Math.min(JONGBU_TAX.creditCapPct, ageRatePct + periodRatePct);
      taxCredit = floor10(afterProperty * creditRatePct / 100);
      if (creditLimit > 0 && taxCredit > creditLimit) taxCredit = creditLimit;
    }
    var finalTax = Math.max(0, afterProperty - taxCredit);
    var ruralTax = floor10(finalTax * JONGBU_TAX.ruralRatePct / 100);
    var total = finalTax + ruralTax;

    var verdictKey = 'safe', verdictLabel = '종부세 0원';
    if (belowThreshold) verdictLabel = '납세의무 없음 (' + (year === '2027' ? (one ? '14억' : '9억') : '') + ' 이하)';
    else if (base <= 0) verdictLabel = '공제 이하 · 0원';
    else if (finalTax <= 0) verdictLabel = '재산세 공제·세액공제로 0원';
    else { verdictKey = 'warn'; verdictLabel = '종부세 과세'; }

    var warnings = [];
    if (year === '2027') {
      warnings.push('2027년 귀속(2027년 6월 1일 과세기준일)은 종합부동산세법 일부개정(법률 제22153호, 2026.12.22. 공포, 2027.1.1. 시행) 기준입니다. 공정시장가액비율 70%는 법정 하한으로 실제 적용률과 부득이한 비거주 기간 인정 특례는 시행령에서 정합니다.');
      if (one && resident) warnings.push('1세대 1주택 거주자는 기본공제 14억 원, 세액공제는 고령자 공제(60세 20%·65세 30%·70세 40%)와 기간 공제(보유 5년 10%·10년 20%·15년 25%와 거주 5년 20%·10년 40%·15년 50% 중 큰 금액)를 합쳐 최대 80%, 금액 한도 연 800만 원입니다. 기간 공제는 9월 16~30일 신청 방식입니다.');
      if (one && !resident) warnings.push('1세대 1주택 비거주자는 기본공제 12억 원이지만 납세의무 기준(공시가격 14억 원 초과)에 걸려야 과세됩니다. 기간 공제는 보유 5년 10%·10년 20%·15년 25%(거주공제 없음)입니다.');
      if (!one) warnings.push('2027년 그 외 개인의 기본공제는 4억 원 + 5억 원 × (거주주택 가액 ÷ 전체 주택 가액)입니다. 입력한 거주주택 가액 비중 ' + sharePct + '%를 적용해 ' + comma(deduction) + '원으로 계산했습니다.');
    } else {
      if (one) warnings.push('2026년 1세대 1주택 세액공제는 고령자 공제(60세 20%·65세 30%·70세 40%)와 보유기간 공제(5년 20%·10년 40%·15년 50%)를 합쳐 최대 80%이고 금액 한도는 없습니다.');
      else if (threePlus) warnings.push('2026년 3주택 이상 보유자는 2주택 이하보다 높은 세율(12억~25억 2.0%, 25억~50억 3.0%, 50억~94억 4.0%, 94억 초과 5.0%)이 적용됩니다.');
    }
    warnings.push('재산세 공제액은 종부세 과세표준에 해당하는 재산세 표준세액으로 추정했습니다(실제 주택분 재산세 본세를 넣으면 그 비율로 보정). 세부담상한(전년 대비 150%), 부부 공동명의·지분 과세, 합산배제 임대주택·일시적 2주택·상속주택·지방 저가주택 특례, 세대별 합산 1세대 1주택 판정은 반영하지 않았습니다.');
    warnings.push('과세기준일은 매년 6월 1일이고, 종합부동산세 납부기간은 12월 1일~15일입니다. 농어촌특별세는 결정 종부세액의 20%입니다.');

    var table = [];
    if (input._noTable !== true) {
      for (var i = 0; i < JONGBU_TAX.priceTable.length; i++) {
        var p = JONGBU_TAX.priceTable[i];
        var sub = jongbuTaxCalc({ year: year, price: p, household: household, resident: resident, age: 0, years: 0, liveYears: 0, sharePct: sharePct, actualPropertyTax: 0, _noTable: true });
        table.push({ price: p, base: sub.base, grossTax: sub.grossTax, propertyCredit: sub.propertyCredit, finalTax: sub.finalTax, ruralTax: sub.ruralTax, total: sub.total });
      }
    }

    return {
      valid: true,
      year: year,
      yearLabel: y.label,
      source: y.source,
      price: price,
      household: household,
      householdLabel: one ? '1세대 1주택 (단독명의)' : (household === 'two' ? '그 외 · 2주택 이하' : '3주택 이상'),
      one: one,
      threePlus: threePlus,
      resident: resident,
      age: age,
      years: years,
      liveYears: liveYears,
      sharePct: sharePct,
      actualPropertyTax: actualPropertyTax,
      deduction: deduction,
      threshold: threshold,
      belowThreshold: belowThreshold,
      ratioPct: ratioPct,
      base: base,
      grossTax: grossTax,
      propRatioPct: propRatioPct,
      propTaxWhole: propTaxWhole,
      propTaxPart: propTaxPart,
      propertyCredit: propertyCredit,
      afterProperty: afterProperty,
      ageRatePct: ageRatePct,
      holdRatePct: holdRatePct,
      liveRatePct: liveRatePct,
      periodRatePct: periodRatePct,
      creditRatePct: creditRatePct,
      creditLimit: creditLimit,
      taxCredit: taxCredit,
      finalTax: finalTax,
      ruralTax: ruralTax,
      total: total,
      verdictKey: verdictKey,
      verdictLabel: verdictLabel,
      priceTable: table,
      warnings: warnings
    };
  }

  /* =========================================================
     16-c) 주택임대소득세 — 2026년 귀속(2027년 5월 신고) 기준
     ---------------------------------------------------------
     - 1주택: 국내 기준시가 12억 이하 월세·보증금 비과세(국외·12억 초과 월세는 과세)
     - 2주택: 월세 모두 과세 / 보증금은 기준시가 12억 초과 2채 + 보증금 합계 12억 초과일 때만
       (2026년 1월 1일 시행 소득세법 제25조 제1항 제2호, 시행령 제53조 제1항)
     - 3주택 이상: 월세 모두 과세 / 비소형주택 3채 이상 + 보증금 합계 3억 초과분
       소형주택(40㎡ 이하·기준시가 2억 이하)은 주택 수에서 제외(2009.12.31까지 → 법률 제22151호로 2029.12.31까지 연장)
     - 간주임대료 = (보증금 − 3억) × 60% × 3.1%(소득세법 시행규칙 제23조 제1항)
     - 분리과세(총수입 2,000만 이하 선택): 미등록 50%·200만 / 등록 60%·400만(다른 종합소득금액 2,000만 이하),
       세율 14%, 소형주택 임대사업자 감면(단기 30/20%, 장기 75/50%), 지방소득세 10%, 감면세액의 농특세 20%
     - 종합과세: 필요경비율(단순 42.6%·기준 20.2%, 국세청 고시 제2026-14호) 합산 6~45% 누진
     ========================================================= */
  var RENTAL_TAX = {
    deemedRatePct: 3.1,
    deemedFactorPct: 60,
    deemedDeduction: 300000000,
    twoHouseDepositLimit: 1200000000,
    threeHouseDepositLimit: 300000000,
    separateLimit: 20000000,
    otherIncomeLimit: 20000000,
    separateRatePct: 14,
    localRatePct: 10,
    ruralRatePct: 20,
    stdCredit: 70000,
    expenseRateDefaultPct: 42.6,
    standardExpensePct: 20.2,
    reductions: { none: 0, short1: 30, short2: 20, long1: 75, long2: 50 },
    reductionLabels: { none: '감면 없음', short1: '단기 1호 30%', short2: '단기 2호 이상 20%', long1: '장기일반 1호 75%', long2: '장기일반 2호 이상 50%' },
    tableRent: [6000000, 12000000, 18000000, 20000000],
    source: '소득세법 제12조·제14조·제25조·제64조의2, 시행령 제53조·제122조의2·제143조, 시행규칙 제23조·제67조, 국세청 고시 제2026-14호'
  };

  /** 분리과세 세액: 총수입금액(원), 등록 여부, 다른 종합소득금액, 감면율(%) */
  function rentalSeparateOf(totalIncome, registered, otherIncome, reductionPct) {
    var income = Math.max(0, totalIncome);
    var expRate = registered ? 60 : 50;
    var expense = Math.round(income * expRate / 100);
    var extra = otherIncome <= RENTAL_TAX.otherIncomeLimit ? (registered ? 4000000 : 2000000) : 0;
    var base = floor10(Math.max(0, income - expense - extra));
    var gross = floor10(base * RENTAL_TAX.separateRatePct / 100);
    var rp = registered ? Math.max(0, Math.min(100, reductionPct || 0)) : 0;
    var reduction = floor10(gross * rp / 100);
    var decided = gross - reduction;
    var local = floor10(decided * RENTAL_TAX.localRatePct / 100);
    var rural = floor10(reduction * RENTAL_TAX.ruralRatePct / 100);
    return {
      expenseRatePct: expRate, expense: expense, extraDeduction: extra, base: base,
      grossTax: gross, reductionPct: rp, reductionTax: reduction, decidedTax: decided,
      localTax: local, ruralTax: rural, total: decided + local + rural
    };
  }

  /** 종합과세로 합산했을 때 주택임대소득에 붙는 추가 세액 (다른 소득만 냈을 때와의 차이) */
  function rentalComprehensiveOf(totalIncome, expenseRatePct, otherIncome, deductions) {
    var er = Math.min(100, Math.max(0, expenseRatePct));
    var rentalIncome = floor10(Math.max(0, totalIncome) * (1 - er / 100));
    var otherBase = floor10(Math.max(0, otherIncome - deductions));
    var combinedBase = floor10(Math.max(0, otherIncome + rentalIncome - deductions));
    var combinedRaw = floor10(incomeTaxOf(combinedBase).tax);
    var otherRaw = floor10(incomeTaxOf(otherBase).tax);
    var combinedDecided = combinedRaw > 0 ? Math.max(0, combinedRaw - RENTAL_TAX.stdCredit) : 0;
    var otherDecided = otherRaw > 0 ? Math.max(0, otherRaw - RENTAL_TAX.stdCredit) : 0;
    var additional = Math.max(0, combinedDecided - otherDecided);
    var local = floor10(additional * RENTAL_TAX.localRatePct / 100);
    return {
      expenseRatePct: er, rentalIncome: rentalIncome, otherBase: otherBase, combinedBase: combinedBase,
      combinedTax: combinedDecided, otherTax: otherDecided, additionalTax: additional,
      localTax: local, total: additional + local,
      combinedTotalTax: combinedDecided + floor10(combinedDecided * RENTAL_TAX.localRatePct / 100),
      otherTotalTax: otherDecided + floor10(otherDecided * RENTAL_TAX.localRatePct / 100)
    };
  }

  function rentalTaxCalc(input) {
    input = input || {};
    var housesNum = toNum(input.houses, 2);
    var houses = housesNum >= 3 ? 3 : (housesNum === 1 ? 1 : 2);
    var rent = nonNeg(input.rent);
    var deposit = nonNeg(input.deposit);
    var otherIncome = nonNeg(input.otherIncome != null ? input.otherIncome : input.other);
    var deductions = nonNeg(input.deductions);
    var expenseRatePct = Math.min(100, Math.max(0, toNum(input.expenseRate, RENTAL_TAX.expenseRateDefaultPct)));
    var over12 = input.over12 === true || input.over12 === '1' || input.over12 === 'y';
    var highTwo = input.highTwo === true || input.highTwo === '1' || input.highTwo === 'y';
    var nonSmall = !(input.nonSmall === false || input.nonSmall === '0' || input.nonSmall === 'n');
    var registered = input.registered === true || input.registered === '1' || input.registered === 'y';
    var reductionKey = RENTAL_TAX.reductions[input.reduction] != null ? input.reduction : 'none';
    var reductionPct = registered ? RENTAL_TAX.reductions[reductionKey] : 0;

    var exempt = houses === 1 && !over12;
    var taxableRent = exempt ? 0 : rent;

    var deemedEligible = false;
    var deemedBase = 0;
    if (houses === 2 && highTwo && deposit > RENTAL_TAX.twoHouseDepositLimit) {
      deemedEligible = true;
      deemedBase = deposit - RENTAL_TAX.deemedDeduction;
    } else if (houses === 3 && nonSmall && deposit > RENTAL_TAX.threeHouseDepositLimit) {
      deemedEligible = true;
      deemedBase = deposit - RENTAL_TAX.deemedDeduction;
    }
    if (deemedBase < 0) deemedBase = 0;
    var deemedRent = deemedEligible ? won(deemedBase * RENTAL_TAX.deemedFactorPct / 100 * RENTAL_TAX.deemedRatePct / 100) : 0;
    var totalIncome = taxableRent + deemedRent;

    var separateEligible = totalIncome > 0 && totalIncome <= RENTAL_TAX.separateLimit;
    var sep = rentalSeparateOf(totalIncome, registered, otherIncome, reductionPct);
    var comp = rentalComprehensiveOf(totalIncome, expenseRatePct, otherIncome, deductions);

    var choice = 'none';
    var chosenTotal = 0;
    var diff = 0;
    var verdictKey = 'safe';
    var verdictLabel = '1주택 비과세';
    if (exempt) {
      verdictKey = 'safe'; verdictLabel = '1주택 비과세';
    } else if (totalIncome <= 0) {
      verdictKey = 'safe'; verdictLabel = '과세대상 없음';
    } else if (totalIncome > RENTAL_TAX.separateLimit) {
      choice = 'onlyComprehensive'; chosenTotal = comp.total; diff = 0;
      verdictKey = 'warn'; verdictLabel = '종합과세 (2,000만 원 초과)';
    } else if (sep.total < comp.total) {
      choice = 'separate'; chosenTotal = sep.total; diff = comp.total - sep.total;
      verdictKey = 'safe'; verdictLabel = '분리과세 유리';
    } else if (comp.total < sep.total) {
      choice = 'comprehensive'; chosenTotal = comp.total; diff = sep.total - comp.total;
      verdictKey = 'warn'; verdictLabel = '종합과세 유리';
    } else {
      choice = 'separate'; chosenTotal = sep.total; diff = 0;
      verdictKey = 'safe'; verdictLabel = '세액 같음';
    }

    var warnings = [];
    if (exempt) {
      warnings.push('1주택(국내, 기준시가 12억 원 이하)의 월세·보증금은 주택임대소득 비과세입니다(소득세법 제12조 제2호 나목). 기준시가는 과세기간 종료일(12월 31일) 기준이고, 국외 주택이나 기준시가 12억 원 초과 주택은 과세됩니다.');
    } else if (houses === 1 && over12) {
      warnings.push('1주택이라도 기준시가 12억 원을 초과하거나 국외 주택이면 월세 수입이 과세됩니다. 이때 보증금에 대한 간주임대료는 없습니다.');
    }
    if (houses === 2 && highTwo) {
      warnings.push('2주택 보증금 간주임대료는 2026년 1월 1일 시행 소득세법 개정으로 새로 생겼습니다. 기준시가 12억 원 초과 주택이 2채이고 보증금 합계가 12억 원을 넘으면 과세되며, 과세되면 보증금 합계에서 3억 원을 뺀 금액 × 60% × 3.1%로 계산합니다.');
    }
    if (houses === 3) {
      warnings.push('3주택 이상은 비소형주택이 3채 이상이고 보증금 합계가 3억 원을 초과할 때 초과분에 간주임대료가 붙습니다. 주거전용 40㎡ 이하·기준시가 2억 원 이하 소형주택은 주택 수에서 빠지며, 이 특례는 법률 제22151호(2026.12.22. 공포)로 2029년 12월 31일까지 연장됐습니다(소형주택 월세는 과세).');
    }
    if (deemedRent > 0) {
      warnings.push('간주임대료 = (보증금 합계 − 3억 원) × 60% × 정기예금이자율 3.1%(소득세법 시행규칙 제23조 제1항). 2026년 귀속에 적용할 이자율은 국세청 안내로 다시 확인하세요.');
    }
    if (totalIncome > RENTAL_TAX.separateLimit) {
      warnings.push('주택임대 총수입금액(월세 + 간주임대료)이 연 2,000만 원을 넘으면 14% 분리과세를 고를 수 없어 다른 소득과 합산해 6~45% 종합과세만 가능합니다.');
    } else if (totalIncome > 0) {
      warnings.push('주택임대 총수입금액이 연 2,000만 원 이하면 14% 분리과세와 종합과세 중 유리한 쪽을 선택할 수 있습니다(소득세법 제64조의2). 분리과세도 다음 해 5월 종합소득세 신고기간(5월 1~31일)에 신고해야 합니다.');
    }
    if (!exempt && totalIncome > 0 && otherIncome > RENTAL_TAX.otherIncomeLimit) {
      warnings.push('다른 종합소득금액이 연 2,000만 원을 넘어 분리과세 기본 공제(미등록 200만 원·등록 400만 원)를 받을 수 없습니다. 여기서 다른 종합소득금액은 근로소득금액(총급여 − 근로소득공제) 등 주택임대소득을 뺀 종합소득금액입니다.');
    }
    if (registered) {
      warnings.push('등록임대주택(필요경비 60%·공제 400만 원, 세액감면)은 세무서 사업자등록과 지자체 임대사업자등록을 모두 하고 임대보증금·임대료 증가율을 5% 이하로 지켜야 합니다. 감면을 받고 의무임대기간(4년·10년)을 채우지 못하면 감면세액과 이자상당액을 냅니다.');
    } else if (!exempt && totalIncome > 0) {
      warnings.push('미등록이면 분리과세 필요경비 50%·공제 200만 원만 적용됩니다. 세무서 사업자등록을 하지 않으면 등록 전날까지의 임대수입 0.2%가 가산세로 붙을 수 있고, 종합과세 종합소득금액은 단순경비율(일반주택 42.6%·고가주택 37.4%)로 추정했습니다.');
    }
    warnings.push('계산은 2026년 귀속(2027년 5월 신고) 기준이며, 지방소득세는 소득세의 10%, 소형주택 임대사업자 감면세액의 농어촌특별세는 감면세액의 20%입니다. 장부·증빙에 따른 실제 경비, 건강보험료, 주민세 등은 별도입니다.');

    var sepTable = [];
    for (var i = 0; i < RENTAL_TAX.tableRent.length; i++) {
      var rv = RENTAL_TAX.tableRent[i];
      var u = rentalSeparateOf(rv, false, 0, 0);
      var r = rentalSeparateOf(rv, true, 0, 0);
      sepTable.push({
        rent: rv,
        unregBase: u.base, unregTax: u.decidedTax, unregLocal: u.localTax, unregTotal: u.total,
        regBase: r.base, regTax: r.decidedTax, regLocal: r.localTax, regTotal: r.total
      });
    }

    return {
      valid: true,
      houses: houses,
      housesLabel: houses === 1 ? '1주택' : (houses === 2 ? '2주택' : '3주택 이상'),
      rent: rent,
      taxableRent: taxableRent,
      deposit: deposit,
      over12: over12,
      highTwo: highTwo,
      nonSmall: nonSmall,
      registered: registered,
      otherIncome: otherIncome,
      deductions: deductions,
      expenseRatePct: expenseRatePct,
      reduction: reductionKey,
      reductionLabel: RENTAL_TAX.reductionLabels[reductionKey],
      reductionPct: reductionPct,
      exempt: exempt,
      deemedEligible: deemedEligible,
      deemedBase: deemedBase,
      deemedRent: deemedRent,
      totalIncome: totalIncome,
      separateEligible: separateEligible,
      sep: sep,
      comp: comp,
      choice: choice,
      chosenTotal: chosenTotal,
      diff: diff,
      verdictKey: verdictKey,
      verdictLabel: verdictLabel,
      sepTable: sepTable,
      warnings: warnings
    };
  }


  /* =========================================================
     부양가족 인적공제 판정 (dependent-credit.html)
     - 소득세법 제50조(기본공제)·제51조(추가공제)·제59조의2(자녀세액공제)
     - 2026년 귀속(2027년 1~2월 연말정산): 소득금액 100만·총급여 500만,
       출산·입양 세액공제 유지(첫째 30만·둘째 50만·셋째 이상 70만)
     - 2027년 귀속(법률 제22151호, 2026.12.22. 공포): 소득금액 300만·총급여 750만,
       출산·입양 세액공제(제59조의2 제3항) 삭제
     - 자녀세액공제 나이: 2026년 귀속 9세 이상·2027년 귀속 10세 이상(법률 제21548호 부칙).
       다만 2017년생은 아동수당 지급으로 경과규정 미적용 → 2016.12.31 이전 출생자만 대상
     ========================================================= */
  var DEPENDENT_CREDIT = {
    years: {
      '2026': { label: '2026년 귀속', incomeLimit: 1000000, salaryLimit: 5000000,
        parentBirthMax: 1966, childBirthMin: 2006, seniorBirthMax: 1956,
        childCreditBirthMax: 2016, birthCredit: true },
      '2027': { label: '2027년 귀속', incomeLimit: 3000000, salaryLimit: 7500000,
        parentBirthMax: 1967, childBirthMin: 2007, seniorBirthMax: 1957,
        childCreditBirthMax: 2016, birthCredit: false }
    },
    baseCredit: 1500000,
    seniorCredit: 1000000,
    disabledCredit: 2000000,
    femaleCredit: 500000,
    singleParentCredit: 1000000,
    femaleIncomeLimit: 30000000,
    localRatePct: 10,
    bracketRates: [6, 15, 24, 35, 38, 40, 42, 45],
    relLabels: { spouse: '배우자', parent: '직계존속', child: '직계비속·입양자', sibling: '형제자매', other: '수급자·위탁아동' },
    birthCreditAmounts: { none: 0, first: 300000, second: 500000, third: 700000 },
    birthCreditLabels: { none: '없음', first: '첫째 30만 원', second: '둘째 50만 원', third: '셋째 이상 70만 원' }
  };

  function dependentCreditCalc(input) {
    input = input || {};
    var yearKey = String(input.year) === '2027' ? '2027' : '2026';
    var y = DEPENDENT_CREDIT.years[yearKey];
    var female = input.female === true || input.female === '1' || input.female === 'y' || input.female === 'female';
    var hasSpouse = input.spouse === true || input.spouse === '1' || input.spouse === 'y';
    var head = !(input.head === false || input.head === '0' || input.head === 'n');
    var gross = Math.max(0, toNum(input.gross, 0));
    var earned = gross > 0 ? earnedIncomeDeduction(gross) : 0;
    var compIncome = Math.max(0, gross - earned);
    var bcKey = String(input.birthCredit || 'none');
    if (DEPENDENT_CREDIT.birthCreditAmounts[bcKey] == null) bcKey = 'none';

    var membersIn = (input.members && input.members.length) ? input.members : [];
    var members = [];
    var basicMemberTotal = 0, seniorTotal = 0, disabledTotal = 0;
    var eligibleCount = 0, eligibleChildTotal = 0, childCreditCount = 0;
    var dupCount = 0, birth2017 = 0;
    var warnings = [];
    for (var i = 0; i < membersIn.length; i++) {
      var m = membersIn[i] || {};
      var rel = String(m.rel || 'none');
      if (rel === 'none' || DEPENDENT_CREDIT.relLabels[rel] == null) continue;
      var birth = Math.floor(toNum(m.birth, 0));
      var incomeType = String(m.incomeType || 'none');
      var income = Math.max(0, toNum(m.income, 0));
      var live = !(m.live === false || m.live === '0' || m.live === 'n');
      var disabled = m.disabled === true || m.disabled === '1' || m.disabled === 'y';
      var dup = m.dup === true || m.dup === '1' || m.dup === 'y';
      var reasons = [];
      var notes = [];
      if (dup) { reasons.push('다른 가족이 이미 공제 중(중복 공제 불가)'); dupCount++; }
      if (!disabled) {
        if (birth <= 0) reasons.push('출생연도 확인 필요');
        else if (rel === 'parent' && birth > y.parentBirthMax) reasons.push('직계존속은 60세 이상(' + y.parentBirthMax + '.12.31 이전 출생)이어야 함');
        else if (rel === 'child' && birth < y.childBirthMin) reasons.push('직계비속·입양자는 20세 이하(' + y.childBirthMin + '.1.1 이후 출생)이어야 함');
        else if (rel === 'sibling' && !(birth <= y.parentBirthMax || birth >= y.childBirthMin)) reasons.push('형제자매는 20세 이하 또는 60세 이상이어야 함');
      }
      if (incomeType === 'work' && income > y.salaryLimit) reasons.push('근로소득만 있는 경우 총급여 ' + comma(y.salaryLimit) + '원 이하 필요');
      else if (incomeType === 'other' && income > y.incomeLimit) reasons.push('연간 소득금액 합계 ' + comma(y.incomeLimit) + '원 이하 필요');
      if (!live) {
        if (rel === 'sibling' || rel === 'other') reasons.push('생계를 같이 해야 함(동거 필요)');
        else if (rel === 'parent') notes.push('주거형편상 별거는 생계를 같이하는 것으로 인정(취학·질병·근무 등 일시퇴거 포함)');
      }
      var eligible = reasons.length === 0;
      var base = eligible ? DEPENDENT_CREDIT.baseCredit : 0;
      var senior = (eligible && birth > 0 && birth <= y.seniorBirthMax) ? DEPENDENT_CREDIT.seniorCredit : 0;
      var dis = (eligible && disabled) ? DEPENDENT_CREDIT.disabledCredit : 0;
      var childCreditOk = false;
      if (eligible) {
        eligibleCount++;
        basicMemberTotal += base; seniorTotal += senior; disabledTotal += dis;
        if (rel === 'child') {
          eligibleChildTotal++;
          if (birth <= y.childCreditBirthMax) { childCreditOk = true; childCreditCount++; }
          else if (birth === 2017) { birth2017++; notes.push('2017년생은 아동수당 지급으로 자녀세액공제 제외(13세 도달 시까지)'); }
        }
      }
      members.push({
        rel: rel, relLabel: DEPENDENT_CREDIT.relLabels[rel], birth: birth,
        eligible: eligible, reasons: reasons, notes: notes,
        base: base, senior: senior, disabled: dis, total: base + senior + dis,
        childCreditEligible: childCreditOk
      });
    }

    var femaleOK = female && compIncome <= DEPENDENT_CREDIT.femaleIncomeLimit && (hasSpouse || (!hasSpouse && head && eligibleCount > 0));
    var singleOK = !hasSpouse && eligibleChildTotal > 0;
    var additionalLabel = '없음';
    var ownAdditional = 0;
    if (singleOK) { ownAdditional = DEPENDENT_CREDIT.singleParentCredit; additionalLabel = '한부모 100만 원'; }
    else if (femaleOK) { ownAdditional = DEPENDENT_CREDIT.femaleCredit; additionalLabel = '부녀자 50만 원'; }
    var additionalNote = (singleOK && female) ? '한부모 공제와 부녀자 공제는 중복되지 않아 한부모 공제(100만 원)를 적용합니다.' : '';

    var personalRaw = DEPENDENT_CREDIT.baseCredit + basicMemberTotal + seniorTotal + disabledTotal + ownAdditional;
    var cap = compIncome;
    var personalTotal = Math.min(personalRaw, cap);
    var capped = personalRaw > cap;

    var childCredit = childTaxCredit(childCreditCount);
    var birthCredit = (y.birthCredit && bcKey !== 'none') ? DEPENDENT_CREDIT.birthCreditAmounts[bcKey] : 0;
    var taxCreditTotal = childCredit + birthCredit;

    var brackets = [];
    for (var b = 0; b < DEPENDENT_CREDIT.bracketRates.length; b++) {
      var rate = DEPENDENT_CREDIT.bracketRates[b];
      var inc = Math.round(personalTotal * rate / 100);
      brackets.push({ ratePct: rate, income: inc, local: Math.round(inc * DEPENDENT_CREDIT.localRatePct / 100), total: inc + Math.round(inc * DEPENDENT_CREDIT.localRatePct / 100) });
    }

    if (capped) warnings.push('인적공제 합계(' + comma(personalRaw) + '원)가 종합소득금액(' + comma(compIncome) + '원)을 넘어 초과분은 공제되지 않습니다(소득세법 제51조 제4항).');
    if (dupCount > 0) warnings.push('맞벌이 부부·형제자매 사이에 같은 부양가족을 중복 공제할 수 없습니다. 한 명만 공제 대상으로 올리세요.');
    if (yearKey === '2027' && bcKey !== 'none') warnings.push('2027년 귀속부터 출산·입양 세액공제는 폐지(법률 제22151호)되어 반영하지 않았습니다.');
    if (yearKey === '2026' && bcKey !== 'none') warnings.push('출산·입양 세액공제는 2026년 12월 31일까지 출생·입양 신고한 자녀까지만 적용됩니다(법률 제22151호 부칙 제21조).');
    if (female && hasSpouse && compIncome > DEPENDENT_CREDIT.femaleIncomeLimit) warnings.push('부녀자 추가공제(50만 원)는 종합소득금액 3,000만 원 이하인 여성만 대상입니다(현재 근로소득금액 ' + comma(compIncome) + '원).');
    if (birth2017 > 0) warnings.push('2017년 출생 자녀는 아동수당 지급으로 자녀세액공제 경과규정이 적용되지 않아 13세가 될 때까지 자녀세액공제 대상에서 빠집니다.');
    if (gross > 0 && compIncome === 0) warnings.push('총급여가 0원이면 인적공제는 종합소득금액 한도(0원)에 걸려 공제 효과가 없습니다.');

    var verdictLabel = '대상 ' + (eligibleCount + 1) + '명 · 인적공제 ' + comma(personalTotal) + '원';

    return {
      valid: true,
      year: yearKey,
      yearLabel: y.label,
      female: female,
      hasSpouse: hasSpouse,
      head: head,
      gross: gross,
      earnedDeduction: earned,
      compIncome: compIncome,
      incomeLimit: y.incomeLimit,
      salaryLimit: y.salaryLimit,
      parentBirthMax: y.parentBirthMax,
      childBirthMin: y.childBirthMin,
      seniorBirthMax: y.seniorBirthMax,
      childCreditBirthMax: y.childCreditBirthMax,
      birthCreditAllowed: y.birthCredit,
      members: members,
      eligibleCount: eligibleCount,
      eligibleChildTotal: eligibleChildTotal,
      friendCount: eligibleCount + 1,
      selfBase: DEPENDENT_CREDIT.baseCredit,
      basicMemberTotal: basicMemberTotal,
      seniorTotal: seniorTotal,
      disabledTotal: disabledTotal,
      femaleOK: femaleOK,
      singleOK: singleOK,
      ownAdditional: ownAdditional,
      additionalLabel: additionalLabel,
      additionalNote: additionalNote,
      personalRaw: personalRaw,
      personalTotal: personalTotal,
      capped: capped,
      cap: cap,
      childCreditCount: childCreditCount,
      childCredit: childCredit,
      birthCreditKey: bcKey,
      birthCredit: birthCredit,
      taxCreditTotal: taxCreditTotal,
      brackets: brackets,
      verdictKey: eligibleCount > 0 ? 'ok' : 'warn',
      verdictLabel: verdictLabel,
      warnings: warnings
    };
  }

  /* =========================================================
     고향사랑기부제 세액공제·답례품 (hometown-donation.html)
     - 조세특례제한법 제58조(2025.12.23 개정: 10만~20만 구간 소득세 40%→지방세 포함 44%)
     - 2027.1.1 시행 개정(법률 제22152호, 2026.12.22. 공포): 지방우대권역별 차등
       1·2권역 44%/16.5%, 3권역 55%/16.5%, 4권역 55%/27.5%(지방소득세 포함)
       소득세 공제율은 50%·25%이고 지방소득세 10% 감면(지방세특례제한법 제167조의2) 포함 시 55%·27.5%
       — 제167조의2 적용기한은 2029.12.31까지 연장: 2026-12-29 국회 본회의 통과(대안 2224184)·2026-12-31 공포(2027-01-01 시행)
     - 특별재난지역 선포일부터 3개월 이내 기부: 20만 원 초과분 33%(모든 권역)
     - 1인 연간 한도 2,000만 원(2025.1.1부터), 답례품·포인트 30% 한도
     ========================================================= */
  var HOMETOWN_DONATION = {
    annualLimit: 20000000,
    replyRatePct: 30,
    disasterRatePct: 33,
    rates: {
      '2026': { '12': [100, 44, 16.5], '3': [100, 44, 16.5], '4': [100, 44, 16.5] },
      '2027': { '12': [100, 44, 16.5], '3': [100, 55, 16.5], '4': [100, 55, 27.5] }
    },
    regionLabels: { '12': '1·2권역', '3': '3권역', '4': '4권역 우대지역' },
    tableAmounts: [100000, 200000, 300000, 500000, 1000000, 5000000, 20000000]
  };

  function hometownCreditOf(amount, yearKey, regionKey, disaster) {
    var a = Math.max(0, Math.min(HOMETOWN_DONATION.annualLimit, toNum(amount, 0)));
    var table = yearKey === '2027' ? HOMETOWN_DONATION.rates['2027'] : HOMETOWN_DONATION.rates['2026'];
    var r = table[regionKey] || table['12'];
    var seg1 = Math.min(a, 100000);
    var seg2 = Math.min(Math.max(a - 100000, 0), 100000);
    var seg3 = Math.max(a - 200000, 0);
    var rate3 = disaster ? HOMETOWN_DONATION.disasterRatePct : r[2];
    var c1 = Math.round(seg1 * r[0] / 100);
    var c2 = Math.round(seg2 * r[1] / 100);
    var c3 = Math.round(seg3 * rate3 / 100);
    return { amount: a, seg1: seg1, seg2: seg2, seg3: seg3, rate1Pct: r[0], rate2Pct: r[1], rate3Pct: rate3,
      c1: c1, c2: c2, c3: c3, total: c1 + c2 + c3 };
  }

  function hometownDonationCalc(input) {
    input = input || {};
    var yearKey = String(input.year) === '2027' ? '2027' : '2026';
    var regionKey = (input.region === '3' || input.region === '4' || input.region === '12') ? String(input.region) : '12';
    var disaster = input.disaster === true || input.disaster === '1' || input.disaster === 'y';
    var requested = Math.max(0, toNum(input.amount, 0));
    var a = Math.min(requested, HOMETOWN_DONATION.annualLimit);
    var overLimit = requested > HOMETOWN_DONATION.annualLimit;
    var taxDue = Math.max(0, toNum(input.taxDue, 0));
    var credit = hometownCreditOf(a, yearKey, regionKey, disaster);
    var applied = taxDue > 0 ? Math.min(credit.total, taxDue) : credit.total;
    var limitedByTax = taxDue > 0 && credit.total > taxDue;
    var national = Math.round(credit.total * 100 / 110);
    var local = credit.total - national;
    var replyGift = Math.round(a * HOMETOWN_DONATION.replyRatePct / 100);
    var totalBenefit = applied + replyGift;

    var comp = [];
    var compDefs = [
      ['y2026', '2026년 기부분 (전국 동일)', '2026', '12'],
      ['y2027-12', '2027년 1·2권역', '2027', '12'],
      ['y2027-3', '2027년 3권역', '2027', '3'],
      ['y2027-4', '2027년 4권역 (우대)', '2027', '4']
    ];
    for (var i = 0; i < compDefs.length; i++) {
      var cd = compDefs[i];
      var cc = hometownCreditOf(a, cd[2], cd[3], disaster);
      comp.push({ key: cd[0], label: cd[1], year: cd[2], region: cd[3], total: cc.total, gift: replyGift, benefit: cc.total + replyGift,
        active: (yearKey === cd[2] && (yearKey === '2026' || regionKey === cd[3])) });
    }

    var table = [];
    for (var j = 0; j < HOMETOWN_DONATION.tableAmounts.length; j++) {
      var amt = HOMETOWN_DONATION.tableAmounts[j];
      table.push({
        amount: amt,
        y2026: hometownCreditOf(amt, '2026', '12', disaster).total,
        y2027_12: hometownCreditOf(amt, '2027', '12', disaster).total,
        y2027_3: hometownCreditOf(amt, '2027', '3', disaster).total,
        y2027_4: hometownCreditOf(amt, '2027', '4', disaster).total,
        current: hometownCreditOf(amt, yearKey, regionKey, disaster).total,
        isCurrent: amt === a
      });
    }

    var warnings = [];
    if (overLimit) warnings.push('1인 연간 기부 한도는 2,000만 원입니다. 한도를 넘은 ' + comma(requested - HOMETOWN_DONATION.annualLimit) + '원은 세액공제·답례품에서 제외됩니다.');
    if (yearKey === '2027' && (regionKey === '3' || regionKey === '4')) {
      var nb = hometownCreditOf(a, '2027', regionKey, false);
      var altRate3 = disaster ? HOMETOWN_DONATION.disasterRatePct : (regionKey === '4' ? 25 : 15);
      var altTotal = Math.round(nb.seg1 * 1) + Math.round(nb.seg2 * 50 / 100) + Math.round(nb.seg3 * altRate3 / 100);
      warnings.push('2027년 ' + (regionKey === '3' ? '3권역 55%' : '4권역 55%·27.5%') + '는 소득세 공제율 50%·25%(조세특례제한법 제58조, 법률 제22152호)에 지방소득세 10% 감면을 더한 비율입니다. 지방세특례제한법 제167조의2 감면은 2026.12.31 일몰 예정이었으나 2026-12-29 국회 본회의를 통과하고 2026-12-31 공포된 지방세특례제한법 일부개정(법률 제22178호·국회 의안 2224184, 2027-01-01 시행)으로 2029.12.31까지 연장이 확정됐습니다. 세액공제용 권역 명단도 시행령 확정 전이라 고향사랑e음 공지로 확인하세요.');
    }
    if (limitedByTax) warnings.push('종합소득산출세액(' + comma(taxDue) + '원)을 넘는 세액공제 ' + comma(credit.total - taxDue) + '원은 공제되지 않고 다음 해로 이월되지 않습니다(조세특례제한법 제58조 제2항).');
    if (requested > 0 && requested < 100000) warnings.push('10만 원 이하 기부는 세액공제 100%지만, 기부처가 거주지가 아닌 다른 지자체여야 합니다(주민등록 기준).');

    var verdictLabel = yearKey === '2027'
      ? HOMETOWN_DONATION.regionLabels[regionKey] + ' · 세액공제 ' + comma(credit.total) + '원'
      : '2026년 기부분 · 세액공제 ' + comma(credit.total) + '원';

    return {
      valid: requested > 0,
      year: yearKey,
      yearLabel: yearKey === '2027' ? '2027년 기부분' : '2026년 기부분',
      region: regionKey,
      regionLabel: yearKey === '2027' ? HOMETOWN_DONATION.regionLabels[regionKey] : '전국 동일',
      disaster: disaster,
      requested: requested,
      amount: a,
      overLimit: overLimit,
      credit: credit,
      national: national,
      local: local,
      taxDue: taxDue,
      applied: applied,
      limitedByTax: limitedByTax,
      replyGift: replyGift,
      totalBenefit: totalBenefit,
      annualLimit: HOMETOWN_DONATION.annualLimit,
      comparison: comp,
      table: table,
      verdictKey: (yearKey === '2027' && (regionKey === '3' || regionKey === '4')) ? 'warn' : 'safe',
      verdictLabel: verdictLabel,
      warnings: warnings
    };
  }

  /* =========================================================
     연말정산 의료비·교육비 세액공제 (medical-education-credit.html)
     - 소득세법 제59조의4 제2항(의료비)·제3항(교육비), 같은 법 시행령 제118조의5·제118조의6
       (소득세법 시행 2026.7.1. 법률 제21221호, 시행령 시행 2026.12.3. 대통령령 제36878호)
     - 의료비: 총급여의 3% 초과분. 일반 15%(연 700만 원 한도), 본인·6세 이하·65세 이상·장애인·중증질환자 15%(한도 없음),
       미숙아·선천성이상아 20%, 난임시술비 30%(모두 한도 없음). 3% 문턱은 일반 → 본인 등 → 미숙아 → 난임 순서로 차감.
       시력보정용 안경·콘택트렌즈 1명당 연 50만 원, 산후조리원 출산 1회당 200만 원(15%, 일반 의료비에 합산).
       실손보험금·본인부담상한제 환급금 등 보전받은 금액은 차감.
     - 교육비: 15%. 본인 한도 없음(대학원·직업능력개발훈련·학자금대출 원리금 포함), 취학 전·초중고 1명당 300만 원,
       대학생 1명당 900만 원, 장애인 특수교육비 한도 없음. 자녀 대학원·직계존속 일반교육비는 제외.
     - 2026.1.1. 지출분부터 교육비 부양가족 소득요건 폐지, 초등 2학년 이하(9세 미만) 예체능 학원·체육시설 공제.
     - 2027.1.1. 지급분부터(법률 제22151호, 2026.12.22. 공포) 취학 전 아동 학원비는 예능 교습 학원만 인정.
     ========================================================= */
  var MED_ED_CREDIT = {
    medicalGeneralCap: 7000000,
    medicalRatePct: 15,
    prematureRatePct: 20,
    infertilityRatePct: 30,
    glassesCapPerPerson: 500000,
    postpartumCapPerBirth: 2000000,
    eduRatePct: 15,
    eduMinorCapPerPerson: 3000000,
    eduCollegeCapPerPerson: 9000000
  };

  function medicalEducationMedicalOf(input) {
    var salary = Math.max(0, toNum(input.salary, 0));
    var threshold = Math.floor(salary * 3 / 100);
    var general = Math.max(0, toNum(input.medicalGeneral, 0));
    var glassesAmt = Math.max(0, toNum(input.glasses, 0));
    var glassesPeople = Math.max(0, Math.floor(toNum(input.glassesPeople, 1)));
    var glassesCap = glassesPeople * MED_ED_CREDIT.glassesCapPerPerson;
    var glassesUsed = Math.min(glassesAmt, glassesCap);
    var postpartumAmt = Math.max(0, toNum(input.postpartum, 0));
    var births = Math.max(0, Math.floor(toNum(input.births, 1)));
    var postpartumCap = births * MED_ED_CREDIT.postpartumCapPerBirth;
    var postpartumUsed = Math.min(postpartumAmt, postpartumCap);
    var reimbursed = Math.max(0, toNum(input.reimbursed, 0));
    var self = Math.max(0, toNum(input.medicalSelf, 0));
    var premature = Math.max(0, toNum(input.premature, 0));
    var infertility = Math.max(0, toNum(input.infertility, 0));
    var generalPoolRaw = general + glassesUsed + postpartumUsed;
    var generalPool = Math.max(0, generalPoolRaw - reimbursed);
    var reimbursedOver = reimbursed > generalPoolRaw;
    var remaining = threshold;
    var generalAfter = Math.max(0, generalPool - remaining);
    remaining = Math.max(0, remaining - generalPool);
    var selfAfter = Math.max(0, self - remaining);
    remaining = Math.max(0, remaining - self);
    var prematureAfter = Math.max(0, premature - remaining);
    remaining = Math.max(0, remaining - premature);
    var infertilityAfter = Math.max(0, infertility - remaining);
    remaining = Math.max(0, remaining - infertility);
    var generalTaxable = Math.min(generalAfter, MED_ED_CREDIT.medicalGeneralCap);
    var generalCapped = generalAfter > MED_ED_CREDIT.medicalGeneralCap;
    var creditGeneral = Math.round(generalTaxable * MED_ED_CREDIT.medicalRatePct / 100);
    var creditSelf = Math.round(selfAfter * MED_ED_CREDIT.medicalRatePct / 100);
    var creditPremature = Math.round(prematureAfter * MED_ED_CREDIT.prematureRatePct / 100);
    var creditInfertility = Math.round(infertilityAfter * MED_ED_CREDIT.infertilityRatePct / 100);
    return {
      salary: salary, threshold: threshold, thresholdLeft: remaining,
      general: general,
      glassesAmt: glassesAmt, glassesPeople: glassesPeople, glassesCap: glassesCap, glassesUsed: glassesUsed, glassesOver: glassesAmt > glassesCap,
      postpartumAmt: postpartumAmt, births: births, postpartumCap: postpartumCap, postpartumUsed: postpartumUsed, postpartumOver: postpartumAmt > postpartumCap,
      reimbursed: reimbursed, reimbursedOver: reimbursedOver,
      self: self, premature: premature, infertility: infertility,
      generalPool: generalPool, generalAfter: generalAfter, selfAfter: selfAfter, prematureAfter: prematureAfter, infertilityAfter: infertilityAfter,
      generalTaxable: generalTaxable, generalCapped: generalCapped,
      creditGeneral: creditGeneral, creditSelf: creditSelf, creditPremature: creditPremature, creditInfertility: creditInfertility,
      totalTaxable: generalTaxable + selfAfter + prematureAfter + infertilityAfter,
      credit: creditGeneral + creditSelf + creditPremature + creditInfertility
    };
  }

  function medicalEducationEduOf(input) {
    var self = Math.max(0, toNum(input.eduSelf, 0));
    var minor = Math.max(0, toNum(input.eduMinor, 0));
    var minorCount = Math.max(0, Math.floor(toNum(input.eduMinorCount, 1)));
    var minorCap = minorCount * MED_ED_CREDIT.eduMinorCapPerPerson;
    var minorUsed = Math.min(minor, minorCap);
    var college = Math.max(0, toNum(input.eduCollege, 0));
    var collegeCount = Math.max(0, Math.floor(toNum(input.eduCollegeCount, 1)));
    var collegeCap = collegeCount * MED_ED_CREDIT.eduCollegeCapPerPerson;
    var collegeUsed = Math.min(college, collegeCap);
    var special = Math.max(0, toNum(input.eduSpecial, 0));
    var taxable = self + minorUsed + collegeUsed + special;
    var credit = Math.round(taxable * MED_ED_CREDIT.eduRatePct / 100);
    return {
      self: self, minor: minor, minorCount: minorCount, minorCap: minorCap, minorUsed: minorUsed, minorOver: minor > minorCap,
      college: college, collegeCount: collegeCount, collegeCap: collegeCap, collegeUsed: collegeUsed, collegeOver: college > collegeCap,
      special: special, taxable: taxable, credit: credit
    };
  }

  function medicalEducationCreditCalc(input) {
    input = input || {};
    var yearKey = String(input.year) === '2027' ? '2027' : '2026';
    var med = medicalEducationMedicalOf(input);
    var edu = medicalEducationEduOf(input);
    var total = med.credit + edu.credit;
    var anyInput = med.general > 0 || med.glassesAmt > 0 || med.postpartumAmt > 0 || med.self > 0 || med.premature > 0 || med.infertility > 0 ||
      edu.self > 0 || edu.minor > 0 || edu.college > 0 || edu.special > 0;
    var warnings = [];
    if (med.generalCapped) warnings.push('일반 부양가족 의료비는 연 700만 원까지만 공제 대상입니다(본인·6세 이하·65세 이상·장애인·중증질환자는 한도 없음).');
    if (med.glassesOver) warnings.push('시력보정용 안경·콘택트렌즈는 기본공제대상자 1명당 연 50만 원까지만 인정됩니다.');
    if (med.postpartumOver) warnings.push('산후조리원 비용은 출산 1회당 200만 원까지만 인정됩니다.');
    if (med.reimbursed > 0) warnings.push('실손보험금·본인부담상한제 환급금은 실제 부담액이 아니어서 의료비에서 차감합니다(일반 의료비에서 먼저 차감).');
    if (med.reimbursedOver) warnings.push('보전받은 금액이 일반 의료비(안경·산후조리원 포함)를 넘어 초과분은 반영하지 않았습니다.');
    if (edu.minorOver) warnings.push('취학 전·초중고 자녀 교육비는 1명당 연 300만 원까지만 공제 대상입니다.');
    if (edu.collegeOver) warnings.push('대학생 자녀 교육비는 1명당 연 900만 원까지만 공제 대상입니다(대학원생 자녀 교육비는 공제 대상 아님).');
    if (med.salary > 0 && med.thresholdLeft > 0 && anyInput) warnings.push('의료비 합계가 총급여 3% 문턱(' + comma(med.threshold) + '원)에 못 미쳐 남은 ' + comma(med.thresholdLeft) + '원은 공제되지 않습니다.');
    if (yearKey === '2027') warnings.push('2027년 귀속부터 취학 전 아동 학원비는 예능을 교습하는 학원만 교육비 세액공제 대상입니다(소득세법 제59조의4 제3항, 법률 제22151호, 2027.1.1. 시행).');
    return {
      valid: med.salary > 0,
      year: yearKey,
      yearLabel: yearKey === '2027' ? '2027년 귀속 (2028년 연말정산)' : '2026년 귀속 (2027년 연말정산)',
      salary: med.salary,
      medical: med,
      education: edu,
      total: total,
      hasAny: anyInput,
      verdictKey: total > 0 ? 'safe' : 'warn',
      verdictLabel: '세액공제 합계 ' + comma(total) + '원',
      warnings: warnings
    };
  }

  /* =========================================================
     기초연금 수급 자격·예상 연금액 (basic-pension.html)
     - 기초연금법 제5조·시행령, 보건복지부고시 제2026-156호(시행 2026.7.30.)
     - 2026년: 기준연금액 월 349,700원(단독 최대), 선정기준액 단독 247만·부부 395.2만 원,
       부부감액 각 20%(부부 합계 559,520원), 최저연금액 기준연금액의 10%(34,970원)
     - 소득인정액 = 월 소득평가액 + 재산의 월 소득환산액
       근로소득 (월 근로소득 − 116만 원) × 70% + 기타소득(사업·재산·공적이전·무료임차 등)
       재산: [(일반재산 − 기본재산액) + (금융재산 − 2,000만 원) − 부채] × 4% ÷ 12
       기본재산액 대도시 1억 3,500만·중소도시 8,500만·농어촌 7,250만 원
       고급자동차(4,000만 원 이상)·회원권은 월 100% 환산
     - 2027년: 1~3월 기준연금액 34만 9,700원 동결(2027년 예산), 4월부터 소득 3구간 차등 지급 개정안
       (하위 0~30% 38만·30~45% 약 35만 9,000·45~70% 34만 9,700원, 부부감액 하위 45% 이하 각 10%)
       기초연금법 개정안은 2026.12.21. 법제사법위원회 통과·본회의 전, 2027년 선정기준액·기준연금액 고시는 12.31 예정
     - 국민연금 급여 연계감액·소득역전방지 감액·최저연금액은 별도 제도라 계산에 반영하지 않음
     ========================================================= */
  var BASIC_PENSION = {
    baseAmount: 349700,
    minRatePct: 10,
    coupleReducePct: 20,
    standard: { single: 2470000, couple: 3952000 },
    baseProperty: { metro: 135000000, city: 85000000, rural: 72500000 },
    regionLabels: { metro: '대도시', city: '중소도시', rural: '농어촌' },
    financeDeduct: 20000000,
    propertyRatePct: 4,
    workDeduct: 1160000,
    workRatePct: 70,
    carThreshold: 40000000,
    next2027: {
      tiers: [
        { max: 550000, amount: 380000, label: '하위 0~30%' },
        { max: 1090000, amount: 359000, label: '하위 30~45%' },
        { max: Infinity, amount: 349700, label: '하위 45~70%' }
      ],
      coupleReduceLowPct: 10,
      coupleReduceHighPct: 20
    }
  };

  function basicPensionCalc(input) {
    input = input || {};
    var yearKey = String(input.year) === '2027' ? '2027' : '2026';
    var couple = input.household === 'couple';
    var region = (input.region === 'city' || input.region === 'rural') ? input.region : 'metro';
    var work = Math.max(0, toNum(input.workIncome, 0));
    var other = Math.max(0, toNum(input.otherIncome, 0));
    var property = Math.max(0, toNum(input.property, 0));
    var finance = Math.max(0, toNum(input.finance, 0));
    var debt = Math.max(0, toNum(input.debt, 0));
    var car = Math.max(0, toNum(input.luxuryCar, 0));
    var warnings = [];
    if (car > 0 && car < BASIC_PENSION.carThreshold) {
      warnings.push('4,000만 원 미만 차량은 고급자동차가 아니라 일반재산(연 4% 환산)에 합산합니다.');
      property += car;
      car = 0;
    }
    var workBase = Math.max(0, work - BASIC_PENSION.workDeduct);
    var workEval = Math.round(workBase * BASIC_PENSION.workRatePct / 100);
    var incomeEval = workEval + other;
    var baseProperty = BASIC_PENSION.baseProperty[region];
    var netGeneral = Math.max(0, property - baseProperty);
    var netFinance = Math.max(0, finance - BASIC_PENSION.financeDeduct);
    var netAsset = Math.max(0, netGeneral + netFinance - debt);
    var assetMonthly = Math.round(netAsset * BASIC_PENSION.propertyRatePct / 100 / 12);
    var carMonthly = car > 0 ? Math.round(car / 12) : 0;
    var assetEval = assetMonthly + carMonthly;
    var recognized = incomeEval + assetEval;
    var standard = couple ? BASIC_PENSION.standard.couple : BASIC_PENSION.standard.single;
    var eligible = recognized <= standard;
    var margin = standard - recognized;
    var baseAmount = BASIC_PENSION.baseAmount;
    var tierKey = '2026';
    var tierLabel = '2026년 기준 (전 구간 동일)';
    var coupleReducePct = couple ? BASIC_PENSION.coupleReducePct : 0;
    var janMar = yearKey === '2027';
    if (yearKey === '2027') {
      var tiers = BASIC_PENSION.next2027.tiers;
      var picked = tiers[tiers.length - 1];
      for (var i = 0; i < tiers.length; i++) {
        if (recognized <= tiers[i].max) { picked = tiers[i]; break; }
      }
      baseAmount = picked.amount;
      tierKey = picked.label;
      tierLabel = '2027년 4월~ 개정안 · ' + picked.label;
      if (couple) coupleReducePct = recognized <= 1090000 ? BASIC_PENSION.next2027.coupleReduceLowPct : BASIC_PENSION.next2027.coupleReduceHighPct;
    }
    var perPerson = Math.round(baseAmount * (100 - coupleReducePct) / 100);
    var household = perPerson * (couple ? 2 : 1);
    var annual = household * 12;
    var minAmount = Math.round(baseAmount * BASIC_PENSION.minRatePct / 100);
    var janMarAmount = BASIC_PENSION.baseAmount;
    if (yearKey === '2027') {
      warnings.push('2027년 1~3월은 기준연금액이 2026년과 같은 월 34만 9,700원으로 동결됩니다(2027년 예산 확정). 4월부터의 구간별 차등 금액은 기초연금법 개정안 기준입니다.');
      warnings.push('2027년 4월 차등 지급(38만·약 35만 9,000·34만 9,700원)과 부부감액 10% 축소는 2026.12.21. 법제사법위원회를 통과한 개정안(본회의 전) 기준이며, 구간 경계(월 소득인정액 약 55만·109만 원)는 정부 설명 기준 대략값입니다.');
      warnings.push('2027년 선정기준액은 12월 31일까지 고시 예정이라 판정에는 2026년 값(단독 247만·부부 395.2만 원)을 그대로 썼습니다. 고시가 나오면 달라질 수 있습니다.');
    }
    if (!eligible) warnings.push('소득인정액이 선정기준액을 ' + comma(-margin) + '원 넘어 기초연금 수급 대상이 아닙니다(만 65세 이상 기준).');
    else if (margin < 50000 && margin >= 0) warnings.push('소득인정액이 선정기준액에 가까워 소득역전방지 감액으로 실제 지급액이 줄 수 있습니다(이 계산기는 별도 감액 미반영).');
    if (other > 0) warnings.push('기타소득에는 국민연금 등 공적연금 월 수령액이 포함됩니다. 국민연금 급여 수준에 따른 연계감액은 이 계산기에 반영하지 않았습니다.');
    if (car > 0) warnings.push('4,000만 원 이상 고급자동차·회원권은 기본재산 공제 없이 월 100%(연 가액 ÷ 12)로 환산합니다. 10년 이상 차량·생업용 차량은 일반재산과 같이 연 4%로 환산됩니다.');
    var verdictLabel = eligible ? ('수급 가능 · ' + (couple ? '부부 합계 ' : '월 ') + comma(household) + '원') : '선정기준액 초과';
    return {
      valid: true,
      year: yearKey,
      yearLabel: yearKey === '2027' ? '2027년' : '2026년',
      couple: couple,
      householdLabel: couple ? '부부가구' : '단독가구',
      region: region,
      regionLabel: BASIC_PENSION.regionLabels[region],
      work: work, workDeduct: BASIC_PENSION.workDeduct, workEval: workEval,
      other: other, incomeEval: incomeEval,
      property: property, baseProperty: baseProperty, netGeneral: netGeneral,
      finance: finance, financeDeduct: BASIC_PENSION.financeDeduct, netFinance: netFinance,
      debt: debt, netAsset: netAsset, assetMonthly: assetMonthly,
      car: car, carMonthly: carMonthly, assetEval: assetEval,
      recognized: recognized, standard: standard, eligible: eligible, margin: margin,
      baseAmount: baseAmount, tierKey: tierKey, tierLabel: tierLabel,
      janMarAmount: janMarAmount, janMar: janMar,
      coupleReducePct: coupleReducePct, perPerson: perPerson, household: household, annual: annual, minAmount: minAmount,
      verdictKey: eligible ? 'safe' : 'over', verdictLabel: verdictLabel, warnings: warnings
    };
  }

  /* =========================================================
     목돈 목표 적금 달성 (savings-goal.html) — 26차
     ---------------------------------------------------------
     - 월납 적금: 매월 초 납입, 만기 일시 지급 (savings.html 과 같은 관례)
       · 월납 단리: 이자 = 월 납입액 × i × n(n+1) ÷ 2 + 이미 모은 돈 × 연이율 × (n ÷ 12)
       · 월복리  : 만기 = 월 납입액 × ((1+i)^n − 1) ÷ i × (1+i) + 이미 모은 돈 × (1+i)^n
       (i = 연 수익률 ÷ 12, n = 개월)
     - 과세: 일반과세 15.4%(소득세 14% + 지방소득세 1.4%),
       ISA 일반형 = 계좌 누적 순이익 200만 원까지 비과세·초과분 9.9%,
       ISA 서민형·농어민형 = 400만 원까지 비과세·초과분 9.9%(조세특례제한법 제91조의18),
       비과세 0%
     - 목표 금액은 세후 기준으로 두고, 필요한 월 납입액을 닫힌 식으로 푼 뒤
       1원 단위로 올리고 실제 세후 잔액이 목표 이상인지 확인해 보정한다.
     ========================================================= */
  var SAVINGS_GOAL = {
    maxYears: 50,
    maxRatePct: 20,
    taxKeys: ['general', 'isa200', 'isa400', 'exempt'],
    tax: {
      general: { key: 'general', label: '일반과세 15.4%', shortLabel: '일반과세', ratePct: 15.4, isaExempt: 0, note: '이자소득세 14% + 지방소득세 1.4%' },
      isa200: { key: 'isa200', label: 'ISA 일반형 (200만 원 비과세 후 9.9%)', shortLabel: 'ISA 일반형', ratePct: 9.9, isaExempt: 2000000, note: '계좌 누적 순이익 200만 원까지 비과세, 초과분 9.9% 분리과세' },
      isa400: { key: 'isa400', label: 'ISA 서민·농어민형 (400만 원 비과세 후 9.9%)', shortLabel: 'ISA 서민형', ratePct: 9.9, isaExempt: 4000000, note: '계좌 누적 순이익 400만 원까지 비과세, 초과분 9.9% 분리과세' },
      exempt: { key: 'exempt', label: '비과세 0%', shortLabel: '비과세', ratePct: 0, isaExempt: 0, note: '이자 전액 비과세(비과세종합저축 등)' }
    }
  };

  function savingsGoalTaxOf(key) {
    return SAVINGS_GOAL.tax[key] || SAVINGS_GOAL.tax.general;
  }

  /** 이자(원) 세금 — ISA 는 비과세 한도(계좌 누적)를 넘는 이자에만 9.9% 분리과세 */
  function savingsGoalTaxAmount(interest, taxKey) {
    var t = savingsGoalTaxOf(taxKey);
    var taxable = Math.max(0, nonNeg(interest) - t.isaExempt);
    if (taxable <= 0 || t.ratePct <= 0) return 0;
    return Math.floor(taxable * t.ratePct / 100);
  }

  /** 월납 적금 계수: A = 이미 모은 돈 1원의 만기 가치, B = 매월 1원(매월 초)의 만기 가치 (세전) */
  function savingsGoalFactors(months, ratePct, method) {
    var n = Math.max(1, Math.round(nonNeg(months)));
    var r = Math.max(0, toNum(ratePct, 0));
    var i = r / 12 / 100;
    var A, B;
    if (method === 'simple') {
      A = 1 + (r / 100) * (n / 12);
      B = n + i * n * (n + 1) / 2;
    } else if (i === 0) {
      A = 1;
      B = n;
    } else {
      var pow = Math.pow(1 + i, n);
      A = pow;
      B = (pow - 1) / i * (1 + i);
    }
    return { n: n, i: i, A: A, B: B };
  }

  /** 주어진 월 납입액(monthly)의 세전·세후 만기 금액 */
  function savingsGoalPlan(current, years, ratePct, method, taxKey, monthly) {
    var f = savingsGoalFactors(years * 12, ratePct, method);
    var pmt = Math.max(0, Math.round(nonNeg(monthly)));
    var cur = Math.max(0, won(nonNeg(current)));
    var gross = Math.round(cur * f.A + pmt * f.B);
    var principal = Math.round(cur + pmt * f.n);
    var interest = Math.max(0, gross - principal);
    var tax = savingsGoalTaxAmount(interest, taxKey);
    return {
      monthly: pmt, gross: gross, principal: principal, interest: interest, tax: tax,
      netInterest: interest - tax, net: gross - tax,
      currentFuture: Math.round(cur * f.A),
      currentInterest: Math.max(0, Math.round(cur * f.A) - cur),
      depositInterest: Math.max(0, interest - Math.max(0, Math.round(cur * f.A) - cur))
    };
  }

  function savingsGoalCalc(input) {
    input = input || {};
    var target = Math.max(0, won(nonNeg(input.target)));
    var current = Math.max(0, won(nonNeg(input.current)));
    var years = Math.round(toNum(input.years, 0));
    if (years < 1) years = 1;
    if (years > SAVINGS_GOAL.maxYears) years = SAVINGS_GOAL.maxYears;
    var months = years * 12;
    var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), SAVINGS_GOAL.maxRatePct));
    var method = input.method === 'simple' ? 'simple' : 'compound';
    var methodLabel = method === 'simple' ? '월납 단리' : '월복리';
    var taxKey = SAVINGS_GOAL.tax[input.taxKey] ? input.taxKey : 'general';
    var t = savingsGoalTaxOf(taxKey);
    var f = savingsGoalFactors(months, ratePct, method);

    function planWith(tk, m) { return savingsGoalPlan(current, years, ratePct, method, tk, m); }

    function requiredFor(tk) {
      if (target <= 0) return 0;
      if (planWith(tk, 0).net >= target) return 0;
      var tt = savingsGoalTaxOf(tk);
      var pmt;
      if (tt.ratePct <= 0) {
        pmt = (target - current * f.A) / f.B;
      } else if (tt.key === 'general') {
        var tr = tt.ratePct / 100;
        pmt = (target - current * f.A + tr * current * (f.A - 1)) / (f.B - tr * (f.B - f.n));
      } else {
        var tr2 = tt.ratePct / 100, K = tt.isaExempt || 0;
        var pmt0 = Math.max(0, (target - current * f.A) / f.B);
        var interest0 = current * (f.A - 1) + pmt0 * (f.B - f.n);
        if (interest0 <= K) pmt = pmt0;
        else pmt = (target - (1 - tr2) * current * f.A - tr2 * current - tr2 * K) / ((1 - tr2) * f.B + tr2 * f.n);
      }
      if (!isFinite(pmt) || pmt < 0) pmt = 0;
      var m = Math.ceil(pmt - 1e-7);
      var guard = 0;
      while (planWith(tk, m).net < target && guard < 1000) { m += 1; guard++; }
      return m;
    }

    var monthly = requiredFor(taxKey);
    var plan = planWith(taxKey, monthly);
    var compare = [];
    var generalMonthly = 0;
    var currentCompare = null;
    for (var k = 0; k < SAVINGS_GOAL.taxKeys.length; k++) {
      var tk = SAVINGS_GOAL.taxKeys[k];
      var tt = savingsGoalTaxOf(tk);
      var tm = requiredFor(tk);
      if (tk === 'general') generalMonthly = tm;
      var row = {
        key: tk, label: tt.shortLabel, fullLabel: tt.label, ratePct: tt.ratePct, isaExempt: tt.isaExempt,
        monthly: tm, plan: planWith(tk, tm)
      };
      compare.push(row);
      if (tk === taxKey) currentCompare = row;
    }
    for (k = 0; k < compare.length; k++) {
      compare[k].diffVsGeneral = generalMonthly - compare[k].monthly;
      compare[k].totalDiff = compare[k].diffVsGeneral * months;
    }

    var warnings = [];
    if (target <= 0) warnings.push('목표 금액을 1원 이상 입력하면 매달 넣어야 할 금액이 계산됩니다.');
    if (target > 0 && current > 0 && planWith(taxKey, 0).net >= target) warnings.push('이미 모은 돈만 굴려도 목표 금액에 도달합니다. 매달 추가 납입은 필요 없습니다.');
    if (target > 0 && ratePct === 0) warnings.push('연 수익률이 0%면 이자 없이 원금만 모읍니다.');
    if (ratePct > 10) warnings.push('연 10%가 넘는 수익률은 예·적금 금리보다 훨씬 높습니다. ETF·주식 기대수익률로 넣었다면 원금 손실 가능성도 함께 보세요.');
    if (taxKey === 'isa200' || taxKey === 'isa400') {
      warnings.push('ISA는 계좌 누적 순이익 ' + comma(t.isaExempt) + '원까지 비과세, 초과분 9.9% 분리과세로 단순 적용했습니다(조세특례제한법 제91조의18). 계약기간 3년 이상·1명당 1계좌, 연 2,000만 원·총 1억 원 납입 한도가 있습니다.');
    }
    if (method === 'simple' && years >= 10) warnings.push('장기간 단리는 복리 효과가 빠져 월복리와 차이가 크게 벌어집니다. 상품의 이자 계산 방식(단리·월복리)을 확인하세요.');
    if (monthly >= 10000000) warnings.push('월 납입액이 1,000만 원을 넘습니다. 목표 금액·기간·수익률을 다시 확인하세요.');

    var already = target > 0 && monthly === 0;
    var verdictKey = target <= 0 ? 'warn' : 'safe';
    var verdictLabel = target <= 0 ? '목표 금액을 입력하세요' : (already ? '추가 납입 없이 달성' : ('매달 ' + comma(monthly) + '원'));

    return {
      valid: target > 0,
      target: target, current: current, years: years, months: months, ratePct: ratePct,
      method: method, methodLabel: methodLabel,
      taxKey: taxKey, taxLabel: t.label, taxShort: t.shortLabel, taxRatePct: t.ratePct, isaExempt: t.isaExempt,
      monthly: monthly, already: already,
      gross: plan.gross, principal: plan.principal, interest: plan.interest, tax: plan.tax,
      netInterest: plan.netInterest, net: plan.net, gap: plan.net - target,
      currentFuture: plan.currentFuture, currentInterest: plan.currentInterest, depositInterest: plan.depositInterest,
      compare: compare, generalMonthly: generalMonthly, currentCompare: currentCompare,
      verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings
    };
  }

  /* =========================================================
     설 세뱃돈·용돈 예산·증여세 한도 (seollal-allowance.html) — 26차
     ---------------------------------------------------------
     - 2027년 설날 2월 7일(일), 설 연휴 2월 6일(토)~2월 8일(월), 대체공휴일 2월 9일(화)
       (우주항공청 2027년도 월력요항, 2026.6.29.)
     - 증여재산공제(상속세 및 증여세법 제53조, 10년 합산): 직계존속 → 미성년 자녀 2,000만 원,
       직계존속 → 성년 자녀 5,000만 원, 배우자 6억 원, 기타 친족(4촌 이내 혈족·3촌 이내 인척) 1,000만 원
     - 합산(제47조②): 증여일 전 10년 이내 동일인(직계존속은 배우자 포함)에게서 받은 증여재산가액 합계가
       1,000만 원 이상이면 이번 증여와 합산. 1,000만 원 미만이면 합산하지 않는다.
     - 세율(제56조 → 제26조): 1억 이하 10%, 5억 이하 20%(-1,000만), 10억 이하 30%(-6,000만),
       30억 이하 40%(-1.6억), 초과 50%(-4.6억). 과세표준 50만 원 미만은 과세하지 않음(제55조②).
     - 신고기한: 증여일이 속하는 달의 말일부터 3개월(제68조). 기한 내 신고 시 신고세액공제 3%(제69조②).
     - 세뱃돈·용돈은 사회통념상 인정되는 범위에서 실제로 쓰면 비과세(제46조 제5호, 국세청 안내).
     - 이전 증여분 기납부세액 공제(제58조)는 반영하지 않는다(증여세·상속세 계산기에서 정밀 계산).
     ========================================================= */
  var SEOLLAL_ALLOWANCE = {
    seollalDate: '2027-02-07',
    holidayRange: '2027-02-06~2027-02-09',
    limits: { minor: 20000000, adult: 50000000 },
    priorAddMin: 10000000,
    minTaxable: 500000,
    filingCreditRatePct: 3
  };

  function seollalAllowanceCalc(input) {
    input = input || {};
    var childAmt = Math.max(0, won(nonNeg(input.childAmt)));
    var childCount = Math.max(0, Math.floor(toNum(input.childCount, 0)));
    var nephewAmt = Math.max(0, won(nonNeg(input.nephewAmt)));
    var nephewCount = Math.max(0, Math.floor(toNum(input.nephewCount, 0)));
    var elderAmt = Math.max(0, won(nonNeg(input.elderAmt)));
    var elderCount = Math.max(0, Math.floor(toNum(input.elderCount, 0)));
    var otherAmt = Math.max(0, won(nonNeg(input.otherAmt)));
    var foodCost = Math.max(0, won(nonNeg(input.foodCost)));
    var giftCost = Math.max(0, won(nonNeg(input.giftCost)));
    var receiveAmt = Math.max(0, won(nonNeg(input.receiveAmt)));
    var minor = input.minor !== 'adult';
    var giftThis = Math.max(0, won(nonNeg(input.giftThis)));
    var giftPrior = Math.max(0, won(nonNeg(input.giftPrior)));

    var childTotal = childAmt * childCount;
    var nephewTotal = nephewAmt * nephewCount;
    var elderTotal = elderAmt * elderCount;
    var giveTotal = childTotal + nephewTotal + elderTotal + otherAmt;
    var careCost = foodCost + giftCost;
    var eventTotal = giveTotal + careCost;
    var netCost = eventTotal - receiveAmt;
    var headcount = childCount + nephewCount + elderCount;
    var avgPerPerson = headcount > 0 ? Math.round(giveTotal / headcount) : 0;

    var limit = minor ? SEOLLAL_ALLOWANCE.limits.minor : SEOLLAL_ALLOWANCE.limits.adult;
    var priorIncluded = giftPrior >= SEOLLAL_ALLOWANCE.priorAddMin ? giftPrior : 0;
    var priorExcluded = giftPrior > 0 && giftPrior < SEOLLAL_ALLOWANCE.priorAddMin;
    var aggregate = giftThis + priorIncluded;
    var remaining = Math.max(0, limit - aggregate);
    var over = Math.max(0, aggregate - limit);
    var bt = bracketTaxOf(over);
    var computedTax = bt.tax;
    var filingCredit = computedTax > 0 ? Math.round(computedTax * SEOLLAL_ALLOWANCE.filingCreditRatePct / 100) : 0;
    var payable = computedTax - filingCredit;
    var tenYearProjected = priorIncluded + giftThis * 10;
    var withinTenYear = tenYearProjected <= limit;

    var warnings = [];
    warnings.push('세뱃돈·용돈은 사회통념상 인정되는 범위에서 실제로 쓰면 증여세 비과세입니다(상증법 제46조 제5호, 국세청 안내). 받은 돈을 모아 예금·주식·부동산 매입자금으로 쓰면 증여로 판단될 수 있습니다.');
    warnings.push(minor
      ? '미성년 자녀가 직계존속(부모·조부모)에게 받는 증여는 10년 합산 2,000만 원까지 공제됩니다(상증법 제53조).'
      : '성인 자녀가 직계존속에게 받는 증여는 10년 합산 5,000만 원까지 공제됩니다(상증법 제53조).');
    if (priorExcluded) warnings.push('최근 10년 증여재산 합계 ' + comma(giftPrior) + '원은 1,000만 원 미만이라 이번 증여와 합산하지 않았습니다(상증법 제47조 제2항).');
    if (priorIncluded > 0) warnings.push('최근 10년 증여재산 합계 ' + comma(priorIncluded) + '원이 1,000만 원 이상이라 이번 증여와 합산했습니다(상증법 제47조 제2항).');
    if (giftThis > 0 && over === 0) warnings.push('이번 설에 받은 ' + comma(giftThis) + '원은 공제 한도 안이라 증여세가 0원입니다. 남은 공제 한도는 ' + comma(remaining) + '원입니다.');
    if (giftThis > 0 && over === 0) {
      if (!withinTenYear) warnings.push('이번 금액(' + comma(giftThis) + '원)을 매년 받으면 10년 합산이 ' + comma(tenYearProjected) + '원이 되어 한도 ' + comma(limit) + '원을 넘습니다.');
      else warnings.push('이번 금액(' + comma(giftThis) + '원)을 10년 내내 받아도 10년 합산 ' + comma(tenYearProjected) + '원으로 한도 ' + comma(limit) + '원 이내입니다.');
    }
    if (over > 0) warnings.push('증여재산공제 한도(' + comma(limit) + '원)를 ' + comma(over) + '원 초과했습니다. 예상 증여세는 ' + comma(payable) + '원(산출세액 ' + comma(computedTax) + '원 − 신고세액공제 3% ' + comma(filingCredit) + '원)이며, 이전 증여분 기납부세액은 빼지 않았습니다.');
    if (over > 0 && bt.belowMin) warnings.push('과세표준이 50만 원 미만이라 증여세를 부과하지 않습니다(상증법 제55조 제2항).');
    if (over > 0) warnings.push('신고·납부 기한은 증여받은 날이 속하는 달의 말일부터 3개월입니다(상증법 제68조). 기한을 넘기면 무신고가산세·납부지연가산세가 붙을 수 있습니다.');
    if (eventTotal === 0) warnings.push('금액을 입력하면 설 예산과 증여세 한도를 계산합니다.');
    if (netCost < 0) warnings.push('받는 세뱃돈이 지출보다 ' + comma(-netCost) + '원 많습니다(순수입).');

    var verdictKey = over > 0 ? 'over' : 'safe';
    var verdictLabel = over > 0 ? ('한도 초과 · 증여세 ' + comma(payable) + '원') : ('공제 한도 여유 ' + comma(remaining) + '원');

    return {
      valid: true,
      seollalDate: SEOLLAL_ALLOWANCE.seollalDate, holidayRange: SEOLLAL_ALLOWANCE.holidayRange,
      childAmt: childAmt, childCount: childCount, childTotal: childTotal,
      nephewAmt: nephewAmt, nephewCount: nephewCount, nephewTotal: nephewTotal,
      elderAmt: elderAmt, elderCount: elderCount, elderTotal: elderTotal,
      otherAmt: otherAmt, giveTotal: giveTotal,
      foodCost: foodCost, giftCost: giftCost, careCost: careCost,
      eventTotal: eventTotal, receiveAmt: receiveAmt, netCost: netCost,
      headcount: headcount, avgPerPerson: avgPerPerson,
      minor: minor, limit: limit, giftThis: giftThis, giftPrior: giftPrior,
      priorIncluded: priorIncluded, priorExcluded: priorExcluded,
      aggregate: aggregate, remaining: remaining, over: over,
      taxBase: over, bracket: bt, computedTax: computedTax, filingCredit: filingCredit, payable: payable,
      tenYearProjected: tenYearProjected, withinTenYear: withinTenYear,
      verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings
    };
  }

  /* =========================================================
     구독료·고정비 절감 복리 (fixed-cost-saving.html) — 28차
     ---------------------------------------------------------
     - 5개 항목(OTT·구독료, 커피·카페, 배달·외식, 통신비, 기타 고정비)에서
       매달 줄이기로 한 금액의 합 = 월 절감액, 연간 절감액 = 월 절감액 × 12
     - 월 절감액을 매월 초 자동이체로 적립한다고 보고, savings-goal 과 같은
       월복리·단리 계수로 세후 적립금을 계산한다.
       · 월복리: 만기 = 월 절감액 × ((1+i)^n − 1) ÷ i × (1+i)
       · 단리  : 이자 = 월 절감액 × i × n(n+1) ÷ 2
       (i = 연 수익률 ÷ 12, n = 개월)
     - 과세: 일반과세 15.4%(소득세 14% + 지방소득세 1.4%),
       ISA 일반형 200만·서민형 400만 원 비과세 후 9.9% 분리과세(조세특례제한법 제91조의18),
       비과세 0%. 절감액은 이미 세후 소득에서 나온 돈이라 원금에는 세금이 없고 이자에만 과세.
     - 2027년 최저임금 10,700원(고용노동부 고시 제2026-60호)으로 절감액을 시간으로 환산.
     ========================================================= */
  var FIXED_COST = {
    maxYears: 50,
    maxRatePct: 20,
    minWage2027: 10700,
    minWage2026: 10320,
    periodYears: [1, 3, 5, 10, 20],
    rateGrid: [2.5, 3.5, 5, 7],
    items: [
      { key: 'ott', label: 'OTT·구독료' },
      { key: 'coffee', label: '커피·카페' },
      { key: 'delivery', label: '배달·외식' },
      { key: 'telecom', label: '통신비' },
      { key: 'other', label: '기타 고정비' }
    ],
    presets: {
      ottDelivery: { key: 'ottDelivery', label: 'OTT 2개+배달 주2회', amounts: { ott: 25000, coffee: 0, delivery: 40000, telecom: 0, other: 0 } },
      coffeeTelecom: { key: 'coffeeTelecom', label: '커피+통신비', amounts: { ott: 0, coffee: 40000, delivery: 0, telecom: 20000, other: 0 } },
      all: { key: 'all', label: '전체 점검 (OTT·커피·배달·통신)', amounts: { ott: 25000, coffee: 40000, delivery: 40000, telecom: 20000, other: 0 } },
      light: { key: 'light', label: '3만 원 가볍게', amounts: { ott: 10000, coffee: 20000, delivery: 0, telecom: 0, other: 0 } }
    }
  };

  function fixedCostSavingCalc(input) {
    input = input || {};
    var amounts = {};
    var monthly = 0;
    for (var q = 0; q < FIXED_COST.items.length; q++) {
      var k = FIXED_COST.items[q].key;
      var v = Math.max(0, won(nonNeg(input[k])));
      amounts[k] = v;
      monthly += v;
    }
    var years = Math.round(toNum(input.years, 0));
    if (years < 1) years = 1;
    if (years > FIXED_COST.maxYears) years = FIXED_COST.maxYears;
    var months = years * 12;
    var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), FIXED_COST.maxRatePct));
    var method = input.method === 'simple' ? 'simple' : 'compound';
    var methodLabel = method === 'simple' ? '월납 단리' : '월복리';
    var taxKey = SAVINGS_GOAL.tax[input.taxKey] ? input.taxKey : 'general';
    var t = savingsGoalTaxOf(taxKey);

    var annual = monthly * 12;
    var minWage = FIXED_COST.minWage2027;
    var hoursPerMonth = monthly / minWage;
    var hoursPerYear = annual / minWage;

    function planAt(yrs, tk) { return savingsGoalPlan(0, yrs, ratePct, method, tk, monthly); }
    var plan = planAt(years, taxKey);

    var periods = [];
    for (var p = 0; p < FIXED_COST.periodYears.length; p++) {
      var py = FIXED_COST.periodYears[p];
      var pp = planAt(py, taxKey);
      periods.push({
        years: py, months: py * 12, principal: pp.principal, interest: pp.interest,
        tax: pp.tax, netInterest: pp.netInterest, net: pp.net,
        growthPct: pp.principal > 0 ? (pp.net - pp.principal) / pp.principal * 100 : 0
      });
    }

    var taxCompare = [];
    var generalNet = 0;
    for (var i = 0; i < SAVINGS_GOAL.taxKeys.length; i++) {
      var tk = SAVINGS_GOAL.taxKeys[i];
      var tt = savingsGoalTaxOf(tk);
      var tp = planAt(years, tk);
      if (tk === 'general') generalNet = tp.net;
      taxCompare.push({
        key: tk, label: tt.shortLabel, fullLabel: tt.label, ratePct: tt.ratePct, isaExempt: tt.isaExempt,
        tax: tp.tax, net: tp.net, netInterest: tp.netInterest
      });
    }
    for (i = 0; i < taxCompare.length; i++) taxCompare[i].diffVsGeneral = taxCompare[i].net - generalNet;

    var simplePlan = savingsGoalPlan(0, years, ratePct, 'simple', taxKey, monthly);
    var compoundPlan = savingsGoalPlan(0, years, ratePct, 'compound', taxKey, monthly);
    var methodDiff = compoundPlan.net - simplePlan.net;

    var rateRows = [];
    for (var r = 0; r < FIXED_COST.rateGrid.length; r++) {
      var rg = FIXED_COST.rateGrid[r];
      var rp = savingsGoalPlan(0, years, rg, method, taxKey, monthly);
      rateRows.push({ ratePct: rg, net: rp.net, interest: rp.interest, tax: rp.tax, netInterest: rp.netInterest });
    }

    var warnings = [];
    if (monthly <= 0) warnings.push('줄이기로 한 월 고정비를 1원 이상 입력하면 모아지는 돈이 계산됩니다.');
    if (monthly > 0 && monthly < 30000) warnings.push('월 절감액 ' + comma(monthly) + '원은 1년에 ' + comma(annual) + '원, 2027년 최저시급 10,700원으로 ' + (Math.round(hoursPerYear * 10) / 10) + '시간입니다. 작아 보여도 적립하면 불어납니다.');
    if (ratePct === 0) warnings.push('연 수익률이 0%면 이자 없이 절감액 원금만 모읍니다.');
    if (ratePct > 10) warnings.push('연 10%가 넘는 수익률은 예·적금 금리보다 훨씬 높습니다. ETF·주식 기대수익률로 넣었다면 원금 손실 가능성도 함께 보세요.');
    if (taxKey === 'isa200' || taxKey === 'isa400') warnings.push('ISA는 계좌 누적 순이익 ' + comma(t.isaExempt) + '원까지 비과세, 초과분 9.9% 분리과세로 단순 적용했습니다(조세특례제한법 제91조의18). 계약기간 3년 이상·1명당 1계좌, 연 2,000만 원·총 1억 원 납입 한도가 있습니다.');
    if (method === 'simple' && years >= 10) warnings.push('장기간 단리는 복리 효과가 빠져 월복리와 차이가 크게 벌어집니다. 적립식 상품의 이자 계산 방식을 확인하세요.');
    if (monthly >= 5000000) warnings.push('월 절감액이 500만 원을 넘습니다. 항목별 금액을 다시 확인하세요.');

    var verdictKey = monthly <= 0 ? 'warn' : 'safe';
    var verdictLabel = monthly <= 0 ? '절감액을 입력하세요' : ('월 ' + comma(monthly) + '원 · 연 ' + comma(annual) + '원');

    return {
      valid: monthly > 0,
      amounts: amounts, monthly: monthly, annual: annual,
      minWage: minWage, hoursPerMonth: hoursPerMonth, hoursPerYear: hoursPerYear,
      years: years, months: months, ratePct: ratePct, method: method, methodLabel: methodLabel,
      taxKey: taxKey, taxLabel: t.label, taxShort: t.shortLabel, taxRatePct: t.ratePct, isaExempt: t.isaExempt,
      principal: plan.principal, interest: plan.interest, tax: plan.tax, netInterest: plan.netInterest, net: plan.net,
      growthPct: plan.principal > 0 ? (plan.net - plan.principal) / plan.principal * 100 : 0,
      periods: periods, taxCompare: taxCompare, rateRows: rateRows,
      simpleNet: simplePlan.net, compoundNet: compoundPlan.net, methodDiff: methodDiff,
      verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings
    };
  }


  /* =========================================================
     비상금·생활비 버팀목 계산 (emergency-fund.html) — 29차
     ---------------------------------------------------------
     - 월 필수 생활비 5항목(주거비·식비·생필품·교통·통신·보험·의료·교육·대출·카드 상환) 합
       → 월 필수생활비, 연간 필수생활비(월 × 12)
     - 소득 유형별 기본 개월(맞벌이 3 · 외벌이 안정 6 · 프리랜서 변동 9 · 자영업 12)
       + 부양가족 1명당 +1개월(최대 +3개월) = 권장 개월
       → 권장 비상금 = 월 필수생활비 × 권장 개월
     - 현재 비상금 · 월 저축 여력 · 연 수익률 · 과세(일반과세 15.4% · 비과세 0%)
     - 현재 비상금으로 소득이 끊겼을 때 버티는 개월(runway = 현재 비상금 ÷ 월 생활비),
       지출 10%·20% 절감 시 버팀, 월 저축 여력으로 권장 비상금까지 걸리는 개월(매월 초 저축·월복리),
       3·6·9·12·15개월 목표 표, 예치 금리별 이자 표, 2027 최저임금 10,700원 시간 환산
     - 근거: 소득세법 제129조(이자소득세 14%), 지방세법 제103조의13(지방소득세 1.4%),
       조세특례제한법 제88조의2(비과세종합저축 — 1인 저축원금 5,000만 원, 65세 이상 기초연금 수급자·장애인 등),
       예금자보호법(2025.9.1 시행 — 금융기관별 1인당 원금+이자 합계 1억 원),
       2027년 최저임금 10,700원(고용노동부 고시 제2026-60호)
     ========================================================= */
  var EMERGENCY_FUND = {
    maxRatePct: 10,
    maxDependents: 6,
    maxExtraMonths: 3,
    minWage2027: 10700,
    protectionLimit: 100000000,
    targetMonthsGrid: [3, 6, 9, 12, 15],
    rateGrid: [2.0, 2.5, 3.0, 3.5, 4.0],
    incomeTypes: [
      { key: 'dual', label: '맞벌이 (두 사람 소득)', shortLabel: '맞벌이', baseMonths: 3 },
      { key: 'single', label: '외벌이·안정 (월급 고정)', shortLabel: '외벌이·안정', baseMonths: 6 },
      { key: 'variable', label: '프리랜서·변동소득 (3.3% 등)', shortLabel: '프리랜서·변동', baseMonths: 9 },
      { key: 'business', label: '자영업·사업소득', shortLabel: '자영업·사업', baseMonths: 12 }
    ],
    categories: [
      { key: 'housing', label: '주거비 (월세·관리비)', hint: '월세·관리비·전세대출 이자처럼 매달 나가는 주거 비용. 원금 상환은 제외합니다.' },
      { key: 'food', label: '식비·생필품', hint: '집밥·장보기·생필품처럼 줄이기 어려운 최소 식비. 외식·배달·커피는 빼고 잡습니다.' },
      { key: 'transit', label: '교통·통신', hint: '출퇴근 교통비·기름값·휴대폰·인터넷 요금.' },
      { key: 'care', label: '보험·의료·교육', hint: '건강보험료·실손보험료·병원비·자녀 학원비·등하원 비용.' },
      { key: 'debt', label: '대출·카드 상환', hint: '신용대출·자동차 할부·카드 할부의 매달 상환액. 원리금균등 상환액을 넣습니다.' }
    ],
    taxKeys: ['general', 'exempt'],
    tax: {
      general: { key: 'general', label: '일반과세 15.4%', shortLabel: '일반과세', ratePct: 15.4, note: '이자소득세 14% + 지방소득세 1.4%' },
      exempt: { key: 'exempt', label: '비과세 0% (비과세종합저축 등)', shortLabel: '비과세', ratePct: 0, note: '조세특례제한법 제88조의2 — 65세 이상 기초연금 수급자·장애인 등, 1인 5,000만 원 한도' }
    },
    presets: {
      single: { key: 'single', label: '1인 자취 (외벌이·안정)', amounts: { housing: 500000, food: 350000, transit: 150000, care: 100000, debt: 100000 }, incomeType: 'single', dependents: 0, current: 3000000, monthlySave: 300000, ratePct: 3.0 },
      dual: { key: 'dual', label: '맞벌이 신혼 (2인)', amounts: { housing: 800000, food: 650000, transit: 300000, care: 250000, debt: 500000 }, incomeType: 'dual', dependents: 0, current: 5000000, monthlySave: 600000, ratePct: 3.0 },
      family: { key: 'family', label: '외벌이 4인 가구', amounts: { housing: 700000, food: 900000, transit: 350000, care: 550000, debt: 500000 }, incomeType: 'single', dependents: 2, current: 6000000, monthlySave: 500000, ratePct: 3.0 },
      freelance: { key: 'freelance', label: '프리랜서·1인 (변동소득)', amounts: { housing: 600000, food: 400000, transit: 180000, care: 170000, debt: 150000 }, incomeType: 'variable', dependents: 0, current: 2000000, monthlySave: 400000, ratePct: 3.0 }
    }
  };

  function emergencyIncomeTypeOf(key) {
    for (var i = 0; i < EMERGENCY_FUND.incomeTypes.length; i++) {
      if (EMERGENCY_FUND.incomeTypes[i].key === key) return EMERGENCY_FUND.incomeTypes[i];
    }
    return EMERGENCY_FUND.incomeTypes[1];
  }

  function emergencyTaxOf(key) {
    return EMERGENCY_FUND.tax[key] || EMERGENCY_FUND.tax.general;
  }

  /** 이자(원) 세금 — floor(이자 × 세율) */
  function emergencyTaxAmount(interest, taxKey) {
    var t = emergencyTaxOf(taxKey);
    if (t.ratePct <= 0) return 0;
    return Math.floor(Math.max(0, nonNeg(interest)) * t.ratePct / 100);
  }

  /** 현재 잔액에 매월 초 저축액을 넣고 월복리로 굴려 목표까지 걸리는 개월 수. 저축 여력 없으면 -1 */
  function emergencyMonthsTo(goal, start, save, ratePct) {
    if (goal <= start) return 0;
    if (save <= 0) return -1;
    var i = Math.max(0, ratePct) / 100 / 12;
    var bal = start, n = 0;
    while (bal < goal && n < 1200) {
      bal = bal * (1 + i) + save;
      n++;
    }
    return bal >= goal ? n : -1;
  }

  function emergencyFundCalc(input) {
    input = input || {};
    var amounts = {};
    var monthly = 0;
    for (var q = 0; q < EMERGENCY_FUND.categories.length; q++) {
      var k = EMERGENCY_FUND.categories[q].key;
      var v = Math.max(0, won(nonNeg(input[k])));
      amounts[k] = v;
      monthly += v;
    }
    var type = emergencyIncomeTypeOf(input.incomeType);
    var dependents = Math.round(toNum(input.dependents, 0));
    if (dependents < 0) dependents = 0;
    if (dependents > EMERGENCY_FUND.maxDependents) dependents = EMERGENCY_FUND.maxDependents;
    var extraMonths = Math.min(EMERGENCY_FUND.maxExtraMonths, dependents);
    var recMonths = type.baseMonths + extraMonths;
    var current = Math.max(0, won(nonNeg(input.current)));
    var monthlySave = Math.max(0, won(nonNeg(input.monthlySave)));
    var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), EMERGENCY_FUND.maxRatePct));
    var taxKey = EMERGENCY_FUND.tax[input.taxKey] ? input.taxKey : 'general';
    var t = emergencyTaxOf(taxKey);

    var annual = monthly * 12;
    var target = monthly * recMonths;
    var shortfall = Math.max(0, target - current);
    var excess = Math.max(0, current - target);
    var coveragePct = target > 0 ? current / target * 100 : 0;
    var runwayNow = monthly > 0 ? current / monthly : 0;
    var monthsToTarget = target <= 0 ? -1 : emergencyMonthsTo(target, current, monthlySave, ratePct);
    var minWage = EMERGENCY_FUND.minWage2027;
    var targetWageHours = target / minWage;

    function interestAt(principal, rPct, tk) {
      var gross = principal * rPct / 100;
      var tax = emergencyTaxAmount(gross, tk);
      return { gross: gross, tax: tax, net: gross - tax };
    }
    var currentAnnual = interestAt(current, ratePct, taxKey);
    var targetAnnual = interestAt(target, ratePct, taxKey);
    var currentMonthlyNet = Math.round(currentAnnual.net / 12);
    var targetMonthlyNet = Math.round(targetAnnual.net / 12);

    var targetTable = [];
    for (var g = 0; g < EMERGENCY_FUND.targetMonthsGrid.length; g++) {
      var gm = EMERGENCY_FUND.targetMonthsGrid[g];
      var gt = monthly * gm;
      var gi = interestAt(gt, ratePct, taxKey);
      targetTable.push({
        months: gm, target: gt,
        shortfall: Math.max(0, gt - current), excess: Math.max(0, current - gt),
        monthsNeeded: emergencyMonthsTo(gt, current, monthlySave, ratePct),
        annualNet: gi.net, monthlyNet: Math.round(gi.net / 12),
        isRecommended: gm === recMonths
      });
    }

    var runwayRows = [
      { key: 'now', label: '지금 소득이 끊기면 (현재 비상금)', expense: monthly, months: runwayNow, isRecommended: false },
      { key: 'cut10', label: '지출 10% 줄이면', expense: Math.round(monthly * 0.9), months: monthly > 0 ? current / (monthly * 0.9) : 0, isRecommended: false },
      { key: 'cut20', label: '지출 20% 줄이면', expense: Math.round(monthly * 0.8), months: monthly > 0 ? current / (monthly * 0.8) : 0, isRecommended: false },
      { key: 'target', label: '권장 비상금을 채우면', expense: monthly, months: recMonths, isRecommended: true }
    ];

    var rateRows = [];
    for (var r = 0; r < EMERGENCY_FUND.rateGrid.length; r++) {
      var rp = EMERGENCY_FUND.rateGrid[r];
      var ri = interestAt(current, rp, 'general');
      rateRows.push({
        ratePct: rp, monthlyGross: current * rp / 100 / 12, annualGross: ri.gross,
        annualTaxGeneral: ri.tax, annualNetGeneral: ri.net, annualNetExempt: ri.gross,
        isCurrent: Math.abs(rp - ratePct) < 1e-9
      });
    }

    var warnings = [];
    if (monthly <= 0) {
      warnings.push('월 필수 생활비를 1원 이상 입력하면 권장 비상금이 계산됩니다.');
    } else {
      if (monthlySave <= 0 && shortfall > 0) warnings.push('월 저축 여력이 0원이면 권장 비상금까지 걸리는 기간을 계산할 수 없습니다.');
      if (current >= target) warnings.push('이미 권장 비상금(' + comma(target) + '원)을 채웠습니다. 남는 돈은 예치처를 나눠 예금자보호 한도(금융기관별 1인 1억 원)를 확인하세요.');
      if (ratePct === 0) warnings.push('연 수익률이 0%면 이자 없이 원금만 모읍니다.');
      if (ratePct > 5) warnings.push('연 5%가 넘는 수익률은 예·적금 금리보다 훨씬 높습니다. 비상금은 원금 손실 없는 예·적금·파킹통장·CMA에 두는 것이 원칙입니다.');
      if (current > EMERGENCY_FUND.protectionLimit) warnings.push('현재 비상금이 1억 원을 넘습니다. 예금자보호는 금융기관별 1인당 원금+이자 합계 1억 원까지입니다(2025.9.1 시행).');
      if (monthly >= 10000000) warnings.push('월 필수 생활비가 1,000만 원을 넘습니다. 항목별 금액을 다시 확인하세요.');
      if (taxKey === 'exempt') warnings.push('비과세종합저축은 65세 이상 기초연금 수급자·장애인 등만 가입할 수 있고, 1인 5,000만 원 한도입니다(조세특례제한법 제88조의2).');
    }

    var verdictKey = monthly <= 0 ? 'warn' : (current >= target ? 'safe' : 'warn');
    var verdictLabel;
    if (monthly <= 0) verdictLabel = '월 생활비를 입력하세요';
    else if (current >= target) verdictLabel = excess > 0 ? ('권장 비상금 충족 · +' + comma(excess) + '원') : '권장 비상금 충족';
    else verdictLabel = '권장의 ' + (Math.round(coveragePct * 10) / 10) + '% · ' + comma(shortfall) + '원 부족';

    return {
      valid: monthly > 0,
      amounts: amounts, monthly: monthly, annual: annual,
      incomeType: type.key, incomeTypeLabel: type.label, incomeTypeShort: type.shortLabel,
      baseMonths: type.baseMonths, dependents: dependents, extraMonths: extraMonths, recMonths: recMonths,
      target: target, current: current, shortfall: shortfall, excess: excess, coveragePct: coveragePct,
      monthlySave: monthlySave, ratePct: ratePct,
      taxKey: taxKey, taxLabel: t.label, taxShort: t.shortLabel, taxRatePct: t.ratePct,
      runwayNow: runwayNow, monthsToTarget: monthsToTarget,
      minWage: minWage, targetWageHours: targetWageHours,
      currentAnnualGross: currentAnnual.gross, currentAnnualTax: currentAnnual.tax, currentAnnualNet: currentAnnual.net,
      targetAnnualGross: targetAnnual.gross, targetAnnualTax: targetAnnual.tax, targetAnnualNet: targetAnnual.net,
      currentMonthlyNet: currentMonthlyNet, targetMonthlyNet: targetMonthlyNet,
      targetTable: targetTable, runwayRows: runwayRows, rateRows: rateRows,
      verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings
    };
  }

  /* =========================================================
     해외결제 카드·환전·DCC 수수료 비교 (fx-card-fee.html) — 30차
     ---------------------------------------------------------
     - 통화 5종(USD·JPY·EUR·VND·THB)과 기준 환율(원/단위)을 넣어 외화 결제 금액의
       기준 원화 환산액(baseKrw)을 구합니다. JPY·VND는 100단위(100엔·100동) 고시입니다.
     - 결제 수단 4종:
       ① 트래블카드: 환전 스프레드 + 해외 이용 수수료(기본 0%·0% 가정, 직접 수정)
       ② 일반 신용카드 현지통화 결제: 국제브랜드 수수료(Visa·Mastercard·JCB 0.8~1.1%, AMEX 1.0~1.4%)
          + 해외서비스(이용) 수수료 0.18~0.3%
       ③ 일반 신용카드 DCC(원화결제): 가맹점 마크업 3~8%(기본 5%) 후 해외원화결제(해외서비스) 수수료
       ④ 은행 현금 환전: 현찰 스프레드(주요 통화 1.75%, 동남아 통화 참고 2.5~3.5%) × 우대율 0/50/80/90/100%
     - 결과: 4수단 총액·수수료율·최저 대비 차이, DCC 마크업 3~8% 민감도 표, 사용액 규모별 표,
       프리셋 4종(도쿄 10만 엔·미국 $500·유럽 €800·다낭 500만 동)
     - 기본 환율은 2026-12-24 주간 종가 참고값 — 직접 수정 가능. 실시간 환율이 아닙니다.
     ========================================================= */
  var FX_CARD_FEE = {
    maxRate: 1000000,
    maxPct: 50,
    referenceNote: '2026-12-24 주간 종가 참고값',
    brandRange: [0.8, 1.4],
    serviceRange: [0.18, 0.3],
    dccRange: [3, 8],
    dccGrid: [3, 4, 5, 6, 7, 8],
    bankPrefs: [0, 50, 80, 90, 100],
    defaultBrandPct: 1.0,
    defaultServicePct: 0.2,
    defaultDccPct: 5,
    defaultTravelSpreadPct: 0,
    defaultTravelFeePct: 0,
    optionOrder: ['travel', 'credit', 'bank', 'dcc'],
    currencies: [
      { key: 'USD', label: '미국 달러 (USD)', shortLabel: '미국 달러', symbol: '$', unit: 1, unitLabel: '1달러', rate: 1455, bankSpreadPct: 1.75, amountGrid: [100, 300, 500, 1000, 2000], major: true },
      { key: 'JPY', label: '일본 엔 (JPY)', shortLabel: '일본 엔', symbol: '¥', unit: 100, unitLabel: '100엔', rate: 940, bankSpreadPct: 1.75, amountGrid: [10000, 30000, 50000, 100000, 200000], major: true },
      { key: 'EUR', label: '유로 (EUR)', shortLabel: '유로', symbol: '€', unit: 1, unitLabel: '1유로', rate: 1630, bankSpreadPct: 1.75, amountGrid: [100, 300, 500, 800, 1500], major: true },
      { key: 'VND', label: '베트남 동 (VND)', shortLabel: '베트남 동', symbol: '₫', unit: 100, unitLabel: '100동', rate: 5.55, bankSpreadPct: 3.5, amountGrid: [1000000, 3000000, 5000000, 10000000, 20000000], major: false },
      { key: 'THB', label: '태국 바트 (THB)', shortLabel: '태국 바트', symbol: '฿', unit: 1, unitLabel: '1바트', rate: 44.5, bankSpreadPct: 2.5, amountGrid: [3000, 5000, 10000, 20000, 50000], major: false }
    ],
    brands: [
      { key: 'visa', label: 'Visa', feePct: 1.0, rangeLabel: '0.8~1.1%' },
      { key: 'mastercard', label: 'Mastercard', feePct: 1.0, rangeLabel: '0.8~1.1%' },
      { key: 'jcb', label: 'JCB', feePct: 1.0, rangeLabel: '0.8~1.1%' },
      { key: 'amex', label: 'AMEX', feePct: 1.2, rangeLabel: '1.0~1.4%' }
    ],
    optionLabels: {
      travel: { label: '트래블카드', shortLabel: '트래블카드' },
      credit: { label: '신용카드 현지통화 결제', shortLabel: '신용카드 현지통화' },
      dcc: { label: '신용카드 DCC(원화결제)', shortLabel: 'DCC 원화결제' },
      bank: { label: '은행 현금 환전', shortLabel: '은행 현금' }
    },
    presets: [
      { key: 'tokyo', label: '도쿄 10만 엔', currency: 'JPY', amount: 100000 },
      { key: 'usa', label: '미국 $500', currency: 'USD', amount: 500 },
      { key: 'europe', label: '유럽 €800', currency: 'EUR', amount: 800 },
      { key: 'danang', label: '다낭 500만 동', currency: 'VND', amount: 5000000 }
    ]
  };

  function fxCurrencyOf(key) {
    for (var i = 0; i < FX_CARD_FEE.currencies.length; i++) {
      if (FX_CARD_FEE.currencies[i].key === key) return FX_CARD_FEE.currencies[i];
    }
    return FX_CARD_FEE.currencies[1];
  }

  function fxBrandOf(key) {
    for (var i = 0; i < FX_CARD_FEE.brands.length; i++) {
      if (FX_CARD_FEE.brands[i].key === key) return FX_CARD_FEE.brands[i];
    }
    return FX_CARD_FEE.brands[0];
  }

  /** 4개 결제 수단의 최종 원화 청구액(원 반올림). p: 요율 7종(퍼센트 단위) */
  function fxOptionTotals(base, p) {
    var travel = Math.round(base * (1 + (p.travelSpreadPct + p.travelFeePct) / 100));
    var credit = Math.round(base * (1 + (p.brandPct + p.servicePct) / 100));
    var dcc = Math.round(base * (1 + p.dccPct / 100) * (1 + p.servicePct / 100));
    var bankEff = p.bankSpreadPct * (1 - p.bankPrefPct / 100);
    var bank = Math.round(base * (1 + bankEff / 100));
    return { travel: travel, credit: credit, dcc: dcc, bank: bank, bankEffectiveSpreadPct: bankEff };
  }

  /** 동률이면 옵션 순서(트래블카드 → 신용카드 현지통화 → 은행 현금 → DCC)로 최저를 고릅니다. */
  function fxRankKey(totals) {
    var order = FX_CARD_FEE.optionOrder;
    var best = order[0];
    for (var i = 1; i < order.length; i++) {
      if (totals[order[i]] < totals[best]) best = order[i];
    }
    return best;
  }

  function fxCardFeeCalc(input) {
    input = input || {};
    var cur = fxCurrencyOf(input.currency);
    var amount = Math.max(0, nonNeg(input.amount));
    var rate = toNum(input.rate, cur.rate);
    if (rate < 0) rate = 0;
    if (rate > FX_CARD_FEE.maxRate) rate = FX_CARD_FEE.maxRate;
    var brand = fxBrandOf(input.brand);
    var brandPct = Math.max(0, Math.min(toNum(input.brandPct, brand.feePct), FX_CARD_FEE.maxPct));
    var servicePct = Math.max(0, Math.min(toNum(input.servicePct, FX_CARD_FEE.defaultServicePct), FX_CARD_FEE.maxPct));
    var dccPct = Math.max(0, Math.min(toNum(input.dccPct, FX_CARD_FEE.defaultDccPct), FX_CARD_FEE.maxPct));
    var travelSpreadPct = Math.max(0, Math.min(toNum(input.travelSpreadPct, FX_CARD_FEE.defaultTravelSpreadPct), FX_CARD_FEE.maxPct));
    var travelFeePct = Math.max(0, Math.min(toNum(input.travelFeePct, FX_CARD_FEE.defaultTravelFeePct), FX_CARD_FEE.maxPct));
    var bankSpreadPct = Math.max(0, Math.min(toNum(input.bankSpreadPct, cur.bankSpreadPct), FX_CARD_FEE.maxPct));
    var bankPrefPct = Math.max(0, Math.min(toNum(input.bankPrefPct, 0), 100));

    var valid = amount > 0 && rate > 0;
    var baseKrw = valid ? Math.round(amount / cur.unit * rate) : 0;
    var p = {
      brandPct: brandPct, servicePct: servicePct, dccPct: dccPct,
      travelSpreadPct: travelSpreadPct, travelFeePct: travelFeePct,
      bankSpreadPct: bankSpreadPct, bankPrefPct: bankPrefPct
    };
    var totals = fxOptionTotals(baseKrw, p);
    var keys = ['travel', 'credit', 'dcc', 'bank'];
    var options = [];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var total = totals[k];
      var fee = total - baseKrw;
      options.push({
        key: k, label: FX_CARD_FEE.optionLabels[k].label, shortLabel: FX_CARD_FEE.optionLabels[k].shortLabel,
        total: total, fee: fee, effectivePct: baseKrw > 0 ? fee / baseKrw * 100 : 0, rank: 0, isBest: false
      });
    }
    var sorted = options.slice().sort(function (a, b) {
      if (a.total !== b.total) return a.total - b.total;
      return FX_CARD_FEE.optionOrder.indexOf(a.key) - FX_CARD_FEE.optionOrder.indexOf(b.key);
    });
    for (var s = 0; s < options.length; s++) {
      for (var r = 0; r < sorted.length; r++) {
        if (sorted[r].key === options[s].key) { options[s].rank = r + 1; options[s].isBest = r === 0; }
      }
    }
    var best = sorted[0], second = sorted[1], worst = sorted[sorted.length - 1];
    var byKey = {};
    for (var b = 0; b < options.length; b++) byKey[options[b].key] = options[b];
    var gapBestSecond = second.total - best.total;
    var maxExtra = worst.total - best.total;
    var dccExtraVsBest = byKey.dcc.total - best.total;
    var dccExtraVsLocal = byKey.dcc.total - byKey.credit.total;

    var dccTable = [];
    for (var d = 0; d < FX_CARD_FEE.dccGrid.length; d++) {
      var m = FX_CARD_FEE.dccGrid[d];
      var mt = valid ? Math.round(baseKrw * (1 + m / 100) * (1 + servicePct / 100)) : 0;
      dccTable.push({
        markupPct: m, total: mt, extra: mt - baseKrw,
        diffVsLocal: mt - byKey.credit.total, isCurrent: Math.abs(m - dccPct) < 1e-9
      });
    }

    var spendGrid = [];
    var closestIdx = -1, closestDiff = Infinity;
    for (var g = 0; g < cur.amountGrid.length; g++) {
      var gd = Math.abs(cur.amountGrid[g] - amount);
      if (gd < closestDiff) { closestDiff = gd; closestIdx = g; }
    }
    for (var g2 = 0; g2 < cur.amountGrid.length; g2++) {
      var ga = cur.amountGrid[g2];
      var gb = valid ? Math.round(ga / cur.unit * rate) : 0;
      var gt = fxOptionTotals(gb, p);
      var gBest = fxRankKey(gt);
      spendGrid.push({
        amount: ga, baseKrw: gb, bestKey: gBest, bestLabel: FX_CARD_FEE.optionLabels[gBest].shortLabel,
        bestTotal: gt[gBest], travelTotal: gt.travel, creditTotal: gt.credit, dccTotal: gt.dcc, bankTotal: gt.bank,
        dccMinusBest: gt.dcc - gt[gBest], isCurrent: g2 === closestIdx
      });
    }

    var presetTable = [];
    for (var pi = 0; pi < FX_CARD_FEE.presets.length; pi++) {
      var pr = FX_CARD_FEE.presets[pi];
      var pc = fxCurrencyOf(pr.currency);
      var pb = Math.round(pr.amount / pc.unit * pc.rate);
      var pp = {
        brandPct: FX_CARD_FEE.defaultBrandPct, servicePct: FX_CARD_FEE.defaultServicePct,
        dccPct: FX_CARD_FEE.defaultDccPct, travelSpreadPct: 0, travelFeePct: 0,
        bankSpreadPct: pc.bankSpreadPct, bankPrefPct: 0
      };
      var pt = fxOptionTotals(pb, pp);
      var pbKey = fxRankKey(pt);
      presetTable.push({
        key: pr.key, label: pr.label, currency: pc.key, currencyLabel: pc.shortLabel,
        amount: pr.amount, unitLabel: pc.unitLabel, baseKrw: pb,
        travel: pt.travel, credit: pt.credit, dcc: pt.dcc, bank: pt.bank,
        bestKey: pbKey, bestLabel: FX_CARD_FEE.optionLabels[pbKey].shortLabel, bestTotal: pt[pbKey]
      });
    }

    var warnings = [];
    if (amount <= 0) {
      warnings.push('외화 결제 금액을 1 이상 입력하면 4가지 결제 수단을 비교합니다.');
    } else if (rate <= 0) {
      warnings.push('기준 환율을 0보다 크게 입력하세요.');
    } else {
      if (brandPct < FX_CARD_FEE.brandRange[0] || brandPct > FX_CARD_FEE.brandRange[1]) {
        warnings.push('국제브랜드 수수료는 Visa·Mastercard·JCB 보통 0.8~1.1%, AMEX 1.0~1.4% 수준입니다. 발급 카드사 약관을 확인하세요.');
      }
      if (servicePct < FX_CARD_FEE.serviceRange[0] || servicePct > FX_CARD_FEE.serviceRange[1]) {
        warnings.push('해외서비스(이용) 수수료는 카드사별 0.18~0.3%가 보통입니다. 발급 카드사 약관을 확인하세요.');
      }
      if (dccPct < FX_CARD_FEE.dccRange[0] || dccPct > FX_CARD_FEE.dccRange[1]) {
        warnings.push('DCC 가맹점 마크업은 보통 3~8%입니다. 결제 전 원화 금액과 현지통화 금액을 비교하세요.');
      }
      if (bankPrefPct >= 100) {
        warnings.push('환율 우대 100%는 매매기준율과 같은 환율입니다. 우대 조건(급여이체·카드 실적 등)과 기간을 확인하세요.');
      }
      if (baseKrw >= 10000000) {
        warnings.push('기준 환산액이 1,000만 원을 넘습니다. 통화·금액·환율 단위(100엔·100동)를 다시 확인하세요.');
      }
      if (byKey.dcc.total <= best.total) {
        warnings.push('DCC가 최저로 나오는 입력입니다. 가맹점 마크업·해외서비스 수수료를 실제 고지 값으로 다시 확인하세요.');
      }
      if (travelSpreadPct > 0 || travelFeePct > 0) {
        warnings.push('트래블카드는 충전 시점 환율이 적용되고, ATM 인출 수수료는 건당 별도일 수 있습니다.');
      }
    }

    var verdictKey = valid ? 'safe' : 'warn';
    var verdictLabel;
    if (amount <= 0) verdictLabel = '결제 금액을 입력하세요';
    else if (rate <= 0) verdictLabel = '기준 환율을 입력하세요';
    else if (gapBestSecond > 0) verdictLabel = best.shortLabel + ' 최저 · 2위보다 ' + comma(gapBestSecond) + '원 절약';
    else verdictLabel = best.shortLabel + ' 최저 (2개 수단 동일)';

    return {
      valid: valid, currency: cur.key, currencyLabel: cur.label, currencyShort: cur.shortLabel,
      symbol: cur.symbol, unit: cur.unit, unitLabel: cur.unitLabel,
      amount: amount, rate: rate, baseKrw: baseKrw,
      brandKey: brand.key, brandLabel: brand.label, brandRangeLabel: brand.rangeLabel, brandPct: brandPct,
      servicePct: servicePct, dccPct: dccPct, travelSpreadPct: travelSpreadPct, travelFeePct: travelFeePct,
      bankSpreadPct: bankSpreadPct, bankPrefPct: bankPrefPct, bankEffectiveSpreadPct: totals.bankEffectiveSpreadPct,
      options: options, byKey: byKey,
      bestKey: best.key, bestLabel: best.label, bestShort: best.shortLabel, bestTotal: best.total, bestFee: best.fee,
      secondKey: second.key, secondShort: second.shortLabel, secondTotal: second.total,
      worstKey: worst.key, worstShort: worst.shortLabel, worstTotal: worst.total,
      gapBestSecond: gapBestSecond, maxExtra: maxExtra,
      dccExtraVsBest: dccExtraVsBest, dccExtraVsLocal: dccExtraVsLocal,
      dccTable: dccTable, spendGrid: spendGrid, presetTable: presetTable,
      verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings
    };
  }

  /* =========================================================
     공휴일·휴일근로수당 계산기 (holiday-pay.html) — 31차
     ---------------------------------------------------------
     - 2027년 월력요항(우주항공청, 2026-06-29 공고): 2027 공휴일·대체공휴일 24일
       (평일 15일·주말 9일, 대체공휴일 7일, 3일 이상 연휴 10번, 주5일제 휴일 119일)
     - 근로기준법 제55조 제2항·시행령 제30조 제2항: 상시 5인 이상 사업장·주 15시간 이상
       관공서 공휴일·대체공휴일을 유급휴일로 보장
     - 근로기준법 제56조 제2항: 휴일근로 8시간 이내 50% 이상, 8시간 초과 100% 이상 가산
       → 휴일근로 임금 100% + 가산 = 150%(8시간 이내)·200%(8시간 초과)
     - 시급·일급제: 유급휴일수당 100%(1일 소정근로시간) + 휴일근무 150%·200%
     - 월급제: 월급에 유급휴일 100%가 포함된 것으로 보아 월급 외 추가분은 가산 50%·100%
     - 상시 5인 미만: 제55조 제2항·제56조 미적용(법정 유급휴일·가산 없음)
     ========================================================= */
  var HOLIDAY_PAY = {
    year: 2027,
    minWage2027: 10700,
    minWage2026: 10320,
    monthHours: 209,
    defaultDailyHours: 8,
    maxHours: 24,
    dayLimitHours: 8,
    premiumRate: 50,
    premiumOverRate: 100,
    sourceNote: '우주항공청 2027년 월력요항(2026-06-29)',
    lawNote: '근로기준법 제55조 제2항·제56조 제2항, 같은 법 시행령 제30조 제2항',
    counts: { total: 24, weekday: 15, weekend: 9, substitute: 7, publicDays: 72, fiveDayOff: 119, longWeekends: 10 },
    hoursGrid: [4, 6, 8, 9, 10, 12],
    wageGrid: [10700, 12000, 15000, 20000, 30000],
    holidays: [
      { date: '2027-01-01', label: '1월 1일', dow: '금', name: '신정', kind: '공휴일', memo: '새해 첫날' },
      { date: '2027-02-06', label: '2월 6일', dow: '토', name: '설날 연휴', kind: '공휴일', memo: '음력 12월 30일' },
      { date: '2027-02-07', label: '2월 7일', dow: '일', name: '설날', kind: '공휴일', memo: '음력 1월 1일' },
      { date: '2027-02-08', label: '2월 8일', dow: '월', name: '설날 연휴', kind: '공휴일', memo: '음력 1월 2일' },
      { date: '2027-02-09', label: '2월 9일', dow: '화', name: '대체공휴일(설날)', kind: '대체', memo: '설날이 일요일과 겹침' },
      { date: '2027-03-01', label: '3월 1일', dow: '월', name: '삼일절', kind: '국경일', memo: '국경일' },
      { date: '2027-05-01', label: '5월 1일', dow: '토', name: '노동절', kind: '공휴일', memo: '2026년부터 공휴일·토요일 겹침' },
      { date: '2027-05-03', label: '5월 3일', dow: '월', name: '대체공휴일(노동절)', kind: '대체', memo: '노동절이 토요일과 겹침' },
      { date: '2027-05-05', label: '5월 5일', dow: '수', name: '어린이날', kind: '공휴일', memo: '어린이날' },
      { date: '2027-05-13', label: '5월 13일', dow: '목', name: '부처님오신날', kind: '공휴일', memo: '음력 4월 8일' },
      { date: '2027-06-06', label: '6월 6일', dow: '일', name: '현충일', kind: '공휴일', memo: '일요일·대체공휴일 없음' },
      { date: '2027-07-17', label: '7월 17일', dow: '토', name: '제헌절', kind: '국경일', memo: '2026년부터 공휴일·토요일 겹침' },
      { date: '2027-07-19', label: '7월 19일', dow: '월', name: '대체공휴일(제헌절)', kind: '대체', memo: '제헌절이 토요일과 겹침' },
      { date: '2027-08-15', label: '8월 15일', dow: '일', name: '광복절', kind: '국경일', memo: '일요일과 겹침' },
      { date: '2027-08-16', label: '8월 16일', dow: '월', name: '대체공휴일(광복절)', kind: '대체', memo: '광복절이 일요일과 겹침' },
      { date: '2027-09-14', label: '9월 14일', dow: '화', name: '추석 연휴', kind: '공휴일', memo: '음력 8월 14일' },
      { date: '2027-09-15', label: '9월 15일', dow: '수', name: '추석', kind: '공휴일', memo: '음력 8월 15일' },
      { date: '2027-09-16', label: '9월 16일', dow: '목', name: '추석 연휴', kind: '공휴일', memo: '음력 8월 16일' },
      { date: '2027-10-03', label: '10월 3일', dow: '일', name: '개천절', kind: '국경일', memo: '일요일과 겹침' },
      { date: '2027-10-04', label: '10월 4일', dow: '월', name: '대체공휴일(개천절)', kind: '대체', memo: '개천절이 일요일과 겹침' },
      { date: '2027-10-09', label: '10월 9일', dow: '토', name: '한글날', kind: '국경일', memo: '토요일과 겹침' },
      { date: '2027-10-11', label: '10월 11일', dow: '월', name: '대체공휴일(한글날)', kind: '대체', memo: '한글날이 토요일과 겹침' },
      { date: '2027-12-25', label: '12월 25일', dow: '토', name: '기독탄신일', kind: '공휴일', memo: '성탄절·토요일 겹침' },
      { date: '2027-12-27', label: '12월 27일', dow: '월', name: '대체공휴일(기독탄신일)', kind: '대체', memo: '기독탄신일이 토요일과 겹침' }
    ],
    longWeekends: [
      { name: '신정', period: '1월 1일(금)~1월 3일(일)', days: 3, reason: '신정 + 토·일' },
      { name: '설날', period: '2월 6일(토)~2월 9일(화)', days: 4, reason: '설 연휴 + 대체공휴일' },
      { name: '삼일절', period: '2월 27일(토)~3월 1일(월)', days: 3, reason: '3·1절' },
      { name: '노동절', period: '5월 1일(토)~5월 3일(월)', days: 3, reason: '노동절 + 대체공휴일' },
      { name: '제헌절', period: '7월 17일(토)~7월 19일(월)', days: 3, reason: '제헌절 + 대체공휴일' },
      { name: '광복절', period: '8월 14일(토)~8월 16일(월)', days: 3, reason: '광복절 + 대체공휴일' },
      { name: '추석', period: '9월 14일(화)~9월 16일(목)', days: 3, reason: '추석 연휴' },
      { name: '개천절', period: '10월 2일(토)~10월 4일(월)', days: 3, reason: '개천절 + 대체공휴일' },
      { name: '한글날', period: '10월 9일(토)~10월 11일(월)', days: 3, reason: '한글날 + 대체공휴일' },
      { name: '기독탄신일', period: '12월 25일(토)~12월 27일(월)', days: 3, reason: '성탄절 + 대체공휴일' }
    ],
    presets: [
      { key: 'minwage', label: '최저시급 알바 · 8시간', payType: 'hourly', wage: 10700, hours: 8, dailyHours: 8, size: 'five' },
      { key: 'office', label: '월급 300만 · 8시간', payType: 'monthly', wage: 3000000, hours: 8, dailyHours: 8, size: 'five' },
      { key: 'over', label: '월급 400만 · 10시간', payType: 'monthly', wage: 4000000, hours: 10, dailyHours: 8, size: 'five' },
      { key: 'small', label: '5인 미만 · 시급 10,700', payType: 'hourly', wage: 10700, hours: 8, dailyHours: 8, size: 'small' }
    ]
  };

  function holidayPayCalc(input) {
    input = input || {};
    var payType = input.payType === 'monthly' ? 'monthly' : 'hourly';
    var size = input.size === 'small' ? 'small' : 'five';
    var wage = nonNeg(input.wage);
    var hoursIn = nonNeg(input.hours);
    var hours = Math.min(hoursIn, HOLIDAY_PAY.maxHours);
    var dailyIn = toNum(input.dailyHours, HOLIDAY_PAY.defaultDailyHours);
    if (dailyIn <= 0) dailyIn = HOLIDAY_PAY.defaultDailyHours;
    var dailyHours = Math.min(dailyIn, 12);
    var monthHours = HOLIDAY_PAY.monthHours;
    var isFive = size === 'five';
    var valid = wage > 0 && hours > 0;
    var hourlyRaw = payType === 'monthly' ? wage / monthHours : wage;
    var h1 = Math.min(hours, HOLIDAY_PAY.dayLimitHours);
    var h2 = Math.max(0, hours - HOLIDAY_PAY.dayLimitHours);

    var holidayPaidR = Math.round(hourlyRaw * dailyHours);
    var workBaseR = Math.round(hourlyRaw * hours);
    var premium1R = Math.round(hourlyRaw * h1 * HOLIDAY_PAY.premiumRate / 100);
    var premium2R = Math.round(hourlyRaw * h2 * HOLIDAY_PAY.premiumOverRate / 100);
    var premiumR = premium1R + premium2R;
    var workTotalR = workBaseR + premiumR;
    var hourlyTotalR = holidayPaidR + workTotalR;
    var monthlyExtraR = premiumR;
    var legal = isFive && valid;

    var warnings = [];
    if (wage <= 0) warnings.push('시급 또는 월 통상임금을 1원 이상 입력하세요.');
    if (hours <= 0) warnings.push('공휴일 근무시간을 0보다 크게 입력하세요.');
    if (hoursIn > HOLIDAY_PAY.maxHours) warnings.push('공휴일 근무시간은 최대 24시간까지 계산합니다.');
    if (valid && !isFive) warnings.push('상시 5인 미만 사업장은 근로기준법 제55조 제2항·제56조가 적용되지 않아 관공서 공휴일 유급휴일과 휴일근로 가산수당(50%·100%)이 법정 의무가 아닙니다. 다만 5월 1일 노동절은 노동절 제정에 관한 법률로 사업장 규모와 무관하게 유급휴일이고(가산은 5인 이상만), 근로계약·취업규칙으로 정한 경우 그 기준을 따릅니다.');
    if (valid && isFive && h2 > 0) warnings.push('8시간을 초과한 휴일근로는 초과분에 통상임금의 100%를 가산해 200%로 계산합니다(근로기준법 제56조 제2항 제2호).');
    if (valid && payType === 'hourly' && wage < HOLIDAY_PAY.minWage2027) warnings.push('입력한 시급 ' + comma(wage) + '원은 2027년 최저임금 10,700원(고용노동부 고시 제2026-60호)보다 낮습니다.');
    if (valid && payType === 'monthly' && wage < HOLIDAY_PAY.minWage2027 * monthHours) warnings.push('입력한 월 통상임금 ' + comma(wage) + '원은 2027년 최저임금 월 환산액 2,236,300원(10,700원 × 209시간)보다 낮습니다.');

    var verdictKey = 'none', verdictLabel = '임금과 근무시간을 입력하세요';
    var guideNote = payType === 'monthly'
      ? '월급제: 월급에 유급휴일 임금 100%가 이미 포함된 것으로 보고 월급 외 가산수당(8시간 이내 50%·초과 100%)만 계산합니다. 일부 사업장은 휴일근무 150%를 통째로 지급하기도 하니 근로계약·취업규칙을 확인하세요.'
      : '시급·일급제: 공휴일에 쉬어도 유급휴일수당 100%(1일 소정근로시간)를 받고, 근무하면 유급휴일수당 100% + 휴일근무 150%(8시간 초과 200%)를 받습니다.';
    if (valid) {
      if (!isFive) { verdictKey = 'warn'; verdictLabel = '5인 미만 · 법정 휴일가산 없음'; }
      else if (payType === 'monthly') { verdictKey = 'safe'; verdictLabel = h2 > 0 ? '월급제 · 월급 외 가산 50%·초과 100%' : '월급제 · 월급 외 가산 50%'; }
      else { verdictKey = 'safe'; verdictLabel = h2 > 0 ? '시급제 · 8시간 초과 200% 포함' : '시급제 · 유급휴일 + 휴일근무 150%'; }
    }
    var total = legal ? (payType === 'hourly' ? hourlyTotalR : monthlyExtraR) : 0;

    var hoursTable = [];
    for (var i = 0; i < HOLIDAY_PAY.hoursGrid.length; i++) {
      var hv = HOLIDAY_PAY.hoursGrid[i];
      var t1 = Math.min(hv, HOLIDAY_PAY.dayLimitHours);
      var t2 = Math.max(0, hv - HOLIDAY_PAY.dayLimitHours);
      var tBase = Math.round(hourlyRaw * hv);
      var tP1 = Math.round(hourlyRaw * t1 * HOLIDAY_PAY.premiumRate / 100);
      var tP2 = Math.round(hourlyRaw * t2 * HOLIDAY_PAY.premiumOverRate / 100);
      var tWork = tBase + tP1 + tP2;
      hoursTable.push({
        hours: hv, h1: t1, h2: t2, workBase: tBase, premium1: tP1, premium2: tP2,
        premium: tP1 + tP2, workTotal: tWork,
        hourlyTotal: Math.round(hourlyRaw * dailyHours) + tWork,
        monthlyExtra: tP1 + tP2,
        isCurrent: Math.abs(hv - hours) < 1e-9
      });
    }

    var wageTable = [];
    var nearest = -1, nearestGap = Infinity;
    for (var w = 0; w < HOLIDAY_PAY.wageGrid.length; w++) {
      var gap = Math.abs(HOLIDAY_PAY.wageGrid[w] - hourlyRaw);
      if (gap < nearestGap) { nearestGap = gap; nearest = w; }
    }
    for (var w2 = 0; w2 < HOLIDAY_PAY.wageGrid.length; w2++) {
      var ww = HOLIDAY_PAY.wageGrid[w2];
      wageTable.push({
        wage: ww,
        workBase: Math.round(ww * 8),
        premium: Math.round(ww * 4),
        workTotal: Math.round(ww * 12),
        holidayPaid: Math.round(ww * HOLIDAY_PAY.defaultDailyHours),
        hourlyTotal: Math.round(ww * (HOLIDAY_PAY.defaultDailyHours + 12)),
        isCurrent: w2 === nearest
      });
    }

    return {
      valid: valid, payType: payType, size: size, isFive: isFive, legal: legal,
      wage: wage, hours: hours, hoursInput: hoursIn, dailyHours: dailyHours,
      hourly: Math.round(hourlyRaw), hourlyRaw: hourlyRaw,
      h1: h1, h2: h2,
      holidayPaid: legal ? holidayPaidR : 0,
      workBase: legal ? workBaseR : 0,
      premium1: legal ? premium1R : 0,
      premium2: legal ? premium2R : 0,
      premium: legal ? premiumR : 0,
      workTotal: legal ? workTotalR : 0,
      hourlyTotal: legal ? hourlyTotalR : 0,
      monthlyExtra: legal ? monthlyExtraR : 0,
      contractRef: Math.round(hourlyRaw * hours),
      total: total,
      hoursTable: hoursTable, wageTable: wageTable,
      verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings, guideNote: guideNote,
      minWage: HOLIDAY_PAY.minWage2027, monthHours: monthHours
    };
  }

  /* ---------- 주택용 전기요금·겨울 난방비 (electricity-bill.html) — 32차 ---------- */
  var ELECTRICITY_BILL = {
    rateApplied: '2023-11-09', // 한국전력 주택용 전력 요금표 적용일(2023-05-16 적용분과 동일) · 2026-12-28 현재 유지 확인
    sourceDate: '2026-12-28',
    climateRate: 9.0, // 기후환경요금 원/kWh (2023-01-01부터)
    fuelRate: 5.0, // 연료비조정요금 원/kWh (2026년 4분기·2027년 1분기 모두 +5.0원)
    vatPct: 10, // 부가가치세 10% (원 미만 4사5입)
    fundPct: 2.7, // 전력산업기반기금 2.7% (10원 미만 절사, 2025-07-01 사용분부터)
    superLimit: 1000, // 하계(7~8월)·동계(12~2월) 1,000kWh 초과분에 슈퍼유저 요금
    bounds: { normal: [200, 400], winter: [200, 400], summer: [300, 450] },
    plans: {
      low: { key: 'low', label: '주택용 저압', short: '저압', base: [910, 1600, 7300], rate: [120.0, 214.6, 307.3], superRate: 736.2 },
      high: { key: 'high', label: '주택용 고압', short: '고압', base: [730, 1260, 6060], rate: [105.0, 174.0, 242.3], superRate: 593.3 }
    },
    seasons: [
      { key: 'winter', label: '동계 (12~2월)', short: '동계', bounds: [200, 400], super: true },
      { key: 'normal', label: '기타 계절 (1~6월·9~11월)', short: '기타 계절', bounds: [200, 400], super: false },
      { key: 'summer', label: '하계 (7~8월)', short: '하계', bounds: [300, 450], super: true }
    ],
    maxUsage: 5000,
    maxWatt: 5000,
    maxHours: 24,
    maxDays: 31,
    usageGrid: [100, 200, 250, 300, 350, 400, 401, 450, 500, 700, 1000, 1200],
    appliances: [
      { key: 'blanket', label: '전기장판 (2인)', watt: 200, hours: 8, days: 30, memo: '200W · 하루 8시간' },
      { key: 'mat', label: '전기요 (1인)', watt: 100, hours: 8, days: 30, memo: '100W · 하루 8시간' },
      { key: 'heater', label: '전기히터', watt: 1000, hours: 4, days: 30, memo: '1,000W · 하루 4시간' },
      { key: 'fanheater', label: '온풍기', watt: 1500, hours: 4, days: 30, memo: '1,500W · 하루 4시간' },
      { key: 'aircon', label: '에어컨', watt: 1000, hours: 6, days: 30, memo: '1,000W · 하루 6시간' },
      { key: 'dehumid', label: '제습기', watt: 250, hours: 6, days: 30, memo: '250W · 하루 6시간' }
    ],
    presets: [
      { key: 'blanket', label: '전기장판 200W · 8시간', plan: 'low', season: 'winter', baseUsage: 250, watt: 200, hours: 8, days: 30 },
      { key: 'heater', label: '온풍기 1,500W · 4시간', plan: 'low', season: 'winter', baseUsage: 250, watt: 1500, hours: 4, days: 30 },
      { key: 'aircon', label: '에어컨 1,000W · 6시간 (하계)', plan: 'high', season: 'summer', baseUsage: 300, watt: 1000, hours: 6, days: 30 },
      { key: 'super', label: '동계 1,200kWh · 슈퍼유저', plan: 'low', season: 'winter', baseUsage: 1000, watt: 1000, hours: 10, days: 20 }
    ]
  };

  function ebPlanOf(key) {
    return key === 'high' ? ELECTRICITY_BILL.plans.high : ELECTRICITY_BILL.plans.low;
  }

  function ebSeasonOf(key) {
    for (var i = 0; i < ELECTRICITY_BILL.seasons.length; i++) {
      if (ELECTRICITY_BILL.seasons[i].key === key) return ELECTRICITY_BILL.seasons[i];
    }
    return ELECTRICITY_BILL.seasons[0];
  }

  function ebTierOf(usage, b1, b2) {
    return usage <= b1 ? 1 : (usage <= b2 ? 2 : 3);
  }

  function ebTierRange(tier, b1, b2) {
    if (tier === 1) return b1 + 'kWh 이하';
    if (tier === 2) return (b1 + 1) + '~' + b2 + 'kWh';
    return b2 + 'kWh 초과';
  }

  function ebTierLabel(tier, b1, b2) {
    return tier + '단계 (' + ebTierRange(tier, b1, b2) + ')';
  }

  function ebBillOf(usageIn, plan, seasonKey) {
    var u = Math.max(0, Math.round(usageIn));
    var bd = ELECTRICITY_BILL.bounds[seasonKey] || ELECTRICITY_BILL.bounds.normal;
    var b1 = bd[0], b2 = bd[1];
    var tier = ebTierOf(u, b1, b2);
    var base = tier === 1 ? plan.base[0] : (tier === 2 ? plan.base[1] : plan.base[2]);
    var superOn = (seasonKey === 'summer' || seasonKey === 'winter') && u > ELECTRICITY_BILL.superLimit;
    var t1 = Math.min(u, b1);
    var t2 = Math.max(0, Math.min(u, b2) - b1);
    var t3 = Math.max(0, Math.min(u, ELECTRICITY_BILL.superLimit) - b2);
    var sk = superOn ? u - ELECTRICITY_BILL.superLimit : 0;
    if (!superOn) { t3 = Math.max(0, u - b2); sk = 0; }
    var energy = Math.floor(t1 * plan.rate[0] + t2 * plan.rate[1] + t3 * plan.rate[2] + sk * plan.superRate + 1e-9);
    var climate = Math.floor(u * ELECTRICITY_BILL.climateRate + 1e-9);
    var fuel = Math.floor(u * ELECTRICITY_BILL.fuelRate + 1e-9);
    var subtotal = base + energy + climate + fuel;
    var vat = Math.floor((subtotal + 5) / 10); // 전기요금계 × 10%, 원 미만 4사5입
    var fund = Math.floor(subtotal * 27 / 10000) * 10; // 전기요금계 × 2.7%, 10원 미만 절사
    var total = Math.floor((subtotal + vat + fund) / 10) * 10; // 청구금액 10원 미만 절사
    return {
      usage: u, tier: tier, tierLabel: ebTierLabel(tier, b1, b2), tierRange: ebTierRange(tier, b1, b2),
      b1: b1, b2: b2, superOn: superOn,
      base: base, t1: t1, t2: t2, t3: t3, superKwh: sk,
      energyCharge: energy, climateCharge: climate, fuelCharge: fuel,
      subtotal: subtotal, vat: vat, fund: fund, total: total,
      unitAvg: u > 0 ? Math.round(total / u * 10) / 10 : 0
    };
  }

  function electricityBillCalc(input) {
    input = input || {};
    var plan = ebPlanOf(input.plan);
    var season = ebSeasonOf(input.season);
    var baseRaw = nonNeg(input.baseUsage);
    var wattRaw = nonNeg(input.watt);
    var watt = Math.min(wattRaw, ELECTRICITY_BILL.maxWatt);
    var hoursRaw = nonNeg(input.hours);
    var hours = Math.min(hoursRaw, ELECTRICITY_BILL.maxHours);
    var daysRaw = nonNeg(input.days);
    var days = Math.min(daysRaw, ELECTRICITY_BILL.maxDays);
    var baseKwh = Math.min(Math.round(baseRaw), ELECTRICITY_BILL.maxUsage);
    var appRaw = watt * hours * days / 1000;
    var totalRaw = baseRaw + appRaw;
    var totalKwh = Math.min(Math.round(totalRaw), ELECTRICITY_BILL.maxUsage);
    var applianceKwh = Math.max(0, totalKwh - baseKwh);
    var valid = totalKwh > 0;
    var bd = season.bounds;
    var b1 = bd[0], b2 = bd[1];
    var baseBill = ebBillOf(baseKwh, plan, season.key);
    var bill = ebBillOf(totalKwh, plan, season.key);
    var fromTier = ebTierOf(baseKwh, b1, b2);
    var jump = baseKwh > 0 && applianceKwh > 0 && bill.tier > fromTier;
    var superHit = bill.superOn && baseKwh <= ELECTRICITY_BILL.superLimit;
    var applianceCost = bill.total - baseBill.total;
    var applianceSharePct = totalKwh > 0 ? Math.round(applianceKwh / totalKwh * 1000) / 10 : 0;
    var warnings = [];
    if (!valid) warnings.push('월 사용량을 1kWh 이상 입력하세요. 기본 사용량과 가전 사용량을 합쳐 계산합니다.');
    if (baseRaw > ELECTRICITY_BILL.maxUsage) warnings.push('월 사용량은 최대 ' + comma(ELECTRICITY_BILL.maxUsage) + 'kWh까지 계산합니다.');
    if (wattRaw > ELECTRICITY_BILL.maxWatt) warnings.push('가전 소비전력은 최대 ' + comma(ELECTRICITY_BILL.maxWatt) + 'W까지 계산합니다.');
    if (hoursRaw > ELECTRICITY_BILL.maxHours) warnings.push('하루 사용시간은 최대 24시간까지 계산합니다.');
    if (daysRaw > ELECTRICITY_BILL.maxDays) warnings.push('한 달 사용일수는 최대 31일까지 계산합니다.');
    if (valid && jump) {
      warnings.push('가전 사용으로 ' + fromTier + '단계 → ' + bill.tier + '단계로 넘어갑니다. 기본요금이 ' + comma(baseBill.base) +
        '원 → ' + comma(bill.base) + '원(+' + comma(bill.base - baseBill.base) + '원)으로 오르고, ' + b2 + 'kWh를 넘는 ' +
        comma(totalKwh - b2) + 'kWh에는 ' + plan.rate[2].toFixed(1) + '원/kWh가 붙습니다.');
    }
    if (valid && bill.superOn) {
      warnings.push('하계·동계에는 1,000kWh를 넘는 ' + comma(bill.superKwh) + 'kWh에 슈퍼유저 요금 ' +
        plan.superRate.toFixed(1) + '원/kWh(' + plan.label + ')가 붙습니다.');
    }
    if (valid && season.key === 'normal' && totalKwh > ELECTRICITY_BILL.superLimit) {
      warnings.push('기타 계절(1~6월·9~11월)에는 1,000kWh를 넘어도 슈퍼유저 요금이 없습니다. 슈퍼유저 요금은 하계(7~8월)·동계(12~2월)에만 적용됩니다.');
    }
    if (valid && season.key === 'summer') {
      warnings.push('하계 구간(300·450kWh)은 7월 1일~8월 31일 사용분에만 적용됩니다. 검침일이 달을 걸치면 한 고지서 안에서도 계절별로 나뉩니다.');
    }
    var verdictKey = 'none', verdictLabel = '월 사용량을 입력하세요';
    if (valid) {
      verdictKey = (jump || superHit || bill.superOn) ? 'over' : (bill.tier >= 2 ? 'warn' : 'safe');
      if (bill.superOn) verdictLabel = '슈퍼유저 구간 · 1,000kWh 초과';
      else if (jump) verdictLabel = '누진 구간 점프 · ' + fromTier + '단계 → ' + bill.tier + '단계';
      else verdictLabel = ebTierLabel(bill.tier, b1, b2);
    }
    var usageTable = [];
    var nearest = -1, nearestGap = Infinity;
    for (var i = 0; i < ELECTRICITY_BILL.usageGrid.length; i++) {
      var gap = Math.abs(ELECTRICITY_BILL.usageGrid[i] - totalKwh);
      if (gap < nearestGap) { nearestGap = gap; nearest = i; }
    }
    for (var j = 0; j < ELECTRICITY_BILL.usageGrid.length; j++) {
      var gv = ELECTRICITY_BILL.usageGrid[j];
      var gb = ebBillOf(gv, plan, season.key);
      usageTable.push({
        usage: gv, tier: gb.tier, tierLabel: gb.tierLabel,
        base: gb.base, energyCharge: gb.energyCharge, subtotal: gb.subtotal, total: gb.total,
        isSuper: gb.superOn, isCurrent: j === nearest
      });
    }
    var applianceTable = [];
    for (var k = 0; k < ELECTRICITY_BILL.appliances.length; k++) {
      var ap = ELECTRICITY_BILL.appliances[k];
      var akwh = Math.round(ap.watt * ap.hours * ap.days / 1000);
      var atotal = Math.min(baseKwh + akwh, ELECTRICITY_BILL.maxUsage);
      var ab = ebBillOf(atotal, plan, season.key);
      applianceTable.push({
        key: ap.key, label: ap.label, watt: ap.watt, hours: ap.hours, days: ap.days, memo: ap.memo,
        kwh: akwh, cost: ab.total - baseBill.total, total: ab.total, tier: ab.tier,
        tierLabel: ab.tierLabel, isSuper: ab.superOn,
        isCurrent: ap.watt === watt && ap.hours === hours && ap.days === days
      });
    }
    return {
      valid: valid, plan: plan.key, planLabel: plan.label, planShort: plan.short,
      season: season.key, seasonLabel: season.label, seasonShort: season.short,
      baseUsage: baseRaw, baseKwh: baseKwh, watt: watt, hours: hours, days: days,
      applianceKwhRaw: Math.round(appRaw * 10) / 10, applianceKwh: applianceKwh, totalKwh: totalKwh,
      totalRaw: Math.round(totalRaw * 10) / 10,
      b1: b1, b2: b2,
      tier: bill.tier, tierLabel: bill.tierLabel, tierRange: bill.tierRange,
      base: bill.base, t1: bill.t1, t2: bill.t2, t3: bill.t3, superKwh: bill.superKwh, superOn: bill.superOn,
      rate1: plan.rate[0], rate2: plan.rate[1], rate3: plan.rate[2], superRate: plan.superRate,
      energyCharge: bill.energyCharge, climateCharge: bill.climateCharge, fuelCharge: bill.fuelCharge,
      subtotal: bill.subtotal, vat: bill.vat, fund: bill.fund, total: bill.total, unitAvg: bill.unitAvg,
      baseBillTotal: baseBill.total, baseSubtotal: baseBill.subtotal,
      applianceCost: applianceCost, applianceSharePct: applianceSharePct,
      fromTier: fromTier, jump: jump, superHit: superHit,
      verdictKey: verdictKey, verdictLabel: verdictLabel,
      warnings: warnings,
      usageTable: usageTable, applianceTable: applianceTable
    };
  }

 /* ---------- 전기차·하이브리드 vs 가솔린 유지비 손익분기 (ev-vs-gas.html) — 33차 ---------- */
var EV_VS_GAS = {
  sourceDate: '2026-12-28',
  // 2026년 전기자동차 보급사업 보조금 업무처리지침(기후에너지환경부, 2026. 1.) — 국비 기본 상한·가격계수
  subsidy: {
    midLargeMax: 5800000, smallMax: 5300000,
    priceFullLimit: 53000000, priceHalfLimit: 85000000,
    localMinRate: 0.3,
    priceFullLimit2027Plan: 50000000, priceHalfLimit2027Plan: 80000000
  },
  // 자동차세(지방세법 제127조) — 전기차 비영업용 승용 정액 연 10만 원 + 지방교육세 30% = 13만 원
  evCarTaxBase: 100000,
  localEduRate: 0.3,
  evCarTax: 130000,
  // 취득세(지방세법 제12조 제1항 제2호 7%, 과세표준 = 차량가 ÷ 1.1) — 지방세특례제한법 제66조 제4항
  // 2026-12-29 국회 본회의 통과(대안 2224184)·2026-12-31 공포(2027-01-01 시행): 2026년 140만 → 2027년 90만 → 2028·2029년 70만 원(2029.12.31까지)
  acqRate: 0.07,
  acqVatDiv: 1.1,
  evAcqReduction2026: 1400000,
  evAcqReduction2027Plan: 900000,
  evAcqReduction2028: 700000,
  evAcqReduction2029: 700000,
  // 공공 충전요금(기후에너지환경부, 2026-08-01 시행, 원/kWh)
  charge: [
    { key: 'slow', label: '완속 (30kW 미만)', price: 295.0 },
    { key: 'mid', label: '중속 (30~50kW)', price: 307.2 },
    { key: 'fast', label: '급속 (50~100kW)', price: 325.6 },
    { key: 'high', label: '고속급속 (100~200kW)', price: 348.4 },
    { key: 'ultra', label: '초급속 (200kW 이상)', price: 393.1 }
  ],
  // 보통휘발유 전국 평균 판매가격(한국석유공사 오피넷, 2026-12-27)
  gasolineAvg: 1806.19,
  gasolineAvgDate: '2026-12-27',
  dieselAvg: 1798.37,
  // 2026년 보조금 지침 별표1 기준가중연비
  refEfficiency: 5.0,
  maxKm: 100000,
  maxCarPrice: 300000000,
  maxRate: 5000,
  maxEfficiency: 30,
  maxMileage: 100,
  maxTax: 5000000,
  maxSubsidy: 20000000,
  kmGrid: [5000, 10000, 15000, 20000, 30000, 40000],
  yearGrid: [1, 3, 5, 7, 10],
  presets: [
    { key: 'commute', label: '전기차 출퇴근 연 15,000km (완속 70%)', mode: 'ev', annualKm: 15000, gasMileage: 15, gasPrice: 1806.19, evEfficiency: 5.0, slowShare: 70, slowPrice: 295.0, fastPrice: 325.6, hybridMileage: 18, gasCarPrice: 35000000, altCarPrice: 50000000, subsidyNational: 5800000, subsidyLocal: 1740000, acqReduction: 1400000, gasCarTax: 520000 },
    { key: 'long', label: '장거리 전기차 연 30,000km (급속 100%)', mode: 'ev', annualKm: 30000, gasMileage: 15, gasPrice: 1806.19, evEfficiency: 5.0, slowShare: 0, slowPrice: 295.0, fastPrice: 325.6, hybridMileage: 18, gasCarPrice: 35000000, altCarPrice: 50000000, subsidyNational: 5800000, subsidyLocal: 1740000, acqReduction: 1400000, gasCarTax: 520000 },
    { key: 'hybrid', label: '하이브리드 vs 가솔린 연 15,000km', mode: 'hybrid', annualKm: 15000, gasMileage: 15, gasPrice: 1806.19, evEfficiency: 5.0, slowShare: 70, slowPrice: 295.0, fastPrice: 325.6, hybridMileage: 18, gasCarPrice: 35000000, altCarPrice: 38000000, subsidyNational: 0, subsidyLocal: 0, acqReduction: 0, gasCarTax: 520000 },
    { key: 'plan2027', label: '2027 전기차 · 보조금 미반영 · 감면 90만', mode: 'ev', annualKm: 15000, gasMileage: 15, gasPrice: 1806.19, evEfficiency: 5.0, slowShare: 70, slowPrice: 295.0, fastPrice: 325.6, hybridMileage: 18, gasCarPrice: 35000000, altCarPrice: 50000000, subsidyNational: 0, subsidyLocal: 0, acqReduction: 900000, gasCarTax: 520000 }
  ]
};

function evModeOf(key) { return key === 'hybrid' ? 'hybrid' : 'ev'; }

function evAcqTaxOf(price) {
  var p = nonNeg(price);
  var taxable = Math.round(p / EV_VS_GAS.acqVatDiv); // 부가세 뺀 공급가액
  return floorTo(taxable * EV_VS_GAS.acqRate, 10);   // 10원 미만 절사
}

function evSubsidyRatioOf(price) {
  var p = nonNeg(price);
  if (p < EV_VS_GAS.subsidy.priceFullLimit) return 1;
  if (p < EV_VS_GAS.subsidy.priceHalfLimit) return 0.5;
  return 0;
}

function evYearsTextOf(y) {
  if (y === 0) return '0';
  if (y >= 99.95) return '99.9+';
  return (Math.round(y * 10) / 10).toFixed(1);
}

function evVsGasCalc(input) {
  input = input || {};
  var mode = evModeOf(input.mode);
  var isEv = mode === 'ev';
  var rawKm = nonNeg(input.annualKm);
  var km = Math.min(Math.round(rawKm), EV_VS_GAS.maxKm);
  var rawGasMileage = nonNeg(input.gasMileage);
  var gasMileage = Math.min(rawGasMileage, EV_VS_GAS.maxMileage);
  var rawGasPrice = nonNeg(input.gasPrice);
  var gasPrice = Math.min(rawGasPrice, EV_VS_GAS.maxRate);
  var rawEvEff = nonNeg(input.evEfficiency);
  var evEff = Math.min(rawEvEff, EV_VS_GAS.maxEfficiency);
  var rawHybridMileage = nonNeg(input.hybridMileage);
  var hybridMileage = Math.min(rawHybridMileage, EV_VS_GAS.maxMileage);
  var rawSlowShare = nonNeg(input.slowShare);
  var slowShare = Math.min(rawSlowShare, 100);
  var rawSlowPrice = nonNeg(input.slowPrice);
  var slowPrice = Math.min(rawSlowPrice, EV_VS_GAS.maxRate);
  var rawFastPrice = nonNeg(input.fastPrice);
  var fastPrice = Math.min(rawFastPrice, EV_VS_GAS.maxRate);
  var rawGasCarPrice = nonNeg(input.gasCarPrice);
  var gasCarPrice = Math.min(rawGasCarPrice, EV_VS_GAS.maxCarPrice);
  var rawAltCarPrice = nonNeg(input.altCarPrice);
  var altCarPrice = Math.min(rawAltCarPrice, EV_VS_GAS.maxCarPrice);
  var rawSubNat = isEv ? nonNeg(input.subsidyNational) : 0;
  var subNat = Math.min(rawSubNat, EV_VS_GAS.maxSubsidy);
  var rawSubLocal = isEv ? nonNeg(input.subsidyLocal) : 0;
  var subLocal = Math.min(rawSubLocal, EV_VS_GAS.maxSubsidy);
  var rawGasTax = nonNeg(input.gasCarTax);
  var gasTax = Math.min(rawGasTax, EV_VS_GAS.maxTax);
  var altTax = isEv ? EV_VS_GAS.evCarTax : gasTax;
  var rawAcqRed = isEv ? nonNeg(input.acqReduction) : 0;

  var gasAcqTax = evAcqTaxOf(gasCarPrice);
  var altAcqRaw = evAcqTaxOf(altCarPrice);
  var acqReduction = isEv ? Math.min(rawAcqRed, altAcqRaw) : 0;
  var altAcqTax = Math.max(0, altAcqRaw - acqReduction);
  var acqGap = altAcqTax - gasAcqTax;
  var priceGap = altCarPrice - gasCarPrice;
  var subsidyTotal = subNat + subLocal;
  var effectiveGap = priceGap + acqGap - subsidyTotal;

  var blendedPrice = isEv ? (slowPrice * slowShare / 100 + fastPrice * (100 - slowShare) / 100) : 0;
  var gasCostPerKm = gasMileage > 0 ? gasPrice / gasMileage : 0;
  var altCostPerKm = isEv ? (evEff > 0 ? blendedPrice / evEff : 0) : (hybridMileage > 0 ? gasPrice / hybridMileage : 0);
  var valid = km > 0 && gasMileage > 0 && gasPrice > 0 && (isEv ? evEff > 0 : hybridMileage > 0);

  var annualGasEnergy = valid ? Math.round(gasCostPerKm * km) : 0;
  var annualAltEnergy = valid ? Math.round(altCostPerKm * km) : 0;
  var annualGasTotal = annualGasEnergy + gasTax;
  var annualAltTotal = annualAltEnergy + altTax;
  var energySaving = annualGasEnergy - annualAltEnergy;
  var taxSaving = gasTax - altTax;
  var annualSaving = energySaving + taxSaving;
  var energySavingPerKm = gasCostPerKm - altCostPerKm;
  var savingPerKm = km > 0 ? annualSaving / km : 0;

  var breakEvenYears = null;
  var breakEvenKm = null;
  if (valid) {
    if (effectiveGap <= 0) {
      breakEvenYears = 0;
      breakEvenKm = 0;
    } else if (annualSaving > 0) {
      breakEvenYears = effectiveGap / annualSaving;
      breakEvenKm = breakEvenYears * km;
    }
  }
  var net5 = valid ? Math.round(annualSaving * 5 - effectiveGap) : 0;
  var net10 = valid ? Math.round(annualSaving * 10 - effectiveGap) : 0;

  var verdictKey = 'none';
  var verdictLabel = '주행 조건을 입력하세요';
  var breakEvenLabel = '연 주행거리를 입력하세요';
  if (valid) {
    if (effectiveGap <= 0) {
      verdictKey = 'safe';
      verdictLabel = '구매 즉시 이득';
      breakEvenLabel = '초기 차액 없음 (보조금·감면이 차액을 덮음)';
    } else if (breakEvenYears === null) {
      verdictKey = 'over';
      verdictLabel = '손익분기 없음';
      breakEvenLabel = '연간 절감액이 없어 회수 불가';
    } else {
      verdictLabel = '손익분기 ' + evYearsTextOf(breakEvenYears) + '년';
      breakEvenLabel = '손익분기 ' + evYearsTextOf(breakEvenYears) + '년 · 약 ' + comma(breakEvenKm) + 'km';
      verdictKey = breakEvenYears <= 5 ? 'safe' : (breakEvenYears <= 10 ? 'warn' : 'over');
    }
  }

  var warnings = [];
  if (rawKm > EV_VS_GAS.maxKm) warnings.push('연 주행거리는 최대 ' + comma(EV_VS_GAS.maxKm) + 'km까지 계산합니다.');
  if (rawGasMileage > EV_VS_GAS.maxMileage) warnings.push('가솔린 연비는 최대 ' + EV_VS_GAS.maxMileage + 'km/L까지 계산합니다.');
  if (rawHybridMileage > EV_VS_GAS.maxMileage) warnings.push('하이브리드 연비는 최대 ' + EV_VS_GAS.maxMileage + 'km/L까지 계산합니다.');
  if (rawEvEff > EV_VS_GAS.maxEfficiency) warnings.push('전비는 최대 ' + EV_VS_GAS.maxEfficiency + 'km/kWh까지 계산합니다.');
  if (rawGasPrice > EV_VS_GAS.maxRate) warnings.push('휘발유 단가는 최대 ' + comma(EV_VS_GAS.maxRate) + '원/L까지 계산합니다.');
  if (rawSlowPrice > EV_VS_GAS.maxRate) warnings.push('완속 충전 단가는 최대 ' + comma(EV_VS_GAS.maxRate) + '원/kWh까지 계산합니다.');
  if (rawFastPrice > EV_VS_GAS.maxRate) warnings.push('급속 충전 단가는 최대 ' + comma(EV_VS_GAS.maxRate) + '원/kWh까지 계산합니다.');
  if (rawGasCarPrice > EV_VS_GAS.maxCarPrice || rawAltCarPrice > EV_VS_GAS.maxCarPrice) warnings.push('차량 가격은 최대 ' + comma(EV_VS_GAS.maxCarPrice) + '원까지 계산합니다.');
  if (rawGasTax > EV_VS_GAS.maxTax) warnings.push('가솔린 자동차세는 최대 ' + comma(EV_VS_GAS.maxTax) + '원까지 계산합니다.');
  if (rawSlowShare > 100) warnings.push('완속 충전 비중은 0~100% 범위로 계산합니다.');
  if (isEv && altCarPrice >= EV_VS_GAS.subsidy.priceFullLimit && subNat > 0) {
    warnings.push('차량 기본가격이 5,300만 원 이상이면 2026년 국비 보조금은 50%(8,500만 원 이상은 0%)만 붙습니다. 국비·지방비를 실제 금액으로 직접 고쳐 넣으세요.');
  }
  if (isEv && subNat + subLocal > altCarPrice && altCarPrice > 0) warnings.push('보조금 합계가 차량 가격보다 큽니다. 보조금 입력을 확인하세요.');
  if (valid && rawKm > 0 && rawKm < 5000) warnings.push('연 주행거리가 5,000km 미만이면 연간 절감액이 작아 손익분기가 길어집니다.');
  if (valid && effectiveGap > 0 && breakEvenYears === null) warnings.push('이 조건에서는 연간 유지비 절감액이 없어 차액을 회수하지 못합니다. 연비·전비·충전 단가를 확인해 보세요.');
  if (valid && breakEvenYears !== null && breakEvenYears > 10) warnings.push('손익분기까지 10년을 넘습니다. 연 주행거리를 늘리거나 차량 가격 차액·보조금 입력을 조정해 보세요.');
  if (valid && isEv && slowShare === 0) warnings.push('급속 충전만 넣은 조건입니다. 완속 비중을 늘리면 kWh당 단가가 내려가 손익분기가 짧아집니다.');
  if (valid && isEv && slowShare === 100) warnings.push('완속 100% 조건입니다. 공공 완속(295.0원/kWh) 기준이며, 집 전기요금으로 충전하면 주택용 누진 단가(3단계 307.3원/kWh + 기후환경 9원·연료비조정 5원 + 부가세·기금)라 고지서 기준으로 완속 단가를 직접 고쳐 넣으세요.');

  var kmTable = [];
  var nearest = -1, nearestGap = Infinity;
  for (var i = 0; i < EV_VS_GAS.kmGrid.length; i++) {
    var d = Math.abs(EV_VS_GAS.kmGrid[i] - km);
    if (d < nearestGap) { nearestGap = d; nearest = i; }
  }
  for (var j = 0; j < EV_VS_GAS.kmGrid.length; j++) {
    var gKm = EV_VS_GAS.kmGrid[j];
    var gRawSaving = energySavingPerKm * gKm + taxSaving;
    var gSaving = Math.round(gRawSaving);
    var gYears = null;
    if (effectiveGap <= 0) gYears = 0;
    else if (gRawSaving > 0) gYears = effectiveGap / gRawSaving;
    kmTable.push({
      km: gKm,
      annualSaving: gSaving,
      breakEvenYears: gYears,
      breakEvenText: gYears === null ? '없음' : evYearsTextOf(gYears) + '년',
      breakEvenKm: gYears === null ? null : Math.round(gYears * gKm),
      net10: Math.round(gSaving * 10 - effectiveGap),
      isCurrent: km > 0 && j === nearest
    });
  }

  var yearTable = [];
  var crossedMarked = false;
  for (var k = 0; k < EV_VS_GAS.yearGrid.length; k++) {
    var yr = EV_VS_GAS.yearGrid[k];
    var gasCum = annualGasEnergy * yr + gasTax * yr;
    var altCum = annualAltEnergy * yr + altTax * yr;
    var cumSaving = gasCum - altCum;
    var net = Math.round(cumSaving - effectiveGap);
    var isCross = false;
    if (valid && !crossedMarked && net >= 0) { isCross = true; crossedMarked = true; }
    yearTable.push({ year: yr, gasCum: gasCum, altCum: altCum, cumSaving: cumSaving, net: net, isCross: isCross });
  }

  return {
    valid: valid,
    mode: mode, isEv: isEv,
    annualKm: km, gasMileage: gasMileage, gasPrice: gasPrice,
    evEfficiency: evEff, slowShare: slowShare, slowPrice: slowPrice, fastPrice: fastPrice,
    hybridMileage: hybridMileage, blendedPrice: Math.round(blendedPrice * 100) / 100,
    gasCarPrice: gasCarPrice, altCarPrice: altCarPrice, priceGap: priceGap,
    gasAcqTax: gasAcqTax, altAcqTax: altAcqTax, acqReduction: acqReduction, acqGap: acqGap,
    subsidyNational: subNat, subsidyLocal: subLocal, subsidyTotal: subsidyTotal,
    subsidyRatio: isEv ? evSubsidyRatioOf(altCarPrice) : 0,
    effectiveGap: effectiveGap,
    gasCarTax: gasTax, altCarTax: altTax, taxSaving: taxSaving,
    gasCostPerKm: Math.round(gasCostPerKm * 10) / 10,
    altCostPerKm: Math.round(altCostPerKm * 10) / 10,
    per100Gas: Math.round(gasCostPerKm * 100), per100Alt: Math.round(altCostPerKm * 100),
    annualGasEnergy: annualGasEnergy, annualAltEnergy: annualAltEnergy,
    annualGasTotal: annualGasTotal, annualAltTotal: annualAltTotal,
    energySaving: energySaving, annualSaving: annualSaving,
    savingPerKm: Math.round(savingPerKm * 10) / 10,
    breakEvenYears: breakEvenYears,
    breakEvenKm: breakEvenKm === null ? null : Math.round(breakEvenKm),
    breakEvenText: breakEvenLabel,
    net5: net5, net10: net10,
    verdictKey: verdictKey, verdictLabel: verdictLabel,
    warnings: warnings, kmTable: kmTable, yearTable: yearTable
  };
}

/* ---------- 가상자산(코인) 양도소득세 (crypto-tax.html) — 34차 ---------- */
var CRYPTO_TAX = {
  sourceDate: '2026-12-28',
  // 소득세법 일부개정법률(법률 제22151호, 2026-12-22 공포) — 가상자산소득 과세 시행일 2029-01-01
  // (종전 2027-01-01에서 2년 유예, 부칙 제1조 제2호). 2027·2028년 양도·대여분은 과세 없음.
  enforceYear: 2029,
  minYear: 2027,
  maxYear: 2031,
  // 세율 — 소득세 20%(소득세법 §64조의3②) + 개인지방소득세 2%(지방세법 §93조⑱, 1천분의 20) = 22%
  incomeTaxRatePct: 20,
  localTaxRatePct: 2,
  // 과세최저한·기본공제 — 연 250만 원(§64조의3②, §84조 제3호). 가상자산소득금액 전체에 1회
  basicDeduction: 2500000,
  // 가상자산결손금 이월공제 — 과세기간 종료일부터 3년 이내에 끝나는 과세기간(§46조의3 신설)
  lossCarryYears: 3,
  // 취득가액 확인 곤란 시 필요경비 의제 — 2029-01-01 이후 취득분, 양도가액의 50% 이하(§37조⑥·시행령 §88조⑤)
  deemedCostRatePct: 50,
  // 2029-01-01 전 보유분 의제취득가액 기준일 — 2028-12-31 시가와 실제 취득가액 중 큰 금액(§37조⑤)
  deemedPriceDate: '2028-12-31',
  maxAmount: 1000000000000,
  gainGrid: [2500000, 5000000, 10000000, 30000000, 50000000, 100000000, 300000000, 1000000000],
  presets: [
    { key: 'basic', label: '2029년 양도 · 수익 1,000만 원', year: 2029, hold: 'after', method: 'actual', proceeds: 30000000, rent: 0, cost: 20000000, market: 0, fees: 0, carryLoss: 0 },
    { key: 'high', label: '고액 · 수익 1억 원', year: 2029, hold: 'after', method: 'actual', proceeds: 200000000, rent: 0, cost: 100000000, market: 0, fees: 0, carryLoss: 0 },
    { key: 'loss', label: '손실 이월 · 2030년 수익 800만 (이월결손금 500만)', year: 2030, hold: 'after', method: 'actual', proceeds: 28000000, rent: 0, cost: 20000000, market: 0, fees: 0, carryLoss: 5000000 },
    { key: 'before', label: '기존 보유 · 2028-12-31 시가 적용', year: 2029, hold: 'before', method: 'actual', proceeds: 30000000, rent: 0, cost: 10000000, market: 25000000, fees: 0, carryLoss: 0 }
  ]
};

function cryptoYearOf(v) {
  var y = Math.round(toNum(v, CRYPTO_TAX.enforceYear));
  if (!isFinite(y) || y < CRYPTO_TAX.minYear) return CRYPTO_TAX.minYear;
  if (y > CRYPTO_TAX.maxYear) return CRYPTO_TAX.maxYear;
  return y;
}

function cryptoHoldOf(v) { return v === 'before' ? 'before' : 'after'; }

function cryptoMethodOf(method, hold) {
  if (hold === 'before') return 'actual';
  return method === 'deemed50' ? 'deemed50' : 'actual';
}

function cryptoGainTaxOf(taxableBase) {
  if (!(taxableBase > 0)) return { incomeTax: 0, localTax: 0, total: 0 };
  var incomeTax = won(taxableBase * CRYPTO_TAX.incomeTaxRatePct / 100);
  var localTax = won(taxableBase * CRYPTO_TAX.localTaxRatePct / 100);
  return { incomeTax: incomeTax, localTax: localTax, total: incomeTax + localTax };
}

function cryptoRateTextOf(rate) {
  if (!isFinite(rate)) return '0%';
  var r = Math.round(rate * 100) / 100;
  return r + '%';
}

function cryptoTaxCalc(input) {
  input = input || {};
  var year = cryptoYearOf(input.year);
  var hold = cryptoHoldOf(input.hold);
  var method = cryptoMethodOf(input.method, hold);
  var deemedRequested = hold === 'after' && input.method === 'deemed50';
  var rawProceeds = nonNeg(input.proceeds);
  var proceeds = Math.min(rawProceeds, CRYPTO_TAX.maxAmount);
  var rawRent = nonNeg(input.rent);
  var rent = Math.min(rawRent, CRYPTO_TAX.maxAmount);
  var rawCost = nonNeg(input.cost);
  var cost = Math.min(rawCost, CRYPTO_TAX.maxAmount);
  var rawMarket = nonNeg(input.market);
  var market = Math.min(rawMarket, CRYPTO_TAX.maxAmount);
  var rawFees = nonNeg(input.fees);
  var fees = Math.min(rawFees, CRYPTO_TAX.maxAmount);
  var rawCarry = nonNeg(input.carryLoss);
  var carryLoss = Math.min(rawCarry, CRYPTO_TAX.maxAmount);

  var gross = proceeds + rent;
  var valid = gross > 0;
  var taxed = year >= CRYPTO_TAX.enforceYear;

  // 필요경비(취득가액 + 부대비용)
  //  - 2029-01-01 전 보유분: 취득가액 = max(2028-12-31 시가, 실제 취득가액) (§37조⑤),
  //    부대비용은 그대로 필요경비에 산입(§37조①3호)
  //  - 2029-01-01 이후 취득분: 실제 취득가액. 확인 곤란 시 양도가액의 50% 의제(부대비용 불인정, §37조⑥)
  var costBasis = 0, feesAllowed = 0, costRule = 'actual';
  if (method === 'deemed50') {
    costBasis = Math.round(proceeds * CRYPTO_TAX.deemedCostRatePct / 100);
    feesAllowed = 0;
    costRule = 'deemed50';
  } else if (hold === 'before') {
    if (market > cost) { costBasis = market; costRule = 'market'; }
    else { costBasis = cost; costRule = 'actual'; }
    feesAllowed = fees;
  } else {
    costBasis = cost;
    feesAllowed = fees;
    costRule = 'actual';
  }
  var expense = costBasis + feesAllowed;
  var income = gross - expense; // 가상자산소득금액 (이월결손금 공제 전, §64조의3②)

  var currentLoss = income < 0 ? -income : 0;
  var carryUsed = 0, afterCarry = 0, carryLeft = carryLoss, taxableBase = 0;
  var incomeTax = 0, localTax = 0, totalTax = 0, effectiveRate = 0, afterTax = 0;
  var hypotheticalTax = 0;

  if (taxed && valid) {
    if (income > 0) {
      carryUsed = Math.min(carryLoss, income);
      afterCarry = income - carryUsed;
      carryLeft = carryLoss - carryUsed;
      if (afterCarry > CRYPTO_TAX.basicDeduction) taxableBase = afterCarry - CRYPTO_TAX.basicDeduction;
    }
    var t = cryptoGainTaxOf(taxableBase);
    incomeTax = t.incomeTax;
    localTax = t.localTax;
    totalTax = t.total;
    effectiveRate = income > 0 ? Math.round(totalTax / income * 10000) / 100 : 0;
    afterTax = income - totalTax;
  } else if (valid) {
    // 2027·2028년 양도분은 과세 대상 아님. 같은 소득이 2029년 시행 후라면 얼마인지 참고값만 계산.
    afterCarry = income > 0 ? income : 0;
    carryUsed = 0;
    carryLeft = carryLoss;
    taxableBase = 0;
    if (income > CRYPTO_TAX.basicDeduction) {
      hypotheticalTax = cryptoGainTaxOf(income - CRYPTO_TAX.basicDeduction).total;
    }
  }

  var verdictKey = 'none';
  var verdictLabel = '양도가액을 입력하세요';
  if (valid) {
    if (!taxed) {
      verdictKey = 'safe';
      verdictLabel = year + '년 양도분 · 과세 없음';
    } else if (income < 0) {
      verdictKey = 'over';
      verdictLabel = '결손금 ' + comma(currentLoss) + '원 · 이월 가능';
    } else if (totalTax === 0) {
      verdictKey = 'safe';
      verdictLabel = '세금 0원';
    } else {
      verdictKey = 'warn';
      verdictLabel = '세금 ' + comma(totalTax) + '원';
    }
  }

  var warnings = [];
  if (rawProceeds > CRYPTO_TAX.maxAmount || rawRent > CRYPTO_TAX.maxAmount || rawCost > CRYPTO_TAX.maxAmount
      || rawMarket > CRYPTO_TAX.maxAmount || rawFees > CRYPTO_TAX.maxAmount || rawCarry > CRYPTO_TAX.maxAmount) {
    warnings.push('금액은 최대 1조 원까지 계산합니다.');
  }
  if (valid && !taxed) {
    warnings.push(year + '년 양도·대여분은 2029년 1월 1일 시행 전이라 과세 대상이 아닙니다. 2029년 1월 1일 이후 양도·대여분부터 과세합니다(소득세법·지방세법 부칙, 법률 제22151호·제22177호).');
  }
  if (valid && taxed && income < 0) {
    warnings.push('가상자산결손금 ' + comma(currentLoss) + '원이 발생했습니다. 결손금은 발생 과세기간 종료일부터 3년 이내에 끝나는 과세기간의 가상자산소득금액에서 공제할 수 있습니다(제46조의3). 이월공제를 받으려면 손실만 난 해에도 다음 해 5월에 신고해야 합니다.');
  }
  if (valid && taxed && carryLoss > 0 && income > 0 && carryUsed > 0 && carryLeft > 0) {
    warnings.push('이월결손금 ' + comma(carryUsed) + '원을 공제하고 ' + comma(carryLeft) + '원이 남았습니다. 먼저 발생한 과세기간의 결손금부터 3년 이내에 끝나는 과세기간에만 공제됩니다.');
  }
  if (valid && taxed && carryLoss > 0 && income > 0 && carryLeft === 0) {
    warnings.push('이월결손금 ' + comma(carryUsed) + '원을 모두 공제했습니다.');
  }
  if (deemedRequested) {
    warnings.push('취득가액 확인이 곤란한 2029년 1월 1일 이후 취득분은 양도가액의 50%를 필요경비로 의제할 수 있고, 이 경우 부대비용은 따로 인정되지 않습니다(제37조⑥).');
  }
  if (valid && input.method === 'deemed50' && hold === 'before') {
    warnings.push('2029년 1월 1일 전 보유분은 50% 의제 대상이 아닙니다. 2028년 12월 31일 시가와 실제 취득가액 중 큰 금액을 취득가액으로 적용했습니다(제37조⑤).');
  }
  if (valid && hold === 'before' && cost === 0 && market === 0) {
    warnings.push('2028년 12월 31일 시가를 입력하면 의제취득가액(시가와 실제 취득가액 중 큰 금액)으로 계산합니다.');
  }
  if (valid && taxed && income > 0 && carryLoss === 0 && income <= CRYPTO_TAX.basicDeduction) {
    warnings.push('가상자산소득금액 ' + comma(income) + '원이 250만 원 이하라 세금이 0원입니다. 공제는 연간 가상자산소득금액 전체에 한 번 적용되고 쓰지 않은 공제는 다음 해로 넘어가지 않습니다.');
  }
  if (valid && taxed && totalTax >= 10000000) {
    warnings.push('세금이 1,000만 원을 넘습니다. 같은 해 가상자산 간 손익통산, 이월결손금, 2028년 12월 31일 시가 의제취득가액을 함께 확인하세요.');
  }

  var gainTable = [];
  var focus = valid && income > 0 ? income : 0;
  var nearest = -1, nearestGap = Infinity;
  for (var i = 0; i < CRYPTO_TAX.gainGrid.length; i++) {
    var d = Math.abs(CRYPTO_TAX.gainGrid[i] - focus);
    if (d < nearestGap) { nearestGap = d; nearest = i; }
  }
  for (var j = 0; j < CRYPTO_TAX.gainGrid.length; j++) {
    var g = CRYPTO_TAX.gainGrid[j];
    var base = g > CRYPTO_TAX.basicDeduction ? g - CRYPTO_TAX.basicDeduction : 0;
    var tg = cryptoGainTaxOf(base);
    gainTable.push({
      gain: g,
      base: base,
      incomeTax: tg.incomeTax,
      localTax: tg.localTax,
      total: tg.total,
      effectiveRate: Math.round(tg.total / g * 10000) / 100,
      afterTax: g - tg.total,
      isCurrent: focus > 0 && j === nearest
    });
  }

  return {
    valid: valid, year: year, hold: hold, method: method, taxed: taxed,
    proceeds: proceeds, rent: rent, gross: gross, cost: cost, market: market, fees: fees,
    carryLoss: carryLoss, costBasis: costBasis, feesAllowed: feesAllowed, expense: expense,
    costRule: costRule, income: income,
    currentLoss: currentLoss, carryUsed: carryUsed, afterCarry: afterCarry, carryLeft: carryLeft,
    basicDeduction: CRYPTO_TAX.basicDeduction, taxableBase: taxableBase,
    incomeTax: incomeTax, localTax: localTax, totalTax: totalTax,
    effectiveRate: effectiveRate, afterTax: afterTax, hypotheticalTax: hypotheticalTax,
    verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings, gainTable: gainTable
  };
}

  /* ---------- 실업급여(구직급여) 2027 (unemployment-benefit.html) — 35차 ---------- */
  var UNEMPLOYMENT_BENEFIT = {
    sourceDate: '2026-12-31',
    // 고용보험법 제45조·제46조(기초일액·구직급여일액 60%·최저구직급여일액 80%), 같은 법 시행령 제68조(기초일액 상한), 별표 1(소정급여일수)
    // 2026년 이직자: 최저임금 10,320원(고용노동부 고시) → 하한 66,048원(8시간) · 상한 68,100원(기초일액 113,500원 × 60%, 대통령령 제35934호)
    // 2027년 이직자: 최저임금 10,700원(고용노동부 고시 제2026-60호, 2026-08-05) → 하한 68,480원(8시간)
    //   상한: 고용보험법 시행령 제68조제1항(대통령령 제37052호, 2026-12-31 공포 · 2027-01-01 시행)
    //     "이직일 당시 최저임금액 × 8시간 × 1.374배" = 10,700 × 8 × 1.374 = 117,614.4원(급여기초 임금일액 상한)
    //     → 구직급여일액 상한 = 그 60% = 70,568.64원. 조문에 원 단위 단수 규정이 없어 원 미만을 버려(절사) 70,568원으로 계산
    //   부칙 제2조: 시행 전(2026-12-31까지) 이직자는 종전 규정(상한 68,100원)
    //   같은 시행령으로 예술인·노무제공자 구직급여일액 상한(제104조의8제4항·제104조의15제4항)도 제68조제1항 상한 × 60%로 연동 → 70,568원
    years: {
      2026: { year: 2026, minWageHourly: 10320, benefitRate: 0.6, lowerRate: 0.8, lowerDaily: 66048, upperDaily: 68100, upperBaseDaily: 113500, upperRule: 'fixed' },
      2027: { year: 2027, minWageHourly: 10700, benefitRate: 0.6, lowerRate: 0.8, lowerDaily: 68480, upperDaily: 70568, upperBaseDaily: 117614, upperRule: 'wage1374' }
    },
    maxWage: 1000000000,
    maxHours: 8,
    waitDays: 7,
    claimMonths: 12,
    minInsuredDays: 180,
    insuredWindowMonths: 18,
    partTimeWindowMonths: 24,
    partTimeWeeklyHours: 15,
    wageGrid: [2000000, 3000000, 3360000, 3400000, 3480000, 4000000, 5000000],
    hourGrid: [1, 2, 3, 4, 5, 6, 7, 8],
    presets: [
      { key: 'y2027', label: '2027 이직 · 월 300만 · 8시간 · 1~3년 미만', year: 2027, senior: false, band: '1to3', hours: 8, monthlyWage: 3000000 },
      { key: 'y2026', label: '2026 이직 · 월 300만 · 8시간 · 1~3년 미만', year: 2026, senior: false, band: '1to3', hours: 8, monthlyWage: 3000000 },
      { key: 'senior', label: '50세 이상 · 10년 이상 · 월 400만', year: 2027, senior: true, band: 'ge10', hours: 8, monthlyWage: 4000000 },
      { key: 'part', label: '단시간 4시간 · 1년 미만 · 월 100만', year: 2027, senior: false, band: 'lt1', hours: 4, monthlyWage: 1000000 }
    ]
  };

  function unemploymentBenefitYearOf(v) {
    var y = Math.round(toNum(v, 2027));
    return y === 2026 ? 2026 : 2027;
  }

  function unemploymentBenefitBandOf(key) {
    for (var i = 0; i < UNEMPLOYMENT_BANDS.length; i++) {
      if (UNEMPLOYMENT_BANDS[i].key === key) return UNEMPLOYMENT_BANDS[i];
    }
    return UNEMPLOYMENT_BANDS[1];
  }

  /**
   * 이직 연도별 1일 구직급여액 — 기초일액(1일 평균임금)의 60%, 상한·하한 적용
   * @param {number} year 2026 | 2027
   * @param {number} avgDaily 1일 평균임금 (월 평균임금 ÷ 30)
   * @param {number} hours 1일 소정근로시간 (1~8)
   */
  function unemploymentBenefitDailyOf(year, avgDaily, hours) {
    var cfg = UNEMPLOYMENT_BENEFIT.years[year === 2027 ? 2027 : 2026];
    var h = Math.min(UNEMPLOYMENT_BENEFIT.maxHours, Math.max(1, Math.ceil(toNum(hours, UNEMPLOYMENT_BENEFIT.maxHours))));
    var lowerDaily = Math.round(cfg.minWageHourly * h * cfg.lowerRate);
    var upperDaily = cfg.upperDaily;
    var raw = avgDaily * cfg.benefitRate;
    var sixtyDaily = Math.floor(raw);
    var daily = 0;
    var applied = 'none';
    if (avgDaily > 0) {
      if (raw > upperDaily) { daily = upperDaily; applied = 'upper'; }
      else if (raw < lowerDaily) { daily = lowerDaily; applied = 'lower'; }
      else { daily = sixtyDaily; applied = 'base'; }
    }
    return {
      year: cfg.year, minWageHourly: cfg.minWageHourly, hours: h,
      lowerDaily: lowerDaily, upperDaily: upperDaily, sixtyDaily: sixtyDaily,
      daily: daily, applied: applied
    };
  }

  /**
   * 실업급여(구직급여) 계산 — 2026·2027 이직일 기준 비교 포함
   * @param {Object} input { year, senior, band, hours, monthlyWage }
   */
  function unemploymentBenefitCalc(input) {
    input = input || {};
    var year = unemploymentBenefitYearOf(input.year);
    var senior = !!input.senior;
    var band = unemploymentBenefitBandOf(input.band);
    var hours = Math.min(UNEMPLOYMENT_BENEFIT.maxHours, Math.max(1, Math.ceil(toNum(input.hours, UNEMPLOYMENT_BENEFIT.maxHours))));
    var monthlyWage = Math.min(nonNeg(input.monthlyWage), UNEMPLOYMENT_BENEFIT.maxWage);
    var valid = monthlyWage > 0;
    var avgDaily = monthlyWage / 30;
    var days = senior ? band.senior : band.under50;

    var d26 = unemploymentBenefitDailyOf(2026, avgDaily, hours);
    var d27 = unemploymentBenefitDailyOf(2027, avgDaily, hours);
    var cur = year === 2027 ? d27 : d26;
    var cfg = UNEMPLOYMENT_BENEFIT.years[year];

    var appliedLabels = { none: '월급 입력 전', base: '평균임금 60%', lower: '하한액 적용', upper: '상한액 적용' };
    var appliedLabel = appliedLabels[cur.applied] || appliedLabels.none;
    var verdictKey = 'none';
    var verdictLabel = '월급을 입력하세요';
    if (valid) {
      verdictKey = cur.applied;
      verdictLabel = appliedLabel + ' · ' + comma(cur.daily) + '원';
    }

    var warnings = [];
    if (!valid) {
      warnings.push('퇴직 전 3개월 월 평균임금(세전)을 입력하면 1일 구직급여를 바로 계산합니다.');
    } else if (cur.applied === 'lower') {
      warnings.push('평균임금의 60%(' + comma(cur.sixtyDaily) + '원)가 하한액보다 낮아 하한액 ' + comma(cur.lowerDaily) + '원이 적용됩니다.');
    } else if (cur.applied === 'upper') {
      warnings.push('평균임금의 60%(' + comma(cur.sixtyDaily) + '원)가 상한액을 넘어 상한액 ' + comma(cur.upperDaily) + '원이 적용됩니다.');
    }
    if (hours < 8) {
      var full8 = Math.round(cfg.minWageHourly * 8 * cfg.lowerRate);
      warnings.push('1일 소정근로시간이 ' + hours + '시간이면 하한액도 그 시간에 비례해 ' + comma(cur.lowerDaily) + '원으로 낮아집니다(' + year + '년 8시간 하한 ' + comma(full8) + '원).');
    }
    if (year === 2027) {
      warnings.push('2027년 1월 1일 이후 이직자 기준입니다. 상한액 70,568원은 고용보험법 시행령 제68조제1항(대통령령 제37052호, 2026-12-31 공포 · 2027-01-01 시행)의 산식(최저임금 10,700원 × 8시간 × 1.374 = 117,614.4원의 60% = 70,568.64원, 원 미만 절사)으로 계산한 금액입니다. 2026년 12월 31일까지 이직했다면 종전 상한 68,100원이 적용됩니다(부칙 제2조).');
    }
    if (band.key === 'lt1') {
      warnings.push('피보험기간 1년 미만은 소정급여일수가 120일입니다. 수급 자격에는 이직일 전 18개월 중 피보험단위기간 180일 이상이 필요합니다.');
    }
    warnings.push('자진퇴사(자발적 이직)는 원칙적으로 수급 자격이 없습니다. 임금체불·성희롱·질병 등 정당한 사유(고용보험법 시행규칙 별표 2)가 인정되면 받을 수 있고, 수급자격은 이직일 다음 날부터 12개월 안에 신청해야 합니다.');

    var nearest = -1, nearestGap = Infinity;
    var focus = valid ? monthlyWage : 0;
    var i, j;
    for (i = 0; i < UNEMPLOYMENT_BENEFIT.wageGrid.length; i++) {
      var g = Math.abs(UNEMPLOYMENT_BENEFIT.wageGrid[i] - focus);
      if (g < nearestGap) { nearestGap = g; nearest = i; }
    }
    var wageTable = [];
    for (j = 0; j < UNEMPLOYMENT_BENEFIT.wageGrid.length; j++) {
      var w = UNEMPLOYMENT_BENEFIT.wageGrid[j];
      var w26 = unemploymentBenefitDailyOf(2026, w / 30, 8);
      var w27 = unemploymentBenefitDailyOf(2027, w / 30, 8);
      wageTable.push({
        wage: w, daily2026: w26.daily, applied2026: w26.applied,
        daily2027: w27.daily, applied2027: w27.applied,
        isCurrent: valid && j === nearest
      });
    }
    var hourTable = [];
    for (i = 0; i < UNEMPLOYMENT_BENEFIT.hourGrid.length; i++) {
      var hh = UNEMPLOYMENT_BENEFIT.hourGrid[i];
      hourTable.push({
        hours: hh,
        lower2026: Math.round(UNEMPLOYMENT_BENEFIT.years[2026].minWageHourly * hh * 0.8),
        lower2027: Math.round(UNEMPLOYMENT_BENEFIT.years[2027].minWageHourly * hh * 0.8),
        isCurrent: hh === hours
      });
    }

    return {
      valid: valid, year: year, senior: senior, bandKey: band.key, bandLabel: band.band,
      hours: hours, monthlyWage: monthlyWage, avgDaily: avgDaily, days: days,
      minWageHourly: cfg.minWageHourly, benefitRate: cfg.benefitRate,
      lowerDaily: cur.lowerDaily, upperDaily: cur.upperDaily, sixtyDaily: cur.sixtyDaily,
      daily: cur.daily, applied: cur.applied, appliedLabel: appliedLabel,
      verdictKey: verdictKey, verdictLabel: verdictLabel,
      monthly30: cur.daily * 30, total: cur.daily * days,
      waitDays: UNEMPLOYMENT_BENEFIT.waitDays, claimMonths: UNEMPLOYMENT_BENEFIT.claimMonths,
      upperRule: cfg.upperRule, upperBaseDaily: cfg.upperBaseDaily,
      daily2026: d26.daily, daily2027: d27.daily,
      applied2026: d26.applied, applied2027: d27.applied,
      lowerDaily2026: d26.lowerDaily, upperDaily2026: d26.upperDaily,
      lowerDaily2027: d27.lowerDaily, upperDaily2027: d27.upperDaily,
      monthly2026: d26.daily * 30, monthly2027: d27.daily * 30,
      total2026: d26.daily * days, total2027: d27.daily * days,
      diffDaily: d27.daily - d26.daily, diffMonthly: (d27.daily - d26.daily) * 30,
      diffTotal: (d27.daily - d26.daily) * days,
      wageTable: wageTable, hourTable: hourTable, warnings: warnings
    };
  }


  /* ---------- 겨울 도시가스·난방비 (heating-gas-bill.html) — 36차 ---------- */
  var HEATING_GAS = {
    sourceDate: '2026-12-30',
    rateAsOf: '2026-12-01',
    vatPct: 10, // 부가가치세 10%
    corrDefault: 1.0, // 온압보정계수 기본값(고지서 값으로 교체)
    heatDefault: 42.65, // 평균열량 MJ/Nm³ 기본값 — 서울도시가스 2026년 10월 조회값 42.648, 법정 범위 41.0~44.4
    maxUsage: 2000, // ㎥
    maxTempDown: 5, // ℃
    tempCutPct: 7, // 난방온도 1℃ 낮추면 에너지 소비 약 7% 절감(산업통상자원부·한국에너지공단)
    cookingLimitMj: 516, // 취사·난방 겸용: 516MJ까지 취사 단가, 초과분 난방 단가(한국도시가스협회)
    winterMonths: 4, // 동절기 12~3월
    usageGrid: [10, 20, 30, 50, 70, 100, 150, 200, 300],
    // 2026년 12월 1일 적용 주택용 소비자요금(원/MJ, 부가세 별도)·기본요금(원/월, 가구)
    regions: [
      { key: 'seoul', label: '서울', company: '서울도시가스·코원·예스코·대륜E&S·귀뚜라미', rate: 22.5268, base: 1250, applied: '2026-12-01', source: '서울도시가스 가스요금표(서울, 2026-12-01 시행)·서울시 물가정보' },
      { key: 'gyeonggi', label: '경기', company: '삼천리·서울도시가스(경기)·코원 등', rate: 22.6226, base: 1250, applied: '2026-12-01', source: '삼천리 요금 단가표(경기)·서울도시가스 경기 지역 요금표' },
      { key: 'incheon', label: '인천', company: '인천도시가스·삼천리(인천)', rate: 22.5084, base: 1000, applied: '2026-12-01', source: '인천광역시 도시가스요금(2026-08-01 기준, 12월 동일)·인천도시가스' },
      { key: 'busan', label: '부산', company: '부산도시가스', rate: 23.2186, base: 900, applied: '2026-12-01', source: '부산도시가스 요금안내(2026-12-01 적용)·부산광역시 도시가스 요금표' },
      { key: 'daegu', label: '대구', company: '대성에너지', rate: 23.7742, base: 900, applied: '2026-12-01', source: '대성에너지 요금표(주택용 취사·개별난방, 2026-11-01 이후 동일)' },
      { key: 'ulsan', label: '울산', company: '경동도시가스', rate: 22.8770, base: 778, applied: '2026-12-01', source: '경동도시가스 주택용 요금(울산 취사·개별난방)' },
      { key: 'daejeon', label: '대전', company: 'CNCITY에너지', cookRate: 23.2332, rate: 24.0740, base: 850, applied: '2026-12-01', source: 'CNCITY에너지 가스요금 안내(취사 23.2332·개별난방 24.0740)' },
      { key: 'gwangju', label: '광주', company: '해양에너지', cookRate: 22.0252, rate: 23.2970, base: 750, applied: '2026-12-01', source: '해양에너지 요금안내(광주 취사 22.0252·난방 23.2970)' },
      { key: 'custom', label: '직접 입력', company: '고지서의 공급사', rate: null, base: 1250, applied: '', source: '' }
    ],
    // 사회적 배려대상자 도시가스 요금 경감 월 한도 (산업통상부고시 제2026-147호, 2026-12-01~2027-11-30)
    // winter: 동절기(12~3월) 취사난방용 · voucherWinter: 에너지이용권(바우처) 수급자 · summer: 동절기 제외(4~11월)
    discounts: [
      { key: 'none', label: '해당 없음', winter: 0, voucherWinter: null, summer: 0 },
      { key: 'basic', label: '생계·의료급여 수급자', winter: 148000, voucherWinter: 86000, summer: 9900 },
      { key: 'housing', label: '주거급여·차상위계층', winter: 148000, voucherWinter: 86000, summer: 4950 },
      { key: 'edu', label: '교육급여 수급자', winter: 148000, voucherWinter: 86000, summer: 2470 },
      { key: 'disabled', label: '장애정도 심한 장애인·국가유공자·독립유공자', winter: 72000, voucherWinter: null, summer: 9900 },
      { key: 'low', label: '차상위 확인서 발급대상·다자녀(3자녀 이상)', winter: 18000, voucherWinter: null, summer: 2470 }
    ],
    // 2026년 에너지바우처 세대원 수별 연간 지원금액(원) — 한국에너지공단
    voucher2026: { 1: 295200, 2: 407500, 3: 532700, 4: 701300 }
  };

  function hgRegionOf(key, customRate, customBase) {
    var list = HEATING_GAS.regions, found = null, i;
    for (i = 0; i < list.length; i++) { if (list[i].key === key) { found = list[i]; break; } }
    if (!found) found = list[0];
    if (found.key === 'custom') {
      var rate = nonNeg(customRate);
      if (rate <= 0) rate = list[0].rate;
      if (rate > 200) rate = 200;
      var rawBase = String(customBase == null ? '' : customBase).replace(/[^0-9.]/g, '');
      var base = rawBase === '' ? 1250 : nonNeg(customBase);
      if (base > 100000) base = 100000;
      return { key: 'custom', label: '직접 입력', company: '고지서의 공급사', rate: Math.round(rate * 10000) / 10000, base: Math.round(base), applied: '', source: '' };
    }
    return found;
  }

  function hgDiscountOf(key, voucher, seasonKey) {
    var list = HEATING_GAS.discounts, d = list[0], found = null, i;
    for (i = 0; i < list.length; i++) { if (list[i].key === key) { found = list[i]; break; } }
    if (found) d = found;
    var winter = seasonKey !== 'other';
    var limit = 0;
    if (d.key !== 'none') {
      if (winter) limit = (voucher && d.voucherWinter != null) ? d.voucherWinter : d.winter;
      else limit = d.summer;
    }
    return { key: d.key, label: d.label, limit: limit, winter: winter, voucher: !!(voucher && winter && d.voucherWinter != null) };
  }

  function hgGasChargeOf(mj, region) {
    if (region.cookRate != null && region.cookRate > 0) {
      var first = Math.min(mj, HEATING_GAS.cookingLimitMj);
      var rest = Math.max(0, mj - HEATING_GAS.cookingLimitMj);
      return Math.round(first * region.cookRate + rest * region.rate);
    }
    return Math.round(mj * region.rate);
  }

  function hgBillOf(usageM3, corr, heat, region, discount, seasonKey) {
    var mj = usageM3 * corr * heat;
    var gasCharge = hgGasChargeOf(mj, region);
    var base = region.base;
    var disc = hgDiscountOf(discount ? discount.key : 'none', discount ? discount.voucher : false, seasonKey);
    var discountAmt = Math.min(gasCharge, disc.limit);
    var taxable = Math.max(0, gasCharge - discountAmt + base);
    var vat = Math.round(taxable * HEATING_GAS.vatPct / 100);
    var total = taxable + vat;
    return {
      usageM3: usageM3, mj: mj, gasCharge: gasCharge, base: base,
      discountKey: disc.key, discountLabel: disc.label, discountLimit: disc.limit,
      discountAmt: discountAmt, discountApplied: discountAmt > 0, voucherApplied: disc.voucher,
      taxable: taxable, vat: vat, total: total,
      unitPerM3: usageM3 > 0 ? Math.round(total / usageM3 * 10) / 10 : 0
    };
  }

  function heatingGasCalc(input) {
    input = input || {};
    var region = hgRegionOf(input.region, input.customRate, input.customBase);
    var mode = input.mode === 'meter' ? 'meter' : 'usage';
    var usageRaw = 0;
    if (mode === 'meter') usageRaw = Math.max(0, nonNeg(input.cur) - nonNeg(input.prev));
    else usageRaw = nonNeg(input.usage);
    var usageM3 = Math.min(usageRaw, HEATING_GAS.maxUsage);
    var corrRaw = toNum(input.corr, HEATING_GAS.corrDefault);
    var corr = corrRaw <= 0 ? HEATING_GAS.corrDefault : corrRaw;
    if (corr < 0.9) corr = 0.9;
    if (corr > 1.2) corr = 1.2;
    var heatRaw = toNum(input.heat, HEATING_GAS.heatDefault);
    var heat = heatRaw <= 0 ? HEATING_GAS.heatDefault : heatRaw;
    if (heat < 40) heat = 40;
    if (heat > 46) heat = 46;
    var tempDownRaw = Math.round(toNum(input.tempDown, 1));
    var tempDown = Math.min(HEATING_GAS.maxTempDown, Math.max(0, tempDownRaw));
    var season = input.season === 'other' ? 'other' : 'winter';
    var discount = { key: input.discount || 'none', voucher: !!input.voucher };
    var valid = usageM3 > 0;
    var bill = hgBillOf(usageM3, corr, heat, region, discount, season);
    var warnings = [];
    if (!valid) warnings.push('월 사용량(㎥)을 1㎥ 이상 입력하세요.');
    if (usageRaw > HEATING_GAS.maxUsage) warnings.push('월 사용량은 최대 ' + comma(HEATING_GAS.maxUsage) + '㎥까지 계산합니다.');
    if (corrRaw > 1.2) warnings.push('온압보정계수는 최대 1.2까지 계산합니다. 고지서의 보정계수를 그대로 넣어 보세요.');
    if (corrRaw > 0 && corrRaw < 0.9) warnings.push('온압보정계수는 최소 0.9까지 계산합니다.');
    if (heatRaw > 46) warnings.push('평균열량은 최대 46 MJ/Nm³까지 계산합니다.');
    if (heatRaw > 0 && heatRaw < 40) warnings.push('평균열량은 최소 40 MJ/Nm³까지 계산합니다.');
    if (region.key === 'custom') warnings.push('직접 입력 단가·기본요금으로 계산한 참고값입니다. 고지서의 주택용 단가(부가세 별도)를 넣었는지 확인하세요.');
    if (region.cookRate != null && valid) warnings.push('취사·난방 겸용은 516MJ까지 취사 단가 ' + region.cookRate.toFixed(4) + '원/MJ, 초과분은 난방 단가 ' + region.rate.toFixed(4) + '원/MJ를 적용합니다.');
    if (season === 'winter' && bill.discountLimit > 0 && bill.gasCharge < bill.discountLimit) warnings.push('경감 한도(' + comma(bill.discountLimit) + '원)보다 가스 사용료가 작아 사용요금까지만 경감했습니다.');
    if (!bill.discountApplied && discount.key !== 'none' && bill.discountLimit > 0) warnings.push('가스 사용료가 0원이면 경감액도 0원입니다.');
    if (valid && discount.key !== 'none' && discount.voucher && season === 'winter') warnings.push('에너지바우처(에너지이용권) 수급자는 동절기 경감 한도가 월 86,000원(생계·의료·주거·교육급여·차상위)으로 낮아지는 대신 바우처로 요금을 차감받습니다.');
    if (valid && tempDown > 0 && tempDown > 1) warnings.push('보일러 온도 1℃당 약 7% 절감은 평균적인 추정치입니다. 단열·외기온도·보일러 효율에 따라 달라집니다.');
    var verdictKey = 'none', verdictLabel = '사용량을 입력하세요';
    if (valid) {
      if (bill.total < 50000) { verdictKey = 'safe'; verdictLabel = '월 5만 원 미만'; }
      else if (bill.total <= 150000) { verdictKey = 'warn'; verdictLabel = '월 5만~15만 원'; }
      else { verdictKey = 'over'; verdictLabel = '월 15만 원 초과'; }
    }
    var usageTable = [], nearest = -1, nearestGap = Infinity, i;
    for (i = 0; i < HEATING_GAS.usageGrid.length; i++) {
      var gap = Math.abs(HEATING_GAS.usageGrid[i] - usageM3);
      if (gap < nearestGap) { nearestGap = gap; nearest = i; }
    }
    for (i = 0; i < HEATING_GAS.usageGrid.length; i++) {
      var gv = HEATING_GAS.usageGrid[i];
      var gb = hgBillOf(gv, corr, heat, region, { key: 'none', voucher: false }, season);
      usageTable.push({ usage: gv, mj: gb.mj, gasCharge: gb.gasCharge, base: gb.base, vat: gb.vat, total: gb.total, isCurrent: i === nearest });
    }
    var regionTable = [];
    for (i = 0; i < HEATING_GAS.regions.length; i++) {
      var rg = HEATING_GAS.regions[i];
      if (rg.key === 'custom') continue;
      var rb = hgBillOf(usageM3, corr, heat, rg, { key: 'none', voucher: false }, season);
      regionTable.push({
        key: rg.key, label: rg.label, company: rg.company, rate: rg.rate, cookRate: rg.cookRate != null ? rg.cookRate : null,
        base: rg.base, total: rb.total, gasCharge: rb.gasCharge, isCurrent: rg.key === region.key
      });
    }
    var saveDefs = [
      { key: 'temp', pct: Math.min(50, tempDown * HEATING_GAS.tempCutPct), label: '보일러 ' + tempDown + '℃ 낮추기 (' + Math.min(50, tempDown * HEATING_GAS.tempCutPct) + '%)' },
      { key: 'cut10', pct: 10, label: '사용량 10% 줄이기' },
      { key: 'cut20', pct: 20, label: '사용량 20% 줄이기' }
    ];
    var saveTable = [];
    for (i = 0; i < saveDefs.length; i++) {
      var sd = saveDefs[i];
      var afterUsage = usageM3 * (1 - sd.pct / 100);
      var sb = hgBillOf(afterUsage, corr, heat, region, discount, season);
      var saving = valid ? Math.max(0, bill.total - sb.total) : 0;
      saveTable.push({
        key: sd.key, label: sd.label, pct: sd.pct, afterTotal: sb.total, afterUsage: afterUsage,
        saving: saving, winterSaving: saving * HEATING_GAS.winterMonths
      });
    }
    return {
      valid: valid, mode: mode, usageM3: usageM3, corr: corr, heat: heat, season: season,
      region: region.key, regionLabel: region.label, regionCompany: region.company,
      rate: region.rate, cookRate: region.cookRate != null ? region.cookRate : null, base: region.base,
      mj: valid ? bill.mj : 0, gasCharge: valid ? bill.gasCharge : 0, discountKey: bill.discountKey, discountLabel: bill.discountLabel,
      discountLimit: bill.discountLimit, discountAmt: valid ? bill.discountAmt : 0, discountApplied: valid && bill.discountApplied,
      voucherApplied: bill.voucherApplied, taxable: valid ? bill.taxable : 0, vat: valid ? bill.vat : 0, total: valid ? bill.total : 0,
      unitPerM3: valid ? bill.unitPerM3 : 0, tempDown: tempDown, tempCutPct: tempDown * HEATING_GAS.tempCutPct,
      verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings,
      usageTable: usageTable, regionTable: regionTable, saveTable: saveTable
    };
  }

  /* ---------- K-패스(모두의카드)·기후동행패스 교통비 비교 (kpass-compare.html) — 37차 ---------- */
  var K_PASS = {
    sourceDate: '2026-12-30',
    rateAsOf: '2026-12-01',
    minRides: 15, // 월 15회 이상 이용(가입 첫 달 예외)
    wideFare: 3000, // 1회 총 이용금액(환승 포함) 3,000원 이상 = 플러스형
    bikeNormal: 7000, // 따릉이 30일 정기권(2시간권) 정상가
    bikePass: 3000, // 기후동행패스 서울시민 할인가(2026-12-21 시행)
    offpeakAdd: 30, // 출퇴근 시차시간대 정률 +30%p (2026-12-31 이용분까지)
    offpeakFrom: '2026-04-01',
    offpeakTo: '2026-12-31',
    gyeonggiTeenFloor: 20000, // 경기도 청소년 교통비 지원 통합(2027-01-01): 환급액 월 2만 원 미만 시 차액 지원
    maxSpend: 2000000,
    maxFare: 20000,
    maxRides: 600,
    spendGrid: [20000, 40000, 60000, 80000, 100000, 130000, 160000, 200000],
    // 정액형 기준금액(원/월, [일반형, 플러스형]) — 모두의카드 안내문 2026-10 이용분부터(반값 종료)
    thresholds: {
      metro: { gen: [62000, 100000], mid: [55000, 90000], high: [45000, 80000] },
      woo: { gen: [50000, 90000], mid: [45000, 80000], high: [35000, 70000] },
      local: { gen: [55000, 95000], mid: [50000, 85000], high: [40000, 75000] }
    },
    // 정률형(기본형) 환급률 — 모두의카드 안내문 2026-12. 청소년(13~18)은 2026-12-01 가입·20%, 2027년 유형 신설(30%)은 방침.
    types: [
      { key: 'general', label: '일반 국민', rate: 20, tier: 'gen' },
      { key: 'teen', label: '청소년 (만 13~18세)', rate: 20, tier: 'gen' },
      { key: 'youth', label: '청년 (만 19~34세)', rate: 30, tier: 'mid' },
      { key: 'youth39', label: '청년 확대 (만 35~39세)', rate: 30, tier: 'mid', localOnly: true },
      { key: 'senior', label: '어르신 (만 65세 이상)', rate: 30, tier: 'mid' },
      { key: 'multi2', label: '다자녀 2자녀 부모', rate: 30, tier: 'mid' },
      { key: 'multi3', label: '다자녀 3자녀 이상 부모', rate: 50, tier: 'high' },
      { key: 'low', label: '저소득 (기초생활수급자·차상위)', rate: 53.3, tier: 'high' }
    ],
    regions: [
      { key: 'seoul', label: '서울', pass: '기후동행패스', area: 'metro', localYouth: true, group: 'seoul' },
      { key: 'gyeonggi', label: '경기 (29개 시군)', pass: 'The 경기패스', area: 'metro', localYouth: true, group: 'gyeonggi' },
      { key: 'gyeonggi-woo', label: '경기 가평·연천', pass: 'The 경기패스', area: 'woo', localYouth: true, group: 'gyeonggi' },
      { key: 'incheon', label: '인천 (8개 구)', pass: '인천 i-패스', area: 'metro', localYouth: true, group: 'incheon' },
      { key: 'incheon-woo', label: '인천 강화·옹진', pass: '인천 i-패스', area: 'woo', localYouth: true, group: 'incheon' },
      { key: 'etc', label: '그 밖의 지방', pass: '모두의카드', area: 'local', localYouth: false, group: 'etc' }
    ],
    presets: [
      { key: 'seoul44', label: '서울 출퇴근 왕복 44회', region: 'seoul', type: 'general', mode: 'rides', fare: 1550, rides: 44, wide: false, bike: false, offpeak: false },
      { key: 'youth60', label: '대학생·청년 60회', region: 'seoul', type: 'youth', mode: 'rides', fare: 1550, rides: 60, wide: false, bike: false, offpeak: false },
      { key: 'gyeonggiwide', label: '경기 광역버스 출퇴근', region: 'gyeonggi', type: 'general', mode: 'rides', fare: 3000, rides: 44, wide: true, bike: false, offpeak: false },
      { key: 'out20', label: '가끔 외출 20회', region: 'seoul', type: 'general', mode: 'rides', fare: 1500, rides: 20, wide: false, bike: false, offpeak: false }
    ],
    shortTerm: [
      { key: '1', label: '1일권', price: 5000 },
      { key: '2', label: '2일권', price: 8000 },
      { key: '3', label: '3일권', price: 10000 },
      { key: '5', label: '5일권', price: 15000 },
      { key: '7', label: '7일권', price: 20000 }
    ]
  };

  function kpTypeOf(key) {
    var list = K_PASS.types, i;
    for (i = 0; i < list.length; i++) { if (list[i].key === key) return list[i]; }
    return list[0];
  }

  function kpRegionOf(key) {
    var list = K_PASS.regions, i;
    for (i = 0; i < list.length; i++) { if (list[i].key === key) return list[i]; }
    return list[0];
  }

  function kpEffTypeOf(type, localOk) {
    if (type.localOnly && !localOk) return { rate: 20, tier: 'gen' };
    return { rate: type.rate, tier: type.tier };
  }

  function kpBreakEvenOf(threshold, rateEff) {
    if (!(threshold > 0) || !(rateEff < 100)) return 0;
    return Math.ceil(threshold * 100 / (100 - rateEff) - 1e-9);
  }

  function kpOptionOf(spend, eligible, wide, offpeak, rate, tier, area, bikeCost) {
    var rateEff = Math.round((rate + (offpeak ? K_PASS.offpeakAdd : 0)) * 10) / 10;
    var rateRefund = Math.round(spend * rateEff / 100);
    var tbl = K_PASS.thresholds[area] || K_PASS.thresholds.metro;
    var pair = tbl[tier] || tbl.gen;
    var threshold = wide ? pair[1] : pair[0];
    var flatRefund = Math.max(0, spend - threshold);
    var refund = eligible ? Math.min(spend, Math.max(rateRefund, flatRefund)) : 0;
    var method = !eligible ? 'none' : (flatRefund > rateRefund ? 'flat' : 'rate');
    var net = spend - refund;
    var cost = bikeCost || 0;
    return {
      rateEff: rateEff, rateRefund: rateRefund, threshold: threshold, flatRefund: flatRefund,
      refund: refund, method: method, net: net, bikeCost: cost, total: net + cost,
      breakEven: kpBreakEvenOf(threshold, rateEff)
    };
  }

  function kpassCalc(input) {
    input = input || {};
    var region = kpRegionOf(input.region);
    var type = kpTypeOf(input.type);
    var mode = input.mode === 'amount' ? 'amount' : 'rides';
    var fareRaw = nonNeg(input.fare);
    var fare = Math.min(K_PASS.maxFare, fareRaw);
    var ridesRaw = Math.round(nonNeg(input.rides));
    var rides = Math.min(K_PASS.maxRides, ridesRaw);
    var amountRaw = nonNeg(input.amount);
    var amount = Math.min(K_PASS.maxSpend, amountRaw);
    var spend = mode === 'amount' ? amount : Math.min(K_PASS.maxSpend, fare * rides);
    var wide = !!input.wide, bike = !!input.bike, offpeak = !!input.offpeak;
    var ridesN = mode === 'amount' ? 0 : rides;
    var valid = spend > 0;
    var eligible = mode === 'amount' ? spend > 0 : rides >= K_PASS.minRides;
    var bikeOn = bike ? K_PASS.bikeNormal : 0;
    var effN = kpEffTypeOf(type, region.localYouth);
    var effL = kpEffTypeOf(type, true);

    var warnings = [];
    if (!valid) warnings.push('월 교통비(또는 1회 평균 요금×월 횟수)를 입력하세요.');
    if (valid && !eligible) warnings.push('월 15회 미만이면 모두의카드·기후동행패스·The 경기패스·인천 i-패스 환급을 받을 수 없습니다(가입 첫 달만 15회 미만도 지급).');
    if (mode === 'amount' && valid && spend < 23250) warnings.push('월 교통비가 23,250원(지하철 기본요금 1,550원×15회) 미만이면 15회 조건에 못 미칠 수 있습니다. 1회 요금×월 횟수로 입력하면 정확히 확인됩니다.');
    if (mode === 'rides' && fareRaw > K_PASS.maxFare) warnings.push('1회 평균 요금은 최대 20,000원까지 계산합니다.');
    if (mode === 'rides' && ridesRaw > K_PASS.maxRides) warnings.push('월 이용 횟수는 최대 600회까지 계산합니다.');
    if (mode === 'amount' && amountRaw > K_PASS.maxSpend) warnings.push('월 교통비는 최대 200만 원까지 계산합니다.');
    if (type.key === 'youth39' && !region.localYouth) warnings.push('만 35~39세 청년 확대(30%)는 서울·경기·인천만 적용됩니다. 그 밖의 지방은 일반(20%)으로 계산했습니다.');
    if (wide) warnings.push('광역버스·GTX·신분당선(1회 3,000원 이상)을 포함하면 정액형 플러스형 기준금액(수도권 일반 10만·청년·2자녀·어르신 9만·3자녀 이상·저소득 8만 원)으로 계산합니다. 기후동행카드 단기권(관광용)에는 신분당선·GTX·광역버스가 포함되지 않습니다.');
    if (offpeak) warnings.push('출퇴근 시차시간대(+30%p)는 2026-12-31 이용분까지 확정입니다. 2027년은 상시화 방침만 발표돼 세부 시간대·가산율은 공고 전입니다.');
    if (bike && region.group === 'seoul') warnings.push('따릉이 30일 정기권 3,000원(정상 7,000원, 월 4,000원 절약)은 기후동행패스 서울시민 한정이며 다음 달부터 월 15회 이상 이용 시 적용됩니다(2026-12-21 시행, 첫 구매 달은 횟수 무관).');
    if (bike && region.group !== 'seoul') warnings.push('따릉이 정기권 할인(3,000원)은 서울 기후동행패스 이용자만 받을 수 있어 일반 정기권 7,000원으로 계산했습니다.');
    if (type.key === 'teen' && region.group === 'gyeonggi') warnings.push('경기도는 2027-01-01부터 청소년 대중교통비 지원을 The 경기패스로 통합해 환급액이 월 2만 원에 못 미치면 차액을 추가 지원합니다(경기도 2026-12-27 발표). 2027년 1월 이용분 기준으로 반영했습니다.');
    if (type.key === 'teen' && region.group !== 'gyeonggi') warnings.push('청소년 유형(기본형 30%)은 2027년 경제정책방향(2026-12-22)에 담긴 방침으로 세부 기준은 공고 전입니다. 지금(2026년 12월)은 일반과 같은 20%로 계산합니다.');

    var options = [];
    options.push({
      key: 'base', label: '일반 결제', sub: '교통카드 그대로', applicable: true, isBest: false,
      rate: 0, rateEff: 0, tier: '', threshold: 0, rateRefund: 0, flatRefund: 0, refund: 0,
      method: 'none', methodLabel: '—', net: spend, bikeCost: bikeOn, bikeSaving: 0,
      total: spend + bikeOn, annualSaving: 0, breakEven: 0
    });

    var kp = kpOptionOf(spend, eligible, wide, offpeak, effN.rate, effN.tier, region.area, bikeOn);
    options.push({ key: 'kpass', label: 'K-패스(모두의카드)', sub: '전국 공통', applicable: true,
      rate: effN.rate, rateEff: kp.rateEff, tier: effN.tier, threshold: kp.threshold, rateRefund: kp.rateRefund,
      flatRefund: kp.flatRefund, refund: kp.refund, method: kp.method, methodLabel: '', net: kp.net,
      bikeCost: kp.bikeCost, bikeSaving: 0, total: kp.total, annualSaving: kp.refund * 12, breakEven: kp.breakEven });

    var seoulApp = region.group === 'seoul';
    var seoulBike = bike ? ((seoulApp && eligible) ? K_PASS.bikePass : K_PASS.bikeNormal) : 0;
    var so = kpOptionOf(spend, eligible, wide, offpeak, effL.rate, effL.tier, 'metro', seoulBike);
    var seoulSaving = ((so.refund || 0) + ((bike && seoulApp) ? (K_PASS.bikeNormal - seoulBike) : 0));
    options.push({ key: 'seoul', label: '기후동행패스', sub: '서울 거주', applicable: seoulApp,
      rate: effL.rate, rateEff: so.rateEff, tier: effL.tier, threshold: so.threshold, rateRefund: so.rateRefund,
      flatRefund: so.flatRefund, refund: so.refund, method: so.method, methodLabel: '', net: so.net,
      bikeCost: so.bikeCost, bikeSaving: (bike && seoulApp) ? (K_PASS.bikeNormal - seoulBike) : 0,
      total: so.total, annualSaving: seoulSaving * 12, breakEven: so.breakEven });

    var gyApp = region.group === 'gyeonggi';
    var gyArea = region.key === 'gyeonggi-woo' ? 'woo' : 'metro';
    var go = kpOptionOf(spend, eligible, wide, offpeak, effL.rate, effL.tier, gyArea, bikeOn);
    var gyRefund = go.refund;
    if (type.key === 'teen' && gyApp && eligible) gyRefund = Math.max(gyRefund, Math.min(spend, K_PASS.gyeonggiTeenFloor));
    var gyNet = spend - gyRefund;
    options.push({ key: 'gyeonggi', label: 'The 경기패스', sub: '경기 거주', applicable: gyApp,
      rate: effL.rate, rateEff: go.rateEff, tier: effL.tier, threshold: go.threshold, rateRefund: go.rateRefund,
      flatRefund: go.flatRefund, refund: gyRefund, method: go.method, methodLabel: '', net: gyNet,
      bikeCost: bikeOn, bikeSaving: 0, total: gyNet + bikeOn, annualSaving: gyRefund * 12, breakEven: go.breakEven });

    var icApp = region.group === 'incheon';
    var icArea = region.key === 'incheon-woo' ? 'woo' : 'metro';
    var io = kpOptionOf(spend, eligible, wide, offpeak, effL.rate, effL.tier, icArea, bikeOn);
    options.push({ key: 'incheon', label: '인천 i-패스', sub: '인천 거주', applicable: icApp,
      rate: effL.rate, rateEff: io.rateEff, tier: effL.tier, threshold: io.threshold, rateRefund: io.rateRefund,
      flatRefund: io.flatRefund, refund: io.refund, method: io.method, methodLabel: '', net: io.net,
      bikeCost: io.bikeCost, bikeSaving: 0, total: io.total, annualSaving: io.refund * 12, breakEven: io.breakEven });

    var i, o;
    for (i = 0; i < options.length; i++) {
      o = options[i];
      if (o.key === 'base') { o.methodLabel = '—'; continue; }
      if (!eligible) o.methodLabel = '환급 없음';
      else if (o.method === 'flat') o.methodLabel = wide ? '정액형 플러스형' : '정액형 일반형';
      else o.methodLabel = offpeak ? '정률형 (+30%p)' : '정률형';
    }

    // 최적 제도: 적용 가능한 제도 중 월 총 부담 최소. 동률이면 지역 패스(서울·경기·인천) 우선.
    var order = [];
    if (seoulApp) order.push(2);
    if (gyApp) order.push(3);
    if (icApp) order.push(4);
    order.push(1);
    var bestIdx = 1;
    if (!eligible || !valid) {
      bestIdx = 0;
    } else {
      bestIdx = order[0];
      for (i = 1; i < order.length; i++) {
        if (options[order[i]].total < options[bestIdx].total) bestIdx = order[i];
      }
    }
    for (i = 0; i < options.length; i++) options[i].isBest = (i === bestIdx);
    var best = options[bestIdx];

    var verdictKey = 'warn', verdictLabel = '교통비를 입력하세요';
    if (valid && !eligible) { verdictKey = 'warn'; verdictLabel = '월 15회 미만 — 환급 없음'; }
    else if (valid) { verdictKey = 'safe'; verdictLabel = best.label + ' 유리'; }

    // 유형별 표 — 현재 지역의 적용 제도 기준
    var typeDefs = [], curArea = region.area, localOk = region.localYouth;
    if (region.group === 'seoul') { curArea = 'metro'; localOk = true; }
    if (region.group === 'gyeonggi') { curArea = region.key === 'gyeonggi-woo' ? 'woo' : 'metro'; localOk = true; }
    if (region.group === 'incheon') { curArea = region.key === 'incheon-woo' ? 'woo' : 'metro'; localOk = true; }
    var typeTable = [];
    for (i = 0; i < K_PASS.types.length; i++) {
      var tt = K_PASS.types[i];
      var te = kpEffTypeOf(tt, localOk);
      var to = kpOptionOf(spend, eligible, wide, offpeak, te.rate, te.tier, curArea, 0);
      typeTable.push({
        key: tt.key, label: tt.label, rate: te.rate, rateEff: to.rateEff, tier: te.tier,
        threshold: to.threshold, refund: to.refund, net: to.net, breakEven: to.breakEven,
        isCurrent: tt.key === type.key
      });
    }

    // 지역별 표 — 같은 교통비·유형이면 각 지역 패스에서 얼마 돌려받나
    var regionTable = [];
    for (i = 0; i < K_PASS.regions.length; i++) {
      var rg = K_PASS.regions[i];
      var re = kpEffTypeOf(type, rg.localYouth);
      var ro = kpOptionOf(spend, eligible, wide, offpeak, re.rate, re.tier, rg.area, 0);
      var rRefund = ro.refund;
      if (type.key === 'teen' && rg.group === 'gyeonggi' && eligible) rRefund = Math.max(rRefund, Math.min(spend, K_PASS.gyeonggiTeenFloor));
      regionTable.push({
        key: rg.key, label: rg.label, pass: rg.pass, area: rg.area, rate: re.rate, rateEff: ro.rateEff,
        threshold: ro.threshold, refund: rRefund, net: spend - rRefund, breakEven: ro.breakEven,
        isCurrent: rg.key === region.key
      });
    }

    // 월 교통비별 표 — 현재 적용 제도(최적)의 정률형 vs 정액형
    var spendTable = [], nearest = -1, nearestGap = Infinity;
    for (i = 0; i < K_PASS.spendGrid.length; i++) {
      var gap = Math.abs(K_PASS.spendGrid[i] - spend);
      if (gap < nearestGap) { nearestGap = gap; nearest = i; }
    }
    var bestRate = best.rate || 0, bestTier = best.tier || 'gen';
    var bestArea = curArea;
    if (best.key === 'kpass') bestArea = region.area;
    if (best.key === 'seoul') bestArea = 'metro';
    for (i = 0; i < K_PASS.spendGrid.length; i++) {
      var sv = K_PASS.spendGrid[i];
      var sElig = eligible;
      var sb = kpOptionOf(sv, sElig, wide, offpeak, bestRate, bestTier, bestArea, 0);
      spendTable.push({
        spend: sv, rateRefund: sb.rateRefund, flatRefund: sb.flatRefund, refund: sb.refund, net: sb.net,
        method: sb.method, threshold: sb.threshold, breakEven: sb.breakEven, isCurrent: valid && i === nearest
      });
    }

    return {
      valid: valid, mode: mode, region: region.key, regionLabel: region.label, regionPass: region.pass,
      area: region.area, group: region.group, type: type.key, typeLabel: type.label,
      rate: (eligible && valid) ? (best.rate || 0) : effN.rate,
      rateEff: (eligible && valid) ? (best.rateEff || 0) : Math.round((effN.rate + (offpeak ? K_PASS.offpeakAdd : 0)) * 10) / 10,
      tier: (eligible && valid) ? (best.tier || '') : effN.tier, localYouth: region.localYouth,
      spend: spend, fare: fare, rides: ridesN, ridesRaw: ridesRaw, amount: amount,
      eligible: eligible, wide: wide, bike: bike, offpeak: offpeak,
      rateRefund: best.rateRefund || 0, flatRefund: best.flatRefund || 0, threshold: best.threshold || 0,
      refund: best.refund || 0, net: best.net || 0, bikeCost: best.bikeCost || 0, bikeSaving: best.bikeSaving || 0,
      total: best.total || 0, annualSaving: best.annualSaving || 0, breakEven: best.breakEven || 0,
      bestKey: best.key, bestLabel: best.label, bestSub: best.sub, methodLabel: best.methodLabel || '—', method: best.method || 'none',
      verdictKey: verdictKey, verdictLabel: verdictLabel,
      options: options, typeTable: typeTable, regionTable: regionTable, spendTable: spendTable,
      warnings: warnings
    };
  }


  /* ---------- 가정용 상·하수도요금·물이용부담금 (water-bill.html) — 38차 ---------- */
  var WATER_BILL = {
    sourceDate: '2026-12-30',
    rateAsOf: '2026-12',
    maxUsage: 2000, // 고지 기간 사용량(㎥) 상한
    usageGrid: [5, 8, 10, 16, 20, 28, 30, 40, 50],
    // 프리셋 4종: 1인 원룸 8㎥ · 2인 신혼 16㎥ · 4인 가정 28㎥ · 격월 고지 50㎥(2개월)
    presets: [
      { key: 'solo', label: '1인 원룸', people: 1, usage: 8, months: 1 },
      { key: 'newlywed', label: '2인 신혼', people: 2, usage: 16, months: 1 },
      { key: 'family4', label: '4인 가정', people: 4, usage: 28, months: 1 },
      { key: 'bimonthly', label: '격월 고지 50㎥', people: 4, usage: 50, months: 2 }
    ],
    // 2026년 12월 기준 가정용 요율(원/㎥)·구경별 월 기본요금(원). base: 최소 구경·20·25·32mm.
    // sewerTiers: 사용량 누진 하수도 [{ upTo: 구간 상한(㎥), rate: 원/㎥ }] — null이면 단일가 region.sewer.
    regions: [
      { key: 'seoul', label: '서울', operator: '서울아리수본부', minSize: '15mm', billingMonths: 2,
        water: 580, sewer: 480, fee: 170, feeBasis: '한강수계',
        base: { min: 1080, '20': 3000, '25': 5200, '32': 9400 },
        sewerTiers: null,
        basicRule: '수급권자 월 10㎥', multiRule: '만 18세 이하 자녀 2명 이상 하수도 30%(2026년 3월 납기분~)',
        multi: { type: 'sewerPct', minKids: 2, pct2: 30, pct3: 30 },
        asOf: '상수도 2023-01-01 · 하수도 2026-01-01', source: '아리수 요금고객센터 요금업종별요율표·요금감면제도, 서울시 물가정보' },
      { key: 'incheon', label: '인천', operator: '인천광역시 상수도사업본부', minSize: '15mm', billingMonths: 1,
        water: 620, sewer: 0, fee: 170, feeBasis: '한강수계',
        base: { min: 990, '20': 2400, '25': 3900, '32': 6900 },
        sewerTiers: [{ upTo: 10, rate: 410 }, { upTo: 20, rate: 670 }, { upTo: Infinity, rate: 1030 }],
        basicRule: '월 10㎥(12,000원)', multiRule: '하수도 2자녀 10%·3자녀 이상 20%',
        multi: { type: 'sewerPct', minKids: 2, pct2: 10, pct3: 20 },
        asOf: '상수도 2025-02 · 하수도 2023-09', source: '인천광역시 상수도요금 안내·인천상수도사업본부 요금표' },
      { key: 'busan', label: '부산', operator: '부산광역시 상수도사업본부', minSize: '15mm', billingMonths: 2,
        water: 920, sewer: 0, fee: 149.8, feeBasis: '낙동강수계(생활용수 부과계수 0.881)',
        base: { min: 1200, '20': 2200, '25': 3400, '32': 5400 },
        sewerTiers: [{ upTo: 10, rate: 580 }, { upTo: 20, rate: 750 }, { upTo: 30, rate: 790 }, { upTo: Infinity, rate: 1110 }],
        basicRule: '월 10㎥(16,490원)', multiRule: '만 18세 미만 자녀 3명 이상 월 10㎥(16,490원)',
        multi: { type: 'volume', minKids: 3, volume: 10 },
        asOf: '상수도·하수도 2026-02 납기분 · 물이용부담금 2026년', source: '부산광역시 상수도사업본부 수도요금 산정표·감면 안내' },
      { key: 'daegu', label: '대구', operator: '대구광역시 상수도사업본부', minSize: '13mm', billingMonths: 2,
        water: 690, sewer: 540, fee: 159.6, feeBasis: '낙동강수계(부과계수 0.939)',
        base: { min: 1150, '20': 2400, '25': 2800, '32': 3800 },
        sewerTiers: null,
        basicRule: '생계·의료급여 월 10㎥', multiRule: '3자녀 이상 월 3,000원',
        multi: { type: 'fixed', minKids: 3, amount: 3000 },
        asOf: '상수도 2024년 이후 · 하수도 2026-09 고지분 · 물이용부담금 2026-03 고지분', source: '대구광역시 상수도사업본부 업종별/구경별 요금표(군위군 제외)' },
      { key: 'gwangju', label: '광주', operator: '전남광주통합특별시 상수도사업본부', minSize: '13mm', billingMonths: 1,
        water: 700, sewer: 510, fee: 169.66, feeBasis: '영산강·섬진강수계',
        base: { min: 1000, '20': 2000, '25': 3000, '32': 6000 },
        sewerTiers: null,
        basicRule: '의료급여 1종 수급자 월 10㎥', multiRule: '없음',
        multi: null,
        asOf: '상수도·하수도 2026-12 납기분 · 물이용부담금 2026-03 납기분', source: '전남광주통합특별시 상수도사업본부 요율표·상·하수도요금 인상 안내문(2026-12)' },
      { key: 'daejeon', label: '대전', operator: '대전광역시 상수도사업본부', minSize: '15mm', billingMonths: 1,
        water: 610, sewer: 530, fee: 170, feeBasis: '금강수계',
        base: { min: 860, '20': 2420, '25': 3890, '32': 7540 },
        sewerTiers: null,
        basicRule: '생계·의료급여 월 10㎥(13,100원)', multiRule: '상수도 사용요금 2자녀 10%·3자녀 이상 30%',
        multi: { type: 'waterPct', minKids: 2, pct2: 10, pct3: 30 },
        asOf: '상수도·하수도 2025년 이후', source: '대전광역시 상수도사업본부 업종별/구경별요금표·감면/할인안내' },
      { key: 'ulsan', label: '울산', operator: '울산광역시 상수도사업본부', minSize: '13mm', billingMonths: 1,
        water: 960, sewer: 0, fee: 55.3, feeBasis: '낙동강수계(울산 부과계수)',
        base: { min: 850, '20': 2300, '25': 3800, '32': 6800 },
        sewerTiers: [{ upTo: 20, rate: 650 }, { upTo: 30, rate: 920 }, { upTo: Infinity, rate: 1890 }],
        basicRule: '월 10㎥(16,650원)', multiRule: '3(손)자녀 이상 월 15㎥(24,970원)',
        multi: { type: 'volume', minKids: 3, volume: 15 },
        asOf: '상수도 2025-06 검침분 · 하수도 2026년 · 물이용부담금 2026-03', source: '울산광역시 상수도사업본부 수도요금 안내·계산방법, 울산광역시 수도급수 조례(2026-04-09)' },
      { key: 'suwon', label: '경기 수원', operator: '수원시 상수도사업소', minSize: '15mm', billingMonths: 1,
        water: 590, sewer: 427, fee: 170, feeBasis: '한강수계(경기도)',
        base: { min: 1220, '20': 3140, '25': 5400, '32': 9820 },
        sewerTiers: null,
        basicRule: '생계·의료급여 월 10㎥', multiRule: '18세 미만 자녀 3명 이상 월 10㎥',
        multi: { type: 'volume', minKids: 3, volume: 10 },
        asOf: '상수도 2026-08 고지분 · 하수도 2026-09 · 물이용부담금 한강수계', source: '수원시 수도급수 조례 별표 2(2026-08~), 수원시 지방공공요금 현황(2026-09-01)' },
      { key: 'custom', label: '직접 입력', operator: '고지서 기준', minSize: '15mm', billingMonths: 1,
        water: null, sewer: null, fee: null, feeBasis: '직접 입력',
        base: { min: 1080, '20': 1080, '25': 1080, '32': 1080 },
        sewerTiers: null, basicRule: '', multiRule: '', multi: null, asOf: '', source: '' }
    ],
    // 4대강 수계 물이용부담금 부과율(2019-07-31 고시, 1톤당 170원)과 지역별 고지 단가
    feeBasisTable: [
      { key: 'han', label: '한강수계', rate: 170, note: '서울·인천·경기(수원) ㎥당 170원' },
      { key: 'nak', label: '낙동강수계', rate: 170, note: '부산 149.8(0.881)·대구 159.6(0.939)·울산 55.3 — 지자체 부과계수 적용' },
      { key: 'geum', label: '금강수계', rate: 170, note: '대전 ㎥당 170원' },
      { key: 'yeong', label: '영산강·섬진강수계', rate: 170, note: '광주 169.66원' }
    ]
  };

  function wbRegionOf(key, custom) {
    var list = WATER_BILL.regions, found = null, i;
    for (i = 0; i < list.length; i++) { if (list[i].key === key) { found = list[i]; break; } }
    if (!found) found = list[0];
    if (found.key !== 'custom') return found;
    var c = custom || {};
    var water = nonNeg(c.water); if (water <= 0) water = 580; if (water > 5000) water = 5000;
    var sewer = nonNeg(c.sewer); if (sewer > 5000) sewer = 5000;
    var fee = nonNeg(c.fee); if (fee > 1000) fee = 1000;
    var rawBase = String(c.base == null ? '' : c.base).replace(/[^0-9.]/g, '');
    var base = rawBase === '' ? 1080 : nonNeg(c.base); if (base > 1000000) base = 1000000;
    return { key: 'custom', label: '직접 입력', operator: '고지서 기준', minSize: '15mm', billingMonths: 1,
      water: Math.round(water * 100) / 100, sewer: Math.round(sewer * 100) / 100, fee: Math.round(fee * 100) / 100,
      feeBasis: '직접 입력', base: { min: Math.round(base), '20': Math.round(base), '25': Math.round(base), '32': Math.round(base) },
      sewerTiers: null, basicRule: '', multiRule: '', multi: null, asOf: '', source: '' };
  }

  function wbSewerOf(usage, region) {
    if (!region.sewerTiers) return Math.round(usage * region.sewer);
    var out = 0, prev = 0, i, t, qty;
    for (i = 0; i < region.sewerTiers.length; i++) {
      t = region.sewerTiers[i];
      qty = Math.max(0, Math.min(usage, t.upTo) - prev);
      out += qty * t.rate;
      prev = t.upTo;
    }
    return Math.round(out);
  }

  // 사용량 v에 대한 상수도 사용요금 + 하수도 + 물이용부담금 합계(기본요금 제외) — 감면액 산정용
  function wbUsageChargeOf(v, region) {
    return Math.round(v * region.water) + wbSewerOf(v, region) + floorTo(v * region.fee, 10);
  }

  function wbDiscountOf(usage, region, key, kids, waterUse, sewer, fee) {
    var none = { key: 'none', label: '해당 없음', amount: 0 };
    if (key !== 'basic' && key !== 'multi') return none;
    if (usage <= 0) return { key: key, label: key === 'basic' ? '기초생활수급자 월 10㎥ 감면' : '다자녀 감면', amount: 0 };
    if (key === 'basic') {
      var v = Math.min(10, usage);
      var amt = Math.min(wbUsageChargeOf(v, region), waterUse + sewer + fee);
      return { key: 'basic', label: '기초생활수급자 월 10㎥ 감면', amount: Math.round(amt) };
    }
    var m = region.multi;
    if (!m) return { key: 'multi', label: '다자녀 감면 없음', amount: 0 };
    var three = (kids === '3' || kids === '3plus');
    var minKids = m.minKids || 2;
    if (!three && minKids >= 3) return { key: 'multi', label: '3자녀 이상만 해당', amount: 0 };
    if (m.type === 'sewerPct') {
      var sp = (three && m.pct3 != null) ? m.pct3 : (m.pct2 != null ? m.pct2 : m.pct);
      return { key: 'multi', label: '다자녀 하수도 ' + sp + '% 감면', amount: Math.round(Math.min(sewer, sewer * sp / 100)) };
    }
    if (m.type === 'waterPct') {
      var wp = (three && m.pct3 != null) ? m.pct3 : (m.pct2 != null ? m.pct2 : m.pct);
      return { key: 'multi', label: '다자녀 상수도 ' + wp + '% 감면', amount: Math.round(Math.min(waterUse, waterUse * wp / 100)) };
    }
    if (m.type === 'fixed') {
      return { key: 'multi', label: '다자녀 월 ' + comma(m.amount) + '원 감면', amount: Math.round(Math.min(m.amount, waterUse + sewer + fee)) };
    }
    var vol = Math.min(m.volume, usage);
    var vamt = Math.min(wbUsageChargeOf(vol, region), waterUse + sewer + fee);
    return { key: 'multi', label: '다자녀 월 ' + m.volume + '㎥ 감면', amount: Math.round(vamt) };
  }

  function wbBillOf(usage, region, sizeKey, discountKey, kids) {
    var u = Math.max(0, usage);
    var waterUse = Math.round(u * region.water);
    var sewer = wbSewerOf(u, region);
    var fee = floorTo(u * region.fee, 10);
    var bk = (sizeKey === '20' || sizeKey === '25' || sizeKey === '32') ? sizeKey : 'min';
    var base = region.base[bk] != null ? region.base[bk] : region.base.min;
    var dk = discountKey === 'basic' || discountKey === 'multi' ? discountKey : 'none';
    var disc = wbDiscountOf(u, region, dk, kids, waterUse, sewer, fee);
    var total = Math.max(0, waterUse + base + sewer + fee - disc.amount);
    return {
      usage: u, waterUse: waterUse, base: base, sewer: sewer, fee: fee,
      discountKey: disc.key, discountLabel: disc.label, discountAmt: Math.round(disc.amount),
      discountApplied: disc.amount > 0, total: total,
      unitPerM3: u > 0 ? Math.round(total / u * 10) / 10 : 0
    };
  }

  function waterBillCalc(input) {
    input = input || {};
    var region = wbRegionOf(input.region, { water: input.customWater, sewer: input.customSewer, fee: input.customFee, base: input.customBase });
    var mode = input.mode === 'meter' ? 'meter' : 'usage';
    var months = (String(input.period) === '2' || input.period === 2) ? 2 : 1;
    var usageRaw = mode === 'meter' ? Math.max(0, nonNeg(input.cur) - nonNeg(input.prev)) : nonNeg(input.usage);
    var usageTotal = Math.min(usageRaw, WATER_BILL.maxUsage);
    var monthlyAvg = Math.floor(usageTotal / months * 100) / 100;
    var people = Math.round(toNum(input.people, 1)); if (people < 1) people = 1; if (people > 9) people = 9;
    var sizeKey = (input.size === '20' || input.size === '25' || input.size === '32') ? input.size : 'min';
    var kids = (input.kids === '3' || input.kids === '3plus') ? '3' : '2';
    var valid = usageTotal > 0;
    var bill = wbBillOf(monthlyAvg, region, sizeKey, input.discount || 'none', kids);
    var warnings = [];
    if (!valid) warnings.push('사용량(㎥)을 1㎥ 이상 입력하세요.');
    if (usageRaw > WATER_BILL.maxUsage) warnings.push('사용량은 최대 ' + comma(WATER_BILL.maxUsage) + '㎥까지 계산합니다.');
    if (region.key === 'custom') warnings.push('직접 입력한 단가·기본요금으로 계산한 참고값입니다. 고지서의 가정용 단가(원/㎥)를 넣었는지 확인하세요.');
    if (valid && months === 2) warnings.push('2개월 고지서 사용량을 2로 나눈 월평균 ' + monthlyAvg + '㎥에 1개월 요율표를 적용한 뒤 2개월분으로 되돌렸습니다(기본요금도 2개월분).');
    if (bill.discountKey === 'multi') {
      if (!region.multi) warnings.push('광주는 다자녀 수도요금 감면이 없어 감면액을 0원으로 계산했습니다.');
      else if ((region.multi.minKids || 2) >= 3 && kids !== '3') warnings.push('이 지역 다자녀 감면은 만 18세 이하 자녀 3명 이상부터입니다. 2자녀 가구는 감면 대상이 아닙니다.');
    }
    if (bill.discountKey === 'basic' && region.key === 'gwangju') warnings.push('광주 기초생활수급자 감면은 의료급여 1종 수급자만 해당합니다.');
    if (bill.discountKey === 'basic' && (region.key === 'daegu' || region.key === 'daejeon' || region.key === 'suwon')) warnings.push('이 지역 기초생활수급자 감면은 생계·의료급여 수급자가 대상입니다.');
    if (region.key === 'busan' && valid) warnings.push('부산 물이용부담금 149.8원/㎥는 원수 수질(BOD 3.0 이하) 기준입니다. 수질이 나빠지면 104.8·89.9·74.9원으로 낮아집니다.');
    var verdictKey = 'none', verdictLabel = '사용량을 입력하세요';
    if (valid) {
      if (bill.total <= 20000) { verdictKey = 'safe'; verdictLabel = '월 2만 원 이하'; }
      else if (bill.total <= 40000) { verdictKey = 'warn'; verdictLabel = '월 2만~4만 원'; }
      else { verdictKey = 'over'; verdictLabel = '월 4만 원 초과'; }
    }
    var usageTable = [], nearest = -1, nearestGap = Infinity, i;
    for (i = 0; i < WATER_BILL.usageGrid.length; i++) {
      var gap = Math.abs(WATER_BILL.usageGrid[i] - monthlyAvg);
      if (gap < nearestGap) { nearestGap = gap; nearest = i; }
    }
    for (i = 0; i < WATER_BILL.usageGrid.length; i++) {
      var gv = WATER_BILL.usageGrid[i];
      var gb = wbBillOf(gv, region, sizeKey, 'none', '2');
      usageTable.push({ usage: gv, waterUse: gb.waterUse, base: gb.base, sewer: gb.sewer, fee: gb.fee, total: gb.total, isCurrent: i === nearest });
    }
    var regionTable = [];
    for (i = 0; i < WATER_BILL.regions.length; i++) {
      var rg = WATER_BILL.regions[i];
      if (rg.key === 'custom') continue;
      var rb = wbBillOf(monthlyAvg, rg, 'min', 'none', '2');
      regionTable.push({
        key: rg.key, label: rg.label, operator: rg.operator, minSize: rg.minSize,
        water: rg.water, sewerMin: rg.sewerTiers ? rg.sewerTiers[0].rate : rg.sewer, fee: rg.fee,
        base: rb.base, total: rb.total, isCurrent: rg.key === region.key
      });
    }
    var presetTable = [];
    for (i = 0; i < WATER_BILL.presets.length; i++) {
      var ps = WATER_BILL.presets[i];
      var pm = Math.floor(ps.usage / ps.months * 100) / 100;
      var pb = wbBillOf(pm, region, sizeKey, 'none', '2');
      presetTable.push({
        key: ps.key, label: ps.label, people: ps.people, usage: ps.usage, months: ps.months,
        monthlyAvg: pm, monthlyTotal: pb.total, periodTotal: pb.total * ps.months
      });
    }
    var sewerTable = [];
    if (region.sewerTiers) {
      var prev = 0, q, tt;
      for (i = 0; i < region.sewerTiers.length; i++) {
        tt = region.sewerTiers[i];
        q = Math.max(0, Math.min(monthlyAvg, tt.upTo) - prev);
        sewerTable.push({ label: isFinite(tt.upTo) ? ((prev === 0 ? '0~' : prev + '~') + tt.upTo + '㎥') : (prev + '㎥ 초과'), qty: q, rate: tt.rate, amount: q * tt.rate });
        prev = tt.upTo;
      }
    } else {
      sewerTable.push({ label: '전 구간', qty: monthlyAvg, rate: region.sewer, amount: bill.sewer });
    }
    return {
      valid: valid, mode: mode, region: region.key, regionLabel: region.label, operator: region.operator,
      minSize: region.minSize, months: months, usageTotal: usageTotal, monthlyAvg: monthlyAvg,
      people: people, perPerson: people > 0 ? Math.round(monthlyAvg / people * 10) / 10 : 0,
      size: sizeKey, children: kids, water: region.water, sewerRate: region.sewer, feeRate: region.fee,
      feeBasis: region.feeBasis, asOf: region.asOf, source: region.source,
      base: bill.base, waterUse: bill.waterUse, sewer: bill.sewer, fee: bill.fee,
      discountKey: bill.discountKey, discountLabel: bill.discountLabel, discountAmt: bill.discountAmt,
      discountApplied: bill.discountApplied,
      monthlyTotal: bill.total, periodTotal: bill.total * months, annual: bill.total * 12,
      unitPerM3: bill.unitPerM3, verdictKey: verdictKey, verdictLabel: verdictLabel,
      warnings: warnings, usageTable: usageTable, regionTable: regionTable, presetTable: presetTable, sewerTable: sewerTable
    };
  }


  /* =========================================================
     39차 — 이사·퇴거 정산 & 장기수선충당금 반환 (moveout-settlement.html)
     ---------------------------------------------------------
     2026-12-30 확인 법령·기준:
     - 공동주택관리법 제30조 제1항: 관리주체는 장기수선충당금을 해당 주택의 소유자로부터 징수·적립
     - 공동주택관리법 시행령 제31조 제8항: 소유자는 사용자가 대신 납부한 경우 그 금액을 반환
     - 같은 조 제9항: 관리주체는 사용자가 납부 확인을 요구하면 지체 없이 확인서 발급
     - 집합건물법 제17조의2(수선적립금)·시행령 제5조의4 제4항: 점유자가 대신 납부하면 구분소유자가 지급
     - 민법 제379조 법정이율 연 5% · 상법 제54조 연 6% · 소송촉진법 제3조·대통령령 연 12%
     - 민법 제162조 제1항 소멸시효 10년
     ========================================================= */
  var MOVEOUT = {
    asOf: '2026-12-30',
    maxMonthly: 10000000,
    maxMonths: 1200,
    periodGrid: [12, 24, 36, 48, 60, 120],
    delayGrid: [7, 15, 30, 60, 90],
    rates: [
      { key: 'civil', label: '민법 제379조 연 5%', pct: 5, note: '민법 제379조 법정이율 — 약정·다른 법률이 없을 때' },
      { key: 'commercial', label: '상법 연 6%', pct: 6, note: '상법 제54조 상사법정이율 — 상행위로 인한 채무' },
      { key: 'litigation', label: '소송촉진법 연 12%', pct: 12, note: '소송촉진 등에 관한 특례법 제3조·대통령령(2019-06-01~) — 소장 송달 다음 날부터' }
    ],
    types: [
      { key: 'apartment', label: '공동주택(아파트·연립·다세대)', law: '공동주택관리법 제30조·시행령 제31조 제8항(소유자 반환)·제9항(납부확인서)' },
      { key: 'officetel', label: '오피스텔·상가(집합건물)', law: '집합건물법 제17조의2 수선적립금·시행령 제5조의4 제4항(점유자 대신 납부 시 구분소유자 지급)' },
      { key: 'house', label: '단독·다가구 주택', law: '공동주택관리법 장기수선충당금 제도 없음 — 임대차계약·특약 확인' }
    ],
    presets: [
      { key: 'apt2y', label: '아파트 2년 · 월 3.5만', type: 'apartment', months: 24, monthly: 35000, deposit: 200000000 },
      { key: 'apt4y', label: '아파트 4년 · 월 5만', type: 'apartment', months: 48, monthly: 50000, deposit: 300000000 },
      { key: 'officetel', label: '오피스텔 1년 · 월 2만', type: 'officetel', months: 12, monthly: 20000, deposit: 100000000 },
      { key: 'delay', label: '지연 반환 30일', type: 'apartment', months: 24, monthly: 35000, deposit: 100000000, agreed: '2026-11-30', paid: '2026-12-30', rate: 'civil' }
    ]
  };

  function moDaysInMonth(y, m) {
    if (m === 2) return ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 29 : 28;
    return (m === 4 || m === 6 || m === 9 || m === 11) ? 30 : 31;
  }

  function moDateOf(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v == null ? '' : v).trim());
    if (!m) return null;
    var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
    if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1) return null;
    if (d > moDaysInMonth(y, mo)) return null;
    return { y: y, m: mo, d: d };
  }

  function moDayNum(o) { return Math.round(Date.UTC(o.y, o.m - 1, o.d) / 86400000); }
  function moDaysBetween(a, b) { return moDayNum(b) - moDayNum(a); }

  /** 입주일~퇴거일 거주 기간 — 일수와 월할 개월 수(정수 개월 + 남은 일수 ÷ 그 달 일수) */
  function moMonthCalc(join, leave) {
    var a = moDateOf(join), b = moDateOf(leave);
    if (!a || !b) return { valid: false, days: 0, fullMonths: 0, remDays: 0, remMonthDays: 0, months: 0 };
    var days = moDaysBetween(a, b);
    if (days <= 0) return { valid: false, days: 0, fullMonths: 0, remDays: 0, remMonthDays: 0, months: 0 };
    var fm = (b.y - a.y) * 12 + (b.m - a.m);
    if (b.d < a.d) fm -= 1;
    if (fm < 0) fm = 0;
    var t = (a.m - 1) + fm;
    var py = a.y + Math.floor(t / 12), pm = (t % 12) + 1;
    var pd = Math.min(a.d, moDaysInMonth(py, pm));
    var pNum = Math.round(Date.UTC(py, pm - 1, pd) / 86400000);
    var remDays = moDayNum(b) - pNum;
    if (remDays < 0) remDays = 0;
    var remMonthDays = moDaysInMonth(py, pm);
    var months = fm + (remMonthDays > 0 ? remDays / remMonthDays : 0);
    return {
      valid: true, days: days, fullMonths: fm, remDays: remDays, remMonthDays: remMonthDays,
      months: months
    };
  }

  function moRateOf(key) {
    var list = MOVEOUT.rates, i;
    for (i = 0; i < list.length; i++) { if (list[i].key === key) return list[i]; }
    return list[0];
  }

  function moTypeOf(key) {
    var list = MOVEOUT.types, i;
    for (i = 0; i < list.length; i++) { if (list[i].key === key) return list[i]; }
    return list[0];
  }

  /** 퇴거월 관리비 일할(거주일수 ÷ 당월 총일수) + 퇴거일 전기·가스·수도 정산 */
  function moFeeOf(input, monthly) {
    var mgmt = nonNeg(input.monthlyFee); if (mgmt > 100000000) mgmt = 100000000;
    var md = Math.round(nonNeg(input.monthDays)); if (md < 1) md = 31; if (md > 31) md = 31;
    var stay = Math.round(nonNeg(input.stayDays)); if (stay > md) stay = md; if (stay > 31) stay = 31;
    var exclude = !!input.excludeLsc;
    var excluded = exclude ? Math.min(mgmt, monthly) : 0;
    var base = Math.max(0, mgmt - excluded);
    var mgmtProrated = Math.round(base * stay / md);
    var elec = Math.round(nonNeg(input.elec)); if (elec > 100000000) elec = 100000000;
    var gas = Math.round(nonNeg(input.gas)); if (gas > 100000000) gas = 100000000;
    var water = Math.round(nonNeg(input.water)); if (water > 100000000) water = 100000000;
    var utils = elec + gas + water;
    return {
      mgmt: mgmt, base: base, excluded: excluded, stayDays: stay, monthDays: md,
      mgmtProrated: mgmtProrated, elec: elec, gas: gas, water: water, utils: utils,
      total: mgmtProrated + utils
    };
  }

  /** 보증금 반환 지연 참고 이자 — 약정일~지급일 일수 × 법정이율(연 5%·6%·12%) ÷ 365 */
  function moOverdueOf(agreed, paid, rateKey, principal, asOf) {
    var rate = moRateOf(rateKey);
    var a = moDateOf(agreed);
    var pv = moDateOf(paid);
    var p = pv || moDateOf(asOf);
    var out = {
      valid: false, hasAgreed: !!a, paidAssumed: !pv, days: 0, rateKey: rate.key, ratePct: rate.pct,
      rateLabel: rate.label, rateNote: rate.note, interest: 0
    };
    if (!a || !p) return out;
    out.valid = true;
    var d = moDaysBetween(a, p);
    if (d < 0) d = 0;
    out.days = d;
    var pr = Math.max(0, principal);
    out.interest = d > 0 ? Math.round(pr * rate.pct / 100 * d / 365) : 0;
    return out;
  }

  function moCoreCalc(input) {
    input = input || {};
    var type = moTypeOf(input.type);
    var mode = input.mode === 'dates' ? 'dates' : 'months';
    var monthly = nonNeg(input.monthly); if (monthly > MOVEOUT.maxMonthly) monthly = MOVEOUT.maxMonthly;
    var mc = mode === 'dates' ? moMonthCalc(input.join, input.leave)
      : { valid: true, days: 0, fullMonths: 0, remDays: 0, remMonthDays: 0, months: Math.round(nonNeg(input.months) * 10000) / 10000 };
    var months = mc.months;
    if (months > MOVEOUT.maxMonths) months = MOVEOUT.maxMonths;
    var valid = mode === 'dates' ? mc.valid : true;
    var lsc = Math.round(monthly * months);
    var deposit = Math.round(nonNeg(input.deposit)); if (deposit > 100000000000000) deposit = 100000000000000;
    var unpaidRent = Math.round(nonNeg(input.unpaidRent)); if (unpaidRent > 1000000000) unpaidRent = 1000000000;
    var unpaidUtil = Math.round(nonNeg(input.unpaidUtil)); if (unpaidUtil > 1000000000) unpaidUtil = 1000000000;
    var repair = Math.round(nonNeg(input.repair)); if (repair > 1000000000) repair = 1000000000;
    var fee = moFeeOf(input, monthly);
    var gross = deposit + lsc;
    var deductions = unpaidRent + unpaidUtil + repair + fee.total;
    var net = gross - deductions;
    var overdue = moOverdueOf(input.agreed, input.paid, input.rate, Math.max(0, net), MOVEOUT.asOf);
    var totalClaim = net + overdue.interest;

    var warnings = [];
    var leaveObj = moDateOf(input.leave);
    var asOfObj = moDateOf(MOVEOUT.asOf);
    var solDays = (leaveObj && asOfObj) ? moDaysBetween(leaveObj, asOfObj) : null;
    if (mode === 'dates' && !mc.valid) warnings.push('입주일·퇴거일을 올바르게 입력하세요. 퇴거일이 입주일보다 뒤여야 월할 계산이 됩니다.');
    if (mode === 'months' && months <= 0) warnings.push('거주 개월 수를 1개월 이상 입력하세요.');
    if (type.key === 'officetel') warnings.push('오피스텔·상가는 공동주택이 아니어서 공동주택관리법 시행령 제31조 제8항 반환 의무가 직접 적용되지 않습니다. 집합건물법 제17조의2 수선적립금(관리단 규약·관리단집회 결의)과 시행령 제5조의4 제4항(점유자가 대신 납부하면 구분소유자가 지급), 관리규약·임대차 특약을 확인하세요.');
    if (type.key === 'house') warnings.push('단독·다가구 주택은 공동주택관리법상 장기수선충당금 제도가 없습니다. 관리비 내역에 수선적립금 항목이 있으면 임대차계약·특약에 따라 반환을 청구하세요.');
    if (solDays != null && solDays >= 3652) warnings.push('퇴거일로부터 10년이 지나 반환 청구권 소멸시효(민법 제162조 제1항)가 완성됐을 수 있습니다. 납부일을 기산점으로 보는 해석도 있어 지급이 거부될 수 있습니다.');
    else if (solDays != null && solDays >= 3287) warnings.push('퇴거일 기준 9년이 지났습니다. 반환 청구권 소멸시효 10년(민법 제162조 제1항)이 얼마 남지 않았으니 납부확인서를 받아 바로 청구하세요.');
    if (fee.mgmt > 0 && monthly > 0 && !input.excludeLsc) warnings.push('퇴거월 관리비에 장기수선충당금이 포함돼 있다면 "장기수선충당금 이중 계산 방지"를 켜세요. 포함된 충당금을 빼고 일할합니다.');
    if (Math.round(nonNeg(input.stayDays)) > Math.round(nonNeg(input.monthDays)) && nonNeg(input.monthDays) > 0) warnings.push('거주일수가 퇴거월 총일수보다 커서 총일수로 맞춰 계산했습니다.');
    if (input.agreed && String(input.agreed).trim() !== '' && !moDateOf(input.agreed)) warnings.push('반환 약정일 형식이 올바르지 않습니다(YYYY-MM-DD).');
    if (overdue.valid && overdue.days === 0 && moDateOf(input.paid) && moDateOf(input.agreed) && moDaysBetween(moDateOf(input.agreed), moDateOf(input.paid)) < 0) warnings.push('지급일이 약정일보다 앞서 지연일수·지연이자는 0원입니다.');
    if (overdue.days > 0 && overdue.rateKey === 'litigation') warnings.push('소송촉진법 연 12%는 소장(또는 이에 준하는 서면)이 채무자에게 송달된 다음 날부터 적용됩니다. 실제 판결·약정에 따라 이율이 달라질 수 있습니다.');
    if (overdue.days > 0 && overdue.paidAssumed) warnings.push('실제 지급일이 비어 있어 기준일 2026-12-30까지 미지급된 것으로 보고 지연이자를 계산했습니다.');
    if (repair > 0) warnings.push('원상복구비는 통상의 손모를 넘는 훼손 부분만 임대인이 보증금에서 공제할 수 있습니다(통상 손모는 특약이 없으면 임대인 부담). 합의한 금액만 입력하세요.');
    if (net < 0) warnings.push('공제할 금액이 보증금·장기수선충당금 반환액보다 커서 최종 실수령액이 음수(추가 납부)입니다.');
    if (overdue.valid && overdue.days > 0 && overdue.interest > 0) warnings.push('지연이자는 실수령액 ' + comma(Math.max(0, net)) + '원에 연 ' + overdue.ratePct + '%·' + overdue.days + '일을 단순 적용한 참고값입니다(365일 기준).');

    var verdictKey = 'safe', verdictLabel = '지연 없음';
    if (!valid) { verdictKey = 'over'; verdictLabel = '날짜 확인'; }
    else if (net < 0) { verdictKey = 'over'; verdictLabel = '공제가 더 큼'; }
    else if (overdue.days > 30) { verdictKey = 'over'; verdictLabel = '지연 ' + overdue.days + '일'; }
    else if (overdue.days > 0) { verdictKey = 'warn'; verdictLabel = '지연 ' + overdue.days + '일'; }

    return {
      valid: valid, asOf: MOVEOUT.asOf, type: type.key, typeLabel: type.label, typeLaw: type.law,
      mode: mode, months: months, days: mc.days, fullMonths: mc.fullMonths, remDays: mc.remDays,
      remMonthDays: mc.remMonthDays, monthly: monthly, lsc: lsc, deposit: deposit, gross: gross,
      mgmt: fee.mgmt, mgmtBase: fee.base, lscExcluded: fee.excluded, stayDays: fee.stayDays,
      monthDays: fee.monthDays, mgmtProrated: fee.mgmtProrated, elec: fee.elec, gas: fee.gas,
      water: fee.water, utils: fee.utils, settle: fee.total,
      unpaidRent: unpaidRent, unpaidUtil: unpaidUtil, repair: repair, deductions: deductions,
      net: net, overdue: overdue, interest: overdue.interest, totalClaim: totalClaim,
      delayDays: overdue.days, rateKey: overdue.rateKey, ratePct: overdue.ratePct,
      rateLabel: overdue.rateLabel, solDays: solDays,
      verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings
    };
  }

  function moveoutCalc(input) {
    var r = moCoreCalc(input);
    var i, j, p, g;

    /* 거주 기간별 장기수선충당금 (현재 월 부과액 기준) */
    var periodTable = [], nearest = -1, nearestGap = Infinity;
    for (i = 0; i < MOVEOUT.periodGrid.length; i++) {
      g = Math.abs(MOVEOUT.periodGrid[i] - r.months);
      if (g < nearestGap) { nearestGap = g; nearest = i; }
    }
    for (i = 0; i < MOVEOUT.periodGrid.length; i++) {
      g = MOVEOUT.periodGrid[i];
      periodTable.push({
        months: g, years: Math.round(g / 12 * 10) / 10,
        amount: Math.round(r.monthly * g), isCurrent: i === nearest
      });
    }

    /* 지연일수별 참고 이자 (현재 최종 실수령액 기준) */
    var delayTable = [];
    var principal = Math.max(0, r.net);
    for (i = 0; i < MOVEOUT.delayGrid.length; i++) {
      g = MOVEOUT.delayGrid[i];
      delayTable.push({
        days: g,
        civil: Math.round(principal * 5 / 100 * g / 365),
        commercial: Math.round(principal * 6 / 100 * g / 365),
        litigation: Math.round(principal * 12 / 100 * g / 365),
        isCurrent: r.delayDays === g
      });
    }

    /* 프리셋 4종 — 각 프리셋 자체 조건으로 계산 */
    var presetTable = [];
    for (i = 0; i < MOVEOUT.presets.length; i++) {
      p = MOVEOUT.presets[i];
      var pr = moCoreCalc({
        type: p.type, mode: 'months', months: p.months, monthly: p.monthly, deposit: p.deposit,
        agreed: p.agreed || '', paid: p.paid || '', rate: p.rate || 'civil'
      });
      presetTable.push({
        key: p.key, label: p.label, type: p.type, typeLabel: moTypeOf(p.type).label,
        months: p.months, monthly: p.monthly, deposit: p.deposit, lsc: pr.lsc, net: pr.net,
        delayDays: pr.delayDays, interest: pr.interest, ratePct: pr.ratePct,
        totalClaim: pr.totalClaim
      });
    }

    r.periodTable = periodTable;
    r.delayTable = delayTable;
    r.presetTable = presetTable;
    return r;
  }


  /* =========================================================
     40차 — 2027 출산·육아 정부지원금 통합 타임라인 (child-benefit.html)
     ---------------------------------------------------------
     2026-12-31 확인 기준:
     - 첫만남이용권(아동수당법 시행령 제10조의3, 2026-12-03 시행·대통령령 제36878호): 첫째 200만·둘째 이상 300만 원,
       국민행복카드 바우처(포인트), 사용기한 출생일부터 2년(2024-01-01 이후 출생아)
     - 부모급여(2026년, 전년 동): 만 0세(0~11개월) 월 100만·만 1세(12~23개월) 월 50만 원,
       어린이집 이용 시 영유아보육료 차감 차액 — 만 0세 41만 6,000원(100만−58만 4,000)·만 1세 0원(50만−51만 5,000)
     - 아동수당(아동수당법 제4조, 2026-03-20 공포 법률 제21489호): 2026년 9세 미만 → 2027년 10세 미만 →
       2030년 13세 미만 단계적 확대, 수도권 10만·비수도권 10만 5,000·인구감소 우대 11만·특별 12만 원,
       인구감소지역 지역사랑상품권 지급 시 +1만 원(최대 13만 원). 2027-01-21부터 자동지급(법률 제22101호)
     - 가정양육수당(영유아보육법 제34조의2): 24개월 이상 86개월 미만(초등 취학년도 2월까지) 미이용 아동 월 10만 원
     - 2027년 양육지원급여 개편(예산 2026-12-02 국회 의결 통과, 아동수당법 개정안 2224172는 12-21
       법제사법위원회 통과 후 12-29·12-31 본회의 미상정, 2026-12-31 22시 기준 본회의 의결 대기·국회 계류): 2027-01-01 이후 출생아부터
       아동기본수당(기본지역 월 20만·우대지역 월 30만, 13세 미만), 0~1세 가정보육 가산금 월 30만,
       아이맞이지원금(첫째 1,000만·둘째 1,200만·셋째 이상 1,500만, 우대지역 +500만, 분기 4회)
     ========================================================= */
  var CHILD_BENEFIT = {
    asOf: '2026-12-31',
    minYear: 2026,
    maxYear: 2027,
    maxMonth: 155,
    basicMonths: 156,
    careStart: 24,
    careEnd: 85,
    voucherExtra: 10000,
    current: {
      meeting: { first: 2000000, second: 3000000, third: 3000000 },
      meetingUseYears: 2,
      parent0: 1000000,
      parent1: 500000,
      daycareFee0: 584000,
      daycareFee1: 515000,
      parent0Center: 416000,
      parent1Center: 0,
      care: 100000
    },
    reform: {
      basicBasic: 200000,
      basicPriority: 300000,
      homeBonus: 300000,
      gift: { first: 10000000, second: 12000000, third: 15000000 },
      giftPriorityBonus: 5000000,
      payMonths: [0, 3, 6, 9],
      startYear: 2027
    },
    ranks: [
      { key: 'first', label: '첫째' },
      { key: 'second', label: '둘째' },
      { key: 'third', label: '셋째 이상' }
    ],
    regions: [
      { key: 'metro', label: '수도권', allowance: 100000, basic: 200000, priority: false },
      { key: 'nonmetro', label: '비수도권', allowance: 105000, basic: 200000, priority: false },
      { key: 'priority', label: '인구감소지역 우대', allowance: 110000, basic: 300000, priority: true },
      { key: 'special', label: '인구감소지역 특별', allowance: 120000, basic: 300000, priority: true }
    ],
    presets: [
      { key: 'cur-first', label: '2026-12 출생 · 첫째 · 가정', rank: 'first', year: 2026, month: 12, care: 'home', careFrom: 13, region: 'metro' },
      { key: 'cur-center', label: '2026-12 출생 · 첫째 · 13개월 어린이집', rank: 'first', year: 2026, month: 12, care: 'center', careFrom: 13, region: 'metro' },
      { key: 'new-first', label: '2027-01 출생 · 첫째 · 가정', rank: 'first', year: 2027, month: 1, care: 'home', careFrom: 13, region: 'metro' },
      { key: 'new-second', label: '2027-01 출생 · 둘째 · 13개월 어린이집', rank: 'second', year: 2027, month: 1, care: 'center', careFrom: 13, region: 'metro' }
    ]
  };

  function cbRankOf(key) {
    var list = CHILD_BENEFIT.ranks, i;
    for (i = 0; i < list.length; i++) { if (list[i].key === key) return list[i]; }
    return list[0];
  }

  function cbRegionOf(key) {
    var list = CHILD_BENEFIT.regions, i;
    for (i = 0; i < list.length; i++) { if (list[i].key === key) return list[i]; }
    return list[0];
  }

  /** 출생 연월 + 개월 오프셋 → {y, m} */
  function cbYmAdd(y, m, add) {
    var t = (y * 12 + (m - 1)) + add;
    return { y: Math.floor(t / 12), m: (t % 12) + 1 };
  }

  function cbPad2(n) { return n < 10 ? '0' + n : String(n); }

  function cbYmText(y, m) { return y + '-' + cbPad2(m); }

  /** 가정양육수당 마지막 개월(월 오프셋) — 초등학교 취학년도 2월(출생연도+7년 2월)과 85개월 중 이른 쪽 */
  function cbSchoolFebMonth(birthM) {
    var end = 86 - birthM;
    return end > CHILD_BENEFIT.careEnd ? CHILD_BENEFIT.careEnd : end;
  }

  function cbCoreCalc(input) {
    input = input || {};
    var C = CHILD_BENEFIT, R = C.reform;
    var rank = cbRankOf(input.rank);
    var region = cbRegionOf(input.region);
    var year = Math.round(nonNeg(input.year));
    if (year < C.minYear) year = C.minYear;
    if (year > C.maxYear) year = C.maxYear;
    var month = Math.round(nonNeg(input.month));
    if (month < 1) month = 1;
    if (month > 12) month = 12;
    var reform = year >= R.startYear;
    var care = input.care === 'center' ? 'center' : 'home';
    var careFrom = Math.round(nonNeg(input.careFrom));
    if (careFrom > C.maxMonth) careFrom = C.maxMonth;
    if (care === 'home') careFrom = -1;
    var voucher = !!input.voucher;
    var local = Math.round(nonNeg(input.local));
    if (local > 100000000) local = 100000000;
    var schoolEnd = cbSchoolFebMonth(month);

    var months = [], i, cum = 0;
    var totW = 0, totP = 0, totB = 0, totN = 0, totC = 0;
    var y1 = 0, y2 = 0, mid = 0, late = 0, careMonths = 0, centerMonths = 0;
    for (i = 0; i <= C.maxMonth; i++) {
      var inCenter = care === 'center' && i >= careFrom;
      var welcome = 0, parent = 0, basic = 0, bonus = 0, careAllow = 0;
      var careOk = i >= C.careStart && i <= schoolEnd && !inCenter;
      if (!reform) {
        if (i === 0) welcome = C.current.meeting[rank.key];
        if (i <= 11) parent = inCenter ? C.current.parent0Center : C.current.parent0;
        else if (i <= 23) parent = inCenter ? C.current.parent1Center : C.current.parent1;
        if (careOk) careAllow = C.current.care;
        basic = region.allowance + ((voucher && region.priority) ? C.voucherExtra : 0);
      } else {
        if (R.payMonths.indexOf(i) >= 0) welcome = (R.gift[rank.key] + (region.priority ? R.giftPriorityBonus : 0)) / R.payMonths.length;
        if (i <= 23 && !inCenter) bonus = R.homeBonus;
        if (careOk) careAllow = C.current.care;
        basic = region.basic;
      }
      welcome = Math.round(welcome); parent = Math.round(parent); basic = Math.round(basic);
      bonus = Math.round(bonus); careAllow = Math.round(careAllow);
      var total = welcome + parent + basic + bonus + careAllow;
      cum += total;
      var ym = cbYmAdd(year, month, i);
      var age = Math.floor(i / 12);
      months.push({
        m: i, y: ym.y, mo: ym.m, ym: cbYmText(ym.y, ym.m), age: age, inCenter: inCenter,
        welcome: welcome, parent: parent, basic: basic, bonus: bonus, care: careAllow,
        total: total, cumulative: cum
      });
      totW += welcome; totP += parent; totB += basic; totN += bonus; totC += careAllow;
      if (i <= 11) y1 += total;
      else if (i <= 23) y2 += total;
      else if (i <= C.careEnd) mid += total;
      else late += total;
      if (careAllow > 0) careMonths += 1;
      if (inCenter) centerMonths += 1;
    }
    var grandTotal = cum;

    /* 연령별(0세~12세, 13행) 타임라인 */
    var yearTable = [], a, s, e, row;
    for (a = 0; a <= 12; a++) {
      s = a * 12; e = Math.min(s + 11, C.maxMonth);
      row = {
        age: a, fromYm: months[s].ym, toYm: months[e].ym, welcome: 0, parent: 0, basic: 0,
        bonus: 0, care: 0, total: 0, cumulative: months[e].cumulative
      };
      for (i = s; i <= e; i++) {
        row.welcome += months[i].welcome; row.parent += months[i].parent; row.basic += months[i].basic;
        row.bonus += months[i].bonus; row.care += months[i].care; row.total += months[i].total;
      }
      yearTable.push(row);
    }

    var warnings = [];
    if (reform) {
      warnings.push('2027년 1월 1일 이후 출생아는 2027년 양육지원급여 개편안(아동기본수당·아이맞이지원금) 대상입니다. 2027년 예산은 2026-12-02 국회 의결로 통과됐지만 근거 법안인 아동수당법 개정안(대안 2224172)은 2026-12-21 법제사법위원회를 통과한 뒤 2026-12-29·12-31 본회의에 상정되지 못해 2026-12-31 22시 기준 본회의 의결 대기(국회 계류) 중입니다. 법안 통과·공포 전까지는 확정된 제도가 아니며, 통과되면 상반기(1~6월) 출생아는 종전 급여를 먼저 받고 2027-07 이후 차액을 정산받습니다.');
      if (month <= 6) warnings.push('2027년 1~6월 출생아는 출생 월부터 2027년 6월까지 종전 아동수당·부모급여·첫만남이용권을 먼저 받고, 2027년 7월 이후 개편 급여에서 이미 받은 금액을 뺀 차액을 일괄 정산받습니다. 이 계산기의 누적액은 개편안 기준 총액입니다.');
      if (region.priority) warnings.push('우대지역 명단은 행정안전부 지방우대지수 등을 기준으로 추후 시행령·고시로 정해지며 아직 확정되지 않았습니다. 여기서는 인구감소지역(우대·특별)을 우대지역으로 가정했습니다.');
      if (voucher) warnings.push('2027 개편안의 아동기본수당은 절반을 지역사랑상품권 등으로 지급하는 구조라, 인구감소지역 지역사랑상품권 추가 1만 원은 적용하지 않았습니다.');
    } else {
      warnings.push('2026년 12월 31일 이전 출생아는 종전 제도(첫만남이용권·부모급여·아동수당)가 그대로 적용됩니다. 아동수당은 2027년 10세 미만 → 2030년 13세 미만까지 매년 1세씩 확대되므로 이 아이는 0~155개월(13세 생일 도래 달의 전달까지) 받습니다.');
      if (voucher && !region.priority) warnings.push('지역사랑상품권 추가 1만 원은 인구감소지역(우대·특별)에서만 적용됩니다. 지금 선택한 지역에는 반영하지 않았습니다.');
      if (voucher && region.priority) warnings.push('인구감소지역 지역사랑상품권 추가 1만 원(월)은 지자체 조례에 따라 상품권 지급을 시행하는 경우에 적용됩니다(2026년 4월 지급분부터 반영).');
      if (region.priority) warnings.push('인구감소지역 우대·특별 구분과 지역 추가지원(월 1만·2만 원)은 2026년 3월 아동수당법 개정에 따라 2026년 4월 지급분부터 반영됐습니다.');
    }
    if (care === 'center') {
      warnings.push('어린이집 이용 기간에는 부모급여 차액(만 0세 월 41만 6,000원·만 1세 0원)만 현금으로 지급하고, 영유아보육료(만 0세 월 58만 4,000원·만 1세 월 51만 5,000원)는 어린이집에 직접 지원되므로 위 누적액에는 현금 수령액만 잡힙니다. 이용 기간에는 가정양육수당도 받을 수 없습니다.');
      if (reform) warnings.push('2027 개편안의 가정보육 가산금(월 30만 원)은 어린이집 등을 이용하지 않고 가정에서 보육하는 0~1세 아동에게만 지급됩니다.');
      if (careFrom === 0) warnings.push('어린이집·유치원 이용 시작이 0개월이면 부모급여 차액 외에 가정양육수당·가정보육 가산금은 전부 빠집니다.');
    }
    if (local > 0) warnings.push('지자체 출산축하금 ' + comma(local) + '원은 직접 입력한 참고값이며 중앙정부 지원금 합계와 따로 표시합니다. 지자체마다 금액·지급 방식·거주 요건이 다르니 해당 지자체 안내를 확인하세요.');

    var verdictKey = reform ? 'warn' : 'safe';
    var verdictLabel = reform ? '2027 개편안 · 의결 대기' : '현행 제도 확정';

    return {
      valid: true, asOf: C.asOf, reform: reform, regime: reform ? 'reform' : 'current',
      regimeLabel: reform ? '2027 개편안 (예산 통과·본회의 의결 대기)' : '현행 제도 (확정)',
      year: year, month: month, birthLabel: cbYmText(year, month),
      rank: rank.key, rankLabel: rank.label, region: region.key, regionLabel: region.label,
      care: care, careFrom: care === 'center' ? careFrom : -1, voucher: voucher, local: local,
      schoolEnd: schoolEnd,
      months: months, yearTable: yearTable,
      totalWelcome: totW, totalParent: totP, totalBasic: totB, totalBonus: totN, totalCare: totC,
      grandTotal: grandTotal, grandWithLocal: grandTotal + local,
      firstYear: y1, secondYear: y2, midYears: mid, lateYears: late,
      careMonths: careMonths, centerMonths: centerMonths, basicMonths: C.basicMonths,
      parentLabel: reform ? '아동기본수당 (0~155개월)' : '부모급여 (0~23개월)',
      basicLabel: reform ? '아동기본수당' : '아동수당',
      welcomeLabel: reform ? '아이맞이지원금' : '첫만남이용권',
      verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings
    };
  }

  function childBenefitCalc(input) {
    var r = cbCoreCalc(input);
    var C = CHILD_BENEFIT, i, p, pr;
    var base = { rank: r.rank, year: r.year, month: r.month, care: r.care, careFrom: r.careFrom, region: r.region, voucher: r.voucher, local: 0 };

    /* 프리셋 4종 */
    var presetTable = [];
    for (i = 0; i < C.presets.length; i++) {
      p = C.presets[i];
      pr = cbCoreCalc({ rank: p.rank, year: p.year, month: p.month, care: p.care, careFrom: p.careFrom, region: p.region, voucher: false, local: 0 });
      presetTable.push({
        key: p.key, label: p.label, regime: pr.regime, birthLabel: pr.birthLabel, rankLabel: pr.rankLabel,
        care: pr.care, careFrom: pr.careFrom, welcome: pr.totalWelcome,
        income: pr.totalParent + pr.totalBasic + pr.totalBonus, careAllow: pr.totalCare, total: pr.grandTotal
      });
    }

    /* 출생 순위별 비교 (현재 입력의 출생 연월·보육·지역 기준) */
    var rankTable = [], firstTotal = null;
    for (i = 0; i < C.ranks.length; i++) {
      p = C.ranks[i];
      var q = { rank: p.key, year: base.year, month: base.month, care: base.care, careFrom: base.careFrom, region: base.region, voucher: base.voucher, local: 0 };
      pr = cbCoreCalc(q);
      if (firstTotal === null) firstTotal = pr.grandTotal;
      rankTable.push({
        key: p.key, label: p.label, welcome: pr.totalWelcome, total: pr.grandTotal,
        diff: pr.grandTotal - firstTotal, isCurrent: p.key === r.rank
      });
    }

    /* 현행(2026-12 출생) vs 2027 개편안(2027-01 출생) 비교 — 같은 순위·보육·지역 */
    var cur = cbCoreCalc({ rank: base.rank, year: 2026, month: 12, care: base.care, careFrom: base.careFrom, region: base.region, voucher: base.voucher, local: 0 });
    var ref = cbCoreCalc({ rank: base.rank, year: 2027, month: 1, care: base.care, careFrom: base.careFrom, region: base.region, voucher: base.voucher, local: 0 });
    var regimeTable = [
      { key: 'current', label: '2026-12 이전 출생 (현행)', regime: 'current', welcome: cur.totalWelcome,
        income: cur.totalParent + cur.totalBasic + cur.totalBonus, care: cur.totalCare, total: cur.grandTotal, diff: 0 },
      { key: 'reform', label: '2027-01 이후 출생 (개편안)', regime: 'reform', welcome: ref.totalWelcome,
        income: ref.totalParent + ref.totalBasic + ref.totalBonus, care: ref.totalCare, total: ref.grandTotal, diff: ref.grandTotal - cur.grandTotal }
    ];

    r.presetTable = presetTable;
    r.rankTable = rankTable;
    r.regimeTable = regimeTable;
    r.curTotal = cur.grandTotal;
    r.refTotal = ref.grandTotal;
    return r;
  }

  /* =========================================================
     46) 2027 내 돈 뭐 바뀌지? 1분 진단기 (check-2027.html)
     ---------------------------------------------------------
     - 2026년 제도·요율과 2027년 제도·요율을 기존 계산 함수로 비교합니다.
     - 기준일 2027-01-01. 지방세특례제한법 일부개정(법률 제22178호, 2026-12-31 공포·2027-01-01 시행)·지방세법 일부개정(법률 제22177호, 2026-12-31 공포·2027-01-01 시행) 반영.
     - 아동수당법 개정안(대안 2224172, 2026-12-31 22시 기준 본회의 의결 대기)은 '확인 대기'로 합계에서 제외.
     - 금액은 모두 '내 지갑에 남는 돈' 기준: 플러스 = 덜 내거나 더 받음, 마이너스 = 더 냄.
     ========================================================= */
  var CHECK2027 = {
    asOf: '2027-01-01',
    law22178: '지방세특례제한법 일부개정(법률 제22178호, 2026-12-31 공포·2027-01-01 시행)',
    law22177: '지방세법 일부개정(법률 제22177호, 2026-12-31 공포·2027-01-01 시행)',
    mealNonTaxable: 200000,
    defaults: { job: 'employee', income: 40000000, housing: 'rent', rent: 1000000, price: 500000000 }
  };

  function check2027Option(res, key) {
    var list = (res && res.options) ? res.options : [];
    for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
    return list[0];
  }

  function c7Won(n) {
    var v = won(n);
    return (v > 0 ? '+' : '') + comma(v) + '원';
  }

  function check2027Calc(input) {
    input = input || {};
    var job = String(input.job == null ? 'employee' : input.job);
    if (job !== 'employee' && job !== 'freelance' && job !== 'minwage' && job !== 'jobseeker') job = 'employee';
    var housing = String(input.housing == null ? 'rent' : input.housing);
    if (housing !== 'rent' && housing !== 'house' && housing !== 'first' && housing !== 'other') housing = 'rent';
    var youth = !!input.youth;
    var under40 = !!input.under40;
    var eitcOn = !!input.eitc;
    var eitcHh = String(input.eitcHousehold == null ? 'singleEarner' : input.eitcHousehold);
    if (eitcHh !== 'single' && eitcHh !== 'singleEarner' && eitcHh !== 'dualEarner') eitcHh = 'singleEarner';
    var evOn = !!input.ev;
    var childOn = !!input.child;

    var income = nonNeg(input.income);
    var rent = nonNeg(input.rent);
    var price = nonNeg(input.price);

    var items = [];
    var notes = [];
    var warnings = [];

    /* ---- 1) 소득·고용 ---- */
    var salary26 = 0, salary27 = 0;

    if (job === 'employee') {
      salary26 = income;
      salary27 = income;
      if (income > 0) {
        var fi26 = fourInsuranceCalc({ year: 2026, basis: 'annual', amount: income, nonTaxable: CHECK2027.mealNonTaxable });
        var fi27 = fourInsuranceCalc({ year: 2027, basis: 'annual', amount: income, nonTaxable: CHECK2027.mealNonTaxable });
        var fe26 = check2027Option(fi26, 'employee');
        var fe27 = check2027Option(fi27, 'employee');
        var dIns = fe27.annual - fe26.annual;
        var dp = fe27.items.pension - fe26.items.pension;
        var dh = fe27.items.health - fe26.items.health;
        var dl = fe27.items.ltc - fe26.items.ltc;
        var de = fe27.items.employment - fe26.items.employment;
        var dM = fe27.monthly - fe26.monthly;
        items.push({
          key: 'insurance', group: 'recurring', badge: '매년',
          direction: dIns > 0 ? 'bad' : (dIns < 0 ? 'good' : 'neutral'),
          amount: -dIns,
          title: '4대보험료 근로자 부담 (요율 인상)',
          detail: '국민연금 9.5%→10.0%(근로자 4.75%→5.0%) 월 ' + c7Won(dp) +
            ' · 고용보험 실업급여 1.8%→2.0%(근로자 0.9%→1.0%) 월 ' + c7Won(de) +
            ' · 장기요양 13.14%→13.90% 월 ' + c7Won(dl) +
            ' · 건강보험 7.19% 동결(' + c7Won(dh) + ') → 합계 월 ' + c7Won(dM) + ' 부담 늘고 연 ' + c7Won(dIns) + ' 더 냅니다.' +
            ' 연봉 ' + comma(income) + '원, 비과세 식대 월 20만 원 가정. 국민연금 기준소득월액 상·하한(41만~659만 원)은 2027-06-30까지 적용. 고용보험 2.0%는 대통령령 제37053호(2026-12-31 공포·2027-01-01 시행), 장기요양 13.90%는 대통령령 제37003호(2026-12-29 공포·2027-01-01 시행).',
          links: [{ href: 'four-insurance.html', label: '4대보험료 비교' }, { href: 'salary.html', label: '연봉 실수령액' }]
        });
      } else {
        notes.push('연봉을 입력하면 2027년 4대보험료 부담 변화를 계산합니다.');
      }
    } else if (job === 'freelance') {
      if (income > 0) {
        var w26 = withholdingOf(income, 'r33');
        var w27 = withholdingOf(income, 'r22');
        var dW = w27.totalTax - w26.totalTax;
        items.push({
          key: 'withholding', group: 'recurring', badge: '매년',
          direction: dW < 0 ? 'good' : (dW > 0 ? 'bad' : 'neutral'),
          amount: -dW,
          title: '프리랜서 원천징수 3.3% → 2.2%',
          detail: '2027-01-01 이후 지급분부터 소득세 3%→2%·지방소득세 0.3%→0.2% · 연 지급액 ' + comma(income) +
            '원 기준 원천징수 ' + comma(w26.totalTax) + '원→' + comma(w27.totalTax) + '원으로 연 ' + comma(-dW) +
            '원 덜 떼고 받습니다(월 ' + c7Won(Math.round(-dW / 12)) + ') · 의료보건·보험설계사·방문판매원 등 일부 직종은 3.3% 유지.' +
            ' 원천징수는 5월 종합소득세로 정산하는 선납금이라 최종 세금이 줄어드는 것이 아니라 현금 흐름이 좋아지는 효과입니다. 지역가입자 국민연금 9.5%→10% 부담 증가는 별도입니다.',
          links: [{ href: 'freelance.html', label: '프리랜서 원천징수' }, { href: 'income.html', label: '종합소득세(N잡)' }]
        });
      } else {
        notes.push('연 지급액을 입력하면 2027년 원천징수 2.2% 변화를 계산합니다.');
      }
    } else if (job === 'minwage') {
      var pw26 = PARTTIME.years['2026'];
      var pw27 = PARTTIME.years['2027'];
      var dWageM = pw27.monthlyMin - pw26.monthlyMin;
      items.push({
        key: 'minwage', group: 'recurring', badge: '매년',
        direction: dWageM > 0 ? 'good' : 'neutral',
        amount: dWageM * 12,
        title: '최저임금 10,320원 → 10,700원',
        detail: '2027년 최저시급 ' + comma(pw27.minWage) + '원(고용노동부 고시 제2026-60호, +' + pw27.raisePct + '%) · 주 40시간·월 209시간 기준 월 환산 ' +
          comma(pw26.monthlyMin) + '원→' + comma(pw27.monthlyMin) + '원으로 월 ' + c7Won(dWageM) + ', 연 ' + c7Won(dWageM * 12) +
          ' 인상(세전, 주휴수당 포함). 실제 인상분은 근무 시간에 비례합니다.',
        links: [{ href: 'parttime-weekly.html', label: '주휴수당·최저시급' }, { href: 'holiday-pay.html', label: '공휴일·휴일수당' }]
      });
      var mi26 = fourInsuranceCalc({ year: 2026, basis: 'annual', amount: pw27.monthlyMin * 12, nonTaxable: 0 });
      var mi27 = fourInsuranceCalc({ year: 2027, basis: 'annual', amount: pw27.monthlyMin * 12, nonTaxable: 0 });
      var me26 = check2027Option(mi26, 'employee');
      var me27 = check2027Option(mi27, 'employee');
      var dInsM = me27.annual - me26.annual;
      if (dInsM !== 0) {
        items.push({
          key: 'insurance-min', group: 'recurring', badge: '매년',
          direction: dInsM > 0 ? 'bad' : (dInsM < 0 ? 'good' : 'neutral'),
          amount: -dInsM,
          title: '4대보험료 부담 (요율 인상)',
          detail: '2027년 최저임금 월 환산 ' + comma(pw27.monthlyMin) + '원 기준 · 국민연금 9.5%→10.0%·고용보험 0.9%→1.0%·장기요양 13.14%→13.90%·건강보험 7.19% 동결 → 월 ' +
            c7Won(me27.monthly - me26.monthly) + ' 부담 늘고 연 ' + c7Won(dInsM) + ' 더 냅니다 (비과세 식대 없음 가정).',
          links: [{ href: 'four-insurance.html', label: '4대보험료 비교' }, { href: 'salary.html', label: '연봉 실수령액' }]
        });
      }
      salary26 = pw26.monthlyMin * 12;
      salary27 = pw27.monthlyMin * 12;
    } else {
      var u26 = UNEMPLOYMENT_BENEFIT.years[2026];
      var u27 = UNEMPLOYMENT_BENEFIT.years[2027];
      items.push({
        key: 'unemployment', group: 'pending', badge: '조건부', direction: 'neutral', amount: 0,
        title: '실업급여 상·하한 인상 (2027년 이직자)',
        detail: '1일 상한 ' + comma(u26.upperDaily) + '원→' + comma(u27.upperDaily) + '원 · 하한 ' + comma(u26.lowerDaily) + '원→' + comma(u27.lowerDaily) +
          '원 · 고용보험법 시행령 제68조제1항(대통령령 제37052호, 2026-12-31 공포·2027-01-01 시행) · 180일 이상 고용보험 가입·비자발적 이직 등 요건을 충족해야 하고 소정급여일수(120~270일)에 따라 금액이 달라 합계에서 제외합니다.',
        links: [{ href: 'unemployment-benefit.html', label: '실업급여·구직급여' }, { href: 'severance.html', label: '퇴직금·실업급여' }]
      });
    }

    /* ---- 2) 주거 형태 ---- */
    if (housing === 'rent') {
      if (!(rent > 0)) {
        notes.push('월세액을 입력하면 2027년 월세 세액공제 한도 1,400만 원·청년 17% 변화를 계산합니다.');
      } else if (!(salary26 > 0) || !(salary27 > 0)) {
        notes.push('월세 세액공제는 근로소득(총급여 8,000만 원 이하)이 있어야 받습니다. 소득 유형을 직장인·최저임금으로 고르면 월세 공제 변화를 반영합니다.');
      } else {
        var r26 = rentTaxCreditCalc({ salary: salary26, rentMonthly: rent, months: 12, household: 'head', houseOk: true, movedIn: true, age: 0, otherIncome: 0 });
        var r27 = rentTaxCreditCalc({ salary: salary27, rentMonthly: rent, months: 12, household: 'head', houseOk: true, movedIn: true, age: youth ? 30 : 0, otherIncome: 0 });
        if (!r26.eligible && !r27.eligible) {
          items.push({
            key: 'rent', group: 'pending', badge: '대상 아님', direction: 'neutral', amount: 0,
            title: '월세 세액공제 — 공제 대상 아님',
            detail: '총급여 ' + comma(salary27) + '원 · 종합소득금액 ' + comma(r27.comprehensive) + '원 기준으로는 월세 세액공제 대상이 아닙니다(총급여 8,000만 원·종합소득금액 7,000만 원 이하 대상). 무주택 세대주·전입신고·85㎡ 이하 등 요건도 함께 확인하세요.',
            links: [{ href: 'rent-tax-credit.html', label: '월세 세액공제' }, { href: 'yearend.html', label: '연말정산 환급' }]
          });
        } else {
          var c26 = r26.eligible ? r26.credit : 0;
          var l26 = r26.eligible ? r26.localSave : 0;
          var t26 = c26 + l26;
          var c27 = r27.eligible ? r27.nextCredit : 0;
          var l27 = Math.round(c27 * RENT_TAX_CREDIT.localTaxRatePct / 100);
          var t27 = c27 + l27;
          var dRent = t27 - t26;
          var rentAnnual = rent * 12;
          items.push({
            key: 'rent', group: 'recurring', badge: '매년', direction: dRent > 0 ? 'good' : (dRent < 0 ? 'bad' : 'neutral'),
            amount: dRent,
            title: '월세 세액공제 한도 1,000만→1,400만 원' + (youth ? ' · 청년 17%' : ''),
            detail: '2026년 귀속: 연 월세 ' + comma(rentAnnual) + '원 중 ' + comma(r26.cappedRent) + '원 × ' + r26.ratePct + '% = ' + comma(c26) + '원(+지방소득세 ' + comma(l26) + '원) → ' +
              '2027년 지급분: ' + comma(r27.nextCappedRent) + '원 × ' + r27.nextRatePct + '% = ' + comma(c27) + '원(+지방소득세 ' + comma(l27) + '원), 합계 ' + c7Won(dRent) +
              ' · 한도 연 1,000만→1,400만 원, 청년(만 15~34세·시행령 확정 예정)' + (youth ? ' 우대 17% 적용' : '은 소득 구간과 관계없이 17%') +
              ' · 2027-01-01 이후 지급하는 월세부터 적용되어 2028년 초 연말정산에 반영 · 지방소득세 10% 포함 · 총급여 8,000만 원·종합소득금액 7,000만 원 이하 무주택 세대주·전입신고 요건.',
            links: [{ href: 'rent-tax-credit.html', label: '월세 세액공제' }, { href: 'yearend.html', label: '연말정산 환급' }]
          });
        }
      }
    } else if (housing === 'house') {
      if (!(price > 0)) {
        notes.push('공시가격을 입력하면 2027년 재산세 특례세율 연장·공정시장가액비율 변화를 계산합니다.');
      } else {
        var pt26 = propertyTaxCalc({ year: '2026', price: price, oneHouse: true });
        var pt27 = propertyTaxCalc({ year: '2027', price: price, oneHouse: true });
        var ptStd = propertyTaxCalc({ year: '2027', price: price, oneHouse: false });
        var dProp = pt27.total - pt26.total;
        var specialSave = ptStd.total - pt27.total;
        var baseUp = ptStd.total - pt26.total;
        var propDetail = '공시가격 ' + comma(price) + '원 1세대 1주택 · 2026년 재산세 ' + comma(pt26.total) + '원(공정시장가액비율 ' + pt26.ratioPct + '%) → 2027년 ' + comma(pt27.total) +
          '원(비율 ' + pt27.ratioPct + '%, 2026년 대비 ' + c7Won(dProp) + ') · 비율 43~45%→60%로 과세표준이 늘어 ' + c7Won(baseUp) + ' 부담 요인';
        if (specialSave > 0) {
          propDetail += ' · 지방세법 제111조의2(법률 제22177호, 2026-12-31 공포) 1세대 1주택 특례세율(공시 9억 원 이하, 0.05%p 인하)을 2029-12-31 성립분까지 연장해 ' + c7Won(specialSave) + ' 절감(표준세율 적용 시 ' + comma(ptStd.total) + '원)';
        } else {
          propDetail += ' · 공시가격 9억 원 초과 1세대 1주택은 특례세율(0.05%p 인하) 대상이 아니어서 표준세율로 계산';
        }
        propDetail += ' · 2027년 비율 60%는 시행령 제109조 기준(개정 가능) · 지역자원시설세·과세표준상한 등은 미반영.';
        items.push({
          key: 'property', group: 'recurring', badge: '매년',
          direction: dProp > 0 ? 'bad' : (dProp < 0 ? 'good' : 'neutral'),
          amount: -dProp,
          title: '재산세 (2027년 6월 1일 성립분)',
          detail: propDetail,
          links: [{ href: 'holding-tax.html', label: '재산세·종부세' }, { href: 'housing-tax-benefit.html', label: '1주택 비과세·생애최초 감면' }]
        });
      }
    } else if (housing === 'first') {
      var cap = under40 ? HOUSING_BENEFIT.firstReliefUnder40 : HOUSING_BENEFIT.firstReliefNormal;
      items.push({
        key: 'first-home', group: 'once', badge: '2027년 한 번', direction: 'good', amount: cap,
        title: '생애최초 주택 취득세 감면 (2027년 취득분)',
        detail: (under40
          ? '만 40세 미만 한도 ' + comma(cap) + '원 — 2026년 200만 원에서 +100만 원 확대 · 주거용 오피스텔도 감면 대상에 포함'
          : '만 40세 이상 한도 ' + comma(cap) + '원 — 2026년과 동일(만 40세 미만·전용 60㎡ 이하 소형·인구감소지역은 300만 원, 주거용 오피스텔은 2027년부터 포함)') +
          ' · ' + CHECK2027.law22178 + ' 제36조의3 · 취득당시가액 12억 원 이하·본인과 배우자 무주택·성인·본인 거주 목적·3년 내 처분·임대 없음 · 산출 취득세가 한도보다 적으면 실제 감면은 그 금액까지(최대 한도) · 2028-12-31까지 취득분.',
        links: [{ href: 'housing-tax-benefit.html', label: '생애최초 감면 판정' }, { href: 'real-estate-fee.html', label: '취득세·등기비용' }]
      });
    }

    /* ---- 3) 추가 체크(토글) ---- */
    if (youth && housing !== 'rent') {
      notes.push('청년 우대는 월세 세액공제(주거 형태: 월세)에서 반영됩니다. 주거 형태를 월세로 고르면 2027년 17% 적용 여부를 계산합니다.');
    }

    if (eitcOn) {
      var eitcCur = eitcHouseholdOf(eitcHh);
      var eitcPv = EITC.preview2027[eitcHh];
      var eitcIncome = 0;
      if (job === 'employee') eitcIncome = Math.max(0, income - CHECK2027.mealNonTaxable * 12);
      else if (job === 'freelance') eitcIncome = income;
      else if (job === 'minwage') eitcIncome = PARTTIME.years['2027'].monthlyMin * 12;
      if (!(eitcIncome > 0)) {
        notes.push('근로장려금 기준 비교는 소득이 있는 유형(직장인·프리랜서·최저임금)에서 계산합니다.');
      } else if (eitcPv) {
        var eOk27 = eitcIncome < eitcPv.incomeLimit;
        var eOk26 = eitcIncome < eitcCur.incomeLimit;
        var eState = eOk27
          ? ('2027년 귀속 기준 해당' + (eOk26 ? ' (2026년 귀속 기준도 해당)' : ' — 2026년 귀속 기준은 초과해 2027년에 새로 해당'))
          : (eOk26 ? '2026년 귀속 기준에는 해당하지만 2027년 기준에서는 제외' : '2027년 귀속 기준도 초과');
        items.push({
          key: 'eitc', group: 'pending', badge: '참고', direction: 'neutral', amount: 0,
          title: '근로장려금 2027년 귀속 기준 (참고)',
          detail: eitcCur.label + ' · 2027년 귀속부터 총소득 기준 ' + comma(eitcPv.incomeLimit) + '원 미만·최대 ' + comma(eitcPv.max) + '원 (2026년 귀속 ' + comma(eitcCur.incomeLimit) + '원 미만·최대 ' + comma(eitcCur.max) + '원, 가구별 최대 +15·25·30만 원) · ' +
            '내 소득(총급여 추정) ' + comma(eitcIncome) + '원 기준 ' + eState + ' · 2027년 세부 산정식(점증·평탄 구간)은 확정 전이라 지급액은 합계에서 제외하고 eitc.html에서 확인합니다. 재산 2.4억 원 미만·부양자녀 요건 별도.',
          links: [{ href: 'eitc.html', label: '근로·자녀장려금' }, { href: 'median-income.html', label: '기준 중위소득' }]
        });
      }
    }

    if (evOn) {
      var ev26 = CAR_ACQ.evLimits[2026];
      var ev27 = CAR_ACQ.evLimits[2027];
      var ev28 = CAR_ACQ.evLimits[2028];
      items.push({
        key: 'ev', group: 'once', badge: '2027년 한 번', direction: 'good', amount: ev27,
        title: '전기차 취득세 감면 (2027년 취득분)',
        detail: '2027년 감면 한도 ' + comma(ev27) + '원 — 2026년 ' + comma(ev26) + '원에서 ' + comma(ev26 - ev27) + '원 축소 · 2028~2029년 ' + comma(ev28) + '원 · ' +
          CHECK2027.law22178 + ' 제66조 제4항 · 2029-12-31까지 취득분 · 취득세에서 감면(신차·중고차 모두, 인도일·잔금일 중 빠른 날 기준) · 전기차 보조금은 별도.',
        links: [{ href: 'car.html', label: '자동차세·취득세' }, { href: 'ev-vs-gas.html', label: '전기차 유지비 손익분기' }]
      });
    }

    if (childOn) {
      var cbNew = childBenefitCalc({ rank: 'first', year: 2027, month: 1, care: 'home', careFrom: 13, region: 'metro', voucher: false, local: 0 });
      var cbOld = childBenefitCalc({ rank: 'first', year: 2026, month: 12, care: 'home', careFrom: 13, region: 'metro', voucher: false, local: 0 });
      var dChild = cbNew.firstYear - cbOld.firstYear;
      items.push({
        key: 'child', group: 'pending', badge: '의결 대기', direction: 'neutral', amount: dChild,
        title: '2027 출산·육아 지원금 개편안 (참고)',
        detail: '2027년 1월 이후 출생·첫째·가정양육·수도권 기준 첫 해(0~11개월) ' + comma(cbNew.firstYear) + '원 — 2026년 12월 출생 현행 ' + comma(cbOld.firstYear) + '원보다 ' + c7Won(dChild) +
          ' · 아동기본수당 월 20만 원 + 가정보육 가산금 월 30만 원 + 아이맞이지원금 1,000만 원 · 근거 아동수당법 개정안(대안 2224172)이 2026-12-31 22시 기준 본회의 의결 대기(국회 계류)라 확정 전까지 합계에서 제외 · 통과 시 2027년 7월 1일 시행·1~6월 출생아 차액 정산.',
        links: [{ href: 'child-benefit.html', label: '출산·육아 지원금 타임라인' }, { href: 'parental-leave.html', label: '육아휴직·부모급여' }]
      });
    }

    /* ---- 합계 ---- */
    var goodTotal = 0, badTotal = 0, recurringTotal = 0, onceTotal = 0, pendingTotal = 0;
    var goods = [], bads = [], others = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.group === 'pending') {
        pendingTotal += (it.amount || 0);
        others.push(it);
        continue;
      }
      if (it.amount > 0) {
        goodTotal += it.amount;
        goods.push(it);
      } else if (it.amount < 0) {
        badTotal += it.amount;
        bads.push(it);
      } else {
        others.push(it);
        continue;
      }
      if (it.group === 'once') onceTotal += it.amount; else recurringTotal += it.amount;
    }
    var total = recurringTotal + onceTotal;
    var monthly = Math.round(recurringTotal / 12);

    return {
      valid: true,
      asOf: CHECK2027.asOf,
      job: job, housing: housing, youth: youth, under40: under40,
      eitc: eitcOn, eitcHousehold: eitcHh, ev: evOn, child: childOn,
      income: income, rent: rent, price: price,
      items: items, goods: goods, bads: bads, others: others,
      goodTotal: goodTotal, badTotal: badTotal,
      recurringTotal: recurringTotal, onceTotal: onceTotal,
      total: total, monthly: monthly, pendingTotal: pendingTotal,
      notes: notes, warnings: warnings
    };
  }


 /* ---------- 내보내기 ---------- */
  var Calc = { 
    version: '1.37.0',
    // 배당
    ACCOUNTS: ACCOUNTS,
    simulateDividend: simulateDividend,
    compareAccounts: compareAccounts,
    isaSaving: isaSaving,
    requiredPrincipal: requiredPrincipal,
    taxOnCumulative: taxOnCumulative,
    DIVIDEND_THRESHOLDS: DIVIDEND_THRESHOLDS,
    dividendThresholdCheck: dividendThresholdCheck,
    DIVIDEND_TAX_TYPES: DIVIDEND_TAX_TYPES,
    targetDividendPlan: targetDividendPlan,
    DIVIDEND_MARKETS: DIVIDEND_MARKETS,
    dividendYieldCalc: dividendYieldCalc,
    SETTLEMENT_MARKETS: SETTLEMENT_MARKETS,
    dividendExDateCalc: dividendExDateCalc,
    shiftBusinessDays: shiftBusinessDays,
    parseISODate: parseISODate,
    formatISODate: formatISODate,
    // 프리랜서
    WITHHOLDING_RATES: WITHHOLDING_RATES,
    withholdingOf: withholdingOf,
    grossFromNet: grossFromNet,
    annualSettlement: annualSettlement,
    incomeTaxOf: incomeTaxOf,
    INCOME_TAX_BRACKETS: INCOME_TAX_BRACKETS,
    // 전월세
    RENT_CREDIT: RENT_CREDIT,
    RENT_CREDIT_LIMIT: RENT_CREDIT_LIMIT,
    compareRent: compareRent,
    // 연봉 실수령액
    PAYROLL: PAYROLL,
    salaryNetPay: salaryNetPay,
    earnedIncomeDeduction: earnedIncomeDeduction,
    simpleTableDeduction: simpleTableDeduction,
    wageTaxCredit: wageTaxCredit,
    wageTaxCreditLimit: wageTaxCreditLimit,
    childTaxCredit: childTaxCredit,
    childMonthlyCredit: childMonthlyCredit,
    pensionBase: pensionBase,
    // 퇴직금·실업급여
    UNEMPLOYMENT: UNEMPLOYMENT,
    severanceCalc: severanceCalc,
    serviceDeduction: serviceDeduction,
    convertedSalaryDeduction: convertedSalaryDeduction,
    unemploymentDays: unemploymentDays,
    unemploymentCalc: unemploymentCalc,
    addMonthsUTC: addMonthsUTC,
    // 퇴직금·퇴직소득세 & 실업급여 (retire.html)
    RETIRE: RETIRE,
    UNEMPLOYMENT_BANDS: UNEMPLOYMENT_BANDS,
    UNEMPLOYMENT_REASONS: UNEMPLOYMENT_REASONS,
    unemploymentBandOf: unemploymentBandOf,
    retireWage3m: retireWage3m,
    retireSeveranceCalc: retireSeveranceCalc,
    retireUnemploymentCalc: retireUnemploymentCalc,
    // 국민연금 예상 수령액 (national-pension.html)
    NATIONAL_PENSION: NATIONAL_PENSION,
    PENSION_BREAK_AGES: PENSION_BREAK_AGES,
    pensionAgeBandOf: pensionAgeBandOf,
    normalPensionAgeOf: normalPensionAgeOf,
    pensionPayoutFactor: pensionPayoutFactor,
    nationalPensionCalc: nationalPensionCalc,
    // 대출 이자·상환 방식
    LOAN_METHODS: LOAN_METHODS,
    LOAN_METHOD_KEYS: LOAN_METHOD_KEYS,
    LOAN_LIMITS: LOAN_LIMITS,
    loanTermMonths: loanTermMonths,
    loanPlan: loanPlan,
    compareLoan: compareLoan,
    // 예·적금 이자
    SAVINGS_TYPES: SAVINGS_TYPES,
    SAVINGS_METHODS: SAVINGS_METHODS,
    SAVINGS_METHOD_KEYS: SAVINGS_METHOD_KEYS,
    SAVINGS_TAX_TYPES: SAVINGS_TAX_TYPES,
    SAVINGS_TAX_KEYS: SAVINGS_TAX_KEYS,
    SAVINGS_LIMITS: SAVINGS_LIMITS,
    savingsTaxParts: savingsTaxParts,
    savingsPlan: savingsPlan,
    savingsCalc: savingsCalc,
    // 연금저축·IRP
    PENSION_LIMITS: PENSION_LIMITS,
    PENSION_CREDIT: PENSION_CREDIT,
    PENSION_PAYOUT_TAX: PENSION_PAYOUT_TAX,
    pensionBracketOf: pensionBracketOf,
    pensionPayoutTaxOf: pensionPayoutTaxOf,
    pensionCredit: pensionCredit,
    pensionCalc: pensionCalc,
    // 연말정산 (카드 소득공제·월세 세액공제)
    CARD_DEDUCTION: CARD_DEDUCTION,
    cardDeductionCalc: cardDeductionCalc,
    rentCreditCalc: rentCreditCalc,
    // 연말정산 환급·추가납부 모의 계산
    YEAREND: YEAREND,
    yearendInsuranceEstimate: yearendInsuranceEstimate,
    yearendPaidEstimate: yearendPaidEstimate,
    yearendSettlement: yearendSettlement,
    // 주담대 DSR·스트레스 DSR
    DSR_REGIONS: DSR_REGIONS,
    DSR_RATE_TYPES: DSR_RATE_TYPES,
    DSR_METHODS: DSR_METHODS,
    DSR_SECTORS: DSR_SECTORS,
    DSR_LIMITS: DSR_LIMITS,
    DSR_STRESS: DSR_STRESS,
    dsrStressOf: dsrStressOf,
    dsrAnnualPayment: dsrAnnualPayment,
    dsrMaxPrincipal: dsrMaxPrincipal,
    dsrLimit: dsrLimit,
    // 부동산 취득세·중개보수
    ACQ_TAX: ACQ_TAX,
    ACQ_HOUSES: ACQ_HOUSES,
    standardAcqRatePct: standardAcqRatePct,
    acquisitionTaxOf: acquisitionTaxOf,
    BROKER_BANDS: BROKER_BANDS,
    BROKER_VAT: BROKER_VAT,
    brokerDealAmount: brokerDealAmount,
    brokerageFeeOf: brokerageFeeOf,
    realestateCalc: realestateCalc,
    // 증여세·상속세
    GIFT_TAX: GIFT_TAX,
    GIFT_DEDUCTIONS: GIFT_DEDUCTIONS,
    INHERITANCE_TAX: INHERITANCE_TAX,
    bracketTaxOf: bracketTaxOf,
    giftTaxOf: giftTaxOf,
    inheritanceTaxOf: inheritanceTaxOf,
    giftEstateCalc: giftEstateCalc,
    // 양도소득세
    CAPITAL_GAIN: CAPITAL_GAIN,
    CAPITAL_ASSETS: CAPITAL_ASSETS,
    CAPITAL_METHOD_LABELS: CAPITAL_METHOD_LABELS,
    capitalAssetOf: capitalAssetOf,
    capitalBracketTax: capitalBracketTax,
    capitalShortRatePct: capitalShortRatePct,
    capitalTable1RatePct: capitalTable1RatePct,
    capitalLthdOf: capitalLthdOf,
    capitalGainTax: capitalGainTax,
    // 종합소득세(N잡)
    COMPREHENSIVE: COMPREHENSIVE,
    BIZ_TYPES: BIZ_TYPES,
    bizTypeOf: bizTypeOf,
    personalDeductionOf: personalDeductionOf,
    bizExpenseOf: bizExpenseOf,
    salaryOnlySettlement: salaryOnlySettlement,
    comprehensiveSettlement: comprehensiveSettlement,
    // 자동차세 연납 · 취득세
    CAR_TAX: CAR_TAX,
    CAR_ACQ: CAR_ACQ,
    carTaxTierOf: carTaxTierOf,
    carTaxCalc: carTaxCalc,
    carTypeOf: carTypeOf,
    carAcqCalc: carAcqCalc,
    // 건강보험료 피부양자 · 임의계속가입
    INSURANCE: INSURANCE,
    PROPERTY_POINTS: PROPERTY_POINTS,
    propertyGradeOf: propertyGradeOf,
    dependentCheck: dependentCheck,
    regionalPremium: regionalPremium,
    voluntaryContinue: voluntaryContinue,
    insuranceCompare: insuranceCompare,
    // 부가가치세 (vat.html)
    VAT: VAT,
    VAT_INDUSTRIES: VAT.industries,
    vatIndustryOf: vatIndustryOf,
    vatSplit: vatSplit,
    vatCalc: vatCalc,
    // 근로장려금·자녀장려금 (eitc.html)
    EITC: EITC,
    eitcHouseholdOf: eitcHouseholdOf,
    eitcSegmentOf: eitcSegmentOf,
    eitcBaseCalc: eitcBaseCalc,
    eitcChildPerChild: eitcChildPerChild,
    eitcDecide: eitcDecide,
    eitcCalc: eitcCalc,
    // 정책대출 비교 (housing-loan.html)
    HOUSING_LOAN: HOUSING_LOAN,
    hlSchedule: hlSchedule,
    hlDtiLimit: hlDtiLimit,
    housingLoanCalc: housingLoanCalc,
    // 부동산 중개수수료·취득세·등기비용 통합 (real-estate-fee.html)
    RE_FEE: RE_FEE,
    legalBasicFee: legalBasicFee,
    stampTaxOf: stampTaxOf,
    bondPurchaseOf: bondPurchaseOf,
    brokerFeeUnified: brokerFeeUnified,
    acqTaxUnified: acqTaxUnified,
    registrationRefOf: registrationRefOf,
    realEstateFeeCalc: realEstateFeeCalc,
    // 4대보험료 비교 (four-insurance.html)
    FOUR_INS: FOUR_INS,
    fourInsIndustryOf: fourInsIndustryOf,
    fourInsSizeOf: fourInsSizeOf,
    fourInsuranceCalc: fourInsuranceCalc,
    // 전세사기 위험도·전세보증보험료 (jeonse-safety.html)
    JEONSE: JEONSE,
    jeonseSafetyCalc: jeonseSafetyCalc,
    // ISA·청년도약·청년미래·청년내일저축 만기 비교 (isa-youth.html)
    ISA_YOUTH: ISA_YOUTH,
    isaYouthSimpleInterest: isaYouthSimpleInterest,
    isaYouthLeapMonthly: isaYouthLeapMonthly,
    isaYouthCalc: isaYouthCalc,
    // 대환대출 갈아타기 손익분기 (refinance.html)
    REFINANCE: REFINANCE,
    refinanceStampTaxOf: refinanceStampTaxOf,
    refinanceCalc: refinanceCalc,
    // 전세 vs 월세·반전세 손익 비교 (rent-vs-jeonse.html)
    RENT_VS: RENT_VS,
    rentVsJeonseCalc: rentVsJeonseCalc,
    // 연봉 인상률·성과급 실수령액 (salary-raise.html)
    SALARY_RAISE: SALARY_RAISE,
    salaryRaiseCalc: salaryRaiseCalc,
    // 신용카드 vs 체크카드 소득공제 최적화 (card-deduction.html)
    CARD_OPT: CARD_OPT,
    estimatedMarginalRatePct: estimatedMarginalRatePct,
    deductionTaxSaveOf: deductionTaxSaveOf,
    cardDeductionOptimizeCalc: cardDeductionOptimizeCalc,
    // 주택청약 가점·특별공급·청약저축 소득공제 (subscription-score.html)
    SUBSCRIPTION: SUBSCRIPTION,
    subscriptionNoHouseOf: subscriptionNoHouseOf,
    subscriptionDependentsOf: subscriptionDependentsOf,
    subscriptionAccountOf: subscriptionAccountOf,
    subscriptionSpouseAccountOf: subscriptionSpouseAccountOf,
    subscriptionScoreCalc: subscriptionScoreCalc,
    // 건보료 피부양자 탈락·지역가입자 전환 (health-ins-dep.html)
    healthInsDepCalc: healthInsDepCalc,
    // 금융소득종합과세 (fin-income-tax.html)
    FIN_TAX: FIN_TAX,
    taxBracketDetail: taxBracketDetail,
    finIncomeTaxCalc: finIncomeTaxCalc,
    // 육아휴직 급여·6+6 부모육아휴직제·부모급여 (parental-leave.html)
    PARENTAL: PARENTAL,
    parentalGeneralMonth: parentalGeneralMonth,
    parentalSixSixMonth: parentalSixSixMonth,
    parentalLeaveCalc: parentalLeaveCalc,
    // 카드 할부 vs 일시불·리볼빙 비교 (installment-vs-cash.html)
    INSTALLMENT: INSTALLMENT,
    installmentSchedule: installmentSchedule,
    installmentCalc: installmentCalc,
    // 연금저축·IRP 세액공제·수령세율 (pension-tax.html)
    PENSION_TAX: PENSION_TAX,
    pensionTaxCalc: pensionTaxCalc,
    // 1세대 1주택 양도세 비과세·생애최초 취득세 감면 (housing-tax-benefit.html)
    HOUSING_BENEFIT: HOUSING_BENEFIT,
    housingTaxBenefitTransfer: housingTaxBenefitTransfer,
    housingTaxBenefitFirst: housingTaxBenefitFirst,
    housingTaxBenefitCalc: housingTaxBenefitCalc,
    // 차량 할부 vs 리스 vs 장기렌트 총비용 비교 (car-finance.html)
    CAR_FINANCE: CAR_FINANCE,
    carFinanceCalc: carFinanceCalc,
    // 중소기업 취업자 소득세 감면 (sme-tax-reduction.html)
    SME_TAX: SME_TAX,
    smeTypeOf: smeTypeOf,
    smeReductionFor: smeReductionFor,
    smeTaxReductionCalc: smeTaxReductionCalc,
    // 퇴직연금 DB형 vs DC형 vs IRP 비교 (retirement-pension.html)
    RETIREMENT_PENSION: RETIREMENT_PENSION,
    retirementPensionReductionOf: retirementPensionReductionOf,
    retireIncomeTaxOf: retireIncomeTaxOf,
    retirementPensionCalc: retirementPensionCalc,
    // 상속·증여 절세 분할 시뮬레이터 (gift-tax-plan.html)
    GIFT_PLAN: GIFT_PLAN,
    giftPlanShares: giftPlanShares,
    giftPlanTaxOf: giftPlanTaxOf,
    giftTaxPlanCalc: giftTaxPlanCalc,
    // 대출 중도상환수수료 · 갈아타기 실익 (prepayment-fee.html)
    PREPAYMENT: PREPAYMENT,
    prepaymentFeeOf: prepaymentFeeOf,
    prepaymentFeeCalc: prepaymentFeeCalc,
    // 월 상환액 기준 대출 한도 역산 (mortgage-reverse.html)
    MORTGAGE_REVERSE: MORTGAGE_REVERSE,
    mortgageReversePrincipal: mortgageReversePrincipal,
    mortgageReverseCalc: mortgageReverseCalc,
    // 해외주식 양도소득세·연말 손익통산 절세 (overseas-stock-tax.html)
    OVERSEAS_STOCK: OVERSEAS_STOCK,
    overseasStockTaxOf: overseasStockTaxOf,
    overseasStockTaxCalc: overseasStockTaxCalc,
    // 연차수당·미사용 연차 보상금 (annual-leave-pay.html)
    ANNUAL_LEAVE: ANNUAL_LEAVE,
    annualLeaveDaysOf: annualLeaveDaysOf,
    annualLeaveAccrual: annualLeaveAccrual,
    annualLeavePayCalc: annualLeavePayCalc,
    // 월세 세액공제·전세대출 이자 소득공제 비교 (rent-tax-credit.html)
    RENT_TAX_CREDIT: RENT_TAX_CREDIT,
    jeonseLoanDeductCalc: jeonseLoanDeductCalc,
    rentTaxCreditCalc: rentTaxCreditCalc,
    // 학자금대출 상환 (student-loan.html)
    STUDENT_LOAN: STUDENT_LOAN,
    studentLoanIclCalc: studentLoanIclCalc,
    studentLoanRepayCalc: studentLoanRepayCalc,
    // 축의금·부의금 적정액 (congrat-money.html)
    CONGRAT: CONGRAT,
    congratMoneyCalc: congratMoneyCalc,
    // 기준 중위소득·복지 지원금 자격 (median-income.html)
    MEDIAN_INCOME: MEDIAN_INCOME,
    medianIncomeBase: medianIncomeBase,
    medianIncomeThreshold: medianIncomeThreshold,
    medianIncomeCalc: medianIncomeCalc,
    // 국내 주식 양도소득세·증권거래세·배당 실수익 (capital-gains-stock.html)
    STOCK_GAIN: STOCK_GAIN,
    stockGainMarketOf: stockGainMarketOf,
    stockGainTaxBreakdown: stockGainTaxBreakdown,
    stockGainCalc: stockGainCalc,
    // 알바 주휴수당·최저시급 실수령 (parttime-weekly.html)
    PARTTIME: PARTTIME,
    parttimeHolidayHours: parttimeHolidayHours,
    parttimeCalc: parttimeCalc,
    // 재산세·종합부동산세 보유세 (holding-tax.html)
    PROPERTY_TAX: PROPERTY_TAX,
    propertyTaxRatioPct: propertyTaxRatioPct,
    propertyTaxCalc: propertyTaxCalc,
    JONGBU_TAX: JONGBU_TAX,
    jongbuBracketTax: jongbuBracketTax,
    jongbuTaxCalc: jongbuTaxCalc,
    // 주택임대소득세 (rental-income-tax.html)
    RENTAL_TAX: RENTAL_TAX,
    rentalSeparateOf: rentalSeparateOf,
    rentalComprehensiveOf: rentalComprehensiveOf,
    rentalTaxCalc: rentalTaxCalc,
    // 부양가족 인적공제 판정 (dependent-credit.html)
    DEPENDENT_CREDIT: DEPENDENT_CREDIT,
    dependentCreditCalc: dependentCreditCalc,
    // 고향사랑기부제 세액공제·답례품 (hometown-donation.html)
    HOMETOWN_DONATION: HOMETOWN_DONATION,
    hometownCreditOf: hometownCreditOf,
    hometownDonationCalc: hometownDonationCalc,
    // 연말정산 의료비·교육비 세액공제 (medical-education-credit.html)
    MED_ED_CREDIT: MED_ED_CREDIT,
    medicalEducationMedicalOf: medicalEducationMedicalOf,
    medicalEducationEduOf: medicalEducationEduOf,
    medicalEducationCreditCalc: medicalEducationCreditCalc,
    // 기초연금 수급 자격·예상 연금액 (basic-pension.html)
    BASIC_PENSION: BASIC_PENSION,
    basicPensionCalc: basicPensionCalc,
    // 목돈 목표 적금 달성 (savings-goal.html) — 26차
    SAVINGS_GOAL: SAVINGS_GOAL,
    savingsGoalTaxOf: savingsGoalTaxOf,
    savingsGoalTaxAmount: savingsGoalTaxAmount,
    savingsGoalFactors: savingsGoalFactors,
    savingsGoalPlan: savingsGoalPlan,
    savingsGoalCalc: savingsGoalCalc,
    // 설 세뱃돈·용돈 예산·증여세 한도 (seollal-allowance.html) — 26차
    SEOLLAL_ALLOWANCE: SEOLLAL_ALLOWANCE,
    seollalAllowanceCalc: seollalAllowanceCalc,
    // 구독료·고정비 절감 복리 (fixed-cost-saving.html) — 28차
    FIXED_COST: FIXED_COST,
    fixedCostSavingCalc: fixedCostSavingCalc,
    // 비상금·생활비 버팀목 (emergency-fund.html) — 29차
    EMERGENCY_FUND: EMERGENCY_FUND,
    emergencyFundCalc: emergencyFundCalc,
    // 해외결제 카드·환전·DCC 수수료 비교 (fx-card-fee.html) — 30차
    FX_CARD_FEE: FX_CARD_FEE,
    fxCardFeeCalc: fxCardFeeCalc,
    // 공휴일·휴일근로수당 (holiday-pay.html) — 31차
    HOLIDAY_PAY: HOLIDAY_PAY,
    holidayPayCalc: holidayPayCalc,
    // 주택용 전기요금·겨울 난방비 (electricity-bill.html) — 32차
    ELECTRICITY_BILL: ELECTRICITY_BILL,
    ebBillOf: ebBillOf,
    electricityBillCalc: electricityBillCalc,
    // 전기차·하이브리드 vs 가솔린 유지비 손익분기 (ev-vs-gas.html) — 33차
    EV_VS_GAS: EV_VS_GAS,
    evAcqTaxOf: evAcqTaxOf,
    evSubsidyRatioOf: evSubsidyRatioOf,
    evYearsTextOf: evYearsTextOf,
    evVsGasCalc: evVsGasCalc,
    // 가상자산(코인) 양도소득세 (crypto-tax.html) — 34차
    CRYPTO_TAX: CRYPTO_TAX,
    cryptoYearOf: cryptoYearOf,
    cryptoHoldOf: cryptoHoldOf,
    cryptoMethodOf: cryptoMethodOf,
    cryptoGainTaxOf: cryptoGainTaxOf,
    cryptoRateTextOf: cryptoRateTextOf,
    cryptoTaxCalc: cryptoTaxCalc,
    // 실업급여(구직급여) 2026·2027 (unemployment-benefit.html) — 35차
    UNEMPLOYMENT_BENEFIT: UNEMPLOYMENT_BENEFIT,
    unemploymentBenefitYearOf: unemploymentBenefitYearOf,
    unemploymentBenefitBandOf: unemploymentBenefitBandOf,
    unemploymentBenefitDailyOf: unemploymentBenefitDailyOf,
    unemploymentBenefitCalc: unemploymentBenefitCalc,
    // 겨울 도시가스·난방비 (heating-gas-bill.html) — 36차
    HEATING_GAS: HEATING_GAS,
    hgRegionOf: hgRegionOf,
    hgDiscountOf: hgDiscountOf,
    hgGasChargeOf: hgGasChargeOf,
    hgBillOf: hgBillOf,
    heatingGasCalc: heatingGasCalc,
    // K-패스(모두의카드)·기후동행패스 교통비 비교 (kpass-compare.html) — 37차
    K_PASS: K_PASS,
    kpTypeOf: kpTypeOf,
    kpRegionOf: kpRegionOf,
    kpEffTypeOf: kpEffTypeOf,
    kpBreakEvenOf: kpBreakEvenOf,
    kpOptionOf: kpOptionOf,
    kpassCalc: kpassCalc,
    // 가정용 상·하수도요금·물이용부담금 (water-bill.html) — 38차
    WATER_BILL: WATER_BILL,
    wbRegionOf: wbRegionOf,
    wbSewerOf: wbSewerOf,
    wbUsageChargeOf: wbUsageChargeOf,
    wbDiscountOf: wbDiscountOf,
    wbBillOf: wbBillOf,
    waterBillCalc: waterBillCalc,
    // 이사·퇴거 정산·장기수선충당금 반환 (moveout-settlement.html) — 39차
    MOVEOUT: MOVEOUT,
    moDateOf: moDateOf,
    moDaysInMonth: moDaysInMonth,
    moDaysBetween: moDaysBetween,
    moMonthCalc: moMonthCalc,
    moRateOf: moRateOf,
    moTypeOf: moTypeOf,
    moFeeOf: moFeeOf,
    moOverdueOf: moOverdueOf,
    moCoreCalc: moCoreCalc,
    moveoutCalc: moveoutCalc,
    // 2027 출산·육아 정부지원금 통합 타임라인 (child-benefit.html) — 40차
    CHILD_BENEFIT: CHILD_BENEFIT,
    cbRankOf: cbRankOf,
    cbRegionOf: cbRegionOf,
    cbYmAdd: cbYmAdd,
    cbPad2: cbPad2,
    cbYmText: cbYmText,
    cbSchoolFebMonth: cbSchoolFebMonth,
    cbCoreCalc: cbCoreCalc,
    childBenefitCalc: childBenefitCalc,
    // 2027 내 돈 뭐 바뀌지? 1분 진단기 (check-2027.html) — 46차
    CHECK2027: CHECK2027,
    check2027Calc: check2027Calc,
    // 유틸
    floorTo: floorTo
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Calc;
  } else {
    root.Calc = Calc;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
