/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, comma = S.comma, earnedIncomeDeduction = S.earnedIncomeDeduction;
var STUDENT_LOAN = {
ratePctDefault: 1.7,
iclUndergradPct: 20,
iclGradPct: 25,
iclMinAnnual: 360000,
maxGraceYears: 10,
maxRepayYears: 10,
years: {
'2026': { key: '2026', label: '2026년 귀속', grossThreshold: 30370000, incomeThreshold: 20560000, official: true },
'2027': { key: '2027', label: '2027년 귀속', grossThreshold: 32400000, incomeThreshold: 22290000, official: false }
}
};
function iclAnnualFor(cfg, annualIncome, ratePct, voluntary, remaining) {
var excess = Math.max(0, annualIncome - cfg.incomeThreshold);
var over = annualIncome > cfg.incomeThreshold;
var rawAmount = over ? Math.round(excess * ratePct / 100) : 0;
var minApplied = over && rawAmount < STUDENT_LOAN.iclMinAnnual;
var base = over ? Math.max(rawAmount, STUDENT_LOAN.iclMinAnnual) : 0;
var afterVoluntary = Math.max(0, base - voluntary);
var cappedByRemaining = remaining > 0 && afterVoluntary > remaining;
var finalAnnual = cappedByRemaining ? remaining : afterVoluntary;
return {
excess: excess, over: over, rawAmount: rawAmount, minApplied: minApplied,
base: base, afterVoluntary: afterVoluntary, cappedByRemaining: cappedByRemaining,
finalAnnual: finalAnnual
};
}
function studentLoanIclCalc(input) {
input = input || {};
var year = String(input.year) === '2026' ? '2026' : '2027';
var gross = Math.max(0, toNum(input.grossSalary, 0));
var other = Math.max(0, toNum(input.otherIncome, 0));
var grad = !!input.grad;
var voluntary = Math.max(0, toNum(input.voluntary, 0));
var remaining = Math.max(0, toNum(input.remaining, 0));
var ratePct = grad ? STUDENT_LOAN.iclGradPct : STUDENT_LOAN.iclUndergradPct;
var earnedDeduction = gross > 0 ? earnedIncomeDeduction(gross) : 0;
var earnedIncome = Math.max(0, gross - earnedDeduction);
var annualIncome = earnedIncome + other;
if (!(annualIncome > 0)) {
return {
valid: false, reason: 'income', year: year, grad: grad, ratePct: ratePct,
warnings: [], verdictKey: 'none', verdictLabel: '—'
};
}
var cfg = STUDENT_LOAN.years[year];
var cur = iclAnnualFor(cfg, annualIncome, ratePct, voluntary, remaining);
var otherKey = year === '2027' ? '2026' : '2027';
var otherCfg = STUDENT_LOAN.years[otherKey];
var otherRes = iclAnnualFor(otherCfg, annualIncome, ratePct, voluntary, remaining);
var monthly = Math.round(cur.finalAnnual / 12);
var changed = otherRes.finalAnnual - cur.finalAnnual;
var warnings = [];
if (year === '2027') {
warnings.push('2027년 상환기준소득 3,240만 원(총급여 기준, 국무조정실 2026.12.11.)의 소득금액 환산치 2,229만 원은 교육부 고시 전 추정치입니다. 고시가 나오면 달라질 수 있습니다.');
}
if (!cur.over) {
warnings.push('연간 소득금액 ' + comma(annualIncome) + '원이 상환기준소득 ' + comma(cfg.incomeThreshold) +
'원 이하라 의무상환액은 0원입니다(총급여 기준 약 ' + comma(cfg.grossThreshold) + '원).');
} else if (cur.minApplied) {
warnings.push('계산한 의무상환액 ' + comma(cur.rawAmount) + '원이 최소부담의무상환액(연 36만 원)보다 적어 연 36만 원이 적용됩니다.');
}
if (cur.over && voluntary > 0 && cur.base <= voluntary) {
warnings.push('자발적 상환액(' + comma(voluntary) + '원)이 의무상환액 이상이라 올해 통지되는 의무상환액은 0원입니다.');
}
if (cur.cappedByRemaining) {
warnings.push('남은 대출원리금(' + comma(remaining) + '원) 한도 안에서만 상환하므로 ' + comma(cur.finalAnnual) + '원을 적용했습니다.');
}
if (grad) {
warnings.push('대학원 대출은 상환율 25%입니다. 학부·대학원 대출이 모두 남아 있으면 원칙적으로 25%를 적용하고, 대학원 원리금을 먼저 상환해 잔액이 25% 계산액보다 작아지면 20%를 적용합니다(시행령 제10조).');
}
var verdictKey = 'none';
var verdictLabel = '—';
if (cur.finalAnnual > 0) {
verdictKey = 'warn';
verdictLabel = '의무상환 대상';
} else {
verdictKey = 'safe';
verdictLabel = '의무상환 없음';
}
return {
valid: true,
year: year,
yearLabel: cfg.label,
otherYear: otherKey,
grossSalary: gross,
otherIncome: other,
earnedDeduction: earnedDeduction,
earnedIncome: earnedIncome,
annualIncome: annualIncome,
threshold: cfg.incomeThreshold,
grossThreshold: cfg.grossThreshold,
thresholdOfficial: cfg.official,
ratePct: ratePct,
grad: grad,
excess: cur.excess,
over: cur.over,
rawAmount: cur.rawAmount,
minApplied: cur.minApplied,
base: cur.base,
voluntary: voluntary,
afterVoluntary: cur.afterVoluntary,
cappedByRemaining: cur.cappedByRemaining,
finalAnnual: cur.finalAnnual,
monthly: monthly,
otherFinal: otherRes.finalAnnual,
changeAmount: changed,
warnings: warnings,
verdictKey: verdictKey,
verdictLabel: verdictLabel
};
}
function studentLoanRepayCalc(input) {
input = input || {};
var principal = Math.max(0, toNum(input.principal, 0));
var ratePct = Math.max(0, Math.min(20, toNum(input.ratePct, STUDENT_LOAN.ratePctDefault)));
var graceYears = Math.max(0, Math.min(STUDENT_LOAN.maxGraceYears, Math.floor(toNum(input.graceYears, 0))));
var repayYears = Math.max(1, Math.min(STUDENT_LOAN.maxRepayYears, Math.floor(toNum(input.repayYears, 10))));
var method = String(input.method) === 'equalPrincipal' ? 'equalPrincipal' : 'equalPayment';
if (!(principal > 0)) {
return { valid: false, reason: 'principal', method: method, warnings: [], verdictKey: 'none', verdictLabel: '—' };
}
var i = ratePct / 100 / 12;
var n = repayYears * 12;
var monthly, firstMonthly, lastMonthly, phaseInterest;
if (method === 'equalPrincipal') {
var pr = principal / n;
firstMonthly = pr + principal * i;
lastMonthly = pr + pr * i;
monthly = firstMonthly;
phaseInterest = principal * i * (n + 1) / 2;
} else {
monthly = i === 0 ? principal / n : principal * i / (1 - Math.pow(1 + i, -n));
firstMonthly = monthly;
lastMonthly = monthly;
phaseInterest = monthly * n - principal;
}
var graceMonthlyInterest = principal * i;
var graceInterest = graceMonthlyInterest * graceYears * 12;
var totalInterest = Math.round(phaseInterest + graceInterest);
var totalPay = Math.round(principal) + totalInterest;
var warnings = [];
if (graceYears > 0) {
warnings.push('거치기간 ' + graceYears + '년 동안에는 원금은 그대로이고 이자만 매달 납부합니다(월 ' + comma(Math.round(graceMonthlyInterest)) + '원, 거치기간 이자 합계 ' + comma(Math.round(graceInterest)) + '원).');
}
if (ratePct === 0) {
warnings.push('금리 0%로 가정했습니다. 실제 학자금대출 기본금리는 연 1.7%(2026학년도 2학기 고시)입니다.');
}
var verdictKey = 'safe';
var verdictLabel = method === 'equalPrincipal'
? '첫 달 ' + comma(Math.round(firstMonthly)) + '원'
: '월 ' + comma(Math.round(monthly)) + '원';
return {
valid: true,
principal: principal,
ratePct: ratePct,
graceYears: graceYears,
repayYears: repayYears,
method: method,
months: n,
monthly: Math.round(monthly),
firstMonthly: Math.round(firstMonthly),
lastMonthly: Math.round(lastMonthly),
graceMonthlyInterest: Math.round(graceMonthlyInterest),
phaseInterest: Math.round(phaseInterest),
graceInterest: Math.round(graceInterest),
totalInterest: totalInterest,
totalPay: totalPay,
warnings: warnings,
verdictKey: verdictKey,
verdictLabel: verdictLabel
};
}
Calc.STUDENT_LOAN = STUDENT_LOAN;
Calc.studentLoanIclCalc = studentLoanIclCalc;
Calc.studentLoanRepayCalc = studentLoanRepayCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
