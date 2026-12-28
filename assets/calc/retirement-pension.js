/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, incomeTaxBracketOf = S.incomeTaxBracketOf;
function serviceDeduction(years) {
var n = Math.max(1, Math.ceil(toNum(years, 1)));
if (n <= 5) return 1000000 * n;
if (n <= 10) return 5000000 + 2000000 * (n - 5);
if (n <= 20) return 15000000 + 2500000 * (n - 10);
return 40000000 + 3000000 * (n - 20);
}
function convertedSalaryDeduction(converted) {
var x = Math.max(0, toNum(converted, 0));
if (x <= 8000000) return x;
if (x <= 70000000) return 8000000 + (x - 8000000) * 0.6;
if (x <= 100000000) return 45200000 + (x - 70000000) * 0.55;
if (x <= 300000000) return 61700000 + (x - 100000000) * 0.45;
return 151700000 + (x - 300000000) * 0.35;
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
var PENSION_PAYOUT_TAX = [
{ key: 'over80', minAge: 80, ratePct: 3.3, incomePct: 3, localPct: 0.3, label: '80세 이상 · 3.3%' },
{ key: '70s', minAge: 70, ratePct: 4.4, incomePct: 4, localPct: 0.4, label: '70~79세 · 4.4%' },
{ key: '55to69', minAge: 55, ratePct: 5.5, incomePct: 5, localPct: 0.5, label: '55~69세 · 5.5%' },
{ key: 'under55', minAge: 0, ratePct: 16.5, incomePct: 15, localPct: 1.5, label: '55세 미만 · 16.5% (연금 외 수령)' }
];
function pensionBracketOf(salary) {
return nonNeg(salary) > PENSION_LIMITS.salaryThreshold ? PENSION_CREDIT.high : PENSION_CREDIT.low;
}
function pensionPayoutTaxOf(age) {
var a = toNum(age, PENSION_LIMITS.minPayoutAge);
for (var i = 0; i < PENSION_PAYOUT_TAX.length; i++) {
if (a >= PENSION_PAYOUT_TAX[i].minAge) return PENSION_PAYOUT_TAX[i];
}
return PENSION_PAYOUT_TAX[PENSION_PAYOUT_TAX.length - 1];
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
var RETIREMENT_PENSION = {
minYears: 1,
maxYears: 40,
maxWageGrowthPct: 20,
maxReturnPct: 20,
payoutAgeMin: 55,
payoutAgeMax: 90,
payoutYearsMin: 1,
payoutYearsMax: 40,
irpExtraMax: 18000000,
breakevenMaxPct: 50,
reductionTiers: [
{ maxYear: 10, pct: 30, label: '연금수령 1~10년차 · 30% 감면' },
{ maxYear: 20, pct: 40, label: '연금수령 11~20년차 · 40% 감면' },
{ maxYear: 9999, pct: 50, label: '연금수령 21년차 이상 · 50% 감면' }
]
};
function retirementPensionReductionOf(payoutYears) {
var y = Math.max(1, Math.round(toNum(payoutYears, 10)));
for (var i = 0; i < RETIREMENT_PENSION.reductionTiers.length; i++) {
if (y <= RETIREMENT_PENSION.reductionTiers[i].maxYear) return RETIREMENT_PENSION.reductionTiers[i];
}
return RETIREMENT_PENSION.reductionTiers[RETIREMENT_PENSION.reductionTiers.length - 1];
}
function retireIncomeTaxOf(amount, years) {
var amt = won(nonNeg(amount));
var n = Math.max(1, Math.round(toNum(years, 1)));
var svcDed = serviceDeduction(n);
var taxableRetire = Math.max(0, amt - svcDed);
var converted = taxableRetire * 12 / n;
var convDed = Math.min(converted, convertedSalaryDeduction(converted));
var taxBase = Math.max(0, converted - convDed);
var bracket = incomeTaxBracketOf(taxBase);
var convertedTax = Math.max(0, taxBase * bracket.rate - bracket.deduction);
var incomeTax = won(convertedTax * n / 12);
var localTax = won(incomeTax * 0.1);
var totalTax = incomeTax + localTax;
return {
amount: amt,
years: n,
serviceDeduction: svcDed,
taxableRetire: taxableRetire,
convertedSalary: converted,
convertedDeduction: convDed,
taxBase: taxBase,
ratePct: bracket.rate * 100,
progressiveDeduction: bracket.deduction,
convertedTax: convertedTax,
incomeTax: incomeTax,
localTax: localTax,
totalTax: totalTax,
net: Math.max(0, amt - totalTax),
effectiveRatePct: amt > 0 ? Math.round(totalTax / amt * 10000) / 100 : 0
};
}
function retirementPensionCalc(input) {
input = input || {};
var warnings = [];
var P = RETIREMENT_PENSION;
var payMode = String(input.payMode) === 'monthly' ? 'monthly' : 'annual';
var pay = won(nonNeg(input.pay));
var annualSalary = payMode === 'monthly' ? pay * 12 : pay;
var monthlySalary = annualSalary / 12;
var yearsRaw = Math.round(toNum(input.years, 20));
var years = Math.max(P.minYears, Math.min(P.maxYears, yearsRaw));
if (yearsRaw !== years) {
warnings.push('근속 예정 연수는 ' + P.minYears + '~' + P.maxYears + '년 범위로 계산합니다. ' + years + '년을 적용했습니다.');
}
var growthRaw = nonNeg(input.wageGrowthPct);
var growthPct = Math.min(growthRaw, P.maxWageGrowthPct);
if (growthRaw > P.maxWageGrowthPct) warnings.push('임금상승률은 연 ' + P.maxWageGrowthPct + '%까지만 반영합니다.');
var returnRaw = nonNeg(input.returnPct);
var returnPct = Math.min(returnRaw, P.maxReturnPct);
if (returnRaw > P.maxReturnPct) warnings.push('운용수익률은 연 ' + P.maxReturnPct + '%까지만 반영합니다.');
var payoutAgeRaw = Math.round(toNum(input.payoutAge, 60));
var payoutAge = Math.max(P.payoutAgeMin, Math.min(P.payoutAgeMax, payoutAgeRaw));
if (payoutAgeRaw !== payoutAge) {
warnings.push('연금 수령 시작 나이는 만 ' + P.payoutAgeMin + '~' + P.payoutAgeMax + '세 범위로 계산합니다.');
}
var payoutYearsRaw = Math.round(toNum(input.payoutYears, 10));
var payoutYears = Math.max(P.payoutYearsMin, Math.min(P.payoutYearsMax, payoutYearsRaw));
if (payoutYearsRaw !== payoutYears) {
warnings.push('연금 수령 연차는 ' + P.payoutYearsMin + '~' + P.payoutYearsMax + '년차 범위로 계산합니다.');
}
var irpExtraRaw = won(nonNeg(input.irpExtra));
var irpExtra = Math.min(irpExtraRaw, P.irpExtraMax);
if (irpExtraRaw > P.irpExtraMax) {
warnings.push('IRP 납입한도는 연 1,800만 원(세액공제는 연금저축 합산 900만 원)이라 연 1,800만 원까지만 반영합니다.');
}
var valid = annualSalary > 0;
var g = growthPct / 100;
var r = returnPct / 100;
var finalMonthly = monthlySalary * Math.pow(1 + g, years - 1);
var dbLump = valid ? won(finalMonthly * years) : 0;
var dcPrincipalRaw = 0;
var dcBalanceRaw = 0;
var yearly = [];
for (var t = 1; t <= years; t++) {
var salaryT = annualSalary * Math.pow(1 + g, t - 1);
var contribution = salaryT / 12;
dcPrincipalRaw += contribution;
dcBalanceRaw = (dcBalanceRaw + contribution) * (1 + r);
yearly.push({
year: t,
salary: won(salaryT),
contribution: won(contribution),
balance: valid ? won(dcBalanceRaw) : 0
});
}
var dcPrincipal = valid ? won(dcPrincipalRaw) : 0;
var dcLump = valid ? won(dcBalanceRaw) : 0;
var dcGain = dcLump - dcPrincipal;
function dcAt(rate) {
var rr = rate / 100;
var s = 0;
for (var tt = 1; tt <= years; tt++) {
s += (annualSalary * Math.pow(1 + g, tt - 1) / 12) * Math.pow(1 + rr, years - tt + 1);
}
return s;
}
var breakevenPct = null;
var breakevenOverMax = false;
if (valid) {
if (dcAt(0) >= dbLump) {
breakevenPct = 0;
} else if (dcAt(P.breakevenMaxPct) < dbLump) {
breakevenPct = null;
breakevenOverMax = true;
} else {
var lo = 0, hi = P.breakevenMaxPct;
for (var it = 0; it < 100; it++) {
var mid = (lo + hi) / 2;
if (dcAt(mid) >= dbLump) hi = mid; else lo = mid;
}
breakevenPct = Math.round(hi * 100) / 100;
}
}
var dbTax = retireIncomeTaxOf(dbLump, years);
var dcTax = retireIncomeTaxOf(dcLump, years);
var tier = retirementPensionReductionOf(payoutYears);
function reducedTax(baseTax) {
var income = won(baseTax.incomeTax * (1 - tier.pct / 100));
var local = won(income * 0.1);
var total = income + local;
return {
reductionPct: tier.pct,
tierLabel: tier.label,
incomeTax: income,
localTax: local,
totalTax: total,
savedTax: baseTax.totalTax - total,
net: Math.max(0, baseTax.amount - total)
};
}
var dbPension = reducedTax(dbTax);
var dcPension = reducedTax(dcTax);
var extraBalanceRaw = 0;
for (var e = 1; e <= years; e++) {
extraBalanceRaw += irpExtra * Math.pow(1 + r, years - e + 1);
}
var irpExtraBalance = valid ? won(extraBalanceRaw) : 0;
var credit = pensionCredit(0, irpExtra, annualSalary);
var creditAnnual = credit.total;
var creditTotal = valid ? creditAnnual * years : 0;
var payoutTax = pensionPayoutTaxOf(payoutAge);
var extraTax = valid ? won(irpExtraBalance * payoutTax.ratePct / 100) : 0;
var irpTotal = dcLump + irpExtraBalance;
var irpPensionTax = dcPension.totalTax + extraTax;
var irpNet = Math.max(0, irpTotal - irpPensionTax);
var irpNetWithCredit = irpNet + creditTotal;
var diff = dcLump - dbLump;
var diffPct = dbLump > 0 ? Math.round(diff / dbLump * 10000) / 100 : 0;
var diffNetLump = dcTax.net - dbTax.net;
var diffNetPension = dcPension.net - dbPension.net;
var verdict, verdictKey;
if (!valid) {
verdict = '입력 대기';
verdictKey = 'none';
warnings.push('현재 연봉(또는 월급)을 입력하면 DB형·DC형·IRP를 비교합니다.');
} else if (diff > 0) {
verdict = 'DC형 유리';
verdictKey = 'dc';
} else if (diff < 0) {
verdict = 'DB형 유리';
verdictKey = 'db';
} else {
verdict = '두 방식 동일';
verdictKey = 'equal';
}
if (valid && breakevenOverMax) {
warnings.push('운용수익률 ' + P.breakevenMaxPct + '% 이내에서는 DC형이 DB형을 넘지 못합니다. 임금상승률이 높거나 근속연수가 길수록 DB형이 유리합니다.');
}
return {
valid: valid,
warnings: warnings,
payMode: payMode,
pay: pay,
annualSalary: annualSalary,
monthlySalary: monthlySalary,
years: years,
wageGrowthPct: growthPct,
returnPct: returnPct,
payoutAge: payoutAge,
payoutYears: payoutYears,
reductionPct: tier.pct,
reductionLabel: tier.label,
breakevenPct: breakevenPct,
breakevenOverMax: breakevenOverMax,
db: {
finalMonthly: valid ? won(finalMonthly) : 0,
lump: dbLump,
tax: dbTax,
pension: dbPension,
netLump: dbTax.net,
netPension: dbPension.net
},
dc: {
principal: dcPrincipal,
lump: dcLump,
gain: dcGain,
tax: dcTax,
pension: dcPension,
netLump: dcTax.net,
netPension: dcPension.net,
yearly: yearly
},
irp: {
extra: irpExtra,
extraBalance: irpExtraBalance,
creditRatePct: credit.bracket.ratePct,
creditEligibleAnnual: credit.eligible,
creditAnnual: creditAnnual,
creditTotal: creditTotal,
payoutTaxLabel: payoutTax.label,
payoutTaxRatePct: payoutTax.ratePct,
extraTax: extraTax,
dcLump: dcLump,
dcPensionTax: dcPension.totalTax,
total: irpTotal,
pensionTax: irpPensionTax,
net: irpNet,
netWithCredit: irpNetWithCredit
},
diff: diff,
diffPct: diffPct,
diffNetLump: diffNetLump,
diffNetPension: diffNetPension,
verdict: verdict,
verdictKey: verdictKey
};
}
Calc.serviceDeduction = serviceDeduction;
Calc.convertedSalaryDeduction = convertedSalaryDeduction;
Calc.PENSION_LIMITS = PENSION_LIMITS;
Calc.PENSION_CREDIT = PENSION_CREDIT;
Calc.PENSION_PAYOUT_TAX = PENSION_PAYOUT_TAX;
Calc.pensionBracketOf = pensionBracketOf;
Calc.pensionPayoutTaxOf = pensionPayoutTaxOf;
Calc.pensionCredit = pensionCredit;
Calc.RETIREMENT_PENSION = RETIREMENT_PENSION;
Calc.retirementPensionReductionOf = retirementPensionReductionOf;
Calc.retireIncomeTaxOf = retireIncomeTaxOf;
Calc.retirementPensionCalc = retirementPensionCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
