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
var HOUSING_LOAN = {
updated: '2026년 11~12월 공시 기준',
graduatedStepPct: 3,
netAsset: {
purchase: { 2026: 511000000, 2027: 539000000 },
rent: { 2026: 345000000, 2027: 374000000 }
},
products: {
didimdol: { key: 'didimdol', mode: 'purchase', label: '내집마련 디딤돌대출', shortLabel: '내집마련 디딤돌' },
newbornDidimdol: { key: 'newbornDidimdol', mode: 'purchase', label: '신생아 특례 디딤돌대출', shortLabel: '신생아 특례 디딤돌' },
bogeumjari: { key: 'bogeumjari', mode: 'purchase', label: '보금자리론(아낌e)', shortLabel: '보금자리론' },
buttimok: { key: 'buttimok', mode: 'rent', label: '버팀목 전세자금대출', shortLabel: '버팀목' },
newbornButtimok: { key: 'newbornButtimok', mode: 'rent', label: '신생아 특례 버팀목대출', shortLabel: '신생아 특례 버팀목' }
},
didimdolRates: [
{ max: 20000000, r: [2.85, 2.95, 3.05, 3.10] },
{ max: 40000000, r: [3.20, 3.30, 3.40, 3.45] },
{ max: 70000000, r: [3.55, 3.65, 3.75, 3.85] },
{ max: 85000000, r: [3.90, 4.00, 4.10, 4.15] }
],
newbornDidimdolRates: [
{ max: 20000000, r: [1.80, 1.90, 2.00, 2.05] },
{ max: 40000000, r: [2.15, 2.25, 2.35, 2.40] },
{ max: 60000000, r: [2.40, 2.50, 2.60, 2.65] },
{ max: 85000000, r: [2.65, 2.75, 2.85, 2.90] },
{ max: 100000000, r: [2.90, 3.00, 3.10, 3.20] },
{ max: 130000000, r: [3.20, 3.30, 3.40, 3.50] },
{ max: 150000000, r: [3.50, 3.60, 3.70, 3.80] },
{ max: 170000000, r: [3.85, 3.95, 4.05, 4.15] },
{ max: 200000000, r: [4.20, 4.30, 4.40, 4.50] }
],
bogeumjariRates: { 10: 5.00, 15: 5.10, 20: 5.15, 30: 5.20, 40: 5.25, 50: 5.30 },
buttimokRates: [
{ max: 20000000, r: [2.5, 2.6, 2.7] },
{ max: 40000000, r: [2.7, 2.8, 2.9] },
{ max: 60000000, r: [3.0, 3.1, 3.2] }
],
newlywedButtimokRates: [
{ max: 20000000, r: [1.9, 2.0, 2.1, 2.2] },
{ max: 40000000, r: [2.2, 2.3, 2.4, 2.5] },
{ max: 60000000, r: [2.6, 2.7, 2.8, 2.9] },
{ max: 75000000, r: [3.0, 3.1, 3.2, 3.3] }
],
newbornButtimokRates: [
{ max: 20000000, r: [1.30, 1.40, 1.50, 1.60] },
{ max: 40000000, r: [1.60, 1.70, 1.80, 1.90] },
{ max: 60000000, r: [1.90, 2.00, 2.10, 2.20] },
{ max: 75000000, r: [2.20, 2.30, 2.40, 2.50] },
{ max: 100000000, r: [2.55, 2.65, 2.75, 2.85] },
{ max: 130000000, r: [2.90, 3.00, 3.10, 3.20] },
{ max: 150000000, r: [3.25, 3.35, 3.45, 3.55] },
{ max: 170000000, r: [3.60, 3.70, 3.80, 3.90] },
{ max: 200000000, r: [4.00, 4.10, 4.20, 4.30] }
]
};
function hlBandRate(bands, income, col) {
if (!bands || !bands.length) return 0;
for (var i = 0; i < bands.length; i++) {
if (income <= bands[i].max) {
var row = bands[i].r;
return row[Math.min(col, row.length - 1)];
}
}
var last = bands[bands.length - 1].r;
return last[Math.min(col, last.length - 1)];
}
function hlYearCol(years) {
if (years <= 10) return 0;
if (years <= 15) return 1;
if (years <= 20) return 2;
return 3;
}
function hlDepositCol(amount) {
if (amount <= 50000000) return 0;
if (amount <= 100000000) return 1;
if (amount <= 150000000) return 2;
return 3;
}
function hlPrefRate(baseRate, prefPct, floorRate) {
var r = baseRate - prefPct;
if (r < floorRate) r = floorRate;
if (r < 0) r = 0;
return Math.round(r * 100) / 100;
}
function hlDtiLimit(income, ratePct, months) {
var monthly = nonNeg(income) * 0.6 / 12;
if (monthly <= 0) return 0;
var i = Math.max(0, toNum(ratePct, 0)) / 12 / 100;
if (i === 0) return won(monthly * months);
return won(monthly * (1 - Math.pow(1 + i, -months)) / i);
}
function hlSchedule(principal, ratePct, months, method) {
principal = won(nonNeg(principal));
ratePct = Math.max(0, toNum(ratePct, 0));
months = Math.max(1, Math.round(nonNeg(months)));
var key = (method === 'equalPrincipal' || method === 'graduated') ? method : 'equalPayment';
var labels = { equalPayment: '원리금균등', equalPrincipal: '원금균등', graduated: '체증식' };
if (key === 'graduated') {
var i = ratePct / 12 / 100;
var g = HOUSING_LOAN.graduatedStepPct / 100;
var factor = 0;
for (var k = 1; k <= months; k++) {
factor += Math.pow(1 + g, Math.floor((k - 1) / 12)) / Math.pow(1 + i, k);
}
var basePay = factor > 0 ? principal / factor : 0;
var balance = principal;
var totalInterest = 0, totalPayment = 0;
var firstPay = 0, lastPay = 0, peak = 0, negAmort = false;
for (var m = 1; m <= months; m++) {
var interest = won(balance * i);
var pay = won(basePay * Math.pow(1 + g, Math.floor((m - 1) / 12)));
if (m === months) pay = won(balance + interest);
var principalPart = pay - interest;
if (principalPart < 0) {
negAmort = true;
balance -= principalPart;
} else {
balance -= principalPart;
}
if (balance < 0) balance = 0;
totalInterest += interest;
totalPayment += pay;
if (m === 1) firstPay = pay;
if (pay > peak) peak = pay;
lastPay = pay;
}
return {
method: key,
methodLabel: labels[key],
principal: principal,
ratePct: ratePct,
months: months,
firstPayment: won(firstPay),
lastPayment: won(lastPay),
peakPayment: won(peak),
totalInterest: won(totalInterest),
totalPayment: won(totalPayment),
negAmort: negAmort
};
}
var plan = loanPlan({ principal: principal, ratePct: ratePct, months: months, method: key });
return {
method: key,
methodLabel: labels[key],
principal: principal,
ratePct: ratePct,
months: months,
firstPayment: plan.firstPayment,
lastPayment: plan.lastPayment,
peakPayment: plan.peakPayment,
totalInterest: plan.totalInterest,
totalPayment: plan.totalPayment,
negAmort: false
};
}
function hlEvaluate(key, c) {
var def = HOUSING_LOAN.products[key];
var fails = [];
var warns = [];
var income = c.income;
var netWorth = c.netWorth;
var price = c.price;
var local = c.region === 'local';
var localAdj = local ? 0.2 : 0;
var kids = c.children;
var child2 = kids >= 2;
var incomeLimit = 0, netLimit = 0, priceLimit = 0, cap = 0;
var ltvPct = 70, dtiPct = 60;
var maxYears = 30;
var effYears = c.years;
var baseRate = 0, prefPct = 0, floorRate = 0;
var limitExtra = null;
if (key === 'didimdol') {
incomeLimit = c.newlywed ? 85000000 : ((c.firstTime || child2) ? 70000000 : 60000000);
netLimit = HOUSING_LOAN.netAsset.purchase[c.intakeYear];
priceLimit = (c.newlywed || child2) ? 600000000 : 500000000;
cap = (c.newlywed || child2) ? 320000000 : (c.firstTime ? 240000000 : 200000000);
ltvPct = c.firstTime ? (local ? 80 : 70) : 70;
maxYears = 30;
effYears = Math.min(c.years, maxYears);
baseRate = hlBandRate(HOUSING_LOAN.didimdolRates, income, hlYearCol(effYears)) - localAdj;
var childCredit = kids >= 3 ? 0.7 : (kids === 2 ? 0.5 : (kids === 1 ? 0.3 : 0));
var primary = Math.max(childCredit, c.newlywed ? 0.2 : 0, c.firstTime ? 0.2 : 0);
var savings = c.savingsYears >= 15 ? 0.5 : (c.savingsYears >= 10 ? 0.4 : (c.savingsYears >= 5 ? 0.3 : 0));
var extra = savings + ((c.eContract && c.intakeYear === 2026) ? 0.1 : 0);
var prefCap = Math.max(0.5, childCredit);
prefPct = Math.round(Math.min(primary + extra, prefCap) * 100) / 100;
floorRate = (c.firstTime && c.newlywed) ? 1.2 : 1.5;
if (income > incomeLimit) fails.push('부부합산 연소득이 기준(' + comma(incomeLimit) + '원)을 넘습니다');
if (netWorth > netLimit) fails.push('순자산이 기준(' + comma(netLimit) + '원)을 넘습니다');
if (price > priceLimit) fails.push('주택가격(평가액)이 기준(' + comma(priceLimit) + '원)을 넘습니다');
} else if (key === 'newbornDidimdol') {
incomeLimit = c.dualIncome ? 200000000 : 130000000;
netLimit = HOUSING_LOAN.netAsset.purchase[c.intakeYear];
priceLimit = 900000000;
cap = 400000000;
ltvPct = c.firstTime ? (local ? 80 : 70) : 70;
maxYears = 30;
effYears = Math.min(c.years, maxYears);
baseRate = hlBandRate(HOUSING_LOAN.newbornDidimdolRates, income, hlYearCol(effYears)) - localAdj;
var existing = Math.max(0, kids - 1);
var existCredit = existing >= 2 ? existing * 0.2 : existing * 0.1;
var savings2 = c.savingsYears >= 15 ? 0.5 : (c.savingsYears >= 10 ? 0.4 : (c.savingsYears >= 5 ? 0.3 : 0));
var extra2 = savings2 + ((c.eContract && c.intakeYear === 2026) ? 0.1 : 0);
prefPct = Math.round(Math.min(existCredit + extra2, 0.5) * 100) / 100;
floorRate = 1.2;
if (!c.newborn) fails.push('접수일 기준 2년 내 출산(2023.1.1 이후 출생아) 가구만 신청할 수 있습니다');
if (income > incomeLimit) fails.push('부부합산 연소득이 기준(' + comma(incomeLimit) + '원' + (c.dualIncome ? ', 맞벌이' : '') + ')을 넘습니다');
if (c.dualIncome && income > 130000000) warns.push('맞벌이 기준은 부부 중 한 사람의 소득도 1억 3,000만 원 이하여야 합니다.');
if (netWorth > netLimit) fails.push('순자산이 기준(' + comma(netLimit) + '원)을 넘습니다');
if (price > priceLimit) fails.push('주택가격(평가액)이 기준(' + comma(priceLimit) + '원)을 넘습니다');
} else if (key === 'bogeumjari') {
incomeLimit = child2 ? 100000000 : (kids === 1 ? 90000000 : (c.newlywed ? 85000000 : 70000000));
netLimit = 0;
priceLimit = 600000000;
cap = c.firstTime ? 420000000 : (child2 ? 400000000 : 360000000);
ltvPct = c.firstTime ? (local ? 80 : 70) : 70;
maxYears = 50;
effYears = Math.min(c.years, 40);
var bgYear = c.years <= 10 ? 10 : (c.years <= 15 ? 15 : (c.years <= 20 ? 20 : (c.years <= 30 ? 30 : 40)));
effYears = Math.min(bgYear, 40);
baseRate = HOUSING_LOAN.bogeumjariRates[effYears] || HOUSING_LOAN.bogeumjariRates[30];
var prefBase = 0;
if (c.newlywed && income <= 70000000) prefBase = Math.max(prefBase, 0.3);
if (c.newborn && income <= 70000000) prefBase = Math.max(prefBase, 0.2);
if (income <= 100000000) prefBase = Math.max(prefBase, kids >= 3 ? 0.7 : (kids === 2 ? 0.5 : 0));
prefPct = Math.round(Math.min(prefBase, 1.0) * 100) / 100 + 0.1; // 아낌e 전자약정·전자등기 0.1%p 별도
prefPct = Math.round(prefPct * 100) / 100;
floorRate = 0;
if (income > incomeLimit) fails.push('부부합산 연소득이 기준(' + comma(incomeLimit) + '원)을 넘습니다');
if (price > priceLimit) fails.push('주택가격이 기준(' + comma(priceLimit) + '원)을 넘습니다');
warns.push('보금자리론은 규제지역 담보주택이면 기본금리에 0.2%p가 가산되고, 아파트 외 주택은 LTV 65%입니다.');
} else if (key === 'buttimok') {
incomeLimit = c.newlywed ? 75000000 : (child2 ? 60000000 : 50000000);
netLimit = HOUSING_LOAN.netAsset.rent[c.intakeYear];
priceLimit = (c.newlywed || child2) ? (local ? 300000000 : 400000000) : (local ? 200000000 : 300000000);
cap = (c.newlywed || child2) ? (local ? 160000000 : 250000000) : (local ? 80000000 : 120000000);
var ratio = (c.newlywed || child2) ? 0.80 : 0.70;
maxYears = kids > 0 ? 20 : 12;
effYears = Math.min(c.years, maxYears);
var table = c.newlywed ? HOUSING_LOAN.newlywedButtimokRates : HOUSING_LOAN.buttimokRates;
baseRate = hlBandRate(table, income, c.newlywed ? hlDepositCol(price) : Math.min(2, hlDepositCol(price))) - localAdj;
var childCredit3 = kids >= 3 ? 0.7 : (kids === 2 ? 0.5 : (kids === 1 ? 0.3 : 0));
var extra3 = (c.eContract && c.intakeYear === 2026) ? 0.1 : 0;
prefPct = Math.round(Math.min(childCredit3 + extra3, Math.max(0.5, kids >= 3 ? 0.7 : 0)) * 100) / 100;
floorRate = 1.0;
limitExtra = ratio;
if (income > incomeLimit) fails.push('부부합산 연소득이 기준(' + comma(incomeLimit) + '원)을 넘습니다');
if (netWorth > netLimit) fails.push('순자산이 기준(' + comma(netLimit) + '원)을 넘습니다');
if (price > priceLimit) fails.push('전세보증금이 기준(' + comma(priceLimit) + '원)을 넘습니다');
} else if (key === 'newbornButtimok') {
incomeLimit = c.dualIncome ? 200000000 : 130000000;
netLimit = HOUSING_LOAN.netAsset.rent[c.intakeYear];
priceLimit = local ? 400000000 : 500000000;
cap = 240000000;
var ratio2 = 0.80;
limitExtra = ratio2;
maxYears = kids > 0 ? 20 : 12;
effYears = Math.min(c.years, maxYears);
baseRate = hlBandRate(HOUSING_LOAN.newbornButtimokRates, income, hlDepositCol(price)) - localAdj;
var existing2 = Math.max(0, kids - 1);
var existCredit2 = existing2 >= 2 ? existing2 * 0.2 : existing2 * 0.1;
var extra4 = (c.eContract && c.intakeYear === 2026) ? 0.1 : 0;
prefPct = Math.round(Math.min(existCredit2 + extra4, 0.5) * 100) / 100;
floorRate = 1.0;
if (!c.newborn) fails.push('접수일 기준 2년 내 출산(2023.1.1 이후 출생아) 가구만 신청할 수 있습니다');
if (income > incomeLimit) fails.push('부부합산 연소득이 기준(' + comma(incomeLimit) + '원' + (c.dualIncome ? ', 맞벌이' : '') + ')을 넘습니다');
if (netWorth > netLimit) fails.push('순자산이 기준(' + comma(netLimit) + '원)을 넘습니다');
if (price > priceLimit) fails.push('전세보증금이 기준(' + comma(priceLimit) + '원)을 넘습니다');
}
var ratePct = hlPrefRate(baseRate, prefPct, floorRate);
var months = Math.max(1, effYears * 12);
var ltvLimit = won(price * ltvPct / 100);
var extraLimit = 0;
if (key === 'buttimok' || key === 'newbornButtimok') {
extraLimit = won(price * (limitExtra || 0));
}
var capLimit = cap;
var dtiLimit = (key === 'buttimok' || key === 'newbornButtimok') ? null : hlDtiLimit(income, ratePct, months);
var limit = Math.min(capLimit, key === 'buttimok' || key === 'newbornButtimok' ? extraLimit : ltvLimit, price);
if (dtiLimit != null) limit = Math.min(limit, dtiLimit);
limit = Math.max(0, won(limit));
var wish = c.loanAmount;
var loan = wish > 0 ? Math.min(wish, limit) : limit;
var schedule = hlSchedule(loan, ratePct, months, c.method);
if (c.years > maxYears && (key === 'didimdol' || key === 'newbornDidimdol')) {
warns.push('기금 대출 만기는 최대 ' + maxYears + '년이라 ' + effYears + '년으로 계산했습니다.');
}
if ((key === 'buttimok' || key === 'newbornButtimok') && c.years > maxYears) {
warns.push('전세대출 기간은 2년 단위로 최장 ' + maxYears + '년이라 ' + effYears + '년으로 계산했습니다.');
}
if (schedule.negAmort) {
warns.push('첫해 월 상환액이 이자보다 적어 원금이 잠시 늘어나는 구간이 있습니다(음의 상각).');
}
if (key === 'newbornDidimdol') warns.push('신생아 특례 디딤돌 특례금리는 기본 5년(추가 출산 시 최장 20년) 적용 후 소득 구간별 금리로 바뀝니다.');
if (key === 'newbornButtimok') warns.push('신생아 특례 버팀목 특례금리는 기본 4년(추가 출산 시 최장 16년) 적용 후 금리로 바뀝니다.');
if (key === 'newbornDidimdol' || key === 'newbornButtimok') {
if (c.dualIncome && income <= 130000000) { /* 일반 기준도 충족 */ }
}
return {
key: key,
mode: def.mode,
label: def.label,
shortLabel: def.shortLabel,
eligible: fails.length === 0,
fails: fails,
incomeLimit: incomeLimit,
netWorthLimit: netLimit,
priceLimit: priceLimit,
cap: cap,
ltvPct: ltvPct,
dtiPct: dtiPct,
years: effYears,
requestedYears: c.years,
months: months,
baseRatePct: Math.round(baseRate * 100) / 100,
preferencePct: prefPct,
ratePct: ratePct,
floorPct: floorRate,
limit: limit,
ltvLimit: ltvLimit,
dtiLimit: dtiLimit,
depositRatioPct: (key === 'buttimok' || key === 'newbornButtimok') ? Math.round((limitExtra || 0) * 100) : null,
wish: c.loanAmount,
loan: loan,
limited: wish > 0 && wish > limit,
schedule: schedule,
warnings: warns
};
}
function housingLoanCalc(input) {
input = input || {};
var mode = input.mode === 'rent' ? 'rent' : 'purchase';
var years = Math.round(nonNeg(input.years));
if (!years) years = 30;
if (years > 50) years = 50;
var method = (input.method === 'equalPrincipal' || input.method === 'graduated') ? input.method : 'equalPayment';
var c = {
mode: mode,
income: won(nonNeg(input.income)),
netWorth: won(nonNeg(input.netWorth)),
price: won(nonNeg(input.price)),
loanAmount: won(nonNeg(input.loanAmount)),
newlywed: !!input.newlywed,
newborn: !!input.newborn,
firstTime: !!input.firstTime,
dualIncome: !!input.dualIncome,
children: Math.max(0, Math.min(3, Math.round(toNum(input.children, 0)))),
region: input.region === 'local' ? 'local' : 'metro',
intakeYear: toNum(input.intakeYear, 2027) === 2026 ? 2026 : 2027,
eContract: !!input.eContract,
savingsYears: Math.round(toNum(input.savingsYears, 0)),
years: years,
method: method
};
var keys = mode === 'rent' ? ['buttimok', 'newbornButtimok'] : ['didimdol', 'newbornDidimdol', 'bogeumjari'];
var list = [];
for (var i = 0; i < keys.length; i++) list.push(hlEvaluate(keys[i], c));
var selectedKey = input.product;
if (keys.indexOf(selectedKey) < 0) selectedKey = keys[0];
var selected = list[0];
for (var j = 0; j < list.length; j++) if (list[j].key === selectedKey) selected = list[j];
var methodKeys = ['equalPayment', 'equalPrincipal', 'graduated'];
var methodRows = [];
for (var m = 0; m < methodKeys.length; m++) {
var sch = hlSchedule(selected.loan, selected.ratePct, selected.months, methodKeys[m]);
methodRows.push({ key: methodKeys[m], label: sch.methodLabel, schedule: sch });
}
var bestKey = null;
for (var b = 0; b < list.length; b++) {
if (!list[b].eligible) continue;
if (bestKey === null) { bestKey = list[b].key; continue; }
var cur = list[0];
for (var q = 0; q < list.length; q++) if (list[q].key === bestKey) cur = list[q];
if (list[b].ratePct < cur.ratePct) bestKey = list[b].key;
}
var valid = c.income > 0 && c.price > 0;
var warnings = [];
if (!valid) {
warnings.push(mode === 'rent'
? '부부합산 연소득과 전세보증금을 입력하면 상품별 자격·한도·금리·월 상환액을 계산합니다.'
: '부부합산 연소득과 주택가격을 입력하면 상품별 자격·한도·금리·월 상환액을 계산합니다.');
}
if (selected.limited) {
warnings.push('희망 대출금액이 예상 한도(' + comma(selected.limit) + '원)를 넘어 한도까지만 계산했습니다.');
}
warnings = warnings.concat(selected.warnings);
return {
valid: valid,
mode: mode,
years: years,
method: method,
children: c.children,
region: c.region,
intakeYear: c.intakeYear,
netAssetBuy: HOUSING_LOAN.netAsset.purchase[c.intakeYear],
netAssetRent: HOUSING_LOAN.netAsset.rent[c.intakeYear],
selectedKey: selected.key,
selected: selected,
list: list,
methodRows: methodRows,
bestKey: bestKey,
warnings: warnings
};
}
Calc.LOAN_METHODS = LOAN_METHODS;
Calc.LOAN_LIMITS = LOAN_LIMITS;
Calc.loanPlan = loanPlan;
Calc.HOUSING_LOAN = HOUSING_LOAN;
Calc.hlSchedule = hlSchedule;
Calc.hlDtiLimit = hlDtiLimit;
Calc.housingLoanCalc = housingLoanCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
