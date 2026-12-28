/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won;
var CAPITAL_GAIN = {
basicDeduction: 2500000,
highPriceThreshold: 1200000000,
localTaxRatePct: 10,
maxHoldMonths: 1200,
surchargePct: { two: 20, three: 30 },
surchargeEnd: '2026-05-09',   // 중과 유예 마지막 날 — 2026-05-10 이후 양도분부터 중과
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
function capitalTable1RatePct(holdMonths) {
if (holdMonths < 36) return 0;
var years = Math.floor(holdMonths / 12);
return Math.min(30, 6 + (years - 3) * 2);
}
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
Calc.CAPITAL_GAIN = CAPITAL_GAIN;
Calc.CAPITAL_ASSETS = CAPITAL_ASSETS;
Calc.CAPITAL_METHOD_LABELS = CAPITAL_METHOD_LABELS;
Calc.capitalBracketTax = capitalBracketTax;
Calc.capitalShortRatePct = capitalShortRatePct;
Calc.capitalTable1RatePct = capitalTable1RatePct;
Calc.capitalLthdOf = capitalLthdOf;
Calc.capitalGainTax = capitalGainTax;
})(typeof globalThis !== 'undefined' ? globalThis : this);
