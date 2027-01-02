/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, comma = S.comma;
function floor10(n) {
if (!isFinite(n)) return 0;
return Math.floor(n / 10 + 1e-9) * 10;
}
var PROPERTY_TAX = {
years: {
'2026': { label: '2026년', specialAllowed: true,
source: '지방세법 제111조·제111조의2, 시행령 제109조(2026.5.29. 개정)' },
'2027': { label: '2027년', specialAllowed: true,
source: '지방세법 제111조·제111조의2(법률 제22177호, 2026-12-31 공포, 2029.12.31 성립분까지 특례 연장)·시행령 제109조(2027년 비율 60%)' }
},
cityRatePct: 0.14,
eduRatePct: 20,
priceTable: [300000000, 500000000, 600000000, 800000000, 900000000, 1200000000],
maxPrice: 10000000000000
};
function propertyTaxStandardOf(base) {
if (!(base > 0)) return 0;
if (base <= 60000000) return base * 0.001;
if (base <= 150000000) return 60000 + (base - 60000000) * 0.0015;
if (base <= 300000000) return 195000 + (base - 150000000) * 0.0025;
return 570000 + (base - 300000000) * 0.004;
}
function propertyTaxSpecialOf(base) {
if (!(base > 0)) return 0;
if (base <= 60000000) return base * 0.0005;
if (base <= 150000000) return 30000 + (base - 60000000) * 0.001;
if (base <= 300000000) return 120000 + (base - 150000000) * 0.002;
return 420000 + (base - 300000000) * 0.0035;
}
function propertyTaxRatioPct(yearKey, oneHouse, price) {
if (String(yearKey) === '2026' && oneHouse) {
if (price <= 300000000) return 43;
if (price <= 600000000) return 44;
return 45;
}
return 60;
}
function propertyTaxCalc(input) {
input = input || {};
var year = String(input.year) === '2027' ? '2027' : '2026';
var y = PROPERTY_TAX.years[year];
var price = toNum(input.price, 0);
if (!(price > 0)) return { valid: false, reason: 'price' };
if (price > PROPERTY_TAX.maxPrice) price = PROPERTY_TAX.maxPrice;
price = floor10(price);
var oneHouse = input.oneHouse === true || input.oneHouse === '1' || input.oneHouse === 'y';
var city = !(input.city === false || input.city === '0' || input.city === 'n');
var ratioPct = propertyTaxRatioPct(year, oneHouse, price);
var base = floor10(price * ratioPct / 100);
var specialRate = oneHouse && price <= 900000000;
var tax = floor10(specialRate ? propertyTaxSpecialOf(base) : propertyTaxStandardOf(base));
var cityTax = city ? floor10(base * PROPERTY_TAX.cityRatePct / 100) : 0;
var eduTax = floor10(tax * PROPERTY_TAX.eduRatePct / 100);
var total = tax + cityTax + eduTax;
var sep = floor10(total / 2);
var july = total - sep;
var jan = 0;
var rateLabel = specialRate ? '1세대 1주택 특례세율' : '표준세율';
var verdictKey = specialRate ? 'safe' : 'warn';
var verdictLabel = specialRate ? '1세대 1주택 특례' : (oneHouse ? '1세대 1주택 · 일반세율' : '표준세율');
var warnings = [];
if (year === '2027') {
warnings.push('2027년 6월 1일 성립분은 지방세법 제111조의2 1세대 1주택 특례세율(공시 9억 원 이하, 0.05%p 인하)이 2026-12-31 공포된 법률 제22177호로 2029년 12월 31일 성립분까지 연장됐습니다. 다만 공정시장가액비율 43~45% 인하는 2026년도분 한시 조항이라 2027년은 시행령 제109조에 따라 60%를 적용했습니다(2027년 비율은 시행령 개정에 따라 달라질 수 있습니다).');
} else if (oneHouse && price > 900000000) {
warnings.push('공시가격 9억 원 초과 1세대 1주택은 특례세율(0.05%p 인하)이 적용되지 않아 표준세율로 계산했습니다.' + (year === '2026' ? ' 2026년은 공정시장가액비율 45%가 적용됩니다.' : ' 2027년 공정시장가액비율은 60%입니다.'));
}
if (year === '2026' && specialRate) {
warnings.push('1세대 1주택 공시가격 9억 원 이하 특례세율(지방세법 제111조의2)은 2026-12-31 공포된 법률 제22177호로 2029년 12월 31일 성립분까지 적용됩니다. 43~45% 공정시장가액비율(시행령 제109조)은 2026년도분 한시 적용입니다.');
}
warnings.push('지역자원시설세(소방분, 건축물 0.04~0.12%), 과세표준상한(직전 연도 과세표준 상당액 + 올해 과세표준의 5% 이내), 지자체 조례 감면·세율 가감(±50%), 도시지역분 조례 세율(0.14~0.23%)은 반영하지 않았습니다. 세액은 10원 미만 버림입니다.');
if (!city) warnings.push('도시지역분을 제외했습니다. 지자체가 고시한 도시지역 안 주택은 과세표준의 0.14%(조례 0.23% 이내)가 붙습니다.');
var table = [];
for (var i = 0; i < PROPERTY_TAX.priceTable.length; i++) {
var p = PROPERTY_TAX.priceTable[i];
var rp = propertyTaxRatioPct(year, oneHouse, p);
var b = floor10(p * rp / 100);
var sp = oneHouse && p <= 900000000;
var t = floor10(sp ? propertyTaxSpecialOf(b) : propertyTaxStandardOf(b));
var c = city ? floor10(b * PROPERTY_TAX.cityRatePct / 100) : 0;
var e = floor10(t * PROPERTY_TAX.eduRatePct / 100);
table.push({ price: p, ratioPct: rp, base: b, tax: t, cityTax: c, eduTax: e, total: t + c + e });
}
return {
valid: true,
year: year,
yearLabel: y.label,
source: y.source,
price: price,
oneHouse: oneHouse,
city: city,
ratioPct: ratioPct,
base: base,
specialRate: specialRate,
rateLabel: rateLabel,
tax: tax,
cityTax: cityTax,
eduTax: eduTax,
total: total,
july: july,
september: sep,
verdictKey: verdictKey,
verdictLabel: verdictLabel,
priceTable: table,
warnings: warnings
};
}
var JONGBU_TAX = {
years: {
'2026': { label: '2026년', ratioPct: 60,
source: '종합부동산세법(법률 제21224호)·시행령 제2조의4 (2026년)' },
'2027': { label: '2027년', ratioPct: 70,
source: '종합부동산세법 일부개정(법률 제22153호, 2026.12.22. 공포, 2027.1.1. 시행)' }
},
brackets: {
two: {
'2026': [[300000000, 0.005], [600000000, 0.007], [1200000000, 0.010], [2500000000, 0.013],
[5000000000, 0.015], [9400000000, 0.020], [Infinity, 0.027]],
'2027': [[300000000, 0.005], [600000000, 0.007], [1200000000, 0.013], [2500000000, 0.015],
[5000000000, 0.020], [9400000000, 0.027], [Infinity, 0.035]]
},
three: [[300000000, 0.005], [600000000, 0.007], [1200000000, 0.010], [2500000000, 0.020],
[5000000000, 0.030], [9400000000, 0.040], [Infinity, 0.050]]
},
ageRates: { none: 0, 60: 20, 65: 30, 70: 40 },
holdRates2026: { none: 0, y5: 20, y10: 40, y15: 50 },
holdRates2027: { none: 0, y5: 10, y10: 20, y15: 25 },
liveRates2027: { none: 0, y5: 20, y10: 40, y15: 50 },
creditCapPct: 80,
creditLimit2027: 8000000,
ruralRatePct: 20,
priceTable: [1500000000, 2000000000, 3000000000, 5000000000]
};
function jongbuBracketTax(base, yearKey, threePlus) {
if (!(base > 0)) return 0;
var rates = threePlus ? JONGBU_TAX.brackets.three : JONGBU_TAX.brackets.two[String(yearKey) === '2027' ? '2027' : '2026'];
var prev = 0, tax = 0;
for (var i = 0; i < rates.length; i++) {
if (base <= prev) break;
var top = Math.min(base, rates[i][0]);
tax += (top - prev) * rates[i][1];
prev = rates[i][0];
if (base <= rates[i][0]) break;
}
return tax;
}
function jongbuAgeRatePct(age) {
if (age >= 70) return 40;
if (age >= 65) return 30;
if (age >= 60) return 20;
return 0;
}
function jongbuHoldRatePct(years, yearKey) {
var r = String(yearKey) === '2027' ? JONGBU_TAX.holdRates2027 : JONGBU_TAX.holdRates2026;
if (years >= 15) return r.y15;
if (years >= 10) return r.y10;
if (years >= 5) return r.y5;
return 0;
}
function jongbuLiveRatePct(liveYears) {
var r = JONGBU_TAX.liveRates2027;
if (liveYears >= 15) return r.y15;
if (liveYears >= 10) return r.y10;
if (liveYears >= 5) return r.y5;
return 0;
}
function jongbuTaxCalc(input) {
input = input || {};
var year = String(input.year) === '2027' ? '2027' : '2026';
var y = JONGBU_TAX.years[year];
var price = toNum(input.price, 0);
if (!(price > 0)) return { valid: false, reason: 'price' };
if (price > 10000000000000) price = 10000000000000;
price = floor10(price);
var household = input.household === 'two' || input.household === 'three' ? input.household : 'one';
var one = household === 'one';
var threePlus = household === 'three';
var resident = !(input.resident === false || input.resident === '0' || input.resident === 'n');
var age = Math.max(0, toNum(input.age, 0));
var years = Math.max(0, toNum(input.years, 0));
var liveYears = Math.max(0, toNum(input.liveYears, years));
var sharePct = Math.min(100, Math.max(0, toNum(input.sharePct, 0)));
var actualPropertyTax = nonNeg(input.actualPropertyTax);
var deduction;
if (one) {
if (year === '2027') deduction = resident ? 1400000000 : 1200000000;
else deduction = 1200000000;
} else {
if (year === '2027') deduction = floor10(400000000 + 500000000 * sharePct / 100);
else deduction = 900000000;
}
var threshold = 0;
if (year === '2027') threshold = one ? 1400000000 : 900000000;
var belowThreshold = threshold > 0 && price <= threshold;
var ratioPct = y.ratioPct;
var base = belowThreshold ? 0 : floor10(Math.max(0, price - deduction) * ratioPct / 100);
var grossTax = belowThreshold ? 0 : floor10(jongbuBracketTax(base, year, threePlus));
var propRatioPct = propertyTaxRatioPct(year, one, price);
var propBaseWhole = floor10(price * propRatioPct / 100);
var propTaxWhole = floor10(propertyTaxStandardOf(propBaseWhole));
var propBasePart = floor10(base * propRatioPct / 100);
var propTaxPart = floor10(propertyTaxStandardOf(propBasePart));
var propertyCredit = 0;
if (grossTax > 0) {
if (actualPropertyTax > 0 && propTaxWhole > 0) {
propertyCredit = floor10(actualPropertyTax * propTaxPart / propTaxWhole);
} else {
propertyCredit = propTaxPart;
}
if (propertyCredit > grossTax) propertyCredit = grossTax;
}
var afterProperty = Math.max(0, grossTax - propertyCredit);
var ageRatePct = 0, holdRatePct = 0, liveRatePct = 0, periodRatePct = 0, creditRatePct = 0;
var taxCredit = 0, creditLimit = year === '2027' ? JONGBU_TAX.creditLimit2027 : 0;
if (one && afterProperty > 0) {
ageRatePct = jongbuAgeRatePct(age);
holdRatePct = jongbuHoldRatePct(years, year);
if (year === '2027') {
liveRatePct = resident ? jongbuLiveRatePct(liveYears) : 0;
periodRatePct = Math.max(holdRatePct, liveRatePct);
} else {
periodRatePct = holdRatePct;
}
creditRatePct = Math.min(JONGBU_TAX.creditCapPct, ageRatePct + periodRatePct);
taxCredit = floor10(afterProperty * creditRatePct / 100);
if (creditLimit > 0 && taxCredit > creditLimit) taxCredit = creditLimit;
}
var finalTax = Math.max(0, afterProperty - taxCredit);
var ruralTax = floor10(finalTax * JONGBU_TAX.ruralRatePct / 100);
var total = finalTax + ruralTax;
var verdictKey = 'safe', verdictLabel = '종부세 0원';
if (belowThreshold) verdictLabel = '납세의무 없음 (' + (year === '2027' ? (one ? '14억' : '9억') : '') + ' 이하)';
else if (base <= 0) verdictLabel = '공제 이하 · 0원';
else if (finalTax <= 0) verdictLabel = '재산세 공제·세액공제로 0원';
else { verdictKey = 'warn'; verdictLabel = '종부세 과세'; }
var warnings = [];
if (year === '2027') {
warnings.push('2027년 귀속(2027년 6월 1일 과세기준일)은 종합부동산세법 일부개정(법률 제22153호, 2026.12.22. 공포, 2027.1.1. 시행) 기준입니다. 공정시장가액비율 70%는 법정 하한으로 실제 적용률과 부득이한 비거주 기간 인정 특례는 시행령에서 정합니다.');
if (one && resident) warnings.push('1세대 1주택 거주자는 기본공제 14억 원, 세액공제는 고령자 공제(60세 20%·65세 30%·70세 40%)와 기간 공제(보유 5년 10%·10년 20%·15년 25%와 거주 5년 20%·10년 40%·15년 50% 중 큰 금액)를 합쳐 최대 80%, 금액 한도 연 800만 원입니다. 기간 공제는 9월 16~30일 신청 방식입니다.');
if (one && !resident) warnings.push('1세대 1주택 비거주자는 기본공제 12억 원이지만 납세의무 기준(공시가격 14억 원 초과)에 걸려야 과세됩니다. 기간 공제는 보유 5년 10%·10년 20%·15년 25%(거주공제 없음)입니다.');
if (!one) warnings.push('2027년 그 외 개인의 기본공제는 4억 원 + 5억 원 × (거주주택 가액 ÷ 전체 주택 가액)입니다. 입력한 거주주택 가액 비중 ' + sharePct + '%를 적용해 ' + comma(deduction) + '원으로 계산했습니다.');
} else {
if (one) warnings.push('2026년 1세대 1주택 세액공제는 고령자 공제(60세 20%·65세 30%·70세 40%)와 보유기간 공제(5년 20%·10년 40%·15년 50%)를 합쳐 최대 80%이고 금액 한도는 없습니다.');
else if (threePlus) warnings.push('2026년 3주택 이상 보유자는 2주택 이하보다 높은 세율(12억~25억 2.0%, 25억~50억 3.0%, 50억~94억 4.0%, 94억 초과 5.0%)이 적용됩니다.');
}
warnings.push('재산세 공제액은 종부세 과세표준에 해당하는 재산세 표준세액으로 추정했습니다(실제 주택분 재산세 본세를 넣으면 그 비율로 보정). 세부담상한(전년 대비 150%), 부부 공동명의·지분 과세, 합산배제 임대주택·일시적 2주택·상속주택·지방 저가주택 특례, 세대별 합산 1세대 1주택 판정은 반영하지 않았습니다.');
warnings.push('과세기준일은 매년 6월 1일이고, 종합부동산세 납부기간은 12월 1일~15일입니다. 농어촌특별세는 결정 종부세액의 20%입니다.');
var table = [];
if (input._noTable !== true) {
for (var i = 0; i < JONGBU_TAX.priceTable.length; i++) {
var p = JONGBU_TAX.priceTable[i];
var sub = jongbuTaxCalc({ year: year, price: p, household: household, resident: resident, age: 0, years: 0, liveYears: 0, sharePct: sharePct, actualPropertyTax: 0, _noTable: true });
table.push({ price: p, base: sub.base, grossTax: sub.grossTax, propertyCredit: sub.propertyCredit, finalTax: sub.finalTax, ruralTax: sub.ruralTax, total: sub.total });
}
}
return {
valid: true,
year: year,
yearLabel: y.label,
source: y.source,
price: price,
household: household,
householdLabel: one ? '1세대 1주택 (단독명의)' : (household === 'two' ? '그 외 · 2주택 이하' : '3주택 이상'),
one: one,
threePlus: threePlus,
resident: resident,
age: age,
years: years,
liveYears: liveYears,
sharePct: sharePct,
actualPropertyTax: actualPropertyTax,
deduction: deduction,
threshold: threshold,
belowThreshold: belowThreshold,
ratioPct: ratioPct,
base: base,
grossTax: grossTax,
propRatioPct: propRatioPct,
propTaxWhole: propTaxWhole,
propTaxPart: propTaxPart,
propertyCredit: propertyCredit,
afterProperty: afterProperty,
ageRatePct: ageRatePct,
holdRatePct: holdRatePct,
liveRatePct: liveRatePct,
periodRatePct: periodRatePct,
creditRatePct: creditRatePct,
creditLimit: creditLimit,
taxCredit: taxCredit,
finalTax: finalTax,
ruralTax: ruralTax,
total: total,
verdictKey: verdictKey,
verdictLabel: verdictLabel,
priceTable: table,
warnings: warnings
};
}
Calc.PROPERTY_TAX = PROPERTY_TAX;
Calc.propertyTaxRatioPct = propertyTaxRatioPct;
Calc.propertyTaxCalc = propertyTaxCalc;
Calc.JONGBU_TAX = JONGBU_TAX;
Calc.jongbuBracketTax = jongbuBracketTax;
Calc.jongbuTaxCalc = jongbuTaxCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
