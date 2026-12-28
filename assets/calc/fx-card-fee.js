/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, comma = S.comma;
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
function fxOptionTotals(base, p) {
var travel = Math.round(base * (1 + (p.travelSpreadPct + p.travelFeePct) / 100));
var credit = Math.round(base * (1 + (p.brandPct + p.servicePct) / 100));
var dcc = Math.round(base * (1 + p.dccPct / 100) * (1 + p.servicePct / 100));
var bankEff = p.bankSpreadPct * (1 - p.bankPrefPct / 100);
var bank = Math.round(base * (1 + bankEff / 100));
return { travel: travel, credit: credit, dcc: dcc, bank: bank, bankEffectiveSpreadPct: bankEff };
}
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
Calc.FX_CARD_FEE = FX_CARD_FEE;
Calc.fxCardFeeCalc = fxCardFeeCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
