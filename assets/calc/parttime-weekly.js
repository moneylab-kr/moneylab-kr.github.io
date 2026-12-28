/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, floorTo = S.floorTo, won = S.won, comma = S.comma, incomeTaxBracketOf = S.incomeTaxBracketOf, PAYROLL = S.PAYROLL, earnedIncomeDeduction = S.earnedIncomeDeduction, pensionBase = S.pensionBase;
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
var PARTTIME = {
years: {
'2026': { label: '2026년', minWage: 10320, prevWage: 10030, raisePct: 2.9,
source: '고용노동부 고시 제2025-47호 (2025.8.5.)', monthlyMin: 2156880 },
'2027': { label: '2027년', minWage: 10700, prevWage: 10320, raisePct: 3.7,
source: '고용노동부 고시 제2026-60호 (2026.8.5.)', monthlyMin: 2236300 }
},
wageHistory: [
{ year: '2024년', wage: 9860, raisePct: 2.5 },
{ year: '2025년', wage: 10030, raisePct: 1.7 },
{ year: '2026년', wage: 10320, raisePct: 2.9 },
{ year: '2027년', wage: 10700, raisePct: 3.7 }
],
thresholdHours: 15,
fullHours: 40,
maxHolidayHours: 8,
maxWeeklyHours: 168,
maxWage: 1000000,
withholdingPct: 3.3,
tableHours: [14, 15, 20, 25, 30, 35, 40]
};
function parttimeHolidayHours(weeklyHours, attend) {
if (attend === false) return 0;
if (!(weeklyHours >= PARTTIME.thresholdHours)) return 0;
var h = weeklyHours / PARTTIME.fullHours * PARTTIME.maxHolidayHours;
if (h > PARTTIME.maxHolidayHours) h = PARTTIME.maxHolidayHours;
return Math.round(h * 100) / 100;
}
function parttimeCalc(input) {
input = input || {};
var yearKey = String(input.year) === '2026' ? '2026' : '2027';
var y = PARTTIME.years[yearKey];
var wage = toNum(input.wage, y.minWage);
if (!(wage > 0)) return { valid: false, reason: 'wage' };
if (wage > PARTTIME.maxWage) wage = PARTTIME.maxWage;
wage = won(wage);
var weeklyHours = toNum(input.hours, 20);
if (!(weeklyHours > 0)) return { valid: false, reason: 'hours' };
if (weeklyHours > PARTTIME.maxWeeklyHours) weeklyHours = PARTTIME.maxWeeklyHours;
weeklyHours = Math.round(weeklyHours * 100) / 100;
var attend = input.attend !== false;
var mode = input.mode === 'freelance' ? 'freelance' : (input.mode === 'none' ? 'none' : 'employee');
var under15 = weeklyHours < PARTTIME.thresholdHours;
var holidayHours = parttimeHolidayHours(weeklyHours, attend);
var eligible = attend && !under15;
var holidayPay = won(holidayHours * wage);
var weeklyBasePay = won(weeklyHours * wage);
var weeklyTotal = weeklyBasePay + holidayPay;
var effectiveHourly = won(weeklyTotal / weeklyHours);
var weekFactor = 365 / 7 / 12;
var monthlyWorkHours = Math.round(weeklyHours * weekFactor);
var monthlyHours = Math.round((weeklyHours + holidayHours) * weekFactor);
var monthlyHolidayHours = monthlyHours - monthlyWorkHours;
if (monthlyHolidayHours < 0) monthlyHolidayHours = 0;
var monthlyGross = won(monthlyHours * wage);
var monthlyHolidayPay = won(monthlyHolidayHours * wage);
var monthlyWorkPay = monthlyGross - monthlyHolidayPay;
var effectiveMode = mode;
if (mode === 'employee' && under15) effectiveMode = 'none';
var insurance = { pensionBase: 0, pension: 0, health: 0, ltc: 0, employment: 0, total: 0 };
var incomeTax = 0, localTax = 0, withholding = 0, netMonthly = monthlyGross;
if (effectiveMode === 'employee') {
var pay = salaryNetPay({ monthlySalary: monthlyGross, monthlyNonTaxable: 0, dependents: 1, children: 0 });
insurance = pay.insurance;
incomeTax = pay.tax.monthlyIncomeTax;
localTax = pay.tax.monthlyLocalTax;
netMonthly = pay.netMonthly;
} else if (effectiveMode === 'freelance') {
withholding = won(monthlyGross * PARTTIME.withholdingPct / 100);
netMonthly = monthlyGross - withholding;
}
var totalDeduction = monthlyGross - netMonthly;
var deductionRatePct = monthlyGross > 0 ? Math.round(totalDeduction / monthlyGross * 1000) / 10 : 0;
var belowMin = wage < y.minWage;
var shortfall = Math.max(0, y.minWage - wage);
var verdictKey = 'safe';
var verdictLabel = '주휴수당 대상';
if (belowMin) { verdictKey = 'over'; verdictLabel = '최저임금 미달'; }
else if (under15) { verdictKey = 'warn'; verdictLabel = '주 15시간 미만'; }
else if (!attend) { verdictKey = 'warn'; verdictLabel = '결근 — 이번 주 없음'; }
var hoursTable = [];
for (var i = 0; i < PARTTIME.tableHours.length; i++) {
var h = PARTTIME.tableHours[i];
var hh = parttimeHolidayHours(h, true);
var hp = won(hh * wage);
var mh = Math.round((h + hh) * weekFactor);
hoursTable.push({
hours: h, holidayHours: hh, holidayPay: hp,
weeklyBase: won(h * wage), weeklyTotal: won(h * wage) + hp,
monthlyHours: mh, monthlyGross: won(mh * wage), eligible: h >= PARTTIME.thresholdHours
});
}
var netCompare = [];
var empPay = salaryNetPay({ monthlySalary: monthlyGross, monthlyNonTaxable: 0, dependents: 1, children: 0 });
netCompare.push({
key: 'employee', label: '근로자 (4대보험·근로소득세)',
deduction: monthlyGross - empPay.netMonthly, netMonthly: empPay.netMonthly,
note: under15 ? '주 15시간 미만은 4대보험 가입 대상이 아닐 수 있음' : '국민연금·건강보험·장기요양·고용보험 + 근로소득세 추정'
});
var frWithhold = won(monthlyGross * PARTTIME.withholdingPct / 100);
netCompare.push({
key: 'freelance', label: '프리랜서 (3.3% 원천징수)',
deduction: frWithhold, netMonthly: monthlyGross - frWithhold,
note: '사업소득 3%(지방소득세 0.3%) 원천징수, 다음 해 5월 종합소득세 정산'
});
netCompare.push({
key: 'none', label: '공제 없음 (단기·무보험)',
deduction: 0, netMonthly: monthlyGross,
note: '4대보험·세금 공제 없이 받는 세전 금액 그대로'
});
var warnings = [];
if (belowMin) {
warnings.push('입력한 시급 ' + comma(wage) + '원은 ' + y.label + ' 최저시급 ' + comma(y.minWage) + '원보다 ' + comma(shortfall) + '원 낮습니다. 최저임금법 위반(3년 이하 징역 또는 2,000만 원 이하 벌금)에 해당할 수 있으니 고용노동부 상담 1350에 문의하세요.');
} else if (wage === y.minWage) {
warnings.push(y.label + ' 최저시급 그대로입니다. 주휴수당을 포함하면 주 15~40시간 기준 실질 시급은 ' + comma(won(wage * 1.2)) + '원(120%)이 됩니다.');
}
if (under15) {
warnings.push('4주 평균 1주 소정근로시간이 15시간 미만이면 주휴수당과 연차유급휴가가 적용되지 않습니다(근로기준법 제18조 제3항). 4주 평균이 15시간 이상이면 15시간 미만인 주가 섞여도 대상이니 계약서·스케줄표로 확인하세요.');
} else if (!attend) {
warnings.push('그 주 소정근로일에 결근이 있으면 그 주의 주휴수당은 발생하지 않습니다(근로기준법 시행령 제30조 제1항). 지각·조퇴·외출은 결근이 아니어서 개근으로 인정됩니다.');
}
if (weeklyHours > PARTTIME.fullHours) {
warnings.push('주 소정근로시간이 40시간을 넘어도 주휴시간은 최대 8시간까지만 인정됩니다. 40시간을 넘는 연장근로는 가산수당(5인 이상 사업장)을 따로 확인하세요.');
}
if (mode === 'employee' && under15) {
warnings.push('주 15시간 미만은 4대보험 가입 대상이 아닌 경우가 많아 공제 없이 계산했습니다. 실제로 국민연금·건강보험·고용보험이 적용되는지는 사업장에 확인하세요.');
} else if (effectiveMode === 'employee') {
warnings.push('4대보험료와 근로소득세는 월 급여를 연간으로 환산해 연봉 실수령 계산식으로 추정한 값입니다. 부양가족·비과세·건강보험 최저보험료 등에 따라 실제 공제액은 달라질 수 있습니다.');
}
if (eligible) {
warnings.push('주휴수당은 5인 미만 사업장·아르바이트·계약직에도 모두 적용됩니다. 주휴수당이 월급에 포함돼 있는지 근로계약서의 소정근로시간이 209시간 기준인지 확인하세요.');
}
return {
valid: true,
year: yearKey,
yearLabel: y.label,
source: y.source,
minWage: y.minWage,
prevWage: y.prevWage,
raisePct: y.raisePct,
monthlyMin: y.monthlyMin,
wage: wage,
belowMin: belowMin,
shortfall: shortfall,
weeklyHours: weeklyHours,
attend: attend,
eligible: eligible,
holidayHours: holidayHours,
holidayPay: holidayPay,
weeklyBasePay: weeklyBasePay,
weeklyTotal: weeklyTotal,
effectiveHourly: effectiveHourly,
monthlyWorkHours: monthlyWorkHours,
monthlyHolidayHours: monthlyHolidayHours,
monthlyHours: monthlyHours,
monthlyGross: monthlyGross,
monthlyHolidayPay: monthlyHolidayPay,
monthlyWorkPay: monthlyWorkPay,
mode: mode,
effectiveMode: effectiveMode,
insurance: insurance,
incomeTax: incomeTax,
localTax: localTax,
withholding: withholding,
totalDeduction: totalDeduction,
deductionRatePct: deductionRatePct,
netMonthly: netMonthly,
verdictKey: verdictKey,
verdictLabel: verdictLabel,
hoursTable: hoursTable,
netCompare: netCompare,
wageHistory: PARTTIME.wageHistory,
warnings: warnings
};
}
Calc.salaryNetPay = salaryNetPay;
Calc.simpleTableDeduction = simpleTableDeduction;
Calc.wageTaxCredit = wageTaxCredit;
Calc.wageTaxCreditLimit = wageTaxCreditLimit;
Calc.childTaxCredit = childTaxCredit;
Calc.childMonthlyCredit = childMonthlyCredit;
Calc.PARTTIME = PARTTIME;
Calc.parttimeHolidayHours = parttimeHolidayHours;
Calc.parttimeCalc = parttimeCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
