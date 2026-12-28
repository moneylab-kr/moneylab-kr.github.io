/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, incomeTaxBracketOf = S.incomeTaxBracketOf;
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
var UNEMPLOYMENT = {
year: 2026,
minWageHourly: 10320,
benefitRate: 0.6,
lowerRate: 0.8,
maxHours: 8,
upperDaily: 68100,
upperBaseDaily: 113500,
waitDays: 7
};
function unemploymentDays(years, senior) {
var y = nonNeg(years);
if (y < 1) return 120;
if (y < 3) return senior ? 180 : 150;
if (y < 5) return senior ? 210 : 180;
if (y < 10) return senior ? 240 : 210;
return senior ? 270 : 240;
}
function unemploymentCalc(input) {
input = input || {};
var wage = nonNeg(input.monthlyWage);
var hoursRaw = toNum(input.dailyHours, UNEMPLOYMENT.maxHours);
var hours = Math.min(UNEMPLOYMENT.maxHours, Math.max(1, Math.ceil(hoursRaw || 1)));
var age = Math.max(0, toNum(input.age, 35));
var disabled = !!input.disabled;
var senior = age >= 50 || disabled;
var insuredYears = nonNeg(input.insuredYears);
var avgDaily = wage / 30;
var baseDaily = avgDaily * UNEMPLOYMENT.benefitRate;
var lowerDaily = Math.round(UNEMPLOYMENT.minWageHourly * hours * UNEMPLOYMENT.lowerRate);
var upperDaily = UNEMPLOYMENT.upperDaily;
var daily = 0;
var applied = 'none';
if (wage > 0) {
if (baseDaily > upperDaily) {
daily = upperDaily;
applied = 'upper';
} else if (baseDaily < lowerDaily) {
daily = lowerDaily;
applied = 'lower';
} else {
daily = Math.floor(baseDaily);
applied = 'base';
}
}
var days = unemploymentDays(insuredYears, senior);
var total = daily * days;
return {
valid: wage > 0,
age: age,
senior: senior,
disabled: disabled,
hours: hours,
insuredYears: insuredYears,
monthlyWage: won(wage),
avgDaily: avgDaily,
baseDaily: baseDaily,
lowerDaily: lowerDaily,
upperDaily: upperDaily,
daily: daily,
applied: applied,
days: days,
total: total,
monthly30: daily * 30,
waitDays: UNEMPLOYMENT.waitDays,
minWageHourly: UNEMPLOYMENT.minWageHourly
};
}
Calc.parseISODate = parseISODate;
Calc.formatISODate = formatISODate;
Calc.UNEMPLOYMENT = UNEMPLOYMENT;
Calc.severanceCalc = severanceCalc;
Calc.serviceDeduction = serviceDeduction;
Calc.convertedSalaryDeduction = convertedSalaryDeduction;
Calc.unemploymentDays = unemploymentDays;
Calc.unemploymentCalc = unemploymentCalc;
Calc.addMonthsUTC = addMonthsUTC;
})(typeof globalThis !== 'undefined' ? globalThis : this);
