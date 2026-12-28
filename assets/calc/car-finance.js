/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won;
var CAR_FINANCE = {
terms: [36, 48, 60],
minTerm: 12,
maxTerm: 84,
maxRatePct: 30,
businessDepYears: 5,
businessDepLimit: 8000000,
businessRelatedLimit: 15000000,
rentDepRatioPct: 70
};
function carFinanceCalc(input) {
input = input || {};
var warnings = [];
var price = won(nonNeg(input.price));
var downPayment = won(nonNeg(input.downPayment));
if (downPayment > price && price > 0) {
warnings.push('선수금이 차량가보다 커 차량가에 맞춰 계산했습니다.');
downPayment = price;
}
var deposit = won(nonNeg(input.deposit));
var termRaw = Math.round(toNum(input.termMonths, 48));
var termMonths = Math.max(CAR_FINANCE.minTerm, Math.min(CAR_FINANCE.maxTerm, termRaw));
if (termRaw !== termMonths) {
warnings.push('이용기간은 ' + CAR_FINANCE.minTerm + '~' + CAR_FINANCE.maxTerm + '개월 범위로 계산합니다. ' + termMonths + '개월을 적용했습니다.');
}
var rateRaw = nonNeg(input.ratePct);
var ratePct = Math.min(rateRaw, CAR_FINANCE.maxRatePct);
if (rateRaw > CAR_FINANCE.maxRatePct) {
warnings.push('할부금리는 연 ' + CAR_FINANCE.maxRatePct + '%까지만 반영합니다.');
}
var leaseMonthly = won(nonNeg(input.leaseMonthly));
var rentMonthly = won(nonNeg(input.rentMonthly));
var insuranceAnnual = won(nonNeg(input.insuranceAnnual));
var resaleValue = won(nonNeg(input.resaleValue));
var acqTax = won(nonNeg(input.acqTax));
var userType = String(input.userType) === 'business' ? 'business' : 'personal';
var businessMode = userType === 'business';
var insuranceTotal = won(insuranceAnnual * termMonths / 12);
var loanPrincipal = Math.max(0, price - downPayment);
var monthlyRate = ratePct / 100 / 12;
var installmentMonthly = 0;
if (loanPrincipal > 0 && termMonths > 0) {
if (monthlyRate > 0) {
installmentMonthly = won(loanPrincipal * monthlyRate / (1 - Math.pow(1 + monthlyRate, -termMonths)));
} else {
installmentMonthly = won(loanPrincipal / termMonths);
}
}
var installmentTermPay = installmentMonthly * termMonths;
var installmentInterest = Math.max(0, installmentTermPay - loanPrincipal);
var installmentOutflow = downPayment + installmentTermPay + acqTax + insuranceTotal;
var installmentAsset = resaleValue;
var installmentNet = installmentOutflow - installmentAsset;
var installmentBurden = termMonths > 0 ? won(installmentNet / termMonths) : 0;
var leaseTermPay = leaseMonthly * termMonths;
var leaseOutflow = deposit + leaseTermPay + insuranceTotal;
var leaseNet = leaseOutflow - deposit;
var leaseBurden = termMonths > 0 ? won(leaseNet / termMonths) : 0;
var rentTermPay = rentMonthly * termMonths;
var rentOutflow = deposit + rentTermPay + insuranceTotal;
var rentNet = rentOutflow - deposit;
var rentBurden = termMonths > 0 ? won(rentNet / termMonths) : 0;
var methods = [
{
key: 'installment',
label: '할부 구입',
shortLabel: '할부',
monthlyPayment: installmentMonthly,
upfront: downPayment,
upfrontLabel: '선수금',
termPayment: installmentTermPay,
acqTax: acqTax,
paymentTotal: downPayment + installmentTermPay + acqTax,
insuranceTotal: insuranceTotal,
totalOutflow: installmentOutflow,
refundAsset: installmentAsset,
assetValue: installmentAsset,
depositRefund: 0,
netCost: installmentNet,
monthlyBurden: installmentBurden,
interest: installmentInterest,
loanPrincipal: loanPrincipal
},
{
key: 'lease',
label: '리스',
shortLabel: '리스',
monthlyPayment: leaseMonthly,
upfront: deposit,
upfrontLabel: '보증금',
termPayment: leaseTermPay,
acqTax: 0,
paymentTotal: deposit + leaseTermPay,
insuranceTotal: insuranceTotal,
totalOutflow: leaseOutflow,
refundAsset: deposit,
assetValue: 0,
depositRefund: deposit,
netCost: leaseNet,
monthlyBurden: leaseBurden,
interest: 0,
loanPrincipal: 0
},
{
key: 'rent',
label: '장기렌트',
shortLabel: '렌트',
monthlyPayment: rentMonthly,
upfront: deposit,
upfrontLabel: '보증금',
termPayment: rentTermPay,
acqTax: 0,
paymentTotal: deposit + rentTermPay,
insuranceTotal: insuranceTotal,
totalOutflow: rentOutflow,
refundAsset: deposit,
assetValue: 0,
depositRefund: deposit,
netCost: rentNet,
monthlyBurden: rentBurden,
interest: 0,
loanPrincipal: 0
}
];
var best = methods[0];
var worst = methods[0];
for (var i = 1; i < methods.length; i++) {
if (methods[i].netCost < best.netCost) best = methods[i];
if (methods[i].netCost > worst.netCost) worst = methods[i];
}
var order = methods.slice().sort(function (a, b) { return a.netCost - b.netCost; });
for (var r = 0; r < order.length; r++) {
order[r].rank = r + 1;
order[r].diffFromBest = order[r].netCost - best.netCost;
order[r].isBest = (order[r].key === best.key);
}
var business = null;
if (businessMode) {
var years = termMonths / 12;
var depBase = {
installment: won(price / CAR_FINANCE.businessDepYears),
lease: won(leaseMonthly * 12),
rent: won(rentMonthly * 12 * CAR_FINANCE.rentDepRatioPct / 100)
};
var depBasisLabel = {
installment: '차량가 ÷ 5년',
lease: '월 리스료 × 12',
rent: '월 렌트료 × 12 × 70%'
};
var bRows = [];
for (var j = 0; j < methods.length; j++) {
var m = methods[j];
var base = depBase[m.key];
var recognized = Math.min(base, CAR_FINANCE.businessDepLimit);
var carry = Math.max(0, base - CAR_FINANCE.businessDepLimit);
bRows.push({
key: m.key,
label: m.label,
depBase: base,
depBasisLabel: depBasisLabel[m.key],
depRecognized: recognized,
depCarry: carry,
depCapped: carry > 0,
related: insuranceAnnual,
annualRecognized: recognized + insuranceAnnual,
periodRecognized: won((recognized + insuranceAnnual) * years)
});
}
business = {
userType: 'business',
depLimit: CAR_FINANCE.businessDepLimit,
relatedLimit: CAR_FINANCE.businessRelatedLimit,
rows: bRows
};
warnings.push('사업자 모드: 업무용 승용차 감가상각비(리스·렌트는 감가상각비 상당액)는 연 800만 원 한도로 업무사용분만 경비로 인정되고, 초과분은 다음 해로 이월됩니다.');
warnings.push('운행기록부를 작성하지 않으면 업무용 승용차 관련비용은 연 1,500만 원까지만 업무사용으로 인정됩니다. 업무전용자동차보험 가입 여부도 확인하세요.');
warnings.push('일반 승용차(개별소비세 과세 차량)는 구입·임차·유지에 대한 부가가치세 매입세액을 공제받지 못합니다.');
}
var valid = price > 0;
if (!valid) {
warnings.push('차량가를 입력하면 할부·리스·장기렌트 세 방식의 총 지출과 만기 자산가치를 뺀 순비용을 비교합니다.');
}
if (valid && leaseMonthly <= 0) {
warnings.push('리스 월 납입금이 0원이라 리스가 가장 저렴한 것처럼 계산됩니다. 실제 견적의 월 납입금을 입력하세요.');
}
if (valid && rentMonthly <= 0) {
warnings.push('장기렌트 월 납입금이 0원이라 장기렌트가 가장 저렴한 것처럼 계산됩니다. 실제 견적의 월 납입금을 입력하세요.');
}
if (valid && resaleValue > price) {
warnings.push('잔존가치가 차량가보다 큽니다. 만기 시 시세를 다시 확인하세요.');
}
var verdict, verdictKey;
if (!valid) {
verdict = '입력 대기';
verdictKey = 'none';
} else {
verdict = best.shortLabel + '가 가장 유리';
verdictKey = 'safe';
}
return {
valid: valid,
termMonths: termMonths,
userType: businessMode ? 'business' : 'personal',
businessMode: businessMode,
price: price,
downPayment: downPayment,
deposit: deposit,
ratePct: ratePct,
leaseMonthly: leaseMonthly,
rentMonthly: rentMonthly,
insuranceAnnual: insuranceAnnual,
insuranceTotal: insuranceTotal,
resaleValue: resaleValue,
acqTax: acqTax,
loanPrincipal: loanPrincipal,
installmentMonthly: installmentMonthly,
installmentInterest: installmentInterest,
methods: methods,
ranked: order,
bestKey: best.key,
bestLabel: best.label,
bestNetCost: best.netCost,
bestMonthlyBurden: best.monthlyBurden,
worstKey: worst.key,
worstLabel: worst.label,
worstNetCost: worst.netCost,
gap: worst.netCost - best.netCost,
gapPct: best.netCost > 0 ? (worst.netCost - best.netCost) / best.netCost * 100 : 0,
business: business,
verdict: verdict,
verdictKey: verdictKey,
warnings: warnings
};
}
Calc.CAR_FINANCE = CAR_FINANCE;
Calc.carFinanceCalc = carFinanceCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
