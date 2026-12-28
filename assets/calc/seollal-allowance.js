/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
var GIFT_TAX = {
brackets: [
{ max: 100000000, ratePct: 10, deduction: 0, label: '1억 원 이하 · 10%' },
{ max: 500000000, ratePct: 20, deduction: 10000000, label: '1억 초과 5억 원 이하 · 20%' },
{ max: 1000000000, ratePct: 30, deduction: 60000000, label: '5억 초과 10억 원 이하 · 30%' },
{ max: 3000000000, ratePct: 40, deduction: 160000000, label: '10억 초과 30억 원 이하 · 40%' },
{ max: Infinity, ratePct: 50, deduction: 460000000, label: '30억 원 초과 · 50%' }
],
minTaxable: 500000,                // 과세표준 50만 원 미만은 과세하지 않음(제25조②·제55조②)
filingCreditRatePct: 3,            // 기한 내 신고세액공제 3%(제69조)
marriageBirthDeduction: 100000000, // 혼인·출산 증여재산공제 1억 원(제53조의2)
skipRatePct: 30,                   // 세대생략 할증(제57조)
skipMinorRatePct: 40,              // 수증자가 미성년자이고 증여재산가액 20억 원 초과 시
skipMinorThreshold: 2000000000,
priorYears: 10                     // 10년 이내 기증여 합산(제47조②)
};
function bracketTaxOf(taxBase) {
var base = Math.max(0, won(taxBase));
var b = GIFT_TAX.brackets[GIFT_TAX.brackets.length - 1];
for (var i = 0; i < GIFT_TAX.brackets.length; i++) {
if (base <= GIFT_TAX.brackets[i].max) { b = GIFT_TAX.brackets[i]; break; }
}
var belowMin = base < GIFT_TAX.minTaxable;
var tax = belowMin ? 0 : Math.max(0, Math.round(base * b.ratePct / 100 - b.deduction));
return {
taxBase: base,
ratePct: b.ratePct,
deduction: b.deduction,
label: b.label,
tax: tax,
belowMin: belowMin
};
}
var SEOLLAL_ALLOWANCE = {
seollalDate: '2027-02-07',
holidayRange: '2027-02-06~2027-02-09',
limits: { minor: 20000000, adult: 50000000 },
priorAddMin: 10000000,
minTaxable: 500000,
filingCreditRatePct: 3
};
function seollalAllowanceCalc(input) {
input = input || {};
var childAmt = Math.max(0, won(nonNeg(input.childAmt)));
var childCount = Math.max(0, Math.floor(toNum(input.childCount, 0)));
var nephewAmt = Math.max(0, won(nonNeg(input.nephewAmt)));
var nephewCount = Math.max(0, Math.floor(toNum(input.nephewCount, 0)));
var elderAmt = Math.max(0, won(nonNeg(input.elderAmt)));
var elderCount = Math.max(0, Math.floor(toNum(input.elderCount, 0)));
var otherAmt = Math.max(0, won(nonNeg(input.otherAmt)));
var foodCost = Math.max(0, won(nonNeg(input.foodCost)));
var giftCost = Math.max(0, won(nonNeg(input.giftCost)));
var receiveAmt = Math.max(0, won(nonNeg(input.receiveAmt)));
var minor = input.minor !== 'adult';
var giftThis = Math.max(0, won(nonNeg(input.giftThis)));
var giftPrior = Math.max(0, won(nonNeg(input.giftPrior)));
var childTotal = childAmt * childCount;
var nephewTotal = nephewAmt * nephewCount;
var elderTotal = elderAmt * elderCount;
var giveTotal = childTotal + nephewTotal + elderTotal + otherAmt;
var careCost = foodCost + giftCost;
var eventTotal = giveTotal + careCost;
var netCost = eventTotal - receiveAmt;
var headcount = childCount + nephewCount + elderCount;
var avgPerPerson = headcount > 0 ? Math.round(giveTotal / headcount) : 0;
var limit = minor ? SEOLLAL_ALLOWANCE.limits.minor : SEOLLAL_ALLOWANCE.limits.adult;
var priorIncluded = giftPrior >= SEOLLAL_ALLOWANCE.priorAddMin ? giftPrior : 0;
var priorExcluded = giftPrior > 0 && giftPrior < SEOLLAL_ALLOWANCE.priorAddMin;
var aggregate = giftThis + priorIncluded;
var remaining = Math.max(0, limit - aggregate);
var over = Math.max(0, aggregate - limit);
var bt = bracketTaxOf(over);
var computedTax = bt.tax;
var filingCredit = computedTax > 0 ? Math.round(computedTax * SEOLLAL_ALLOWANCE.filingCreditRatePct / 100) : 0;
var payable = computedTax - filingCredit;
var tenYearProjected = priorIncluded + giftThis * 10;
var withinTenYear = tenYearProjected <= limit;
var warnings = [];
warnings.push('세뱃돈·용돈은 사회통념상 인정되는 범위에서 실제로 쓰면 증여세 비과세입니다(상증법 제46조 제5호, 국세청 안내). 받은 돈을 모아 예금·주식·부동산 매입자금으로 쓰면 증여로 판단될 수 있습니다.');
warnings.push(minor
? '미성년 자녀가 직계존속(부모·조부모)에게 받는 증여는 10년 합산 2,000만 원까지 공제됩니다(상증법 제53조).'
: '성인 자녀가 직계존속에게 받는 증여는 10년 합산 5,000만 원까지 공제됩니다(상증법 제53조).');
if (priorExcluded) warnings.push('최근 10년 증여재산 합계 ' + comma(giftPrior) + '원은 1,000만 원 미만이라 이번 증여와 합산하지 않았습니다(상증법 제47조 제2항).');
if (priorIncluded > 0) warnings.push('최근 10년 증여재산 합계 ' + comma(priorIncluded) + '원이 1,000만 원 이상이라 이번 증여와 합산했습니다(상증법 제47조 제2항).');
if (giftThis > 0 && over === 0) warnings.push('이번 설에 받은 ' + comma(giftThis) + '원은 공제 한도 안이라 증여세가 0원입니다. 남은 공제 한도는 ' + comma(remaining) + '원입니다.');
if (giftThis > 0 && over === 0) {
if (!withinTenYear) warnings.push('이번 금액(' + comma(giftThis) + '원)을 매년 받으면 10년 합산이 ' + comma(tenYearProjected) + '원이 되어 한도 ' + comma(limit) + '원을 넘습니다.');
else warnings.push('이번 금액(' + comma(giftThis) + '원)을 10년 내내 받아도 10년 합산 ' + comma(tenYearProjected) + '원으로 한도 ' + comma(limit) + '원 이내입니다.');
}
if (over > 0) warnings.push('증여재산공제 한도(' + comma(limit) + '원)를 ' + comma(over) + '원 초과했습니다. 예상 증여세는 ' + comma(payable) + '원(산출세액 ' + comma(computedTax) + '원 − 신고세액공제 3% ' + comma(filingCredit) + '원)이며, 이전 증여분 기납부세액은 빼지 않았습니다.');
if (over > 0 && bt.belowMin) warnings.push('과세표준이 50만 원 미만이라 증여세를 부과하지 않습니다(상증법 제55조 제2항).');
if (over > 0) warnings.push('신고·납부 기한은 증여받은 날이 속하는 달의 말일부터 3개월입니다(상증법 제68조). 기한을 넘기면 무신고가산세·납부지연가산세가 붙을 수 있습니다.');
if (eventTotal === 0) warnings.push('금액을 입력하면 설 예산과 증여세 한도를 계산합니다.');
if (netCost < 0) warnings.push('받는 세뱃돈이 지출보다 ' + comma(-netCost) + '원 많습니다(순수입).');
var verdictKey = over > 0 ? 'over' : 'safe';
var verdictLabel = over > 0 ? ('한도 초과 · 증여세 ' + comma(payable) + '원') : ('공제 한도 여유 ' + comma(remaining) + '원');
return {
valid: true,
seollalDate: SEOLLAL_ALLOWANCE.seollalDate, holidayRange: SEOLLAL_ALLOWANCE.holidayRange,
childAmt: childAmt, childCount: childCount, childTotal: childTotal,
nephewAmt: nephewAmt, nephewCount: nephewCount, nephewTotal: nephewTotal,
elderAmt: elderAmt, elderCount: elderCount, elderTotal: elderTotal,
otherAmt: otherAmt, giveTotal: giveTotal,
foodCost: foodCost, giftCost: giftCost, careCost: careCost,
eventTotal: eventTotal, receiveAmt: receiveAmt, netCost: netCost,
headcount: headcount, avgPerPerson: avgPerPerson,
minor: minor, limit: limit, giftThis: giftThis, giftPrior: giftPrior,
priorIncluded: priorIncluded, priorExcluded: priorExcluded,
aggregate: aggregate, remaining: remaining, over: over,
taxBase: over, bracket: bt, computedTax: computedTax, filingCredit: filingCredit, payable: payable,
tenYearProjected: tenYearProjected, withinTenYear: withinTenYear,
verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings
};
}
Calc.GIFT_TAX = GIFT_TAX;
Calc.bracketTaxOf = bracketTaxOf;
Calc.SEOLLAL_ALLOWANCE = SEOLLAL_ALLOWANCE;
Calc.seollalAllowanceCalc = seollalAllowanceCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
