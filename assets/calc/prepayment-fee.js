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
var PREPAYMENT = {
maxMonths: 600,
maxAmount: 1000000000000,
maxRatePct: 30,
maxFeeRatePct: 10,
maxExemptPct: 100,
feeCapMonths: 36,
feeCapDays: 1095,
exemptRateOptions: [0, 5, 10, 30]
};
function prepaymentFeeOf(baseAmount, feeRatePct, remainingDays, feePeriodDays) {
if (!(baseAmount > 0) || !(feeRatePct > 0) || !(remainingDays > 0) || !(feePeriodDays > 0)) return 0;
return won(baseAmount * feeRatePct / 100 * remainingDays / feePeriodDays);
}
function prepaymentFeeCalc(input) {
input = input || {};
var mode = input.mode === 'prepay' ? 'prepay' : 'switch';
var modeLabel = mode === 'prepay' ? '조기상환' : '갈아타기';
var balanceRaw = nonNeg(input.balance);
if (balanceRaw > PREPAYMENT.maxAmount) balanceRaw = PREPAYMENT.maxAmount;
var balance = won(balanceRaw);
var originalRaw = nonNeg(input.originalPrincipal);
if (originalRaw <= 0) originalRaw = balance;
if (originalRaw > PREPAYMENT.maxAmount) originalRaw = PREPAYMENT.maxAmount;
var originalPrincipal = won(originalRaw);
var repayInput = won(Math.min(nonNeg(input.repayAmount), balance));
var repayAmount = mode === 'prepay' ? repayInput : balance;
var elapsedMonths = Math.round(nonNeg(input.elapsedMonths));
if (elapsedMonths > PREPAYMENT.maxMonths) elapsedMonths = PREPAYMENT.maxMonths;
var remainingMonths = Math.round(nonNeg(input.remainingMonths));
if (remainingMonths > PREPAYMENT.maxMonths) remainingMonths = PREPAYMENT.maxMonths;
var method = loanMethodOf(input.method);
var feeRatePct = Math.max(0, Math.min(toNum(input.feeRatePct, 0), PREPAYMENT.maxFeeRatePct));
var exemptRatePct = Math.max(0, Math.min(toNum(input.exemptRatePct, 0), PREPAYMENT.maxExemptPct));
var oldRatePct = Math.max(0, Math.min(toNum(input.oldRatePct, 0), PREPAYMENT.maxRatePct));
var newRatePct = Math.max(0, Math.min(toNum(input.newRatePct, 0), PREPAYMENT.maxRatePct));
var extraCost = mode === 'switch' ? won(nonNeg(input.extraCost)) : 0;
var valid = balance > 0 && remainingMonths >= 1;
var elapsedDays = Math.round(elapsedMonths * 365 / 12);
var totalTermMonths = elapsedMonths + remainingMonths;
var feePeriodDays = Math.min(PREPAYMENT.feeCapDays, Math.round(totalTermMonths * 365 / 12));
if (feePeriodDays < 0) feePeriodDays = 0;
var remainingDays = Math.max(0, feePeriodDays - elapsedDays);
var remainingRatioPct = feePeriodDays > 0 ? remainingDays / feePeriodDays * 100 : 0;
var exemptionLimit = Math.floor(originalPrincipal * exemptRatePct / 100);
var exemptAmount = Math.min(repayAmount, exemptionLimit);
var feeBase = Math.max(0, repayAmount - exemptAmount);
var feeBeforeExempt = prepaymentFeeOf(repayAmount, feeRatePct, remainingDays, feePeriodDays);
var fee = prepaymentFeeOf(feeBase, feeRatePct, remainingDays, feePeriodDays);
var exemptedFee = feeBeforeExempt - fee;
var oldPlan = loanPlan({ principal: balance, ratePct: oldRatePct, months: remainingMonths || 1, method: method.key });
var newPlan;
if (mode === 'prepay') {
newPlan = loanPlan({ principal: Math.max(0, balance - repayAmount), ratePct: oldRatePct, months: remainingMonths || 1, method: method.key });
} else {
newPlan = loanPlan({ principal: balance, ratePct: newRatePct, months: remainingMonths || 1, method: method.key });
}
var interestSaved = oldPlan.totalInterest - newPlan.totalInterest;
var totalPaymentSaved = mode === 'prepay'
? oldPlan.totalPayment - (repayAmount + newPlan.totalPayment)
: oldPlan.totalPayment - newPlan.totalPayment;
var monthlyDiffFirst = oldPlan.firstPayment - newPlan.firstPayment;
var monthlyDiffAvg = oldPlan.avgPayment - newPlan.avgPayment;
var monthlyDiffLast = oldPlan.lastPayment - newPlan.lastPayment;
var upfrontCost = fee + extraCost;
var netSavings = interestSaved - upfrontCost;
var cumulativeRows = [];
var breakEvenMonths = null;
if (valid) {
var cumulative = 0;
for (var m = 1; m <= oldPlan.rows.length; m++) {
var savedThisMonth = oldPlan.rows[m - 1].interest - newPlan.rows[m - 1].interest;
cumulative += savedThisMonth;
cumulativeRows.push({ month: m, saved: savedThisMonth, cumulative: cumulative });
}
if (interestSaved > 0 && netSavings >= 0) {
if (upfrontCost <= 0) {
breakEvenMonths = 0;
} else {
for (var c = 0; c < cumulativeRows.length; c++) {
if (cumulativeRows[c].cumulative >= upfrontCost) { breakEvenMonths = cumulativeRows[c].month; break; }
}
}
}
}
var verdictKey = 'none';
var verdictLabel = '—';
if (valid) {
if (interestSaved <= 0) {
verdictKey = 'bad';
verdictLabel = mode === 'prepay' ? '조기상환 이득 없음' : '갈아타기 불리';
} else if (netSavings > 0) {
verdictKey = 'good';
verdictLabel = mode === 'prepay' ? '조기상환 유리' : '갈아타기 유리';
} else if (netSavings === 0) {
verdictKey = 'same';
verdictLabel = '본전 (차이 없음)';
} else {
verdictKey = 'bad';
verdictLabel = mode === 'prepay' ? '조기상환 불리' : '갈아타기 불리';
}
}
var exemptOptions = [];
if (valid) {
for (var e = 0; e < PREPAYMENT.exemptRateOptions.length; e++) {
var rateOpt = PREPAYMENT.exemptRateOptions[e];
var limitOpt = Math.floor(originalPrincipal * rateOpt / 100);
var exemptOpt = Math.min(repayAmount, limitOpt);
var feeOpt = prepaymentFeeOf(Math.max(0, repayAmount - exemptOpt), feeRatePct, remainingDays, feePeriodDays);
exemptOptions.push({
ratePct: rateOpt,
limit: limitOpt,
exemptAmount: exemptOpt,
fee: feeOpt,
netSavings: interestSaved - feeOpt - extraCost,
selected: rateOpt === exemptRatePct
});
}
}
var warnings = [];
if (balance <= 0) warnings.push('대출 잔액을 입력하면 중도상환수수료와 남은 기간 절감 이자를 계산합니다.');
if (balance > 0 && remainingMonths < 1) warnings.push('남은 대출 기간을 1개월 이상 입력하세요.');
if (valid && feeRatePct > 0 && remainingDays <= 0) warnings.push('대출 실행 3년(36개월)이 지나 중도상환수수료가 0원입니다(금소법상 3년 제한).');
if (valid && elapsedMonths === 0 && feeRatePct > 0 && remainingDays > 0) warnings.push('대출 실행 직후(경과 0개월)라 중도상환수수료가 최대치로 계산됩니다.');
if (valid && feeRatePct > 2) warnings.push('수수료율이 2%를 넘습니다. 2025년 1월 13일 이전에 받은 대출은 1.2~1.4% 수준이었고, 이후 신규 대출은 실비용 기준(주담대 약 0.55~0.95%)입니다. 약정서 요율을 확인하세요.');
if (valid && mode === 'prepay' && repayAmount <= 0) warnings.push('중도상환 금액을 입력하면 조기상환으로 아끼는 이자를 계산합니다.');
if (valid && mode === 'prepay' && repayAmount >= balance && balance > 0) warnings.push('대출 잔액 전액을 상환하는 경우로 계산했습니다.');
if (valid && mode === 'switch' && newRatePct >= oldRatePct) warnings.push('갈아탈 금리(' + comma(newRatePct) + '%)가 기존 금리(' + comma(oldRatePct) + '%)보다 낮지 않아 이자 절감이 없습니다.');
if (valid && mode === 'switch' && newRatePct < oldRatePct && netSavings <= 0) warnings.push('금리는 낮아지지만 수수료·비용(' + comma(upfrontCost) + '원)이 남은 기간 이자 절감액(' + comma(interestSaved) + '원)보다 커서 손익분기 전에 대출이 끝납니다.');
if (valid && mode === 'switch' && extraCost === 0) warnings.push('인지세·설정비 등 기타 비용을 0원으로 두었습니다. 실제 갈아타기 비용을 넣으면 순이익이 더 정확해집니다.');
if (valid && exemptRatePct > 0 && exemptionLimit > 0 && repayAmount > exemptionLimit) warnings.push('면제 한도(연 ' + exemptRatePct + '%, ' + comma(exemptionLimit) + '원)를 넘는 ' + comma(repayAmount - exemptionLimit) + '원에는 수수료가 붙습니다. 한도는 해마다 새로 생기고 이월되지 않습니다.');
if (valid && exemptRatePct > 0 && exemptionLimit === 0) warnings.push('최초 대출금액을 입력하면 연 면제 한도(최초 대출원금 × 면제율)를 계산합니다.');
if (valid && method.key === 'equalPrincipal') warnings.push('원금균등상환은 첫 달 상환액 차이가 가장 크고 매달 줄어듭니다. 월 평균 차이도 함께 표시했습니다.');
if (valid && method.key === 'interestOnly') warnings.push('만기일시상환은 만기까지 원금이 그대로라 매월 이자 차이만큼 절감됩니다.');
return {
valid: valid,
mode: mode,
modeLabel: modeLabel,
balance: balance,
originalPrincipal: originalPrincipal,
repayAmount: repayAmount,
repayInput: repayInput,
elapsedMonths: elapsedMonths,
remainingMonths: remainingMonths,
method: method.key,
methodLabel: method.label,
feeRatePct: feeRatePct,
exemptRatePct: exemptRatePct,
exemptionLimit: exemptionLimit,
exemptAmount: exemptAmount,
feeBase: feeBase,
elapsedDays: elapsedDays,
feePeriodDays: feePeriodDays,
remainingDays: remainingDays,
remainingRatioPct: remainingRatioPct,
feeBeforeExempt: feeBeforeExempt,
fee: fee,
exemptedFee: exemptedFee,
oldRatePct: oldRatePct,
newRatePct: newRatePct,
rateDiffPct: oldRatePct - newRatePct,
oldPlan: oldPlan,
newPlan: newPlan,
interestSaved: interestSaved,
totalPaymentSaved: totalPaymentSaved,
monthlyDiffFirst: monthlyDiffFirst,
monthlyDiffAvg: monthlyDiffAvg,
monthlyDiffLast: monthlyDiffLast,
extraCost: extraCost,
upfrontCost: upfrontCost,
netSavings: netSavings,
breakEvenMonths: breakEvenMonths,
verdict: verdictLabel,
verdictKey: verdictKey,
verdictLabel: verdictLabel,
cumulativeRows: cumulativeRows,
exemptOptions: exemptOptions,
warnings: warnings
};
}
Calc.LOAN_METHODS = LOAN_METHODS;
Calc.LOAN_LIMITS = LOAN_LIMITS;
Calc.loanPlan = loanPlan;
Calc.PREPAYMENT = PREPAYMENT;
Calc.prepaymentFeeOf = prepaymentFeeOf;
Calc.prepaymentFeeCalc = prepaymentFeeCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
