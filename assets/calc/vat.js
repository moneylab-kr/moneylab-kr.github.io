/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var nonNeg = S.nonNeg, won = S.won, comma = S.comma;
var VAT = {
year: 2026,
rate: 0.10,
simplifiedThreshold: 104000000,   // 직전 연도 공급대가 1억 400만 원 미만
exemptionThreshold: 48000000,     // 해당 과세기간 공급대가 4,800만 원 미만 납부의무 면제
purchaseDeductionRate: 0.005,     // 간이과세 매입세금계산서 등 수취분 공급대가 × 0.5%
cardRate: 0.013,                  // 신용카드·현금영수증 매출 세액공제 1.3% (2027.12.31.까지 — 법률 제22149호로 1년 연장)
cardLimit: 10000000,              // 연 1,000만 원 한도 (2027.12.31.까지)
cardRate2028: 0.01,               // 2028.1.1.부터 1%
cardLimit2028: 5000000,           // 2028.1.1.부터 연 500만 원
industries: [
{ key: 'retail', label: '소매업·음식점업·재생용 재료수집 및 판매업', ratePct: 15 },
{ key: 'manufacture', label: '제조업·농업·임업·어업·소화물 전문 운송업', ratePct: 20 },
{ key: 'lodging', label: '숙박업', ratePct: 25 },
{ key: 'construction', label: '건설업·운수·창고업·정보통신업·그 밖의 서비스업', ratePct: 30 },
{ key: 'finance', label: '금융·보험·전문·과학·기술·사업시설관리·부동산 관련 서비스업·부동산임대업', ratePct: 40 }
]
};
function vatIndustryOf(key) {
var k = String(key == null ? '' : key);
for (var i = 0; i < VAT.industries.length; i++) {
if (VAT.industries[i].key === k) return VAT.industries[i];
}
return VAT.industries[0];
}
function vatSplit(amount, mode) {
var a = nonNeg(amount);
var supply, vat, total;
if (String(mode) === 'total') {
total = won(a);
supply = won(a / 1.1);
vat = total - supply;
} else {
supply = won(a);
vat = won(supply * VAT.rate);
total = supply + vat;
}
return { supply: supply, vat: vat, total: total };
}
function vatCalc(input) {
input = input || {};
var selectedType = String(input.bizType) === 'simplified' ? 'simplified' : 'general';
var mode = String(input.amountMode) === 'total' ? 'total' : 'supply';
var salesInput = nonNeg(input.sales);
var split = vatSplit(salesInput, mode);
var supply = split.supply;
var salesVat = split.vat;
var total = split.total;
var purchaseSupply = nonNeg(input.purchases);
var purchaseVat = won(purchaseSupply * VAT.rate);
var purchaseTotal = purchaseSupply + purchaseVat;
var cardSales = nonNeg(input.cardSales);
var cardEligible = input.cardEligible !== false;
var ind = vatIndustryOf(input.industry);
var valueRate = ind.ratePct / 100;
var generalOutput = won(supply * VAT.rate);
var generalDiff = generalOutput - purchaseVat;
var cardCreditCap = cardEligible ? Math.min(won(cardSales * VAT.cardRate), VAT.cardLimit) : 0;
var generalCardCredit = 0;
var generalRefund = 0;
var generalTax = 0;
if (generalDiff < 0) {
generalRefund = -generalDiff;
} else {
generalCardCredit = Math.min(cardCreditCap, generalDiff);
generalTax = generalDiff - generalCardCredit;
}
var generalNet = generalTax - generalRefund;
var simplifiedOutput = won(total * valueRate * VAT.rate);
var simplifiedPurchaseDeduction = won(purchaseTotal * VAT.purchaseDeductionRate);
var simplifiedReceiptIssuer = total < VAT.exemptionThreshold;
var simplifiedBaseTax = Math.max(0, simplifiedOutput - simplifiedPurchaseDeduction);
var simplifiedCardCredit = (cardEligible && simplifiedReceiptIssuer)
? Math.min(won(cardSales * VAT.cardRate), VAT.cardLimit, simplifiedBaseTax)
: 0;
var simplifiedBeforeExemption = simplifiedBaseTax - simplifiedCardCredit;
if (simplifiedBeforeExemption < 0) simplifiedBeforeExemption = 0;
var simplifiedExempt = total < VAT.exemptionThreshold;
var simplifiedTax = simplifiedExempt ? 0 : simplifiedBeforeExemption;
var simplifiedApplicable = total < VAT.simplifiedThreshold;
var diffSigned = simplifiedTax - generalNet; // < 0 이면 간이과세자가 유리
var winner = diffSigned < 0 ? 'simplified' : (diffSigned > 0 ? 'general' : 'tie');
var warnings = [];
if (salesInput <= 0) {
warnings.push('연간 매출액을 입력하면 부가가치세를 계산합니다.');
}
if (salesInput > 0 && total >= VAT.simplifiedThreshold) {
warnings.push('연 매출(공급대가)이 1억 400만 원 이상입니다. 간이과세 기준(직전 연도 공급대가 1억 400만 원 미만)을 넘으면 일반과세자로 전환되므로, 간이과세 금액은 참고용 비교값입니다.');
}
if (salesInput > 0 && simplifiedExempt) {
warnings.push('공급대가가 4,800만 원 미만이라 간이과세자는 납부의무가 면제됩니다(신고 의무는 남습니다).');
}
if (generalRefund > 0) {
warnings.push('매입세액이 매출세액보다 많아 일반과세자는 ' + comma(generalRefund) + '원 환급 대상입니다(환급세액).');
}
if (cardEligible && cardSales > 0 && won(cardSales * VAT.cardRate) > VAT.cardLimit) {
warnings.push('신용카드·현금영수증 매출 세액공제는 연 1,000만 원 한도(2026년까지)가 적용됩니다.');
}
return {
valid: salesInput > 0,
warnings: warnings,
year: VAT.year,
bizType: selectedType,
amountMode: mode,
salesInput: won(salesInput),
supply: supply,
salesVat: salesVat,
total: total,
purchaseSupply: purchaseSupply,
purchaseVat: purchaseVat,
purchaseTotal: purchaseTotal,
purchaseDeduction: simplifiedPurchaseDeduction,
cardSales: cardSales,
cardEligible: cardEligible,
cardCreditCap: cardCreditCap,
cardLimit: VAT.cardLimit,
cardRatePct: VAT.cardRate * 100,
industryKey: ind.key,
industryLabel: ind.label,
valueRatePct: ind.ratePct,
general: {
output: generalOutput,
inputVat: purchaseVat,
beforeCredit: Math.max(0, generalDiff),
cardCredit: generalCardCredit,
tax: generalTax,
refund: generalRefund,
net: generalNet,
effectivePct: total > 0 ? Math.round(generalNet / total * 10000) / 100 : 0
},
simplified: {
base: total,
output: simplifiedOutput,
purchaseDeduction: simplifiedPurchaseDeduction,
cardCredit: simplifiedCardCredit,
beforeExemption: simplifiedBeforeExemption,
exempt: simplifiedExempt,
applicable: simplifiedApplicable,
tax: simplifiedTax,
net: simplifiedTax,
effectivePct: total > 0 ? Math.round(simplifiedTax / total * 10000) / 100 : 0
},
winner: winner,
diff: Math.abs(diffSigned),
diffSigned: diffSigned,
simplifiedThreshold: VAT.simplifiedThreshold,
exemptionThreshold: VAT.exemptionThreshold
};
}
Calc.VAT = VAT;
Calc.VAT_INDUSTRIES = VAT.industries;
Calc.vatIndustryOf = vatIndustryOf;
Calc.vatSplit = vatSplit;
Calc.vatCalc = vatCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
