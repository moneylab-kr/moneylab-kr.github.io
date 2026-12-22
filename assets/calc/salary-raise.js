/* 머니랩 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, floorTo = S.floorTo, won = S.won, incomeTaxBracketOf = S.incomeTaxBracketOf, earnedIncomeDeduction = S.earnedIncomeDeduction;
var PAYROLL = {
year: 2026,
pension: {
totalRate: 0.095,        // 2026년 9.5% (2027년 10% 예정)
employeeRate: 0.0475,
minBase: 410000,         // 2026.7.1.~2027.6.30.
maxBase: 6590000
},
health: {
totalRate: 0.0719,
employeeRate: 0.03595,
minPremium: 10080,       // 본인 부담 하한
maxPremium: 4591740      // 본인 부담 상한
},
ltc: {
rate: 0.009448,
ratioOfHealth: 0.1314
},
employment: {
totalRate: 0.018,
employeeRate: 0.009
},
nonTaxableMealMonthly: 200000,
basicDeductionPerPerson: 1500000,
standardTaxCredit: 130000,
maxDependents: 11
};
function simpleTableDeduction(gross, dependents) {
var g = Math.max(0, toNum(gross, 0));
var n = Math.floor(toNum(dependents, 1));
if (n < 1) n = 1;
var base;
if (n === 1) base = 3100000;
else if (n === 2) base = 3600000;
else base = 5000000;
var out;
if (g <= 30000000) {
out = base + g * (n >= 3 ? 0.07 : 0.04);
} else if (g <= 45000000) {
out = base + g * (n >= 3 ? 0.07 : 0.04) - (g - 30000000) * 0.05;
} else if (g <= 70000000) {
out = base + g * (n === 1 ? 0.015 : (n === 2 ? 0.02 : 0.05));
} else if (g <= 120000000) {
out = base + g * (n === 1 ? 0.005 : (n === 2 ? 0.01 : 0.03));
} else {
out = base + 120000000 * (n === 1 ? 0.005 : (n === 2 ? 0.01 : 0.03));
}
return won(Math.max(0, out));
}
function wageTaxCreditLimit(gross) {
var g = Math.max(0, toNum(gross, 0));
if (g <= 33000000) return 740000;
if (g <= 70000000) return Math.max(660000, 740000 - (g - 33000000) * 0.008);
if (g <= 120000000) return Math.max(500000, 660000 - (g - 70000000) * 0.5);
return Math.max(200000, 500000 - (g - 120000000) * 0.5);
}
function wageTaxCredit(calculatedTax, gross) {
var tax = Math.max(0, toNum(calculatedTax, 0));
var credit = tax <= 1300000 ? tax * 0.55 : 715000 + (tax - 1300000) * 0.3;
var limit = wageTaxCreditLimit(gross);
return won(Math.min(credit, limit, tax));
}
function childTaxCredit(children) {
var n = Math.floor(Math.max(0, toNum(children, 0)));
if (n <= 0) return 0;
if (n === 1) return 250000;
if (n === 2) return 550000;
return 550000 + (n - 2) * 400000;
}
function childMonthlyCredit(children) {
var n = Math.floor(Math.max(0, toNum(children, 0)));
if (n <= 0) return 0;
if (n === 1) return 20830;
if (n === 2) return 45830;
return 45830 + (n - 2) * 33330;
}
function pensionBase(monthlyPay) {
var m = Math.max(0, toNum(monthlyPay, 0));
var base = floorTo(m, 1000);
if (base < PAYROLL.pension.minBase) base = PAYROLL.pension.minBase;
if (base > PAYROLL.pension.maxBase) base = PAYROLL.pension.maxBase;
return won(base);
}
function salaryNetPay(input) {
input = input || {};
var monthlyIn = nonNeg(input.monthlySalary);
var annual = nonNeg(input.annualSalary);
if (annual <= 0 && monthlyIn > 0) annual = monthlyIn * 12;
if (monthlyIn <= 0) monthlyIn = annual / 12;
var dependents = Math.floor(toNum(input.dependents, 1));
if (dependents < 1) dependents = 1;
if (dependents > PAYROLL.maxDependents) dependents = PAYROLL.maxDependents;
var children = Math.floor(Math.max(0, toNum(input.children, 0)));
if (children > dependents - 1) children = Math.max(0, dependents - 1);
var monthlyGross = won(monthlyIn);
var monthlyNonTaxable = Math.min(nonNeg(input.monthlyNonTaxable), monthlyGross);
var annualNonTaxable = won(monthlyNonTaxable * 12);
var grossYear = Math.max(0, won(annual - annualNonTaxable));   // 총급여
var monthlyBase = Math.max(0, won(monthlyGross - monthlyNonTaxable));
var pensionBaseMonthly = monthlyBase > 0 ? pensionBase(monthlyBase) : 0;
var pension = monthlyBase > 0 ? floorTo(pensionBaseMonthly * PAYROLL.pension.employeeRate, 10) : 0;
var health = monthlyBase > 0 ? floorTo(monthlyBase * PAYROLL.health.employeeRate, 10) : 0;
if (health > PAYROLL.health.maxPremium) health = PAYROLL.health.maxPremium;
if (monthlyBase > 0 && health < PAYROLL.health.minPremium) health = PAYROLL.health.minPremium;
var ltc = health > 0 ? floorTo(health * PAYROLL.ltc.ratioOfHealth, 10) : 0;
var employment = monthlyBase > 0 ? floorTo(monthlyBase * PAYROLL.employment.employeeRate, 10) : 0;
var insurance = {
pensionBase: pensionBaseMonthly,
pension: won(pension),
health: won(health),
ltc: won(ltc),
employment: won(employment),
total: won(pension + health + ltc + employment)
};
var earnedDeduction = earnedIncomeDeduction(grossYear);
var earnedIncome = Math.max(0, grossYear - earnedDeduction);
var basicDeduction = dependents * PAYROLL.basicDeductionPerPerson;
var tableDeduction = grossYear > 0 ? simpleTableDeduction(grossYear, dependents) : 0;
var pensionDeduction = insurance.pension * 12;
var taxBase = Math.max(0, earnedIncome - basicDeduction - tableDeduction - pensionDeduction);
var bracket = incomeTaxBracketOf(taxBase);
var calculatedTax = Math.max(0, won(taxBase * bracket.rate - bracket.deduction));
var wageCredit = wageTaxCredit(calculatedTax, grossYear);
var childCredit = childTaxCredit(children);
var determinedTax = Math.max(0, calculatedTax - wageCredit - childCredit);
var monthlyIncomeTax = floorTo(determinedTax / 12, 10);
var monthlyChildCredit = childMonthlyCredit(children);
if (monthlyIncomeTax > 0) monthlyIncomeTax = Math.max(0, monthlyIncomeTax - monthlyChildCredit);
if (monthlyIncomeTax > 0) monthlyIncomeTax = floorTo(monthlyIncomeTax, 10);
var monthlyLocalTax = floorTo(monthlyIncomeTax * 0.1, 10);
var totalDeductionMonthly = won(insurance.total + monthlyIncomeTax + monthlyLocalTax);
var netMonthly = Math.max(0, monthlyGross - totalDeductionMonthly);
var annualTax = won(monthlyIncomeTax * 12 + monthlyLocalTax * 12);
var annualInsurance = won(insurance.total * 12);
var netAnnual = Math.max(0, monthlyGross * 12 - annualInsurance - annualTax);
return {
year: PAYROLL.year,
monthlyGross: monthlyGross,
annualGross: won(annual),
monthlyNonTaxable: won(monthlyNonTaxable),
annualNonTaxable: annualNonTaxable,
monthlyBase: monthlyBase,
dependents: dependents,
children: children,
insurance: insurance,
tax: {
gross: grossYear,
earnedDeduction: earnedDeduction,
earnedIncome: won(earnedIncome),
basicDeduction: won(basicDeduction),
tableDeduction: tableDeduction,
pensionDeduction: won(pensionDeduction),
taxBase: won(taxBase),
ratePct: bracket.rate * 100,
progressiveDeduction: bracket.deduction,
calculatedTax: calculatedTax,
wageCredit: wageCredit,
childCredit: childCredit,
determinedTax: determinedTax,
monthlyIncomeTax: won(monthlyIncomeTax),
monthlyLocalTax: won(monthlyLocalTax)
},
totalDeductionMonthly: totalDeductionMonthly,
netMonthly: won(netMonthly),
netAnnual: netAnnual,
deductionRatePct: monthlyGross > 0 ? (totalDeductionMonthly / monthlyGross) * 100 : 0,
insuranceRatePct: monthlyGross > 0 ? (insurance.total / monthlyGross) * 100 : 0,
taxRatePct: monthlyGross > 0 ? ((monthlyIncomeTax + monthlyLocalTax) / monthlyGross) * 100 : 0,
pensionCapApplied: monthlyBase > PAYROLL.pension.maxBase,
healthCapApplied: monthlyBase * PAYROLL.health.employeeRate > PAYROLL.health.maxPremium,
nonTaxableOverMeal: monthlyNonTaxable > PAYROLL.nonTaxableMealMonthly
};
}
var SALARY_RAISE = {
year: 2026,
mealMonthly: 200000,
maxAnnual: 10000000000,
maxRatePct: 100,
minRatePct: -100,
maxDependents: 11,
modeLabels: { rate: '연봉 인상률', offer: '희망 이직 연봉', bonus: '성과급·상여금' }
};
function salaryRaiseCalc(input) {
input = input || {};
var currentAnnual = Math.min(nonNeg(input.currentAnnual), SALARY_RAISE.maxAnnual);
var dependents = Math.floor(toNum(input.dependents, 1));
if (dependents < 1) dependents = 1;
if (dependents > SALARY_RAISE.maxDependents) dependents = SALARY_RAISE.maxDependents;
var mealRaw = input.mealIncluded;
var meal = !(mealRaw === false || mealRaw === 0 || mealRaw === '0' || mealRaw === 'false' || mealRaw === 'no');
var monthlyNonTaxable = meal ? SALARY_RAISE.mealMonthly : 0;
var mode = ['rate', 'offer', 'bonus'].indexOf(input.mode) >= 0 ? input.mode : 'rate';
var warnings = [];
var valid = currentAnnual > 0;
var before = salaryNetPay({ annualSalary: currentAnnual, monthlyNonTaxable: monthlyNonTaxable, dependents: dependents, children: 0 });
var newAnnual = currentAnnual;
var nominalIncrease = 0;
var raisePct = 0;
var offerAnnual = null;
var bonus = 0;
if (mode === 'rate') {
raisePct = Math.max(SALARY_RAISE.minRatePct, Math.min(toNum(input.raisePct, 0), SALARY_RAISE.maxRatePct));
newAnnual = won(currentAnnual * (1 + raisePct / 100));
nominalIncrease = newAnnual - currentAnnual;
} else if (mode === 'offer') {
offerAnnual = Math.min(nonNeg(input.offerAnnual), SALARY_RAISE.maxAnnual);
newAnnual = won(offerAnnual);
nominalIncrease = newAnnual - currentAnnual;
raisePct = currentAnnual > 0 ? nominalIncrease / currentAnnual * 100 : 0;
if (offerAnnual <= 0) warnings.push('희망 이직 연봉을 입력하면 현재 연봉과 비교합니다.');
if (offerAnnual > 0 && offerAnnual < currentAnnual) warnings.push('희망 연봉이 현재 연봉보다 낮습니다. 이직 시 연봉이 내려가는 조건입니다.');
} else {
bonus = Math.min(nonNeg(input.bonus), SALARY_RAISE.maxAnnual);
newAnnual = currentAnnual;
nominalIncrease = won(bonus);
raisePct = currentAnnual > 0 ? nominalIncrease / currentAnnual * 100 : 0;
}
var afterAnnual = mode === 'bonus' ? currentAnnual + nominalIncrease : newAnnual;
var after = salaryNetPay({ annualSalary: afterAnnual, monthlyNonTaxable: monthlyNonTaxable, dependents: dependents, children: 0 });
var netIncreaseAnnual = after.netAnnual - before.netAnnual;
var netIncreaseMonthly = after.netMonthly - before.netMonthly;
var insuranceIncreaseAnnual = (after.insurance.total - before.insurance.total) * 12;
var taxIncreaseAnnual = (after.tax.monthlyIncomeTax + after.tax.monthlyLocalTax - before.tax.monthlyIncomeTax - before.tax.monthlyLocalTax) * 12;
var deductionIncreaseAnnual = nominalIncrease - netIncreaseAnnual;
var direction = nominalIncrease > 0 ? 'up' : (nominalIncrease < 0 ? 'down' : 'same');
var effectiveDeductionRatePct = nominalIncrease > 0 ? (deductionIncreaseAnnual / nominalIncrease) * 100 : null;
var takeHomeRatePct = nominalIncrease > 0 ? (netIncreaseAnnual / nominalIncrease) * 100 : null;
var bonusInfo = null;
if (mode === 'bonus') {
bonusInfo = {
gross: won(nominalIncrease),
withholdingTax: won(taxIncreaseAnnual),
withholdingInsurance: won(insuranceIncreaseAnnual),
withholdingTotal: won(taxIncreaseAnnual + insuranceIncreaseAnnual),
immediateNet: won(nominalIncrease - taxIncreaseAnnual - insuranceIncreaseAnnual),
settlementNet: won(netIncreaseAnnual)
};
}
if (!valid) warnings.push('현재 연봉을 입력하면 인상 후 실수령액을 계산합니다.');
return {
year: SALARY_RAISE.year,
valid: valid,
warnings: warnings,
mode: mode,
modeLabel: SALARY_RAISE.modeLabels[mode],
currentAnnual: won(currentAnnual),
newAnnual: won(newAnnual),
totalAnnualAfter: won(afterAnnual),
monthlyNonTaxable: won(monthlyNonTaxable),
mealIncluded: meal,
dependents: dependents,
offerAnnual: offerAnnual === null ? null : won(offerAnnual),
raisePct: raisePct,
nominalIncrease: won(nominalIncrease),
nominalPct: currentAnnual > 0 ? nominalIncrease / currentAnnual * 100 : 0,
before: before,
after: after,
netIncreaseAnnual: won(netIncreaseAnnual),
netIncreaseMonthly: won(netIncreaseMonthly),
insuranceIncreaseAnnual: won(insuranceIncreaseAnnual),
taxIncreaseAnnual: won(taxIncreaseAnnual),
deductionIncreaseAnnual: won(deductionIncreaseAnnual),
effectiveDeductionRatePct: effectiveDeductionRatePct,
takeHomeRatePct: takeHomeRatePct,
direction: direction,
bonusInfo: bonusInfo
};
}
Calc.PAYROLL = PAYROLL;
Calc.salaryNetPay = salaryNetPay;
Calc.simpleTableDeduction = simpleTableDeduction;
Calc.wageTaxCredit = wageTaxCredit;
Calc.wageTaxCreditLimit = wageTaxCreditLimit;
Calc.childTaxCredit = childTaxCredit;
Calc.childMonthlyCredit = childMonthlyCredit;
Calc.pensionBase = pensionBase;
Calc.SALARY_RAISE = SALARY_RAISE;
Calc.salaryRaiseCalc = salaryRaiseCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
