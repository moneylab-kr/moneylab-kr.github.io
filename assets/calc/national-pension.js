/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won;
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
function pensionPayoutFactor(insuredMonths) {
var m = Math.max(0, toNum(insuredMonths, 0));
if (m < 120) return 0;
if (m < 240) return 0.5 + (m - 120) * (0.05 / 12);
return 1 + (m - 240) * (0.05 / 12);
}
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
Calc.NATIONAL_PENSION = NATIONAL_PENSION;
Calc.PENSION_BREAK_AGES = PENSION_BREAK_AGES;
Calc.pensionAgeBandOf = pensionAgeBandOf;
Calc.pensionPayoutFactor = pensionPayoutFactor;
Calc.nationalPensionCalc = nationalPensionCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
