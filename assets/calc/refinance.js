/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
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
var REFINANCE = {
maxMonths: 600,
maxRatePct: 30,
maxPrepayRatePct: 10,
feeCapMonths: 36,
feeCapDays: 1095,
stampBorrowerSharePct: 50,
stampBrackets: [
{ max: 50000000, total: 0, label: '5천만 원 이하 비과세' },
{ max: 100000000, total: 70000, label: '5천만 원 초과~1억 원 이하 7만 원' },
{ max: 1000000000, total: 150000, label: '1억 원 초과~10억 원 이하 15만 원' },
{ max: Infinity, total: 350000, label: '10억 원 초과 35만 원' }
]
};
function refinanceStampTaxOf(amount) {
var a = nonNeg(amount);
var bracket = REFINANCE.stampBrackets[REFINANCE.stampBrackets.length - 1];
for (var i = 0; i < REFINANCE.stampBrackets.length; i++) {
if (a <= REFINANCE.stampBrackets[i].max) { bracket = REFINANCE.stampBrackets[i]; break; }
}
var share = won(bracket.total * REFINANCE.stampBorrowerSharePct / 100);
return { amount: a, total: bracket.total, share: share, borrowerSharePct: REFINANCE.stampBorrowerSharePct, label: bracket.label };
}
function refinanceCalc(input) {
input = input || {};
var balanceRaw = nonNeg(input.balance);
if (balanceRaw > 1000000000000) balanceRaw = 1000000000000;
var balance = won(balanceRaw);
var oldRatePct = Math.max(0, Math.min(toNum(input.oldRatePct, 0), REFINANCE.maxRatePct));
var newRatePct = Math.max(0, Math.min(toNum(input.newRatePct, 0), REFINANCE.maxRatePct));
var months = Math.round(nonNeg(input.months));
if (months > REFINANCE.maxMonths) months = REFINANCE.maxMonths;
var method = loanMethodOf(input.method);
var prepayRatePct = Math.max(0, Math.min(toNum(input.prepayRatePct, 0), REFINANCE.maxPrepayRatePct));
var prepayWaived = !!input.prepayWaived;
var prepayProrate = input.prepayProrate !== false && input.prepayProrate !== '0' && input.prepayProrate !== 0;
var elapsedMonths = Math.round(nonNeg(input.elapsedMonths));
if (elapsedMonths > REFINANCE.maxMonths) elapsedMonths = REFINANCE.maxMonths;
var extraCost = won(nonNeg(input.extraCost));
var valid = balance > 0 && months >= 1;
var oldPlan = loanPlan({ principal: balance, ratePct: oldRatePct, months: months || 1, method: method.key });
var newPlan = loanPlan({ principal: balance, ratePct: newRatePct, months: months || 1, method: method.key });
var totalInterestSaved = oldPlan.totalInterest - newPlan.totalInterest;
var totalPaymentSaved = oldPlan.totalPayment - newPlan.totalPayment;
var monthlyDiffFirst = oldPlan.firstPayment - newPlan.firstPayment;
var monthlyDiffAvg = oldPlan.avgPayment - newPlan.avgPayment;
var monthlyDiffLast = oldPlan.lastPayment - newPlan.lastPayment;
var feeInfo = { amount: 0, waived: prepayWaived, prorated: prepayProrate, ratePct: prepayRatePct, elapsedDays: 0, feePeriodDays: 0, remainingDays: 0, ratioPct: 0 };
if (balance > 0 && prepayRatePct > 0) {
feeInfo.elapsedDays = Math.round(elapsedMonths * 365 / 12);
var termMonths = elapsedMonths + Math.max(months, 0);
feeInfo.feePeriodDays = Math.min(REFINANCE.feeCapDays, Math.round(termMonths * 365 / 12));
if (prepayWaived) {
feeInfo.amount = 0;
} else if (feeInfo.feePeriodDays <= 0) {
feeInfo.amount = 0;
} else if (!prepayProrate) {
feeInfo.amount = won(balance * prepayRatePct / 100);
feeInfo.remainingDays = feeInfo.feePeriodDays;
feeInfo.ratioPct = 100;
} else {
feeInfo.remainingDays = Math.max(0, feeInfo.feePeriodDays - feeInfo.elapsedDays);
feeInfo.ratioPct = feeInfo.remainingDays / feeInfo.feePeriodDays * 100;
feeInfo.amount = feeInfo.remainingDays > 0
? won(balance * prepayRatePct / 100 * feeInfo.remainingDays / feeInfo.feePeriodDays)
: 0;
}
}
var stamp = refinanceStampTaxOf(balance);
var upfrontCost = feeInfo.amount + stamp.share + extraCost;
var netSavings = totalInterestSaved - upfrontCost;
var breakEvenMonths = null;
var cumulative = 0;
var cumulativeRows = [];
if (valid) {
for (var m = 1; m <= oldPlan.rows.length; m++) {
var savedThisMonth = oldPlan.rows[m - 1].interest - newPlan.rows[m - 1].interest;
cumulative += savedThisMonth;
cumulativeRows.push({ month: m, saved: savedThisMonth, cumulative: cumulative });
}
if (totalInterestSaved > 0 && netSavings >= 0) {
if (upfrontCost <= 0) {
breakEvenMonths = 0;
} else {
for (var c = 0; c < cumulativeRows.length; c++) {
if (cumulativeRows[c].cumulative >= upfrontCost) { breakEvenMonths = cumulativeRows[c].month; break; }
}
}
}
}
var verdict = 'none';
var verdictLabel = '—';
if (valid) {
if (totalInterestSaved <= 0) { verdict = 'bad'; verdictLabel = '갈아타기 불리'; }
else if (netSavings > 0) { verdict = 'good'; verdictLabel = '갈아타기 유리'; }
else if (netSavings === 0) { verdict = 'same'; verdictLabel = '본전 (차이 없음)'; }
else { verdict = 'bad'; verdictLabel = '갈아타기 불리'; }
}
var warnings = [];
if (balance <= 0) warnings.push('기존 대출 잔액을 입력하면 월 상환액 차이와 손익분기를 계산합니다.');
if (valid && months < 1) warnings.push('남은 기간을 1개월 이상 입력하세요.');
if (valid && newRatePct >= oldRatePct) warnings.push('새 금리(' + newRatePct + '%)가 기존 금리(' + oldRatePct + '%)보다 낮지 않아 이자 절감이 없습니다.');
if (valid && newRatePct < oldRatePct && netSavings <= 0) warnings.push('금리는 낮아지지만 초기 갈아타기 비용(' + comma(upfrontCost) + '원)이 남은 기간 이자 절감액(' + comma(totalInterestSaved) + '원)보다 커서 손익분기 전에 대출이 끝납니다.');
if (valid && prepayRatePct > 2) warnings.push('중도상환수수료율이 2%를 넘습니다. 2025년 이후 신규 대출은 실비용 기준으로 주담대 약 0.55~0.75%, 신용대출 약 0.11~0.18% 수준입니다. 약정서의 요율을 확인하세요.');
if (valid && !prepayWaived && elapsedMonths >= REFINANCE.feeCapMonths) warnings.push('대출 경과 36개월이 지나 중도상환수수료가 0원으로 계산되었습니다(금소법상 3년 제한, 상품별 예외 있음).');
if (valid && elapsedMonths === 0 && prepayProrate && !prepayWaived && prepayRatePct > 0) warnings.push('대출 실행 직후(경과 0개월)라 중도상환수수료가 최대치(잔액 × 수수료율)로 계산되었습니다.');
if (valid && extraCost === 0) warnings.push('설정·말소 부대비용을 0원으로 두었습니다. 국민주택채권 할인·근저당 말소·법무사 보수 등 실제 고지액을 넣으면 손익분기가 더 정확해집니다.');
if (valid && method.key === 'interestOnly') warnings.push('만기일시상환은 만기까지 원금이 그대로라 매월 이자 차이만큼 절감되고, 만기에 원금을 한 번에 갚습니다.');
if (valid && method.key === 'equalPrincipal') warnings.push('원금균등상환은 첫 달 상환액 차이가 가장 크고 매달 줄어듭니다. 월 평균 차이도 함께 표시했습니다.');
return {
valid: valid,
balance: balance,
oldRatePct: oldRatePct,
newRatePct: newRatePct,
rateDiffPct: oldRatePct - newRatePct,
months: months,
years: months / 12,
elapsedMonths: elapsedMonths,
method: method.key,
methodLabel: method.label,
oldPlan: oldPlan,
newPlan: newPlan,
totalInterestSaved: totalInterestSaved,
totalPaymentSaved: totalPaymentSaved,
monthlyDiffFirst: monthlyDiffFirst,
monthlyDiffAvg: monthlyDiffAvg,
monthlyDiffLast: monthlyDiffLast,
prepayRatePct: prepayRatePct,
prepayWaived: prepayWaived,
prepayProrate: prepayProrate,
feeInfo: feeInfo,
prepayFee: feeInfo.amount,
stamp: stamp,
stampShare: stamp.share,
extraCost: extraCost,
upfrontCost: upfrontCost,
netSavings: netSavings,
breakEvenMonths: breakEvenMonths,
verdict: verdict,
verdictLabel: verdictLabel,
cumulativeRows: cumulativeRows,
warnings: warnings
};
}
Calc.LOAN_METHODS = LOAN_METHODS;
Calc.LOAN_LIMITS = LOAN_LIMITS;
Calc.loanPlan = loanPlan;
Calc.REFINANCE = REFINANCE;
Calc.refinanceStampTaxOf = refinanceStampTaxOf;
Calc.refinanceCalc = refinanceCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
