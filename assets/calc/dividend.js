/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won;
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
function taxOnCumulative(cumulativeGross, account) {
var acc = accountOf(account);
var taxable = Math.max(0, cumulativeGross - acc.exemption);
return won(taxable * acc.taxRate);
}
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
monthlyGrossFirst: rows.length ? won(rows[0].dividendGrossYear / 12) : 0,
monthlyNetFirst: rows.length ? won(rows[0].dividendNetYear / 12) : 0
};
}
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
function isaSaving(comparison, accountKey) {
var base = comparison.general.taxTotal;
var target = comparison[accountKey] || comparison.general;
return {
taxSaving: base - target.taxTotal,
dividendExtra: target.dividendNet - comparison.general.dividendNet,
valueExtra: target.finalValue - comparison.general.finalValue
};
}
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
principalRounded: Math.ceil(principal / 10000) * 10000,
taxYearly: won(grossYearly - netYearly)
};
}
var DIVIDEND_TAX_TYPES = {
general: { key: 'general', label: '일반계좌 15.4%', shortLabel: '일반 15.4%', account: 'general', ratePct: 15.4 },
us: { key: 'us', label: '미국 직투 15%', shortLabel: '미국 15%', account: 'generalUS', ratePct: 15 },
isa: { key: 'isa', label: 'ISA 9.9%', shortLabel: 'ISA 9.9%', account: 'isa200', ratePct: 9.9 }
};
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
var DIVIDEND_THRESHOLDS = {
healthInsurance: 10000000,  // 건보료 추가 부과 기준
comprehensive: 20000000     // 금융소득종합과세 기준
};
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
netYieldPct: buyAmount > 0 ? (netDividend / buyAmount) * 100 : 0,
hasPrice: hasPrice,
currentPrice: won(currentPrice),
appraisal: appraisal,
pricePnl: pricePnl,
pricePnlPct: buyAmount > 0 ? (pricePnl / buyAmount) * 100 : 0,
totalReturnPct: buyAmount > 0 ? ((grossDividend + pricePnl) / buyAmount) * 100 : 0,
totalReturnNetPct: buyAmount > 0 ? ((netDividend + pricePnl) / buyAmount) * 100 : 0,
finalValue: buyAmount + netDividend + pricePnl
};
}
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
exDate: formatISODate(exMs),
exWeekday: WEEKDAY_KO[new Date(exMs).getUTCDay()],
lastBuyDate: formatISODate(lastBuyMs),
lastBuyWeekday: WEEKDAY_KO[new Date(lastBuyMs).getUTCDay()],
today: todayBase === null ? null : formatISODate(todayBase),
daysToLastBuy: daysToLastBuy,
daysToEx: daysToEx
};
}
Calc.ACCOUNTS = ACCOUNTS;
Calc.simulateDividend = simulateDividend;
Calc.compareAccounts = compareAccounts;
Calc.isaSaving = isaSaving;
Calc.requiredPrincipal = requiredPrincipal;
Calc.taxOnCumulative = taxOnCumulative;
Calc.DIVIDEND_THRESHOLDS = DIVIDEND_THRESHOLDS;
Calc.dividendThresholdCheck = dividendThresholdCheck;
Calc.DIVIDEND_TAX_TYPES = DIVIDEND_TAX_TYPES;
Calc.targetDividendPlan = targetDividendPlan;
Calc.DIVIDEND_MARKETS = DIVIDEND_MARKETS;
Calc.dividendYieldCalc = dividendYieldCalc;
Calc.SETTLEMENT_MARKETS = SETTLEMENT_MARKETS;
Calc.dividendExDateCalc = dividendExDateCalc;
Calc.shiftBusinessDays = shiftBusinessDays;
Calc.parseISODate = parseISODate;
Calc.formatISODate = formatISODate;
})(typeof globalThis !== 'undefined' ? globalThis : this);
