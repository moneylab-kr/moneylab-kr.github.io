/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var nonNeg = S.nonNeg;
var K_PASS = {
sourceDate: '2026-12-30',
rateAsOf: '2026-12-01',
minRides: 15, // 월 15회 이상 이용(가입 첫 달 예외)
wideFare: 3000, // 1회 총 이용금액(환승 포함) 3,000원 이상 = 플러스형
bikeNormal: 7000, // 따릉이 30일 정기권(2시간권) 정상가
bikePass: 3000, // 기후동행패스 서울시민 할인가(2026-12-21 시행)
offpeakAdd: 30, // 출퇴근 시차시간대 정률 +30%p (2026-12-31 이용분까지)
offpeakFrom: '2026-04-01',
offpeakTo: '2026-12-31',
gyeonggiTeenFloor: 20000, // 경기도 청소년 교통비 지원 통합(2027-01-01): 환급액 월 2만 원 미만 시 차액 지원
maxSpend: 2000000,
maxFare: 20000,
maxRides: 600,
spendGrid: [20000, 40000, 60000, 80000, 100000, 130000, 160000, 200000],
thresholds: {
metro: { gen: [62000, 100000], mid: [55000, 90000], high: [45000, 80000] },
woo: { gen: [50000, 90000], mid: [45000, 80000], high: [35000, 70000] },
local: { gen: [55000, 95000], mid: [50000, 85000], high: [40000, 75000] }
},
types: [
{ key: 'general', label: '일반 국민', rate: 20, tier: 'gen' },
{ key: 'teen', label: '청소년 (만 13~18세)', rate: 20, tier: 'gen' },
{ key: 'youth', label: '청년 (만 19~34세)', rate: 30, tier: 'mid' },
{ key: 'youth39', label: '청년 확대 (만 35~39세)', rate: 30, tier: 'mid', localOnly: true },
{ key: 'senior', label: '어르신 (만 65세 이상)', rate: 30, tier: 'mid' },
{ key: 'multi2', label: '다자녀 2자녀 부모', rate: 30, tier: 'mid' },
{ key: 'multi3', label: '다자녀 3자녀 이상 부모', rate: 50, tier: 'high' },
{ key: 'low', label: '저소득 (기초생활수급자·차상위)', rate: 53.3, tier: 'high' }
],
regions: [
{ key: 'seoul', label: '서울', pass: '기후동행패스', area: 'metro', localYouth: true, group: 'seoul' },
{ key: 'gyeonggi', label: '경기 (29개 시군)', pass: 'The 경기패스', area: 'metro', localYouth: true, group: 'gyeonggi' },
{ key: 'gyeonggi-woo', label: '경기 가평·연천', pass: 'The 경기패스', area: 'woo', localYouth: true, group: 'gyeonggi' },
{ key: 'incheon', label: '인천 (8개 구)', pass: '인천 i-패스', area: 'metro', localYouth: true, group: 'incheon' },
{ key: 'incheon-woo', label: '인천 강화·옹진', pass: '인천 i-패스', area: 'woo', localYouth: true, group: 'incheon' },
{ key: 'etc', label: '그 밖의 지방', pass: '모두의카드', area: 'local', localYouth: false, group: 'etc' }
],
presets: [
{ key: 'seoul44', label: '서울 출퇴근 왕복 44회', region: 'seoul', type: 'general', mode: 'rides', fare: 1550, rides: 44, wide: false, bike: false, offpeak: false },
{ key: 'youth60', label: '대학생·청년 60회', region: 'seoul', type: 'youth', mode: 'rides', fare: 1550, rides: 60, wide: false, bike: false, offpeak: false },
{ key: 'gyeonggiwide', label: '경기 광역버스 출퇴근', region: 'gyeonggi', type: 'general', mode: 'rides', fare: 3000, rides: 44, wide: true, bike: false, offpeak: false },
{ key: 'out20', label: '가끔 외출 20회', region: 'seoul', type: 'general', mode: 'rides', fare: 1500, rides: 20, wide: false, bike: false, offpeak: false }
],
shortTerm: [
{ key: '1', label: '1일권', price: 5000 },
{ key: '2', label: '2일권', price: 8000 },
{ key: '3', label: '3일권', price: 10000 },
{ key: '5', label: '5일권', price: 15000 },
{ key: '7', label: '7일권', price: 20000 }
]
};
function kpTypeOf(key) {
var list = K_PASS.types, i;
for (i = 0; i < list.length; i++) { if (list[i].key === key) return list[i]; }
return list[0];
}
function kpRegionOf(key) {
var list = K_PASS.regions, i;
for (i = 0; i < list.length; i++) { if (list[i].key === key) return list[i]; }
return list[0];
}
function kpEffTypeOf(type, localOk) {
if (type.localOnly && !localOk) return { rate: 20, tier: 'gen' };
return { rate: type.rate, tier: type.tier };
}
function kpBreakEvenOf(threshold, rateEff) {
if (!(threshold > 0) || !(rateEff < 100)) return 0;
return Math.ceil(threshold * 100 / (100 - rateEff) - 1e-9);
}
function kpOptionOf(spend, eligible, wide, offpeak, rate, tier, area, bikeCost) {
var rateEff = Math.round((rate + (offpeak ? K_PASS.offpeakAdd : 0)) * 10) / 10;
var rateRefund = Math.round(spend * rateEff / 100);
var tbl = K_PASS.thresholds[area] || K_PASS.thresholds.metro;
var pair = tbl[tier] || tbl.gen;
var threshold = wide ? pair[1] : pair[0];
var flatRefund = Math.max(0, spend - threshold);
var refund = eligible ? Math.min(spend, Math.max(rateRefund, flatRefund)) : 0;
var method = !eligible ? 'none' : (flatRefund > rateRefund ? 'flat' : 'rate');
var net = spend - refund;
var cost = bikeCost || 0;
return {
rateEff: rateEff, rateRefund: rateRefund, threshold: threshold, flatRefund: flatRefund,
refund: refund, method: method, net: net, bikeCost: cost, total: net + cost,
breakEven: kpBreakEvenOf(threshold, rateEff)
};
}
function kpassCalc(input) {
input = input || {};
var region = kpRegionOf(input.region);
var type = kpTypeOf(input.type);
var mode = input.mode === 'amount' ? 'amount' : 'rides';
var fareRaw = nonNeg(input.fare);
var fare = Math.min(K_PASS.maxFare, fareRaw);
var ridesRaw = Math.round(nonNeg(input.rides));
var rides = Math.min(K_PASS.maxRides, ridesRaw);
var amountRaw = nonNeg(input.amount);
var amount = Math.min(K_PASS.maxSpend, amountRaw);
var spend = mode === 'amount' ? amount : Math.min(K_PASS.maxSpend, fare * rides);
var wide = !!input.wide, bike = !!input.bike, offpeak = !!input.offpeak;
var ridesN = mode === 'amount' ? 0 : rides;
var valid = spend > 0;
var eligible = mode === 'amount' ? spend > 0 : rides >= K_PASS.minRides;
var bikeOn = bike ? K_PASS.bikeNormal : 0;
var effN = kpEffTypeOf(type, region.localYouth);
var effL = kpEffTypeOf(type, true);
var warnings = [];
if (!valid) warnings.push('월 교통비(또는 1회 평균 요금×월 횟수)를 입력하세요.');
if (valid && !eligible) warnings.push('월 15회 미만이면 모두의카드·기후동행패스·The 경기패스·인천 i-패스 환급을 받을 수 없습니다(가입 첫 달만 15회 미만도 지급).');
if (mode === 'amount' && valid && spend < 23250) warnings.push('월 교통비가 23,250원(지하철 기본요금 1,550원×15회) 미만이면 15회 조건에 못 미칠 수 있습니다. 1회 요금×월 횟수로 입력하면 정확히 확인됩니다.');
if (mode === 'rides' && fareRaw > K_PASS.maxFare) warnings.push('1회 평균 요금은 최대 20,000원까지 계산합니다.');
if (mode === 'rides' && ridesRaw > K_PASS.maxRides) warnings.push('월 이용 횟수는 최대 600회까지 계산합니다.');
if (mode === 'amount' && amountRaw > K_PASS.maxSpend) warnings.push('월 교통비는 최대 200만 원까지 계산합니다.');
if (type.key === 'youth39' && !region.localYouth) warnings.push('만 35~39세 청년 확대(30%)는 서울·경기·인천만 적용됩니다. 그 밖의 지방은 일반(20%)으로 계산했습니다.');
if (wide) warnings.push('광역버스·GTX·신분당선(1회 3,000원 이상)을 포함하면 정액형 플러스형 기준금액(수도권 일반 10만·청년·2자녀·어르신 9만·3자녀 이상·저소득 8만 원)으로 계산합니다. 기후동행카드 단기권(관광용)에는 신분당선·GTX·광역버스가 포함되지 않습니다.');
if (offpeak) warnings.push('출퇴근 시차시간대(+30%p)는 2026-12-31 이용분까지 확정입니다. 2027년은 상시화 방침만 발표돼 세부 시간대·가산율은 공고 전입니다.');
if (bike && region.group === 'seoul') warnings.push('따릉이 30일 정기권 3,000원(정상 7,000원, 월 4,000원 절약)은 기후동행패스 서울시민 한정이며 다음 달부터 월 15회 이상 이용 시 적용됩니다(2026-12-21 시행, 첫 구매 달은 횟수 무관).');
if (bike && region.group !== 'seoul') warnings.push('따릉이 정기권 할인(3,000원)은 서울 기후동행패스 이용자만 받을 수 있어 일반 정기권 7,000원으로 계산했습니다.');
if (type.key === 'teen' && region.group === 'gyeonggi') warnings.push('경기도는 2027-01-01부터 청소년 대중교통비 지원을 The 경기패스로 통합해 환급액이 월 2만 원에 못 미치면 차액을 추가 지원합니다(경기도 2026-12-27 발표). 2027년 1월 이용분 기준으로 반영했습니다.');
if (type.key === 'teen' && region.group !== 'gyeonggi') warnings.push('청소년 유형(기본형 30%)은 2027년 경제정책방향(2026-12-22)에 담긴 방침으로 세부 기준은 공고 전입니다. 지금(2026년 12월)은 일반과 같은 20%로 계산합니다.');
var options = [];
options.push({
key: 'base', label: '일반 결제', sub: '교통카드 그대로', applicable: true, isBest: false,
rate: 0, rateEff: 0, tier: '', threshold: 0, rateRefund: 0, flatRefund: 0, refund: 0,
method: 'none', methodLabel: '—', net: spend, bikeCost: bikeOn, bikeSaving: 0,
total: spend + bikeOn, annualSaving: 0, breakEven: 0
});
var kp = kpOptionOf(spend, eligible, wide, offpeak, effN.rate, effN.tier, region.area, bikeOn);
options.push({ key: 'kpass', label: 'K-패스(모두의카드)', sub: '전국 공통', applicable: true,
rate: effN.rate, rateEff: kp.rateEff, tier: effN.tier, threshold: kp.threshold, rateRefund: kp.rateRefund,
flatRefund: kp.flatRefund, refund: kp.refund, method: kp.method, methodLabel: '', net: kp.net,
bikeCost: kp.bikeCost, bikeSaving: 0, total: kp.total, annualSaving: kp.refund * 12, breakEven: kp.breakEven });
var seoulApp = region.group === 'seoul';
var seoulBike = bike ? ((seoulApp && eligible) ? K_PASS.bikePass : K_PASS.bikeNormal) : 0;
var so = kpOptionOf(spend, eligible, wide, offpeak, effL.rate, effL.tier, 'metro', seoulBike);
var seoulSaving = ((so.refund || 0) + ((bike && seoulApp) ? (K_PASS.bikeNormal - seoulBike) : 0));
options.push({ key: 'seoul', label: '기후동행패스', sub: '서울 거주', applicable: seoulApp,
rate: effL.rate, rateEff: so.rateEff, tier: effL.tier, threshold: so.threshold, rateRefund: so.rateRefund,
flatRefund: so.flatRefund, refund: so.refund, method: so.method, methodLabel: '', net: so.net,
bikeCost: so.bikeCost, bikeSaving: (bike && seoulApp) ? (K_PASS.bikeNormal - seoulBike) : 0,
total: so.total, annualSaving: seoulSaving * 12, breakEven: so.breakEven });
var gyApp = region.group === 'gyeonggi';
var gyArea = region.key === 'gyeonggi-woo' ? 'woo' : 'metro';
var go = kpOptionOf(spend, eligible, wide, offpeak, effL.rate, effL.tier, gyArea, bikeOn);
var gyRefund = go.refund;
if (type.key === 'teen' && gyApp && eligible) gyRefund = Math.max(gyRefund, Math.min(spend, K_PASS.gyeonggiTeenFloor));
var gyNet = spend - gyRefund;
options.push({ key: 'gyeonggi', label: 'The 경기패스', sub: '경기 거주', applicable: gyApp,
rate: effL.rate, rateEff: go.rateEff, tier: effL.tier, threshold: go.threshold, rateRefund: go.rateRefund,
flatRefund: go.flatRefund, refund: gyRefund, method: go.method, methodLabel: '', net: gyNet,
bikeCost: bikeOn, bikeSaving: 0, total: gyNet + bikeOn, annualSaving: gyRefund * 12, breakEven: go.breakEven });
var icApp = region.group === 'incheon';
var icArea = region.key === 'incheon-woo' ? 'woo' : 'metro';
var io = kpOptionOf(spend, eligible, wide, offpeak, effL.rate, effL.tier, icArea, bikeOn);
options.push({ key: 'incheon', label: '인천 i-패스', sub: '인천 거주', applicable: icApp,
rate: effL.rate, rateEff: io.rateEff, tier: effL.tier, threshold: io.threshold, rateRefund: io.rateRefund,
flatRefund: io.flatRefund, refund: io.refund, method: io.method, methodLabel: '', net: io.net,
bikeCost: io.bikeCost, bikeSaving: 0, total: io.total, annualSaving: io.refund * 12, breakEven: io.breakEven });
var i, o;
for (i = 0; i < options.length; i++) {
o = options[i];
if (o.key === 'base') { o.methodLabel = '—'; continue; }
if (!eligible) o.methodLabel = '환급 없음';
else if (o.method === 'flat') o.methodLabel = wide ? '정액형 플러스형' : '정액형 일반형';
else o.methodLabel = offpeak ? '정률형 (+30%p)' : '정률형';
}
var order = [];
if (seoulApp) order.push(2);
if (gyApp) order.push(3);
if (icApp) order.push(4);
order.push(1);
var bestIdx = 1;
if (!eligible || !valid) {
bestIdx = 0;
} else {
bestIdx = order[0];
for (i = 1; i < order.length; i++) {
if (options[order[i]].total < options[bestIdx].total) bestIdx = order[i];
}
}
for (i = 0; i < options.length; i++) options[i].isBest = (i === bestIdx);
var best = options[bestIdx];
var verdictKey = 'warn', verdictLabel = '교통비를 입력하세요';
if (valid && !eligible) { verdictKey = 'warn'; verdictLabel = '월 15회 미만 — 환급 없음'; }
else if (valid) { verdictKey = 'safe'; verdictLabel = best.label + ' 유리'; }
var typeDefs = [], curArea = region.area, localOk = region.localYouth;
if (region.group === 'seoul') { curArea = 'metro'; localOk = true; }
if (region.group === 'gyeonggi') { curArea = region.key === 'gyeonggi-woo' ? 'woo' : 'metro'; localOk = true; }
if (region.group === 'incheon') { curArea = region.key === 'incheon-woo' ? 'woo' : 'metro'; localOk = true; }
var typeTable = [];
for (i = 0; i < K_PASS.types.length; i++) {
var tt = K_PASS.types[i];
var te = kpEffTypeOf(tt, localOk);
var to = kpOptionOf(spend, eligible, wide, offpeak, te.rate, te.tier, curArea, 0);
typeTable.push({
key: tt.key, label: tt.label, rate: te.rate, rateEff: to.rateEff, tier: te.tier,
threshold: to.threshold, refund: to.refund, net: to.net, breakEven: to.breakEven,
isCurrent: tt.key === type.key
});
}
var regionTable = [];
for (i = 0; i < K_PASS.regions.length; i++) {
var rg = K_PASS.regions[i];
var re = kpEffTypeOf(type, rg.localYouth);
var ro = kpOptionOf(spend, eligible, wide, offpeak, re.rate, re.tier, rg.area, 0);
var rRefund = ro.refund;
if (type.key === 'teen' && rg.group === 'gyeonggi' && eligible) rRefund = Math.max(rRefund, Math.min(spend, K_PASS.gyeonggiTeenFloor));
regionTable.push({
key: rg.key, label: rg.label, pass: rg.pass, area: rg.area, rate: re.rate, rateEff: ro.rateEff,
threshold: ro.threshold, refund: rRefund, net: spend - rRefund, breakEven: ro.breakEven,
isCurrent: rg.key === region.key
});
}
var spendTable = [], nearest = -1, nearestGap = Infinity;
for (i = 0; i < K_PASS.spendGrid.length; i++) {
var gap = Math.abs(K_PASS.spendGrid[i] - spend);
if (gap < nearestGap) { nearestGap = gap; nearest = i; }
}
var bestRate = best.rate || 0, bestTier = best.tier || 'gen';
var bestArea = curArea;
if (best.key === 'kpass') bestArea = region.area;
if (best.key === 'seoul') bestArea = 'metro';
for (i = 0; i < K_PASS.spendGrid.length; i++) {
var sv = K_PASS.spendGrid[i];
var sElig = eligible;
var sb = kpOptionOf(sv, sElig, wide, offpeak, bestRate, bestTier, bestArea, 0);
spendTable.push({
spend: sv, rateRefund: sb.rateRefund, flatRefund: sb.flatRefund, refund: sb.refund, net: sb.net,
method: sb.method, threshold: sb.threshold, breakEven: sb.breakEven, isCurrent: valid && i === nearest
});
}
return {
valid: valid, mode: mode, region: region.key, regionLabel: region.label, regionPass: region.pass,
area: region.area, group: region.group, type: type.key, typeLabel: type.label,
rate: (eligible && valid) ? (best.rate || 0) : effN.rate,
rateEff: (eligible && valid) ? (best.rateEff || 0) : Math.round((effN.rate + (offpeak ? K_PASS.offpeakAdd : 0)) * 10) / 10,
tier: (eligible && valid) ? (best.tier || '') : effN.tier, localYouth: region.localYouth,
spend: spend, fare: fare, rides: ridesN, ridesRaw: ridesRaw, amount: amount,
eligible: eligible, wide: wide, bike: bike, offpeak: offpeak,
rateRefund: best.rateRefund || 0, flatRefund: best.flatRefund || 0, threshold: best.threshold || 0,
refund: best.refund || 0, net: best.net || 0, bikeCost: best.bikeCost || 0, bikeSaving: best.bikeSaving || 0,
total: best.total || 0, annualSaving: best.annualSaving || 0, breakEven: best.breakEven || 0,
bestKey: best.key, bestLabel: best.label, bestSub: best.sub, methodLabel: best.methodLabel || '—', method: best.method || 'none',
verdictKey: verdictKey, verdictLabel: verdictLabel,
options: options, typeTable: typeTable, regionTable: regionTable, spendTable: spendTable,
warnings: warnings
};
}
Calc.K_PASS = K_PASS;
Calc.kpTypeOf = kpTypeOf;
Calc.kpRegionOf = kpRegionOf;
Calc.kpEffTypeOf = kpEffTypeOf;
Calc.kpBreakEvenOf = kpBreakEvenOf;
Calc.kpOptionOf = kpOptionOf;
Calc.kpassCalc = kpassCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
