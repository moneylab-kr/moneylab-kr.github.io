/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, comma = S.comma;
var MED_ED_CREDIT = {
medicalGeneralCap: 7000000,
medicalRatePct: 15,
prematureRatePct: 20,
infertilityRatePct: 30,
glassesCapPerPerson: 500000,
postpartumCapPerBirth: 2000000,
eduRatePct: 15,
eduMinorCapPerPerson: 3000000,
eduCollegeCapPerPerson: 9000000
};
function medicalEducationMedicalOf(input) {
var salary = Math.max(0, toNum(input.salary, 0));
var threshold = Math.floor(salary * 3 / 100);
var general = Math.max(0, toNum(input.medicalGeneral, 0));
var glassesAmt = Math.max(0, toNum(input.glasses, 0));
var glassesPeople = Math.max(0, Math.floor(toNum(input.glassesPeople, 1)));
var glassesCap = glassesPeople * MED_ED_CREDIT.glassesCapPerPerson;
var glassesUsed = Math.min(glassesAmt, glassesCap);
var postpartumAmt = Math.max(0, toNum(input.postpartum, 0));
var births = Math.max(0, Math.floor(toNum(input.births, 1)));
var postpartumCap = births * MED_ED_CREDIT.postpartumCapPerBirth;
var postpartumUsed = Math.min(postpartumAmt, postpartumCap);
var reimbursed = Math.max(0, toNum(input.reimbursed, 0));
var self = Math.max(0, toNum(input.medicalSelf, 0));
var premature = Math.max(0, toNum(input.premature, 0));
var infertility = Math.max(0, toNum(input.infertility, 0));
var generalPoolRaw = general + glassesUsed + postpartumUsed;
var generalPool = Math.max(0, generalPoolRaw - reimbursed);
var reimbursedOver = reimbursed > generalPoolRaw;
var remaining = threshold;
var generalAfter = Math.max(0, generalPool - remaining);
remaining = Math.max(0, remaining - generalPool);
var selfAfter = Math.max(0, self - remaining);
remaining = Math.max(0, remaining - self);
var prematureAfter = Math.max(0, premature - remaining);
remaining = Math.max(0, remaining - premature);
var infertilityAfter = Math.max(0, infertility - remaining);
remaining = Math.max(0, remaining - infertility);
var generalTaxable = Math.min(generalAfter, MED_ED_CREDIT.medicalGeneralCap);
var generalCapped = generalAfter > MED_ED_CREDIT.medicalGeneralCap;
var creditGeneral = Math.round(generalTaxable * MED_ED_CREDIT.medicalRatePct / 100);
var creditSelf = Math.round(selfAfter * MED_ED_CREDIT.medicalRatePct / 100);
var creditPremature = Math.round(prematureAfter * MED_ED_CREDIT.prematureRatePct / 100);
var creditInfertility = Math.round(infertilityAfter * MED_ED_CREDIT.infertilityRatePct / 100);
return {
salary: salary, threshold: threshold, thresholdLeft: remaining,
general: general,
glassesAmt: glassesAmt, glassesPeople: glassesPeople, glassesCap: glassesCap, glassesUsed: glassesUsed, glassesOver: glassesAmt > glassesCap,
postpartumAmt: postpartumAmt, births: births, postpartumCap: postpartumCap, postpartumUsed: postpartumUsed, postpartumOver: postpartumAmt > postpartumCap,
reimbursed: reimbursed, reimbursedOver: reimbursedOver,
self: self, premature: premature, infertility: infertility,
generalPool: generalPool, generalAfter: generalAfter, selfAfter: selfAfter, prematureAfter: prematureAfter, infertilityAfter: infertilityAfter,
generalTaxable: generalTaxable, generalCapped: generalCapped,
creditGeneral: creditGeneral, creditSelf: creditSelf, creditPremature: creditPremature, creditInfertility: creditInfertility,
totalTaxable: generalTaxable + selfAfter + prematureAfter + infertilityAfter,
credit: creditGeneral + creditSelf + creditPremature + creditInfertility
};
}
function medicalEducationEduOf(input) {
var self = Math.max(0, toNum(input.eduSelf, 0));
var minor = Math.max(0, toNum(input.eduMinor, 0));
var minorCount = Math.max(0, Math.floor(toNum(input.eduMinorCount, 1)));
var minorCap = minorCount * MED_ED_CREDIT.eduMinorCapPerPerson;
var minorUsed = Math.min(minor, minorCap);
var college = Math.max(0, toNum(input.eduCollege, 0));
var collegeCount = Math.max(0, Math.floor(toNum(input.eduCollegeCount, 1)));
var collegeCap = collegeCount * MED_ED_CREDIT.eduCollegeCapPerPerson;
var collegeUsed = Math.min(college, collegeCap);
var special = Math.max(0, toNum(input.eduSpecial, 0));
var taxable = self + minorUsed + collegeUsed + special;
var credit = Math.round(taxable * MED_ED_CREDIT.eduRatePct / 100);
return {
self: self, minor: minor, minorCount: minorCount, minorCap: minorCap, minorUsed: minorUsed, minorOver: minor > minorCap,
college: college, collegeCount: collegeCount, collegeCap: collegeCap, collegeUsed: collegeUsed, collegeOver: college > collegeCap,
special: special, taxable: taxable, credit: credit
};
}
function medicalEducationCreditCalc(input) {
input = input || {};
var yearKey = String(input.year) === '2027' ? '2027' : '2026';
var med = medicalEducationMedicalOf(input);
var edu = medicalEducationEduOf(input);
var total = med.credit + edu.credit;
var anyInput = med.general > 0 || med.glassesAmt > 0 || med.postpartumAmt > 0 || med.self > 0 || med.premature > 0 || med.infertility > 0 ||
edu.self > 0 || edu.minor > 0 || edu.college > 0 || edu.special > 0;
var warnings = [];
if (med.generalCapped) warnings.push('일반 부양가족 의료비는 연 700만 원까지만 공제 대상입니다(본인·6세 이하·65세 이상·장애인·중증질환자는 한도 없음).');
if (med.glassesOver) warnings.push('시력보정용 안경·콘택트렌즈는 기본공제대상자 1명당 연 50만 원까지만 인정됩니다.');
if (med.postpartumOver) warnings.push('산후조리원 비용은 출산 1회당 200만 원까지만 인정됩니다.');
if (med.reimbursed > 0) warnings.push('실손보험금·본인부담상한제 환급금은 실제 부담액이 아니어서 의료비에서 차감합니다(일반 의료비에서 먼저 차감).');
if (med.reimbursedOver) warnings.push('보전받은 금액이 일반 의료비(안경·산후조리원 포함)를 넘어 초과분은 반영하지 않았습니다.');
if (edu.minorOver) warnings.push('취학 전·초중고 자녀 교육비는 1명당 연 300만 원까지만 공제 대상입니다.');
if (edu.collegeOver) warnings.push('대학생 자녀 교육비는 1명당 연 900만 원까지만 공제 대상입니다(대학원생 자녀 교육비는 공제 대상 아님).');
if (med.salary > 0 && med.thresholdLeft > 0 && anyInput) warnings.push('의료비 합계가 총급여 3% 문턱(' + comma(med.threshold) + '원)에 못 미쳐 남은 ' + comma(med.thresholdLeft) + '원은 공제되지 않습니다.');
if (yearKey === '2027') warnings.push('2027년 귀속부터 취학 전 아동 학원비는 예능을 교습하는 학원만 교육비 세액공제 대상입니다(소득세법 제59조의4 제3항, 법률 제22151호, 2027.1.1. 시행).');
return {
valid: med.salary > 0,
year: yearKey,
yearLabel: yearKey === '2027' ? '2027년 귀속 (2028년 연말정산)' : '2026년 귀속 (2027년 연말정산)',
salary: med.salary,
medical: med,
education: edu,
total: total,
hasAny: anyInput,
verdictKey: total > 0 ? 'safe' : 'warn',
verdictLabel: '세액공제 합계 ' + comma(total) + '원',
warnings: warnings
};
}
Calc.MED_ED_CREDIT = MED_ED_CREDIT;
Calc.medicalEducationMedicalOf = medicalEducationMedicalOf;
Calc.medicalEducationEduOf = medicalEducationEduOf;
Calc.medicalEducationCreditCalc = medicalEducationCreditCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
