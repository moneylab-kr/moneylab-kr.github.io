/* 머니랩 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, floorTo = S.floorTo, won = S.won, comma = S.comma, INCOME_TAX_BRACKETS = S.INCOME_TAX_BRACKETS, incomeTaxBracketOf = S.incomeTaxBracketOf, earnedIncomeDeduction = S.earnedIncomeDeduction;
function incomeTaxOf(taxBase) {
var base = Math.max(0, toNum(taxBase, 0));
for (var i = 0; i < INCOME_TAX_BRACKETS.length; i++) {
var b = INCOME_TAX_BRACKETS[i];
if (base <= b.limit) {
return {
tax: Math.max(0, won(base * b.rate - b.deduction)),
ratePct: b.rate * 100,
deduction: b.deduction,
limit: b.limit
};
}
}
return { tax: 0, ratePct: 6, deduction: 0, limit: 14000000 };
}
var RENT_CREDIT_LIMIT = 10000000;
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
var PENSION_LIMITS = {
savingsLimit: 6000000,        // 연금저축 단독 세액공제 한도(연)
combinedLimit: 9000000,       // 연금저축 + IRP 합산 세액공제 한도(연)
annualLimit: 18000000,        // 연금계좌 연 납입한도(DC·IRP 자기부담금 포함)
salaryThreshold: 55000000,    // 총급여 5,500만 원 기준(종합소득금액 4,500만 원)
pensionIncomeThreshold: 15000000, // 사적연금 저율 분리과세 한도(연)
maxAge: 100,
minPayoutAge: 55,
maxReturnPct: 20,
maxPayoutYears: 50
};
var PENSION_CREDIT = {
low: {
key: 'low',
salaryMax: 55000000,
ratePct: 16.5,
incomePct: 15,
localPct: 1.5,
label: '총급여 5,500만 원 이하 · 16.5%'
},
high: {
key: 'high',
salaryMax: Infinity,
ratePct: 13.2,
incomePct: 12,
localPct: 1.2,
label: '총급여 5,500만 원 초과 · 13.2%'
}
};
function pensionBracketOf(salary) {
return nonNeg(salary) > PENSION_LIMITS.salaryThreshold ? PENSION_CREDIT.high : PENSION_CREDIT.low;
}
function pensionCredit(savings, irp, salary) {
var s = Math.min(won(nonNeg(savings)), PENSION_LIMITS.annualLimit);
var i = Math.min(won(nonNeg(irp)), PENSION_LIMITS.annualLimit);
var bracket = pensionBracketOf(salary);
var savingsEligible = Math.min(s, PENSION_LIMITS.savingsLimit);
var irpEligible = Math.min(i, PENSION_LIMITS.combinedLimit - savingsEligible);
var eligible = savingsEligible + irpEligible;
var incomeTax = Math.floor(eligible * bracket.incomePct / 100);
var localTax = Math.floor(incomeTax * 0.1);
var total = incomeTax + localTax;
var contribution = s + i;
return {
bracket: bracket,
savings: s,
irp: i,
contribution: contribution,
savingsEligible: savingsEligible,
irpEligible: irpEligible,
eligible: eligible,
savingsUnused: Math.max(0, s - savingsEligible),
irpUnused: Math.max(0, i - irpEligible),
excess: Math.max(0, contribution - eligible),
incomeTax: incomeTax,
localTax: localTax,
total: total,
effectivePct: contribution > 0 ? (total / contribution * 100) : 0
};
}
var CARD_DEDUCTION = {
creditRatePct: 15,
debitRatePct: 30,
cultureRatePct: 30,
marketRatePct: 40,
transitRatePct: 40,
thresholdPct: 25,
cultureSalaryLimit: 70000000,
baseLimitLow: [3000000, 3500000, 4000000],   // 총급여 7,000만 원 이하: 자녀 0·1·2명 이상
baseLimitHigh: [2500000, 2750000, 3000000],  // 총급여 7,000만 원 초과
extraLimitLow: 3000000,
extraLimitHigh: 2000000
};
function cardDeductionCalc(input) {
input = input || {};
var salary = won(nonNeg(input.salary));
var children = Math.round(Math.max(0, Math.min(toNum(input.children, 0), 2)));
var credit = won(nonNeg(input.credit));
var debit = won(nonNeg(input.debit));
var market = won(nonNeg(input.market));
var transit = won(nonNeg(input.transit));
var culture = won(nonNeg(input.culture));
var underCultureLimit = salary > 0 && salary <= CARD_DEDUCTION.cultureSalaryLimit;
var cultureUse = underCultureLimit ? culture : 0;
var limitIndex = children >= 2 ? 2 : children;
var lowSalary = salary > 0 && salary <= CARD_DEDUCTION.cultureSalaryLimit;
var baseLimit = lowSalary ? CARD_DEDUCTION.baseLimitLow[limitIndex] : CARD_DEDUCTION.baseLimitHigh[limitIndex];
var extraCap = lowSalary ? CARD_DEDUCTION.extraLimitLow : CARD_DEDUCTION.extraLimitHigh;
var threshold = won(salary * CARD_DEDUCTION.thresholdPct / 100);
var totalSpent = credit + debit + cultureUse + market + transit;
var parts = {
credit: Math.floor(credit * CARD_DEDUCTION.creditRatePct / 100),
debit: Math.floor(debit * CARD_DEDUCTION.debitRatePct / 100),
culture: Math.floor(cultureUse * CARD_DEDUCTION.cultureRatePct / 100),
market: Math.floor(market * CARD_DEDUCTION.marketRatePct / 100),
transit: Math.floor(transit * CARD_DEDUCTION.transitRatePct / 100)
};
var sum = parts.credit + parts.debit + parts.culture + parts.market + parts.transit;
var cut = 0;
if (threshold <= 0) {
cut = 0;
} else if (threshold <= credit) {
cut = Math.floor(threshold * CARD_DEDUCTION.creditRatePct / 100);
} else if (threshold <= credit + debit + cultureUse) {
cut = Math.floor(credit * CARD_DEDUCTION.creditRatePct / 100) +
Math.floor((threshold - credit) * CARD_DEDUCTION.debitRatePct / 100);
} else if (threshold <= totalSpent) {
cut = Math.floor(credit * CARD_DEDUCTION.creditRatePct / 100) +
Math.floor((debit + cultureUse) * CARD_DEDUCTION.debitRatePct / 100) +
Math.floor((threshold - credit - debit - cultureUse) * CARD_DEDUCTION.marketRatePct / 100);
} else {
cut = sum;   // 사용액이 총급여의 25%를 넘지 않으면 공제 없음
}
var raw = Math.max(0, sum - cut);
var baseDeduction = Math.min(raw, baseLimit);
var excessOverLimit = Math.max(0, raw - baseLimit);
var extraPool = parts.market + parts.transit + parts.culture;
var extra = Math.min(excessOverLimit, extraCap, extraPool);
var deductible = baseDeduction + extra;
var warnings = [];
if (salary <= 0) {
warnings.push('총급여를 입력하면 최저사용금액(총급여의 25%)과 기본 한도가 정해집니다.');
}
if (salary > 0 && totalSpent < threshold) {
warnings.push('사용액이 총급여의 25%(' + comma(threshold) + '원)에 ' + comma(threshold - totalSpent) + '원 모자라 소득공제가 0원입니다.');
}
if (salary > CARD_DEDUCTION.cultureSalaryLimit && culture > 0) {
warnings.push('총급여가 7,000만 원을 넘으면 문화체육 사용분은 별도 30%로 공제되지 않습니다. 결제 수단별 금액(신용카드·체크카드)에 넣어 주세요.');
}
if (excessOverLimit > extra) {
warnings.push('기본 한도를 넘은 ' + comma(excessOverLimit) + '원 가운데 ' + comma(extra) + '원만 추가공제되었습니다. 남은 ' + comma(excessOverLimit - extra) + '원은 공제되지 않습니다.');
}
return {
salary: salary,
children: children,
credit: credit,
debit: debit,
market: market,
transit: transit,
culture: culture,
cultureUse: cultureUse,
underCultureLimit: underCultureLimit,
threshold: threshold,
totalSpent: totalSpent,
remainingToThreshold: Math.max(0, threshold - totalSpent),
baseLimit: baseLimit,
extraCap: extraCap,
parts: parts,
cut: cut,
raw: raw,
baseDeduction: baseDeduction,
excessOverLimit: excessOverLimit,
extraPool: extraPool,
extra: extra,
deductible: deductible,
effectivePct: totalSpent > 0 ? (deductible / totalSpent * 100) : 0,
taxSaveLow: Math.round(deductible * 0.066),
taxSaveMid: Math.round(deductible * 0.165),
taxSaveHigh: Math.round(deductible * 0.264),
warnings: warnings
};
}
function rentCreditCalc(input) {
input = input || {};
var salary = won(nonNeg(input.salary));
var monthlyRent = won(nonNeg(input.monthlyRent));
var months = Math.round(nonNeg(input.months));
if (months < 1) months = 1;
if (months > 12) months = 12;
var annualRent = monthlyRent * months;
var bracket = salary <= 0 || salary > 80000000
? { key: 'over', rate: 0, label: '총급여 8,000만 원 초과 (해당 없음)' }
: (salary <= 55000000
? { key: '5500', rate: 0.17, label: '총급여 5,500만 원 이하 (17%)' }
: { key: '8000', rate: 0.15, label: '총급여 5,500만~8,000만 원 (15%)' });
var creditBase = Math.min(annualRent, RENT_CREDIT_LIMIT);
var credit = won(creditBase * bracket.rate);
var warnings = [];
if (salary > 80000000) {
warnings.push('총급여가 8,000만 원을 넘으면 월세액 세액공제 대상이 아닙니다.');
}
if (salary <= 0) {
warnings.push('총급여를 입력하면 17%·15% 구간이 정해집니다.');
}
if (annualRent > RENT_CREDIT_LIMIT) {
warnings.push('월세액이 연 1,000만 원을 넘어, 1,000만 원까지의 월세만 공제 대상입니다(초과 ' + comma(annualRent - RENT_CREDIT_LIMIT) + '원).');
}
if (monthlyRent <= 0) {
warnings.push('월세액을 입력하면 세액공제액이 계산됩니다.');
}
return {
valid: monthlyRent > 0 && bracket.rate > 0,
salary: salary,
monthlyRent: monthlyRent,
months: months,
annualRent: annualRent,
bracketKey: bracket.key,
bracketLabel: bracket.label,
ratePct: bracket.rate * 100,
creditBase: won(creditBase),
capped: annualRent > RENT_CREDIT_LIMIT,
credit: credit,
warnings: warnings
};
}
var YEAREND = {
year: 2026,
basicPerPerson: 1500000,        // 기본공제 1명당 150만 원
basicPerPersonExtra: 2000000,   // 8명 초과분 1명당 200만 원
basicMaxCount: 8,
maxDependents: 11,
standardCredit: 130000,         // 표준세액공제 13만 원
localTaxRatePct: 10,
medicalRatePct: 15,
medicalThresholdPct: 3,         // 총급여의 3% 초과분부터
educationRatePct: 15,
donationRatePct: 15,
donationHighRatePct: 30,
donationHighThreshold: 10000000 // 1,000만 원 초과분 30%
};
function yearendInsuranceEstimate(gross) {
var g = won(nonNeg(gross));
var monthlyBase = g / 12;
var pensionMonthly = monthlyBase > 0 ? pensionBase(monthlyBase) : 0;
var pension = pensionMonthly * PAYROLL.pension.employeeRate * 12;
var health = g * PAYROLL.health.employeeRate;
if (health > PAYROLL.health.maxPremium) health = PAYROLL.health.maxPremium;
var longTerm = health * PAYROLL.ltc.ratioOfHealth;
var employment = g * PAYROLL.employment.employeeRate;
var ratePct = (PAYROLL.pension.employeeRate + PAYROLL.health.employeeRate +
PAYROLL.health.employeeRate * PAYROLL.ltc.ratioOfHealth + PAYROLL.employment.employeeRate) * 100;
return {
pension: won(pension),
health: won(health),
longTerm: won(longTerm),
employment: won(employment),
total: won(pension + health + longTerm + employment),
ratePct: ratePct,
capped: monthlyBase > PAYROLL.pension.maxBase
};
}
function yearendPaidEstimate(gross, dependents, children) {
var pay = salaryNetPay({
annualSalary: nonNeg(gross),
monthlyNonTaxable: 0,
dependents: dependents,
children: children
});
return won(pay.tax.monthlyIncomeTax * 12);
}
function yearendSettlement(input) {
input = input || {};
var gross = won(nonNeg(input.gross));
var deps = Math.round(toNum(input.dependents, 1));
if (deps < 1) deps = 1;
if (deps > YEAREND.maxDependents) deps = YEAREND.maxDependents;
var children = Math.round(toNum(input.children, 0));
if (children < 0) children = 0;
if (children > deps - 1) children = Math.max(0, deps - 1);
var earnedDeduction = earnedIncomeDeduction(gross);
var basicCount = Math.min(deps, YEAREND.basicMaxCount);
var personalDeduction = basicCount * YEAREND.basicPerPerson +
Math.max(0, deps - YEAREND.basicMaxCount) * YEAREND.basicPerPersonExtra;
var insuranceAuto = input.insuranceAuto === undefined ? true : !!input.insuranceAuto;
var insuranceParts = yearendInsuranceEstimate(gross);
var insurance = insuranceAuto ? insuranceParts.total : won(nonNeg(input.insurance));
var card = cardDeductionCalc({
salary: gross,
children: children,
credit: input.credit,
debit: input.debit,
market: input.market,
transit: input.transit,
culture: input.culture
});
var deductionTotal = earnedDeduction + personalDeduction + insurance + card.deductible;
var taxBase = Math.max(0, gross - deductionTotal);
var calc = incomeTaxOf(taxBase);
var wageCredit = wageTaxCredit(calc.tax, gross);
var childCredit = childTaxCredit(children);
var pension = pensionCredit(input.savings, input.irp, gross);
var rent = rentCreditCalc({
salary: gross,
monthlyRent: input.monthlyRent,
months: input.rentMonths
});
var medical = won(nonNeg(input.medical));
var medicalThreshold = won(gross * YEAREND.medicalThresholdPct / 100);
var medicalBase = Math.max(0, medical - medicalThreshold);
var medicalCredit = Math.floor(medicalBase * YEAREND.medicalRatePct / 100);
var education = won(nonNeg(input.education));
var educationCredit = Math.floor(education * YEAREND.educationRatePct / 100);
var donation = won(nonNeg(input.donation));
var donationCredit = donation <= YEAREND.donationHighThreshold
? Math.floor(donation * YEAREND.donationRatePct / 100)
: Math.floor(YEAREND.donationHighThreshold * YEAREND.donationRatePct / 100 +
(donation - YEAREND.donationHighThreshold) * YEAREND.donationHighRatePct / 100);
var specialCredit = medicalCredit + educationCredit + donationCredit;
var standardCredit = specialCredit >= YEAREND.standardCredit ? 0 : YEAREND.standardCredit;
var creditItems = [
{ key: 'wage', label: '근로소득세액공제', amount: wageCredit, note: '산출세액의 55%·30%, 총급여별 한도' },
{ key: 'child', label: '자녀세액공제', amount: childCredit, note: '자녀 ' + children + '명' },
{ key: 'pension', label: '연금계좌 세액공제', amount: pension.incomeTax, note: '공제 대상 ' + comma(pension.eligible) + '원 × ' + pension.bracket.incomePct + '%' },
{ key: 'rent', label: '월세 세액공제', amount: rent.credit, note: rent.credit > 0 ? rent.bracketLabel : (nonNeg(input.monthlyRent) > 0 ? '대상 아님' : '월세 입력 없음') },
{ key: 'medical', label: '의료비 세액공제', amount: medicalCredit, note: medical > 0 ? '총급여 3% 초과 ' + comma(medicalBase) + '원 × 15%' : '의료비 입력 없음' },
{ key: 'education', label: '교육비 세액공제', amount: educationCredit, note: education > 0 ? '공제 대상 ' + comma(education) + '원 × 15%' : '교육비 입력 없음' },
{ key: 'donation', label: '기부금 세액공제', amount: donationCredit, note: donation > 0 ? '1,000만 원 초과분 30%' : '기부금 입력 없음' },
{ key: 'standard', label: '표준세액공제', amount: standardCredit, note: '특별세액공제가 13만 원 미만일 때' }
];
var creditTotal = 0;
for (var i = 0; i < creditItems.length; i++) creditTotal += creditItems[i].amount;
var usedCredit = Math.min(creditTotal, calc.tax);
var unusedCredit = Math.max(0, creditTotal - calc.tax);
var determined = Math.max(0, calc.tax - creditTotal);  // 결정세액(소득세)
var localTax = won(determined * YEAREND.localTaxRatePct / 100);
var determinedTotal = determined + localTax;
var paidAuto = input.paidAuto === undefined ? true : !!input.paidAuto;
var paidEstimate = yearendPaidEstimate(gross, deps, children);
var paidIncome = paidAuto ? paidEstimate : won(nonNeg(input.paidTax));
var paidLocal = won(paidIncome * YEAREND.localTaxRatePct / 100);
var paidTotal = paidIncome + paidLocal;
var diff = paidTotal - determinedTotal;   // 양수면 환급, 음수면 추가납부
var refund = diff > 0 ? diff : 0;
var additional = diff < 0 ? -diff : 0;
var deductionItems = [
{ key: 'earned', label: '근로소득공제', amount: earnedDeduction },
{ key: 'personal', label: '인적공제 (' + deps + '명)', amount: personalDeduction },
{ key: 'insurance', label: '4대 보험료' + (insuranceAuto ? ' (추정)' : ''), amount: insurance },
{ key: 'card', label: '카드 등 소득공제', amount: card.deductible }
];
var messages = [];
if (gross <= 0) {
messages.push('총급여를 입력하면 예상 환급액과 추가납부액이 계산됩니다.');
}
if (unusedCredit > 0) {
messages.push('세액공제 ' + comma(unusedCredit) + '원이 산출세액을 넘어 쓰이지 못했습니다. 결정세액이 0원이므로 연금저축을 더 넣어도 환급은 늘지 않습니다.');
}
var pensionRoom = PENSION_LIMITS.combinedLimit - pension.eligible;
if (pensionRoom > 0 && gross > 0 && unusedCredit === 0) {
var extraCredit = Math.floor(pensionRoom * pension.bracket.incomePct / 100);
messages.push('연금계좌 세액공제 한도가 ' + comma(pensionRoom) + '원 남았습니다. 채우면 세금이 ' + comma(extraCredit) + '원 줄어듭니다(지방소득세 포함 시 ' + comma(won(extraCredit * 1.1)) + '원).');
}
if (card.remainingToThreshold > 0 && gross > 0) {
messages.push('카드 사용액이 총급여의 25%(' + comma(card.threshold) + '원)에 ' + comma(card.remainingToThreshold) + '원 모자라 소득공제가 0원입니다. 남은 지출은 신용카드로 채우면 공제가 시작됩니다.');
}
if (rent.bracketKey === 'over' && nonNeg(input.monthlyRent) > 0) {
messages.push('총급여 8,000만 원을 넘어 월세 세액공제 대상이 아닙니다. 월세는 소득공제가 아니라 세액공제라 소득이 높으면 받을 수 없습니다.');
}
if (medical > 0 && medicalCredit === 0) {
messages.push('의료비가 총급여의 3%(' + comma(medicalThreshold) + '원)를 넘지 않아 세액공제가 없습니다. 3%를 넘는 금액에만 15%가 적용됩니다.');
}
if (additional > 0) {
messages.push('연말정산에서 ' + comma(additional) + '원을 더 내야 합니다. 원천징수(간이세액)가 실제 공제보다 적었기 때문이니, 2월 급여에서 차감되는 금액으로 확인하세요.');
}
return {
valid: gross > 0,
year: YEAREND.year,
gross: gross,
dependents: deps,
children: children,
earnedDeduction: earnedDeduction,
personalDeduction: personalDeduction,
insuranceAuto: insuranceAuto,
insurance: insurance,
insuranceParts: insuranceParts,
deductionItems: deductionItems,
deductionTotal: deductionTotal,
card: card,
cardDeduction: card.deductible,
taxBase: taxBase,
calcTax: calc.tax,
marginalRatePct: calc.ratePct,
creditItems: creditItems,
creditTotal: creditTotal,
creditUsed: usedCredit,
creditUnused: unusedCredit,
creditDetail: {
wage: wageCredit,
child: childCredit,
pension: pension.incomeTax,
pensionLocal: pension.localTax,
pensionEligible: pension.eligible,
pensionBracket: pension.bracket,
pensionExcess: pension.excess,
rent: rent.credit,
rentRatePct: rent.ratePct,
rentBase: rent.creditBase,
rentKey: rent.bracketKey,
medical: medicalCredit,
medicalThreshold: medicalThreshold,
medicalBase: medicalBase,
education: educationCredit,
educationBase: education,
donation: donationCredit,
donationBase: donation,
special: specialCredit,
standard: standardCredit
},
determined: determined,
localTax: localTax,
determinedTotal: determinedTotal,
paidAuto: paidAuto,
paidEstimate: paidEstimate,
paidIncome: paidIncome,
paidLocal: paidLocal,
paidTotal: paidTotal,
netDiff: diff,
refund: refund,
additional: additional,
effectiveRatePct: gross > 0 ? (determinedTotal / gross * 100) : 0,
messages: messages
};
}
Calc.incomeTaxOf = incomeTaxOf;
Calc.RENT_CREDIT_LIMIT = RENT_CREDIT_LIMIT;
Calc.PAYROLL = PAYROLL;
Calc.salaryNetPay = salaryNetPay;
Calc.simpleTableDeduction = simpleTableDeduction;
Calc.wageTaxCredit = wageTaxCredit;
Calc.wageTaxCreditLimit = wageTaxCreditLimit;
Calc.childTaxCredit = childTaxCredit;
Calc.childMonthlyCredit = childMonthlyCredit;
Calc.pensionBase = pensionBase;
Calc.PENSION_LIMITS = PENSION_LIMITS;
Calc.PENSION_CREDIT = PENSION_CREDIT;
Calc.pensionBracketOf = pensionBracketOf;
Calc.pensionCredit = pensionCredit;
Calc.CARD_DEDUCTION = CARD_DEDUCTION;
Calc.cardDeductionCalc = cardDeductionCalc;
Calc.rentCreditCalc = rentCreditCalc;
Calc.YEAREND = YEAREND;
Calc.yearendInsuranceEstimate = yearendInsuranceEstimate;
Calc.yearendPaidEstimate = yearendPaidEstimate;
Calc.yearendSettlement = yearendSettlement;
})(typeof globalThis !== 'undefined' ? globalThis : this);
