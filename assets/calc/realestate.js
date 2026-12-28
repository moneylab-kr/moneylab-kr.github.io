/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
function roundTo10(n) {
if (!isFinite(n)) return 0;
return Math.round(n / 10) * 10;
}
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
function brokerDealAmount(input) {
input = input || {};
var deposit = won(nonNeg(input.deposit));
var monthlyRent = won(nonNeg(input.monthlyRent));
if (monthlyRent <= 0) {
return { amount: deposit, factor: 0, converted: false, by100: deposit };
}
var by100 = deposit + monthlyRent * 100;
if (by100 < 50000000) {
return { amount: deposit + monthlyRent * 70, factor: 70, converted: true, by100: by100 };
}
return { amount: by100, factor: 100, converted: true, by100: by100 };
}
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
Calc.ACQ_TAX = ACQ_TAX;
Calc.ACQ_HOUSES = ACQ_HOUSES;
Calc.standardAcqRatePct = standardAcqRatePct;
Calc.acquisitionTaxOf = acquisitionTaxOf;
Calc.BROKER_BANDS = BROKER_BANDS;
Calc.BROKER_VAT = BROKER_VAT;
Calc.brokerDealAmount = brokerDealAmount;
Calc.brokerageFeeOf = brokerageFeeOf;
Calc.realestateCalc = realestateCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
