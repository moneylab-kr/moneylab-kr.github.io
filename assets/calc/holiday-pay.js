/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, comma = S.comma;
var HOLIDAY_PAY = {
year: 2027,
minWage2027: 10700,
minWage2026: 10320,
monthHours: 209,
defaultDailyHours: 8,
maxHours: 24,
dayLimitHours: 8,
premiumRate: 50,
premiumOverRate: 100,
sourceNote: '우주항공청 2027년 월력요항(2026-06-29)',
lawNote: '근로기준법 제55조 제2항·제56조 제2항, 같은 법 시행령 제30조 제2항',
counts: { total: 24, weekday: 15, weekend: 9, substitute: 7, publicDays: 72, fiveDayOff: 119, longWeekends: 10 },
hoursGrid: [4, 6, 8, 9, 10, 12],
wageGrid: [10700, 12000, 15000, 20000, 30000],
holidays: [
{ date: '2027-01-01', label: '1월 1일', dow: '금', name: '신정', kind: '공휴일', memo: '새해 첫날' },
{ date: '2027-02-06', label: '2월 6일', dow: '토', name: '설날 연휴', kind: '공휴일', memo: '음력 12월 30일' },
{ date: '2027-02-07', label: '2월 7일', dow: '일', name: '설날', kind: '공휴일', memo: '음력 1월 1일' },
{ date: '2027-02-08', label: '2월 8일', dow: '월', name: '설날 연휴', kind: '공휴일', memo: '음력 1월 2일' },
{ date: '2027-02-09', label: '2월 9일', dow: '화', name: '대체공휴일(설날)', kind: '대체', memo: '설날이 일요일과 겹침' },
{ date: '2027-03-01', label: '3월 1일', dow: '월', name: '삼일절', kind: '국경일', memo: '국경일' },
{ date: '2027-05-01', label: '5월 1일', dow: '토', name: '노동절', kind: '공휴일', memo: '2026년부터 공휴일·토요일 겹침' },
{ date: '2027-05-03', label: '5월 3일', dow: '월', name: '대체공휴일(노동절)', kind: '대체', memo: '노동절이 토요일과 겹침' },
{ date: '2027-05-05', label: '5월 5일', dow: '수', name: '어린이날', kind: '공휴일', memo: '어린이날' },
{ date: '2027-05-13', label: '5월 13일', dow: '목', name: '부처님오신날', kind: '공휴일', memo: '음력 4월 8일' },
{ date: '2027-06-06', label: '6월 6일', dow: '일', name: '현충일', kind: '공휴일', memo: '일요일·대체공휴일 없음' },
{ date: '2027-07-17', label: '7월 17일', dow: '토', name: '제헌절', kind: '국경일', memo: '2026년부터 공휴일·토요일 겹침' },
{ date: '2027-07-19', label: '7월 19일', dow: '월', name: '대체공휴일(제헌절)', kind: '대체', memo: '제헌절이 토요일과 겹침' },
{ date: '2027-08-15', label: '8월 15일', dow: '일', name: '광복절', kind: '국경일', memo: '일요일과 겹침' },
{ date: '2027-08-16', label: '8월 16일', dow: '월', name: '대체공휴일(광복절)', kind: '대체', memo: '광복절이 일요일과 겹침' },
{ date: '2027-09-14', label: '9월 14일', dow: '화', name: '추석 연휴', kind: '공휴일', memo: '음력 8월 14일' },
{ date: '2027-09-15', label: '9월 15일', dow: '수', name: '추석', kind: '공휴일', memo: '음력 8월 15일' },
{ date: '2027-09-16', label: '9월 16일', dow: '목', name: '추석 연휴', kind: '공휴일', memo: '음력 8월 16일' },
{ date: '2027-10-03', label: '10월 3일', dow: '일', name: '개천절', kind: '국경일', memo: '일요일과 겹침' },
{ date: '2027-10-04', label: '10월 4일', dow: '월', name: '대체공휴일(개천절)', kind: '대체', memo: '개천절이 일요일과 겹침' },
{ date: '2027-10-09', label: '10월 9일', dow: '토', name: '한글날', kind: '국경일', memo: '토요일과 겹침' },
{ date: '2027-10-11', label: '10월 11일', dow: '월', name: '대체공휴일(한글날)', kind: '대체', memo: '한글날이 토요일과 겹침' },
{ date: '2027-12-25', label: '12월 25일', dow: '토', name: '기독탄신일', kind: '공휴일', memo: '성탄절·토요일 겹침' },
{ date: '2027-12-27', label: '12월 27일', dow: '월', name: '대체공휴일(기독탄신일)', kind: '대체', memo: '기독탄신일이 토요일과 겹침' }
],
longWeekends: [
{ name: '신정', period: '1월 1일(금)~1월 3일(일)', days: 3, reason: '신정 + 토·일' },
{ name: '설날', period: '2월 6일(토)~2월 9일(화)', days: 4, reason: '설 연휴 + 대체공휴일' },
{ name: '삼일절', period: '2월 27일(토)~3월 1일(월)', days: 3, reason: '3·1절' },
{ name: '노동절', period: '5월 1일(토)~5월 3일(월)', days: 3, reason: '노동절 + 대체공휴일' },
{ name: '제헌절', period: '7월 17일(토)~7월 19일(월)', days: 3, reason: '제헌절 + 대체공휴일' },
{ name: '광복절', period: '8월 14일(토)~8월 16일(월)', days: 3, reason: '광복절 + 대체공휴일' },
{ name: '추석', period: '9월 14일(화)~9월 16일(목)', days: 3, reason: '추석 연휴' },
{ name: '개천절', period: '10월 2일(토)~10월 4일(월)', days: 3, reason: '개천절 + 대체공휴일' },
{ name: '한글날', period: '10월 9일(토)~10월 11일(월)', days: 3, reason: '한글날 + 대체공휴일' },
{ name: '기독탄신일', period: '12월 25일(토)~12월 27일(월)', days: 3, reason: '성탄절 + 대체공휴일' }
],
presets: [
{ key: 'minwage', label: '최저시급 알바 · 8시간', payType: 'hourly', wage: 10700, hours: 8, dailyHours: 8, size: 'five' },
{ key: 'office', label: '월급 300만 · 8시간', payType: 'monthly', wage: 3000000, hours: 8, dailyHours: 8, size: 'five' },
{ key: 'over', label: '월급 400만 · 10시간', payType: 'monthly', wage: 4000000, hours: 10, dailyHours: 8, size: 'five' },
{ key: 'small', label: '5인 미만 · 시급 10,700', payType: 'hourly', wage: 10700, hours: 8, dailyHours: 8, size: 'small' }
]
};
function holidayPayCalc(input) {
input = input || {};
var payType = input.payType === 'monthly' ? 'monthly' : 'hourly';
var size = input.size === 'small' ? 'small' : 'five';
var wage = nonNeg(input.wage);
var hoursIn = nonNeg(input.hours);
var hours = Math.min(hoursIn, HOLIDAY_PAY.maxHours);
var dailyIn = toNum(input.dailyHours, HOLIDAY_PAY.defaultDailyHours);
if (dailyIn <= 0) dailyIn = HOLIDAY_PAY.defaultDailyHours;
var dailyHours = Math.min(dailyIn, 12);
var monthHours = HOLIDAY_PAY.monthHours;
var isFive = size === 'five';
var valid = wage > 0 && hours > 0;
var hourlyRaw = payType === 'monthly' ? wage / monthHours : wage;
var h1 = Math.min(hours, HOLIDAY_PAY.dayLimitHours);
var h2 = Math.max(0, hours - HOLIDAY_PAY.dayLimitHours);
var holidayPaidR = Math.round(hourlyRaw * dailyHours);
var workBaseR = Math.round(hourlyRaw * hours);
var premium1R = Math.round(hourlyRaw * h1 * HOLIDAY_PAY.premiumRate / 100);
var premium2R = Math.round(hourlyRaw * h2 * HOLIDAY_PAY.premiumOverRate / 100);
var premiumR = premium1R + premium2R;
var workTotalR = workBaseR + premiumR;
var hourlyTotalR = holidayPaidR + workTotalR;
var monthlyExtraR = premiumR;
var legal = isFive && valid;
var warnings = [];
if (wage <= 0) warnings.push('시급 또는 월 통상임금을 1원 이상 입력하세요.');
if (hours <= 0) warnings.push('공휴일 근무시간을 0보다 크게 입력하세요.');
if (hoursIn > HOLIDAY_PAY.maxHours) warnings.push('공휴일 근무시간은 최대 24시간까지 계산합니다.');
if (valid && !isFive) warnings.push('상시 5인 미만 사업장은 근로기준법 제55조 제2항·제56조가 적용되지 않아 관공서 공휴일 유급휴일과 휴일근로 가산수당(50%·100%)이 법정 의무가 아닙니다. 다만 5월 1일 노동절은 노동절 제정에 관한 법률로 사업장 규모와 무관하게 유급휴일이고(가산은 5인 이상만), 근로계약·취업규칙으로 정한 경우 그 기준을 따릅니다.');
if (valid && isFive && h2 > 0) warnings.push('8시간을 초과한 휴일근로는 초과분에 통상임금의 100%를 가산해 200%로 계산합니다(근로기준법 제56조 제2항 제2호).');
if (valid && payType === 'hourly' && wage < HOLIDAY_PAY.minWage2027) warnings.push('입력한 시급 ' + comma(wage) + '원은 2027년 최저임금 10,700원(고용노동부 고시 제2026-60호)보다 낮습니다.');
if (valid && payType === 'monthly' && wage < HOLIDAY_PAY.minWage2027 * monthHours) warnings.push('입력한 월 통상임금 ' + comma(wage) + '원은 2027년 최저임금 월 환산액 2,236,300원(10,700원 × 209시간)보다 낮습니다.');
var verdictKey = 'none', verdictLabel = '임금과 근무시간을 입력하세요';
var guideNote = payType === 'monthly'
? '월급제: 월급에 유급휴일 임금 100%가 이미 포함된 것으로 보고 월급 외 가산수당(8시간 이내 50%·초과 100%)만 계산합니다. 일부 사업장은 휴일근무 150%를 통째로 지급하기도 하니 근로계약·취업규칙을 확인하세요.'
: '시급·일급제: 공휴일에 쉬어도 유급휴일수당 100%(1일 소정근로시간)를 받고, 근무하면 유급휴일수당 100% + 휴일근무 150%(8시간 초과 200%)를 받습니다.';
if (valid) {
if (!isFive) { verdictKey = 'warn'; verdictLabel = '5인 미만 · 법정 휴일가산 없음'; }
else if (payType === 'monthly') { verdictKey = 'safe'; verdictLabel = h2 > 0 ? '월급제 · 월급 외 가산 50%·초과 100%' : '월급제 · 월급 외 가산 50%'; }
else { verdictKey = 'safe'; verdictLabel = h2 > 0 ? '시급제 · 8시간 초과 200% 포함' : '시급제 · 유급휴일 + 휴일근무 150%'; }
}
var total = legal ? (payType === 'hourly' ? hourlyTotalR : monthlyExtraR) : 0;
var hoursTable = [];
for (var i = 0; i < HOLIDAY_PAY.hoursGrid.length; i++) {
var hv = HOLIDAY_PAY.hoursGrid[i];
var t1 = Math.min(hv, HOLIDAY_PAY.dayLimitHours);
var t2 = Math.max(0, hv - HOLIDAY_PAY.dayLimitHours);
var tBase = Math.round(hourlyRaw * hv);
var tP1 = Math.round(hourlyRaw * t1 * HOLIDAY_PAY.premiumRate / 100);
var tP2 = Math.round(hourlyRaw * t2 * HOLIDAY_PAY.premiumOverRate / 100);
var tWork = tBase + tP1 + tP2;
hoursTable.push({
hours: hv, h1: t1, h2: t2, workBase: tBase, premium1: tP1, premium2: tP2,
premium: tP1 + tP2, workTotal: tWork,
hourlyTotal: Math.round(hourlyRaw * dailyHours) + tWork,
monthlyExtra: tP1 + tP2,
isCurrent: Math.abs(hv - hours) < 1e-9
});
}
var wageTable = [];
var nearest = -1, nearestGap = Infinity;
for (var w = 0; w < HOLIDAY_PAY.wageGrid.length; w++) {
var gap = Math.abs(HOLIDAY_PAY.wageGrid[w] - hourlyRaw);
if (gap < nearestGap) { nearestGap = gap; nearest = w; }
}
for (var w2 = 0; w2 < HOLIDAY_PAY.wageGrid.length; w2++) {
var ww = HOLIDAY_PAY.wageGrid[w2];
wageTable.push({
wage: ww,
workBase: Math.round(ww * 8),
premium: Math.round(ww * 4),
workTotal: Math.round(ww * 12),
holidayPaid: Math.round(ww * HOLIDAY_PAY.defaultDailyHours),
hourlyTotal: Math.round(ww * (HOLIDAY_PAY.defaultDailyHours + 12)),
isCurrent: w2 === nearest
});
}
return {
valid: valid, payType: payType, size: size, isFive: isFive, legal: legal,
wage: wage, hours: hours, hoursInput: hoursIn, dailyHours: dailyHours,
hourly: Math.round(hourlyRaw), hourlyRaw: hourlyRaw,
h1: h1, h2: h2,
holidayPaid: legal ? holidayPaidR : 0,
workBase: legal ? workBaseR : 0,
premium1: legal ? premium1R : 0,
premium2: legal ? premium2R : 0,
premium: legal ? premiumR : 0,
workTotal: legal ? workTotalR : 0,
hourlyTotal: legal ? hourlyTotalR : 0,
monthlyExtra: legal ? monthlyExtraR : 0,
contractRef: Math.round(hourlyRaw * hours),
total: total,
hoursTable: hoursTable, wageTable: wageTable,
verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings, guideNote: guideNote,
minWage: HOLIDAY_PAY.minWage2027, monthHours: monthHours
};
}
Calc.HOLIDAY_PAY = HOLIDAY_PAY;
Calc.holidayPayCalc = holidayPayCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
