/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
var RENT_CREDIT_LIMIT = 10000000;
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
function pensionCalc(input) {
input = input || {};
var credit = pensionCredit(input.savings, input.irp, input.salary);
var age = Math.round(Math.max(0, Math.min(toNum(input.age, 35), PENSION_LIMITS.maxAge)));
var retireAge = Math.round(Math.max(0, Math.min(toNum(input.retireAge, 60), PENSION_LIMITS.maxAge)));
var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), PENSION_LIMITS.maxReturnPct));
var payoutYears = Math.round(nonNeg(input.payoutYears));
if (payoutYears < 1) payoutYears = 1;
if (payoutYears > PENSION_LIMITS.maxPayoutYears) payoutYears = PENSION_LIMITS.maxPayoutYears;
var years = retireAge - age;
if (years < 0) years = 0;
var annual = credit.contribution;
var r = ratePct / 100;
function fvAt(y) {
if (y <= 0) return 0;
if (r > 0) return annual * (Math.pow(1 + r, y) - 1) / r;
return annual * y;
}
var contributed = annual * years;
var futureValue = won(fvAt(years));
var growth = futureValue - contributed;
var rows = [];
for (var y = 0; y <= years; y++) {
var bal = won(fvAt(y));
var paid = won(annual * y);
rows.push({ year: y, age: age + y, contributed: paid, balance: bal, growth: bal - paid });
}
var payoutMonths = payoutYears * 12;
var monthlyGross = futureValue > 0 ? Math.floor(futureValue / payoutMonths) : 0;
var annualPension = monthlyGross * 12;
var overLowLimit = annualPension > PENSION_LIMITS.pensionIncomeThreshold;
var ageTax = pensionPayoutTaxOf(retireAge);
var payoutTax = ageTax;
if (ageTax.key !== 'under55' && overLowLimit) {
payoutTax = {
key: 'overLimit',
ratePct: 16.5,
incomePct: 15,
localPct: 1.5,
label: '1,500만 원 초과 · 16.5% 분리과세(또는 종합과세)'
};
}
var monthlyTax = Math.floor(monthlyGross * payoutTax.ratePct / 100);
var monthlyNet = monthlyGross - monthlyTax;
var totalGross = monthlyGross * payoutMonths;
var totalTax = monthlyTax * payoutMonths;
var totalNet = totalGross - totalTax;
var payoutOptions = [];
for (var p = PENSION_PAYOUT_TAX.length - 2; p >= 0; p--) {
var opt = PENSION_PAYOUT_TAX[p];
var oTax = Math.floor(monthlyGross * opt.ratePct / 100);
payoutOptions.push({
key: opt.key,
label: opt.label,
ratePct: opt.ratePct,
monthlyTax: oTax,
monthlyNet: monthlyGross - oTax,
totalTax: oTax * payoutMonths,
totalNet: totalGross - oTax * payoutMonths
});
}
payoutOptions.push({
key: overLowLimit ? 'overLimit' : 'under55',
label: overLowLimit ? '1,500만 원 초과 · 16.5% 분리과세' : '55세 미만 · 16.5%(연금 외 수령)',
ratePct: 16.5,
monthlyTax: Math.floor(monthlyGross * 16.5 / 100),
monthlyNet: monthlyGross - Math.floor(monthlyGross * 16.5 / 100),
totalTax: Math.floor(monthlyGross * 16.5 / 100) * payoutMonths,
totalNet: totalGross - Math.floor(monthlyGross * 16.5 / 100) * payoutMonths
});
var otherBracket = credit.bracket.key === 'low' ? PENSION_CREDIT.high : PENSION_CREDIT.low;
var otherIncome = Math.floor(credit.eligible * otherBracket.incomePct / 100);
var otherLocal = Math.floor(otherIncome * 0.1);
var otherTotal = otherIncome + otherLocal;
var warnings = [];
if (credit.contribution <= 0) {
warnings.push('연금저축·IRP 납입액을 입력하면 세액공제액과 적립금이 계산됩니다.');
}
if (credit.savingsUnused > 0) {
warnings.push('연금저축은 단독으로 연 600만 원까지만 세액공제됩니다. 600만 원을 넘긴 ' + comma(credit.savingsUnused) + '원은 공제 대상이 아닙니다.');
}
if (credit.irpUnused > 0) {
warnings.push('연금저축과 IRP를 합친 공제 한도(900만 원)를 넘은 ' + comma(credit.irpUnused) + '원은 올해 세액공제 대상이 아닙니다. 계좌에 그대로 두면 과세이연 혜택은 유지됩니다.');
}
if (years < 1) {
warnings.push('은퇴 나이는 현재 나이보다 커야 적립금을 계산할 수 있습니다.');
}
if (retireAge < PENSION_LIMITS.minPayoutAge) {
warnings.push('만 55세 이전에는 연금으로 받을 수 없어, 연금 외 수령으로 보고 기타소득세 16.5%를 적용했습니다.');
}
if (overLowLimit) {
warnings.push('연 수령액 ' + comma(annualPension) + '원이 1,500만 원을 넘어, 3.3~5.5% 저율 분리과세 대신 종합과세 또는 16.5% 분리과세를 선택해야 합니다.');
}
if (ratePct > 10) {
warnings.push('연 ' + ratePct + '%는 장기 평균 수익률로 보기 어려운 값입니다. 입력값을 확인하세요.');
}
if (nonNeg(input.salary) <= 0) {
warnings.push('총급여를 입력하면 16.5%·13.2% 구간이 자동으로 정해집니다. 지금은 5,500만 원 이하(16.5%)로 계산했습니다.');
}
return {
valid: credit.contribution > 0 && years >= 1,
age: age,
retireAge: retireAge,
years: years,
ratePct: ratePct,
payoutYears: payoutYears,
payoutMonths: payoutMonths,
credit: credit,
savingsEligible: credit.savingsEligible,
irpEligible: credit.irpEligible,
eligible: credit.eligible,
contribution: credit.contribution,
excess: credit.excess,
creditRatePct: credit.bracket.ratePct,
creditLabel: credit.bracket.label,
creditTotal: credit.total,
creditIncomeTax: credit.incomeTax,
creditLocalTax: credit.localTax,
effectiveCreditPct: credit.effectivePct,
otherBracketLabel: otherBracket.label,
otherBracketRatePct: otherBracket.ratePct,
otherBracketTotal: otherTotal,
bracketDiff: credit.total - otherTotal,
annualContribution: annual,
contributedTotal: won(contributed),
futureValue: futureValue,
growth: growth,
rows: rows,
payoutTaxKey: payoutTax.key,
payoutTaxLabel: payoutTax.label,
payoutTaxRatePct: payoutTax.ratePct,
ageTaxLabel: ageTax.label,
ageTaxRatePct: ageTax.ratePct,
monthlyGross: monthlyGross,
monthlyTax: monthlyTax,
monthlyNet: monthlyNet,
totalGross: totalGross,
totalTax: totalTax,
totalNet: totalNet,
annualPension: annualPension,
overLowLimit: overLowLimit,
pensionIncomeThreshold: PENSION_LIMITS.pensionIncomeThreshold,
payoutOptions: payoutOptions,
warnings: warnings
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
Calc.RENT_CREDIT_LIMIT = RENT_CREDIT_LIMIT;
Calc.PENSION_LIMITS = PENSION_LIMITS;
Calc.PENSION_CREDIT = PENSION_CREDIT;
Calc.PENSION_PAYOUT_TAX = PENSION_PAYOUT_TAX;
Calc.pensionBracketOf = pensionBracketOf;
Calc.pensionPayoutTaxOf = pensionPayoutTaxOf;
Calc.pensionCredit = pensionCredit;
Calc.pensionCalc = pensionCalc;
Calc.CARD_DEDUCTION = CARD_DEDUCTION;
Calc.cardDeductionCalc = cardDeductionCalc;
Calc.rentCreditCalc = rentCreditCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
