/* 머니랩 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, floorTo = S.floorTo, won = S.won, comma = S.comma;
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
function pensionBase(monthlyPay) {
var m = Math.max(0, toNum(monthlyPay, 0));
var base = floorTo(m, 1000);
if (base < PAYROLL.pension.minBase) base = PAYROLL.pension.minBase;
if (base > PAYROLL.pension.maxBase) base = PAYROLL.pension.maxBase;
return won(base);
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
unempPct: 1.8, unempPlanPct: 2.0,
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
var empPlan = year === 2027 && !!input.empPlan;
var unempPct = empPlan ? cfg.unempPlanPct : cfg.unempPct;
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
warnings.push('2027년은 국민연금 10%(확정)와 장기요양 13.90%(위원회 의결, 시행령 전)만 반영했습니다. 건강보험은 7.19% 동결이고, 고용보험 2.0%는 ' +
(empPlan ? '정부안(입법예고)을 선택해 반영했습니다.' : '아직 확정 전이라 현행 1.8%로 계산했습니다.') +
' 산재보험 2027년 업종별 요율은 아직 고시 전이라 2026년 요율을 적용했습니다.');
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
empPlan: empPlan,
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
Calc.PAYROLL = PAYROLL;
Calc.pensionBase = pensionBase;
Calc.FOUR_INS = FOUR_INS;
Calc.fourInsIndustryOf = fourInsIndustryOf;
Calc.fourInsSizeOf = fourInsSizeOf;
Calc.fourInsuranceCalc = fourInsuranceCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
