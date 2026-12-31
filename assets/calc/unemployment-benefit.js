/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, comma = S.comma;
var UNEMPLOYMENT_BANDS = [
{ key: 'lt1', band: '1년 미만', minYears: 0, maxYears: 1, under50: 120, senior: 120 },
{ key: '1to3', band: '1년 이상 ~ 3년 미만', minYears: 1, maxYears: 3, under50: 150, senior: 180 },
{ key: '3to5', band: '3년 이상 ~ 5년 미만', minYears: 3, maxYears: 5, under50: 180, senior: 210 },
{ key: '5to10', band: '5년 이상 ~ 10년 미만', minYears: 5, maxYears: 10, under50: 210, senior: 240 },
{ key: 'ge10', band: '10년 이상', minYears: 10, maxYears: null, under50: 240, senior: 270 }
];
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
function unemploymentBenefitYearOf(v) {
var y = Math.round(toNum(v, 2027));
return y === 2026 ? 2026 : 2027;
}
function unemploymentBenefitBandOf(key) {
for (var i = 0; i < UNEMPLOYMENT_BANDS.length; i++) {
if (UNEMPLOYMENT_BANDS[i].key === key) return UNEMPLOYMENT_BANDS[i];
}
return UNEMPLOYMENT_BANDS[1];
}
function unemploymentBenefitDailyOf(year, avgDaily, hours) {
var cfg = UNEMPLOYMENT_BENEFIT.years[year === 2027 ? 2027 : 2026];
var h = Math.min(UNEMPLOYMENT_BENEFIT.maxHours, Math.max(1, Math.ceil(toNum(hours, UNEMPLOYMENT_BENEFIT.maxHours))));
var lowerDaily = Math.round(cfg.minWageHourly * h * cfg.lowerRate);
var upperDaily = cfg.upperDaily;
var raw = avgDaily * cfg.benefitRate;
var sixtyDaily = Math.floor(raw);
var daily = 0;
var applied = 'none';
if (avgDaily > 0) {
if (raw > upperDaily) { daily = upperDaily; applied = 'upper'; }
else if (raw < lowerDaily) { daily = lowerDaily; applied = 'lower'; }
else { daily = sixtyDaily; applied = 'base'; }
}
return {
year: cfg.year, minWageHourly: cfg.minWageHourly, hours: h,
lowerDaily: lowerDaily, upperDaily: upperDaily, sixtyDaily: sixtyDaily,
daily: daily, applied: applied
};
}
function unemploymentBenefitCalc(input) {
input = input || {};
var year = unemploymentBenefitYearOf(input.year);
var senior = !!input.senior;
var band = unemploymentBenefitBandOf(input.band);
var hours = Math.min(UNEMPLOYMENT_BENEFIT.maxHours, Math.max(1, Math.ceil(toNum(input.hours, UNEMPLOYMENT_BENEFIT.maxHours))));
var monthlyWage = Math.min(nonNeg(input.monthlyWage), UNEMPLOYMENT_BENEFIT.maxWage);
var valid = monthlyWage > 0;
var avgDaily = monthlyWage / 30;
var days = senior ? band.senior : band.under50;
var d26 = unemploymentBenefitDailyOf(2026, avgDaily, hours);
var d27 = unemploymentBenefitDailyOf(2027, avgDaily, hours);
var cur = year === 2027 ? d27 : d26;
var cfg = UNEMPLOYMENT_BENEFIT.years[year];
var appliedLabels = { none: '월급 입력 전', base: '평균임금 60%', lower: '하한액 적용', upper: '상한액 적용' };
var appliedLabel = appliedLabels[cur.applied] || appliedLabels.none;
var verdictKey = 'none';
var verdictLabel = '월급을 입력하세요';
if (valid) {
verdictKey = cur.applied;
verdictLabel = appliedLabel + ' · ' + comma(cur.daily) + '원';
}
var warnings = [];
if (!valid) {
warnings.push('퇴직 전 3개월 월 평균임금(세전)을 입력하면 1일 구직급여를 바로 계산합니다.');
} else if (cur.applied === 'lower') {
warnings.push('평균임금의 60%(' + comma(cur.sixtyDaily) + '원)가 하한액보다 낮아 하한액 ' + comma(cur.lowerDaily) + '원이 적용됩니다.');
} else if (cur.applied === 'upper') {
warnings.push('평균임금의 60%(' + comma(cur.sixtyDaily) + '원)가 상한액을 넘어 상한액 ' + comma(cur.upperDaily) + '원이 적용됩니다.');
}
if (hours < 8) {
var full8 = Math.round(cfg.minWageHourly * 8 * cfg.lowerRate);
warnings.push('1일 소정근로시간이 ' + hours + '시간이면 하한액도 그 시간에 비례해 ' + comma(cur.lowerDaily) + '원으로 낮아집니다(' + year + '년 8시간 하한 ' + comma(full8) + '원).');
}
if (year === 2027) {
warnings.push('2027년 1월 1일 이후 이직자 기준입니다. 상한액 70,568원은 고용보험법 시행령 제68조제1항(대통령령 제37052호, 2026-12-31 공포 · 2027-01-01 시행)의 산식(최저임금 10,700원 × 8시간 × 1.374 = 117,614.4원의 60% = 70,568.64원, 원 미만 절사)으로 계산한 금액입니다. 2026년 12월 31일까지 이직했다면 종전 상한 68,100원이 적용됩니다(부칙 제2조).');
}
if (band.key === 'lt1') {
warnings.push('피보험기간 1년 미만은 소정급여일수가 120일입니다. 수급 자격에는 이직일 전 18개월 중 피보험단위기간 180일 이상이 필요합니다.');
}
warnings.push('자진퇴사(자발적 이직)는 원칙적으로 수급 자격이 없습니다. 임금체불·성희롱·질병 등 정당한 사유(고용보험법 시행규칙 별표 2)가 인정되면 받을 수 있고, 수급자격은 이직일 다음 날부터 12개월 안에 신청해야 합니다.');
var nearest = -1, nearestGap = Infinity;
var focus = valid ? monthlyWage : 0;
var i, j;
for (i = 0; i < UNEMPLOYMENT_BENEFIT.wageGrid.length; i++) {
var g = Math.abs(UNEMPLOYMENT_BENEFIT.wageGrid[i] - focus);
if (g < nearestGap) { nearestGap = g; nearest = i; }
}
var wageTable = [];
for (j = 0; j < UNEMPLOYMENT_BENEFIT.wageGrid.length; j++) {
var w = UNEMPLOYMENT_BENEFIT.wageGrid[j];
var w26 = unemploymentBenefitDailyOf(2026, w / 30, 8);
var w27 = unemploymentBenefitDailyOf(2027, w / 30, 8);
wageTable.push({
wage: w, daily2026: w26.daily, applied2026: w26.applied,
daily2027: w27.daily, applied2027: w27.applied,
isCurrent: valid && j === nearest
});
}
var hourTable = [];
for (i = 0; i < UNEMPLOYMENT_BENEFIT.hourGrid.length; i++) {
var hh = UNEMPLOYMENT_BENEFIT.hourGrid[i];
hourTable.push({
hours: hh,
lower2026: Math.round(UNEMPLOYMENT_BENEFIT.years[2026].minWageHourly * hh * 0.8),
lower2027: Math.round(UNEMPLOYMENT_BENEFIT.years[2027].minWageHourly * hh * 0.8),
isCurrent: hh === hours
});
}
return {
valid: valid, year: year, senior: senior, bandKey: band.key, bandLabel: band.band,
hours: hours, monthlyWage: monthlyWage, avgDaily: avgDaily, days: days,
minWageHourly: cfg.minWageHourly, benefitRate: cfg.benefitRate,
lowerDaily: cur.lowerDaily, upperDaily: cur.upperDaily, sixtyDaily: cur.sixtyDaily,
daily: cur.daily, applied: cur.applied, appliedLabel: appliedLabel,
verdictKey: verdictKey, verdictLabel: verdictLabel,
monthly30: cur.daily * 30, total: cur.daily * days,
waitDays: UNEMPLOYMENT_BENEFIT.waitDays, claimMonths: UNEMPLOYMENT_BENEFIT.claimMonths,
upperRule: cfg.upperRule, upperBaseDaily: cfg.upperBaseDaily,
daily2026: d26.daily, daily2027: d27.daily,
applied2026: d26.applied, applied2027: d27.applied,
lowerDaily2026: d26.lowerDaily, upperDaily2026: d26.upperDaily,
lowerDaily2027: d27.lowerDaily, upperDaily2027: d27.upperDaily,
monthly2026: d26.daily * 30, monthly2027: d27.daily * 30,
total2026: d26.daily * days, total2027: d27.daily * days,
diffDaily: d27.daily - d26.daily, diffMonthly: (d27.daily - d26.daily) * 30,
diffTotal: (d27.daily - d26.daily) * days,
wageTable: wageTable, hourTable: hourTable, warnings: warnings
};
}
Calc.UNEMPLOYMENT_BANDS = UNEMPLOYMENT_BANDS;
Calc.UNEMPLOYMENT_BENEFIT = UNEMPLOYMENT_BENEFIT;
Calc.unemploymentBenefitYearOf = unemploymentBenefitYearOf;
Calc.unemploymentBenefitBandOf = unemploymentBenefitBandOf;
Calc.unemploymentBenefitDailyOf = unemploymentBenefitDailyOf;
Calc.unemploymentBenefitCalc = unemploymentBenefitCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
