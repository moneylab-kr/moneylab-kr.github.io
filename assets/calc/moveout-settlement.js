/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var nonNeg = S.nonNeg, comma = S.comma;
var MOVEOUT = {
asOf: '2026-12-30',
maxMonthly: 10000000,
maxMonths: 1200,
periodGrid: [12, 24, 36, 48, 60, 120],
delayGrid: [7, 15, 30, 60, 90],
rates: [
{ key: 'civil', label: '민법 제379조 연 5%', pct: 5, note: '민법 제379조 법정이율 — 약정·다른 법률이 없을 때' },
{ key: 'commercial', label: '상법 연 6%', pct: 6, note: '상법 제54조 상사법정이율 — 상행위로 인한 채무' },
{ key: 'litigation', label: '소송촉진법 연 12%', pct: 12, note: '소송촉진 등에 관한 특례법 제3조·대통령령(2019-06-01~) — 소장 송달 다음 날부터' }
],
types: [
{ key: 'apartment', label: '공동주택(아파트·연립·다세대)', law: '공동주택관리법 제30조·시행령 제31조 제8항(소유자 반환)·제9항(납부확인서)' },
{ key: 'officetel', label: '오피스텔·상가(집합건물)', law: '집합건물법 제17조의2 수선적립금·시행령 제5조의4 제4항(점유자 대신 납부 시 구분소유자 지급)' },
{ key: 'house', label: '단독·다가구 주택', law: '공동주택관리법 장기수선충당금 제도 없음 — 임대차계약·특약 확인' }
],
presets: [
{ key: 'apt2y', label: '아파트 2년 · 월 3.5만', type: 'apartment', months: 24, monthly: 35000, deposit: 200000000 },
{ key: 'apt4y', label: '아파트 4년 · 월 5만', type: 'apartment', months: 48, monthly: 50000, deposit: 300000000 },
{ key: 'officetel', label: '오피스텔 1년 · 월 2만', type: 'officetel', months: 12, monthly: 20000, deposit: 100000000 },
{ key: 'delay', label: '지연 반환 30일', type: 'apartment', months: 24, monthly: 35000, deposit: 100000000, agreed: '2026-11-30', paid: '2026-12-30', rate: 'civil' }
]
};
function moDaysInMonth(y, m) {
if (m === 2) return ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 29 : 28;
return (m === 4 || m === 6 || m === 9 || m === 11) ? 30 : 31;
}
function moDateOf(v) {
var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v == null ? '' : v).trim());
if (!m) return null;
var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1) return null;
if (d > moDaysInMonth(y, mo)) return null;
return { y: y, m: mo, d: d };
}
function moDayNum(o) { return Math.round(Date.UTC(o.y, o.m - 1, o.d) / 86400000); }
function moDaysBetween(a, b) { return moDayNum(b) - moDayNum(a); }
function moMonthCalc(join, leave) {
var a = moDateOf(join), b = moDateOf(leave);
if (!a || !b) return { valid: false, days: 0, fullMonths: 0, remDays: 0, remMonthDays: 0, months: 0 };
var days = moDaysBetween(a, b);
if (days <= 0) return { valid: false, days: 0, fullMonths: 0, remDays: 0, remMonthDays: 0, months: 0 };
var fm = (b.y - a.y) * 12 + (b.m - a.m);
if (b.d < a.d) fm -= 1;
if (fm < 0) fm = 0;
var t = (a.m - 1) + fm;
var py = a.y + Math.floor(t / 12), pm = (t % 12) + 1;
var pd = Math.min(a.d, moDaysInMonth(py, pm));
var pNum = Math.round(Date.UTC(py, pm - 1, pd) / 86400000);
var remDays = moDayNum(b) - pNum;
if (remDays < 0) remDays = 0;
var remMonthDays = moDaysInMonth(py, pm);
var months = fm + (remMonthDays > 0 ? remDays / remMonthDays : 0);
return {
valid: true, days: days, fullMonths: fm, remDays: remDays, remMonthDays: remMonthDays,
months: months
};
}
function moRateOf(key) {
var list = MOVEOUT.rates, i;
for (i = 0; i < list.length; i++) { if (list[i].key === key) return list[i]; }
return list[0];
}
function moTypeOf(key) {
var list = MOVEOUT.types, i;
for (i = 0; i < list.length; i++) { if (list[i].key === key) return list[i]; }
return list[0];
}
function moFeeOf(input, monthly) {
var mgmt = nonNeg(input.monthlyFee); if (mgmt > 100000000) mgmt = 100000000;
var md = Math.round(nonNeg(input.monthDays)); if (md < 1) md = 31; if (md > 31) md = 31;
var stay = Math.round(nonNeg(input.stayDays)); if (stay > md) stay = md; if (stay > 31) stay = 31;
var exclude = !!input.excludeLsc;
var excluded = exclude ? Math.min(mgmt, monthly) : 0;
var base = Math.max(0, mgmt - excluded);
var mgmtProrated = Math.round(base * stay / md);
var elec = Math.round(nonNeg(input.elec)); if (elec > 100000000) elec = 100000000;
var gas = Math.round(nonNeg(input.gas)); if (gas > 100000000) gas = 100000000;
var water = Math.round(nonNeg(input.water)); if (water > 100000000) water = 100000000;
var utils = elec + gas + water;
return {
mgmt: mgmt, base: base, excluded: excluded, stayDays: stay, monthDays: md,
mgmtProrated: mgmtProrated, elec: elec, gas: gas, water: water, utils: utils,
total: mgmtProrated + utils
};
}
function moOverdueOf(agreed, paid, rateKey, principal, asOf) {
var rate = moRateOf(rateKey);
var a = moDateOf(agreed);
var pv = moDateOf(paid);
var p = pv || moDateOf(asOf);
var out = {
valid: false, hasAgreed: !!a, paidAssumed: !pv, days: 0, rateKey: rate.key, ratePct: rate.pct,
rateLabel: rate.label, rateNote: rate.note, interest: 0
};
if (!a || !p) return out;
out.valid = true;
var d = moDaysBetween(a, p);
if (d < 0) d = 0;
out.days = d;
var pr = Math.max(0, principal);
out.interest = d > 0 ? Math.round(pr * rate.pct / 100 * d / 365) : 0;
return out;
}
function moCoreCalc(input) {
input = input || {};
var type = moTypeOf(input.type);
var mode = input.mode === 'dates' ? 'dates' : 'months';
var monthly = nonNeg(input.monthly); if (monthly > MOVEOUT.maxMonthly) monthly = MOVEOUT.maxMonthly;
var mc = mode === 'dates' ? moMonthCalc(input.join, input.leave)
: { valid: true, days: 0, fullMonths: 0, remDays: 0, remMonthDays: 0, months: Math.round(nonNeg(input.months) * 10000) / 10000 };
var months = mc.months;
if (months > MOVEOUT.maxMonths) months = MOVEOUT.maxMonths;
var valid = mode === 'dates' ? mc.valid : true;
var lsc = Math.round(monthly * months);
var deposit = Math.round(nonNeg(input.deposit)); if (deposit > 100000000000000) deposit = 100000000000000;
var unpaidRent = Math.round(nonNeg(input.unpaidRent)); if (unpaidRent > 1000000000) unpaidRent = 1000000000;
var unpaidUtil = Math.round(nonNeg(input.unpaidUtil)); if (unpaidUtil > 1000000000) unpaidUtil = 1000000000;
var repair = Math.round(nonNeg(input.repair)); if (repair > 1000000000) repair = 1000000000;
var fee = moFeeOf(input, monthly);
var gross = deposit + lsc;
var deductions = unpaidRent + unpaidUtil + repair + fee.total;
var net = gross - deductions;
var overdue = moOverdueOf(input.agreed, input.paid, input.rate, Math.max(0, net), MOVEOUT.asOf);
var totalClaim = net + overdue.interest;
var warnings = [];
var leaveObj = moDateOf(input.leave);
var asOfObj = moDateOf(MOVEOUT.asOf);
var solDays = (leaveObj && asOfObj) ? moDaysBetween(leaveObj, asOfObj) : null;
if (mode === 'dates' && !mc.valid) warnings.push('입주일·퇴거일을 올바르게 입력하세요. 퇴거일이 입주일보다 뒤여야 월할 계산이 됩니다.');
if (mode === 'months' && months <= 0) warnings.push('거주 개월 수를 1개월 이상 입력하세요.');
if (type.key === 'officetel') warnings.push('오피스텔·상가는 공동주택이 아니어서 공동주택관리법 시행령 제31조 제8항 반환 의무가 직접 적용되지 않습니다. 집합건물법 제17조의2 수선적립금(관리단 규약·관리단집회 결의)과 시행령 제5조의4 제4항(점유자가 대신 납부하면 구분소유자가 지급), 관리규약·임대차 특약을 확인하세요.');
if (type.key === 'house') warnings.push('단독·다가구 주택은 공동주택관리법상 장기수선충당금 제도가 없습니다. 관리비 내역에 수선적립금 항목이 있으면 임대차계약·특약에 따라 반환을 청구하세요.');
if (solDays != null && solDays >= 3652) warnings.push('퇴거일로부터 10년이 지나 반환 청구권 소멸시효(민법 제162조 제1항)가 완성됐을 수 있습니다. 납부일을 기산점으로 보는 해석도 있어 지급이 거부될 수 있습니다.');
else if (solDays != null && solDays >= 3287) warnings.push('퇴거일 기준 9년이 지났습니다. 반환 청구권 소멸시효 10년(민법 제162조 제1항)이 얼마 남지 않았으니 납부확인서를 받아 바로 청구하세요.');
if (fee.mgmt > 0 && monthly > 0 && !input.excludeLsc) warnings.push('퇴거월 관리비에 장기수선충당금이 포함돼 있다면 "장기수선충당금 이중 계산 방지"를 켜세요. 포함된 충당금을 빼고 일할합니다.');
if (Math.round(nonNeg(input.stayDays)) > Math.round(nonNeg(input.monthDays)) && nonNeg(input.monthDays) > 0) warnings.push('거주일수가 퇴거월 총일수보다 커서 총일수로 맞춰 계산했습니다.');
if (input.agreed && String(input.agreed).trim() !== '' && !moDateOf(input.agreed)) warnings.push('반환 약정일 형식이 올바르지 않습니다(YYYY-MM-DD).');
if (overdue.valid && overdue.days === 0 && moDateOf(input.paid) && moDateOf(input.agreed) && moDaysBetween(moDateOf(input.agreed), moDateOf(input.paid)) < 0) warnings.push('지급일이 약정일보다 앞서 지연일수·지연이자는 0원입니다.');
if (overdue.days > 0 && overdue.rateKey === 'litigation') warnings.push('소송촉진법 연 12%는 소장(또는 이에 준하는 서면)이 채무자에게 송달된 다음 날부터 적용됩니다. 실제 판결·약정에 따라 이율이 달라질 수 있습니다.');
if (overdue.days > 0 && overdue.paidAssumed) warnings.push('실제 지급일이 비어 있어 기준일 2026-12-30까지 미지급된 것으로 보고 지연이자를 계산했습니다.');
if (repair > 0) warnings.push('원상복구비는 통상의 손모를 넘는 훼손 부분만 임대인이 보증금에서 공제할 수 있습니다(통상 손모는 특약이 없으면 임대인 부담). 합의한 금액만 입력하세요.');
if (net < 0) warnings.push('공제할 금액이 보증금·장기수선충당금 반환액보다 커서 최종 실수령액이 음수(추가 납부)입니다.');
if (overdue.valid && overdue.days > 0 && overdue.interest > 0) warnings.push('지연이자는 실수령액 ' + comma(Math.max(0, net)) + '원에 연 ' + overdue.ratePct + '%·' + overdue.days + '일을 단순 적용한 참고값입니다(365일 기준).');
var verdictKey = 'safe', verdictLabel = '지연 없음';
if (!valid) { verdictKey = 'over'; verdictLabel = '날짜 확인'; }
else if (net < 0) { verdictKey = 'over'; verdictLabel = '공제가 더 큼'; }
else if (overdue.days > 30) { verdictKey = 'over'; verdictLabel = '지연 ' + overdue.days + '일'; }
else if (overdue.days > 0) { verdictKey = 'warn'; verdictLabel = '지연 ' + overdue.days + '일'; }
return {
valid: valid, asOf: MOVEOUT.asOf, type: type.key, typeLabel: type.label, typeLaw: type.law,
mode: mode, months: months, days: mc.days, fullMonths: mc.fullMonths, remDays: mc.remDays,
remMonthDays: mc.remMonthDays, monthly: monthly, lsc: lsc, deposit: deposit, gross: gross,
mgmt: fee.mgmt, mgmtBase: fee.base, lscExcluded: fee.excluded, stayDays: fee.stayDays,
monthDays: fee.monthDays, mgmtProrated: fee.mgmtProrated, elec: fee.elec, gas: fee.gas,
water: fee.water, utils: fee.utils, settle: fee.total,
unpaidRent: unpaidRent, unpaidUtil: unpaidUtil, repair: repair, deductions: deductions,
net: net, overdue: overdue, interest: overdue.interest, totalClaim: totalClaim,
delayDays: overdue.days, rateKey: overdue.rateKey, ratePct: overdue.ratePct,
rateLabel: overdue.rateLabel, solDays: solDays,
verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings
};
}
function moveoutCalc(input) {
var r = moCoreCalc(input);
var i, j, p, g;
var periodTable = [], nearest = -1, nearestGap = Infinity;
for (i = 0; i < MOVEOUT.periodGrid.length; i++) {
g = Math.abs(MOVEOUT.periodGrid[i] - r.months);
if (g < nearestGap) { nearestGap = g; nearest = i; }
}
for (i = 0; i < MOVEOUT.periodGrid.length; i++) {
g = MOVEOUT.periodGrid[i];
periodTable.push({
months: g, years: Math.round(g / 12 * 10) / 10,
amount: Math.round(r.monthly * g), isCurrent: i === nearest
});
}
var delayTable = [];
var principal = Math.max(0, r.net);
for (i = 0; i < MOVEOUT.delayGrid.length; i++) {
g = MOVEOUT.delayGrid[i];
delayTable.push({
days: g,
civil: Math.round(principal * 5 / 100 * g / 365),
commercial: Math.round(principal * 6 / 100 * g / 365),
litigation: Math.round(principal * 12 / 100 * g / 365),
isCurrent: r.delayDays === g
});
}
var presetTable = [];
for (i = 0; i < MOVEOUT.presets.length; i++) {
p = MOVEOUT.presets[i];
var pr = moCoreCalc({
type: p.type, mode: 'months', months: p.months, monthly: p.monthly, deposit: p.deposit,
agreed: p.agreed || '', paid: p.paid || '', rate: p.rate || 'civil'
});
presetTable.push({
key: p.key, label: p.label, type: p.type, typeLabel: moTypeOf(p.type).label,
months: p.months, monthly: p.monthly, deposit: p.deposit, lsc: pr.lsc, net: pr.net,
delayDays: pr.delayDays, interest: pr.interest, ratePct: pr.ratePct,
totalClaim: pr.totalClaim
});
}
r.periodTable = periodTable;
r.delayTable = delayTable;
r.presetTable = presetTable;
return r;
}
Calc.MOVEOUT = MOVEOUT;
Calc.moDateOf = moDateOf;
Calc.moDaysInMonth = moDaysInMonth;
Calc.moDaysBetween = moDaysBetween;
Calc.moMonthCalc = moMonthCalc;
Calc.moRateOf = moRateOf;
Calc.moTypeOf = moTypeOf;
Calc.moFeeOf = moFeeOf;
Calc.moOverdueOf = moOverdueOf;
Calc.moCoreCalc = moCoreCalc;
Calc.moveoutCalc = moveoutCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
