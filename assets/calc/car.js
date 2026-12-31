/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, floorTo = S.floorTo, won = S.won, comma = S.comma;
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
evLimits: { 2026: 1400000, 2027: 900000, 2028: 700000, 2029: 700000 },
evUntilYear: 2029,
hydrogenLimit: 1400000,
hydrogenUntilYear: 2027,
multiChild3Limit: 1400000,
multiChild2Limit: 700000,
multiChildUntilYear: 2027,
bondDiscountDefaultPct: 6    // 시세에 따라 매일 달라지는 예시값
};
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
note: year === 2026 ? '2026.12.31까지 취득분(인도일·잔금일 중 빠른 날)' : year + '년 취득분 · 2026-12-29 국회 본회의 통과·공포 전(2026-12-31 18시 기준)' });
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
warnings.push('전기차 취득세 140만 원 감면은 2026년 12월 31일까지 취득분(인도일·잔금일 중 빠른 날)에 적용됩니다. 2027년 취득분부터는 2026-12-29 국회 본회의를 통과한 지방세특례제한법 개정안(공포 전, 2026-12-31 18시 기준, 오후 4~5시 정부 이송 마감 경과)에 따라 2027년 90만 원, 2028~2029년 70만 원으로 줄어 연장됩니다. 다만 12월 31일 안에 공포되지 않으면 현행 감면이 일몰해 2027년 1월 1일 취득분부터 감면은 0원이 됩니다.');
}
if (typeKey === 'ev' && year >= 2027 && year <= 2029) {
warnings.push(year + '년 전기차 취득세 감면은 2026-12-29 국회 본회의를 통과한 지방세특례제한법 개정안(대안 2224184 · 공포 전, 2026-12-31 18시 기준, 오후 4~5시 정부 이송 마감 경과) 기준 ' + comma(T.evLimits[year] / 10000) + '만 원 한도입니다(2029년 12월 31일까지 취득분). 12월 31일 안에 공포되지 않으면 현행 감면이 일몰해 2027년 1월 1일 취득분부터 감면은 0원이 됩니다.');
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
Calc.CAR_TAX = CAR_TAX;
Calc.CAR_ACQ = CAR_ACQ;
Calc.carTaxTierOf = carTaxTierOf;
Calc.carTaxCalc = carTaxCalc;
Calc.carAcqCalc = carAcqCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
