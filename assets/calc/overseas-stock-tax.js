/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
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
var netRealized = realizedTotal + domestic;
var taxableBefore = Math.max(0, netRealized - deduct);
var deductionUsedBefore = Math.min(Math.max(0, netRealized), deduct);
var before = overseasStockTaxOf(taxableBefore);
var harvestPnl = 0;
for (var k = 0; k < holdingRows.length; k++) harvestPnl += holdingRows[k].soldPnl;
var netAfter = netRealized + harvestPnl;
var taxableAfter = Math.max(0, netAfter - deduct);
var deductionUsedAfter = Math.min(Math.max(0, netAfter), deduct);
var after = overseasStockTaxOf(taxableAfter);
var saving = before.total - after.total;
var savingRatePct = before.total > 0 ? saving / before.total * 100 : 0;
var allLossPnl = 0;
for (var a = 0; a < holdingRows.length; a++) {
if (holdingRows[a].pnl < 0) allLossPnl += holdingRows[a].pnl;
}
var netAll = netRealized + allLossPnl;
var taxableAll = Math.max(0, netAll - deduct);
var all = overseasStockTaxOf(taxableAll);
var savingAll = before.total - all.total;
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
Calc.OVERSEAS_STOCK = OVERSEAS_STOCK;
Calc.overseasStockTaxOf = overseasStockTaxOf;
Calc.overseasStockTaxCalc = overseasStockTaxCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
