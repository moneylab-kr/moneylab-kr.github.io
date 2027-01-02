/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, floorTo = S.floorTo, won = S.won, comma = S.comma, incomeTaxBracketOf = S.incomeTaxBracketOf, earnedIncomeDeduction = S.earnedIncomeDeduction, pensionBase = S.pensionBase;
var WITHHOLDING_RATES = {
r33: { key: 'r33', incomeRate: 0.03, label: '3.3%', period: '2026년 12월 31일까지 지급분' },
r22: { key: 'r22', incomeRate: 0.02, label: '2.2%', period: '2027년 1월 1일 이후 지급분' }
};
function withholdingOf(gross, rateKey) {
var g = Math.max(0, toNum(gross, 0));
var rate = (WITHHOLDING_RATES[rateKey] || WITHHOLDING_RATES.r33).incomeRate;
var incomeTax = floorTo(g * rate, 10);       // 10원 미만 절사
var localTax = floorTo(incomeTax * 0.1, 10); // 10원 미만 절사
var total = incomeTax + localTax;
return {
gross: won(g),
rateKey: (WITHHOLDING_RATES[rateKey] ? rateKey : 'r33'),
incomeRatePct: rate * 100,
incomeTax: won(incomeTax),
localTax: won(localTax),
totalTax: won(total),
net: won(g - total),
effectiveRatePct: g > 0 ? (total / g) * 100 : 0
};
}
var CAR_ACQ = {
year: 2026,
vatDivisor: 1.1,             // 신차 과세표준 = 판매가(부가세 포함) ÷ 1.1
types: {
ice:      { key: 'ice',      label: '비영업용 승용 (내연기관)', ratePct: 7, passenger: true },
ev:       { key: 'ev',       label: '전기차 (비영업용 승용)', ratePct: 7, passenger: true },
hydrogen: { key: 'hydrogen', label: '수소전기차 (비영업용 승용)', ratePct: 7, passenger: true },
compact:  { key: 'compact',  label: '경차 (1,000cc 미만·비영업용 승용)', ratePct: 4, passenger: true },
van:      { key: 'van',      label: '비영업용 승합·화물', ratePct: 5, passenger: false },
business: { key: 'business', label: '영업용 자동차', ratePct: 4, passenger: false }
},
compactLimit: 750000,
compactUntilYear: 2027,
evLimits: { 2026: 1400000, 2027: 900000, 2028: 700000, 2029: 700000 },
evUntilYear: 2029,
hydrogenLimit: 1400000,
hydrogenUntilYear: 2027,
multiChild3Limit: 1400000,
multiChild2Limit: 700000,
multiChildUntilYear: 2027,
bondDiscountDefaultPct: 6    // 시세에 따라 매일 달라지는 예시값
};
var EITC = {
year: 2026,
incomeYear: 2025,
households: [
{ key: 'single', label: '단독가구', incomeLimit: 22000000, max: 1650000, rampEnd: 4000000, flatEnd: 9000000 },
{ key: 'singleEarner', label: '홑벌이가구', incomeLimit: 32000000, max: 2850000, rampEnd: 7000000, flatEnd: 14000000 },
{ key: 'dualEarner', label: '맞벌이가구', incomeLimit: 44000000, max: 3300000, rampEnd: 8000000, flatEnd: 17000000 }
],
child: {
incomeLimit: 70000000,
maxPerChild: 1000000,
minPerChild: 500000,
taperUnit: 50,
flatEnd: { singleEarner: 21000000, dualEarner: 25000000 },
taperDenom: { singleEarner: 4900, dualEarner: 4500 }
},
property: { limit: 240000000, cut: 170000000, cutRate: 0.5 },
lateRate: 0.95,
minAmount: 15000,
minRamp: 100000,
minTaper: 30000,
preview2027: {
single: { incomeLimit: 26000000, max: 1800000 },
singleEarner: { incomeLimit: 37000000, max: 3100000 },
dualEarner: { incomeLimit: 52000000, max: 3600000 }
}
};
function eitcHouseholdOf(key) {
var k = String(key == null ? '' : key);
for (var i = 0; i < EITC.households.length; i++) {
if (EITC.households[i].key === k) return EITC.households[i];
}
return EITC.households[1];
}
var FOUR_INS = {
year: 2026,
years: {
2026: {
pensionPct: 9.5, healthPct: 7.19, ltcPctOfHealth: 13.14, ltcPct: 0.9448,
unempPct: 1.8, unempPlanPct: 1.8,
pensionMin: 410000, pensionMax: 6590000,
healthMinPremium: 10080, healthMaxPremium: 4591740,
regionalMin: 20160, regionalMax: 4591740
},
2027: {
pensionPct: 10.0, healthPct: 7.19, ltcPctOfHealth: 13.90, ltcPct: 0.9994,
unempPct: 2.0, unempPlanPct: 2.0,
pensionMin: 410000, pensionMax: 6590000,
healthMinPremium: 10080, healthMaxPremium: 4591740,
regionalMin: 20160, regionalMax: 4591740
}
},
durunuri: { wageLimit: 2700000, capWage: 2300000, supportRatio: 0.8 },
sizes: [
{ key: 'under150', label: '150인 미만', pct: 0.25 },
{ key: 'priority', label: '150인 이상 우선지원대상기업', pct: 0.45 },
{ key: 'mid', label: '150인 이상 1,000인 미만', pct: 0.65 },
{ key: 'large', label: '1,000인 이상·국가·지방자치단체', pct: 0.85 }
],
industries: [
{ key: 'finance', label: '금융 및 보험업', pct: 0.56 },
{ key: 'professional', label: '전문·보건·교육·여가 관련 서비스업', pct: 0.66 },
{ key: 'electronics', label: '전기기계기구·정밀기구·전자제품 제조업', pct: 0.66 },
{ key: 'realestate', label: '부동산 및 임대업', pct: 0.76 },
{ key: 'electricity', label: '전기·가스·증기·수도사업', pct: 0.76 },
{ key: 'pharma', label: '의약품·화장품·연탄·석유제품 제조업', pct: 0.76 },
{ key: 'facility', label: '시설관리 및 사업지원 서비스업', pct: 0.86 },
{ key: 'otherbiz', label: '기타의 각종사업', pct: 0.86 },
{ key: 'wholesale', label: '도소매·음식·숙박업', pct: 0.86 },
{ key: 'transportservice', label: '철도·항공·창고·운수관련서비스업', pct: 0.86 },
{ key: 'telecom', label: '통신업', pct: 0.96 },
{ key: 'publishing', label: '출판·인쇄·제본업', pct: 0.96 },
{ key: 'public', label: '국가 및 지방자치단체의 사업', pct: 0.96 },
{ key: 'metalsmelt', label: '금속제련업', pct: 1.06 },
{ key: 'textile', label: '섬유 및 섬유제품 제조업', pct: 1.16 },
{ key: 'miscmfg', label: '수제품 및 기타제품 제조업', pct: 1.26 },
{ key: 'chemical', label: '화학 및 고무제품 제조업', pct: 1.36 },
{ key: 'machinery', label: '기계기구·금속·비금속광물제품 제조업', pct: 1.36 },
{ key: 'food', label: '식료품 제조업', pct: 1.66 },
{ key: 'landtransport', label: '육상 및 수상운수업', pct: 1.86 },
{ key: 'wood', label: '목재 및 종이제품 제조업', pct: 2.06 },
{ key: 'agriculture', label: '농업', pct: 2.06 },
{ key: 'shipbuilding', label: '선박건조 및 수리업', pct: 2.46 },
{ key: 'fishery', label: '어업', pct: 2.76 },
{ key: 'mining', label: '석회석·금속·비금속·기타광업', pct: 5.76 },
{ key: 'forestry', label: '임업', pct: 5.86 },
{ key: 'coalmining', label: '석탄광업 및 채석업', pct: 18.56 }
]
};
function fourInsIndustryOf(key) {
var list = FOUR_INS.industries;
for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
return list[0];
}
function fourInsSizeOf(key) {
var list = FOUR_INS.sizes;
for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
return list[0];
}
function fourInsuranceCalc(input) {
input = input || {};
var year = (input.year === 2027 || String(input.year) === '2027') ? 2027 : 2026;
var cfg = FOUR_INS.years[year];
var basis = input.basis === 'annual' ? 'annual' : 'monthly';
var rawAmount = nonNeg(input.amount);
var annualIncome = basis === 'annual' ? rawAmount : rawAmount * 12;
var monthlyIncome = annualIncome / 12;
var nonTaxable = Math.min(nonNeg(input.nonTaxable), monthlyIncome);
var monthlyBase = monthlyIncome > 0 ? won(monthlyIncome - nonTaxable) : 0;   // 직장인 보수월액(비과세 제외)
var dependents = Math.floor(Math.max(0, toNum(input.dependents, 0)));
var industry = fourInsIndustryOf(input.industry);
var size = fourInsSizeOf(input.size);
var unempPct = cfg.unempPct;
var unempEmployeePct = unempPct / 2;
var stabPct = size.pct;
var accidentPct = industry.pct;
var pensionBase = 0;
if (monthlyBase > 0) {
pensionBase = floorTo(monthlyBase, 1000);
if (pensionBase < cfg.pensionMin) pensionBase = cfg.pensionMin;
if (pensionBase > cfg.pensionMax) pensionBase = cfg.pensionMax;
}
var ePension = monthlyBase > 0 ? floorTo(pensionBase * cfg.pensionPct / 100 / 2, 10) : 0;
var eHealth = monthlyBase > 0 ? floorTo(monthlyBase * cfg.healthPct / 100 / 2, 10) : 0;
if (eHealth > cfg.healthMaxPremium) eHealth = cfg.healthMaxPremium;
if (monthlyBase > 0 && eHealth < cfg.healthMinPremium) eHealth = cfg.healthMinPremium;
var eLtc = eHealth > 0 ? floorTo(eHealth * cfg.ltcPctOfHealth / 100, 10) : 0;
var eEmp = monthlyBase > 0 ? floorTo(monthlyBase * unempEmployeePct / 100, 10) : 0;
var rPension = ePension;             // 사업주 국민연금 4.75% / 5.0% — 근로자와 같은 금액
var rHealth = eHealth;
var rLtc = eLtc;
var rEmpBase = monthlyBase > 0 ? floorTo(monthlyBase * unempPct / 100 / 2, 10) : 0;
var rStab = monthlyBase > 0 ? floorTo(monthlyBase * stabPct / 100, 10) : 0;
var rAccident = monthlyBase > 0 ? floorTo(monthlyBase * accidentPct / 100, 10) : 0;
var durunuriRequested = !!input.durunuri;
var durunuriApplied = durunuriRequested && monthlyBase > 0 && monthlyBase < FOUR_INS.durunuri.wageLimit;
var support = { base: 0, employeePension: 0, employeeEmp: 0, employerPension: 0, employerEmp: 0, employee: 0, employer: 0 };
if (durunuriApplied) {
var sBase = Math.min(monthlyBase, FOUR_INS.durunuri.capWage);
var ratio = FOUR_INS.durunuri.supportRatio;
support.base = sBase;
support.employeePension = floorTo(floorTo(sBase * cfg.pensionPct / 100 / 2, 10) * ratio, 10);
support.employeeEmp = floorTo(floorTo(sBase * unempEmployeePct / 100, 10) * ratio, 10);
support.employerPension = support.employeePension;
support.employerEmp = floorTo(floorTo(sBase * (unempPct / 2 + stabPct) / 100, 10) * ratio, 10);
support.employee = support.employeePension + support.employeeEmp;
support.employer = support.employerPension + support.employerEmp;
}
var employeePension = ePension - support.employeePension;
var employeeEmp = eEmp - support.employeeEmp;
var employeeTotal = employeePension + eHealth + eLtc + employeeEmp;
var employerPension = rPension - support.employerPension;
var employerEmp = rEmpBase + rStab - support.employerEmp;
var employerTotal = employerPension + rHealth + rLtc + employerEmp + rAccident;
var combinedTotal = employeeTotal + employerTotal;
var regPensionBase = 0;
if (monthlyIncome > 0) {
regPensionBase = floorTo(monthlyIncome, 1000);
if (regPensionBase < cfg.pensionMin) regPensionBase = cfg.pensionMin;
if (regPensionBase > cfg.pensionMax) regPensionBase = cfg.pensionMax;
}
var regPension = monthlyIncome > 0 ? floorTo(regPensionBase * cfg.pensionPct / 100, 10) : 0;
var regHealth = monthlyIncome > 0 ? floorTo(monthlyIncome * cfg.healthPct / 100, 10) : 0;
if (monthlyIncome > 0 && regHealth < cfg.regionalMin) regHealth = cfg.regionalMin;
if (regHealth > cfg.regionalMax) regHealth = cfg.regionalMax;
var regLtc = regHealth > 0 ? floorTo(regHealth * cfg.ltcPctOfHealth / 100, 10) : 0;
var regTotal = regPension + regHealth + regLtc;
var hasEmployees = !!input.hasEmployees;
var soleRep = { pension: regPension, health: regHealth, ltc: regLtc, total: regTotal };
var soleStaffEmployer = { pension: 0, health: 0, ltc: 0, employment: 0, stab: 0, accident: 0, total: 0 };
var soleTotal = regTotal;
if (hasEmployees && monthlyBase > 0) {
var repPension = floorTo(pensionBase * cfg.pensionPct / 100, 10);
var repHealth = floorTo(monthlyBase * cfg.healthPct / 100, 10);
if (repHealth > cfg.regionalMax) repHealth = cfg.regionalMax;
if (repHealth < cfg.healthMinPremium) repHealth = cfg.healthMinPremium;
var repLtc = floorTo(repHealth * cfg.ltcPctOfHealth / 100, 10);
soleRep = { pension: repPension, health: repHealth, ltc: repLtc, total: repPension + repHealth + repLtc };
soleStaffEmployer = {
pension: employerPension, health: rHealth, ltc: rLtc,
employment: rEmpBase, stab: rStab, accident: rAccident, total: employerTotal
};
soleTotal = soleRep.total + soleStaffEmployer.total;
}
var options = [
{
key: 'employee', label: '직장인 · 근로자 부담', monthly: employeeTotal, annual: employeeTotal * 12,
items: { pension: ePension, health: eHealth, ltc: eLtc, employment: eEmp, stab: 0, accident: 0, support: -support.employee }
},
{
key: 'employer', label: '직장인 · 사업주 부담', monthly: employerTotal, annual: employerTotal * 12,
items: { pension: rPension, health: rHealth, ltc: rLtc, employment: rEmpBase, stab: rStab, accident: rAccident, support: -support.employer }
},
{
key: 'combined', label: '직장인 · 회사 포함 총액', monthly: combinedTotal, annual: combinedTotal * 12,
items: {
pension: ePension + rPension, health: eHealth + rHealth, ltc: eLtc + rLtc,
employment: eEmp + rEmpBase, stab: rStab, accident: rAccident,
support: -(support.employee + support.employer)
}
},
{
key: 'regional', label: '지역가입자 (프리랜서)', monthly: regTotal, annual: regTotal * 12,
items: { pension: regPension, health: regHealth, ltc: regLtc, employment: 0, stab: 0, accident: 0, support: 0 }
},
{
key: 'sole', label: '개인사업자' + (hasEmployees ? ' (직원 1명)' : ' (직원 없음)'), monthly: soleTotal, annual: soleTotal * 12,
items: hasEmployees ? {
pension: soleRep.pension + rPension, health: soleRep.health + rHealth,
ltc: soleRep.ltc + rLtc, employment: rEmpBase,
stab: rStab, accident: rAccident, support: -support.employer
} : { pension: regPension, health: regHealth, ltc: regLtc, employment: 0, stab: 0, accident: 0, support: 0 }
}
];
var valid = monthlyIncome > 0;
var warnings = [];
if (!valid) {
warnings.push('월 보수액(또는 연간 사업소득)을 입력하면 4대보험료를 비교합니다.');
}
if (durunuriRequested && !durunuriApplied && monthlyBase >= FOUR_INS.durunuri.wageLimit) {
warnings.push('두루누리는 월평균보수 270만 원 미만 근로자만 대상입니다. 현재 보수월액 ' + comma(monthlyBase) + '원으로는 지원 대상이 아닙니다.');
}
if (durunuriApplied) {
warnings.push('두루누리 지원은 10인 미만 사업장의 월평균보수 270만 원 미만 신규가입자(지원 신청일 직전 1년간 국민연금·고용보험 가입 이력 없음)와 그 사업주가 대상입니다. 지원 기간은 최대 36개월이고, 지원금은 보수 230만 원 기준으로 상한이 걸립니다.');
}
if (basis === 'annual') {
warnings.push('연간 사업소득 기준으로 계산했습니다. 직장인 비교 열에는 같은 연소득의 월평균에서 비과세액을 뺀 보수월액을 적용했습니다.');
}
warnings.push('지역가입자·직원 없는 개인사업자 건강보험은 소득분만 반영했습니다. 주택·토지·전월세 보증금 등 재산에 따른 재산보험료는 빠져 있습니다.');
if (year === 2027) {
warnings.push('2027년은 국민연금 10%, 고용보험 실업급여 2.0%(근로자·사업주 각 1.0%)를 반영했습니다. 고용보험 2.0%는 고용보험 및 산업재해보상보험의 보험료징수 등에 관한 법률 시행령 제12조제1항제2호(대통령령 제37053호, 2026-12-31 공포 · 2027-01-01 시행)로 확정된 요율입니다. 장기요양 13.90%(소득 대비 0.9994%)는 노인장기요양보험법 시행령 제4조(대통령령 제37003호, 2026-12-29 공포 · 2027-01-01 시행)로 확정된 요율이고, 건강보험은 7.19% 동결입니다. 산재보험 2027년 업종별 요율은 아직 고시 전이라 2026년 요율을 적용했습니다.');
warnings.push('국민연금 기준소득월액 상·하한(41만~659만 원)은 2027년 6월 30일까지 적용됩니다. 2027년 7월 이후 상·하한은 아직 고시되지 않았습니다.');
}
warnings.push('직장인은 비과세 식대·차량유지비를 뺀 보수월액 기준입니다. 직장가입자의 보수 외 소득(연 2,000만 원 초과) 보험료와 연말정산은 반영하지 않았습니다.');
return {
valid: valid,
year: year,
basis: basis,
monthlyIncome: monthlyIncome,
annualIncome: annualIncome,
nonTaxable: nonTaxable,
monthlyBase: monthlyBase,
dependents: dependents,
pensionBase: pensionBase,
industryKey: industry.key,
industryLabel: industry.label,
accidentPct: accidentPct,
sizeKey: size.key,
sizeLabel: size.label,
stabPct: stabPct,
unempPct: unempPct,
rates: {
pensionPct: cfg.pensionPct, healthPct: cfg.healthPct, ltcPctOfHealth: cfg.ltcPctOfHealth,
ltcPct: cfg.ltcPct, unempPct: unempPct, stabPct: stabPct, accidentPct: accidentPct
},
durunuriRequested: durunuriRequested,
durunuriApplied: durunuriApplied,
support: support,
employee: {
pension: employeePension, health: eHealth, ltc: eLtc, employment: employeeEmp,
total: employeeTotal, annual: employeeTotal * 12, ratePct: monthlyBase > 0 ? employeeTotal / monthlyBase * 100 : 0
},
employer: {
pension: employerPension, health: rHealth, ltc: rLtc, employment: rEmpBase, stab: rStab,
accident: rAccident, total: employerTotal, annual: employerTotal * 12
},
combined: { total: combinedTotal, annual: combinedTotal * 12 },
regional: { pension: regPension, health: regHealth, ltc: regLtc, total: regTotal, annual: regTotal * 12 },
sole: {
hasEmployees: hasEmployees,
representative: soleRep,
staffEmployer: soleStaffEmployer,
total: soleTotal,
annual: soleTotal * 12
},
options: options,
warnings: warnings
};
}
var CARD_OPT = {
year: 2026,
rateOptions: [6, 15, 24, 35, 38, 42, 45],
incomeDeductionBasic: 1500000,
localTaxRatePct: 10,
strategyLabels: {
golden: '문턱까지 신용 + 나머지 체크 (추천)',
allCredit: '전부 신용카드',
allDebit: '전부 체크카드·현금영수증',
keepMix: '지금 비율 유지'
}
};
function estimatedMarginalRatePct(salary) {
var g = nonNeg(salary);
if (g <= 0) return 6;
var base = Math.max(0, g - earnedIncomeDeduction(g) - CARD_OPT.incomeDeductionBasic);
return incomeTaxBracketOf(base).rate * 100;
}
var HOUSING_BENEFIT = {
exemptLimit: 1200000000,
minHoldMonths: 24,
minLiveMonths: 24,
tempLimitYears: 3,
tempBothAdjLimitYears: 2,
tempGapYears: 1,
firstMaxPrice: 1200000000,
firstReliefNormal: 2000000,
firstReliefSmall: 3000000,
firstReliefUnder40: 3000000,
firstDeadline: '2028-12-31',
officetelRatePct: 4,
officetelEduRatePct: 0.4,
officetelRuralRatePct: 0.2,
firstEduSharePct: 20
};
var RENT_TAX_CREDIT = {
salaryLimit: 80000000,
salaryHighRateLimit: 55000000,
comprehensiveLimit: 70000000,
comprehensiveHighRateLimit: 45000000,
rateHighPct: 17,
rateLowPct: 15,
rentCap: 10000000,
nextRentCap: 14000000,
youthAgeMin: 15,
youthAgeMax: 34,
localTaxRatePct: 10,
jeonseDeductRatePct: 40,
jeonseDeductCap: 4000000
};
function rentHouseholdOf(v) {
var s = String(v == null ? 'head' : v);
if (s === 'member' || s === 'owner') return s;
return 'head';
}
function jeonseLoanDeductCalc(input) {
input = input || {};
var repay = Math.max(0, toNum(input.repay, 0));
var savings = Math.max(0, Math.min(RENT_TAX_CREDIT.jeonseDeductCap, toNum(input.savings, 0)));
var ratePct = Math.max(0, Math.min(45, toNum(input.marginalRatePct, 15)));
var raw = won(repay * RENT_TAX_CREDIT.jeonseDeductRatePct / 100);
var capRemain = Math.max(0, RENT_TAX_CREDIT.jeonseDeductCap - savings);
var deduct = Math.min(raw, capRemain);
var capped = raw > capRemain;
var income = Math.round(deduct * ratePct / 100);
var local = Math.round(income * RENT_TAX_CREDIT.localTaxRatePct / 100);
return {
repay: repay,
raw: raw,
savings: savings,
capRemain: capRemain,
deduct: won(deduct),
capped: capped,
marginalRatePct: ratePct,
income: income,
local: local,
total: income + local,
valid: repay > 0
};
}
function rentTaxCreditCalc(input) {
input = input || {};
var salary = Math.max(0, toNum(input.salary, 0));
var otherIncome = Math.max(0, toNum(input.otherIncome, 0));
var rentMonthly = Math.max(0, toNum(input.rentMonthly, 0));
var months = Math.floor(Math.max(0, Math.min(12, toNum(input.months, 12))));
var household = rentHouseholdOf(input.household);
var memberEligible = !!input.memberEligible;
var houseOk = (input.houseOk == null) ? true : !!input.houseOk;
var threeKids = !!input.threeKids;
var movedIn = (input.movedIn == null) ? true : !!input.movedIn;
var age = Math.max(0, toNum(input.age, 0));
var taxDue = Math.max(0, toNum(input.taxDue, 0));
var marginalRaw = input.marginalRate;
var marginalAuto = (marginalRaw == null || marginalRaw === '' || String(marginalRaw) === 'auto');
var marginalRatePct = marginalAuto
? (salary > 0 ? estimatedMarginalRatePct(salary) : 15)
: Math.max(0, Math.min(45, toNum(marginalRaw, 15)));
var jeonseRepay = Math.max(0, toNum(input.jeonseRepay, 0));
var jeonseSavings = Math.max(0, toNum(input.jeonseSavings, 0));
if (!(salary > 0) || !(rentMonthly > 0) || !(months > 0)) {
return {
valid: false,
reason: !(salary > 0) ? 'salary' : 'rent',
salary: salary, rentMonthly: rentMonthly, months: months,
warnings: [], verdictKey: 'none', verdictLabel: '—'
};
}
var earnedDeduction = earnedIncomeDeduction(salary);
var earnedIncome = Math.max(0, salary - earnedDeduction);
var comprehensive = earnedIncome + otherIncome;
var salaryOK = salary <= RENT_TAX_CREDIT.salaryLimit;
var compOK = comprehensive <= RENT_TAX_CREDIT.comprehensiveLimit;
var incomeOK = salaryOK && compOK;
var ratePct = 0;
if (incomeOK) {
ratePct = (salary <= RENT_TAX_CREDIT.salaryHighRateLimit && comprehensive <= RENT_TAX_CREDIT.comprehensiveHighRateLimit)
? RENT_TAX_CREDIT.rateHighPct : RENT_TAX_CREDIT.rateLowPct;
}
var householdOK = household === 'head' || (household === 'member' && memberEligible);
var houseFinal = houseOk || threeKids;
var annualRent = rentMonthly * months;
var cappedRent = Math.min(annualRent, RENT_TAX_CREDIT.rentCap);
var capApplied = annualRent > RENT_TAX_CREDIT.rentCap;
var eligible = incomeOK && householdOK && houseFinal && movedIn;
var credit = eligible ? won(cappedRent * ratePct / 100) : 0;
var appliedCredit = credit;
var taxLimited = false;
if (eligible && taxDue > 0 && credit > taxDue) {
appliedCredit = taxDue;
taxLimited = true;
}
var localSave = Math.round(appliedCredit * RENT_TAX_CREDIT.localTaxRatePct / 100);
var totalSave = appliedCredit + localSave;
var youth = age >= RENT_TAX_CREDIT.youthAgeMin && age <= RENT_TAX_CREDIT.youthAgeMax;
var nextCappedRent = Math.min(annualRent, RENT_TAX_CREDIT.nextRentCap);
var nextRatePct = youth ? RENT_TAX_CREDIT.rateHighPct : ratePct;
var nextCredit = eligible ? won(nextCappedRent * nextRatePct / 100) : 0;
var jeonse = jeonseLoanDeductCalc({ repay: jeonseRepay, savings: jeonseSavings, marginalRatePct: marginalRatePct });
var hasJeonse = jeonse.deduct > 0;
var better = 'none';
if (eligible && totalSave > 0 && hasJeonse) {
better = totalSave > jeonse.total ? 'rent' : (jeonse.total > totalSave ? 'jeonse' : 'tie');
} else if (eligible && totalSave > 0) {
better = 'rent';
} else if (hasJeonse) {
better = 'jeonse';
}
var warnings = [];
if (household === 'owner') {
warnings.push('2026년 12월 31일 기준 무주택 세대가 아니면 공제 대상이 아닙니다. 연도 중 주택을 취득하면 그해 월세 전액이 공제 대상에서 빠집니다.');
}
if (household === 'member' && !memberEligible) {
warnings.push('세대원은 세대주가 주택 관련 공제(월세 세액공제·주택임차차입금·장기주택저당·청약저축)를 받지 않는 경우에만 공제받을 수 있습니다.');
}
if (!houseFinal) {
warnings.push('공제 대상 주택은 전용면적 85㎡ 이하(수도권·도시지역 외 읍·면 100㎡) 또는 기준시가 4억 원 이하입니다. 자녀·손자녀가 3명 이상이면 100㎡ 이하까지 인정됩니다.');
}
if (!movedIn) {
warnings.push('임대차계약증서 주소지와 주민등록표 등본 주소지가 같아야 합니다(전입신고 필수).');
}
if (!salaryOK) {
warnings.push('총급여가 8,000만 원을 초과해 월세 세액공제 대상이 아닙니다.');
} else if (!compOK) {
warnings.push('종합소득금액이 7,000만 원을 초과해 대상이 아닙니다(근로 외 소득 포함).');
} else if (ratePct === RENT_TAX_CREDIT.rateLowPct) {
if (salary > RENT_TAX_CREDIT.salaryHighRateLimit) {
warnings.push('총급여가 5,500만 원을 초과해 공제율 15%가 적용됩니다.');
} else {
warnings.push('종합소득금액이 4,500만 원을 초과해 공제율 15%가 적용됩니다.');
}
}
if (capApplied) {
warnings.push('연간 월세가 1,000만 원을 넘어 초과분 ' + comma(annualRent - cappedRent) + '원은 공제 대상에서 제외했습니다(한도 연 1,000만 원).');
}
if (taxLimited) {
warnings.push('공제 전 결정세액(' + comma(taxDue) + '원)이 공제액보다 적어 실제 세액공제는 결정세액까지만 적용됩니다.');
}
var verdictKey = 'none';
var verdictLabel = '—';
if (eligible) {
verdictKey = 'safe';
verdictLabel = ratePct + '% 적용';
} else {
verdictKey = 'over';
verdictLabel = '공제 대상 아님';
}
return {
valid: true,
salary: salary,
otherIncome: otherIncome,
earnedDeduction: earnedDeduction,
earnedIncome: earnedIncome,
comprehensive: won(comprehensive),
salaryOK: salaryOK,
compOK: compOK,
incomeOK: incomeOK,
household: household,
householdOK: householdOK,
memberEligible: memberEligible,
houseOk: houseOk,
threeKids: threeKids,
houseFinal: houseFinal,
movedIn: movedIn,
eligible: eligible,
ratePct: ratePct,
rentMonthly: rentMonthly,
months: months,
annualRent: annualRent,
cappedRent: cappedRent,
capApplied: capApplied,
credit: appliedCredit,
creditFull: credit,
taxDue: taxDue,
taxLimited: taxLimited,
localSave: localSave,
totalSave: totalSave,
age: age,
youth: youth,
nextCappedRent: nextCappedRent,
nextRatePct: nextRatePct,
nextCredit: nextCredit,
marginalRatePct: marginalRatePct,
marginalAuto: marginalAuto,
jeonse: jeonse,
hasJeonse: hasJeonse,
better: better,
warnings: warnings,
verdictKey: verdictKey,
verdictLabel: verdictLabel
};
}
var PARTTIME = {
years: {
'2026': { label: '2026년', minWage: 10320, prevWage: 10030, raisePct: 2.9,
source: '고용노동부 고시 제2025-47호 (2025.8.5.)', monthlyMin: 2156880 },
'2027': { label: '2027년', minWage: 10700, prevWage: 10320, raisePct: 3.7,
source: '고용노동부 고시 제2026-60호 (2026.8.5.)', monthlyMin: 2236300 }
},
wageHistory: [
{ year: '2024년', wage: 9860, raisePct: 2.5 },
{ year: '2025년', wage: 10030, raisePct: 1.7 },
{ year: '2026년', wage: 10320, raisePct: 2.9 },
{ year: '2027년', wage: 10700, raisePct: 3.7 }
],
thresholdHours: 15,
fullHours: 40,
maxHolidayHours: 8,
maxWeeklyHours: 168,
maxWage: 1000000,
withholdingPct: 3.3,
tableHours: [14, 15, 20, 25, 30, 35, 40]
};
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
var UNEMPLOYMENT_BENEFIT = {
sourceDate: '2026-12-31',
years: {
2026: { year: 2026, minWageHourly: 10320, benefitRate: 0.6, lowerRate: 0.8, lowerDaily: 66048, upperDaily: 68100, upperBaseDaily: 113500, upperRule: 'fixed' },
2027: { year: 2027, minWageHourly: 10700, benefitRate: 0.6, lowerRate: 0.8, lowerDaily: 68480, upperDaily: 70568, upperBaseDaily: 117614, upperRule: 'wage1374' }
},
maxWage: 1000000000,
maxHours: 8,
waitDays: 7,
claimMonths: 12,
minInsuredDays: 180,
insuredWindowMonths: 18,
partTimeWindowMonths: 24,
partTimeWeeklyHours: 15,
wageGrid: [2000000, 3000000, 3360000, 3400000, 3480000, 4000000, 5000000],
hourGrid: [1, 2, 3, 4, 5, 6, 7, 8],
presets: [
{ key: 'y2027', label: '2027 이직 · 월 300만 · 8시간 · 1~3년 미만', year: 2027, senior: false, band: '1to3', hours: 8, monthlyWage: 3000000 },
{ key: 'y2026', label: '2026 이직 · 월 300만 · 8시간 · 1~3년 미만', year: 2026, senior: false, band: '1to3', hours: 8, monthlyWage: 3000000 },
{ key: 'senior', label: '50세 이상 · 10년 이상 · 월 400만', year: 2027, senior: true, band: 'ge10', hours: 8, monthlyWage: 4000000 },
{ key: 'part', label: '단시간 4시간 · 1년 미만 · 월 100만', year: 2027, senior: false, band: 'lt1', hours: 4, monthlyWage: 1000000 }
]
};
var CHILD_BENEFIT = {
asOf: '2026-12-31',
minYear: 2026,
maxYear: 2027,
maxMonth: 155,
basicMonths: 156,
careStart: 24,
careEnd: 85,
voucherExtra: 10000,
current: {
meeting: { first: 2000000, second: 3000000, third: 3000000 },
meetingUseYears: 2,
parent0: 1000000,
parent1: 500000,
daycareFee0: 584000,
daycareFee1: 515000,
parent0Center: 416000,
parent1Center: 0,
care: 100000
},
reform: {
basicBasic: 200000,
basicPriority: 300000,
homeBonus: 300000,
gift: { first: 10000000, second: 12000000, third: 15000000 },
giftPriorityBonus: 5000000,
payMonths: [0, 3, 6, 9],
startYear: 2027
},
ranks: [
{ key: 'first', label: '첫째' },
{ key: 'second', label: '둘째' },
{ key: 'third', label: '셋째 이상' }
],
regions: [
{ key: 'metro', label: '수도권', allowance: 100000, basic: 200000, priority: false },
{ key: 'nonmetro', label: '비수도권', allowance: 105000, basic: 200000, priority: false },
{ key: 'priority', label: '인구감소지역 우대', allowance: 110000, basic: 300000, priority: true },
{ key: 'special', label: '인구감소지역 특별', allowance: 120000, basic: 300000, priority: true }
],
presets: [
{ key: 'cur-first', label: '2026-12 출생 · 첫째 · 가정', rank: 'first', year: 2026, month: 12, care: 'home', careFrom: 13, region: 'metro' },
{ key: 'cur-center', label: '2026-12 출생 · 첫째 · 13개월 어린이집', rank: 'first', year: 2026, month: 12, care: 'center', careFrom: 13, region: 'metro' },
{ key: 'new-first', label: '2027-01 출생 · 첫째 · 가정', rank: 'first', year: 2027, month: 1, care: 'home', careFrom: 13, region: 'metro' },
{ key: 'new-second', label: '2027-01 출생 · 둘째 · 13개월 어린이집', rank: 'second', year: 2027, month: 1, care: 'center', careFrom: 13, region: 'metro' }
]
};
function cbRankOf(key) {
var list = CHILD_BENEFIT.ranks, i;
for (i = 0; i < list.length; i++) { if (list[i].key === key) return list[i]; }
return list[0];
}
function cbRegionOf(key) {
var list = CHILD_BENEFIT.regions, i;
for (i = 0; i < list.length; i++) { if (list[i].key === key) return list[i]; }
return list[0];
}
function cbYmAdd(y, m, add) {
var t = (y * 12 + (m - 1)) + add;
return { y: Math.floor(t / 12), m: (t % 12) + 1 };
}
function cbPad2(n) { return n < 10 ? '0' + n : String(n); }
function cbYmText(y, m) { return y + '-' + cbPad2(m); }
function cbSchoolFebMonth(birthM) {
var end = 86 - birthM;
return end > CHILD_BENEFIT.careEnd ? CHILD_BENEFIT.careEnd : end;
}
function cbCoreCalc(input) {
input = input || {};
var C = CHILD_BENEFIT, R = C.reform;
var rank = cbRankOf(input.rank);
var region = cbRegionOf(input.region);
var year = Math.round(nonNeg(input.year));
if (year < C.minYear) year = C.minYear;
if (year > C.maxYear) year = C.maxYear;
var month = Math.round(nonNeg(input.month));
if (month < 1) month = 1;
if (month > 12) month = 12;
var reform = year >= R.startYear;
var care = input.care === 'center' ? 'center' : 'home';
var careFrom = Math.round(nonNeg(input.careFrom));
if (careFrom > C.maxMonth) careFrom = C.maxMonth;
if (care === 'home') careFrom = -1;
var voucher = !!input.voucher;
var local = Math.round(nonNeg(input.local));
if (local > 100000000) local = 100000000;
var schoolEnd = cbSchoolFebMonth(month);
var months = [], i, cum = 0;
var totW = 0, totP = 0, totB = 0, totN = 0, totC = 0;
var y1 = 0, y2 = 0, mid = 0, late = 0, careMonths = 0, centerMonths = 0;
for (i = 0; i <= C.maxMonth; i++) {
var inCenter = care === 'center' && i >= careFrom;
var welcome = 0, parent = 0, basic = 0, bonus = 0, careAllow = 0;
var careOk = i >= C.careStart && i <= schoolEnd && !inCenter;
if (!reform) {
if (i === 0) welcome = C.current.meeting[rank.key];
if (i <= 11) parent = inCenter ? C.current.parent0Center : C.current.parent0;
else if (i <= 23) parent = inCenter ? C.current.parent1Center : C.current.parent1;
if (careOk) careAllow = C.current.care;
basic = region.allowance + ((voucher && region.priority) ? C.voucherExtra : 0);
} else {
if (R.payMonths.indexOf(i) >= 0) welcome = (R.gift[rank.key] + (region.priority ? R.giftPriorityBonus : 0)) / R.payMonths.length;
if (i <= 23 && !inCenter) bonus = R.homeBonus;
if (careOk) careAllow = C.current.care;
basic = region.basic;
}
welcome = Math.round(welcome); parent = Math.round(parent); basic = Math.round(basic);
bonus = Math.round(bonus); careAllow = Math.round(careAllow);
var total = welcome + parent + basic + bonus + careAllow;
cum += total;
var ym = cbYmAdd(year, month, i);
var age = Math.floor(i / 12);
months.push({
m: i, y: ym.y, mo: ym.m, ym: cbYmText(ym.y, ym.m), age: age, inCenter: inCenter,
welcome: welcome, parent: parent, basic: basic, bonus: bonus, care: careAllow,
total: total, cumulative: cum
});
totW += welcome; totP += parent; totB += basic; totN += bonus; totC += careAllow;
if (i <= 11) y1 += total;
else if (i <= 23) y2 += total;
else if (i <= C.careEnd) mid += total;
else late += total;
if (careAllow > 0) careMonths += 1;
if (inCenter) centerMonths += 1;
}
var grandTotal = cum;
var yearTable = [], a, s, e, row;
for (a = 0; a <= 12; a++) {
s = a * 12; e = Math.min(s + 11, C.maxMonth);
row = {
age: a, fromYm: months[s].ym, toYm: months[e].ym, welcome: 0, parent: 0, basic: 0,
bonus: 0, care: 0, total: 0, cumulative: months[e].cumulative
};
for (i = s; i <= e; i++) {
row.welcome += months[i].welcome; row.parent += months[i].parent; row.basic += months[i].basic;
row.bonus += months[i].bonus; row.care += months[i].care; row.total += months[i].total;
}
yearTable.push(row);
}
var warnings = [];
if (reform) {
warnings.push('2027년 1월 1일 이후 출생아는 2027년 양육지원급여 개편안(아동기본수당·아이맞이지원금) 대상입니다. 2027년 예산은 2026-12-02 국회 의결로 통과됐지만 근거 법안인 아동수당법 개정안(대안 2224172)은 2026-12-21 법제사법위원회를 통과한 뒤 2026-12-29·12-31 본회의에 상정되지 못해 2026-12-31 22시 기준 본회의 의결 대기(국회 계류) 중입니다. 법안 통과·공포 전까지는 확정된 제도가 아니며, 통과되면 상반기(1~6월) 출생아는 종전 급여를 먼저 받고 2027-07 이후 차액을 정산받습니다.');
if (month <= 6) warnings.push('2027년 1~6월 출생아는 출생 월부터 2027년 6월까지 종전 아동수당·부모급여·첫만남이용권을 먼저 받고, 2027년 7월 이후 개편 급여에서 이미 받은 금액을 뺀 차액을 일괄 정산받습니다. 이 계산기의 누적액은 개편안 기준 총액입니다.');
if (region.priority) warnings.push('우대지역 명단은 행정안전부 지방우대지수 등을 기준으로 추후 시행령·고시로 정해지며 아직 확정되지 않았습니다. 여기서는 인구감소지역(우대·특별)을 우대지역으로 가정했습니다.');
if (voucher) warnings.push('2027 개편안의 아동기본수당은 절반을 지역사랑상품권 등으로 지급하는 구조라, 인구감소지역 지역사랑상품권 추가 1만 원은 적용하지 않았습니다.');
} else {
warnings.push('2026년 12월 31일 이전 출생아는 종전 제도(첫만남이용권·부모급여·아동수당)가 그대로 적용됩니다. 아동수당은 2027년 10세 미만 → 2030년 13세 미만까지 매년 1세씩 확대되므로 이 아이는 0~155개월(13세 생일 도래 달의 전달까지) 받습니다.');
if (voucher && !region.priority) warnings.push('지역사랑상품권 추가 1만 원은 인구감소지역(우대·특별)에서만 적용됩니다. 지금 선택한 지역에는 반영하지 않았습니다.');
if (voucher && region.priority) warnings.push('인구감소지역 지역사랑상품권 추가 1만 원(월)은 지자체 조례에 따라 상품권 지급을 시행하는 경우에 적용됩니다(2026년 4월 지급분부터 반영).');
if (region.priority) warnings.push('인구감소지역 우대·특별 구분과 지역 추가지원(월 1만·2만 원)은 2026년 3월 아동수당법 개정에 따라 2026년 4월 지급분부터 반영됐습니다.');
}
if (care === 'center') {
warnings.push('어린이집 이용 기간에는 부모급여 차액(만 0세 월 41만 6,000원·만 1세 0원)만 현금으로 지급하고, 영유아보육료(만 0세 월 58만 4,000원·만 1세 월 51만 5,000원)는 어린이집에 직접 지원되므로 위 누적액에는 현금 수령액만 잡힙니다. 이용 기간에는 가정양육수당도 받을 수 없습니다.');
if (reform) warnings.push('2027 개편안의 가정보육 가산금(월 30만 원)은 어린이집 등을 이용하지 않고 가정에서 보육하는 0~1세 아동에게만 지급됩니다.');
if (careFrom === 0) warnings.push('어린이집·유치원 이용 시작이 0개월이면 부모급여 차액 외에 가정양육수당·가정보육 가산금은 전부 빠집니다.');
}
if (local > 0) warnings.push('지자체 출산축하금 ' + comma(local) + '원은 직접 입력한 참고값이며 중앙정부 지원금 합계와 따로 표시합니다. 지자체마다 금액·지급 방식·거주 요건이 다르니 해당 지자체 안내를 확인하세요.');
var verdictKey = reform ? 'warn' : 'safe';
var verdictLabel = reform ? '2027 개편안 · 의결 대기' : '현행 제도 확정';
return {
valid: true, asOf: C.asOf, reform: reform, regime: reform ? 'reform' : 'current',
regimeLabel: reform ? '2027 개편안 (예산 통과·본회의 의결 대기)' : '현행 제도 (확정)',
year: year, month: month, birthLabel: cbYmText(year, month),
rank: rank.key, rankLabel: rank.label, region: region.key, regionLabel: region.label,
care: care, careFrom: care === 'center' ? careFrom : -1, voucher: voucher, local: local,
schoolEnd: schoolEnd,
months: months, yearTable: yearTable,
totalWelcome: totW, totalParent: totP, totalBasic: totB, totalBonus: totN, totalCare: totC,
grandTotal: grandTotal, grandWithLocal: grandTotal + local,
firstYear: y1, secondYear: y2, midYears: mid, lateYears: late,
careMonths: careMonths, centerMonths: centerMonths, basicMonths: C.basicMonths,
parentLabel: reform ? '아동기본수당 (0~155개월)' : '부모급여 (0~23개월)',
basicLabel: reform ? '아동기본수당' : '아동수당',
welcomeLabel: reform ? '아이맞이지원금' : '첫만남이용권',
verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings
};
}
function childBenefitCalc(input) {
var r = cbCoreCalc(input);
var C = CHILD_BENEFIT, i, p, pr;
var base = { rank: r.rank, year: r.year, month: r.month, care: r.care, careFrom: r.careFrom, region: r.region, voucher: r.voucher, local: 0 };
var presetTable = [];
for (i = 0; i < C.presets.length; i++) {
p = C.presets[i];
pr = cbCoreCalc({ rank: p.rank, year: p.year, month: p.month, care: p.care, careFrom: p.careFrom, region: p.region, voucher: false, local: 0 });
presetTable.push({
key: p.key, label: p.label, regime: pr.regime, birthLabel: pr.birthLabel, rankLabel: pr.rankLabel,
care: pr.care, careFrom: pr.careFrom, welcome: pr.totalWelcome,
income: pr.totalParent + pr.totalBasic + pr.totalBonus, careAllow: pr.totalCare, total: pr.grandTotal
});
}
var rankTable = [], firstTotal = null;
for (i = 0; i < C.ranks.length; i++) {
p = C.ranks[i];
var q = { rank: p.key, year: base.year, month: base.month, care: base.care, careFrom: base.careFrom, region: base.region, voucher: base.voucher, local: 0 };
pr = cbCoreCalc(q);
if (firstTotal === null) firstTotal = pr.grandTotal;
rankTable.push({
key: p.key, label: p.label, welcome: pr.totalWelcome, total: pr.grandTotal,
diff: pr.grandTotal - firstTotal, isCurrent: p.key === r.rank
});
}
var cur = cbCoreCalc({ rank: base.rank, year: 2026, month: 12, care: base.care, careFrom: base.careFrom, region: base.region, voucher: base.voucher, local: 0 });
var ref = cbCoreCalc({ rank: base.rank, year: 2027, month: 1, care: base.care, careFrom: base.careFrom, region: base.region, voucher: base.voucher, local: 0 });
var regimeTable = [
{ key: 'current', label: '2026-12 이전 출생 (현행)', regime: 'current', welcome: cur.totalWelcome,
income: cur.totalParent + cur.totalBasic + cur.totalBonus, care: cur.totalCare, total: cur.grandTotal, diff: 0 },
{ key: 'reform', label: '2027-01 이후 출생 (개편안)', regime: 'reform', welcome: ref.totalWelcome,
income: ref.totalParent + ref.totalBasic + ref.totalBonus, care: ref.totalCare, total: ref.grandTotal, diff: ref.grandTotal - cur.grandTotal }
];
r.presetTable = presetTable;
r.rankTable = rankTable;
r.regimeTable = regimeTable;
r.curTotal = cur.grandTotal;
r.refTotal = ref.grandTotal;
return r;
}
var CHECK2027 = {
asOf: '2027-01-01',
law22178: '지방세특례제한법 일부개정(법률 제22178호, 2026-12-31 공포·2027-01-01 시행)',
law22177: '지방세법 일부개정(법률 제22177호, 2026-12-31 공포·2027-01-01 시행)',
mealNonTaxable: 200000,
defaults: { job: 'employee', income: 40000000, housing: 'rent', rent: 1000000, price: 500000000 }
};
function check2027Option(res, key) {
var list = (res && res.options) ? res.options : [];
for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
return list[0];
}
function c7Won(n) {
var v = won(n);
return (v > 0 ? '+' : '') + comma(v) + '원';
}
function check2027Calc(input) {
input = input || {};
var job = String(input.job == null ? 'employee' : input.job);
if (job !== 'employee' && job !== 'freelance' && job !== 'minwage' && job !== 'jobseeker') job = 'employee';
var housing = String(input.housing == null ? 'rent' : input.housing);
if (housing !== 'rent' && housing !== 'house' && housing !== 'first' && housing !== 'other') housing = 'rent';
var youth = !!input.youth;
var under40 = !!input.under40;
var eitcOn = !!input.eitc;
var eitcHh = String(input.eitcHousehold == null ? 'singleEarner' : input.eitcHousehold);
if (eitcHh !== 'single' && eitcHh !== 'singleEarner' && eitcHh !== 'dualEarner') eitcHh = 'singleEarner';
var evOn = !!input.ev;
var childOn = !!input.child;
var income = nonNeg(input.income);
var rent = nonNeg(input.rent);
var price = nonNeg(input.price);
var items = [];
var notes = [];
var warnings = [];
var salary26 = 0, salary27 = 0;
if (job === 'employee') {
salary26 = income;
salary27 = income;
if (income > 0) {
var fi26 = fourInsuranceCalc({ year: 2026, basis: 'annual', amount: income, nonTaxable: CHECK2027.mealNonTaxable });
var fi27 = fourInsuranceCalc({ year: 2027, basis: 'annual', amount: income, nonTaxable: CHECK2027.mealNonTaxable });
var fe26 = check2027Option(fi26, 'employee');
var fe27 = check2027Option(fi27, 'employee');
var dIns = fe27.annual - fe26.annual;
var dp = fe27.items.pension - fe26.items.pension;
var dh = fe27.items.health - fe26.items.health;
var dl = fe27.items.ltc - fe26.items.ltc;
var de = fe27.items.employment - fe26.items.employment;
var dM = fe27.monthly - fe26.monthly;
items.push({
key: 'insurance', group: 'recurring', badge: '매년',
direction: dIns > 0 ? 'bad' : (dIns < 0 ? 'good' : 'neutral'),
amount: -dIns,
title: '4대보험료 근로자 부담 (요율 인상)',
detail: '국민연금 9.5%→10.0%(근로자 4.75%→5.0%) 월 ' + c7Won(dp) +
' · 고용보험 실업급여 1.8%→2.0%(근로자 0.9%→1.0%) 월 ' + c7Won(de) +
' · 장기요양 13.14%→13.90% 월 ' + c7Won(dl) +
' · 건강보험 7.19% 동결(' + c7Won(dh) + ') → 합계 월 ' + c7Won(dM) + ' 부담 늘고 연 ' + c7Won(dIns) + ' 더 냅니다.' +
' 연봉 ' + comma(income) + '원, 비과세 식대 월 20만 원 가정. 국민연금 기준소득월액 상·하한(41만~659만 원)은 2027-06-30까지 적용. 고용보험 2.0%는 대통령령 제37053호(2026-12-31 공포·2027-01-01 시행), 장기요양 13.90%는 대통령령 제37003호(2026-12-29 공포·2027-01-01 시행).',
links: [{ href: 'four-insurance.html', label: '4대보험료 비교' }, { href: 'salary.html', label: '연봉 실수령액' }]
});
} else {
notes.push('연봉을 입력하면 2027년 4대보험료 부담 변화를 계산합니다.');
}
} else if (job === 'freelance') {
if (income > 0) {
var w26 = withholdingOf(income, 'r33');
var w27 = withholdingOf(income, 'r22');
var dW = w27.totalTax - w26.totalTax;
items.push({
key: 'withholding', group: 'recurring', badge: '매년',
direction: dW < 0 ? 'good' : (dW > 0 ? 'bad' : 'neutral'),
amount: -dW,
title: '프리랜서 원천징수 3.3% → 2.2%',
detail: '2027-01-01 이후 지급분부터 소득세 3%→2%·지방소득세 0.3%→0.2% · 연 지급액 ' + comma(income) +
'원 기준 원천징수 ' + comma(w26.totalTax) + '원→' + comma(w27.totalTax) + '원으로 연 ' + comma(-dW) +
'원 덜 떼고 받습니다(월 ' + c7Won(Math.round(-dW / 12)) + ') · 의료보건·보험설계사·방문판매원 등 일부 직종은 3.3% 유지.' +
' 원천징수는 5월 종합소득세로 정산하는 선납금이라 최종 세금이 줄어드는 것이 아니라 현금 흐름이 좋아지는 효과입니다. 지역가입자 국민연금 9.5%→10% 부담 증가는 별도입니다.',
links: [{ href: 'freelance.html', label: '프리랜서 원천징수' }, { href: 'income.html', label: '종합소득세(N잡)' }]
});
} else {
notes.push('연 지급액을 입력하면 2027년 원천징수 2.2% 변화를 계산합니다.');
}
} else if (job === 'minwage') {
var pw26 = PARTTIME.years['2026'];
var pw27 = PARTTIME.years['2027'];
var dWageM = pw27.monthlyMin - pw26.monthlyMin;
items.push({
key: 'minwage', group: 'recurring', badge: '매년',
direction: dWageM > 0 ? 'good' : 'neutral',
amount: dWageM * 12,
title: '최저임금 10,320원 → 10,700원',
detail: '2027년 최저시급 ' + comma(pw27.minWage) + '원(고용노동부 고시 제2026-60호, +' + pw27.raisePct + '%) · 주 40시간·월 209시간 기준 월 환산 ' +
comma(pw26.monthlyMin) + '원→' + comma(pw27.monthlyMin) + '원으로 월 ' + c7Won(dWageM) + ', 연 ' + c7Won(dWageM * 12) +
' 인상(세전, 주휴수당 포함). 실제 인상분은 근무 시간에 비례합니다.',
links: [{ href: 'parttime-weekly.html', label: '주휴수당·최저시급' }, { href: 'holiday-pay.html', label: '공휴일·휴일수당' }]
});
var mi26 = fourInsuranceCalc({ year: 2026, basis: 'annual', amount: pw27.monthlyMin * 12, nonTaxable: 0 });
var mi27 = fourInsuranceCalc({ year: 2027, basis: 'annual', amount: pw27.monthlyMin * 12, nonTaxable: 0 });
var me26 = check2027Option(mi26, 'employee');
var me27 = check2027Option(mi27, 'employee');
var dInsM = me27.annual - me26.annual;
if (dInsM !== 0) {
items.push({
key: 'insurance-min', group: 'recurring', badge: '매년',
direction: dInsM > 0 ? 'bad' : (dInsM < 0 ? 'good' : 'neutral'),
amount: -dInsM,
title: '4대보험료 부담 (요율 인상)',
detail: '2027년 최저임금 월 환산 ' + comma(pw27.monthlyMin) + '원 기준 · 국민연금 9.5%→10.0%·고용보험 0.9%→1.0%·장기요양 13.14%→13.90%·건강보험 7.19% 동결 → 월 ' +
c7Won(me27.monthly - me26.monthly) + ' 부담 늘고 연 ' + c7Won(dInsM) + ' 더 냅니다 (비과세 식대 없음 가정).',
links: [{ href: 'four-insurance.html', label: '4대보험료 비교' }, { href: 'salary.html', label: '연봉 실수령액' }]
});
}
salary26 = pw26.monthlyMin * 12;
salary27 = pw27.monthlyMin * 12;
} else {
var u26 = UNEMPLOYMENT_BENEFIT.years[2026];
var u27 = UNEMPLOYMENT_BENEFIT.years[2027];
items.push({
key: 'unemployment', group: 'pending', badge: '조건부', direction: 'neutral', amount: 0,
title: '실업급여 상·하한 인상 (2027년 이직자)',
detail: '1일 상한 ' + comma(u26.upperDaily) + '원→' + comma(u27.upperDaily) + '원 · 하한 ' + comma(u26.lowerDaily) + '원→' + comma(u27.lowerDaily) +
'원 · 고용보험법 시행령 제68조제1항(대통령령 제37052호, 2026-12-31 공포·2027-01-01 시행) · 180일 이상 고용보험 가입·비자발적 이직 등 요건을 충족해야 하고 소정급여일수(120~270일)에 따라 금액이 달라 합계에서 제외합니다.',
links: [{ href: 'unemployment-benefit.html', label: '실업급여·구직급여' }, { href: 'severance.html', label: '퇴직금·실업급여' }]
});
}
if (housing === 'rent') {
if (!(rent > 0)) {
notes.push('월세액을 입력하면 2027년 월세 세액공제 한도 1,400만 원·청년 17% 변화를 계산합니다.');
} else if (!(salary26 > 0) || !(salary27 > 0)) {
notes.push('월세 세액공제는 근로소득(총급여 8,000만 원 이하)이 있어야 받습니다. 소득 유형을 직장인·최저임금으로 고르면 월세 공제 변화를 반영합니다.');
} else {
var r26 = rentTaxCreditCalc({ salary: salary26, rentMonthly: rent, months: 12, household: 'head', houseOk: true, movedIn: true, age: 0, otherIncome: 0 });
var r27 = rentTaxCreditCalc({ salary: salary27, rentMonthly: rent, months: 12, household: 'head', houseOk: true, movedIn: true, age: youth ? 30 : 0, otherIncome: 0 });
if (!r26.eligible && !r27.eligible) {
items.push({
key: 'rent', group: 'pending', badge: '대상 아님', direction: 'neutral', amount: 0,
title: '월세 세액공제 — 공제 대상 아님',
detail: '총급여 ' + comma(salary27) + '원 · 종합소득금액 ' + comma(r27.comprehensive) + '원 기준으로는 월세 세액공제 대상이 아닙니다(총급여 8,000만 원·종합소득금액 7,000만 원 이하 대상). 무주택 세대주·전입신고·85㎡ 이하 등 요건도 함께 확인하세요.',
links: [{ href: 'rent-tax-credit.html', label: '월세 세액공제' }, { href: 'yearend.html', label: '연말정산 환급' }]
});
} else {
var c26 = r26.eligible ? r26.credit : 0;
var l26 = r26.eligible ? r26.localSave : 0;
var t26 = c26 + l26;
var c27 = r27.eligible ? r27.nextCredit : 0;
var l27 = Math.round(c27 * RENT_TAX_CREDIT.localTaxRatePct / 100);
var t27 = c27 + l27;
var dRent = t27 - t26;
var rentAnnual = rent * 12;
items.push({
key: 'rent', group: 'recurring', badge: '매년', direction: dRent > 0 ? 'good' : (dRent < 0 ? 'bad' : 'neutral'),
amount: dRent,
title: '월세 세액공제 한도 1,000만→1,400만 원' + (youth ? ' · 청년 17%' : ''),
detail: '2026년 귀속: 연 월세 ' + comma(rentAnnual) + '원 중 ' + comma(r26.cappedRent) + '원 × ' + r26.ratePct + '% = ' + comma(c26) + '원(+지방소득세 ' + comma(l26) + '원) → ' +
'2027년 지급분: ' + comma(r27.nextCappedRent) + '원 × ' + r27.nextRatePct + '% = ' + comma(c27) + '원(+지방소득세 ' + comma(l27) + '원), 합계 ' + c7Won(dRent) +
' · 한도 연 1,000만→1,400만 원, 청년(만 15~34세·시행령 확정 예정)' + (youth ? ' 우대 17% 적용' : '은 소득 구간과 관계없이 17%') +
' · 2027-01-01 이후 지급하는 월세부터 적용되어 2028년 초 연말정산에 반영 · 지방소득세 10% 포함 · 총급여 8,000만 원·종합소득금액 7,000만 원 이하 무주택 세대주·전입신고 요건.',
links: [{ href: 'rent-tax-credit.html', label: '월세 세액공제' }, { href: 'yearend.html', label: '연말정산 환급' }]
});
}
}
} else if (housing === 'house') {
if (!(price > 0)) {
notes.push('공시가격을 입력하면 2027년 재산세 특례세율 연장·공정시장가액비율 변화를 계산합니다.');
} else {
var pt26 = propertyTaxCalc({ year: '2026', price: price, oneHouse: true });
var pt27 = propertyTaxCalc({ year: '2027', price: price, oneHouse: true });
var ptStd = propertyTaxCalc({ year: '2027', price: price, oneHouse: false });
var dProp = pt27.total - pt26.total;
var specialSave = ptStd.total - pt27.total;
var baseUp = ptStd.total - pt26.total;
var propDetail = '공시가격 ' + comma(price) + '원 1세대 1주택 · 2026년 재산세 ' + comma(pt26.total) + '원(공정시장가액비율 ' + pt26.ratioPct + '%) → 2027년 ' + comma(pt27.total) +
'원(비율 ' + pt27.ratioPct + '%, 2026년 대비 ' + c7Won(dProp) + ') · 비율 43~45%→60%로 과세표준이 늘어 ' + c7Won(baseUp) + ' 부담 요인';
if (specialSave > 0) {
propDetail += ' · 지방세법 제111조의2(법률 제22177호, 2026-12-31 공포) 1세대 1주택 특례세율(공시 9억 원 이하, 0.05%p 인하)을 2029-12-31 성립분까지 연장해 ' + c7Won(specialSave) + ' 절감(표준세율 적용 시 ' + comma(ptStd.total) + '원)';
} else {
propDetail += ' · 공시가격 9억 원 초과 1세대 1주택은 특례세율(0.05%p 인하) 대상이 아니어서 표준세율로 계산';
}
propDetail += ' · 2027년 비율 60%는 시행령 제109조 기준(개정 가능) · 지역자원시설세·과세표준상한 등은 미반영.';
items.push({
key: 'property', group: 'recurring', badge: '매년',
direction: dProp > 0 ? 'bad' : (dProp < 0 ? 'good' : 'neutral'),
amount: -dProp,
title: '재산세 (2027년 6월 1일 성립분)',
detail: propDetail,
links: [{ href: 'holding-tax.html', label: '재산세·종부세' }, { href: 'housing-tax-benefit.html', label: '1주택 비과세·생애최초 감면' }]
});
}
} else if (housing === 'first') {
var cap = under40 ? HOUSING_BENEFIT.firstReliefUnder40 : HOUSING_BENEFIT.firstReliefNormal;
items.push({
key: 'first-home', group: 'once', badge: '2027년 한 번', direction: 'good', amount: cap,
title: '생애최초 주택 취득세 감면 (2027년 취득분)',
detail: (under40
? '만 40세 미만 한도 ' + comma(cap) + '원 — 2026년 200만 원에서 +100만 원 확대 · 주거용 오피스텔도 감면 대상에 포함'
: '만 40세 이상 한도 ' + comma(cap) + '원 — 2026년과 동일(만 40세 미만·전용 60㎡ 이하 소형·인구감소지역은 300만 원, 주거용 오피스텔은 2027년부터 포함)') +
' · ' + CHECK2027.law22178 + ' 제36조의3 · 취득당시가액 12억 원 이하·본인과 배우자 무주택·성인·본인 거주 목적·3년 내 처분·임대 없음 · 산출 취득세가 한도보다 적으면 실제 감면은 그 금액까지(최대 한도) · 2028-12-31까지 취득분.',
links: [{ href: 'housing-tax-benefit.html', label: '생애최초 감면 판정' }, { href: 'real-estate-fee.html', label: '취득세·등기비용' }]
});
}
if (youth && housing !== 'rent') {
notes.push('청년 우대는 월세 세액공제(주거 형태: 월세)에서 반영됩니다. 주거 형태를 월세로 고르면 2027년 17% 적용 여부를 계산합니다.');
}
if (eitcOn) {
var eitcCur = eitcHouseholdOf(eitcHh);
var eitcPv = EITC.preview2027[eitcHh];
var eitcIncome = 0;
if (job === 'employee') eitcIncome = Math.max(0, income - CHECK2027.mealNonTaxable * 12);
else if (job === 'freelance') eitcIncome = income;
else if (job === 'minwage') eitcIncome = PARTTIME.years['2027'].monthlyMin * 12;
if (!(eitcIncome > 0)) {
notes.push('근로장려금 기준 비교는 소득이 있는 유형(직장인·프리랜서·최저임금)에서 계산합니다.');
} else if (eitcPv) {
var eOk27 = eitcIncome < eitcPv.incomeLimit;
var eOk26 = eitcIncome < eitcCur.incomeLimit;
var eState = eOk27
? ('2027년 귀속 기준 해당' + (eOk26 ? ' (2026년 귀속 기준도 해당)' : ' — 2026년 귀속 기준은 초과해 2027년에 새로 해당'))
: (eOk26 ? '2026년 귀속 기준에는 해당하지만 2027년 기준에서는 제외' : '2027년 귀속 기준도 초과');
items.push({
key: 'eitc', group: 'pending', badge: '참고', direction: 'neutral', amount: 0,
title: '근로장려금 2027년 귀속 기준 (참고)',
detail: eitcCur.label + ' · 2027년 귀속부터 총소득 기준 ' + comma(eitcPv.incomeLimit) + '원 미만·최대 ' + comma(eitcPv.max) + '원 (2026년 귀속 ' + comma(eitcCur.incomeLimit) + '원 미만·최대 ' + comma(eitcCur.max) + '원, 가구별 최대 +15·25·30만 원) · ' +
'내 소득(총급여 추정) ' + comma(eitcIncome) + '원 기준 ' + eState + ' · 2027년 세부 산정식(점증·평탄 구간)은 확정 전이라 지급액은 합계에서 제외하고 eitc.html에서 확인합니다. 재산 2.4억 원 미만·부양자녀 요건 별도.',
links: [{ href: 'eitc.html', label: '근로·자녀장려금' }, { href: 'median-income.html', label: '기준 중위소득' }]
});
}
}
if (evOn) {
var ev26 = CAR_ACQ.evLimits[2026];
var ev27 = CAR_ACQ.evLimits[2027];
var ev28 = CAR_ACQ.evLimits[2028];
items.push({
key: 'ev', group: 'once', badge: '2027년 한 번', direction: 'good', amount: ev27,
title: '전기차 취득세 감면 (2027년 취득분)',
detail: '2027년 감면 한도 ' + comma(ev27) + '원 — 2026년 ' + comma(ev26) + '원에서 ' + comma(ev26 - ev27) + '원 축소 · 2028~2029년 ' + comma(ev28) + '원 · ' +
CHECK2027.law22178 + ' 제66조 제4항 · 2029-12-31까지 취득분 · 취득세에서 감면(신차·중고차 모두, 인도일·잔금일 중 빠른 날 기준) · 전기차 보조금은 별도.',
links: [{ href: 'car.html', label: '자동차세·취득세' }, { href: 'ev-vs-gas.html', label: '전기차 유지비 손익분기' }]
});
}
if (childOn) {
var cbNew = childBenefitCalc({ rank: 'first', year: 2027, month: 1, care: 'home', careFrom: 13, region: 'metro', voucher: false, local: 0 });
var cbOld = childBenefitCalc({ rank: 'first', year: 2026, month: 12, care: 'home', careFrom: 13, region: 'metro', voucher: false, local: 0 });
var dChild = cbNew.firstYear - cbOld.firstYear;
items.push({
key: 'child', group: 'pending', badge: '의결 대기', direction: 'neutral', amount: dChild,
title: '2027 출산·육아 지원금 개편안 (참고)',
detail: '2027년 1월 이후 출생·첫째·가정양육·수도권 기준 첫 해(0~11개월) ' + comma(cbNew.firstYear) + '원 — 2026년 12월 출생 현행 ' + comma(cbOld.firstYear) + '원보다 ' + c7Won(dChild) +
' · 아동기본수당 월 20만 원 + 가정보육 가산금 월 30만 원 + 아이맞이지원금 1,000만 원 · 근거 아동수당법 개정안(대안 2224172)이 2026-12-31 22시 기준 본회의 의결 대기(국회 계류)라 확정 전까지 합계에서 제외 · 통과 시 2027년 7월 1일 시행·1~6월 출생아 차액 정산.',
links: [{ href: 'child-benefit.html', label: '출산·육아 지원금 타임라인' }, { href: 'parental-leave.html', label: '육아휴직·부모급여' }]
});
}
var goodTotal = 0, badTotal = 0, recurringTotal = 0, onceTotal = 0, pendingTotal = 0;
var goods = [], bads = [], others = [];
for (var i = 0; i < items.length; i++) {
var it = items[i];
if (it.group === 'pending') {
pendingTotal += (it.amount || 0);
others.push(it);
continue;
}
if (it.amount > 0) {
goodTotal += it.amount;
goods.push(it);
} else if (it.amount < 0) {
badTotal += it.amount;
bads.push(it);
} else {
others.push(it);
continue;
}
if (it.group === 'once') onceTotal += it.amount; else recurringTotal += it.amount;
}
var total = recurringTotal + onceTotal;
var monthly = Math.round(recurringTotal / 12);
return {
valid: true,
asOf: CHECK2027.asOf,
job: job, housing: housing, youth: youth, under40: under40,
eitc: eitcOn, eitcHousehold: eitcHh, ev: evOn, child: childOn,
income: income, rent: rent, price: price,
items: items, goods: goods, bads: bads, others: others,
goodTotal: goodTotal, badTotal: badTotal,
recurringTotal: recurringTotal, onceTotal: onceTotal,
total: total, monthly: monthly, pendingTotal: pendingTotal,
notes: notes, warnings: warnings
};
}
Calc.WITHHOLDING_RATES = WITHHOLDING_RATES;
Calc.withholdingOf = withholdingOf;
Calc.CAR_ACQ = CAR_ACQ;
Calc.EITC = EITC;
Calc.eitcHouseholdOf = eitcHouseholdOf;
Calc.FOUR_INS = FOUR_INS;
Calc.fourInsIndustryOf = fourInsIndustryOf;
Calc.fourInsSizeOf = fourInsSizeOf;
Calc.fourInsuranceCalc = fourInsuranceCalc;
Calc.CARD_OPT = CARD_OPT;
Calc.estimatedMarginalRatePct = estimatedMarginalRatePct;
Calc.HOUSING_BENEFIT = HOUSING_BENEFIT;
Calc.RENT_TAX_CREDIT = RENT_TAX_CREDIT;
Calc.jeonseLoanDeductCalc = jeonseLoanDeductCalc;
Calc.rentTaxCreditCalc = rentTaxCreditCalc;
Calc.PARTTIME = PARTTIME;
Calc.PROPERTY_TAX = PROPERTY_TAX;
Calc.propertyTaxRatioPct = propertyTaxRatioPct;
Calc.propertyTaxCalc = propertyTaxCalc;
Calc.UNEMPLOYMENT_BENEFIT = UNEMPLOYMENT_BENEFIT;
Calc.CHILD_BENEFIT = CHILD_BENEFIT;
Calc.cbRankOf = cbRankOf;
Calc.cbRegionOf = cbRegionOf;
Calc.cbYmAdd = cbYmAdd;
Calc.cbPad2 = cbPad2;
Calc.cbYmText = cbYmText;
Calc.cbSchoolFebMonth = cbSchoolFebMonth;
Calc.cbCoreCalc = cbCoreCalc;
Calc.childBenefitCalc = childBenefitCalc;
Calc.CHECK2027 = CHECK2027;
Calc.check2027Calc = check2027Calc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
