/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won;
var SAVINGS_TYPES = {
deposit: {
key: 'deposit',
label: '정기예금',
shortLabel: '예금',
amountLabel: '예치 원금',
desc: '목돈을 만기까지 한 번에 맡기는 거치식 상품입니다.'
},
installment: {
key: 'installment',
label: '정기적금',
shortLabel: '적금',
amountLabel: '월 납입액',
desc: '매월 같은 금액을 넣는 적립식 상품입니다.'
}
};
var SAVINGS_METHODS = {
simple: { key: 'simple', label: '단리', desc: '원금에만 이자가 붙습니다. 시중은행 정기예·적금의 기본 방식입니다.' },
compound: { key: 'compound', label: '월복리', desc: '매월 붙은 이자가 원금에 합쳐져 다시 이자를 낳습니다.' }
};
var SAVINGS_METHOD_KEYS = ['simple', 'compound'];
var SAVINGS_TAX_TYPES = {
general: {
key: 'general',
label: '일반과세',
ratePct: 15.4,
parts: [{ name: '소득세', pct: 14 }, { name: '지방소득세', pct: 1.4 }],
desc: '이자소득세 14% + 지방소득세 1.4%. 대부분의 은행 예·적금에 적용됩니다.'
},
preferential: {
key: 'preferential',
label: '세금우대',
ratePct: 9.5,
parts: [{ name: '소득세', pct: 9 }, { name: '농어촌특별세', pct: 0.5 }],
desc: '소득세 9% + 농어촌특별세 0.5%(조특법 §89). 지방소득세는 부과하지 않습니다. 2014년 말 이후 신규 가입은 없고, 조합 예탁금 등 저율과세 상품에 준용됩니다.'
},
exempt: {
key: 'exempt',
label: '비과세',
ratePct: 0,
parts: [],
desc: '비과세종합저축 등 이자 전액이 비과세되는 상품입니다(조특법 §88의2).'
},
farmTax: {
key: 'farmTax',
label: '농특세만',
ratePct: 1.4,
parts: [{ name: '농어촌특별세', pct: 1.4 }],
desc: '소득세 대신 농어촌특별세 1.4%만 부과되는 조합 예탁금 등에 해당합니다.'
}
};
var SAVINGS_TAX_KEYS = ['general', 'preferential', 'exempt', 'farmTax'];
var SAVINGS_LIMITS = {
maxMonths: 600,          // 50년
maxRatePct: 20,
maxAmount: 1000000000000  // 1조 원
};
function savingsTypeOf(key) {
return SAVINGS_TYPES[key] || SAVINGS_TYPES.deposit;
}
function savingsMethodOf(key) {
return SAVINGS_METHODS[key] || SAVINGS_METHODS.simple;
}
function savingsTaxOf(key) {
return SAVINGS_TAX_TYPES[key] || SAVINGS_TAX_TYPES.general;
}
function savingsTaxParts(grossInterest, taxKey) {
var tax = savingsTaxOf(taxKey);
var parts = [];
var total = 0;
for (var k = 0; k < tax.parts.length; k++) {
var p = tax.parts[k];
var amount = Math.floor(nonNeg(grossInterest) * p.pct / 100);
parts.push({ name: p.name, pct: p.pct, amount: amount });
total += amount;
}
return { key: tax.key, label: tax.label, ratePct: tax.ratePct, parts: parts, total: total };
}
function savingsPlan(input) {
input = input || {};
var type = savingsTypeOf(input.type);
var method = savingsMethodOf(input.method);
var taxKey = savingsTaxOf(input.taxKey);
var amount = nonNeg(input.amount);
if (amount > SAVINGS_LIMITS.maxAmount) amount = SAVINGS_LIMITS.maxAmount;
amount = won(amount);
var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), SAVINGS_LIMITS.maxRatePct));
var months = Math.round(nonNeg(input.months));
if (months < 1) months = 1;
if (months > SAVINGS_LIMITS.maxMonths) months = SAVINGS_LIMITS.maxMonths;
var i = ratePct / 12 / 100;
var balance = 0;
var principalCum = 0;
var interestCum = 0;
var rows = [];
var principalSum = 0;   // 월별 기초 원금 합 (평균 잔액 계산용)
for (var m = 1; m <= months; m++) {
var deposit = 0;
if (type.key === 'installment') deposit = amount;
else if (m === 1) deposit = amount;
var monthInterest;
if (method.key === 'compound') {
var base = balance + deposit;
monthInterest = base * i;
balance = base + monthInterest;
} else {
principalCum += deposit;
monthInterest = principalCum * i;
balance = principalCum + interestCum + monthInterest;
}
if (method.key === 'compound') principalCum += deposit;
interestCum += monthInterest;
principalSum += principalCum;
rows.push({
month: m,
deposit: deposit,
principal: principalCum,
interest: monthInterest,
interestCum: interestCum,
balance: balance
});
}
var principalTotal = type.key === 'installment' ? amount * months : amount;
var grossInterest = won(interestCum);
var taxInfo = savingsTaxParts(grossInterest, taxKey.key);
var netInterest = grossInterest - taxInfo.total;
var netMaturity = principalTotal + netInterest;
var avgPrincipal = months > 0 ? principalSum / months : 0;
var effectiveAnnualPct = (avgPrincipal > 0 && months > 0)
? netInterest / avgPrincipal / (months / 12) * 100
: 0;
var years = Math.ceil(months / 12);
var yearly = [];
for (var y = 1; y <= years; y++) {
var from = (y - 1) * 12;
var to = Math.min(y * 12, months);
var yDeposit = 0, yInterest = 0;
for (var k = from; k < to; k++) {
yDeposit += rows[k].deposit;
yInterest += rows[k].interest;
}
yearly.push({
year: y,
fromMonth: from + 1,
toMonth: to,
deposit: won(yDeposit),
principal: rows[to - 1].principal,
interest: won(yInterest),
interestCum: won(rows[to - 1].interestCum),
balance: won(rows[to - 1].balance)
});
}
return {
valid: amount > 0,
type: type.key,
typeLabel: type.label,
amount: amount,
amountLabel: type.amountLabel,
ratePct: ratePct,
months: months,
years: years,
method: method.key,
methodLabel: method.label,
methodDesc: method.desc,
taxKey: taxKey.key,
taxLabel: taxKey.label,
taxRatePct: taxKey.ratePct,
taxDesc: taxKey.desc,
taxParts: taxInfo.parts,
principalTotal: won(principalTotal),
grossInterest: grossInterest,
tax: taxInfo.total,
netInterest: netInterest,
netMaturity: won(netMaturity),
avgPrincipal: won(avgPrincipal),
effectiveAnnualPct: effectiveAnnualPct,
rows: rows,
yearly: yearly
};
}
function savingsCalc(input) {
input = input || {};
var type = savingsTypeOf(input.type);
var taxKey = savingsTaxOf(input.taxKey);
var base = {
type: type.key,
amount: nonNeg(input.amount),
ratePct: Math.max(0, Math.min(toNum(input.ratePct, 0), SAVINGS_LIMITS.maxRatePct)),
months: Math.round(nonNeg(input.months)),
method: input.method,
taxKey: taxKey.key
};
var plan = savingsPlan(base);
var methods = {};
for (var k = 0; k < SAVINGS_METHOD_KEYS.length; k++) {
var mk = SAVINGS_METHOD_KEYS[k];
methods[mk] = savingsPlan({
type: base.type, amount: base.amount, ratePct: base.ratePct,
months: base.months, method: mk, taxKey: base.taxKey
});
}
var taxes = [];
var taxMap = {};
for (var t = 0; t < SAVINGS_TAX_KEYS.length; t++) {
var tk = SAVINGS_TAX_KEYS[t];
var info = savingsTaxParts(plan.grossInterest, tk);
var net = plan.grossInterest - info.total;
var row = {
key: tk,
label: info.label,
ratePct: info.ratePct,
parts: info.parts,
tax: info.total,
netInterest: net,
netMaturity: plan.principalTotal + net
};
taxes.push(row);
taxMap[tk] = row;
}
var warnings = [];
if (base.amount <= 0) {
warnings.push(type.key === 'installment' ? '월 납입액을 입력하면 만기 수령액이 계산됩니다.' : '예치 원금을 입력하면 만기 수령액이 계산됩니다.');
}
if (base.amount > 0 && base.ratePct === 0) {
warnings.push('연 이자율이 0%입니다. 이자와 세금이 모두 0원으로 계산됩니다.');
}
if (base.amount > 0 && base.ratePct > 10) {
warnings.push('연 ' + base.ratePct + '%는 실제 예·적금 상품에서는 보기 드문 금리입니다. 입력값을 확인하세요.');
}
return {
valid: plan.valid,
type: plan.type,
typeLabel: plan.typeLabel,
amountLabel: plan.amountLabel,
amount: plan.amount,
ratePct: plan.ratePct,
months: plan.months,
years: plan.years,
method: plan.method,
methodLabel: plan.methodLabel,
taxKey: plan.taxKey,
taxLabel: plan.taxLabel,
plan: plan,
methods: methods,
methodSpread: methods.compound.netMaturity - methods.simple.netMaturity,
taxes: taxes,
tax: taxMap[plan.taxKey] || taxes[0],
generalTax: taxMap.general,
exemptTax: taxMap.exempt,
taxSavingVsGeneral: taxMap.general.tax - (taxMap[plan.taxKey] || taxes[0]).tax,
warnings: warnings
};
}
Calc.SAVINGS_TYPES = SAVINGS_TYPES;
Calc.SAVINGS_METHODS = SAVINGS_METHODS;
Calc.SAVINGS_METHOD_KEYS = SAVINGS_METHOD_KEYS;
Calc.SAVINGS_TAX_TYPES = SAVINGS_TAX_TYPES;
Calc.SAVINGS_TAX_KEYS = SAVINGS_TAX_KEYS;
Calc.SAVINGS_LIMITS = SAVINGS_LIMITS;
Calc.savingsTaxParts = savingsTaxParts;
Calc.savingsPlan = savingsPlan;
Calc.savingsCalc = savingsCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
