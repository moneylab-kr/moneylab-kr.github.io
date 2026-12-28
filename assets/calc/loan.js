/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won;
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
var LOAN_METHOD_KEYS = ['equalPayment', 'equalPrincipal', 'interestOnly'];
var LOAN_LIMITS = {
maxMonths: 600,          // 50년
maxRatePct: 30,
maxPrincipal: 1000000000000  // 1조 원
};
function loanMethodOf(key) {
return LOAN_METHODS[key] || LOAN_METHODS.equalPayment;
}
function loanTermMonths(value, unit) {
var v = nonNeg(value);
var months = unit === 'year' ? Math.round(v * 12) : Math.round(v);
if (!isFinite(months) || months < 1) months = 1;
if (months > LOAN_LIMITS.maxMonths) months = LOAN_LIMITS.maxMonths;
return months;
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
function compareLoan(input) {
input = input || {};
var months = input.months != null && input.months !== ''
? Math.round(nonNeg(input.months))
: loanTermMonths(input.years, 'year');
if (!months || months < 1) months = 1;
if (months > LOAN_LIMITS.maxMonths) months = LOAN_LIMITS.maxMonths;
var base = {
principal: nonNeg(input.principal),
ratePct: Math.max(0, Math.min(toNum(input.ratePct, 0), LOAN_LIMITS.maxRatePct)),
months: months
};
var plans = {};
var cheapest = null;
var priciest = null;
var firstMin = null;
var firstMax = null;
for (var idx = 0; idx < LOAN_METHOD_KEYS.length; idx++) {
var key = LOAN_METHOD_KEYS[idx];
var opt = { principal: base.principal, ratePct: base.ratePct, months: base.months, method: key };
var plan = loanPlan(opt);
plans[key] = plan;
if (cheapest === null || plan.totalInterest < plans[cheapest].totalInterest) cheapest = key;
if (priciest === null || plan.totalInterest > plans[priciest].totalInterest) priciest = key;
if (firstMin === null || plan.firstPayment < firstMin) firstMin = plan.firstPayment;
if (firstMax === null || plan.firstPayment > firstMax) firstMax = plan.firstPayment;
}
var warnings = [];
if (base.principal <= 0) warnings.push('대출 원금을 입력하면 상환액과 이자가 계산됩니다.');
if (base.ratePct === 0) warnings.push('연 이자율이 0%입니다. 어느 방식이든 이자는 0원이고, 월 상환액만 달라집니다.');
if (base.principal > 0 && base.months < 12) warnings.push('기간이 1년 미만입니다. 실제 상품은 최소 기간이 정해져 있는 경우가 많으니 약정 조건을 확인하세요.');
if (base.principal > 0 && base.ratePct > 0 && plans.equalPayment.firstPayment <= plans.equalPayment.rows[0].interest) {
warnings.push('원금보다 이자가 큰 조건이라 원리금균등 상환액으로는 원금이 거의 줄지 않습니다. 기간과 금리를 확인하세요.');
}
return {
valid: base.principal > 0,
principal: won(base.principal),
ratePct: base.ratePct,
months: base.months,
years: Math.ceil(base.months / 12),
monthlyRatePct: base.ratePct / 12,
plans: plans,
cheapest: cheapest,
priciest: priciest,
interestSpread: plans[priciest].totalInterest - plans[cheapest].totalInterest,
paymentSpread: firstMax - firstMin,
warnings: warnings
};
}
Calc.LOAN_METHODS = LOAN_METHODS;
Calc.LOAN_METHOD_KEYS = LOAN_METHOD_KEYS;
Calc.LOAN_LIMITS = LOAN_LIMITS;
Calc.loanTermMonths = loanTermMonths;
Calc.loanPlan = loanPlan;
Calc.compareLoan = compareLoan;
})(typeof globalThis !== 'undefined' ? globalThis : this);
