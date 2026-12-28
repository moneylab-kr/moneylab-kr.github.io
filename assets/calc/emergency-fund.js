/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
var EMERGENCY_FUND = {
maxRatePct: 10,
maxDependents: 6,
maxExtraMonths: 3,
minWage2027: 10700,
protectionLimit: 100000000,
targetMonthsGrid: [3, 6, 9, 12, 15],
rateGrid: [2.0, 2.5, 3.0, 3.5, 4.0],
incomeTypes: [
{ key: 'dual', label: '맞벌이 (두 사람 소득)', shortLabel: '맞벌이', baseMonths: 3 },
{ key: 'single', label: '외벌이·안정 (월급 고정)', shortLabel: '외벌이·안정', baseMonths: 6 },
{ key: 'variable', label: '프리랜서·변동소득 (3.3% 등)', shortLabel: '프리랜서·변동', baseMonths: 9 },
{ key: 'business', label: '자영업·사업소득', shortLabel: '자영업·사업', baseMonths: 12 }
],
categories: [
{ key: 'housing', label: '주거비 (월세·관리비)', hint: '월세·관리비·전세대출 이자처럼 매달 나가는 주거 비용. 원금 상환은 제외합니다.' },
{ key: 'food', label: '식비·생필품', hint: '집밥·장보기·생필품처럼 줄이기 어려운 최소 식비. 외식·배달·커피는 빼고 잡습니다.' },
{ key: 'transit', label: '교통·통신', hint: '출퇴근 교통비·기름값·휴대폰·인터넷 요금.' },
{ key: 'care', label: '보험·의료·교육', hint: '건강보험료·실손보험료·병원비·자녀 학원비·등하원 비용.' },
{ key: 'debt', label: '대출·카드 상환', hint: '신용대출·자동차 할부·카드 할부의 매달 상환액. 원리금균등 상환액을 넣습니다.' }
],
taxKeys: ['general', 'exempt'],
tax: {
general: { key: 'general', label: '일반과세 15.4%', shortLabel: '일반과세', ratePct: 15.4, note: '이자소득세 14% + 지방소득세 1.4%' },
exempt: { key: 'exempt', label: '비과세 0% (비과세종합저축 등)', shortLabel: '비과세', ratePct: 0, note: '조세특례제한법 제88조의2 — 65세 이상 기초연금 수급자·장애인 등, 1인 5,000만 원 한도' }
},
presets: {
single: { key: 'single', label: '1인 자취 (외벌이·안정)', amounts: { housing: 500000, food: 350000, transit: 150000, care: 100000, debt: 100000 }, incomeType: 'single', dependents: 0, current: 3000000, monthlySave: 300000, ratePct: 3.0 },
dual: { key: 'dual', label: '맞벌이 신혼 (2인)', amounts: { housing: 800000, food: 650000, transit: 300000, care: 250000, debt: 500000 }, incomeType: 'dual', dependents: 0, current: 5000000, monthlySave: 600000, ratePct: 3.0 },
family: { key: 'family', label: '외벌이 4인 가구', amounts: { housing: 700000, food: 900000, transit: 350000, care: 550000, debt: 500000 }, incomeType: 'single', dependents: 2, current: 6000000, monthlySave: 500000, ratePct: 3.0 },
freelance: { key: 'freelance', label: '프리랜서·1인 (변동소득)', amounts: { housing: 600000, food: 400000, transit: 180000, care: 170000, debt: 150000 }, incomeType: 'variable', dependents: 0, current: 2000000, monthlySave: 400000, ratePct: 3.0 }
}
};
function emergencyIncomeTypeOf(key) {
for (var i = 0; i < EMERGENCY_FUND.incomeTypes.length; i++) {
if (EMERGENCY_FUND.incomeTypes[i].key === key) return EMERGENCY_FUND.incomeTypes[i];
}
return EMERGENCY_FUND.incomeTypes[1];
}
function emergencyTaxOf(key) {
return EMERGENCY_FUND.tax[key] || EMERGENCY_FUND.tax.general;
}
function emergencyTaxAmount(interest, taxKey) {
var t = emergencyTaxOf(taxKey);
if (t.ratePct <= 0) return 0;
return Math.floor(Math.max(0, nonNeg(interest)) * t.ratePct / 100);
}
function emergencyMonthsTo(goal, start, save, ratePct) {
if (goal <= start) return 0;
if (save <= 0) return -1;
var i = Math.max(0, ratePct) / 100 / 12;
var bal = start, n = 0;
while (bal < goal && n < 1200) {
bal = bal * (1 + i) + save;
n++;
}
return bal >= goal ? n : -1;
}
function emergencyFundCalc(input) {
input = input || {};
var amounts = {};
var monthly = 0;
for (var q = 0; q < EMERGENCY_FUND.categories.length; q++) {
var k = EMERGENCY_FUND.categories[q].key;
var v = Math.max(0, won(nonNeg(input[k])));
amounts[k] = v;
monthly += v;
}
var type = emergencyIncomeTypeOf(input.incomeType);
var dependents = Math.round(toNum(input.dependents, 0));
if (dependents < 0) dependents = 0;
if (dependents > EMERGENCY_FUND.maxDependents) dependents = EMERGENCY_FUND.maxDependents;
var extraMonths = Math.min(EMERGENCY_FUND.maxExtraMonths, dependents);
var recMonths = type.baseMonths + extraMonths;
var current = Math.max(0, won(nonNeg(input.current)));
var monthlySave = Math.max(0, won(nonNeg(input.monthlySave)));
var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), EMERGENCY_FUND.maxRatePct));
var taxKey = EMERGENCY_FUND.tax[input.taxKey] ? input.taxKey : 'general';
var t = emergencyTaxOf(taxKey);
var annual = monthly * 12;
var target = monthly * recMonths;
var shortfall = Math.max(0, target - current);
var excess = Math.max(0, current - target);
var coveragePct = target > 0 ? current / target * 100 : 0;
var runwayNow = monthly > 0 ? current / monthly : 0;
var monthsToTarget = target <= 0 ? -1 : emergencyMonthsTo(target, current, monthlySave, ratePct);
var minWage = EMERGENCY_FUND.minWage2027;
var targetWageHours = target / minWage;
function interestAt(principal, rPct, tk) {
var gross = principal * rPct / 100;
var tax = emergencyTaxAmount(gross, tk);
return { gross: gross, tax: tax, net: gross - tax };
}
var currentAnnual = interestAt(current, ratePct, taxKey);
var targetAnnual = interestAt(target, ratePct, taxKey);
var currentMonthlyNet = Math.round(currentAnnual.net / 12);
var targetMonthlyNet = Math.round(targetAnnual.net / 12);
var targetTable = [];
for (var g = 0; g < EMERGENCY_FUND.targetMonthsGrid.length; g++) {
var gm = EMERGENCY_FUND.targetMonthsGrid[g];
var gt = monthly * gm;
var gi = interestAt(gt, ratePct, taxKey);
targetTable.push({
months: gm, target: gt,
shortfall: Math.max(0, gt - current), excess: Math.max(0, current - gt),
monthsNeeded: emergencyMonthsTo(gt, current, monthlySave, ratePct),
annualNet: gi.net, monthlyNet: Math.round(gi.net / 12),
isRecommended: gm === recMonths
});
}
var runwayRows = [
{ key: 'now', label: '지금 소득이 끊기면 (현재 비상금)', expense: monthly, months: runwayNow, isRecommended: false },
{ key: 'cut10', label: '지출 10% 줄이면', expense: Math.round(monthly * 0.9), months: monthly > 0 ? current / (monthly * 0.9) : 0, isRecommended: false },
{ key: 'cut20', label: '지출 20% 줄이면', expense: Math.round(monthly * 0.8), months: monthly > 0 ? current / (monthly * 0.8) : 0, isRecommended: false },
{ key: 'target', label: '권장 비상금을 채우면', expense: monthly, months: recMonths, isRecommended: true }
];
var rateRows = [];
for (var r = 0; r < EMERGENCY_FUND.rateGrid.length; r++) {
var rp = EMERGENCY_FUND.rateGrid[r];
var ri = interestAt(current, rp, 'general');
rateRows.push({
ratePct: rp, monthlyGross: current * rp / 100 / 12, annualGross: ri.gross,
annualTaxGeneral: ri.tax, annualNetGeneral: ri.net, annualNetExempt: ri.gross,
isCurrent: Math.abs(rp - ratePct) < 1e-9
});
}
var warnings = [];
if (monthly <= 0) {
warnings.push('월 필수 생활비를 1원 이상 입력하면 권장 비상금이 계산됩니다.');
} else {
if (monthlySave <= 0 && shortfall > 0) warnings.push('월 저축 여력이 0원이면 권장 비상금까지 걸리는 기간을 계산할 수 없습니다.');
if (current >= target) warnings.push('이미 권장 비상금(' + comma(target) + '원)을 채웠습니다. 남는 돈은 예치처를 나눠 예금자보호 한도(금융기관별 1인 1억 원)를 확인하세요.');
if (ratePct === 0) warnings.push('연 수익률이 0%면 이자 없이 원금만 모읍니다.');
if (ratePct > 5) warnings.push('연 5%가 넘는 수익률은 예·적금 금리보다 훨씬 높습니다. 비상금은 원금 손실 없는 예·적금·파킹통장·CMA에 두는 것이 원칙입니다.');
if (current > EMERGENCY_FUND.protectionLimit) warnings.push('현재 비상금이 1억 원을 넘습니다. 예금자보호는 금융기관별 1인당 원금+이자 합계 1억 원까지입니다(2025.9.1 시행).');
if (monthly >= 10000000) warnings.push('월 필수 생활비가 1,000만 원을 넘습니다. 항목별 금액을 다시 확인하세요.');
if (taxKey === 'exempt') warnings.push('비과세종합저축은 65세 이상 기초연금 수급자·장애인 등만 가입할 수 있고, 1인 5,000만 원 한도입니다(조세특례제한법 제88조의2).');
}
var verdictKey = monthly <= 0 ? 'warn' : (current >= target ? 'safe' : 'warn');
var verdictLabel;
if (monthly <= 0) verdictLabel = '월 생활비를 입력하세요';
else if (current >= target) verdictLabel = excess > 0 ? ('권장 비상금 충족 · +' + comma(excess) + '원') : '권장 비상금 충족';
else verdictLabel = '권장의 ' + (Math.round(coveragePct * 10) / 10) + '% · ' + comma(shortfall) + '원 부족';
return {
valid: monthly > 0,
amounts: amounts, monthly: monthly, annual: annual,
incomeType: type.key, incomeTypeLabel: type.label, incomeTypeShort: type.shortLabel,
baseMonths: type.baseMonths, dependents: dependents, extraMonths: extraMonths, recMonths: recMonths,
target: target, current: current, shortfall: shortfall, excess: excess, coveragePct: coveragePct,
monthlySave: monthlySave, ratePct: ratePct,
taxKey: taxKey, taxLabel: t.label, taxShort: t.shortLabel, taxRatePct: t.ratePct,
runwayNow: runwayNow, monthsToTarget: monthsToTarget,
minWage: minWage, targetWageHours: targetWageHours,
currentAnnualGross: currentAnnual.gross, currentAnnualTax: currentAnnual.tax, currentAnnualNet: currentAnnual.net,
targetAnnualGross: targetAnnual.gross, targetAnnualTax: targetAnnual.tax, targetAnnualNet: targetAnnual.net,
currentMonthlyNet: currentMonthlyNet, targetMonthlyNet: targetMonthlyNet,
targetTable: targetTable, runwayRows: runwayRows, rateRows: rateRows,
verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings
};
}
Calc.EMERGENCY_FUND = EMERGENCY_FUND;
Calc.emergencyFundCalc = emergencyFundCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
