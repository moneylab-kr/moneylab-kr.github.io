/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
var ISA_YOUTH = {
maxRatePct: 20,
maxMonthly: 10000000,
generalTaxPct: 15.4,
isaTaxPct: 9.9,
isaAnnualLimit: 20000000,
isaTotalLimit: 100000000,
leapMonthlyLimit: 700000,
leapEarlyGovPct: 60,
leapEarlyMonths: 36,
leapFullMonths: 60,
futureMonthlyLimit: 500000,
futureMonths: 36,
tomorrowMinMonthly: 100000,
tomorrowMaxMonthly: 500000,
tomorrowGovMonthly: 300000,
tomorrowMonths: 36,
products: [
{ key: 'isa-general', label: 'ISA 중개형 · 일반형', shortLabel: 'ISA 일반형', type: 'isa', isaType: 'general', nonTaxable: 2000000 },
{ key: 'isa-seomin', label: 'ISA 중개형 · 서민·농어민형', shortLabel: 'ISA 서민·농어민형', type: 'isa', isaType: 'seomin', nonTaxable: 4000000 },
{ key: 'leap', label: '청년도약계좌 (5년)', shortLabel: '청년도약계좌', type: 'leap' },
{ key: 'future-general', label: '청년미래적금 · 일반형 (기여금 6%)', shortLabel: '청년미래적금 일반형', type: 'future', futureType: 'general', contribPct: 6 },
{ key: 'future-preferred', label: '청년미래적금 · 우대형 (기여금 12%)', shortLabel: '청년미래적금 우대형', type: 'future', futureType: 'preferred', contribPct: 12 },
{ key: 'tomorrow', label: '청년내일저축계좌 (월 30만 원 지원)', shortLabel: '청년내일저축계좌', type: 'tomorrow' },
{ key: 'general', label: '일반 과세 예적금 (15.4%)', shortLabel: '일반 과세 예적금', type: 'general' }
],
leapTiers: [
{ key: 'b1', label: '총급여 2,400만 원 이하 (월 40만 원까지 6.0% + 초과분 3.0%)', baseLimit: 400000, basePct: 6.0, extraPct: 3.0 },
{ key: 'b2', label: '총급여 2,400~3,600만 원 (월 50만 원까지 4.6% + 초과분 3.0%)', baseLimit: 500000, basePct: 4.6, extraPct: 3.0 },
{ key: 'b3', label: '총급여 3,600~4,800만 원 (월 60만 원까지 3.7% + 초과분 3.0%)', baseLimit: 600000, basePct: 3.7, extraPct: 3.0 },
{ key: 'b4', label: '총급여 4,800~6,000만 원 (월 70만 원까지 3.0%)', baseLimit: 700000, basePct: 3.0, extraPct: 3.0 },
{ key: 'b5', label: '총급여 6,000~7,500만 원 (기여금 없음 · 이자 비과세만)', baseLimit: 0, basePct: 0, extraPct: 0 }
]
};
function isaYouthProductOf(key) {
for (var i = 0; i < ISA_YOUTH.products.length; i++) {
if (ISA_YOUTH.products[i].key === key) return ISA_YOUTH.products[i];
}
return ISA_YOUTH.products[0];
}
function isaYouthLeapTierOf(key) {
for (var i = 0; i < ISA_YOUTH.leapTiers.length; i++) {
if (ISA_YOUTH.leapTiers[i].key === key) return ISA_YOUTH.leapTiers[i];
}
return ISA_YOUTH.leapTiers[1];
}
function isaYouthSimpleInterest(monthly, months, ratePct) {
if (!(monthly > 0) || !(months > 0) || !(ratePct > 0)) return 0;
return monthly * (ratePct / 100 / 12) * months * (months + 1) / 2;
}
function isaYouthLeapMonthly(tier, monthly) {
var capped = Math.min(nonNeg(monthly), ISA_YOUTH.leapMonthlyLimit);
if (capped <= 0 || !tier) return 0;
var base = Math.min(capped, tier.baseLimit);
var extra = Math.max(0, capped - tier.baseLimit);
return base * tier.basePct / 100 + extra * tier.extraPct / 100;
}
function isaYouthCalc(input) {
input = input || {};
var years = Math.round(toNum(input.years, 3)) === 5 ? 5 : 3;
var months = years * 12;
var monthlyIn = nonNeg(input.monthly);
if (monthlyIn > ISA_YOUTH.maxMonthly) monthlyIn = ISA_YOUTH.maxMonthly;
monthlyIn = won(monthlyIn);
var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), ISA_YOUTH.maxRatePct));
var generalRatePct = (input.generalRatePct === '' || input.generalRatePct == null)
? ratePct
: Math.max(0, Math.min(toNum(input.generalRatePct, ratePct), ISA_YOUTH.maxRatePct));
var product = isaYouthProductOf(input.product);
var tier = isaYouthLeapTierOf(input.leapIncome);
var valid = monthlyIn > 0;
function avgOf(monthly, n) { return monthly * (n + 1) / 2; }
function annualOf(net, principal, avg, n) {
if (!(avg > 0) || !(n > 0)) return 0;
return (net - principal) / avg / (n / 12) * 100;
}
function buildRow(p, index) {
var n = months;
var y = years;
var monthly = monthlyIn;
var principal = 0;
var interest = 0;
var tax = 0;
var gov = 0;
var taxNote = '비과세';
var termNote = years + '년';
var contribMonthly = 0;
var capped = false;
if (p.type === 'isa') {
principal = monthly * n;
interest = isaYouthSimpleInterest(monthly, n, ratePct);
var taxable = Math.max(0, interest - p.nonTaxable);
tax = won(taxable * ISA_YOUTH.isaTaxPct / 100);
taxNote = interest <= p.nonTaxable ? '비과세 (한도 이내)' : '분리과세 9.9%';
} else if (p.type === 'leap') {
n = years === 3 ? ISA_YOUTH.leapEarlyMonths : ISA_YOUTH.leapFullMonths;
y = n / 12;
capped = monthlyIn > ISA_YOUTH.leapMonthlyLimit;
monthly = Math.min(monthlyIn, ISA_YOUTH.leapMonthlyLimit);
principal = monthly * n;
interest = isaYouthSimpleInterest(monthly, n, ratePct);
contribMonthly = isaYouthLeapMonthly(tier, monthly);
var govGross = contribMonthly * n + isaYouthSimpleInterest(contribMonthly, n, ratePct);
if (years === 3) {
gov = won(govGross * ISA_YOUTH.leapEarlyGovPct / 100);
termNote = '3년 시점 (기여금 60%)';
} else {
gov = won(govGross);
termNote = '5년 만기';
}
tax = 0;
taxNote = '비과세';
} else if (p.type === 'future') {
n = ISA_YOUTH.futureMonths;
y = 3;
capped = monthlyIn > ISA_YOUTH.futureMonthlyLimit;
monthly = Math.min(monthlyIn, ISA_YOUTH.futureMonthlyLimit);
principal = monthly * n;
interest = isaYouthSimpleInterest(monthly, n, ratePct);
contribMonthly = monthly * p.contribPct / 100;
gov = won(contribMonthly * n + isaYouthSimpleInterest(contribMonthly, n, ratePct));
tax = 0;
taxNote = '비과세';
termNote = '3년 만기';
} else if (p.type === 'tomorrow') {
n = ISA_YOUTH.tomorrowMonths;
y = 3;
capped = monthlyIn > ISA_YOUTH.tomorrowMaxMonthly;
monthly = Math.min(monthlyIn, ISA_YOUTH.tomorrowMaxMonthly);
principal = monthly * n;
interest = isaYouthSimpleInterest(monthly, n, ratePct);
tax = won(interest * ISA_YOUTH.generalTaxPct / 100);
taxNote = '일반과세 15.4%';
gov = monthly >= ISA_YOUTH.tomorrowMinMonthly ? ISA_YOUTH.tomorrowGovMonthly * n : 0;
termNote = '3년 만기';
} else {
n = months;
y = years;
principal = monthly * n;
interest = isaYouthSimpleInterest(monthly, n, generalRatePct);
tax = won(interest * ISA_YOUTH.generalTaxPct / 100);
taxNote = '일반과세 15.4%';
}
interest = won(interest);
var avg = avgOf(monthly, n);
var net = won(principal + interest - tax + gov);
return {
key: p.key,
label: p.label,
shortLabel: p.shortLabel,
type: p.type,
isaType: p.isaType || null,
futureType: p.futureType || null,
index: index,
ratePct: p.type === 'future' ? p.contribPct : (p.type === 'general' ? generalRatePct : ratePct),
months: n,
years: y,
termNote: termNote,
monthly: monthly,
capped: capped,
contribMonthly: contribMonthly,
principal: won(principal),
interest: interest,
tax: tax,
taxNote: taxNote,
gov: won(gov),
net: net,
avgPrincipal: won(avg),
annualizedPct: annualOf(net, principal, avg, n)
};
}
var rows = [];
for (var i = 0; i < ISA_YOUTH.products.length; i++) {
rows.push(buildRow(ISA_YOUTH.products[i], i));
}
var byKey = {};
for (var j = 0; j < rows.length; j++) byKey[rows[j].key] = rows[j];
var productRows = [];
for (var k = 0; k < rows.length; k++) {
if (rows[k].key !== 'general') productRows.push(rows[k]);
}
var ranked = productRows.slice().sort(function (a, b) {
if (b.net !== a.net) return b.net - a.net;
return a.index - b.index;
});
var selected = byKey[product.key] || rows[0];
var best = ranked[0];
var rank = 1;
for (var r = 0; r < ranked.length; r++) {
if (ranked[r].key === selected.key) { rank = r + 1; break; }
}
var compInterest = won(isaYouthSimpleInterest(selected.monthly, selected.months, generalRatePct));
var compTax = won(compInterest * ISA_YOUTH.generalTaxPct / 100);
var compNet = won(selected.principal + compInterest - compTax);
var diffVsGeneral = selected.net - compNet;
var generalRow = byKey.general;
var warnings = [];
if (!valid) warnings.push('월 납입액을 입력하면 상품별 만기 수령액과 실질 연환산 수익률을 비교합니다.');
if (valid && ratePct === 0 && generalRatePct === 0) warnings.push('연 수익률이 0%이면 이자·수익은 0원으로 계산됩니다.');
if (valid && ratePct > 12) warnings.push('연 ' + ratePct + '%는 예·적금·절세계좌에서 흔치 않은 수익률입니다. 입력값을 확인하세요.');
if (valid && monthlyIn * 12 > ISA_YOUTH.isaAnnualLimit) {
warnings.push('ISA 연 납입한도는 2,000만 원입니다. 월 ' + comma(Math.ceil(ISA_YOUTH.isaAnnualLimit / 12)) + '원을 넘는 납입분은 세제혜택 한도 밖입니다.');
}
if (valid && monthlyIn * months > ISA_YOUTH.isaTotalLimit) {
warnings.push('ISA 총 납입한도는 1억 원입니다. 선택한 기간 납입액이 1억 원을 넘으면 초과분은 세제혜택 대상이 아닙니다.');
}
if (valid && monthlyIn > ISA_YOUTH.leapMonthlyLimit) {
warnings.push('청년도약계좌는 월 70만 원까지만 납입·기여금 매칭됩니다(70만 원 기준으로 계산).');
}
if (valid && monthlyIn > ISA_YOUTH.futureMonthlyLimit) {
warnings.push('청년미래적금은 월 50만 원까지만 납입·기여금 매칭됩니다(50만 원 기준으로 계산).');
}
if (valid && monthlyIn > ISA_YOUTH.tomorrowMaxMonthly) {
warnings.push('청년내일저축계좌 본인 저축은 월 50만 원까지입니다(50만 원 기준으로 계산).');
}
if (valid && monthlyIn < ISA_YOUTH.tomorrowMinMonthly) {
warnings.push('청년내일저축계좌는 월 10만 원 이상 납입해야 근로소득장려금(월 30만 원)이 적립됩니다.');
}
if (valid && years === 3) {
warnings.push('청년도약계좌는 5년 만기 상품이라 3년 선택 시 3년 이상 유지 후 중도해지 기준(기여금 60%·이자 비과세)으로 계산했습니다.');
}
if (valid && years === 5) {
warnings.push('청년미래적금·청년내일저축계좌는 3년 만기 상품이라 5년 선택 시에도 3년 만기 기준으로 표시합니다(실질 연환산 수익률로 비교).');
}
if (valid && tier.key === 'b5' && (selected.type === 'leap' || product.key === 'leap')) {
warnings.push('총급여 6,000만 원 초과~7,500만 원 이하는 청년도약계좌 정부기여금이 없고 이자 소득 비과세만 적용됩니다.');
}
if (valid && product.key === 'future-preferred') {
warnings.push('청년미래적금 우대형(12%)은 중소기업 재직자·신규 취업자·소상공인 등 요건과 소득·가구소득 기준을 충족해야 합니다.');
}
if (valid && product.key === 'isa-seomin') {
warnings.push('ISA 서민·농어민형은 직전 연도 총급여 5,000만 원(종합소득 3,800만 원) 이하 등 요건을 충족해야 비과세 한도 400만 원이 적용됩니다.');
}
if (valid && product.key === 'tomorrow') {
warnings.push('청년내일저축계좌는 기준 중위소득 50% 이하 가구의 만 15~39세 청년이 대상이며, 만기 지급은 근로활동 유지·교육 이수·자금사용계획서 제출 등의 요건을 충족해야 합니다.');
}
return {
valid: valid,
years: years,
months: months,
monthly: monthlyIn,
ratePct: ratePct,
generalRatePct: generalRatePct,
product: product.key,
productLabel: product.label,
leapTier: tier.key,
leapTierLabel: tier.label,
leapMonthlyContribution: won(isaYouthLeapMonthly(tier, Math.min(monthlyIn, ISA_YOUTH.leapMonthlyLimit))),
rows: rows,
byKey: byKey,
selected: selected,
best: best,
bestKey: best.key,
rank: rank,
ranked: ranked,
generalRow: generalRow,
comparisonNet: compNet,
diffVsGeneral: diffVsGeneral,
warnings: warnings
};
}
Calc.ISA_YOUTH = ISA_YOUTH;
Calc.isaYouthSimpleInterest = isaYouthSimpleInterest;
Calc.isaYouthLeapMonthly = isaYouthLeapMonthly;
Calc.isaYouthCalc = isaYouthCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
