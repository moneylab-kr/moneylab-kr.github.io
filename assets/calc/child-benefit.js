/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var nonNeg = S.nonNeg, comma = S.comma;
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
Calc.CHILD_BENEFIT = CHILD_BENEFIT;
Calc.cbRankOf = cbRankOf;
Calc.cbRegionOf = cbRegionOf;
Calc.cbYmAdd = cbYmAdd;
Calc.cbPad2 = cbPad2;
Calc.cbYmText = cbYmText;
Calc.cbSchoolFebMonth = cbSchoolFebMonth;
Calc.cbCoreCalc = cbCoreCalc;
Calc.childBenefitCalc = childBenefitCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
