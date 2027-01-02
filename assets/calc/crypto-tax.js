/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
var CRYPTO_TAX = {
sourceDate: '2026-12-28',
enforceYear: 2029,
minYear: 2027,
maxYear: 2031,
incomeTaxRatePct: 20,
localTaxRatePct: 2,
basicDeduction: 2500000,
lossCarryYears: 3,
deemedCostRatePct: 50,
deemedPriceDate: '2028-12-31',
maxAmount: 1000000000000,
gainGrid: [2500000, 5000000, 10000000, 30000000, 50000000, 100000000, 300000000, 1000000000],
presets: [
{ key: 'basic', label: '2029년 양도 · 수익 1,000만 원', year: 2029, hold: 'after', method: 'actual', proceeds: 30000000, rent: 0, cost: 20000000, market: 0, fees: 0, carryLoss: 0 },
{ key: 'high', label: '고액 · 수익 1억 원', year: 2029, hold: 'after', method: 'actual', proceeds: 200000000, rent: 0, cost: 100000000, market: 0, fees: 0, carryLoss: 0 },
{ key: 'loss', label: '손실 이월 · 2030년 수익 800만 (이월결손금 500만)', year: 2030, hold: 'after', method: 'actual', proceeds: 28000000, rent: 0, cost: 20000000, market: 0, fees: 0, carryLoss: 5000000 },
{ key: 'before', label: '기존 보유 · 2028-12-31 시가 적용', year: 2029, hold: 'before', method: 'actual', proceeds: 30000000, rent: 0, cost: 10000000, market: 25000000, fees: 0, carryLoss: 0 }
]
};
function cryptoYearOf(v) {
var y = Math.round(toNum(v, CRYPTO_TAX.enforceYear));
if (!isFinite(y) || y < CRYPTO_TAX.minYear) return CRYPTO_TAX.minYear;
if (y > CRYPTO_TAX.maxYear) return CRYPTO_TAX.maxYear;
return y;
}
function cryptoHoldOf(v) { return v === 'before' ? 'before' : 'after'; }
function cryptoMethodOf(method, hold) {
if (hold === 'before') return 'actual';
return method === 'deemed50' ? 'deemed50' : 'actual';
}
function cryptoGainTaxOf(taxableBase) {
if (!(taxableBase > 0)) return { incomeTax: 0, localTax: 0, total: 0 };
var incomeTax = won(taxableBase * CRYPTO_TAX.incomeTaxRatePct / 100);
var localTax = won(taxableBase * CRYPTO_TAX.localTaxRatePct / 100);
return { incomeTax: incomeTax, localTax: localTax, total: incomeTax + localTax };
}
function cryptoRateTextOf(rate) {
if (!isFinite(rate)) return '0%';
var r = Math.round(rate * 100) / 100;
return r + '%';
}
function cryptoTaxCalc(input) {
input = input || {};
var year = cryptoYearOf(input.year);
var hold = cryptoHoldOf(input.hold);
var method = cryptoMethodOf(input.method, hold);
var deemedRequested = hold === 'after' && input.method === 'deemed50';
var rawProceeds = nonNeg(input.proceeds);
var proceeds = Math.min(rawProceeds, CRYPTO_TAX.maxAmount);
var rawRent = nonNeg(input.rent);
var rent = Math.min(rawRent, CRYPTO_TAX.maxAmount);
var rawCost = nonNeg(input.cost);
var cost = Math.min(rawCost, CRYPTO_TAX.maxAmount);
var rawMarket = nonNeg(input.market);
var market = Math.min(rawMarket, CRYPTO_TAX.maxAmount);
var rawFees = nonNeg(input.fees);
var fees = Math.min(rawFees, CRYPTO_TAX.maxAmount);
var rawCarry = nonNeg(input.carryLoss);
var carryLoss = Math.min(rawCarry, CRYPTO_TAX.maxAmount);
var gross = proceeds + rent;
var valid = gross > 0;
var taxed = year >= CRYPTO_TAX.enforceYear;
var costBasis = 0, feesAllowed = 0, costRule = 'actual';
if (method === 'deemed50') {
costBasis = Math.round(proceeds * CRYPTO_TAX.deemedCostRatePct / 100);
feesAllowed = 0;
costRule = 'deemed50';
} else if (hold === 'before') {
if (market > cost) { costBasis = market; costRule = 'market'; }
else { costBasis = cost; costRule = 'actual'; }
feesAllowed = fees;
} else {
costBasis = cost;
feesAllowed = fees;
costRule = 'actual';
}
var expense = costBasis + feesAllowed;
var income = gross - expense; // 가상자산소득금액 (이월결손금 공제 전, §64조의3②)
var currentLoss = income < 0 ? -income : 0;
var carryUsed = 0, afterCarry = 0, carryLeft = carryLoss, taxableBase = 0;
var incomeTax = 0, localTax = 0, totalTax = 0, effectiveRate = 0, afterTax = 0;
var hypotheticalTax = 0;
if (taxed && valid) {
if (income > 0) {
carryUsed = Math.min(carryLoss, income);
afterCarry = income - carryUsed;
carryLeft = carryLoss - carryUsed;
if (afterCarry > CRYPTO_TAX.basicDeduction) taxableBase = afterCarry - CRYPTO_TAX.basicDeduction;
}
var t = cryptoGainTaxOf(taxableBase);
incomeTax = t.incomeTax;
localTax = t.localTax;
totalTax = t.total;
effectiveRate = income > 0 ? Math.round(totalTax / income * 10000) / 100 : 0;
afterTax = income - totalTax;
} else if (valid) {
afterCarry = income > 0 ? income : 0;
carryUsed = 0;
carryLeft = carryLoss;
taxableBase = 0;
if (income > CRYPTO_TAX.basicDeduction) {
hypotheticalTax = cryptoGainTaxOf(income - CRYPTO_TAX.basicDeduction).total;
}
}
var verdictKey = 'none';
var verdictLabel = '양도가액을 입력하세요';
if (valid) {
if (!taxed) {
verdictKey = 'safe';
verdictLabel = year + '년 양도분 · 과세 없음';
} else if (income < 0) {
verdictKey = 'over';
verdictLabel = '결손금 ' + comma(currentLoss) + '원 · 이월 가능';
} else if (totalTax === 0) {
verdictKey = 'safe';
verdictLabel = '세금 0원';
} else {
verdictKey = 'warn';
verdictLabel = '세금 ' + comma(totalTax) + '원';
}
}
var warnings = [];
if (rawProceeds > CRYPTO_TAX.maxAmount || rawRent > CRYPTO_TAX.maxAmount || rawCost > CRYPTO_TAX.maxAmount
|| rawMarket > CRYPTO_TAX.maxAmount || rawFees > CRYPTO_TAX.maxAmount || rawCarry > CRYPTO_TAX.maxAmount) {
warnings.push('금액은 최대 1조 원까지 계산합니다.');
}
if (valid && !taxed) {
warnings.push(year + '년 양도·대여분은 2029년 1월 1일 시행 전이라 과세 대상이 아닙니다. 2029년 1월 1일 이후 양도·대여분부터 과세합니다(소득세법·지방세법 부칙, 법률 제22151호·제22177호).');
}
if (valid && taxed && income < 0) {
warnings.push('가상자산결손금 ' + comma(currentLoss) + '원이 발생했습니다. 결손금은 발생 과세기간 종료일부터 3년 이내에 끝나는 과세기간의 가상자산소득금액에서 공제할 수 있습니다(제46조의3). 이월공제를 받으려면 손실만 난 해에도 다음 해 5월에 신고해야 합니다.');
}
if (valid && taxed && carryLoss > 0 && income > 0 && carryUsed > 0 && carryLeft > 0) {
warnings.push('이월결손금 ' + comma(carryUsed) + '원을 공제하고 ' + comma(carryLeft) + '원이 남았습니다. 먼저 발생한 과세기간의 결손금부터 3년 이내에 끝나는 과세기간에만 공제됩니다.');
}
if (valid && taxed && carryLoss > 0 && income > 0 && carryLeft === 0) {
warnings.push('이월결손금 ' + comma(carryUsed) + '원을 모두 공제했습니다.');
}
if (deemedRequested) {
warnings.push('취득가액 확인이 곤란한 2029년 1월 1일 이후 취득분은 양도가액의 50%를 필요경비로 의제할 수 있고, 이 경우 부대비용은 따로 인정되지 않습니다(제37조⑥).');
}
if (valid && input.method === 'deemed50' && hold === 'before') {
warnings.push('2029년 1월 1일 전 보유분은 50% 의제 대상이 아닙니다. 2028년 12월 31일 시가와 실제 취득가액 중 큰 금액을 취득가액으로 적용했습니다(제37조⑤).');
}
if (valid && hold === 'before' && cost === 0 && market === 0) {
warnings.push('2028년 12월 31일 시가를 입력하면 의제취득가액(시가와 실제 취득가액 중 큰 금액)으로 계산합니다.');
}
if (valid && taxed && income > 0 && carryLoss === 0 && income <= CRYPTO_TAX.basicDeduction) {
warnings.push('가상자산소득금액 ' + comma(income) + '원이 250만 원 이하라 세금이 0원입니다. 공제는 연간 가상자산소득금액 전체에 한 번 적용되고 쓰지 않은 공제는 다음 해로 넘어가지 않습니다.');
}
if (valid && taxed && totalTax >= 10000000) {
warnings.push('세금이 1,000만 원을 넘습니다. 같은 해 가상자산 간 손익통산, 이월결손금, 2028년 12월 31일 시가 의제취득가액을 함께 확인하세요.');
}
var gainTable = [];
var focus = valid && income > 0 ? income : 0;
var nearest = -1, nearestGap = Infinity;
for (var i = 0; i < CRYPTO_TAX.gainGrid.length; i++) {
var d = Math.abs(CRYPTO_TAX.gainGrid[i] - focus);
if (d < nearestGap) { nearestGap = d; nearest = i; }
}
for (var j = 0; j < CRYPTO_TAX.gainGrid.length; j++) {
var g = CRYPTO_TAX.gainGrid[j];
var base = g > CRYPTO_TAX.basicDeduction ? g - CRYPTO_TAX.basicDeduction : 0;
var tg = cryptoGainTaxOf(base);
gainTable.push({
gain: g,
base: base,
incomeTax: tg.incomeTax,
localTax: tg.localTax,
total: tg.total,
effectiveRate: Math.round(tg.total / g * 10000) / 100,
afterTax: g - tg.total,
isCurrent: focus > 0 && j === nearest
});
}
return {
valid: valid, year: year, hold: hold, method: method, taxed: taxed,
proceeds: proceeds, rent: rent, gross: gross, cost: cost, market: market, fees: fees,
carryLoss: carryLoss, costBasis: costBasis, feesAllowed: feesAllowed, expense: expense,
costRule: costRule, income: income,
currentLoss: currentLoss, carryUsed: carryUsed, afterCarry: afterCarry, carryLeft: carryLeft,
basicDeduction: CRYPTO_TAX.basicDeduction, taxableBase: taxableBase,
incomeTax: incomeTax, localTax: localTax, totalTax: totalTax,
effectiveRate: effectiveRate, afterTax: afterTax, hypotheticalTax: hypotheticalTax,
verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings, gainTable: gainTable
};
}
Calc.CRYPTO_TAX = CRYPTO_TAX;
Calc.cryptoYearOf = cryptoYearOf;
Calc.cryptoHoldOf = cryptoHoldOf;
Calc.cryptoMethodOf = cryptoMethodOf;
Calc.cryptoGainTaxOf = cryptoGainTaxOf;
Calc.cryptoRateTextOf = cryptoRateTextOf;
Calc.cryptoTaxCalc = cryptoTaxCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
