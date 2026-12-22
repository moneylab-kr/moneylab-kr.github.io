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
function childTaxCredit(children) {
var n = Math.floor(Math.max(0, toNum(children, 0)));
if (n <= 0) return 0;
if (n === 1) return 250000;
if (n === 2) return 550000;
return 550000 + (n - 2) * 400000;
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
var BIZ_TYPES = {
youtube:    { key: 'youtube',    code: '940306', label: '유튜버·1인미디어 창작자(인적용역)', basePct: 64.1, overPct: 49.7 },
developer:  { key: 'developer',  code: '940909', label: '컴퓨터프로그래머·개발 프리랜서', basePct: 64.1, overPct: 49.7 },
software:   { key: 'software',   code: '940926', label: '소프트웨어 프리랜서', basePct: 64.4, overPct: 50.2 },
writer:     { key: 'writer',     code: '940100', label: '작가·원고료·인세', basePct: 58.7, overPct: 42.2 },
advisor:    { key: 'advisor',    code: '940600', label: '자문·감독·지도료·고문료', basePct: 58.4, overPct: 41.8 },
instructor: { key: 'instructor', code: '940903', label: '재단사·학원강사', basePct: 61.7, overPct: 46.4 },
lesson:     { key: 'lesson',     code: '940920', label: '학습지·방문강사', basePct: 75.0, overPct: 65.0 },
driver:     { key: 'driver',     code: '940913', label: '대리운전기사', basePct: 73.7, overPct: 63.2 },
delivery:   { key: 'delivery',   code: '940918', label: '퀵서비스·배달원', basePct: 79.4, overPct: 71.2 },
online:     { key: 'online',     code: '724000', label: '온라인정보제공업(블로그·콘텐츠 판매)', basePct: 76.0, overPct: 0 },
media:      { key: 'media',      code: '921505', label: '미디어콘텐츠 창작업', basePct: 71.2, overPct: 0 },
design:     { key: 'design',     code: '749910', label: '시각디자인', basePct: 78.8, overPct: 0 },
office:     { key: 'office',     code: '749937', label: '기타 사무지원·사업서비스', basePct: 81.7, overPct: 0 },
direct:     { key: 'direct',     code: '',       label: '직접 입력(내 업종 경비율)', basePct: 0, overPct: 0 }
};
function bizTypeOf(key) {
return BIZ_TYPES[key] || BIZ_TYPES.direct;
}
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
function bizExpenseOf(input) {
input = input || {};
var revenue = won(nonNeg(input.revenue));
var mode = input.mode === 'actual' ? 'actual' : 'simple';
var ratePct = Math.min(100, Math.max(0, toNum(input.ratePct, 0)));
var overPct = Math.min(100, Math.max(0, toNum(input.overPct, 0)));
var baseRevenue = 0;
var baseExpense = 0;
var overRevenue = 0;
var overExpense = 0;
if (revenue > 0) {
if (mode === 'simple' && overPct > 0) {
baseRevenue = Math.min(revenue, COMPREHENSIVE.bizSimpleBaseLimit);
overRevenue = Math.max(0, revenue - baseRevenue);
baseExpense = won(baseRevenue * ratePct / 100);
overExpense = won(overRevenue * overPct / 100);
} else {
baseRevenue = revenue;
baseExpense = won(revenue * ratePct / 100);
}
}
var expense = baseExpense + overExpense;
return {
revenue: revenue,
mode: mode,
ratePct: ratePct,
overPct: overPct,
baseRevenue: baseRevenue,
baseExpense: baseExpense,
overRevenue: overRevenue,
overExpense: overExpense,
splits: mode === 'simple' && overPct > 0 && overRevenue > 0,
expense: expense,
expenseRatePct: revenue > 0 ? expense / revenue * 100 : 0,
income: Math.max(0, revenue - expense)
};
}
function salaryOnlySettlement(gross, dependents, children) {
var g = won(nonNeg(gross));
var pd = personalDeductionOf(dependents);
var kid = Math.max(0, Math.round(toNum(children, 0)));
var earned = earnedIncomeDeduction(g);
var insurance = g > 0 ? yearendInsuranceEstimate(g).total : 0;
var taxBase = Math.max(0, g - earned - pd.amount - insurance);
var calc = incomeTaxOf(taxBase);
var wage = wageTaxCredit(calc.tax, g);
var child = childTaxCredit(kid);
var standard = COMPREHENSIVE.standardCreditWorker;
var determined = Math.max(0, calc.tax - (wage + child + standard));
var local = won(determined * COMPREHENSIVE.localRatePct / 100);
return {
gross: g,
earnedDeduction: earned,
personalDeduction: pd.amount,
insurance: insurance,
taxBase: taxBase,
calcTax: calc.tax,
wageCredit: wage,
childCredit: child,
standardCredit: standard,
determined: determined,
local: local,
total: determined + local
};
}
function comprehensiveSettlement(input) {
input = input || {};
var C = COMPREHENSIVE;
var warnings = [];
var salaryGross = won(nonNeg(input.salaryGross));
var pd = personalDeductionOf(input.dependents);
var deps = pd.count;
var children = Math.max(0, Math.round(toNum(input.children, 0)));
if (children > deps - 1) children = Math.max(0, deps - 1);
var earnedDeduction = earnedIncomeDeduction(salaryGross);
var salaryIncome = Math.max(0, salaryGross - earnedDeduction);
var bizType = bizTypeOf(input.bizType);
var biz = bizExpenseOf({
revenue: input.bizRevenue,
mode: input.bizMode,
ratePct: input.bizRatePct,
overPct: input.bizOverPct
});
var otherRevenue = won(nonNeg(input.otherRevenue));
var otherExpense = won(otherRevenue * C.otherExpenseRatePct / 100);
var otherIncome = Math.max(0, otherRevenue - otherExpense);
var otherInclude = !!input.otherInclude;
var otherAggregated = otherRevenue > 0 && (otherIncome > C.otherThreshold || otherInclude);
var financeIncome = won(nonNeg(input.financeIncome));
var financeAggregated = financeIncome > C.financeThreshold;
var totalIncome = salaryIncome + biz.income +
(otherAggregated ? otherIncome : 0) + (financeAggregated ? financeIncome : 0);
var insurance = salaryGross > 0 ? yearendInsuranceEstimate(salaryGross) : { total: 0, pension: 0, health: 0, longTerm: 0, employment: 0 };
var extraDeduction = won(nonNeg(input.extraDeduction));
var deductionWanted = pd.amount + insurance.total + extraDeduction;
var deductionTotal = Math.min(totalIncome, deductionWanted);
var taxBase = Math.max(0, totalIncome - deductionTotal);
var calcTax = 0;
var financeMethod = 'none';
var financeCompare = null;
if (financeAggregated && financeIncome > 0) {
var thresholdTax = won(C.financeThreshold * C.financeRatePct / 100);
var aggregateBase = Math.max(0, taxBase - C.financeThreshold);
var aggregateTax = incomeTaxOf(aggregateBase).tax + thresholdTax;
var separateBase = Math.max(0, taxBase - financeIncome);
var separateTax = incomeTaxOf(separateBase).tax + won(financeIncome * C.financeRatePct / 100);
financeMethod = aggregateTax >= separateTax ? 'aggregate' : 'separate';
calcTax = Math.max(aggregateTax, separateTax);
financeCompare = {
aggregateTax: aggregateTax,
separateTax: separateTax,
thresholdTax: thresholdTax,
method: financeMethod
};
} else {
calcTax = incomeTaxOf(taxBase).tax;
}
var bracket = incomeTaxOf(financeMethod === 'aggregate' ? Math.max(0, taxBase - C.financeThreshold) : taxBase);
var wageBase = totalIncome > 0 && salaryIncome > 0 ? won(calcTax * salaryIncome / totalIncome) : 0;
var wageCredit = salaryIncome > 0 ? wageTaxCredit(wageBase, salaryGross) : 0;
var childCredit = childTaxCredit(children);
var standardCredit = salaryGross > 0 ? C.standardCreditWorker : C.standardCreditOther;
var extraCredit = won(nonNeg(input.extraCredit));
var creditWanted = wageCredit + childCredit + standardCredit + extraCredit;
var creditUsed = Math.min(creditWanted, calcTax);
var determined = Math.max(0, calcTax - creditWanted);
var localTax = won(determined * C.localRatePct / 100);
var determinedTotal = determined + localTax;
var salaryPaidAuto = input.salaryPaidAuto === undefined ? true : !!input.salaryPaidAuto;
var salaryOnly = salaryOnlySettlement(salaryGross, deps, children);
var salaryPaid = salaryGross > 0
? (salaryPaidAuto ? salaryOnly.determined : won(nonNeg(input.salaryPaid)))
: 0;
var bizWithhold = input.bizWithhold === undefined ? true : !!input.bizWithhold;
var bizPaid = bizWithhold && biz.income > 0 ? won(biz.revenue * C.businessRatePct / 100) : 0;
var otherPaid = otherAggregated ? won(otherIncome * C.otherIncomeRatePct / 100) : 0;
var financePaid = financeAggregated ? won(financeIncome * C.financeRatePct / 100) : 0;
var paidIncome = salaryPaid + bizPaid + otherPaid + financePaid;
var paidLocal = won(paidIncome * C.localRatePct / 100);
var paidTotal = paidIncome + paidLocal;
var diff = determinedTotal - paidTotal;   // 양수면 추가 납부, 음수면 환급
var additional = diff > 0 ? diff : 0;
var refund = diff < 0 ? -diff : 0;
var otherSeparateTax = otherRevenue > 0 && !otherAggregated ? won(otherIncome * C.otherTotalRatePct / 100) : 0;
var financeSeparateTax = financeIncome > 0 && !financeAggregated ? won(financeIncome * C.financeTotalRatePct / 100) : 0;
var separateTax = otherSeparateTax + financeSeparateTax;
var totalBurden = determinedTotal + separateTax;
var incomeForRate = salaryGross + biz.revenue + otherRevenue + financeIncome;
var grossTotal = salaryGross + biz.revenue + otherRevenue + financeIncome;
var valid = grossTotal > 0;
if (!valid) {
warnings.push('근로·사업·기타·금융소득 중 하나 이상을 입력하면 5월 종합소득세 정산액이 계산됩니다.');
}
if (valid && totalIncome <= 0) {
warnings.push('기타·금융소득이 분리과세로 종결되어 5월에 합산 신고할 종합소득이 없습니다. 다른 소득이 없는 경우 원천징수로 납세의무가 끝납니다.');
}
if (salaryGross > 0 && biz.revenue > 0) {
warnings.push('근로소득과 사업소득을 합산합니다. 회사 연말정산은 근로소득만 반영하므로, 합산된 과세표준에 더 높은 세율이 적용되어 5월에 추가 납부가 생기기 쉽습니다.');
}
if (biz.mode === 'simple' && biz.revenue >= C.bizSimpleMaxRevenue) {
warnings.push('사업 수입이 7,500만 원 이상이면 단순경비율을 쓸 수 없습니다(소득세법 시행령 제143조④). 실제 경비율을 입력해 다시 계산하세요.');
}
if (biz.mode === 'simple' && biz.overRevenue > 0) {
warnings.push('인적용역 단순경비율은 수입 4,000만 원까지 기본율(' + biz.ratePct + '%), 넘는 금액에는 초과율(' + biz.overPct + '%)을 적용했습니다.');
}
if (otherRevenue > 0 && otherIncome > C.otherThreshold) {
warnings.push('기타소득금액이 ' + comma(otherIncome) + '원으로 300만 원을 넘어 종합소득에 합산했습니다. 미리 뗀 8.8%는 기납부세액으로 빼 줍니다.');
}
if (otherRevenue > 0 && otherIncome <= C.otherThreshold && !otherAggregated) {
warnings.push('기타소득금액이 300만 원 이하라 원천징수 22%(지급액의 8.8%)로 분리과세 종결했습니다. 다른 소득과 합산하면 세금이 달라질 수 있습니다.');
}
if (financeAggregated) {
warnings.push('금융소득이 2,000만 원을 넘어 초과분이 아니라 금융소득 전액을 종합소득에 합산하고, 2,000만 원까지는 14%로 계산하는 비교과세를 적용했습니다(소득세법 제62조).');
}
if (financeIncome > 0 && !financeAggregated) {
warnings.push('금융소득이 2,000만 원 이하라 15.4% 원천징수로 분리과세 종결했습니다. 이 금액은 5월 신고 대상이 아닙니다.');
}
if (refund > 0) {
warnings.push('합산 후에도 미리 낸 세금이 더 많아 환급 방향입니다. 부업 소득의 경비율·기타소득 분리과세 여부를 바꾸면 결과가 달라집니다.');
}
if (additional > 0 && salaryGross > 0) {
warnings.push('회사에서 떼지 않은 부업 소득분 세금 ' + comma(additional) + '원을 5월에 더 내야 합니다. 5월 31일까지 신고하면 무신고 가산세 20%와 납부지연 가산세를 피할 수 있습니다.');
}
return {
valid: valid,
year: C.year,
salaryGross: salaryGross,
salaryDeduction: earnedDeduction,
salaryIncome: salaryIncome,
salaryPaidAuto: salaryPaidAuto,
salaryPaid: salaryPaid,
salaryOnly: salaryOnly,
business: biz,
bizType: bizType,
bizPaid: bizPaid,
bizWithhold: bizWithhold,
otherRevenue: otherRevenue,
otherExpense: otherExpense,
otherIncome: otherIncome,
otherAggregated: otherAggregated,
otherInclude: otherInclude,
otherPaid: otherPaid,
otherSeparateTax: otherSeparateTax,
financeIncome: financeIncome,
financeAggregated: financeAggregated,
financePaid: financePaid,
financeSeparateTax: financeSeparateTax,
financeMethod: financeMethod,
financeCompare: financeCompare,
totalIncome: totalIncome,
dependents: deps,
children: children,
personalDeduction: pd.amount,
insurance: insurance.total,
insuranceParts: insurance,
extraDeduction: extraDeduction,
deductionTotal: deductionTotal,
deductionWanted: deductionWanted,
taxBase: taxBase,
calcTax: calcTax,
bracket: bracket,
ratePct: bracket.ratePct,
wageBase: wageBase,
wageCredit: wageCredit,
childCredit: childCredit,
standardCredit: standardCredit,
extraCredit: extraCredit,
creditWanted: creditWanted,
creditUsed: creditUsed,
determined: determined,
localTax: localTax,
determinedTotal: determinedTotal,
paidIncome: paidIncome,
paidLocal: paidLocal,
paidTotal: paidTotal,
settle: diff,
additional: additional,
refund: refund,
separateTax: separateTax,
totalBurden: totalBurden,
effectiveRatePct: incomeForRate > 0 ? totalBurden / incomeForRate * 100 : 0,
warnings: warnings
};
}
Calc.incomeTaxOf = incomeTaxOf;
Calc.PAYROLL = PAYROLL;
Calc.wageTaxCredit = wageTaxCredit;
Calc.wageTaxCreditLimit = wageTaxCreditLimit;
Calc.childTaxCredit = childTaxCredit;
Calc.pensionBase = pensionBase;
Calc.yearendInsuranceEstimate = yearendInsuranceEstimate;
Calc.COMPREHENSIVE = COMPREHENSIVE;
Calc.BIZ_TYPES = BIZ_TYPES;
Calc.bizTypeOf = bizTypeOf;
Calc.personalDeductionOf = personalDeductionOf;
Calc.bizExpenseOf = bizExpenseOf;
Calc.salaryOnlySettlement = salaryOnlySettlement;
Calc.comprehensiveSettlement = comprehensiveSettlement;
})(typeof globalThis !== 'undefined' ? globalThis : this);
