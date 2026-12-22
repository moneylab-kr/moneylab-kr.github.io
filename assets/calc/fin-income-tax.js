/* 머니랩 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, floorTo = S.floorTo, won = S.won, comma = S.comma, INCOME_TAX_BRACKETS = S.INCOME_TAX_BRACKETS, earnedIncomeDeduction = S.earnedIncomeDeduction;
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
function pensionBase(monthlyPay) {
var m = Math.max(0, toNum(monthlyPay, 0));
var base = floorTo(m, 1000);
if (base < PAYROLL.pension.minBase) base = PAYROLL.pension.minBase;
if (base > PAYROLL.pension.maxBase) base = PAYROLL.pension.maxBase;
return won(base);
}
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
var COMPREHENSIVE = {
year: 2026,
basicPerPerson: 1500000,        // 기본공제 1명당 150만 원(제50조)
basicPerPersonExtra: 2000000,   // 8명 초과분 1명당 200만 원
basicMaxCount: 8,
maxDependents: 11,
standardCreditWorker: 130000,   // 근로소득 있는 거주자 13만 원(제59조의4⑨1호)
standardCreditOther: 70000,     // 그 외 종합소득자 7만 원(같은 항 2호 나목)
standardCreditSincere: 120000,  // 성실사업자 12만 원(같은 호 가목)
localRatePct: 10,
otherExpenseRatePct: 60,        // 원고료·강연료 등 필요경비 의제율
otherThreshold: 3000000,        // 기타소득금액 300만 원
otherIncomeRatePct: 20,         // 기타소득 원천징수 소득세율
otherTotalRatePct: 22,          // + 지방소득세 2% = 지급액 기준 8.8%
financeThreshold: 20000000,     // 금융소득 종합과세 기준 2천만 원
financeRatePct: 14,             // 이자·배당 원천징수 소득세율
financeTotalRatePct: 15.4,      // + 지방소득세 1.4%
businessRatePct: 3,             // 인적용역 사업소득 원천징수 3%(+지방 0.3%)
bizSimpleBaseLimit: 40000000,   // 인적용역 단순경비율 기본율 구간
bizSimpleMaxRevenue: 75000000   // 이 금액 이상이면 단순경비율 사용 불가
};
function personalDeductionOf(dependents) {
var n = Math.round(toNum(dependents, 1));
if (n < 1) n = 1;
if (n > COMPREHENSIVE.maxDependents) n = COMPREHENSIVE.maxDependents;
var main = Math.min(n, COMPREHENSIVE.basicMaxCount);
return {
count: n,
amount: won(main * COMPREHENSIVE.basicPerPerson +
Math.max(0, n - COMPREHENSIVE.basicMaxCount) * COMPREHENSIVE.basicPerPersonExtra)
};
}
var FIN_TAX = {
year: 2026,
threshold: 20000000,
grossUpPct: 10,
grossUpPctFrom2027: 11,
financeRatePct: 14,
financeTotalRatePct: 15.4,
localRatePct: 10,
standardCreditWorker: 130000,
standardCreditOther: 70000
};
function taxBracketDetail(base) {
var b = Math.max(0, toNum(base, 0));
var lower = 0;
for (var i = 0; i < INCOME_TAX_BRACKETS.length; i++) {
var row = INCOME_TAX_BRACKETS[i];
if (b <= row.limit) {
return {
ratePct: row.rate * 100,
lower: lower,
upper: row.limit,
label: (row.rate * 100) + '% 구간 (' + (lower > 0 ? comma(lower) + ' 초과~' : '') +
(isFinite(row.limit) ? comma(row.limit) + ' 이하' : '10억 초과') + ')'
};
}
lower = row.limit;
}
return { ratePct: 45, lower: 1000000000, upper: Infinity, label: '45% 구간 (10억 초과)' };
}
function finIncomeTaxCalc(input) {
input = input || {};
var F = FIN_TAX;
var warnings = [];
var interest = won(nonNeg(input.interest));
var dividendDomestic = won(nonNeg(input.dividendDomestic));
var dividendForeign = won(nonNeg(input.dividendForeign));
var actualFin = interest + dividendDomestic + dividendForeign;
var grossUp = input.grossUp === undefined ? true : !!input.grossUp;
var modeRaw = String(input.otherIncomeMode || 'salary');
var mode = (modeRaw === 'direct' || modeRaw === 'none') ? modeRaw : 'salary';
var salaryGross = mode === 'salary' ? won(nonNeg(input.salaryGross)) : 0;
var pd = personalDeductionOf(input.dependents);
if (actualFin <= 0) {
return {
valid: false,
year: F.year,
mode: mode,
warnings: ['이자·배당소득(세전)을 입력하면 2,000만 원 초과 여부와 추가 납부(환급) 세액을 계산합니다.']
};
}
var earnedDeduction = 0;
var salaryIncome = 0;
var salaryInsurance = { total: 0, pension: 0, health: 0, longTerm: 0, employment: 0 };
var otherTaxBase = 0;
var hasSalary = salaryGross > 0;
if (mode === 'salary' && hasSalary) {
earnedDeduction = earnedIncomeDeduction(salaryGross);
salaryIncome = Math.max(0, salaryGross - earnedDeduction);
salaryInsurance = yearendInsuranceEstimate(salaryGross);
otherTaxBase = Math.max(0, salaryIncome - pd.amount - salaryInsurance.total);
} else if (mode === 'direct') {
otherTaxBase = won(nonNeg(input.otherTaxBase));
}
var aggregated = actualFin > F.threshold;
var overThreshold = Math.max(0, actualFin - F.threshold);
var remainingToThreshold = Math.max(0, F.threshold - actualFin);
var grossUpBase = 0;
var grossUpAmount = 0;
var financialIncomeForTax = actualFin;
if (aggregated && grossUp && dividendDomestic > 0) {
var remainingThreshold = Math.max(0, F.threshold - interest - dividendForeign);
grossUpBase = Math.max(0, dividendDomestic - remainingThreshold);
grossUpAmount = won(grossUpBase * F.grossUpPct / 100);
financialIncomeForTax = actualFin + grossUpAmount;
}
var totalBase = otherTaxBase + financialIncomeForTax;
var bracketBefore = taxBracketDetail(otherTaxBase);
var baseCalcTax = incomeTaxOf(otherTaxBase).tax;
var baseWageCredit = hasSalary ? wageTaxCredit(baseCalcTax, salaryGross) : 0;
var baseStandard = hasSalary ? F.standardCreditWorker : F.standardCreditOther;
var baseCredits = baseWageCredit + baseStandard;
var baseDetermined = Math.max(0, baseCalcTax - baseCredits);
var baseLocal = won(baseDetermined * F.localRatePct / 100);
var baseTotal = baseDetermined + baseLocal;
var withholdingIncome = won(actualFin * F.financeRatePct / 100);
var withholdingLocal = won(actualFin * (F.financeTotalRatePct - F.financeRatePct) / 100);
var withholding = won(actualFin * F.financeTotalRatePct / 100);
var thresholdTax = won(F.threshold * F.financeRatePct / 100);
var aggregateBase = 0;
var compareA = 0;
var compareB = 0;
var calcTax = 0;
var method = 'separate';
var dividendCredit = 0;
var withDivTax = 0;
var wageCreditBase = 0;
var wageCredit = 0;
var standardCredit = 0;
var credits = 0;
var determined = 0;
var localTax = 0;
var totalWithFin = 0;
var separateTax = withholding;
var financeTaxBurden = separateTax;
var diff = 0;
if (aggregated) {
aggregateBase = Math.max(0, otherTaxBase + financialIncomeForTax - F.threshold);
compareA = incomeTaxOf(aggregateBase).tax + thresholdTax;
compareB = incomeTaxOf(otherTaxBase).tax + won(actualFin * F.financeRatePct / 100);
method = compareA >= compareB ? 'aggregate' : 'separate';
calcTax = Math.max(compareA, compareB);
if (grossUpAmount > 0) {
dividendCredit = Math.min(grossUpAmount, Math.max(0, calcTax - compareB));
}
if (method === 'separate') dividendCredit = 0;
withDivTax = Math.max(0, calcTax - dividendCredit);
var totalIncomeShare = salaryIncome + financialIncomeForTax;
wageCreditBase = (hasSalary && totalIncomeShare > 0) ? won(withDivTax * salaryIncome / totalIncomeShare) : 0;
wageCredit = hasSalary ? wageTaxCredit(wageCreditBase, salaryGross) : 0;
standardCredit = hasSalary ? F.standardCreditWorker : F.standardCreditOther;
credits = wageCredit + standardCredit;
determined = Math.max(0, withDivTax - credits);
localTax = won(determined * F.localRatePct / 100);
totalWithFin = determined + localTax;
financeTaxBurden = totalWithFin - baseTotal;
diff = financeTaxBurden - withholding;
}
var bracketAfterBase = aggregated ? (method === 'aggregate' ? aggregateBase : otherTaxBase) : otherTaxBase;
var bracketAfter = taxBracketDetail(bracketAfterBase);
var additional = diff > 0 ? diff : 0;
var refund = diff < 0 ? -diff : 0;
var totalTaxBurden = aggregated ? totalWithFin : (baseTotal + separateTax);
var otherGross = hasSalary ? salaryGross : otherTaxBase;
var incomeForRate = otherGross + actualFin;
var effectiveFinRatePct = actualFin > 0 ? financeTaxBurden / actualFin * 100 : 0;
var effectiveTotalRatePct = incomeForRate > 0 ? totalTaxBurden / incomeForRate * 100 : 0;
var bracketNote;
if (!aggregated) {
bracketNote = '금융소득이 2,000만 원 이하라 종합소득에 합산되지 않아 다른 소득 구간(' + bracketBefore.label + ')이 그대로 유지됩니다.';
} else if (method === 'separate') {
bracketNote = '제62조 비교과세 결과 분리과세 방식이 적용되어 다른 소득 구간(' + bracketBefore.label + ') 변화는 없고, 금융소득은 14% 원천징수세율로 계산합니다.';
} else if (bracketAfter.ratePct > bracketBefore.ratePct) {
bracketNote = '다른 소득만: ' + bracketBefore.label + ' → 금융소득 합산 후: ' + bracketAfter.label +
' (한계세율 ' + bracketBefore.ratePct + '% → ' + bracketAfter.ratePct + '%)';
} else if (bracketAfter.ratePct < bracketBefore.ratePct) {
bracketNote = '다른 소득만과 합산 후 ' + bracketAfter.label + '으로 구간이 낮아졌습니다.';
} else {
bracketNote = '다른 소득만과 합산 후 모두 ' + bracketAfter.label + '으로 구간 변화는 없습니다.';
}
if (aggregated) {
warnings.push('금융소득이 2,000만 원을 초과해 이자·배당 전액이 종합소득에 합산됩니다(소득세법 제14조·제62조). 2,000만 원까지는 14% 원천징수세율, 초과분은 다른 종합소득과 합산한 기본세율을 적용합니다.');
if (method === 'separate') {
warnings.push('제62조 비교과세 결과 분리과세 방식(금융소득 × 14% + 다른 소득 × 기본세율)이 더 커서 그 금액을 산출세액으로 적용했습니다.');
}
if (grossUpAmount > 0) {
warnings.push('국내 법인 배당 중 2,000만 원 초과분 ' + comma(grossUpBase) + '원에 배당가산(Gross-up) 10%(' + comma(grossUpAmount) + '원)를 더하고, 배당세액공제 ' + comma(dividendCredit) + '원을 산출세액에서 뺐습니다(2027년 귀속부터 가산율 11%).');
if (dividendCredit < grossUpAmount) {
warnings.push('배당세액공제는 산출세액과 분리과세 방식 산출세액의 차이를 한도로 해서 가산액 전부(' + comma(grossUpAmount) + '원)를 공제하지 못했습니다.');
}
} else if (!grossUp && dividendDomestic > 0) {
warnings.push('배당가산(Gross-up)을 꺼서 국내 법인 배당도 실제 배당액만 합산했습니다. ISA·해외 배당·ETF 분배금 등 가산 대상이 아닌 배당만 이 설정을 쓰세요.');
}
warnings.push('금융소득이 2,000만 원을 넘으면 직장가입자의 피부양자 자격이 상실되고 지역가입자 건강보험료가 소득·재산을 합산해 별도로 부과됩니다. 건강보험료 피부양자 탈락 계산기에서 확인하세요.');
} else {
warnings.push('금융소득이 2,000만 원 이하라 15.4% 원천징수로 분리과세 종결됩니다. 국내 원천징수분은 5월 종합소득세 신고 대상이 아닙니다.');
if (remainingToThreshold <= 5000000) {
warnings.push('2,000만 원 기준까지 ' + comma(remainingToThreshold) + '원 남았습니다. 이자·배당이 조금만 늘어도 종합과세와 건보료 피부양자 탈락 대상이 됩니다.');
}
}
if (dividendForeign > 0) {
warnings.push('해외 배당은 배당가산 대상이 아닙니다. 국내 증권사가 원천징수한 경우로 보고 15.4%를 기납부세액에 넣었지만, 해외에서 직접 받은 배당은 5월에 별도로 신고·납부해야 합니다.');
}
if (mode === 'salary' && hasSalary) {
warnings.push('연봉 입력 시 과세표준은 근로소득공제, 기본공제(부양가족 ' + pd.count + '명), 4대보험료만 반영한 추정치입니다. 실제 과세표준은 다른 소득공제·세액공제에 따라 달라집니다.');
}
if (mode === 'direct') {
warnings.push('과세표준 직접 입력은 사업·연금 등 다른 종합소득의 과세표준(소득금액 − 소득공제)을 그대로 쓰는 방식입니다. 근로소득세액공제는 반영하지 않았습니다.');
}
return {
valid: true,
year: F.year,
threshold: F.threshold,
interest: interest,
dividendDomestic: dividendDomestic,
dividendForeign: dividendForeign,
actualFin: actualFin,
grossUp: grossUp,
grossUpBase: grossUpBase,
grossUpAmount: grossUpAmount,
financialIncomeForTax: financialIncomeForTax,
aggregated: aggregated,
overThreshold: overThreshold,
remainingToThreshold: remainingToThreshold,
mode: mode,
salaryGross: salaryGross,
earnedDeduction: earnedDeduction,
salaryIncome: salaryIncome,
salaryInsurance: salaryInsurance,
dependents: pd.count,
personalDeduction: pd.amount,
otherTaxBase: otherTaxBase,
totalBase: totalBase,
aggregateBase: aggregateBase,
bracketBefore: bracketBefore,
bracketAfter: bracketAfter,
bracketNote: bracketNote,
thresholdTax: thresholdTax,
compareA: compareA,
compareB: compareB,
method: method,
methodLabel: aggregated ? (method === 'aggregate' ? '종합과세 방식' : '분리과세 방식(비교과세)') : '분리과세 15.4% 종결',
calcTax: calcTax,
dividendCredit: dividendCredit,
withDivTax: withDivTax,
wageCreditBase: wageCreditBase,
wageCredit: wageCredit,
standardCredit: standardCredit,
credits: credits,
determined: determined,
localTax: localTax,
totalWithFin: totalWithFin,
baseCalcTax: baseCalcTax,
baseWageCredit: baseWageCredit,
baseStandard: baseStandard,
baseDetermined: baseDetermined,
baseLocal: baseLocal,
baseTotal: baseTotal,
separateTax: separateTax,
withholding: withholding,
withholdingIncome: withholdingIncome,
withholdingLocal: withholdingLocal,
financeTaxBurden: financeTaxBurden,
totalTaxBurden: totalTaxBurden,
diff: diff,
additional: additional,
refund: refund,
effectiveFinRatePct: effectiveFinRatePct,
effectiveTotalRatePct: effectiveTotalRatePct,
verdict: aggregated ? '금융소득종합과세 대상' : '분리과세(15.4%) 종결',
warnings: warnings
};
}
Calc.incomeTaxOf = incomeTaxOf;
Calc.PAYROLL = PAYROLL;
Calc.wageTaxCredit = wageTaxCredit;
Calc.wageTaxCreditLimit = wageTaxCreditLimit;
Calc.pensionBase = pensionBase;
Calc.yearendInsuranceEstimate = yearendInsuranceEstimate;
Calc.COMPREHENSIVE = COMPREHENSIVE;
Calc.personalDeductionOf = personalDeductionOf;
Calc.FIN_TAX = FIN_TAX;
Calc.taxBracketDetail = taxBracketDetail;
Calc.finIncomeTaxCalc = finIncomeTaxCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
