/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var nonNeg = S.nonNeg, comma = S.comma;
var ELECTRICITY_BILL = {
rateApplied: '2023-11-09', // 한국전력 주택용 전력 요금표 적용일(2023-05-16 적용분과 동일) · 2026-12-28 현재 유지 확인
sourceDate: '2026-12-28',
climateRate: 9.0, // 기후환경요금 원/kWh (2023-01-01부터)
fuelRate: 5.0, // 연료비조정요금 원/kWh (2026년 4분기·2027년 1분기 모두 +5.0원)
vatPct: 10, // 부가가치세 10% (원 미만 4사5입)
fundPct: 2.7, // 전력산업기반기금 2.7% (10원 미만 절사, 2025-07-01 사용분부터)
superLimit: 1000, // 하계(7~8월)·동계(12~2월) 1,000kWh 초과분에 슈퍼유저 요금
bounds: { normal: [200, 400], winter: [200, 400], summer: [300, 450] },
plans: {
low: { key: 'low', label: '주택용 저압', short: '저압', base: [910, 1600, 7300], rate: [120.0, 214.6, 307.3], superRate: 736.2 },
high: { key: 'high', label: '주택용 고압', short: '고압', base: [730, 1260, 6060], rate: [105.0, 174.0, 242.3], superRate: 593.3 }
},
seasons: [
{ key: 'winter', label: '동계 (12~2월)', short: '동계', bounds: [200, 400], super: true },
{ key: 'normal', label: '기타 계절 (1~6월·9~11월)', short: '기타 계절', bounds: [200, 400], super: false },
{ key: 'summer', label: '하계 (7~8월)', short: '하계', bounds: [300, 450], super: true }
],
maxUsage: 5000,
maxWatt: 5000,
maxHours: 24,
maxDays: 31,
usageGrid: [100, 200, 250, 300, 350, 400, 401, 450, 500, 700, 1000, 1200],
appliances: [
{ key: 'blanket', label: '전기장판 (2인)', watt: 200, hours: 8, days: 30, memo: '200W · 하루 8시간' },
{ key: 'mat', label: '전기요 (1인)', watt: 100, hours: 8, days: 30, memo: '100W · 하루 8시간' },
{ key: 'heater', label: '전기히터', watt: 1000, hours: 4, days: 30, memo: '1,000W · 하루 4시간' },
{ key: 'fanheater', label: '온풍기', watt: 1500, hours: 4, days: 30, memo: '1,500W · 하루 4시간' },
{ key: 'aircon', label: '에어컨', watt: 1000, hours: 6, days: 30, memo: '1,000W · 하루 6시간' },
{ key: 'dehumid', label: '제습기', watt: 250, hours: 6, days: 30, memo: '250W · 하루 6시간' }
],
presets: [
{ key: 'blanket', label: '전기장판 200W · 8시간', plan: 'low', season: 'winter', baseUsage: 250, watt: 200, hours: 8, days: 30 },
{ key: 'heater', label: '온풍기 1,500W · 4시간', plan: 'low', season: 'winter', baseUsage: 250, watt: 1500, hours: 4, days: 30 },
{ key: 'aircon', label: '에어컨 1,000W · 6시간 (하계)', plan: 'high', season: 'summer', baseUsage: 300, watt: 1000, hours: 6, days: 30 },
{ key: 'super', label: '동계 1,200kWh · 슈퍼유저', plan: 'low', season: 'winter', baseUsage: 1000, watt: 1000, hours: 10, days: 20 }
]
};
function ebPlanOf(key) {
return key === 'high' ? ELECTRICITY_BILL.plans.high : ELECTRICITY_BILL.plans.low;
}
function ebSeasonOf(key) {
for (var i = 0; i < ELECTRICITY_BILL.seasons.length; i++) {
if (ELECTRICITY_BILL.seasons[i].key === key) return ELECTRICITY_BILL.seasons[i];
}
return ELECTRICITY_BILL.seasons[0];
}
function ebTierOf(usage, b1, b2) {
return usage <= b1 ? 1 : (usage <= b2 ? 2 : 3);
}
function ebTierRange(tier, b1, b2) {
if (tier === 1) return b1 + 'kWh 이하';
if (tier === 2) return (b1 + 1) + '~' + b2 + 'kWh';
return b2 + 'kWh 초과';
}
function ebTierLabel(tier, b1, b2) {
return tier + '단계 (' + ebTierRange(tier, b1, b2) + ')';
}
function ebBillOf(usageIn, plan, seasonKey) {
var u = Math.max(0, Math.round(usageIn));
var bd = ELECTRICITY_BILL.bounds[seasonKey] || ELECTRICITY_BILL.bounds.normal;
var b1 = bd[0], b2 = bd[1];
var tier = ebTierOf(u, b1, b2);
var base = tier === 1 ? plan.base[0] : (tier === 2 ? plan.base[1] : plan.base[2]);
var superOn = (seasonKey === 'summer' || seasonKey === 'winter') && u > ELECTRICITY_BILL.superLimit;
var t1 = Math.min(u, b1);
var t2 = Math.max(0, Math.min(u, b2) - b1);
var t3 = Math.max(0, Math.min(u, ELECTRICITY_BILL.superLimit) - b2);
var sk = superOn ? u - ELECTRICITY_BILL.superLimit : 0;
if (!superOn) { t3 = Math.max(0, u - b2); sk = 0; }
var energy = Math.floor(t1 * plan.rate[0] + t2 * plan.rate[1] + t3 * plan.rate[2] + sk * plan.superRate + 1e-9);
var climate = Math.floor(u * ELECTRICITY_BILL.climateRate + 1e-9);
var fuel = Math.floor(u * ELECTRICITY_BILL.fuelRate + 1e-9);
var subtotal = base + energy + climate + fuel;
var vat = Math.floor((subtotal + 5) / 10); // 전기요금계 × 10%, 원 미만 4사5입
var fund = Math.floor(subtotal * 27 / 10000) * 10; // 전기요금계 × 2.7%, 10원 미만 절사
var total = Math.floor((subtotal + vat + fund) / 10) * 10; // 청구금액 10원 미만 절사
return {
usage: u, tier: tier, tierLabel: ebTierLabel(tier, b1, b2), tierRange: ebTierRange(tier, b1, b2),
b1: b1, b2: b2, superOn: superOn,
base: base, t1: t1, t2: t2, t3: t3, superKwh: sk,
energyCharge: energy, climateCharge: climate, fuelCharge: fuel,
subtotal: subtotal, vat: vat, fund: fund, total: total,
unitAvg: u > 0 ? Math.round(total / u * 10) / 10 : 0
};
}
function electricityBillCalc(input) {
input = input || {};
var plan = ebPlanOf(input.plan);
var season = ebSeasonOf(input.season);
var baseRaw = nonNeg(input.baseUsage);
var wattRaw = nonNeg(input.watt);
var watt = Math.min(wattRaw, ELECTRICITY_BILL.maxWatt);
var hoursRaw = nonNeg(input.hours);
var hours = Math.min(hoursRaw, ELECTRICITY_BILL.maxHours);
var daysRaw = nonNeg(input.days);
var days = Math.min(daysRaw, ELECTRICITY_BILL.maxDays);
var baseKwh = Math.min(Math.round(baseRaw), ELECTRICITY_BILL.maxUsage);
var appRaw = watt * hours * days / 1000;
var totalRaw = baseRaw + appRaw;
var totalKwh = Math.min(Math.round(totalRaw), ELECTRICITY_BILL.maxUsage);
var applianceKwh = Math.max(0, totalKwh - baseKwh);
var valid = totalKwh > 0;
var bd = season.bounds;
var b1 = bd[0], b2 = bd[1];
var baseBill = ebBillOf(baseKwh, plan, season.key);
var bill = ebBillOf(totalKwh, plan, season.key);
var fromTier = ebTierOf(baseKwh, b1, b2);
var jump = baseKwh > 0 && applianceKwh > 0 && bill.tier > fromTier;
var superHit = bill.superOn && baseKwh <= ELECTRICITY_BILL.superLimit;
var applianceCost = bill.total - baseBill.total;
var applianceSharePct = totalKwh > 0 ? Math.round(applianceKwh / totalKwh * 1000) / 10 : 0;
var warnings = [];
if (!valid) warnings.push('월 사용량을 1kWh 이상 입력하세요. 기본 사용량과 가전 사용량을 합쳐 계산합니다.');
if (baseRaw > ELECTRICITY_BILL.maxUsage) warnings.push('월 사용량은 최대 ' + comma(ELECTRICITY_BILL.maxUsage) + 'kWh까지 계산합니다.');
if (wattRaw > ELECTRICITY_BILL.maxWatt) warnings.push('가전 소비전력은 최대 ' + comma(ELECTRICITY_BILL.maxWatt) + 'W까지 계산합니다.');
if (hoursRaw > ELECTRICITY_BILL.maxHours) warnings.push('하루 사용시간은 최대 24시간까지 계산합니다.');
if (daysRaw > ELECTRICITY_BILL.maxDays) warnings.push('한 달 사용일수는 최대 31일까지 계산합니다.');
if (valid && jump) {
warnings.push('가전 사용으로 ' + fromTier + '단계 → ' + bill.tier + '단계로 넘어갑니다. 기본요금이 ' + comma(baseBill.base) +
'원 → ' + comma(bill.base) + '원(+' + comma(bill.base - baseBill.base) + '원)으로 오르고, ' + b2 + 'kWh를 넘는 ' +
comma(totalKwh - b2) + 'kWh에는 ' + plan.rate[2].toFixed(1) + '원/kWh가 붙습니다.');
}
if (valid && bill.superOn) {
warnings.push('하계·동계에는 1,000kWh를 넘는 ' + comma(bill.superKwh) + 'kWh에 슈퍼유저 요금 ' +
plan.superRate.toFixed(1) + '원/kWh(' + plan.label + ')가 붙습니다.');
}
if (valid && season.key === 'normal' && totalKwh > ELECTRICITY_BILL.superLimit) {
warnings.push('기타 계절(1~6월·9~11월)에는 1,000kWh를 넘어도 슈퍼유저 요금이 없습니다. 슈퍼유저 요금은 하계(7~8월)·동계(12~2월)에만 적용됩니다.');
}
if (valid && season.key === 'summer') {
warnings.push('하계 구간(300·450kWh)은 7월 1일~8월 31일 사용분에만 적용됩니다. 검침일이 달을 걸치면 한 고지서 안에서도 계절별로 나뉩니다.');
}
var verdictKey = 'none', verdictLabel = '월 사용량을 입력하세요';
if (valid) {
verdictKey = (jump || superHit || bill.superOn) ? 'over' : (bill.tier >= 2 ? 'warn' : 'safe');
if (bill.superOn) verdictLabel = '슈퍼유저 구간 · 1,000kWh 초과';
else if (jump) verdictLabel = '누진 구간 점프 · ' + fromTier + '단계 → ' + bill.tier + '단계';
else verdictLabel = ebTierLabel(bill.tier, b1, b2);
}
var usageTable = [];
var nearest = -1, nearestGap = Infinity;
for (var i = 0; i < ELECTRICITY_BILL.usageGrid.length; i++) {
var gap = Math.abs(ELECTRICITY_BILL.usageGrid[i] - totalKwh);
if (gap < nearestGap) { nearestGap = gap; nearest = i; }
}
for (var j = 0; j < ELECTRICITY_BILL.usageGrid.length; j++) {
var gv = ELECTRICITY_BILL.usageGrid[j];
var gb = ebBillOf(gv, plan, season.key);
usageTable.push({
usage: gv, tier: gb.tier, tierLabel: gb.tierLabel,
base: gb.base, energyCharge: gb.energyCharge, subtotal: gb.subtotal, total: gb.total,
isSuper: gb.superOn, isCurrent: j === nearest
});
}
var applianceTable = [];
for (var k = 0; k < ELECTRICITY_BILL.appliances.length; k++) {
var ap = ELECTRICITY_BILL.appliances[k];
var akwh = Math.round(ap.watt * ap.hours * ap.days / 1000);
var atotal = Math.min(baseKwh + akwh, ELECTRICITY_BILL.maxUsage);
var ab = ebBillOf(atotal, plan, season.key);
applianceTable.push({
key: ap.key, label: ap.label, watt: ap.watt, hours: ap.hours, days: ap.days, memo: ap.memo,
kwh: akwh, cost: ab.total - baseBill.total, total: ab.total, tier: ab.tier,
tierLabel: ab.tierLabel, isSuper: ab.superOn,
isCurrent: ap.watt === watt && ap.hours === hours && ap.days === days
});
}
return {
valid: valid, plan: plan.key, planLabel: plan.label, planShort: plan.short,
season: season.key, seasonLabel: season.label, seasonShort: season.short,
baseUsage: baseRaw, baseKwh: baseKwh, watt: watt, hours: hours, days: days,
applianceKwhRaw: Math.round(appRaw * 10) / 10, applianceKwh: applianceKwh, totalKwh: totalKwh,
totalRaw: Math.round(totalRaw * 10) / 10,
b1: b1, b2: b2,
tier: bill.tier, tierLabel: bill.tierLabel, tierRange: bill.tierRange,
base: bill.base, t1: bill.t1, t2: bill.t2, t3: bill.t3, superKwh: bill.superKwh, superOn: bill.superOn,
rate1: plan.rate[0], rate2: plan.rate[1], rate3: plan.rate[2], superRate: plan.superRate,
energyCharge: bill.energyCharge, climateCharge: bill.climateCharge, fuelCharge: bill.fuelCharge,
subtotal: bill.subtotal, vat: bill.vat, fund: bill.fund, total: bill.total, unitAvg: bill.unitAvg,
baseBillTotal: baseBill.total, baseSubtotal: baseBill.subtotal,
applianceCost: applianceCost, applianceSharePct: applianceSharePct,
fromTier: fromTier, jump: jump, superHit: superHit,
verdictKey: verdictKey, verdictLabel: verdictLabel,
warnings: warnings,
usageTable: usageTable, applianceTable: applianceTable
};
}
Calc.ELECTRICITY_BILL = ELECTRICITY_BILL;
Calc.ebBillOf = ebBillOf;
Calc.electricityBillCalc = electricityBillCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
