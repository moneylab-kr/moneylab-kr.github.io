/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma, incomeTaxBracketOf = S.incomeTaxBracketOf, earnedIncomeDeduction = S.earnedIncomeDeduction;
var CARD_OPT = {
year: 2026,
rateOptions: [6, 15, 24, 35, 38, 42, 45],
incomeDeductionBasic: 1500000,
localTaxRatePct: 10,
strategyLabels: {
golden: '문턱까지 신용 + 나머지 체크 (추천)',
allCredit: '전부 신용카드',
allDebit: '전부 체크카드·현금영수증',
keepMix: '지금 비율 유지'
}
};
function estimatedMarginalRatePct(salary) {
var g = nonNeg(salary);
if (g <= 0) return 6;
var base = Math.max(0, g - earnedIncomeDeduction(g) - CARD_OPT.incomeDeductionBasic);
return incomeTaxBracketOf(base).rate * 100;
}
var RENT_TAX_CREDIT = {
salaryLimit: 80000000,
salaryHighRateLimit: 55000000,
comprehensiveLimit: 70000000,
comprehensiveHighRateLimit: 45000000,
rateHighPct: 17,
rateLowPct: 15,
rentCap: 10000000,
nextRentCap: 14000000,
youthAgeMin: 15,
youthAgeMax: 34,
localTaxRatePct: 10,
jeonseDeductRatePct: 40,
jeonseDeductCap: 4000000
};
function rentHouseholdOf(v) {
var s = String(v == null ? 'head' : v);
if (s === 'member' || s === 'owner') return s;
return 'head';
}
function jeonseLoanDeductCalc(input) {
input = input || {};
var repay = Math.max(0, toNum(input.repay, 0));
var savings = Math.max(0, Math.min(RENT_TAX_CREDIT.jeonseDeductCap, toNum(input.savings, 0)));
var ratePct = Math.max(0, Math.min(45, toNum(input.marginalRatePct, 15)));
var raw = won(repay * RENT_TAX_CREDIT.jeonseDeductRatePct / 100);
var capRemain = Math.max(0, RENT_TAX_CREDIT.jeonseDeductCap - savings);
var deduct = Math.min(raw, capRemain);
var capped = raw > capRemain;
var income = Math.round(deduct * ratePct / 100);
var local = Math.round(income * RENT_TAX_CREDIT.localTaxRatePct / 100);
return {
repay: repay,
raw: raw,
savings: savings,
capRemain: capRemain,
deduct: won(deduct),
capped: capped,
marginalRatePct: ratePct,
income: income,
local: local,
total: income + local,
valid: repay > 0
};
}
function rentTaxCreditCalc(input) {
input = input || {};
var salary = Math.max(0, toNum(input.salary, 0));
var otherIncome = Math.max(0, toNum(input.otherIncome, 0));
var rentMonthly = Math.max(0, toNum(input.rentMonthly, 0));
var months = Math.floor(Math.max(0, Math.min(12, toNum(input.months, 12))));
var household = rentHouseholdOf(input.household);
var memberEligible = !!input.memberEligible;
var houseOk = (input.houseOk == null) ? true : !!input.houseOk;
var threeKids = !!input.threeKids;
var movedIn = (input.movedIn == null) ? true : !!input.movedIn;
var age = Math.max(0, toNum(input.age, 0));
var taxDue = Math.max(0, toNum(input.taxDue, 0));
var marginalRaw = input.marginalRate;
var marginalAuto = (marginalRaw == null || marginalRaw === '' || String(marginalRaw) === 'auto');
var marginalRatePct = marginalAuto
? (salary > 0 ? estimatedMarginalRatePct(salary) : 15)
: Math.max(0, Math.min(45, toNum(marginalRaw, 15)));
var jeonseRepay = Math.max(0, toNum(input.jeonseRepay, 0));
var jeonseSavings = Math.max(0, toNum(input.jeonseSavings, 0));
if (!(salary > 0) || !(rentMonthly > 0) || !(months > 0)) {
return {
valid: false,
reason: !(salary > 0) ? 'salary' : 'rent',
salary: salary, rentMonthly: rentMonthly, months: months,
warnings: [], verdictKey: 'none', verdictLabel: '—'
};
}
var earnedDeduction = earnedIncomeDeduction(salary);
var earnedIncome = Math.max(0, salary - earnedDeduction);
var comprehensive = earnedIncome + otherIncome;
var salaryOK = salary <= RENT_TAX_CREDIT.salaryLimit;
var compOK = comprehensive <= RENT_TAX_CREDIT.comprehensiveLimit;
var incomeOK = salaryOK && compOK;
var ratePct = 0;
if (incomeOK) {
ratePct = (salary <= RENT_TAX_CREDIT.salaryHighRateLimit && comprehensive <= RENT_TAX_CREDIT.comprehensiveHighRateLimit)
? RENT_TAX_CREDIT.rateHighPct : RENT_TAX_CREDIT.rateLowPct;
}
var householdOK = household === 'head' || (household === 'member' && memberEligible);
var houseFinal = houseOk || threeKids;
var annualRent = rentMonthly * months;
var cappedRent = Math.min(annualRent, RENT_TAX_CREDIT.rentCap);
var capApplied = annualRent > RENT_TAX_CREDIT.rentCap;
var eligible = incomeOK && householdOK && houseFinal && movedIn;
var credit = eligible ? won(cappedRent * ratePct / 100) : 0;
var appliedCredit = credit;
var taxLimited = false;
if (eligible && taxDue > 0 && credit > taxDue) {
appliedCredit = taxDue;
taxLimited = true;
}
var localSave = Math.round(appliedCredit * RENT_TAX_CREDIT.localTaxRatePct / 100);
var totalSave = appliedCredit + localSave;
var youth = age >= RENT_TAX_CREDIT.youthAgeMin && age <= RENT_TAX_CREDIT.youthAgeMax;
var nextCappedRent = Math.min(annualRent, RENT_TAX_CREDIT.nextRentCap);
var nextRatePct = youth ? RENT_TAX_CREDIT.rateHighPct : ratePct;
var nextCredit = eligible ? won(nextCappedRent * nextRatePct / 100) : 0;
var jeonse = jeonseLoanDeductCalc({ repay: jeonseRepay, savings: jeonseSavings, marginalRatePct: marginalRatePct });
var hasJeonse = jeonse.deduct > 0;
var better = 'none';
if (eligible && totalSave > 0 && hasJeonse) {
better = totalSave > jeonse.total ? 'rent' : (jeonse.total > totalSave ? 'jeonse' : 'tie');
} else if (eligible && totalSave > 0) {
better = 'rent';
} else if (hasJeonse) {
better = 'jeonse';
}
var warnings = [];
if (household === 'owner') {
warnings.push('2026년 12월 31일 기준 무주택 세대가 아니면 공제 대상이 아닙니다. 연도 중 주택을 취득하면 그해 월세 전액이 공제 대상에서 빠집니다.');
}
if (household === 'member' && !memberEligible) {
warnings.push('세대원은 세대주가 주택 관련 공제(월세 세액공제·주택임차차입금·장기주택저당·청약저축)를 받지 않는 경우에만 공제받을 수 있습니다.');
}
if (!houseFinal) {
warnings.push('공제 대상 주택은 전용면적 85㎡ 이하(수도권·도시지역 외 읍·면 100㎡) 또는 기준시가 4억 원 이하입니다. 자녀·손자녀가 3명 이상이면 100㎡ 이하까지 인정됩니다.');
}
if (!movedIn) {
warnings.push('임대차계약증서 주소지와 주민등록표 등본 주소지가 같아야 합니다(전입신고 필수).');
}
if (!salaryOK) {
warnings.push('총급여가 8,000만 원을 초과해 월세 세액공제 대상이 아닙니다.');
} else if (!compOK) {
warnings.push('종합소득금액이 7,000만 원을 초과해 대상이 아닙니다(근로 외 소득 포함).');
} else if (ratePct === RENT_TAX_CREDIT.rateLowPct) {
if (salary > RENT_TAX_CREDIT.salaryHighRateLimit) {
warnings.push('총급여가 5,500만 원을 초과해 공제율 15%가 적용됩니다.');
} else {
warnings.push('종합소득금액이 4,500만 원을 초과해 공제율 15%가 적용됩니다.');
}
}
if (capApplied) {
warnings.push('연간 월세가 1,000만 원을 넘어 초과분 ' + comma(annualRent - cappedRent) + '원은 공제 대상에서 제외했습니다(한도 연 1,000만 원).');
}
if (taxLimited) {
warnings.push('공제 전 결정세액(' + comma(taxDue) + '원)이 공제액보다 적어 실제 세액공제는 결정세액까지만 적용됩니다.');
}
var verdictKey = 'none';
var verdictLabel = '—';
if (eligible) {
verdictKey = 'safe';
verdictLabel = ratePct + '% 적용';
} else {
verdictKey = 'over';
verdictLabel = '공제 대상 아님';
}
return {
valid: true,
salary: salary,
otherIncome: otherIncome,
earnedDeduction: earnedDeduction,
earnedIncome: earnedIncome,
comprehensive: won(comprehensive),
salaryOK: salaryOK,
compOK: compOK,
incomeOK: incomeOK,
household: household,
householdOK: householdOK,
memberEligible: memberEligible,
houseOk: houseOk,
threeKids: threeKids,
houseFinal: houseFinal,
movedIn: movedIn,
eligible: eligible,
ratePct: ratePct,
rentMonthly: rentMonthly,
months: months,
annualRent: annualRent,
cappedRent: cappedRent,
capApplied: capApplied,
credit: appliedCredit,
creditFull: credit,
taxDue: taxDue,
taxLimited: taxLimited,
localSave: localSave,
totalSave: totalSave,
age: age,
youth: youth,
nextCappedRent: nextCappedRent,
nextRatePct: nextRatePct,
nextCredit: nextCredit,
marginalRatePct: marginalRatePct,
marginalAuto: marginalAuto,
jeonse: jeonse,
hasJeonse: hasJeonse,
better: better,
warnings: warnings,
verdictKey: verdictKey,
verdictLabel: verdictLabel
};
}
Calc.CARD_OPT = CARD_OPT;
Calc.estimatedMarginalRatePct = estimatedMarginalRatePct;
Calc.RENT_TAX_CREDIT = RENT_TAX_CREDIT;
Calc.jeonseLoanDeductCalc = jeonseLoanDeductCalc;
Calc.rentTaxCreditCalc = rentTaxCreditCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
