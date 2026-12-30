/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, floorTo = S.floorTo, comma = S.comma;
var WATER_BILL = {
sourceDate: '2026-12-30',
rateAsOf: '2026-12',
maxUsage: 2000, // 고지 기간 사용량(㎥) 상한
usageGrid: [5, 8, 10, 16, 20, 28, 30, 40, 50],
presets: [
{ key: 'solo', label: '1인 원룸', people: 1, usage: 8, months: 1 },
{ key: 'newlywed', label: '2인 신혼', people: 2, usage: 16, months: 1 },
{ key: 'family4', label: '4인 가정', people: 4, usage: 28, months: 1 },
{ key: 'bimonthly', label: '격월 고지 50㎥', people: 4, usage: 50, months: 2 }
],
regions: [
{ key: 'seoul', label: '서울', operator: '서울아리수본부', minSize: '15mm', billingMonths: 2,
water: 580, sewer: 480, fee: 170, feeBasis: '한강수계',
base: { min: 1080, '20': 3000, '25': 5200, '32': 9400 },
sewerTiers: null,
basicRule: '수급권자 월 10㎥', multiRule: '만 18세 이하 자녀 2명 이상 하수도 30%(2026년 3월 납기분~)',
multi: { type: 'sewerPct', minKids: 2, pct2: 30, pct3: 30 },
asOf: '상수도 2023-01-01 · 하수도 2026-01-01', source: '아리수 요금고객센터 요금업종별요율표·요금감면제도, 서울시 물가정보' },
{ key: 'incheon', label: '인천', operator: '인천광역시 상수도사업본부', minSize: '15mm', billingMonths: 1,
water: 620, sewer: 0, fee: 170, feeBasis: '한강수계',
base: { min: 990, '20': 2400, '25': 3900, '32': 6900 },
sewerTiers: [{ upTo: 10, rate: 410 }, { upTo: 20, rate: 670 }, { upTo: Infinity, rate: 1030 }],
basicRule: '월 10㎥(12,000원)', multiRule: '하수도 2자녀 10%·3자녀 이상 20%',
multi: { type: 'sewerPct', minKids: 2, pct2: 10, pct3: 20 },
asOf: '상수도 2025-02 · 하수도 2023-09', source: '인천광역시 상수도요금 안내·인천상수도사업본부 요금표' },
{ key: 'busan', label: '부산', operator: '부산광역시 상수도사업본부', minSize: '15mm', billingMonths: 2,
water: 920, sewer: 0, fee: 149.8, feeBasis: '낙동강수계(생활용수 부과계수 0.881)',
base: { min: 1200, '20': 2200, '25': 3400, '32': 5400 },
sewerTiers: [{ upTo: 10, rate: 580 }, { upTo: 20, rate: 750 }, { upTo: 30, rate: 790 }, { upTo: Infinity, rate: 1110 }],
basicRule: '월 10㎥(16,490원)', multiRule: '만 18세 미만 자녀 3명 이상 월 10㎥(16,490원)',
multi: { type: 'volume', minKids: 3, volume: 10 },
asOf: '상수도·하수도 2026-02 납기분 · 물이용부담금 2026년', source: '부산광역시 상수도사업본부 수도요금 산정표·감면 안내' },
{ key: 'daegu', label: '대구', operator: '대구광역시 상수도사업본부', minSize: '13mm', billingMonths: 2,
water: 690, sewer: 540, fee: 159.6, feeBasis: '낙동강수계(부과계수 0.939)',
base: { min: 1150, '20': 2400, '25': 2800, '32': 3800 },
sewerTiers: null,
basicRule: '생계·의료급여 월 10㎥', multiRule: '3자녀 이상 월 3,000원',
multi: { type: 'fixed', minKids: 3, amount: 3000 },
asOf: '상수도 2024년 이후 · 하수도 2026-09 고지분 · 물이용부담금 2026-03 고지분', source: '대구광역시 상수도사업본부 업종별/구경별 요금표(군위군 제외)' },
{ key: 'gwangju', label: '광주', operator: '전남광주통합특별시 상수도사업본부', minSize: '13mm', billingMonths: 1,
water: 700, sewer: 510, fee: 169.66, feeBasis: '영산강·섬진강수계',
base: { min: 1000, '20': 2000, '25': 3000, '32': 6000 },
sewerTiers: null,
basicRule: '의료급여 1종 수급자 월 10㎥', multiRule: '없음',
multi: null,
asOf: '상수도·하수도 2026-12 납기분 · 물이용부담금 2026-03 납기분', source: '전남광주통합특별시 상수도사업본부 요율표·상·하수도요금 인상 안내문(2026-12)' },
{ key: 'daejeon', label: '대전', operator: '대전광역시 상수도사업본부', minSize: '15mm', billingMonths: 1,
water: 610, sewer: 530, fee: 170, feeBasis: '금강수계',
base: { min: 860, '20': 2420, '25': 3890, '32': 7540 },
sewerTiers: null,
basicRule: '생계·의료급여 월 10㎥(13,100원)', multiRule: '상수도 사용요금 2자녀 10%·3자녀 이상 30%',
multi: { type: 'waterPct', minKids: 2, pct2: 10, pct3: 30 },
asOf: '상수도·하수도 2025년 이후', source: '대전광역시 상수도사업본부 업종별/구경별요금표·감면/할인안내' },
{ key: 'ulsan', label: '울산', operator: '울산광역시 상수도사업본부', minSize: '13mm', billingMonths: 1,
water: 960, sewer: 0, fee: 55.3, feeBasis: '낙동강수계(울산 부과계수)',
base: { min: 850, '20': 2300, '25': 3800, '32': 6800 },
sewerTiers: [{ upTo: 20, rate: 650 }, { upTo: 30, rate: 920 }, { upTo: Infinity, rate: 1890 }],
basicRule: '월 10㎥(16,650원)', multiRule: '3(손)자녀 이상 월 15㎥(24,970원)',
multi: { type: 'volume', minKids: 3, volume: 15 },
asOf: '상수도 2025-06 검침분 · 하수도 2026년 · 물이용부담금 2026-03', source: '울산광역시 상수도사업본부 수도요금 안내·계산방법, 울산광역시 수도급수 조례(2026-04-09)' },
{ key: 'suwon', label: '경기 수원', operator: '수원시 상수도사업소', minSize: '15mm', billingMonths: 1,
water: 590, sewer: 427, fee: 170, feeBasis: '한강수계(경기도)',
base: { min: 1220, '20': 3140, '25': 5400, '32': 9820 },
sewerTiers: null,
basicRule: '생계·의료급여 월 10㎥', multiRule: '18세 미만 자녀 3명 이상 월 10㎥',
multi: { type: 'volume', minKids: 3, volume: 10 },
asOf: '상수도 2026-08 고지분 · 하수도 2026-09 · 물이용부담금 한강수계', source: '수원시 수도급수 조례 별표 2(2026-08~), 수원시 지방공공요금 현황(2026-09-01)' },
{ key: 'custom', label: '직접 입력', operator: '고지서 기준', minSize: '15mm', billingMonths: 1,
water: null, sewer: null, fee: null, feeBasis: '직접 입력',
base: { min: 1080, '20': 1080, '25': 1080, '32': 1080 },
sewerTiers: null, basicRule: '', multiRule: '', multi: null, asOf: '', source: '' }
],
feeBasisTable: [
{ key: 'han', label: '한강수계', rate: 170, note: '서울·인천·경기(수원) ㎥당 170원' },
{ key: 'nak', label: '낙동강수계', rate: 170, note: '부산 149.8(0.881)·대구 159.6(0.939)·울산 55.3 — 지자체 부과계수 적용' },
{ key: 'geum', label: '금강수계', rate: 170, note: '대전 ㎥당 170원' },
{ key: 'yeong', label: '영산강·섬진강수계', rate: 170, note: '광주 169.66원' }
]
};
function wbRegionOf(key, custom) {
var list = WATER_BILL.regions, found = null, i;
for (i = 0; i < list.length; i++) { if (list[i].key === key) { found = list[i]; break; } }
if (!found) found = list[0];
if (found.key !== 'custom') return found;
var c = custom || {};
var water = nonNeg(c.water); if (water <= 0) water = 580; if (water > 5000) water = 5000;
var sewer = nonNeg(c.sewer); if (sewer > 5000) sewer = 5000;
var fee = nonNeg(c.fee); if (fee > 1000) fee = 1000;
var rawBase = String(c.base == null ? '' : c.base).replace(/[^0-9.]/g, '');
var base = rawBase === '' ? 1080 : nonNeg(c.base); if (base > 1000000) base = 1000000;
return { key: 'custom', label: '직접 입력', operator: '고지서 기준', minSize: '15mm', billingMonths: 1,
water: Math.round(water * 100) / 100, sewer: Math.round(sewer * 100) / 100, fee: Math.round(fee * 100) / 100,
feeBasis: '직접 입력', base: { min: Math.round(base), '20': Math.round(base), '25': Math.round(base), '32': Math.round(base) },
sewerTiers: null, basicRule: '', multiRule: '', multi: null, asOf: '', source: '' };
}
function wbSewerOf(usage, region) {
if (!region.sewerTiers) return Math.round(usage * region.sewer);
var out = 0, prev = 0, i, t, qty;
for (i = 0; i < region.sewerTiers.length; i++) {
t = region.sewerTiers[i];
qty = Math.max(0, Math.min(usage, t.upTo) - prev);
out += qty * t.rate;
prev = t.upTo;
}
return Math.round(out);
}
function wbUsageChargeOf(v, region) {
return Math.round(v * region.water) + wbSewerOf(v, region) + floorTo(v * region.fee, 10);
}
function wbDiscountOf(usage, region, key, kids, waterUse, sewer, fee) {
var none = { key: 'none', label: '해당 없음', amount: 0 };
if (key !== 'basic' && key !== 'multi') return none;
if (usage <= 0) return { key: key, label: key === 'basic' ? '기초생활수급자 월 10㎥ 감면' : '다자녀 감면', amount: 0 };
if (key === 'basic') {
var v = Math.min(10, usage);
var amt = Math.min(wbUsageChargeOf(v, region), waterUse + sewer + fee);
return { key: 'basic', label: '기초생활수급자 월 10㎥ 감면', amount: Math.round(amt) };
}
var m = region.multi;
if (!m) return { key: 'multi', label: '다자녀 감면 없음', amount: 0 };
var three = (kids === '3' || kids === '3plus');
var minKids = m.minKids || 2;
if (!three && minKids >= 3) return { key: 'multi', label: '3자녀 이상만 해당', amount: 0 };
if (m.type === 'sewerPct') {
var sp = (three && m.pct3 != null) ? m.pct3 : (m.pct2 != null ? m.pct2 : m.pct);
return { key: 'multi', label: '다자녀 하수도 ' + sp + '% 감면', amount: Math.round(Math.min(sewer, sewer * sp / 100)) };
}
if (m.type === 'waterPct') {
var wp = (three && m.pct3 != null) ? m.pct3 : (m.pct2 != null ? m.pct2 : m.pct);
return { key: 'multi', label: '다자녀 상수도 ' + wp + '% 감면', amount: Math.round(Math.min(waterUse, waterUse * wp / 100)) };
}
if (m.type === 'fixed') {
return { key: 'multi', label: '다자녀 월 ' + comma(m.amount) + '원 감면', amount: Math.round(Math.min(m.amount, waterUse + sewer + fee)) };
}
var vol = Math.min(m.volume, usage);
var vamt = Math.min(wbUsageChargeOf(vol, region), waterUse + sewer + fee);
return { key: 'multi', label: '다자녀 월 ' + m.volume + '㎥ 감면', amount: Math.round(vamt) };
}
function wbBillOf(usage, region, sizeKey, discountKey, kids) {
var u = Math.max(0, usage);
var waterUse = Math.round(u * region.water);
var sewer = wbSewerOf(u, region);
var fee = floorTo(u * region.fee, 10);
var bk = (sizeKey === '20' || sizeKey === '25' || sizeKey === '32') ? sizeKey : 'min';
var base = region.base[bk] != null ? region.base[bk] : region.base.min;
var dk = discountKey === 'basic' || discountKey === 'multi' ? discountKey : 'none';
var disc = wbDiscountOf(u, region, dk, kids, waterUse, sewer, fee);
var total = Math.max(0, waterUse + base + sewer + fee - disc.amount);
return {
usage: u, waterUse: waterUse, base: base, sewer: sewer, fee: fee,
discountKey: disc.key, discountLabel: disc.label, discountAmt: Math.round(disc.amount),
discountApplied: disc.amount > 0, total: total,
unitPerM3: u > 0 ? Math.round(total / u * 10) / 10 : 0
};
}
function waterBillCalc(input) {
input = input || {};
var region = wbRegionOf(input.region, { water: input.customWater, sewer: input.customSewer, fee: input.customFee, base: input.customBase });
var mode = input.mode === 'meter' ? 'meter' : 'usage';
var months = (String(input.period) === '2' || input.period === 2) ? 2 : 1;
var usageRaw = mode === 'meter' ? Math.max(0, nonNeg(input.cur) - nonNeg(input.prev)) : nonNeg(input.usage);
var usageTotal = Math.min(usageRaw, WATER_BILL.maxUsage);
var monthlyAvg = Math.floor(usageTotal / months * 100) / 100;
var people = Math.round(toNum(input.people, 1)); if (people < 1) people = 1; if (people > 9) people = 9;
var sizeKey = (input.size === '20' || input.size === '25' || input.size === '32') ? input.size : 'min';
var kids = (input.kids === '3' || input.kids === '3plus') ? '3' : '2';
var valid = usageTotal > 0;
var bill = wbBillOf(monthlyAvg, region, sizeKey, input.discount || 'none', kids);
var warnings = [];
if (!valid) warnings.push('사용량(㎥)을 1㎥ 이상 입력하세요.');
if (usageRaw > WATER_BILL.maxUsage) warnings.push('사용량은 최대 ' + comma(WATER_BILL.maxUsage) + '㎥까지 계산합니다.');
if (region.key === 'custom') warnings.push('직접 입력한 단가·기본요금으로 계산한 참고값입니다. 고지서의 가정용 단가(원/㎥)를 넣었는지 확인하세요.');
if (valid && months === 2) warnings.push('2개월 고지서 사용량을 2로 나눈 월평균 ' + monthlyAvg + '㎥에 1개월 요율표를 적용한 뒤 2개월분으로 되돌렸습니다(기본요금도 2개월분).');
if (bill.discountKey === 'multi') {
if (!region.multi) warnings.push('광주는 다자녀 수도요금 감면이 없어 감면액을 0원으로 계산했습니다.');
else if ((region.multi.minKids || 2) >= 3 && kids !== '3') warnings.push('이 지역 다자녀 감면은 만 18세 이하 자녀 3명 이상부터입니다. 2자녀 가구는 감면 대상이 아닙니다.');
}
if (bill.discountKey === 'basic' && region.key === 'gwangju') warnings.push('광주 기초생활수급자 감면은 의료급여 1종 수급자만 해당합니다.');
if (bill.discountKey === 'basic' && (region.key === 'daegu' || region.key === 'daejeon' || region.key === 'suwon')) warnings.push('이 지역 기초생활수급자 감면은 생계·의료급여 수급자가 대상입니다.');
if (region.key === 'busan' && valid) warnings.push('부산 물이용부담금 149.8원/㎥는 원수 수질(BOD 3.0 이하) 기준입니다. 수질이 나빠지면 104.8·89.9·74.9원으로 낮아집니다.');
var verdictKey = 'none', verdictLabel = '사용량을 입력하세요';
if (valid) {
if (bill.total <= 20000) { verdictKey = 'safe'; verdictLabel = '월 2만 원 이하'; }
else if (bill.total <= 40000) { verdictKey = 'warn'; verdictLabel = '월 2만~4만 원'; }
else { verdictKey = 'over'; verdictLabel = '월 4만 원 초과'; }
}
var usageTable = [], nearest = -1, nearestGap = Infinity, i;
for (i = 0; i < WATER_BILL.usageGrid.length; i++) {
var gap = Math.abs(WATER_BILL.usageGrid[i] - monthlyAvg);
if (gap < nearestGap) { nearestGap = gap; nearest = i; }
}
for (i = 0; i < WATER_BILL.usageGrid.length; i++) {
var gv = WATER_BILL.usageGrid[i];
var gb = wbBillOf(gv, region, sizeKey, 'none', '2');
usageTable.push({ usage: gv, waterUse: gb.waterUse, base: gb.base, sewer: gb.sewer, fee: gb.fee, total: gb.total, isCurrent: i === nearest });
}
var regionTable = [];
for (i = 0; i < WATER_BILL.regions.length; i++) {
var rg = WATER_BILL.regions[i];
if (rg.key === 'custom') continue;
var rb = wbBillOf(monthlyAvg, rg, 'min', 'none', '2');
regionTable.push({
key: rg.key, label: rg.label, operator: rg.operator, minSize: rg.minSize,
water: rg.water, sewerMin: rg.sewerTiers ? rg.sewerTiers[0].rate : rg.sewer, fee: rg.fee,
base: rb.base, total: rb.total, isCurrent: rg.key === region.key
});
}
var presetTable = [];
for (i = 0; i < WATER_BILL.presets.length; i++) {
var ps = WATER_BILL.presets[i];
var pm = Math.floor(ps.usage / ps.months * 100) / 100;
var pb = wbBillOf(pm, region, sizeKey, 'none', '2');
presetTable.push({
key: ps.key, label: ps.label, people: ps.people, usage: ps.usage, months: ps.months,
monthlyAvg: pm, monthlyTotal: pb.total, periodTotal: pb.total * ps.months
});
}
var sewerTable = [];
if (region.sewerTiers) {
var prev = 0, q, tt;
for (i = 0; i < region.sewerTiers.length; i++) {
tt = region.sewerTiers[i];
q = Math.max(0, Math.min(monthlyAvg, tt.upTo) - prev);
sewerTable.push({ label: isFinite(tt.upTo) ? ((prev === 0 ? '0~' : prev + '~') + tt.upTo + '㎥') : (prev + '㎥ 초과'), qty: q, rate: tt.rate, amount: q * tt.rate });
prev = tt.upTo;
}
} else {
sewerTable.push({ label: '전 구간', qty: monthlyAvg, rate: region.sewer, amount: bill.sewer });
}
return {
valid: valid, mode: mode, region: region.key, regionLabel: region.label, operator: region.operator,
minSize: region.minSize, months: months, usageTotal: usageTotal, monthlyAvg: monthlyAvg,
people: people, perPerson: people > 0 ? Math.round(monthlyAvg / people * 10) / 10 : 0,
size: sizeKey, children: kids, water: region.water, sewerRate: region.sewer, feeRate: region.fee,
feeBasis: region.feeBasis, asOf: region.asOf, source: region.source,
base: bill.base, waterUse: bill.waterUse, sewer: bill.sewer, fee: bill.fee,
discountKey: bill.discountKey, discountLabel: bill.discountLabel, discountAmt: bill.discountAmt,
discountApplied: bill.discountApplied,
monthlyTotal: bill.total, periodTotal: bill.total * months, annual: bill.total * 12,
unitPerM3: bill.unitPerM3, verdictKey: verdictKey, verdictLabel: verdictLabel,
warnings: warnings, usageTable: usageTable, regionTable: regionTable, presetTable: presetTable, sewerTable: sewerTable
};
}
Calc.WATER_BILL = WATER_BILL;
Calc.wbRegionOf = wbRegionOf;
Calc.wbSewerOf = wbSewerOf;
Calc.wbUsageChargeOf = wbUsageChargeOf;
Calc.wbDiscountOf = wbDiscountOf;
Calc.wbBillOf = wbBillOf;
Calc.waterBillCalc = waterBillCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
