/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma, incomeTaxBracketOf = S.incomeTaxBracketOf;
var DAY_MS = 86400000;
function parseISODate(value) {
var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value == null ? '' : value).trim());
if (!m) return null;
var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
var ms = Date.UTC(y, mo - 1, d);
var dt = new Date(ms);
if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
return ms;
}
function formatISODate(ms) {
var d = new Date(ms);
var m = d.getUTCMonth() + 1;
var day = d.getUTCDate();
return d.getUTCFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
}
var SEVERANCE_MIN_DAYS = 365;
function serviceYearsOf(startMs, endMs) {
var s = new Date(startMs), e = new Date(endMs);
var months = (e.getUTCFullYear() - s.getUTCFullYear()) * 12 + (e.getUTCMonth() - s.getUTCMonth());
if (e.getUTCDate() < s.getUTCDate()) months -= 1;
if (months < 0) months = 0;
var anchor = addMonthsUTC(startMs, months);
if (anchor < endMs) months += 1; // 남은 일수가 있으면 1개월로
var years = Math.ceil(months / 12);
return { months: months, years: years < 1 ? 1 : years };
}
function addMonthsUTC(ms, delta) {
var d = new Date(ms);
var y = d.getUTCFullYear();
var m = d.getUTCMonth() + delta;
var day = d.getUTCDate();
var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
return Date.UTC(y, m, Math.min(day, last));
}
function serviceDeduction(years) {
var n = Math.max(1, Math.ceil(toNum(years, 1)));
if (n <= 5) return 1000000 * n;
if (n <= 10) return 5000000 + 2000000 * (n - 5);
if (n <= 20) return 15000000 + 2500000 * (n - 10);
return 40000000 + 3000000 * (n - 20);
}
function convertedSalaryDeduction(converted) {
var x = Math.max(0, toNum(converted, 0));
if (x <= 8000000) return x;
if (x <= 70000000) return 8000000 + (x - 8000000) * 0.6;
if (x <= 100000000) return 45200000 + (x - 70000000) * 0.55;
if (x <= 300000000) return 61700000 + (x - 100000000) * 0.45;
return 151700000 + (x - 300000000) * 0.35;
}
function severanceCalc(input) {
input = input || {};
var startMs = parseISODate(input.startDate);
var endMs = parseISODate(input.endDate);
var wage3m = nonNeg(input.wage3m);
var warnings = [];
var valid = startMs !== null && endMs !== null && endMs >= startMs;
if (startMs === null || endMs === null) {
warnings.push('입사일과 퇴직일을 모두 입력하세요.');
} else if (endMs < startMs) {
warnings.push('퇴직일이 입사일보다 빠릅니다. 날짜를 다시 확인하세요.');
}
if (!valid) {
return {
valid: false, warnings: warnings,
workDays: 0, days3m: 0, periodStart: null, periodEnd: null,
wage3m: won(wage3m), avgDaily: 0, severance: 0, eligible: false,
years: 1, serviceMonths: 0, serviceDeduction: 0, taxableRetire: 0,
convertedSalary: 0, convertedDeduction: 0, taxBase: 0, ratePct: 6,
progressiveDeduction: 0, convertedTax: 0, incomeTax: 0, localTax: 0,
totalTax: 0, net: 0, effectiveRatePct: 0
};
}
var workDays = Math.floor((endMs - startMs) / DAY_MS) + 1;
var periodStartMs = addMonthsUTC(endMs, -3) + DAY_MS;
var days3m = Math.floor((endMs - periodStartMs) / DAY_MS) + 1;
if (days3m < 1) days3m = 1;
var avgDaily = wage3m / days3m;
var eligible = workDays >= SEVERANCE_MIN_DAYS && wage3m > 0;
var severance = eligible ? won(avgDaily * 30 * (workDays / 365)) : 0;
if (workDays < SEVERANCE_MIN_DAYS) {
warnings.push('재직기간이 1년(365일) 미만이면 법정 퇴직금 대상이 아닙니다. (계속근로 1년 이상·4주 평균 주 15시간 이상)');
}
if (wage3m <= 0) {
warnings.push('퇴직 전 3개월 임금 총액을 입력하세요.');
}
var yearsInfo = serviceYearsOf(startMs, endMs);
var years = yearsInfo.years;
var svcDed = serviceDeduction(years);
var taxableRetire = Math.max(0, severance - svcDed);
var convertedSalary = years > 0 ? (taxableRetire * 12 / years) : 0;
var convDed = Math.min(convertedSalary, convertedSalaryDeduction(convertedSalary));
var taxBase = Math.max(0, convertedSalary - convDed);
var bracket = incomeTaxBracketOf(taxBase);
var convertedTax = Math.max(0, taxBase * bracket.rate - bracket.deduction);
var incomeTax = won(convertedTax * years / 12);
var localTax = won(incomeTax * 0.1);
var totalTax = incomeTax + localTax;
var net = Math.max(0, severance - totalTax);
return {
valid: true,
warnings: warnings,
workDays: workDays,
days3m: days3m,
periodStart: formatISODate(periodStartMs),
periodEnd: formatISODate(endMs),
wage3m: won(wage3m),
avgDaily: avgDaily,
severance: severance,
eligible: eligible,
years: years,
serviceMonths: yearsInfo.months,
serviceDeduction: svcDed,
taxableRetire: won(taxableRetire),
convertedSalary: convertedSalary,
convertedDeduction: convDed,
taxBase: taxBase,
ratePct: bracket.rate * 100,
progressiveDeduction: bracket.deduction,
convertedTax: convertedTax,
incomeTax: incomeTax,
localTax: localTax,
totalTax: totalTax,
net: net,
effectiveRatePct: severance > 0 ? (totalTax / severance) * 100 : 0
};
}
function unemploymentDays(years, senior) {
var y = nonNeg(years);
if (y < 1) return 120;
if (y < 3) return senior ? 180 : 150;
if (y < 5) return senior ? 210 : 180;
if (y < 10) return senior ? 240 : 210;
return senior ? 270 : 240;
}
var RETIRE = {
year: 2026,
minWageHourly: 10320,
benefitRate: 0.6,
lowerRate: 0.8,
maxHours: 8,
upperBaseDaily: 113500,
upperDaily: 68100,
prevUpperBaseDaily: 110000,
prevUpperDaily: 66000,
waitDays: 7,
claimMonths: 12,
minInsuredDays: 180,
insuredWindowMonths: 18,
partTimeWindowMonths: 24,
partTimeWeeklyHours: 15,
irpPensionRate: 0.7,
irpPensionRateMid: 0.6,
irpPensionRateLate: 0.5,
irpDeadlineDays: 60
};
var UNEMPLOYMENT_BANDS = [
{ key: 'lt1', band: '1년 미만', minYears: 0, maxYears: 1, under50: 120, senior: 120 },
{ key: '1to3', band: '1년 이상 ~ 3년 미만', minYears: 1, maxYears: 3, under50: 150, senior: 180 },
{ key: '3to5', band: '3년 이상 ~ 5년 미만', minYears: 3, maxYears: 5, under50: 180, senior: 210 },
{ key: '5to10', band: '5년 이상 ~ 10년 미만', minYears: 5, maxYears: 10, under50: 210, senior: 240 },
{ key: 'ge10', band: '10년 이상', minYears: 10, maxYears: null, under50: 240, senior: 270 }
];
var UNEMPLOYMENT_REASONS = {
involuntary: {
key: 'involuntary',
label: '권고사직·계약만료·정리해고 등 비자발적',
eligible: true,
note: '권고사직, 기간제 계약만료, 정리해고, 회사 폐업·도산 등은 원칙적으로 구직급여 수급 자격이 있습니다. 이직확인서의 이직 사유 코드도 확인하세요.'
},
voluntary: {
key: 'voluntary',
label: '자진퇴사 (자발적 이직)',
eligible: false,
note: '자진퇴사는 원칙적으로 수급 자격이 없습니다. 다만 임금체불·성희롱·질병·병역·배우자 전근 등 정당한 사유(고용보험법 시행규칙 별표 2)가 인정되면 수급할 수 있습니다.'
},
misconduct: {
key: 'misconduct',
label: '중대한 귀책사유로 해고',
eligible: false,
note: '중대한 귀책사유로 해고되면 수급 자격이 제한됩니다. 다만 그 사유만으로 해고한 것이 아니면 수급자격이 인정될 수 있어 고용센터 심사가 필요합니다.'
}
};
function unemploymentBandOf(insuredYears) {
var y = nonNeg(insuredYears);
for (var i = 0; i < UNEMPLOYMENT_BANDS.length; i++) {
var b = UNEMPLOYMENT_BANDS[i];
if (y >= b.minYears && (b.maxYears === null || y < b.maxYears)) return b;
}
return UNEMPLOYMENT_BANDS[UNEMPLOYMENT_BANDS.length - 1];
}
function retireWage3m(input) {
input = input || {};
var mode = input.wageMode === 'salary' ? 'salary' : 'total';
var annual = nonNeg(input.annualSalary);
var total = nonNeg(input.wage3m);
if (mode === 'salary') total = annual / 4;
return { mode: mode, wage3m: total, annualSalary: annual };
}
function retireSeveranceCalc(input) {
input = input || {};
var w = retireWage3m(input);
var r = severanceCalc({ startDate: input.startDate, endDate: input.endDate, wage3m: w.wage3m });
r.wageMode = w.mode;
r.annualSalary = won(w.annualSalary);
r.wage3mInput = won(w.wage3m);
var irpTax = won(r.incomeTax * RETIRE.irpPensionRate);
var irpLocal = won(r.localTax * RETIRE.irpPensionRate);
r.irpTaxLater = irpTax + irpLocal;
r.irpSaving = Math.max(0, r.totalTax - r.irpTaxLater);
if (w.mode === 'salary' && w.annualSalary <= 0 && r.valid) {
r.warnings = r.warnings.concat(['연봉을 입력하면 3개월 임금 총액을 자동으로 계산합니다.']);
}
return r;
}
function retireUnemploymentCalc(input) {
input = input || {};
var reasonKey = UNEMPLOYMENT_REASONS[input.leaveReason] ? input.leaveReason : 'involuntary';
var reason = UNEMPLOYMENT_REASONS[reasonKey];
var wage3m = nonNeg(input.wage3m);
var endMs = parseISODate(input.endDate);
var days3m = 90;
var periodStart = null;
var periodEnd = null;
if (endMs !== null) {
var startMs = addMonthsUTC(endMs, -3) + DAY_MS;
days3m = Math.floor((endMs - startMs) / DAY_MS) + 1;
if (days3m < 1) days3m = 90;
periodStart = formatISODate(startMs);
periodEnd = formatISODate(endMs);
}
var hoursRaw = toNum(input.dailyHours, RETIRE.maxHours);
var hours = Math.min(RETIRE.maxHours, Math.max(1, Math.ceil(hoursRaw || 1)));
var age = Math.max(0, toNum(input.age, 35));
var disabled = !!input.disabled;
var senior = age >= 50 || disabled;
var insuredYears = nonNeg(input.insuredYears);
var avgDaily = wage3m / days3m;
var baseDaily = Math.min(avgDaily, RETIRE.upperBaseDaily);
var benefit = baseDaily * RETIRE.benefitRate;
var lowerDaily = Math.round(RETIRE.minWageHourly * hours * RETIRE.lowerRate);
var upperDaily = RETIRE.upperDaily;
var daily = 0;
var applied = 'none';
if (wage3m > 0) {
if (avgDaily > RETIRE.upperBaseDaily) { daily = upperDaily; applied = 'upper'; }
else if (benefit < lowerDaily) { daily = lowerDaily; applied = 'lower'; }
else { daily = Math.floor(benefit); applied = 'base'; }
}
var band = unemploymentBandOf(insuredYears);
var days = unemploymentDays(insuredYears, senior);
var total = daily * days;
var warnings = [];
if (wage3m <= 0) warnings.push('이직 전 3개월 임금 총액을 입력하세요.');
if (endMs === null) warnings.push('이직일을 입력하면 3개월 일수(89~92일)를 반영합니다. 지금은 90일로 계산했습니다.');
if (!reason.eligible) warnings.push('이직 사유가 ' + reason.label + '이면 원칙적으로 구직급여를 받을 수 없습니다. 예외 사유에 해당하는지 고용센터에 확인하세요.');
if (insuredYears < 0.5) warnings.push('수급 자격에는 이직일 전 18개월 중 피보험단위기간 180일 이상이 필요합니다. 초단시간 근로자(주 15시간 미만)는 24개월을 기준으로 봅니다.');
if (hours < 8) warnings.push('1일 소정근로시간이 ' + hours + '시간이면 하한액은 ' + comma(lowerDaily) + '원으로 낮아집니다.');
return {
valid: wage3m > 0,
warnings: warnings,
leaveReason: reasonKey,
reasonLabel: reason.label,
eligibleByReason: reason.eligible,
reasonNote: reason.note,
age: age,
senior: senior,
disabled: disabled,
hours: hours,
insuredYears: insuredYears,
band: band,
wage3m: won(wage3m),
days3m: days3m,
periodStart: periodStart,
periodEnd: periodEnd,
avgDaily: avgDaily,
baseDaily: baseDaily,
benefit: benefit,
lowerDaily: lowerDaily,
upperDaily: upperDaily,
daily: daily,
applied: applied,
days: days,
total: total,
monthly30: daily * 30,
monthsApprox: days / 30,
waitDays: RETIRE.waitDays,
claimMonths: RETIRE.claimMonths,
minWageHourly: RETIRE.minWageHourly,
upperBaseDaily: RETIRE.upperBaseDaily
};
}
Calc.parseISODate = parseISODate;
Calc.formatISODate = formatISODate;
Calc.severanceCalc = severanceCalc;
Calc.serviceDeduction = serviceDeduction;
Calc.convertedSalaryDeduction = convertedSalaryDeduction;
Calc.unemploymentDays = unemploymentDays;
Calc.addMonthsUTC = addMonthsUTC;
Calc.RETIRE = RETIRE;
Calc.UNEMPLOYMENT_BANDS = UNEMPLOYMENT_BANDS;
Calc.UNEMPLOYMENT_REASONS = UNEMPLOYMENT_REASONS;
Calc.unemploymentBandOf = unemploymentBandOf;
Calc.retireWage3m = retireWage3m;
Calc.retireSeveranceCalc = retireSeveranceCalc;
Calc.retireUnemploymentCalc = retireUnemploymentCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
