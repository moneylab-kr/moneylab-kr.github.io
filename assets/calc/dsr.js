/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
var DSR_REGIONS = {
capital: { key: 'capital', label: '수도권·규제지역', stage: 3 },
local: { key: 'local', label: '지방(비규제지역)', stage: 2 }
};
var DSR_RATE_TYPES = {
variable: { key: 'variable', label: '변동금리' },
mixed: { key: 'mixed', label: '혼합형' },
periodic: { key: 'periodic', label: '주기형' }
};
var DSR_METHODS = {
equalPayment: { key: 'equalPayment', label: '원리금균등' },
equalPrincipal: { key: 'equalPrincipal', label: '원금균등' }
};
var DSR_SECTORS = {
bank: { key: 'bank', label: '은행권', limitPct: 40 },
nonBank: { key: 'nonBank', label: '2금융권', limitPct: 50 }
};
var DSR_LIMITS = {
maxIncome: 10000000000,      // 100억 원
maxRatePct: 30,
minTermYears: 1,
maxTermYears: 50,
defaultTermYears: 30,
fixedYearOptions: [5, 10, 15, 20, 30],
rateDeltas: [-1.0, -0.5, 0, 0.5, 1.0]
};
var DSR_STRESS = {
asOf: '2026년 하반기 (2026.7.1~12.31 시행)',
capitalBasePct: 3.0,
localBasePct: 1.5,
localFactor: 0.5,
ratios: {
capital: {
mixed: { lt5: 1.0, lt30: 0.8, mid: 0.6, high: 0.4, over: 0 },
periodic: { lt5: 1.0, lt30: 0.4, mid: 0.3, high: 0.2, over: 0 }
},
local: {
mixed: { lt5: 1.0, lt30: 0.6, mid: 0.4, high: 0.2, over: 0 },
periodic: { lt5: 1.0, lt30: 0.3, mid: 0.2, high: 0.1, over: 0 }
}
}
};
function roundPct(v) {
return Math.round((Number(v) || 0) * 1000) / 1000;
}
function dsrStressOf(region, rateType, termMonths, fixedMonths) {
var reg = region === 'local' ? 'local' : 'capital';
var type = (rateType === 'mixed' || rateType === 'periodic') ? rateType : 'variable';
var months = Math.round(nonNeg(termMonths)) || DSR_LIMITS.defaultTermYears * 12;
var fixed = Math.round(nonNeg(fixedMonths)) || 60;
var base = reg === 'local'
? DSR_STRESS.localBasePct * DSR_STRESS.localFactor
: DSR_STRESS.capitalBasePct;
var ratio = 1;
var band = 'variable';
if (type !== 'variable') {
var table = DSR_STRESS.ratios[reg][type];
if (fixed < 60) {
ratio = table.lt5;
band = 'lt5';
} else {
var share = fixed / months;
if (share >= 0.7) { ratio = table.over; band = 'over'; }
else if (share >= 0.5) { ratio = table.high; band = 'high'; }
else if (share >= 0.3) { ratio = table.mid; band = 'mid'; }
else { ratio = table.lt30; band = 'lt30'; }
}
}
return {
region: reg,
rateType: type,
termMonths: months,
fixedMonths: fixed,
fixedSharePct: fixed / months * 100,
stage: reg === 'local' ? 2 : 3,
basePct: base,
ratio: ratio,
ratioPct: ratio * 100,
addPct: roundPct(base * ratio),
band: band
};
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
function dsrMaxPrincipal(annualBudget, ratePct, months, method) {
var budget = nonNeg(annualBudget);
if (budget <= 0) return 0;
var n = Math.max(12, Math.round(nonNeg(months)));
var rate = Math.max(0, toNum(ratePct, 0));
var i = rate / 12 / 100;
if (method === 'equalPrincipal') {
var factor = 12 / n + i * (12 - 66 / n);
return factor > 0 ? budget / factor : 0;
}
if (i <= 0) return budget * n / 12;
return budget * (1 - Math.pow(1 + i, -n)) / (12 * i);
}
function dsrLimit(input) {
input = input || {};
var income = won(Math.min(nonNeg(input.income), DSR_LIMITS.maxIncome));
var existing = won(Math.min(nonNeg(input.existingAnnual), DSR_LIMITS.maxIncome));
var ratePct = Math.max(0, Math.min(toNum(input.ratePct, 0), DSR_LIMITS.maxRatePct));
var termYears = Math.round(nonNeg(input.termYears));
if (termYears < DSR_LIMITS.minTermYears) termYears = DSR_LIMITS.defaultTermYears;
if (termYears > DSR_LIMITS.maxTermYears) termYears = DSR_LIMITS.maxTermYears;
var months = termYears * 12;
var method = input.method === 'equalPrincipal' ? 'equalPrincipal' : 'equalPayment';
var sector = input.sector === 'nonBank' ? 'nonBank' : 'bank';
var sectorInfo = DSR_SECTORS[sector];
var limitPct = sectorInfo.limitPct;
var fixedYears = Math.round(nonNeg(input.fixedYears));
if (!fixedYears) fixedYears = 5;
if (fixedYears > termYears) fixedYears = termYears;
var stress = dsrStressOf(input.region, input.rateType, months, fixedYears * 12);
var stressRatePct = roundPct(ratePct + stress.addPct);
var annualCap = income * limitPct / 100;
var annualBudget = Math.max(0, annualCap - existing);
var maxLoanRaw = income > 0 ? dsrMaxPrincipal(annualBudget, stressRatePct, months, method) : 0;
var maxLoan = Math.floor(maxLoanRaw / 10000) * 10000;
var monthlyActual = 0;
if (maxLoan > 0) {
var iRate = ratePct / 12 / 100;
if (method === 'equalPrincipal') {
monthlyActual = maxLoan / months + maxLoan * iRate;
} else {
monthlyActual = iRate > 0 ? maxLoan * iRate / (1 - Math.pow(1 + iRate, -months)) : maxLoan / months;
}
}
var annualActual = dsrAnnualPayment(maxLoan, ratePct, months, method);
var annualStress = dsrAnnualPayment(maxLoan, stressRatePct, months, method);
var generalDsrPct = income > 0 ? (existing + annualActual) / income * 100 : 0;
var stressDsrPct = income > 0 ? (existing + annualStress) / income * 100 : 0;
var existingDsrPct = income > 0 ? existing / income * 100 : 0;
var comparison = [];
for (var k = 0; k < DSR_LIMITS.rateDeltas.length; k++) {
var delta = DSR_LIMITS.rateDeltas[k];
var r2 = Math.max(0, roundPct(ratePct + delta));
var sr2 = roundPct(r2 + stress.addPct);
var raw2 = income > 0 ? dsrMaxPrincipal(annualBudget, sr2, months, method) : 0;
var loan2 = Math.floor(raw2 / 10000) * 10000;
comparison.push({
deltaPct: delta,
ratePct: r2,
stressRatePct: sr2,
maxLoan: loan2,
diff: loan2 - maxLoan,
isCurrent: delta === 0
});
}
var warnings = [];
if (income <= 0) {
warnings.push('세전 연봉을 입력하면 DSR 한도를 계산합니다.');
} else if (existing >= annualCap) {
warnings.push('기존 대출의 연 원리금 상환액만으로 연소득의 ' + limitPct + '% 한도(연 ' +
comma(Math.floor(annualCap)) + '원)를 넘습니다. 신규 주담대 한도가 0원으로 계산됩니다.');
}
return {
valid: income > 0,
income: income,
existingAnnual: existing,
ratePct: ratePct,
termYears: termYears,
termMonths: months,
method: method,
methodLabel: DSR_METHODS[method].label,
sector: sector,
sectorLabel: sectorInfo.label,
limitPct: limitPct,
region: stress.region,
regionLabel: DSR_REGIONS[stress.region].label,
rateType: stress.rateType,
rateTypeLabel: DSR_RATE_TYPES[stress.rateType].label,
fixedYears: fixedYears,
fixedSharePct: stress.fixedSharePct,
stressStage: stress.stage,
stressBasePct: stress.basePct,
stressRatio: stress.ratio,
stressRatioPct: stress.ratioPct,
stressAddPct: stress.addPct,
stressRatePct: stressRatePct,
annualCap: won(annualCap),
annualBudget: won(annualBudget),
monthlyBudget: won(annualBudget / 12),
maxLoanRaw: won(maxLoanRaw),
maxLoan: maxLoan,
monthlyPayment: won(monthlyActual),
annualPaymentActual: won(annualActual),
annualPaymentStress: won(annualStress),
generalDsrPct: generalDsrPct,
stressDsrPct: stressDsrPct,
existingDsrPct: existingDsrPct,
comparison: comparison,
warnings: warnings
};
}
Calc.DSR_REGIONS = DSR_REGIONS;
Calc.DSR_RATE_TYPES = DSR_RATE_TYPES;
Calc.DSR_METHODS = DSR_METHODS;
Calc.DSR_SECTORS = DSR_SECTORS;
Calc.DSR_LIMITS = DSR_LIMITS;
Calc.DSR_STRESS = DSR_STRESS;
Calc.dsrStressOf = dsrStressOf;
Calc.dsrAnnualPayment = dsrAnnualPayment;
Calc.dsrMaxPrincipal = dsrMaxPrincipal;
Calc.dsrLimit = dsrLimit;
})(typeof globalThis !== 'undefined' ? globalThis : this);
