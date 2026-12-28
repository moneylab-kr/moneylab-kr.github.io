/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, won = S.won, comma = S.comma;
var CONGRAT = {
events: {
wedding: {
key: 'wedding', label: '축의금', title: '결혼식 축의금', korean: '축 결혼',
mealCut: 50000, absentRate: 0.6,
envelope: '祝 結婚 · 축 결혼', envelopeAlt: '祝 華婚 · 축 화혼',
tip: '흰색 봉투 앞면 중앙에 "축 결혼"을 세로로 쓰고, 뒷면 왼쪽 아래에 소속과 이름을 적습니다.'
},
funeral: {
key: 'funeral', label: '부의금', title: '장례식 부의금', korean: '근조',
mealCut: 30000, absentRate: 0.5,
envelope: '謹弔 · 근조', envelopeAlt: '哀悼 · 애도',
tip: '흰색 봉투 앞면에 "근조" 또는 "삼가 고인의 명복을 빕니다"를 쓰고, 뒷면 왼쪽 아래에 소속과 이름을 적습니다.'
}
},
relations: {
wedding: [
{ key: 'family', label: '가족·친척', base: 300000, note: '형제·자매, 가까운 친척' },
{ key: 'best', label: '절친·친구', base: 200000, note: '오래된 친구·가까운 친척' },
{ key: 'colleague', label: '직장동료', base: 150000, note: '같은 팀·자주 보는 동료' },
{ key: 'acquaintance', label: '지인·동창', base: 100000, note: '가끔 연락하는 사이' },
{ key: 'business', label: '거래처·업무', base: 200000, note: '직무 관련이면 청탁금지법 주의' }
],
funeral: [
{ key: 'family', label: '가족·친척', base: 300000, note: '형제·자매, 가까운 친척' },
{ key: 'best', label: '절친·친구', base: 200000, note: '오래된 친구·가까운 친척' },
{ key: 'colleague', label: '직장동료', base: 100000, note: '같은 팀·자주 보는 동료' },
{ key: 'acquaintance', label: '지인·동창', base: 100000, note: '가끔 연락하는 사이' },
{ key: 'business', label: '거래처·업무', base: 200000, note: '직무 관련이면 청탁금지법 주의' }
]
},
status: [
{ key: 'student', label: '학생', mult: 0.5 },
{ key: 'junior', label: '사회초년생', mult: 0.7 },
{ key: 'general', label: '직장인', mult: 1 },
{ key: 'senior', label: '여유(고소득)', mult: 1.25 }
],
ladder: [30000, 50000, 70000, 100000, 150000, 200000, 300000, 500000, 1000000],
oddLadder: [30000, 50000, 70000, 90000, 110000, 150000, 210000, 310000, 510000, 1010000],
minAmount: 30000,
receivedLadder: [50000, 100000, 150000, 200000, 300000, 500000]
};
function congratRelationOf(eventKey, relKey) {
var list = CONGRAT.relations[eventKey] || CONGRAT.relations.wedding;
var key = String(relKey == null ? 'colleague' : relKey);
for (var i = 0; i < list.length; i++) {
if (list[i].key === key) return list[i];
}
return list[2];
}
function congratStatusOf(statusKey) {
var key = String(statusKey == null ? 'general' : statusKey);
for (var i = 0; i < CONGRAT.status.length; i++) {
if (CONGRAT.status[i].key === key) return CONGRAT.status[i];
}
return CONGRAT.status[2];
}
function congratSnap(amount, ladder) {
for (var i = 0; i < ladder.length; i++) {
if (ladder[i] >= amount) return ladder[i];
}
return Math.ceil(amount / 100000) * 100000;
}
function congratMoneyCalc(input) {
input = input || {};
var eventKey = input.event === 'funeral' ? 'funeral' : 'wedding';
var ev = CONGRAT.events[eventKey];
var rel = congratRelationOf(eventKey, input.relation);
var st = congratStatusOf(input.status);
var attend = input.attend !== false;
var meal = input.meal !== false;
var odd = !!input.odd;
var received = Math.max(0, won(toNum(input.received, 0)));
var base = rel.base;
var afterMeal;
if (!attend) afterMeal = won(base * ev.absentRate);
else if (!meal) afterMeal = Math.max(CONGRAT.minAmount, base - ev.mealCut);
else afterMeal = base;
var afterStatus = Math.max(CONGRAT.minAmount, won(afterMeal * st.mult));
var beforeHistory = afterStatus;
var historyFloor = received > 0 ? congratSnap(received, odd ? CONGRAT.oddLadder : CONGRAT.ladder) : 0;
var target = Math.max(afterStatus, received);
var ladder = odd ? CONGRAT.oddLadder : CONGRAT.ladder;
var recommended = Math.max(congratSnap(target, ladder), historyFloor);
var idx = ladder.indexOf(recommended);
var minAmount, maxAmount;
if (idx >= 0) {
minAmount = idx > 0 ? ladder[idx - 1] : recommended;
maxAmount = idx < ladder.length - 1 ? ladder[idx + 1] : recommended;
} else {
minAmount = ladder[ladder.length - 1];
maxAmount = recommended;
}
var raisedByHistory = received > 0 && recommended > congratSnap(afterStatus, ladder);
var historyApplied = raisedByHistory;
var warnings = [];
if (eventKey === 'wedding' && rel.key === 'business') {
warnings.push('거래처·업무 관계라면 상대가 공직자·교원·언론인 등일 때 청탁금지법상 허용되는 축의금·조의금은 5만 원(화환·조화 10만 원)입니다. 공공기관은 기관별로 더 엄격한 기준을 둘 수 있습니다.');
}
if (!attend) {
warnings.push('참석하지 못하는 경우에는 기본액의 ' + Math.round(ev.absentRate * 100) + '%로 계산했습니다. 식사 여부는 반영하지 않았습니다.');
}
if (raisedByHistory) {
warnings.push('내가 받은 금액(' + comma(received) + '원) 이상으로 맞추느라 ' + comma(recommended) + '원을 권합니다.');
}
if (odd) {
warnings.push('홀수 관행(3·5·7·9만 원…)은 지역·가족관습에 따라 다릅니다. 받은 금액이 홀수 관습 금액과 다르면 그 금액 이상으로 올려 계산했습니다.');
}
if (st.key === 'student') {
warnings.push('학생·미취업자는 관계와 참석 여부에 따라 3만~5만 원 수준도 충분합니다.');
}
return {
valid: true,
event: eventKey,
eventLabel: ev.label,
eventTitle: ev.title,
eventKorean: ev.korean,
relation: rel.key,
relationLabel: rel.label,
relationBase: base,
attend: attend,
meal: meal,
status: st.key,
statusLabel: st.label,
statusMult: st.mult,
afterMeal: afterMeal,
afterStatus: afterStatus,
beforeHistory: beforeHistory,
received: received,
odd: odd,
ladder: ladder,
target: target,
recommended: recommended,
minAmount: minAmount,
maxAmount: maxAmount,
historyApplied: historyApplied,
raisedByHistory: raisedByHistory,
envelope: ev.envelope,
envelopeAlt: ev.envelopeAlt,
tip: ev.tip,
verdictKey: 'safe',
verdictLabel: ev.label + ' ' + comma(recommended) + '원',
warnings: warnings
};
}
Calc.CONGRAT = CONGRAT;
Calc.congratMoneyCalc = congratMoneyCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
