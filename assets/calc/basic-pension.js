/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, comma = S.comma;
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
Calc.BASIC_PENSION = BASIC_PENSION;
Calc.basicPensionCalc = basicPensionCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
