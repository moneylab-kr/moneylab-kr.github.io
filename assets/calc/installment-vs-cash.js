/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
var INSTALLMENT = {
year: 2026,
minMonths: 2,
maxMonths: 24,
defaultOppPct: 3.0,
legalMaxPct: 20,
interestTaxPct: 15.4,
riskRates: [
{ key: 'revolving', label: '리볼빙 (일부결제금액이월)', lowPct: 16.1, highPct: 18.6, repPct: 17.5, sub: '700점 이하 평균 18.9%' },
{ key: 'cash', label: '현금서비스 (단기카드대출)', lowPct: 16.5, highPct: 18.8, repPct: 18.3, sub: '700점 이하 평균 19.3%' },
{ key: 'cardloan', label: '카드론 (장기카드대출)', lowPct: 10.8, highPct: 15.6, repPct: 14.2, sub: '700점 이하 평균 17.6%' }
]
};
function installmentSchedule(amount, months, annualRatePct) {
var P = won(nonNeg(amount));
var n = Math.max(1, Math.round(toNum(months, 1)));
var rate = Math.max(0, toNum(annualRatePct, 0));
var per = P / n;
var remain = P;
var rows = [];
var totalInterestExact = 0;
for (var m = 1; m <= n; m++) {
var princ = (m === n) ? remain : per;
var interest = remain * rate / 100 / 12;
totalInterestExact += interest;
var nextRemain = Math.max(0, remain - princ);
rows.push({
month: m,
principal: won(princ),
interest: won(interest),
payment: won(princ + interest),
balanceAfter: won(nextRemain)
});
remain = nextRemain;
}
var totalInterest = won(totalInterestExact);
return {
amount: P,
months: n,
ratePct: rate,
rows: rows,
monthlyPrincipal: won(per),
firstPayment: rows[0] ? rows[0].payment : 0,
lastPayment: rows.length ? rows[rows.length - 1].payment : 0,
avgPayment: won((P + totalInterest) / n),
totalInterest: totalInterest,
totalPayment: P + totalInterest
};
}
function installmentCalc(input) {
input = input || {};
var I = INSTALLMENT;
var warnings = [];
var amount = won(nonNeg(input.amount));
var monthsRaw = Math.round(toNum(input.months, 6));
var months = Math.max(I.minMonths, Math.min(I.maxMonths, monthsRaw));
if (monthsRaw !== months) {
warnings.push('할부 개월 수는 ' + I.minMonths + '~' + I.maxMonths + '개월 범위로 계산합니다. ' + months + '개월을 적용했습니다.');
}
var type = String(input.type || 'free') === 'paid' ? 'paid' : 'free';
var rateInput = Math.max(0, Math.min(100, toNum(input.ratePct, 0)));
var ratePct = type === 'free' ? 0 : rateInput;
if (type === 'paid' && ratePct > I.legalMaxPct) {
warnings.push('카드 할부 수수료율은 법정 최고금리 연 20%를 넘을 수 없습니다. 실제 적용 이율은 카드사 이용대금명세서에서 확인하세요.');
}
var oppPct = Math.max(0, toNum(input.oppPct, I.defaultOppPct));
var discountPct = Math.max(0, Math.min(100, toNum(input.discountPct, 0)));
if (amount <= 0) {
return {
valid: false,
year: I.year,
warnings: ['결제 금액을 입력하면 할부와 일시불의 손익, 리볼빙 이자 위험을 계산합니다.']
};
}
var main = installmentSchedule(amount, months, ratePct);
var fee = main.totalInterest;
var oppInterest = won(amount * oppPct / 100 * (months + 1) / 24);
var oppInterestAfterTax = won(oppInterest * (1 - I.interestTaxPct / 100));
var cashDiscount = won(amount * discountPct / 100);
var net = oppInterest - fee - cashDiscount;
var breakevenDiscountPct = amount > 0 ? (oppInterest - fee) / amount * 100 : 0;
var breakevenText = breakevenDiscountPct <= 0
? '할인 없이도 이미 일시불 유리'
: breakevenDiscountPct.toFixed(2) + '% 이상이면 일시불 유리';
var freePlan = installmentSchedule(amount, months, 0);
var paidPlan = installmentSchedule(amount, months, rateInput);
var cashCost = amount - cashDiscount;
var scenarios = [
{
key: 'free', label: '무이자 할부 (0%)',
fee: 0, opp: oppInterest, discount: 0,
nominal: amount, effective: amount - oppInterest, net: oppInterest - cashDiscount,
highlighted: type === 'free'
},
{
key: 'paid', label: '유이자 할부 (연 ' + rateInput + '%)',
fee: paidPlan.totalInterest, opp: oppInterest, discount: 0,
nominal: paidPlan.totalPayment, effective: paidPlan.totalPayment - oppInterest,
net: oppInterest - paidPlan.totalInterest - cashDiscount,
highlighted: type === 'paid'
},
{
key: 'cash', label: '일시불' + (discountPct > 0 ? ' (할인 ' + discountPct + '%)' : ''),
fee: 0, opp: 0, discount: cashDiscount,
nominal: cashCost, effective: cashCost, net: 0,
highlighted: false
}
];
var risk = [];
for (var i = 0; i < I.riskRates.length; i++) {
var x = I.riskRates[i];
var yearInterest = won(amount * x.repPct / 100);
risk.push({
key: x.key,
label: x.label,
lowPct: x.lowPct,
highPct: x.highPct,
repPct: x.repPct,
sub: x.sub,
yearInterest: yearInterest,
multiple: fee > 0 ? (Math.round(yearInterest / fee * 10) / 10) : 0,
extraVsMine: yearInterest - fee,
isMine: false
});
}
var installment12 = installmentSchedule(amount, 12, ratePct);
risk.push({
key: 'mine',
label: '내 카드 할부 (' + months + '개월' + (ratePct === 0 ? ', 무이자' : ', 연 ' + ratePct + '%') + ')',
lowPct: ratePct,
highPct: ratePct,
repPct: ratePct,
sub: '실제 할부 이자 총액 ' + comma(fee) + '원 (매달 원금을 갚아 이자가 줄어듦)',
yearInterest: fee,
multiple: fee > 0 ? 1 : 0,
extraVsMine: 0,
isMine: true
});
var installment12Interest = installment12.totalInterest;
var revolvingYear = won(amount * I.riskRates[0].repPct / 100);
var verdict, verdictKey;
if (net > 0) {
verdict = fee === 0 ? '무이자 할부 이득' : '할부 유리';
verdictKey = 'gain';
} else if (net < 0) {
verdict = fee === 0 ? '일시불 유리 (할인·포인트)' : '일시불 유리';
verdictKey = 'cash';
} else {
verdict = '손익 같음';
verdictKey = 'even';
}
if (type === 'paid' && ratePct > 0) {
if (ratePct > oppPct) {
warnings.push('유이자 할부 수수료율(연 ' + ratePct + '%)이 파킹·예금 기회비용 금리(연 ' + oppPct + '%)보다 높아 이자만큼 손해입니다. 여유자금이 있다면 일시불이 유리합니다.');
} else if (ratePct === oppPct) {
warnings.push('할부 수수료율과 파킹 금리가 같아 이자만큼은 상쇄됩니다. 일시불 할인·포인트가 있으면 일시불이, 없으면 비슷합니다.');
}
}
if (type === 'free' && discountPct > 0) {
if (net < 0) {
warnings.push('일시불 할인·포인트 ' + discountPct + '%(' + comma(cashDiscount) + '원)가 파킹 이자보다 커서 일시불이 유리합니다.');
} else if (net > 0) {
warnings.push('무이자 할부의 파킹 이자(' + comma(oppInterest) + '원)가 일시불 할인·포인트(' + comma(cashDiscount) + '원)보다 큽니다.');
}
}
warnings.push('리볼빙·현금서비스·카드론으로 돌리면 연 14~19% 수수료가 붙어 같은 금액 1년 이자만 ' + comma(revolvingYear) + '원(리볼빙 평균 17.5%)에 달합니다. 법정 최고금리는 연 20%입니다.');
warnings.push('카드 할부는 매달 원금을 똑같이 갚아 나가 남은 잔액에만 수수료가 붙습니다(여신금융협회: 할부잔액 × 수수료율 × 이용일수 ÷ 365). 월 계산은 연 12개월로 단순화했습니다.');
warnings.push('파킹통장 이자는 이자소득세 15.4%를 떼기 전 기준입니다. 세후 기준으로는 ' + comma(oppInterestAfterTax) + '원입니다.');
return {
valid: true,
year: I.year,
amount: amount,
months: months,
type: type,
rateInput: rateInput,
ratePct: ratePct,
oppPct: oppPct,
discountPct: discountPct,
monthlyPrincipal: main.monthlyPrincipal,
firstPayment: main.firstPayment,
lastPayment: main.lastPayment,
avgPayment: main.avgPayment,
fee: fee,
totalPayment: main.totalPayment,
oppInterest: oppInterest,
oppInterestAfterTax: oppInterestAfterTax,
cashDiscount: cashDiscount,
net: net,
breakevenDiscountPct: breakevenDiscountPct,
breakevenText: breakevenText,
verdict: verdict,
verdictKey: verdictKey,
schedule: main.rows,
scenarios: scenarios,
risk: risk,
revolvingYear: revolvingYear,
installment12Interest: installment12Interest,
legalMaxPct: I.legalMaxPct,
riskRates: I.riskRates,
warnings: warnings
};
}
Calc.INSTALLMENT = INSTALLMENT;
Calc.installmentSchedule = installmentSchedule;
Calc.installmentCalc = installmentCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
