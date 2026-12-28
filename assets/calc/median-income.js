/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won;
var MEDIAN_INCOME = {
years: {
'2026': { label: '2026년', source: '보건복지부 고시 제2025-135호',
base: [0, 2564238, 4199292, 5359036, 6494738, 7556719, 8555952, 9515150], step: 959198 },
'2027': { label: '2027년', source: '보건복지부 고시 제2026-157호',
base: [0, 2736042, 4480645, 5718091, 6929885, 8063019, 9129201, 10152665], step: 1023464 }
},
rates: [
{ key: 'basic', pct: 32, label: '생계급여', full: '생계급여 대상' },
{ key: 'medical', pct: 40, label: '의료급여', full: '의료급여 대상' },
{ key: 'housing', pct: 48, label: '주거급여', full: '주거급여 대상' },
{ key: 'education', pct: 50, label: '교육급여·차상위', full: '교육급여·차상위 구간' },
{ key: 'b60', pct: 60, label: '60% 이하', full: '중위 60% 이하 구간' },
{ key: 'b100', pct: 100, label: '100% 이하', full: '중위 100% 이하 구간' },
{ key: 'b150', pct: 150, label: '150% 이하', full: '중위 150% 이하 구간' }
],
maxHousehold: 10
};
function medianIncomeBase(yearKey, household) {
var y = MEDIAN_INCOME.years[String(yearKey)] || MEDIAN_INCOME.years['2027'];
var n = Math.floor(toNum(household, 1));
if (!(n >= 1)) n = 1;
if (n > MEDIAN_INCOME.maxHousehold) n = MEDIAN_INCOME.maxHousehold;
if (n <= 7) return y.base[n];
return y.base[7] + y.step * (n - 7);
}
function medianIncomeThreshold(yearKey, household, pct) {
var base = medianIncomeBase(yearKey, household);
return Math.round(base * toNum(pct, 0) / 100);
}
function medianIncomeCalc(input) {
input = input || {};
var yearKey = String(input.year) === '2026' ? '2026' : '2027';
var otherKey = yearKey === '2027' ? '2026' : '2027';
var y = MEDIAN_INCOME.years[yearKey];
var household = Math.floor(toNum(input.household, 1));
if (!(household >= 1)) household = 1;
if (household > MEDIAN_INCOME.maxHousehold) household = MEDIAN_INCOME.maxHousehold;
var income = won(nonNeg(input.income));
if (income <= 0) return { valid: false, reason: 'income' };
var base = medianIncomeBase(yearKey, household);
var baseOther = medianIncomeBase(otherKey, household);
var raiseAmount = base - baseOther;
var raisePct = Math.round((base / baseOther - 1) * 1000) / 10;
var thresholds = {};
var eligible = {};
for (var i = 0; i < MEDIAN_INCOME.rates.length; i++) {
var r = MEDIAN_INCOME.rates[i];
thresholds[r.key] = medianIncomeThreshold(yearKey, household, r.pct);
eligible[r.key] = income <= thresholds[r.key];
}
eligible.semi = income <= thresholds.education;
var ratioPct = Math.round((income / base * 100) * 10) / 10;
var bandIndex = -1;
for (var b = 0; b < MEDIAN_INCOME.rates.length; b++) {
if (eligible[MEDIAN_INCOME.rates[b].key]) { bandIndex = b; break; }
}
var band = bandIndex >= 0 ? MEDIAN_INCOME.rates[bandIndex] : null;
var bandKey = band ? band.key : 'over';
var bandLabel = band ? band.full : '중위 150% 초과';
var bandPct = band ? band.pct : null;
var bandThreshold = band ? thresholds[band.key] : thresholds.b150;
var nextPct = null, nextThreshold = null, nextGap = null, nextLabel = null;
if (bandIndex >= 0 && bandIndex < MEDIAN_INCOME.rates.length - 1) {
var nb = MEDIAN_INCOME.rates[bandIndex + 1];
nextPct = nb.pct;
nextThreshold = thresholds[nb.key];
nextGap = Math.max(0, nextThreshold - income);
nextLabel = nb.label;
} else if (bandIndex === -1) {
nextPct = 150;
nextThreshold = thresholds.b150;
nextGap = 0;
nextLabel = '150% 이하';
}
var verdictKey = bandIndex === -1 ? 'over' : (bandIndex <= 2 ? 'safe' : 'warn');
var verdictLabel = bandLabel;
var youthPct = yearKey === '2026' ? 60 : 100;
var youthThreshold = medianIncomeThreshold(yearKey, household, youthPct);
var welfare = eligible.basic || eligible.medical || eligible.housing || eligible.education;
var programs = [
{ key: 'basic', name: '생계급여', pct: 32, threshold: thresholds.basic, ok: eligible.basic,
desc: '소득인정액이 선정기준 이하이면 생계급여 = 선정기준액 − 소득인정액. 부양의무자 연 소득 1.3억·일반재산 12억 초과 시 제외.' },
{ key: 'medical', name: '의료급여', pct: 40, threshold: thresholds.medical, ok: eligible.medical,
desc: '소득인정액이 선정기준 이하이고 부양의무자 기준을 충족하면 의료비 본인부담금 외 비용 지원.' },
{ key: 'housing', name: '주거급여', pct: 48, threshold: thresholds.housing, ok: eligible.housing,
desc: '부양의무자 기준 없이 소득인정액만 봅니다. 임차가구는 월차임(임차급여), 자가가구는 보수(수선유지급여).' },
{ key: 'education', name: '교육급여', pct: 50, threshold: thresholds.education, ok: eligible.education,
desc: '부양의무자 기준 없음. 초·중·고 자녀가 있으면 교육활동지원비·입학금·수업료 지원.' },
{ key: 'semi', name: '차상위계층', pct: 50, threshold: thresholds.education, ok: eligible.semi,
desc: '수급자가 아니면서 소득인정액이 중위 50% 이하 — 차상위 본인부담경감, 통신·전기요금 감면, 문화누리카드 등.' },
{ key: 'job', name: '국민취업지원제도 I유형', pct: 60, threshold: thresholds.b60, ok: eligible.b60,
desc: '중위 60% 이하 등 요건을 갖춘 구직자에게 취업지원서비스와 수당 지원(연령·취업경험 등 추가 요건 확인).' },
{ key: 'youth', name: yearKey === '2026' ? '청년월세 지원 (2026년 기준)' : '청년월세 지원 (2027년 기준)',
pct: youthPct, threshold: youthThreshold, ok: income <= youthThreshold,
desc: yearKey === '2026'
? '청년가구 60% 이하·원가구 100% 이하, 19~34세 무주택·보증금 5천만·월세 60만 원 이하. 월 최대 20만 원×24개월.'
: '2027년은 1인 가구 기준 월 274만 원(중위 100%) 이하로 완화(국토교통부 확정 예산 설명). 원가구 140%·재산 기준은 사업안이므로 모집공고에서 최종 확인.' },
{ key: 'culture', name: '문화누리카드', pct: 50, threshold: thresholds.education, ok: eligible.semi,
desc: '기초수급자·차상위(중위 50% 이하) 대상. 2026년 1인당 연 15만 원.' },
{ key: 'energy', name: '에너지바우처', pct: null, threshold: null, ok: welfare,
desc: '생계·의료·주거·교육급여 수급자 중 노인·영유아·장애인·임산부·중증질환·한부모·다자녀 세대(차상위는 연탄전환만).' },
{ key: 'pension', name: '기초연금', pct: null, threshold: null, ok: null,
desc: '만 65세 이상 + 소득인정액 선정기준액 이하(2026년 단독 월 247만·부부 395.2만 원, 2027년 고시 전).' },
{ key: 'eitc', name: '근로장려금·자녀장려금', pct: null, threshold: null, ok: null,
desc: '중위소득 기준이 아닙니다. 가구 합산소득과 재산(2.4억 원 등) 기준 — 근로·자녀장려금 계산기에서 확인하세요.' }
];
var warnings = [];
if (household > 7) {
warnings.push('7인 초과 가구는 「7인 기준 중위소득 + (7인−6인 차액) × 초과 인원」으로 계산했습니다.');
}
if (bandIndex === 3) {
warnings.push('주거급여(48%)는 넘지만 50% 이하입니다 — 교육급여·차상위계층 기준 안에 듭니다. 차상위는 수급자가 아닐 때 인정됩니다.');
}
if (bandIndex === -1 && income <= Math.round(thresholds.b150 * 1.05)) {
warnings.push('중위 150% 기준을 조금 넘었습니다. 일부 지자체·복지사업은 150% 초과도 기준으로 삼으니 지자체 안내를 확인하세요.');
}
return {
valid: true,
year: yearKey,
yearLabel: y.label,
source: y.source,
otherYear: otherKey,
otherLabel: MEDIAN_INCOME.years[otherKey].label,
household: household,
base: base,
baseOther: baseOther,
raiseAmount: raiseAmount,
raisePct: raisePct,
income: income,
ratioPct: ratioPct,
thresholds: thresholds,
eligible: eligible,
bandKey: bandKey,
bandLabel: bandLabel,
bandPct: bandPct,
bandThreshold: bandThreshold,
nextPct: nextPct,
nextThreshold: nextThreshold,
nextGap: nextGap,
nextLabel: nextLabel,
verdictKey: verdictKey,
verdictLabel: verdictLabel,
programs: programs,
warnings: warnings
};
}
Calc.MEDIAN_INCOME = MEDIAN_INCOME;
Calc.medianIncomeBase = medianIncomeBase;
Calc.medianIncomeThreshold = medianIncomeThreshold;
Calc.medianIncomeCalc = medianIncomeCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
