/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, floorTo = S.floorTo, won = S.won;
var LOAN_METHODS = {
equalPayment: {
key: 'equalPayment',
label: '원리금균등',
shortLabel: '원리금균등',
desc: '매월 원금+이자를 합쳐 같은 금액을 갚습니다.'
},
equalPrincipal: {
key: 'equalPrincipal',
label: '원금균등',
shortLabel: '원금균등',
desc: '매월 원금을 똑같이 나눠 갚고, 이자는 남은 원금에만 붙습니다.'
},
interestOnly: {
key: 'interestOnly',
label: '만기일시',
shortLabel: '만기일시',
desc: '만기까지 이자만 내고 원금은 마지막에 한 번에 갚습니다.'
}
};
var LOAN_LIMITS = {
maxMonths: 600,          // 50년
maxRatePct: 30,
maxPrincipal: 1000000000000  // 1조 원
};
function loanMethodOf(key) {
return LOAN_METHODS[key] || LOAN_METHODS.equalPayment;
}
function loanPlan(input) {
input = input || {};
var method = loanMethodOf(input.method);
var principal = nonNeg(input.principal);
if (principal > LOAN_LIMITS.maxPrincipal) principal = LOAN_LIMITS.maxPrincipal;
principal = won(principal);
var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), LOAN_LIMITS.maxRatePct));
var months = Math.round(nonNeg(input.months));
if (months < 1) months = 1;
if (months > LOAN_LIMITS.maxMonths) months = LOAN_LIMITS.maxMonths;
var i = ratePct / 12 / 100;
var balance = principal;
var rows = [];
var totalInterest = 0;
var totalPayment = 0;
var totalPrincipalPaid = 0;
var fixedPayment = 0;
var equalPrincipalPart = Math.floor(principal / months);
if (method.key === 'equalPayment') {
if (principal > 0) {
fixedPayment = i > 0
? won(principal * i / (1 - Math.pow(1 + i, -months)))
: won(principal / months);
}
}
for (var m = 1; m <= months; m++) {
var interest = won(balance * i);
var principalPart;
var payment;
if (method.key === 'equalPayment') {
if (m === months) {
principalPart = balance;
} else {
principalPart = fixedPayment - interest;
if (principalPart < 0) principalPart = 0;
if (principalPart > balance) principalPart = balance;
}
} else if (method.key === 'equalPrincipal') {
principalPart = m === months ? balance : Math.min(balance, equalPrincipalPart);
} else {
principalPart = m === months ? balance : 0;
}
payment = principalPart + interest;
balance -= principalPart;
totalInterest += interest;
totalPrincipalPaid += principalPart;
totalPayment += payment;
rows.push({
period: m,
payment: won(payment),
principal: won(principalPart),
interest: won(interest),
balance: won(balance)
});
}
var years = Math.ceil(months / 12);
var yearly = [];
for (var y = 1; y <= years; y++) {
var from = (y - 1) * 12;
var to = Math.min(y * 12, months);
var yPayment = 0, yInterest = 0, yPrincipal = 0;
for (var k = from; k < to; k++) {
yPayment += rows[k].payment;
yInterest += rows[k].interest;
yPrincipal += rows[k].principal;
}
yearly.push({
year: y,
fromPeriod: from + 1,
toPeriod: to,
payment: won(yPayment),
principal: won(yPrincipal),
interest: won(yInterest),
balance: rows[to - 1].balance
});
}
var firstPayment = rows.length ? rows[0].payment : 0;
var lastPayment = rows.length ? rows[rows.length - 1].payment : 0;
var peakPayment = 0;
for (var p = 0; p < rows.length; p++) {
if (rows[p].payment > peakPayment) peakPayment = rows[p].payment;
}
return {
valid: principal > 0,
method: method.key,
methodLabel: method.label,
methodDesc: method.desc,
principal: principal,
ratePct: ratePct,
months: months,
years: years,
monthlyRatePct: i * 100,
fixedPayment: method.key === 'equalPayment' ? fixedPayment : null,
firstPayment: won(firstPayment),
lastPayment: won(lastPayment),
peakPayment: won(peakPayment || firstPayment),
avgPayment: months > 0 ? won(totalPayment / months) : 0,
totalInterest: won(totalInterest),
totalPrincipal: won(totalPrincipalPaid),
totalPayment: won(totalPayment),
interestRatioPct: totalPayment > 0 ? (totalInterest / totalPayment) * 100 : 0,
rows: rows,
yearly: yearly
};
}
function roundPct(v) {
return Math.round((Number(v) || 0) * 1000) / 1000;
}
function dsrAnnualPayment(principal, ratePct, months, method) {
var p = nonNeg(principal);
if (p <= 0) return 0;
var n = Math.max(12, Math.round(nonNeg(months)));
var rate = Math.max(0, toNum(ratePct, 0));
var i = rate / 12 / 100;
if (method === 'equalPrincipal') {
return p * (12 / n + i * (12 - 66 / n));
}
if (i <= 0) return p * 12 / n;
var monthly = p * i / (1 - Math.pow(1 + i, -n));
return monthly * 12;
}
var MORTGAGE_REVERSE = {
maxMonthly: 1000000000,
maxRatePct: 30,
minYears: 1,
maxYears: 50,
defaultYears: 30,
floorUnit: 10000,
dsrSafePct: 30,
dsrBankPct: 40,
dsrNonBankPct: 50,
stressAddPct: 3.0,
rateDeltas: [-1.0, -0.5, 0, 0.5, 1.0]
};
function mortgageReversePrincipal(monthly, ratePct, months, method) {
var m = nonNeg(monthly);
if (m <= 0) return 0;
var n = Math.max(1, Math.round(nonNeg(months)));
var i = Math.max(0, toNum(ratePct, 0)) / 12 / 100;
if (method === 'equalPrincipal') {
var factor = 1 / n + i;
return factor > 0 ? m / factor : 0;
}
if (i <= 0) return m * n;
return m * (1 - Math.pow(1 + i, -n)) / i;
}
function mortgageReverseSummary(p) {
return {
key: p.key,
label: p.label,
maxPrincipalRaw: p.maxPrincipalRaw,
maxPrincipal: p.maxPrincipal,
firstPayment: p.firstPayment,
lastPayment: p.lastPayment,
avgPayment: p.avgPayment,
totalInterest: p.totalInterest,
totalPayment: p.totalPayment,
interestRatioPct: p.interestRatioPct,
annualPayment: p.annualPayment,
requiredIncome40: p.requiredIncome40,
requiredIncome50: p.requiredIncome50,
safeIncome: p.safeIncome
};
}
function mortgageReverseCalc(input) {
input = input || {};
var monthly = won(Math.min(nonNeg(input.monthly), MORTGAGE_REVERSE.maxMonthly));
var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), MORTGAGE_REVERSE.maxRatePct));
var years = Math.round(nonNeg(input.years));
if (years < MORTGAGE_REVERSE.minYears) years = MORTGAGE_REVERSE.defaultYears;
if (years > MORTGAGE_REVERSE.maxYears) years = MORTGAGE_REVERSE.maxYears;
var months = years * 12;
var method = input.method === 'equalPrincipal' ? 'equalPrincipal' : 'equalPayment';
var valid = monthly > 0;
function planFor(methodKey) {
var raw = valid ? mortgageReversePrincipal(monthly, ratePct, months, methodKey) : 0;
var principal = raw > 0 ? floorTo(raw, MORTGAGE_REVERSE.floorUnit) : 0;
if (principal < 0) principal = 0;
var plan = loanPlan({ principal: principal, ratePct: ratePct, months: months, method: methodKey });
var annual = 0;
var first = Math.min(12, plan.rows.length);
for (var k = 0; k < first; k++) annual += plan.rows[k].payment;
return {
key: methodKey,
label: loanMethodOf(methodKey).label,
maxPrincipalRaw: won(raw),
maxPrincipal: principal,
firstPayment: plan.firstPayment,
lastPayment: plan.lastPayment,
avgPayment: plan.avgPayment,
totalInterest: plan.totalInterest,
totalPayment: plan.totalPayment,
interestRatioPct: plan.interestRatioPct,
annualPayment: won(annual),
requiredIncome40: Math.ceil(annual * 100 / MORTGAGE_REVERSE.dsrBankPct),
requiredIncome50: Math.ceil(annual * 100 / MORTGAGE_REVERSE.dsrNonBankPct),
safeIncome: Math.ceil(annual * 100 / MORTGAGE_REVERSE.dsrSafePct),
plan: plan,
yearly: plan.yearly
};
}
var eqPay = planFor('equalPayment');
var eqPrin = planFor('equalPrincipal');
var sel = method === 'equalPrincipal' ? eqPrin : eqPay;
var plan = sel.plan;
var stressRatePct = roundPct(ratePct + MORTGAGE_REVERSE.stressAddPct);
var stressAnnual = sel.maxPrincipal > 0 ? dsrAnnualPayment(sel.maxPrincipal, stressRatePct, months, method) : 0;
var stressIncome40 = Math.ceil(stressAnnual * 100 / MORTGAGE_REVERSE.dsrBankPct);
var rateScenarios = [];
for (var d = 0; d < MORTGAGE_REVERSE.rateDeltas.length; d++) {
var delta = MORTGAGE_REVERSE.rateDeltas[d];
var r2 = Math.max(0, roundPct(ratePct + delta));
var raw2 = valid ? mortgageReversePrincipal(monthly, r2, months, method) : 0;
var p2 = raw2 > 0 ? floorTo(raw2, MORTGAGE_REVERSE.floorUnit) : 0;
rateScenarios.push({
deltaPct: delta,
ratePct: r2,
maxPrincipal: p2,
diff: p2 - sel.maxPrincipal,
isCurrent: delta === 0
});
}
var verdictKey = 'none';
var verdictLabel = '—';
if (valid) {
if (eqPay.maxPrincipal > eqPrin.maxPrincipal) { verdictKey = 'equalPayment'; verdictLabel = '원리금균등 한도 우위'; }
else if (eqPrin.maxPrincipal > eqPay.maxPrincipal) { verdictKey = 'equalPrincipal'; verdictLabel = '원금균등 한도 우위'; }
else { verdictKey = 'equal'; verdictLabel = '두 방식 동일'; }
}
var warnings = [];
if (monthly <= 0) warnings.push('매달 갚을 수 있는 금액(월 상환액)을 입력하면 빌릴 수 있는 최대 대출 원금을 계산합니다.');
if (valid && ratePct === 0) warnings.push('금리가 0%라 이자가 0원입니다. 이 경우 원리금균등과 원금균등의 한도가 같습니다.');
if (valid && ratePct >= 20) warnings.push('금리가 20%를 넘습니다. 실제 주담대 금리(2026년 시중은행 약 3~5%대)와 약정 금리를 확인하세요.');
if (valid && method === 'equalPrincipal') warnings.push('원금균등은 첫 달 상환액이 가장 커서 첫 달 기준으로 역산했습니다. 매달 상환액이 줄어듭니다.');
if (valid) warnings.push('DSR 기준 연봉은 기존 대출이 없다고 가정했습니다. 기존 대출이 있으면 그 연 원리금 상환액을 빼고 계산하세요.');
if (valid) warnings.push('실제 은행 심사는 스트레스 금리를 더한 DSR 40%로 한도를 줄입니다. 스트레스 DSR 기준 필요 연봉도 함께 표시했습니다.');
return {
valid: valid,
monthly: monthly,
ratePct: ratePct,
years: years,
months: months,
method: method,
methodLabel: loanMethodOf(method).label,
maxPrincipalRaw: sel.maxPrincipalRaw,
maxPrincipal: sel.maxPrincipal,
firstPayment: sel.firstPayment,
lastPayment: sel.lastPayment,
avgPayment: sel.avgPayment,
totalInterest: sel.totalInterest,
totalPayment: sel.totalPayment,
interestRatioPct: sel.interestRatioPct,
annualPayment: sel.annualPayment,
safeIncome: sel.safeIncome,
requiredIncome40: sel.requiredIncome40,
requiredIncome50: sel.requiredIncome50,
stressRatePct: stressRatePct,
stressAnnualPayment: won(stressAnnual),
stressIncome40: stressIncome40,
methods: { equalPayment: mortgageReverseSummary(eqPay), equalPrincipal: mortgageReverseSummary(eqPrin) },
otherMethod: method === 'equalPrincipal' ? 'equalPayment' : 'equalPrincipal',
verdict: verdictLabel,
verdictKey: verdictKey,
verdictLabel: verdictLabel,
rateScenarios: rateScenarios,
yearly: plan.yearly,
warnings: warnings
};
}
Calc.LOAN_METHODS = LOAN_METHODS;
Calc.LOAN_LIMITS = LOAN_LIMITS;
Calc.loanPlan = loanPlan;
Calc.dsrAnnualPayment = dsrAnnualPayment;
Calc.MORTGAGE_REVERSE = MORTGAGE_REVERSE;
Calc.mortgageReversePrincipal = mortgageReversePrincipal;
Calc.mortgageReverseCalc = mortgageReverseCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
