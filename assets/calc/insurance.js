/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var nonNeg = S.nonNeg, floorTo = S.floorTo, won = S.won, comma = S.comma;
var INSURANCE = {
year: 2026,
ratePct: 7.19,
ltcRatePct: 0.9448,
pointWon: 211.5,
incomeThreshold: 20000000,
incomeThresholdHighProperty: 10000000,
propertyLimit: 540000000,
propertyLimitHigh: 900000000,
siblingPropertyLimit: 180000000,
businessLimit: 5000000,
interestDividendExclude: 10000000,
minPremium: 20160,
maxPremium: 4591740,
incomeMinThreshold: 3360000,
propertyDeduction: 100000000,
mortgageDeductionMax: 50000000,
rentMultiplier: 40,
rentalEvalRatePct: 30,
siblingAgeMin: 30,
siblingAgeMax: 65,
voluntaryMonths: 36,
voluntaryOtherIncomeThreshold: 20000000
};
var PROPERTY_POINTS = [
[450, 22], [900, 44], [1350, 66], [1800, 97], [2250, 122], [2700, 146],
[3150, 171], [3600, 195], [4050, 219], [4500, 244], [5020, 268], [5590, 294],
[6220, 320], [6930, 344], [7710, 365], [8590, 386], [9570, 412], [10700, 439],
[11900, 465], [13300, 490], [14800, 516], [16400, 535], [18300, 559], [20400, 586],
[22700, 611], [25300, 637], [28100, 659], [31300, 681], [34900, 706], [38800, 731],
[43200, 757], [48100, 785], [53600, 812], [59700, 841], [66500, 881], [74000, 921],
[82400, 961], [91800, 1001], [103000, 1041], [114000, 1091], [127000, 1141], [142000, 1191],
[158000, 1241], [176000, 1291], [196000, 1341], [218000, 1391], [242000, 1451], [270000, 1511],
[300000, 1571], [330000, 1641], [363000, 1711], [399300, 1781], [439230, 1851], [483153, 1921],
[531468, 1991], [584615, 2061], [643077, 2131], [707385, 2201], [778124, 2271], [Infinity, 2341]
];
function propertyGradeOf(amountWon) {
if (!(amountWon > 0)) return { grade: 0, points: 0 };
var man = amountWon / 10000;
for (var i = 0; i < PROPERTY_POINTS.length; i++) {
if (man <= PROPERTY_POINTS[i][0]) return { grade: i + 1, points: PROPERTY_POINTS[i][1] };
}
return { grade: 60, points: 2341 };
}
function dependentCheck(input) {
input = input || {};
var I = INSURANCE;
var relation = ['spouse', 'ascendant', 'descendant', 'sibling'].indexOf(input.relation) >= 0 ? input.relation : 'spouse';
var isSibling = relation === 'sibling';
var interestDiv = nonNeg(input.interestDiv);
var business = nonNeg(input.business);
var wage = nonNeg(input.wage);
var pension = nonNeg(input.pension);
var other = nonNeg(input.other);
var property = nonNeg(input.propertyTaxBase);
var disabled = !!input.disabled;
var bizRegistered = !!input.bizRegistered;
var rental = !!input.rentalIncome;
var age = Math.round(nonNeg(input.age));
var unmarried = input.unmarried !== false;
var totalIncome = interestDiv + business + wage + pension + other;
var checks = [];
var reasons = [];
var incomePass = totalIncome <= I.incomeThreshold;
checks.push({
key: 'income', label: '합산소득 연 2,000만 원 이하',
standard: '2,000만 원 이하', actual: comma(totalIncome) + '원', pass: incomePass
});
if (!incomePass) {
reasons.push('합산소득이 ' + comma(totalIncome - I.incomeThreshold) + '원 초과했습니다(연 2,000만 원 이하).');
}
var businessLimit;
var businessRule;
if (disabled) {
businessLimit = I.businessLimit;
businessRule = '장애인·국가유공자 등: 사업자등록 여부와 관계없이 연 500만 원 이하';
var bPassDisabled = business <= I.businessLimit;
checks.push({
key: 'business', label: '사업소득 기준',
standard: businessRule, actual: comma(business) + '원', pass: bPassDisabled
});
if (!bPassDisabled) reasons.push('사업소득이 장애인·국가유공자 기준(연 500만 원)을 ' + comma(business - I.businessLimit) + '원 초과했습니다.');
var businessPass = bPassDisabled;
} else if (bizRegistered) {
businessLimit = 0;
businessRule = '사업자등록 있음: 사업소득 0원';
var bPassReg = business <= 0;
checks.push({
key: 'business', label: '사업소득 기준',
standard: businessRule, actual: comma(business) + '원', pass: bPassReg
});
if (!bPassReg) reasons.push('사업자등록이 있으면 사업소득이 없어야 합니다(현재 ' + comma(business) + '원).');
businessPass = bPassReg;
} else {
businessLimit = I.businessLimit;
businessRule = '사업자등록 없음: 사업소득 연 500만 원 이하';
var bPassNo = business <= I.businessLimit;
checks.push({
key: 'business', label: '사업소득 기준',
standard: businessRule, actual: comma(business) + '원', pass: bPassNo
});
if (!bPassNo) reasons.push('사업소득이 연 500만 원 기준을 ' + comma(business - I.businessLimit) + '원 초과했습니다(사업자등록 없음).');
businessPass = bPassNo;
}
var rentalPass = !rental;
checks.push({
key: 'rental', label: '주택임대소득 없음',
standard: '주택임대소득이 있으면 제외', actual: rental ? '있음' : '없음', pass: rentalPass
});
if (!rentalPass) {
reasons.push('주택임대소득이 있으면 사업자등록 여부와 관계없이 피부양자에서 제외됩니다.');
}
var propertyPass;
var propertyStandard;
if (isSibling) {
propertyStandard = '형제자매: 재산세 과세표준 1.8억 원 이하';
propertyPass = property <= I.siblingPropertyLimit;
if (!propertyPass) {
reasons.push('형제자매는 재산세 과세표준 합이 1.8억 원 이하여야 합니다(' + comma(property - I.siblingPropertyLimit) + '원 초과).');
}
} else if (property <= I.propertyLimit) {
propertyStandard = '5.4억 원 이하';
propertyPass = true;
} else if (property <= I.propertyLimitHigh) {
propertyStandard = '5.4억 초과~9억 이하: 연소득 1,000만 원 이하';
propertyPass = totalIncome <= I.incomeThresholdHighProperty;
if (!propertyPass) {
reasons.push('재산세 과세표준이 5.4억 원을 넘어 연소득 1,000만 원 이하여야 합니다(' + comma(totalIncome - I.incomeThresholdHighProperty) + '원 초과).');
}
} else {
propertyStandard = '9억 원 이하(5.4억 초과 시 연소득 1,000만 원 이하)';
propertyPass = false;
reasons.push('재산세 과세표준이 9억 원을 넘어 소득과 관계없이 피부양자 자격이 없습니다(' + comma(property - I.propertyLimitHigh) + '원 초과).');
}
checks.push({
key: 'property', label: '재산세 과세표준 요건',
standard: propertyStandard, actual: comma(property) + '원', pass: propertyPass
});
var supportPass = true;
if (isSibling) {
var ageOk = age < I.siblingAgeMin || age >= I.siblingAgeMax || disabled;
supportPass = unmarried && ageOk;
checks.push({
key: 'support', label: '형제자매 부양요건',
standard: '미혼이며 30세 미만·65세 이상·장애인 등',
actual: (unmarried ? '미혼' : '기혼') + ' · ' + age + '세' + (disabled ? ' · 장애인 등' : ''),
pass: supportPass
});
if (!supportPass) {
reasons.push('형제자매는 미혼이면서 30세 미만·65세 이상·장애인 등에 해당해야 피부양자가 될 수 있습니다.');
}
}
var eligible = incomePass && businessPass && rentalPass && propertyPass && supportPass;
return {
valid: true,
relation: relation,
isSibling: isSibling,
totalIncome: totalIncome,
interestDiv: interestDiv,
business: business,
wage: wage,
pension: pension,
other: other,
propertyTaxBase: property,
bizRegistered: bizRegistered,
rentalIncome: rental,
disabled: disabled,
age: age,
unmarried: unmarried,
businessLimit: businessLimit,
businessRule: businessRule,
incomePass: incomePass,
businessPass: businessPass,
rentalPass: rentalPass,
propertyPass: propertyPass,
supportPass: supportPass,
eligible: eligible,
checks: checks,
reasons: reasons
};
}
function regionalPremium(input) {
input = input || {};
var I = INSURANCE;
var biz = nonNeg(input.bizIncome);
var fin = nonNeg(input.finIncome);
var wp = nonNeg(input.workPensionIncome);
var finIncluded = fin > I.interestDividendExclude ? fin : 0;
var evaluated = biz + finIncluded + wp * 0.5;
var monthly = evaluated / 12;
var floorApplied = evaluated <= I.incomeMinThreshold;
var incomePremium = floorApplied ? I.minPremium : floorTo(monthly * I.ratePct / 100, 10);
var jeonse = nonNeg(input.jeonseDeposit);
var rent = nonNeg(input.monthlyRent);
var rentalEval = won((jeonse + rent * I.rentMultiplier) * I.rentalEvalRatePct / 100);
var mortgage = Math.min(nonNeg(input.mortgageDeduction), I.mortgageDeductionMax);
var propertyBase = nonNeg(input.propertyTaxBase) + rentalEval - I.propertyDeduction - mortgage;
if (propertyBase < 0) propertyBase = 0;
var g = propertyGradeOf(propertyBase);
var propertyPremium = floorTo(g.points * I.pointWon, 10);
var health = incomePremium + propertyPremium;
var capped = false;
if (health > I.maxPremium) { health = I.maxPremium; capped = true; }
if (health < I.minPremium) health = I.minPremium;
var ltc = floorTo(health * I.ltcRatePct / I.ratePct, 10);
var total = health + ltc;
return {
valid: true,
evaluated: evaluated,
incomeMonthly: monthly,
finIncluded: finIncluded,
incomeFloorApplied: floorApplied,
incomePremium: incomePremium,
rentalEval: rentalEval,
propertyBase: won(propertyBase),
grade: g.grade,
points: g.points,
propertyPremium: propertyPremium,
health: health,
capped: capped,
ltc: ltc,
total: total
};
}
function voluntaryContinue(input) {
input = input || {};
var I = INSURANCE;
var eligible = input.eligible !== false;
var wage = nonNeg(input.avgMonthlyWage);
var baseHealth = floorTo(wage * I.ratePct / 100 * 0.5, 10);
var biz = nonNeg(input.bizIncome);
var fin = nonNeg(input.finIncome);
var wp = nonNeg(input.workPensionIncome);
var finIncluded = fin > I.interestDividendExclude ? fin : 0;
var otherIncome = biz + finIncluded + wp * 0.5;
var excess = Math.max(0, otherIncome - I.voluntaryOtherIncomeThreshold);
var extraHealth = floorTo(excess / 12 * I.ratePct / 100, 10);
var health = baseHealth + extraHealth;
var ltc = floorTo(health * I.ltcRatePct / I.ratePct, 10);
return {
valid: wage > 0,
eligible: eligible,
avgMonthlyWage: wage,
baseHealth: baseHealth,
otherIncome: otherIncome,
excess: excess,
extraHealth: extraHealth,
health: health,
ltc: ltc,
total: health + ltc
};
}
function insuranceCompare(input) {
var v = voluntaryContinue(input);
var r = regionalPremium(input);
var comparable = v.valid && v.eligible;
var diff = comparable ? v.total - r.total : 0;
var cheaper = 'regional';
if (comparable && v.total < r.total) cheaper = 'voluntary';
return {
valid: v.valid || nonNeg(input && input.propertyTaxBase) > 0 || nonNeg(input && input.bizIncome) > 0 || nonNeg(input && input.finIncome) > 0 || nonNeg(input && input.workPensionIncome) > 0,
comparable: comparable,
voluntary: v,
regional: r,
diff: diff,
cheaper: cheaper,
monthlyGap: Math.abs(diff),
total36: Math.abs(diff) * INSURANCE.voluntaryMonths
};
}
Calc.INSURANCE = INSURANCE;
Calc.PROPERTY_POINTS = PROPERTY_POINTS;
Calc.propertyGradeOf = propertyGradeOf;
Calc.dependentCheck = dependentCheck;
Calc.regionalPremium = regionalPremium;
Calc.voluntaryContinue = voluntaryContinue;
Calc.insuranceCompare = insuranceCompare;
})(typeof globalThis !== 'undefined' ? globalThis : this);
