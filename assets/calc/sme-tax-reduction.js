/* 머니랩 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, floorTo = S.floorTo, won = S.won, comma = S.comma, INCOME_TAX_BRACKETS = S.INCOME_TAX_BRACKETS, earnedIncomeDeduction = S.earnedIncomeDeduction;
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
var PAYROLL = {
year: 2026,
pension: {
totalRate: 0.095,        // 2026년 9.5% (2027년 10% 예정)
employeeRate: 0.0475,
minBase: 410000,         // 2026.7.1.~2027.6.30.
maxBase: 6590000
},
health: {
totalRate: 0.0719,
employeeRate: 0.03595,
minPremium: 10080,       // 본인 부담 하한
maxPremium: 4591740      // 본인 부담 상한
},
ltc: {
rate: 0.009448,
ratioOfHealth: 0.1314
},
employment: {
totalRate: 0.018,
employeeRate: 0.009
},
nonTaxableMealMonthly: 200000,
basicDeductionPerPerson: 1500000,
standardTaxCredit: 130000,
maxDependents: 11
};
function wageTaxCreditLimit(gross) {
var g = Math.max(0, toNum(gross, 0));
if (g <= 33000000) return 740000;
if (g <= 70000000) return Math.max(660000, 740000 - (g - 33000000) * 0.008);
if (g <= 120000000) return Math.max(500000, 660000 - (g - 70000000) * 0.5);
return Math.max(200000, 500000 - (g - 120000000) * 0.5);
}
function wageTaxCredit(calculatedTax, gross) {
var tax = Math.max(0, toNum(calculatedTax, 0));
var credit = tax <= 1300000 ? tax * 0.55 : 715000 + (tax - 1300000) * 0.3;
var limit = wageTaxCreditLimit(gross);
return won(Math.min(credit, limit, tax));
}
function pensionBase(monthlyPay) {
var m = Math.max(0, toNum(monthlyPay, 0));
var base = floorTo(m, 1000);
if (base < PAYROLL.pension.minBase) base = PAYROLL.pension.minBase;
if (base > PAYROLL.pension.maxBase) base = PAYROLL.pension.maxBase;
return won(base);
}
var SME_TAX = {
annualLimit: 2000000,
militaryCapMonths: 72,
youthMinAge: 15,
youthMaxAge: 34,
seniorMinAge: 60,
missedMaxYears: 5,
types: {
youth: { key: 'youth', label: '청년', longLabel: '청년 (만 15~34세)', ratePct: 90, years: 5 },
senior: { key: 'senior', label: '60세 이상', longLabel: '60세 이상', ratePct: 70, years: 3 },
disabled: { key: 'disabled', label: '장애인 등', longLabel: '장애인 등', ratePct: 70, years: 3 },
career: { key: 'career', label: '경력단절 근로자', longLabel: '경력단절 근로자', ratePct: 70, years: 3 }
}
};
function smeTypeOf(key) {
return SME_TAX.types[key] || SME_TAX.types.youth;
}
function smeReductionFor(calculatedTax, gross, ratePct, years) {
var rawAnnual = calculatedTax * ratePct / 100;
var rawAnnualWon = Math.floor(rawAnnual);
var annualReduction = calculatedTax > 0 ? Math.min(rawAnnualWon, SME_TAX.annualLimit, calculatedTax) : 0;
var capped = calculatedTax > 0 && rawAnnual > SME_TAX.annualLimit;
var wageCreditBefore = calculatedTax > 0 ? wageTaxCredit(calculatedTax, gross) : 0;
var remainingRatio = calculatedTax > 0 ? (calculatedTax - annualReduction) / calculatedTax : 0;
var wageCreditAfter = calculatedTax > 0 ? Math.floor(wageCreditBefore * remainingRatio + 1e-9) : 0;
var creditLoss = wageCreditBefore - wageCreditAfter;
var netIncomeReduction = Math.max(0, annualReduction - creditLoss);
var localReduction = Math.floor(netIncomeReduction * 0.1);
var annualNetSaving = netIncomeReduction + localReduction;
return {
ratePct: ratePct,
years: years,
rawAnnual: rawAnnualWon,
annualReduction: annualReduction,
capped: capped,
totalReduction: annualReduction * years,
wageCreditBefore: wageCreditBefore,
wageCreditAfter: wageCreditAfter,
wageCreditLost: creditLoss,
netIncomeReduction: netIncomeReduction,
localReduction: localReduction,
annualNetSaving: annualNetSaving,
totalNetSaving: annualNetSaving * years
};
}
function smeTaxReductionCalc(input) {
input = input || {};
var warnings = [];
var gross = won(nonNeg(input.salary));
var depsRaw = Math.round(toNum(input.dependents, 1));
var dependents = Math.max(1, Math.min(PAYROLL.maxDependents, depsRaw));
if (depsRaw !== dependents) {
warnings.push('부양가족 수(본인 포함)는 1~' + PAYROLL.maxDependents + '명 범위로 계산합니다. ' + dependents + '명을 적용했습니다.');
}
var typeKey = String(input.typeKey || 'youth');
if (!SME_TAX.types[typeKey]) typeKey = 'youth';
var type = smeTypeOf(typeKey);
var ageRaw = nonNeg(input.age);
var milRaw = Math.max(0, Math.round(toNum(input.militaryMonths, 0)));
var milCountable = (input.militaryCountable === undefined) ? true : !!input.militaryCountable;
var milCapped = milCountable && milRaw > SME_TAX.militaryCapMonths;
var milDeduct = milCountable ? Math.min(milRaw, SME_TAX.militaryCapMonths) : 0;
var ageMonths = Math.round(ageRaw * 12);
var adjustedMonths = Math.max(0, ageMonths - milDeduct);
var adjustedYears = Math.floor(adjustedMonths / 12);
var adjustedRemMonths = adjustedMonths % 12;
var youthEligible = adjustedMonths >= SME_TAX.youthMinAge * 12 && adjustedMonths < (SME_TAX.youthMaxAge + 1) * 12;
var seniorEligible = ageRaw >= SME_TAX.seniorMinAge;
var typeEligible;
if (typeKey === 'youth') typeEligible = youthEligible;
else if (typeKey === 'senior') typeEligible = seniorEligible;
else typeEligible = true; /* 장애인·경력단절은 유형 선택 시 요건 충족으로 보고, 확인 안내를 출력 */
var earnedDeduction = gross > 0 ? earnedIncomeDeduction(gross) : 0;
var earnedIncome = Math.max(0, gross - earnedDeduction);
var basicDeduction = gross > 0 ? Math.min(earnedIncome, dependents * PAYROLL.basicDeductionPerPerson) : 0;
var pensionAnnual = 0, healthAnnual = 0, ltcAnnual = 0, employmentAnnual = 0, insuranceDeduction = 0;
if (gross > 0) {
var monthlyGross = gross / 12;
var pBase = pensionBase(monthlyGross);
var pensionMonthly = floorTo(pBase * PAYROLL.pension.employeeRate, 10);
var healthMonthly = floorTo(monthlyGross * PAYROLL.health.employeeRate, 10);
if (healthMonthly > PAYROLL.health.maxPremium) healthMonthly = PAYROLL.health.maxPremium;
if (healthMonthly < PAYROLL.health.minPremium) healthMonthly = PAYROLL.health.minPremium;
var ltcMonthly = floorTo(healthMonthly * PAYROLL.ltc.ratioOfHealth, 10);
var empMonthly = floorTo(monthlyGross * PAYROLL.employment.employeeRate, 10);
pensionAnnual = pensionMonthly * 12;
healthAnnual = healthMonthly * 12;
ltcAnnual = ltcMonthly * 12;
employmentAnnual = empMonthly * 12;
insuranceDeduction = pensionAnnual + healthAnnual + ltcAnnual + employmentAnnual;
if (basicDeduction + insuranceDeduction > earnedIncome) {
insuranceDeduction = Math.max(0, earnedIncome - basicDeduction);
}
}
var taxBase = Math.max(0, earnedIncome - basicDeduction - insuranceDeduction);
var bracket = incomeTaxOf(taxBase);
var calculatedTax = gross > 0 ? bracket.tax : 0;
var eligible = gross > 0 && typeEligible;
var main = smeReductionFor(calculatedTax, gross, type.ratePct, type.years);
var annualReduction = eligible ? main.annualReduction : 0;
var totalReduction = eligible ? main.totalReduction : 0;
var netIncomeReduction = eligible ? main.netIncomeReduction : 0;
var localReduction = eligible ? main.localReduction : 0;
var annualNetSaving = eligible ? main.annualNetSaving : 0;
var totalNetSaving = eligible ? main.totalNetSaving : 0;
var wageCreditBefore = main.wageCreditBefore;
var wageCreditAfter = eligible ? main.wageCreditAfter : wageCreditBefore;
var wageCreditLost = wageCreditBefore - wageCreditAfter;
var determinedBefore = Math.max(0, calculatedTax - wageCreditBefore);
var determinedAfter = Math.max(0, calculatedTax - annualReduction - wageCreditAfter);
var youthMain = smeReductionFor(calculatedTax, gross, SME_TAX.types.youth.ratePct, SME_TAX.types.youth.years);
var otherMain = smeReductionFor(calculatedTax, gross, SME_TAX.types.senior.ratePct, SME_TAX.types.senior.years);
var typeOptions = [
{
key: 'youth',
label: '청년 (만 15~34세)',
ratePct: SME_TAX.types.youth.ratePct,
years: SME_TAX.types.youth.years,
annualReduction: youthMain.annualReduction,
totalReduction: youthMain.totalReduction,
annualNetSaving: youthMain.annualNetSaving,
totalNetSaving: youthMain.totalNetSaving,
capped: youthMain.capped,
highlighted: typeKey === 'youth'
},
{
key: 'other',
label: '60세 이상·장애인 등·경력단절',
ratePct: SME_TAX.types.senior.ratePct,
years: SME_TAX.types.senior.years,
annualReduction: otherMain.annualReduction,
totalReduction: otherMain.totalReduction,
annualNetSaving: otherMain.annualNetSaving,
totalNetSaving: otherMain.totalNetSaving,
capped: otherMain.capped,
highlighted: typeKey !== 'youth'
}
];
var missedRaw = Math.round(nonNeg(input.missedYears));
var missedMax = Math.min(type.years, SME_TAX.missedMaxYears);
var missedYears = Math.max(0, Math.min(missedMax, missedRaw));
if (missedRaw !== missedYears) {
warnings.push('놓친 연도는 감면기간과 경정청구 기한(5년) 안에서 ' + missedMax + '년까지 계산합니다. ' + missedYears + '년을 적용했습니다.');
}
var refundIncome = eligible ? netIncomeReduction * missedYears : 0;
var refundLocal = eligible ? localReduction * missedYears : 0;
var refundTotal = eligible ? annualNetSaving * missedYears : 0;
var yearly = [];
if (gross > 0 && eligible) {
for (var y = 1; y <= type.years; y++) {
yearly.push({
year: y,
calculatedTax: calculatedTax,
annualReduction: annualReduction,
capped: main.capped,
wageCreditBefore: wageCreditBefore,
wageCreditAfter: wageCreditAfter,
wageCreditLost: wageCreditLost,
netIncomeReduction: netIncomeReduction,
localReduction: localReduction,
annualNetSaving: annualNetSaving,
cumulativeNetSaving: annualNetSaving * y,
cumulativeReduction: annualReduction * y
});
}
}
var verdict, verdictKey;
if (gross <= 0) {
verdict = '입력 대기';
verdictKey = 'none';
} else if (!typeEligible) {
verdict = typeKey === 'youth' ? '청년 요건 미달' : '60세 미만 · 요건 미달';
verdictKey = 'warn';
} else if (calculatedTax <= 0) {
verdict = '산출세액 없음';
verdictKey = 'warn';
} else if (main.capped) {
verdict = type.label + ' ' + type.ratePct + '% · 200만 원 한도';
verdictKey = 'over';
} else {
verdict = type.label + ' ' + type.ratePct + '% · ' + type.years + '년 대상';
verdictKey = 'safe';
}
if (gross <= 0) {
warnings.push('총급여를 입력하면 산출세액을 추정해 연간·기간 감면 예상액을 계산합니다.');
}
if (gross > 0 && typeKey === 'youth' && !youthEligible) {
if (!milCountable && milRaw > 0) {
warnings.push('전문연구요원·산업기능요원 등 병역대체 복무기간은 청년 나이에서 차감하지 않습니다. 계약일 만 ' + ageRaw + '세로 청년 요건(만 15~34세)에 해당하지 않습니다.');
} else if (adjustedMonths < SME_TAX.youthMinAge * 12) {
warnings.push('병역 반영 나이 ' + adjustedYears + '세로 청년 최소 연령(만 15세)에 해당하지 않습니다.');
} else {
warnings.push('병역 반영 나이 ' + adjustedYears + '세' + (adjustedRemMonths > 0 ? ' ' + adjustedRemMonths + '개월' : '') + '로 청년 요건(만 15~34세)에 해당하지 않습니다.' + (milCapped ? ' 병역 복무기간은 최대 6년(72개월)까지만 차감합니다.' : ''));
}
}
if (gross > 0 && typeKey === 'senior' && !seniorEligible) {
warnings.push('근로계약 체결일 현재 만 60세 이상이어야 60세 이상 감면 대상입니다. 입력 나이 만 ' + ageRaw + '세.');
}
if (gross > 0 && eligible && calculatedTax <= 0) {
warnings.push('산출세액이 0원이면 감면할 세금이 없어 감면액도 0원입니다.');
}
if (gross > 0 && eligible && main.capped) {
warnings.push('연간 감면 한도 200만 원에 걸렸습니다. 산출세액의 ' + type.ratePct + '%는 ' + comma(main.rawAnnual) + '원이지만 200만 원까지만 감면됩니다.');
}
if (gross > 0 && eligible && main.wageCreditLost > 0) {
warnings.push('감면을 적용하면 근로소득세액공제가 공제액 × (1 − 감면세액 ÷ 산출세액)로 다시 계산되어 ' + comma(main.wageCreditLost) + '원 줄어듭니다. 그래서 실제 결정세액 감소는 감면세액보다 작습니다.');
}
if (gross > 0 && eligible && milCapped && typeKey === 'youth') {
warnings.push('병역 복무기간은 최대 6년(72개월)까지만 나이에서 차감했습니다.');
}
if (gross > 0 && typeKey === 'disabled') {
warnings.push('장애인은 장애인복지법상 장애인, 국가유공 상이자, 5·18민주화운동부상자, 고엽제후유의증 장애등급 판정자 등이 해당합니다.');
}
if (gross > 0 && typeKey === 'career') {
warnings.push('경력단절 근로자는 같은 기업에서 1년 이상 근무 후 결혼·임신·출산·육아·자녀교육·가족돌봄으로 퇴직하고, 퇴직일부터 2년 이상 15년 미만 지난 뒤 동종업종 중소기업에 취업한 사람입니다(2025.3.14. 이후 남성도 포함).');
}
return {
valid: gross > 0,
salary: gross,
dependents: dependents,
typeKey: type.key,
typeLabel: type.label,
typeLongLabel: type.longLabel,
ratePct: type.ratePct,
years: type.years,
annualLimit: SME_TAX.annualLimit,
ageInput: ageRaw,
militaryMonths: milRaw,
militaryCountable: milCountable,
militaryDeductMonths: milDeduct,
militaryCapped: milCapped,
adjustedMonths: adjustedMonths,
adjustedYears: adjustedYears,
adjustedRemMonths: adjustedRemMonths,
adjustedAgeText: adjustedYears + '세' + (adjustedRemMonths > 0 ? ' ' + adjustedRemMonths + '개월' : ''),
youthEligible: youthEligible,
seniorEligible: seniorEligible,
typeEligible: typeEligible,
eligible: eligible,
earnedDeduction: earnedDeduction,
earnedIncome: earnedIncome,
basicDeduction: basicDeduction,
pensionDeduction: pensionAnnual,
healthDeduction: healthAnnual,
ltcDeduction: ltcAnnual,
employmentDeduction: employmentAnnual,
insuranceDeduction: insuranceDeduction,
taxBase: taxBase,
taxRatePct: bracket.ratePct,
taxDeduction: bracket.deduction,
calculatedTax: calculatedTax,
rawAnnualReduction: eligible ? main.rawAnnual : 0,
annualReduction: annualReduction,
capped: eligible && main.capped,
totalReduction: totalReduction,
wageCreditBefore: wageCreditBefore,
wageCreditAfter: wageCreditAfter,
wageCreditLost: wageCreditLost,
determinedBefore: determinedBefore,
determinedAfter: determinedAfter,
netIncomeReduction: netIncomeReduction,
localReduction: localReduction,
annualNetSaving: annualNetSaving,
totalNetSaving: totalNetSaving,
missedYears: missedYears,
refundIncome: refundIncome,
refundLocal: refundLocal,
refundTotal: refundTotal,
yearly: yearly,
typeOptions: typeOptions,
verdict: verdict,
verdictKey: verdictKey,
warnings: warnings
};
}
Calc.incomeTaxOf = incomeTaxOf;
Calc.PAYROLL = PAYROLL;
Calc.wageTaxCredit = wageTaxCredit;
Calc.wageTaxCreditLimit = wageTaxCreditLimit;
Calc.pensionBase = pensionBase;
Calc.SME_TAX = SME_TAX;
Calc.smeTypeOf = smeTypeOf;
Calc.smeReductionFor = smeReductionFor;
Calc.smeTaxReductionCalc = smeTaxReductionCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
