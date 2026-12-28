/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won;
var PARENTAL = {
year: 2026,
maxMonths: 18,
floor: 700000,
general: [
{ from: 1, to: 3, ratePct: 100, cap: 2500000 },
{ from: 4, to: 6, ratePct: 100, cap: 2000000 },
{ from: 7, to: 18, ratePct: 80, cap: 1600000 }
],
sixSixCaps: [2500000, 2500000, 3000000, 3500000, 4000000, 4500000],
benefit: { none: 0, age0: 1000000, age1: 500000 },
benefitLabels: { none: '포함하지 않음', age0: '만 0세 월 100만 원', age1: '만 1세 월 50만 원' },
singleParentFirst3Cap: 3000000,
afterPay: 0,
orderLabels: { first: '내가 먼저 사용(첫 번째 부모)', second: '배우자 다음 사용(두 번째 부모)' }
};
function parentalGeneralMonth(wage, month) {
var w = won(nonNeg(wage));
var m = Math.max(1, Math.round(toNum(month, 1)));
var band = PARENTAL.general[PARENTAL.general.length - 1];
for (var i = 0; i < PARENTAL.general.length; i++) {
if (m >= PARENTAL.general[i].from && m <= PARENTAL.general[i].to) {
band = PARENTAL.general[i];
break;
}
}
var raw = w * band.ratePct / 100;
var amount = Math.min(raw, band.cap);
if (amount < PARENTAL.floor) amount = PARENTAL.floor;
return {
amount: won(amount),
raw: won(raw),
ratePct: band.ratePct,
cap: band.cap,
capped: raw > band.cap,
floored: raw < PARENTAL.floor
};
}
function parentalSixSixMonth(wage, month, commonMonths) {
var w = won(nonNeg(wage));
var m = Math.max(1, Math.round(toNum(month, 1)));
var common = Math.max(0, Math.min(6, Math.round(toNum(commonMonths, 0))));
if (m <= 6 && m <= common) {
var cap = PARENTAL.sixSixCaps[m - 1];
var amount = Math.min(w, cap);
if (amount < PARENTAL.floor) amount = PARENTAL.floor;
return {
applied: true,
amount: won(amount),
raw: w,
ratePct: 100,
cap: cap,
capped: w > cap,
floored: w < PARENTAL.floor
};
}
var g = parentalGeneralMonth(w, m);
g.applied = false;
return g;
}
function parentalLeaveCalc(input) {
input = input || {};
var P = PARENTAL;
var warnings = [];
var wage = won(nonNeg(input.wage));
var monthsRaw = Math.round(toNum(input.months, 12));
if (!isFinite(monthsRaw) || monthsRaw < 1) monthsRaw = 1;
var months = Math.min(P.maxMonths, monthsRaw);
if (monthsRaw > P.maxMonths) {
warnings.push('육아휴직 급여는 최대 18개월(부모 모두 3개월 이상 사용 등 요건 충족 시 1년 6개월)까지 지급됩니다. 18개월로 계산했습니다.');
}
var use66 = input.use66 === undefined ? true : !!input.use66;
var spouseMonths = Math.max(0, Math.min(18, Math.round(toNum(input.spouseMonths, 0))));
var order = String(input.order) === 'second' ? 'second' : 'first';
var netInput = won(nonNeg(input.net));
var benefitKey = String(input.benefit || 'none');
if (!Object.prototype.hasOwnProperty.call(P.benefit, benefitKey)) benefitKey = 'none';
if (wage <= 0) {
return {
valid: false,
year: P.year,
warnings: ['월 통상임금을 입력하면 육아휴직 급여와 6+6 부모육아휴직제 수령액을 계산합니다.']
};
}
var commonMonths = use66 ? Math.min(months, spouseMonths, 6) : 0;
var sixSixActive = use66 && commonMonths > 0;
var benefitMonthly = P.benefit[benefitKey] || 0;
var schedule = [];
var generalTotal = 0, sixSixTotal = 0;
var first6General = 0, first6Six = 0, after7General = 0, after7Six = 0;
var peak = 0, peakMonth = 1;
for (var m = 1; m <= months; m++) {
var g = parentalGeneralMonth(wage, m);
var s = parentalSixSixMonth(wage, m, commonMonths);
generalTotal += g.amount;
sixSixTotal += s.amount;
if (m <= 6) { first6General += g.amount; first6Six += s.amount; }
else { after7General += g.amount; after7Six += s.amount; }
var chosen = sixSixActive ? s : g;
if (chosen.amount > peak) { peak = chosen.amount; peakMonth = m; }
schedule.push({
month: m,
general: g,
sixSix: s,
amount: chosen.amount,
benefit: benefitMonthly,
cashflow: chosen.amount + benefitMonthly
});
}
var selectedTotal = sixSixActive ? sixSixTotal : generalTotal;
var sixSixDiff = sixSixTotal - generalTotal;
var benefitTotal = benefitMonthly * months;
var householdTotal = selectedTotal + benefitTotal;
var avgMonthly = won(selectedTotal / months);
var avgCashflow = won(householdTotal / months);
var firstCashflow = schedule[0].cashflow;
var refNet = netInput > 0 ? netInput : wage;
var replacementPct = refNet > 0 ? avgMonthly / refNet * 100 : 0;
var firstMonthReplacementPct = refNet > 0 ? schedule[0].amount / refNet * 100 : 0;
var grossReplacementPct = wage > 0 ? avgMonthly / wage * 100 : 0;
if (use66 && spouseMonths <= 0) {
warnings.push('6+6 부모육아휴직제는 부모 모두 같은 자녀에 대해 육아휴직을 사용해야 적용됩니다. 배우자 사용 개월이 0이라 일반 육아휴직 기준으로 계산했습니다.');
} else if (sixSixActive && commonMonths < Math.min(6, months)) {
warnings.push('부모가 공통으로 사용한 ' + commonMonths + '개월까지만 6+6 부모육아휴직제 상한(최대 월 450만 원)이 적용되고, 그 이후 개월은 일반 육아휴직 기준(4~6개월 상한 200만·7개월 이후 160만 원)으로 계산했습니다.');
}
if (months > 12 && spouseMonths < 3) {
warnings.push('육아휴직을 12개월 넘게(최대 18개월) 쓰려면 같은 자녀에 대해 부모가 모두 3개월 이상 육아휴직을 사용해야 합니다(또는 한부모·중증장애 아동 요건).');
}
if (wage < P.floor) {
warnings.push('통상임금이 월 70만 원보다 낮아 법정 하한액 월 70만 원을 적용했습니다.');
}
if (sixSixActive && months > 6) {
warnings.push('6+6도 7개월째부터는 통상임금의 80%, 월 상한 160만 원(하한 70만 원)이 적용됩니다.');
}
if (sixSixActive && order === 'second') {
warnings.push('두 번째 부모도 자녀가 생후 18개월이 되기 전에 육아휴직을 시작해야 6+6 부모육아휴직제 대상입니다. 시작 뒤 자녀가 18개월을 넘겨도 첫 6개월 상한은 그대로 적용됩니다.');
}
if (benefitKey !== 'none') {
warnings.push('부모급여는 선택한 금액(' + P.benefitLabels[benefitKey] + ')이 육아휴직 기간 동안 매월 지급된다고 단순 가정했습니다. 자녀 개월 수가 바뀌거나 어린이집을 이용하면 보육료를 뺀 차액만 현금으로 지급됩니다.');
}
warnings.push('2025년 1월 1일 이후 사용분부터 사후지급금 제도가 폐지되어 육아휴직 급여 전액을 매월 지급받습니다(사후지급금 0원).');
var tips = [
'6+6 부모육아휴직제는 부모가 동시에 쓰지 않아도 되고 순서대로 써도 공통으로 사용한 개월만큼 적용됩니다. 두 번째 부모는 자녀 생후 18개월 전에 휴직을 시작해야 합니다.',
'육아휴직 급여는 고용보험 피보험 단위기간이 180일 이상이어야 받을 수 있고, 휴직 시작일 이후 1개월부터 휴직 종료일 이후 12개월 이내에 신청해야 합니다.',
'한부모 근로자는 1~3개월 상한이 월 300만 원으로 더 높습니다. 부모 모두 3개월 이상 쓰면 육아휴직 기간이 최대 1년 6개월로 늘어납니다.',
'통상임금은 실제 급여명세서와 고용센터 산정이 다를 수 있습니다. 최종 수급액은 고용24 모의계산과 관할 고용센터로 확인하세요.'
];
return {
valid: true,
year: P.year,
wage: wage,
months: months,
use66: use66,
spouseMonths: spouseMonths,
commonMonths: commonMonths,
sixSixActive: sixSixActive,
order: order,
orderLabel: P.orderLabels[order],
net: refNet,
netProvided: netInput > 0,
benefitKey: benefitKey,
benefitLabel: P.benefitLabels[benefitKey],
benefitMonthly: benefitMonthly,
benefitTotal: benefitTotal,
generalTotal: generalTotal,
sixSixTotal: sixSixTotal,
sixSixDiff: sixSixDiff,
selectedTotal: selectedTotal,
selectedIs66: sixSixActive,
first6General: first6General,
first6Six: first6Six,
after7General: after7General,
after7Six: after7Six,
avgMonthly: avgMonthly,
peak: peak,
peakMonth: peakMonth,
replacementPct: replacementPct,
firstMonthReplacementPct: firstMonthReplacementPct,
grossReplacementPct: grossReplacementPct,
firstCashflow: firstCashflow,
avgCashflow: avgCashflow,
householdTotal: householdTotal,
afterPay: P.afterPay,
verdict: sixSixActive ? '6+6 부모육아휴직제 적용' : '일반 육아휴직 급여',
floor: P.floor,
sixSixCaps: P.sixSixCaps,
tips: tips,
warnings: warnings,
schedule: schedule
};
}
Calc.PARENTAL = PARENTAL;
Calc.parentalGeneralMonth = parentalGeneralMonth;
Calc.parentalSixSixMonth = parentalSixSixMonth;
Calc.parentalLeaveCalc = parentalLeaveCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
