/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won;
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
var ANNUAL_LEAVE = {
maxYears: 60,
firstYearMaxDays: 11,
baseDays: 15,
maxDays: 25,
defaultMonthHours: 209,
maxMonthHours: 400,
maxDayHours: 24,
maxUnusedDays: 60,
maxWage: 1000000000000
};
function alDaysInMonth(y, m) { /* m: 1~12 */ return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
function alAddMonths(ms, n) {
var d = new Date(ms);
var y = d.getUTCFullYear();
var m = d.getUTCMonth();
var day = d.getUTCDate();
var total = m + n;
var ny = y + Math.floor(total / 12);
var nm = ((total % 12) + 12) % 12;
var nd = Math.min(day, alDaysInMonth(ny, nm + 1));
return Date.UTC(ny, nm, nd);
}
function alAddYears(ms, n) { return alAddMonths(ms, n * 12); }
function annualLeaveDaysOf(years) {
var y = Math.floor(toNum(years, 0));
if (y < 1) return 0;
var days = ANNUAL_LEAVE.baseDays + Math.floor((y - 1) / 2);
if (days > ANNUAL_LEAVE.maxDays) days = ANNUAL_LEAVE.maxDays;
return days;
}
function annualLeaveAccrual(hire, base) {
var hireMs = parseISODate(hire);
var baseMs = parseISODate(base);
if (hireMs === null || baseMs === null || baseMs < hireMs) return { valid: false };
var fullYears = 0;
var guard = 0;
while (guard < ANNUAL_LEAVE.maxYears && alAddYears(hireMs, fullYears + 1) <= baseMs) {
fullYears++;
guard++;
}
var anchor = alAddYears(hireMs, fullYears);
var fullMonths = 0;
while (fullMonths < 11 && alAddMonths(anchor, fullMonths + 1) <= baseMs) fullMonths++;
var monthAnchor = alAddMonths(anchor, fullMonths);
var extraDays = Math.floor((baseMs - monthAnchor) / DAY_MS);
var firstYear = fullYears < 1;
var accruedDays;
var periodStartMs;
var nextMs;
if (firstYear) {
var monthsElapsed = 0;
while (monthsElapsed < 11 && alAddMonths(hireMs, monthsElapsed + 1) <= baseMs) monthsElapsed++;
accruedDays = Math.min(ANNUAL_LEAVE.firstYearMaxDays, monthsElapsed);
periodStartMs = hireMs;
nextMs = alAddYears(hireMs, 1);
} else {
accruedDays = annualLeaveDaysOf(fullYears);
periodStartMs = alAddYears(hireMs, fullYears);
nextMs = alAddYears(hireMs, fullYears + 1);
}
return {
valid: true,
hire: formatISODate(hireMs),
base: formatISODate(baseMs),
firstYear: firstYear,
anniversaryCount: fullYears,
accruedDays: accruedDays,
nextAccrualDays: annualLeaveDaysOf(fullYears + 1),
periodStart: formatISODate(periodStartMs),
periodEnd: formatISODate(nextMs - DAY_MS),
nextAccrualDate: formatISODate(nextMs),
daysToNext: Math.floor((nextMs - baseMs) / DAY_MS),
serviceYears: fullYears,
serviceMonths: fullMonths,
serviceDays: extraDays,
totalDays: Math.floor((baseMs - hireMs) / DAY_MS)
};
}
function annualLeavePayCalc(input) {
input = input || {};
var hire = String(input.hire == null ? '' : input.hire).trim();
var base = String(input.base == null ? '' : input.base).trim();
var mode = input.mode === 'daily' ? 'daily' : 'monthly';
var dayHours = toNum(input.dayHours, 8);
if (!(dayHours > 0)) dayHours = 8;
if (dayHours > ANNUAL_LEAVE.maxDayHours) dayHours = ANNUAL_LEAVE.maxDayHours;
var monthHours = toNum(input.monthHours, ANNUAL_LEAVE.defaultMonthHours);
if (!(monthHours > 0)) monthHours = ANNUAL_LEAVE.defaultMonthHours;
if (monthHours > ANNUAL_LEAVE.maxMonthHours) monthHours = ANNUAL_LEAVE.maxMonthHours;
var monthlyWage = Math.min(nonNeg(input.monthlyWage), ANNUAL_LEAVE.maxWage);
var dailyWageInput = Math.min(nonNeg(input.dailyWage), ANNUAL_LEAVE.maxWage);
var unusedRaw = toNum(input.unusedDays, 0);
if (unusedRaw < 0) unusedRaw = 0;
if (unusedRaw > ANNUAL_LEAVE.maxUnusedDays) unusedRaw = ANNUAL_LEAVE.maxUnusedDays;
var unusedDays = Math.round(unusedRaw * 10) / 10;
var size = input.size === 'underFive' ? 'underFive' : 'fivePlus';
var promote = !!input.promote;
var quit = !!input.quit;
var acc = annualLeaveAccrual(hire, base);
var wage = mode === 'daily' ? dailyWageInput : monthlyWage;
var valid = acc.valid && wage > 0;
var hourlyWage = mode === 'daily' ? (dailyWageInput / dayHours) : (monthlyWage / monthHours);
var dailyWage = mode === 'daily' ? dailyWageInput : hourlyWage * dayHours;
var monthlyWageEquiv = mode === 'daily' ? (dailyWageInput * monthHours / dayHours) : monthlyWage;
if (!valid) {
var invalidReason = !acc.valid
? ((parseISODate(hire) === null || parseISODate(base) === null) ? 'date' : 'order')
: 'wage';
return {
valid: false,
reason: invalidReason,
hire: hire,
base: base,
mode: mode,
dayHours: dayHours,
monthHours: monthHours,
unusedDays: unusedDays,
size: size,
promote: promote,
quit: quit,
accruedDays: acc.valid ? acc.accruedDays : 0,
firstYear: acc.valid ? acc.firstYear : false,
serviceYears: acc.valid ? acc.serviceYears : 0,
serviceMonths: acc.valid ? acc.serviceMonths : 0,
serviceDays: acc.valid ? acc.serviceDays : 0,
hourlyWage: 0,
hourlyWageWon: 0,
dailyWage: 0,
dailyWageWon: 0,
monthlyWageEquiv: 0,
annualLeavePay: 0,
usedDays: 0,
overAccrued: false,
verdict: '—',
verdictKey: 'none',
verdictLabel: '—',
warnings: []
};
}
var dailyWageWon = won(dailyWage);
var pay = won(dailyWageWon * unusedDays);
var usedDays = Math.max(0, Math.round((acc.accruedDays - unusedDays) * 10) / 10);
var overAccrued = unusedDays > acc.accruedDays;
var verdictKey = 'good';
var verdictLabel = '청구 가능';
if (size === 'underFive') {
verdictKey = 'over';
verdictLabel = '5인 미만 제외';
} else if (unusedDays <= 0) {
verdictKey = 'warn';
verdictLabel = '미사용 없음';
} else if (quit) {
verdictKey = 'good';
verdictLabel = '퇴직 정산 대상';
} else if (promote) {
verdictKey = 'warn';
verdictLabel = '사용촉진 주의';
}
var warnings = [];
if (size === 'underFive') {
warnings.push('상시 5명 미만 사업장은 근로기준법 제60조 연차 유급휴가 의무가 적용되지 않습니다(근로기준법 제11조). 취업규칙·근로계약에서 정한 휴가가 있으면 그 기준으로 계산하세요.');
}
if (acc.firstYear) {
warnings.push('입사 1년 미만은 매월 개근 시 1일씩 최대 11일이 발생하고, 입사일로부터 1년 안에 쓰지 않으면 소멸합니다. 1년이 되는 날 새로 15일이 발생합니다.');
}
if (overAccrued) {
warnings.push('미사용 연차 ' + unusedDays + '일이 이번 연차연도 발생 일수 ' + acc.accruedDays + '일보다 많습니다. 회계연도 기준이거나 이월된 연차가 있다면 발생 일수를 확인하세요.');
}
if (promote && !quit && unusedDays > 0) {
warnings.push('회사가 근로기준법 제61조 사용촉진 절차(서면 촉구·통보)를 적법하게 마쳤다면 쓰지 않은 연차의 보상 의무가 없습니다. 절차 없이 소멸시켰다면 수당을 청구할 수 있습니다.');
}
if (!promote && unusedDays > 0 && !quit && size !== 'underFive') {
warnings.push('재직 중 미사용 연차는 발생일로부터 1년이 지나면 소멸합니다. 회사의 사용촉진이 없었다면 미사용 연차수당을 청구할 수 있고, 청구권 소멸시효는 3년입니다.');
}
if (quit && unusedDays > 0) {
warnings.push('퇴사하면 남은 연차는 수당으로 정산받습니다. 퇴직일부터 14일 이내 지급이 원칙입니다(근로기준법 제36조).');
}
if (dayHours !== 8 || monthHours !== ANNUAL_LEAVE.defaultMonthHours) {
warnings.push('소정근로시간을 기본값(1일 8시간·월 209시간)과 다르게 적용했습니다. 단시간·교대 근무는 실제 소정근로시간을 넣으세요.');
}
return {
valid: true,
hire: acc.hire,
base: acc.base,
mode: mode,
dayHours: dayHours,
monthHours: monthHours,
monthlyWage: monthlyWage,
dailyWageInput: dailyWageInput,
unusedDays: unusedDays,
size: size,
promote: promote,
quit: quit,
firstYear: acc.firstYear,
anniversaryCount: acc.anniversaryCount,
accruedDays: acc.accruedDays,
usedDays: usedDays,
overAccrued: overAccrued,
periodStart: acc.periodStart,
periodEnd: acc.periodEnd,
nextAccrualDate: acc.nextAccrualDate,
nextAccrualDays: acc.nextAccrualDays,
daysToNext: acc.daysToNext,
serviceYears: acc.serviceYears,
serviceMonths: acc.serviceMonths,
serviceDays: acc.serviceDays,
totalDays: acc.totalDays,
hourlyWage: hourlyWage,
hourlyWageWon: won(hourlyWage),
dailyWage: dailyWage,
dailyWageWon: dailyWageWon,
monthlyWageEquiv: won(monthlyWageEquiv),
annualLeavePay: pay,
verdict: verdictLabel,
verdictKey: verdictKey,
verdictLabel: verdictLabel,
warnings: warnings
};
}
Calc.parseISODate = parseISODate;
Calc.formatISODate = formatISODate;
Calc.ANNUAL_LEAVE = ANNUAL_LEAVE;
Calc.annualLeaveDaysOf = annualLeaveDaysOf;
Calc.annualLeaveAccrual = annualLeaveAccrual;
Calc.annualLeavePayCalc = annualLeavePayCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
