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
var acqTax = roundTo10(price * 40000 / 1000000);
var eduTax = roundTo10(price * 4000 / 1000000);
var ruralTax = roundTo10(price * 2000 / 1000000);
var ofRelief = 0, ofReliefLimit = 0, ofReliefEligible = false, ofReliefRatio = 0;
if (propertyType === 'officetel' && input.firstTime && price > 0 && price <= ACQ_TAX.firstTimeMaxPrice) {
var isMetroRegion = (input.region === 'seoul' || input.region === 'incheon' || input.region === 'gyeonggi' || input.region === 'metro');
var smallOfficetel = !!input.small60 && price <= (isMetroRegion ? 600000000 : 300000000);
ofReliefLimit = (input.under40 || input.popDecline || smallOfficetel) ? ACQ_TAX.reliefSmall : ACQ_TAX.reliefNormal;
ofReliefEligible = true;
ofRelief = Math.min(ofReliefLimit, acqTax);
ofReliefRatio = acqTax > 0 ? ofRelief / acqTax : 0;
eduTax = roundTo10(price * 4000 / 1000000 * (1 - ofReliefRatio));
var ofRuralRelief = roundTo10(ofRelief * ACQ_TAX.reliefRuralPct / 100);
ruralTax += ofRuralRelief;
notes.push('생애최초 오피스텔 감면은 2026-12-29 국회 본회의 통과·공포 전(2026-12-31 18시 기준, 2027.1.1. 이후 취득분) 기준입니다. 감면액의 20%(' + comma(ofRuralRelief) + '원)는 농어촌특별세로 다시 부과됩니다.');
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
warnings.push('생애최초 오피스텔 감면은 2026-12-29 국회 본회의 통과·공포 전(2026-12-31 18시 기준, 2027.1.1. 이후 취득분) 기준 ' + comma(acq.reliefLimit / 10000) + '만 원 한도입니다. 감면액의 20%(' + comma(acq.ruralTax - roundTo10(price * 2000 / 1000000)) + '원)는 농어촌특별세로 다시 부과됩니다.');
}
if (f.firstTime && propertyType === 'officetel') {
warnings.push('생애최초 오피스텔 감면은 2026-12-29 국회 본회의 통과·공포 전(2026-12-31 18시 기준)으로 2027년 1월 1일 이후 취득분부터 적용됩니다. 2026년 12월 31일까지 취득분은 종전 기준(주택만 대상)입니다.');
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
Calc.ACQ_TAX = ACQ_TAX;
Calc.ACQ_HOUSES = ACQ_HOUSES;
Calc.standardAcqRatePct = standardAcqRatePct;
Calc.acquisitionTaxOf = acquisitionTaxOf;
Calc.BROKER_BANDS = BROKER_BANDS;
Calc.RE_FEE = RE_FEE;
Calc.legalBasicFee = legalBasicFee;
Calc.stampTaxOf = stampTaxOf;
Calc.bondPurchaseOf = bondPurchaseOf;
Calc.brokerFeeUnified = brokerFeeUnified;
Calc.acqTaxUnified = acqTaxUnified;
Calc.registrationRefOf = registrationRefOf;
Calc.realEstateFeeCalc = realEstateFeeCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
