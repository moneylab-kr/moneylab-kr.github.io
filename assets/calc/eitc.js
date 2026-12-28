/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, comma = S.comma;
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
function eitcBaseCalc(h, income) {
var segment = eitcSegmentOf(h, income);
if (segment === 'none') return { amount: 0, segment: segment };
var amt;
if (segment === 'ramp') amt = h.max * income / h.rampEnd;
else if (segment === 'flat') amt = h.max;
else amt = h.max * (h.incomeLimit - income) / (h.incomeLimit - h.flatEnd);
return { amount: eitcFloor10(amt), segment: segment };
}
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
function eitcDecide(amount, segment) {
if (amount < EITC.minAmount) return 0;
if (segment === 'ramp' && amount < EITC.minRamp) return EITC.minRamp;
if (segment === 'taper' && amount < EITC.minTaper) return EITC.minTaper;
return eitcFloor10(amount);
}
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
var eitcIncomeOk = totalIncome < h.incomeLimit;
var eitcEligible = income > 0 && eitcIncomeOk && !propertyOverLimit;
var ebase = eitcBaseCalc(h, income);
var eitcRaw = ebase.amount;
var eitcAfterProperty = eitcFloor10(eitcRaw * propertyFactor);
var eitcAfterLate = eitcFloor10(eitcAfterProperty * lateFactor);
var eitcFinal = eitcEligible ? eitcDecide(eitcAfterLate, ebase.segment) : 0;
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
Calc.EITC = EITC;
Calc.eitcHouseholdOf = eitcHouseholdOf;
Calc.eitcSegmentOf = eitcSegmentOf;
Calc.eitcBaseCalc = eitcBaseCalc;
Calc.eitcChildPerChild = eitcChildPerChild;
Calc.eitcDecide = eitcDecide;
Calc.eitcCalc = eitcCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
