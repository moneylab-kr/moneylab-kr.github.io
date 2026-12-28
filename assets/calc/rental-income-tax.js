/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, INCOME_TAX_BRACKETS = S.INCOME_TAX_BRACKETS;
function incomeTaxOf(taxBase) {
var base = Math.max(0, toNum(taxBase, 0));
for (var i = 0; i < INCOME_TAX_BRACKETS.length; i++) {
var b = INCOME_TAX_BRACKETS[i];
if (base <= b.limit) {
return {
tax: Math.max(0, won(base * b.rate - b.deduction)),
ratePct: b.rate * 100,
deduction: b.deduction,
limit: b.limit
};
}
}
return { tax: 0, ratePct: 6, deduction: 0, limit: 14000000 };
}
function floor10(n) {
if (!isFinite(n)) return 0;
return Math.floor(n / 10 + 1e-9) * 10;
}
var RENTAL_TAX = {
deemedRatePct: 3.1,
deemedFactorPct: 60,
deemedDeduction: 300000000,
twoHouseDepositLimit: 1200000000,
threeHouseDepositLimit: 300000000,
separateLimit: 20000000,
otherIncomeLimit: 20000000,
separateRatePct: 14,
localRatePct: 10,
ruralRatePct: 20,
stdCredit: 70000,
expenseRateDefaultPct: 42.6,
standardExpensePct: 20.2,
reductions: { none: 0, short1: 30, short2: 20, long1: 75, long2: 50 },
reductionLabels: { none: '감면 없음', short1: '단기 1호 30%', short2: '단기 2호 이상 20%', long1: '장기일반 1호 75%', long2: '장기일반 2호 이상 50%' },
tableRent: [6000000, 12000000, 18000000, 20000000],
source: '소득세법 제12조·제14조·제25조·제64조의2, 시행령 제53조·제122조의2·제143조, 시행규칙 제23조·제67조, 국세청 고시 제2026-14호'
};
function rentalSeparateOf(totalIncome, registered, otherIncome, reductionPct) {
var income = Math.max(0, totalIncome);
var expRate = registered ? 60 : 50;
var expense = Math.round(income * expRate / 100);
var extra = otherIncome <= RENTAL_TAX.otherIncomeLimit ? (registered ? 4000000 : 2000000) : 0;
var base = floor10(Math.max(0, income - expense - extra));
var gross = floor10(base * RENTAL_TAX.separateRatePct / 100);
var rp = registered ? Math.max(0, Math.min(100, reductionPct || 0)) : 0;
var reduction = floor10(gross * rp / 100);
var decided = gross - reduction;
var local = floor10(decided * RENTAL_TAX.localRatePct / 100);
var rural = floor10(reduction * RENTAL_TAX.ruralRatePct / 100);
return {
expenseRatePct: expRate, expense: expense, extraDeduction: extra, base: base,
grossTax: gross, reductionPct: rp, reductionTax: reduction, decidedTax: decided,
localTax: local, ruralTax: rural, total: decided + local + rural
};
}
function rentalComprehensiveOf(totalIncome, expenseRatePct, otherIncome, deductions) {
var er = Math.min(100, Math.max(0, expenseRatePct));
var rentalIncome = floor10(Math.max(0, totalIncome) * (1 - er / 100));
var otherBase = floor10(Math.max(0, otherIncome - deductions));
var combinedBase = floor10(Math.max(0, otherIncome + rentalIncome - deductions));
var combinedRaw = floor10(incomeTaxOf(combinedBase).tax);
var otherRaw = floor10(incomeTaxOf(otherBase).tax);
var combinedDecided = combinedRaw > 0 ? Math.max(0, combinedRaw - RENTAL_TAX.stdCredit) : 0;
var otherDecided = otherRaw > 0 ? Math.max(0, otherRaw - RENTAL_TAX.stdCredit) : 0;
var additional = Math.max(0, combinedDecided - otherDecided);
var local = floor10(additional * RENTAL_TAX.localRatePct / 100);
return {
expenseRatePct: er, rentalIncome: rentalIncome, otherBase: otherBase, combinedBase: combinedBase,
combinedTax: combinedDecided, otherTax: otherDecided, additionalTax: additional,
localTax: local, total: additional + local,
combinedTotalTax: combinedDecided + floor10(combinedDecided * RENTAL_TAX.localRatePct / 100),
otherTotalTax: otherDecided + floor10(otherDecided * RENTAL_TAX.localRatePct / 100)
};
}
function rentalTaxCalc(input) {
input = input || {};
var housesNum = toNum(input.houses, 2);
var houses = housesNum >= 3 ? 3 : (housesNum === 1 ? 1 : 2);
var rent = nonNeg(input.rent);
var deposit = nonNeg(input.deposit);
var otherIncome = nonNeg(input.otherIncome != null ? input.otherIncome : input.other);
var deductions = nonNeg(input.deductions);
var expenseRatePct = Math.min(100, Math.max(0, toNum(input.expenseRate, RENTAL_TAX.expenseRateDefaultPct)));
var over12 = input.over12 === true || input.over12 === '1' || input.over12 === 'y';
var highTwo = input.highTwo === true || input.highTwo === '1' || input.highTwo === 'y';
var nonSmall = !(input.nonSmall === false || input.nonSmall === '0' || input.nonSmall === 'n');
var registered = input.registered === true || input.registered === '1' || input.registered === 'y';
var reductionKey = RENTAL_TAX.reductions[input.reduction] != null ? input.reduction : 'none';
var reductionPct = registered ? RENTAL_TAX.reductions[reductionKey] : 0;
var exempt = houses === 1 && !over12;
var taxableRent = exempt ? 0 : rent;
var deemedEligible = false;
var deemedBase = 0;
if (houses === 2 && highTwo && deposit > RENTAL_TAX.twoHouseDepositLimit) {
deemedEligible = true;
deemedBase = deposit - RENTAL_TAX.deemedDeduction;
} else if (houses === 3 && nonSmall && deposit > RENTAL_TAX.threeHouseDepositLimit) {
deemedEligible = true;
deemedBase = deposit - RENTAL_TAX.deemedDeduction;
}
if (deemedBase < 0) deemedBase = 0;
var deemedRent = deemedEligible ? won(deemedBase * RENTAL_TAX.deemedFactorPct / 100 * RENTAL_TAX.deemedRatePct / 100) : 0;
var totalIncome = taxableRent + deemedRent;
var separateEligible = totalIncome > 0 && totalIncome <= RENTAL_TAX.separateLimit;
var sep = rentalSeparateOf(totalIncome, registered, otherIncome, reductionPct);
var comp = rentalComprehensiveOf(totalIncome, expenseRatePct, otherIncome, deductions);
var choice = 'none';
var chosenTotal = 0;
var diff = 0;
var verdictKey = 'safe';
var verdictLabel = '1주택 비과세';
if (exempt) {
verdictKey = 'safe'; verdictLabel = '1주택 비과세';
} else if (totalIncome <= 0) {
verdictKey = 'safe'; verdictLabel = '과세대상 없음';
} else if (totalIncome > RENTAL_TAX.separateLimit) {
choice = 'onlyComprehensive'; chosenTotal = comp.total; diff = 0;
verdictKey = 'warn'; verdictLabel = '종합과세 (2,000만 원 초과)';
} else if (sep.total < comp.total) {
choice = 'separate'; chosenTotal = sep.total; diff = comp.total - sep.total;
verdictKey = 'safe'; verdictLabel = '분리과세 유리';
} else if (comp.total < sep.total) {
choice = 'comprehensive'; chosenTotal = comp.total; diff = sep.total - comp.total;
verdictKey = 'warn'; verdictLabel = '종합과세 유리';
} else {
choice = 'separate'; chosenTotal = sep.total; diff = 0;
verdictKey = 'safe'; verdictLabel = '세액 같음';
}
var warnings = [];
if (exempt) {
warnings.push('1주택(국내, 기준시가 12억 원 이하)의 월세·보증금은 주택임대소득 비과세입니다(소득세법 제12조 제2호 나목). 기준시가는 과세기간 종료일(12월 31일) 기준이고, 국외 주택이나 기준시가 12억 원 초과 주택은 과세됩니다.');
} else if (houses === 1 && over12) {
warnings.push('1주택이라도 기준시가 12억 원을 초과하거나 국외 주택이면 월세 수입이 과세됩니다. 이때 보증금에 대한 간주임대료는 없습니다.');
}
if (houses === 2 && highTwo) {
warnings.push('2주택 보증금 간주임대료는 2026년 1월 1일 시행 소득세법 개정으로 새로 생겼습니다. 기준시가 12억 원 초과 주택이 2채이고 보증금 합계가 12억 원을 넘으면 과세되며, 과세되면 보증금 합계에서 3억 원을 뺀 금액 × 60% × 3.1%로 계산합니다.');
}
if (houses === 3) {
warnings.push('3주택 이상은 비소형주택이 3채 이상이고 보증금 합계가 3억 원을 초과할 때 초과분에 간주임대료가 붙습니다. 주거전용 40㎡ 이하·기준시가 2억 원 이하 소형주택은 주택 수에서 빠지며, 이 특례는 법률 제22151호(2026.12.22. 공포)로 2029년 12월 31일까지 연장됐습니다(소형주택 월세는 과세).');
}
if (deemedRent > 0) {
warnings.push('간주임대료 = (보증금 합계 − 3억 원) × 60% × 정기예금이자율 3.1%(소득세법 시행규칙 제23조 제1항). 2026년 귀속에 적용할 이자율은 국세청 안내로 다시 확인하세요.');
}
if (totalIncome > RENTAL_TAX.separateLimit) {
warnings.push('주택임대 총수입금액(월세 + 간주임대료)이 연 2,000만 원을 넘으면 14% 분리과세를 고를 수 없어 다른 소득과 합산해 6~45% 종합과세만 가능합니다.');
} else if (totalIncome > 0) {
warnings.push('주택임대 총수입금액이 연 2,000만 원 이하면 14% 분리과세와 종합과세 중 유리한 쪽을 선택할 수 있습니다(소득세법 제64조의2). 분리과세도 다음 해 5월 종합소득세 신고기간(5월 1~31일)에 신고해야 합니다.');
}
if (!exempt && totalIncome > 0 && otherIncome > RENTAL_TAX.otherIncomeLimit) {
warnings.push('다른 종합소득금액이 연 2,000만 원을 넘어 분리과세 기본 공제(미등록 200만 원·등록 400만 원)를 받을 수 없습니다. 여기서 다른 종합소득금액은 근로소득금액(총급여 − 근로소득공제) 등 주택임대소득을 뺀 종합소득금액입니다.');
}
if (registered) {
warnings.push('등록임대주택(필요경비 60%·공제 400만 원, 세액감면)은 세무서 사업자등록과 지자체 임대사업자등록을 모두 하고 임대보증금·임대료 증가율을 5% 이하로 지켜야 합니다. 감면을 받고 의무임대기간(4년·10년)을 채우지 못하면 감면세액과 이자상당액을 냅니다.');
} else if (!exempt && totalIncome > 0) {
warnings.push('미등록이면 분리과세 필요경비 50%·공제 200만 원만 적용됩니다. 세무서 사업자등록을 하지 않으면 등록 전날까지의 임대수입 0.2%가 가산세로 붙을 수 있고, 종합과세 종합소득금액은 단순경비율(일반주택 42.6%·고가주택 37.4%)로 추정했습니다.');
}
warnings.push('계산은 2026년 귀속(2027년 5월 신고) 기준이며, 지방소득세는 소득세의 10%, 소형주택 임대사업자 감면세액의 농어촌특별세는 감면세액의 20%입니다. 장부·증빙에 따른 실제 경비, 건강보험료, 주민세 등은 별도입니다.');
var sepTable = [];
for (var i = 0; i < RENTAL_TAX.tableRent.length; i++) {
var rv = RENTAL_TAX.tableRent[i];
var u = rentalSeparateOf(rv, false, 0, 0);
var r = rentalSeparateOf(rv, true, 0, 0);
sepTable.push({
rent: rv,
unregBase: u.base, unregTax: u.decidedTax, unregLocal: u.localTax, unregTotal: u.total,
regBase: r.base, regTax: r.decidedTax, regLocal: r.localTax, regTotal: r.total
});
}
return {
valid: true,
houses: houses,
housesLabel: houses === 1 ? '1주택' : (houses === 2 ? '2주택' : '3주택 이상'),
rent: rent,
taxableRent: taxableRent,
deposit: deposit,
over12: over12,
highTwo: highTwo,
nonSmall: nonSmall,
registered: registered,
otherIncome: otherIncome,
deductions: deductions,
expenseRatePct: expenseRatePct,
reduction: reductionKey,
reductionLabel: RENTAL_TAX.reductionLabels[reductionKey],
reductionPct: reductionPct,
exempt: exempt,
deemedEligible: deemedEligible,
deemedBase: deemedBase,
deemedRent: deemedRent,
totalIncome: totalIncome,
separateEligible: separateEligible,
sep: sep,
comp: comp,
choice: choice,
chosenTotal: chosenTotal,
diff: diff,
verdictKey: verdictKey,
verdictLabel: verdictLabel,
sepTable: sepTable,
warnings: warnings
};
}
Calc.incomeTaxOf = incomeTaxOf;
Calc.RENTAL_TAX = RENTAL_TAX;
Calc.rentalSeparateOf = rentalSeparateOf;
Calc.rentalComprehensiveOf = rentalComprehensiveOf;
Calc.rentalTaxCalc = rentalTaxCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
