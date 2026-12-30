/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, comma = S.comma;
var HEATING_GAS = {
sourceDate: '2026-12-30',
rateAsOf: '2026-12-01',
vatPct: 10, // 부가가치세 10%
corrDefault: 1.0, // 온압보정계수 기본값(고지서 값으로 교체)
heatDefault: 42.65, // 평균열량 MJ/Nm³ 기본값 — 서울도시가스 2026년 10월 조회값 42.648, 법정 범위 41.0~44.4
maxUsage: 2000, // ㎥
maxTempDown: 5, // ℃
tempCutPct: 7, // 난방온도 1℃ 낮추면 에너지 소비 약 7% 절감(산업통상자원부·한국에너지공단)
cookingLimitMj: 516, // 취사·난방 겸용: 516MJ까지 취사 단가, 초과분 난방 단가(한국도시가스협회)
winterMonths: 4, // 동절기 12~3월
usageGrid: [10, 20, 30, 50, 70, 100, 150, 200, 300],
regions: [
{ key: 'seoul', label: '서울', company: '서울도시가스·코원·예스코·대륜E&S·귀뚜라미', rate: 22.5268, base: 1250, applied: '2026-12-01', source: '서울도시가스 가스요금표(서울, 2026-12-01 시행)·서울시 물가정보' },
{ key: 'gyeonggi', label: '경기', company: '삼천리·서울도시가스(경기)·코원 등', rate: 22.6226, base: 1250, applied: '2026-12-01', source: '삼천리 요금 단가표(경기)·서울도시가스 경기 지역 요금표' },
{ key: 'incheon', label: '인천', company: '인천도시가스·삼천리(인천)', rate: 22.5084, base: 1000, applied: '2026-12-01', source: '인천광역시 도시가스요금(2026-08-01 기준, 12월 동일)·인천도시가스' },
{ key: 'busan', label: '부산', company: '부산도시가스', rate: 23.2186, base: 900, applied: '2026-12-01', source: '부산도시가스 요금안내(2026-12-01 적용)·부산광역시 도시가스 요금표' },
{ key: 'daegu', label: '대구', company: '대성에너지', rate: 23.7742, base: 900, applied: '2026-12-01', source: '대성에너지 요금표(주택용 취사·개별난방, 2026-11-01 이후 동일)' },
{ key: 'ulsan', label: '울산', company: '경동도시가스', rate: 22.8770, base: 778, applied: '2026-12-01', source: '경동도시가스 주택용 요금(울산 취사·개별난방)' },
{ key: 'daejeon', label: '대전', company: 'CNCITY에너지', cookRate: 23.2332, rate: 24.0740, base: 850, applied: '2026-12-01', source: 'CNCITY에너지 가스요금 안내(취사 23.2332·개별난방 24.0740)' },
{ key: 'gwangju', label: '광주', company: '해양에너지', cookRate: 22.0252, rate: 23.2970, base: 750, applied: '2026-12-01', source: '해양에너지 요금안내(광주 취사 22.0252·난방 23.2970)' },
{ key: 'custom', label: '직접 입력', company: '고지서의 공급사', rate: null, base: 1250, applied: '', source: '' }
],
discounts: [
{ key: 'none', label: '해당 없음', winter: 0, voucherWinter: null, summer: 0 },
{ key: 'basic', label: '생계·의료급여 수급자', winter: 148000, voucherWinter: 86000, summer: 9900 },
{ key: 'housing', label: '주거급여·차상위계층', winter: 148000, voucherWinter: 86000, summer: 4950 },
{ key: 'edu', label: '교육급여 수급자', winter: 148000, voucherWinter: 86000, summer: 2470 },
{ key: 'disabled', label: '장애정도 심한 장애인·국가유공자·독립유공자', winter: 72000, voucherWinter: null, summer: 9900 },
{ key: 'low', label: '차상위 확인서 발급대상·다자녀(3자녀 이상)', winter: 18000, voucherWinter: null, summer: 2470 }
],
voucher2026: { 1: 295200, 2: 407500, 3: 532700, 4: 701300 }
};
function hgRegionOf(key, customRate, customBase) {
var list = HEATING_GAS.regions, found = null, i;
for (i = 0; i < list.length; i++) { if (list[i].key === key) { found = list[i]; break; } }
if (!found) found = list[0];
if (found.key === 'custom') {
var rate = nonNeg(customRate);
if (rate <= 0) rate = list[0].rate;
if (rate > 200) rate = 200;
var rawBase = String(customBase == null ? '' : customBase).replace(/[^0-9.]/g, '');
var base = rawBase === '' ? 1250 : nonNeg(customBase);
if (base > 100000) base = 100000;
return { key: 'custom', label: '직접 입력', company: '고지서의 공급사', rate: Math.round(rate * 10000) / 10000, base: Math.round(base), applied: '', source: '' };
}
return found;
}
function hgDiscountOf(key, voucher, seasonKey) {
var list = HEATING_GAS.discounts, d = list[0], found = null, i;
for (i = 0; i < list.length; i++) { if (list[i].key === key) { found = list[i]; break; } }
if (found) d = found;
var winter = seasonKey !== 'other';
var limit = 0;
if (d.key !== 'none') {
if (winter) limit = (voucher && d.voucherWinter != null) ? d.voucherWinter : d.winter;
else limit = d.summer;
}
return { key: d.key, label: d.label, limit: limit, winter: winter, voucher: !!(voucher && winter && d.voucherWinter != null) };
}
function hgGasChargeOf(mj, region) {
if (region.cookRate != null && region.cookRate > 0) {
var first = Math.min(mj, HEATING_GAS.cookingLimitMj);
var rest = Math.max(0, mj - HEATING_GAS.cookingLimitMj);
return Math.round(first * region.cookRate + rest * region.rate);
}
return Math.round(mj * region.rate);
}
function hgBillOf(usageM3, corr, heat, region, discount, seasonKey) {
var mj = usageM3 * corr * heat;
var gasCharge = hgGasChargeOf(mj, region);
var base = region.base;
var disc = hgDiscountOf(discount ? discount.key : 'none', discount ? discount.voucher : false, seasonKey);
var discountAmt = Math.min(gasCharge, disc.limit);
var taxable = Math.max(0, gasCharge - discountAmt + base);
var vat = Math.round(taxable * HEATING_GAS.vatPct / 100);
var total = taxable + vat;
return {
usageM3: usageM3, mj: mj, gasCharge: gasCharge, base: base,
discountKey: disc.key, discountLabel: disc.label, discountLimit: disc.limit,
discountAmt: discountAmt, discountApplied: discountAmt > 0, voucherApplied: disc.voucher,
taxable: taxable, vat: vat, total: total,
unitPerM3: usageM3 > 0 ? Math.round(total / usageM3 * 10) / 10 : 0
};
}
function heatingGasCalc(input) {
input = input || {};
var region = hgRegionOf(input.region, input.customRate, input.customBase);
var mode = input.mode === 'meter' ? 'meter' : 'usage';
var usageRaw = 0;
if (mode === 'meter') usageRaw = Math.max(0, nonNeg(input.cur) - nonNeg(input.prev));
else usageRaw = nonNeg(input.usage);
var usageM3 = Math.min(usageRaw, HEATING_GAS.maxUsage);
var corrRaw = toNum(input.corr, HEATING_GAS.corrDefault);
var corr = corrRaw <= 0 ? HEATING_GAS.corrDefault : corrRaw;
if (corr < 0.9) corr = 0.9;
if (corr > 1.2) corr = 1.2;
var heatRaw = toNum(input.heat, HEATING_GAS.heatDefault);
var heat = heatRaw <= 0 ? HEATING_GAS.heatDefault : heatRaw;
if (heat < 40) heat = 40;
if (heat > 46) heat = 46;
var tempDownRaw = Math.round(toNum(input.tempDown, 1));
var tempDown = Math.min(HEATING_GAS.maxTempDown, Math.max(0, tempDownRaw));
var season = input.season === 'other' ? 'other' : 'winter';
var discount = { key: input.discount || 'none', voucher: !!input.voucher };
var valid = usageM3 > 0;
var bill = hgBillOf(usageM3, corr, heat, region, discount, season);
var warnings = [];
if (!valid) warnings.push('월 사용량(㎥)을 1㎥ 이상 입력하세요.');
if (usageRaw > HEATING_GAS.maxUsage) warnings.push('월 사용량은 최대 ' + comma(HEATING_GAS.maxUsage) + '㎥까지 계산합니다.');
if (corrRaw > 1.2) warnings.push('온압보정계수는 최대 1.2까지 계산합니다. 고지서의 보정계수를 그대로 넣어 보세요.');
if (corrRaw > 0 && corrRaw < 0.9) warnings.push('온압보정계수는 최소 0.9까지 계산합니다.');
if (heatRaw > 46) warnings.push('평균열량은 최대 46 MJ/Nm³까지 계산합니다.');
if (heatRaw > 0 && heatRaw < 40) warnings.push('평균열량은 최소 40 MJ/Nm³까지 계산합니다.');
if (region.key === 'custom') warnings.push('직접 입력 단가·기본요금으로 계산한 참고값입니다. 고지서의 주택용 단가(부가세 별도)를 넣었는지 확인하세요.');
if (region.cookRate != null && valid) warnings.push('취사·난방 겸용은 516MJ까지 취사 단가 ' + region.cookRate.toFixed(4) + '원/MJ, 초과분은 난방 단가 ' + region.rate.toFixed(4) + '원/MJ를 적용합니다.');
if (season === 'winter' && bill.discountLimit > 0 && bill.gasCharge < bill.discountLimit) warnings.push('경감 한도(' + comma(bill.discountLimit) + '원)보다 가스 사용료가 작아 사용요금까지만 경감했습니다.');
if (!bill.discountApplied && discount.key !== 'none' && bill.discountLimit > 0) warnings.push('가스 사용료가 0원이면 경감액도 0원입니다.');
if (valid && discount.key !== 'none' && discount.voucher && season === 'winter') warnings.push('에너지바우처(에너지이용권) 수급자는 동절기 경감 한도가 월 86,000원(생계·의료·주거·교육급여·차상위)으로 낮아지는 대신 바우처로 요금을 차감받습니다.');
if (valid && tempDown > 0 && tempDown > 1) warnings.push('보일러 온도 1℃당 약 7% 절감은 평균적인 추정치입니다. 단열·외기온도·보일러 효율에 따라 달라집니다.');
var verdictKey = 'none', verdictLabel = '사용량을 입력하세요';
if (valid) {
if (bill.total < 50000) { verdictKey = 'safe'; verdictLabel = '월 5만 원 미만'; }
else if (bill.total <= 150000) { verdictKey = 'warn'; verdictLabel = '월 5만~15만 원'; }
else { verdictKey = 'over'; verdictLabel = '월 15만 원 초과'; }
}
var usageTable = [], nearest = -1, nearestGap = Infinity, i;
for (i = 0; i < HEATING_GAS.usageGrid.length; i++) {
var gap = Math.abs(HEATING_GAS.usageGrid[i] - usageM3);
if (gap < nearestGap) { nearestGap = gap; nearest = i; }
}
for (i = 0; i < HEATING_GAS.usageGrid.length; i++) {
var gv = HEATING_GAS.usageGrid[i];
var gb = hgBillOf(gv, corr, heat, region, { key: 'none', voucher: false }, season);
usageTable.push({ usage: gv, mj: gb.mj, gasCharge: gb.gasCharge, base: gb.base, vat: gb.vat, total: gb.total, isCurrent: i === nearest });
}
var regionTable = [];
for (i = 0; i < HEATING_GAS.regions.length; i++) {
var rg = HEATING_GAS.regions[i];
if (rg.key === 'custom') continue;
var rb = hgBillOf(usageM3, corr, heat, rg, { key: 'none', voucher: false }, season);
regionTable.push({
key: rg.key, label: rg.label, company: rg.company, rate: rg.rate, cookRate: rg.cookRate != null ? rg.cookRate : null,
base: rg.base, total: rb.total, gasCharge: rb.gasCharge, isCurrent: rg.key === region.key
});
}
var saveDefs = [
{ key: 'temp', pct: Math.min(50, tempDown * HEATING_GAS.tempCutPct), label: '보일러 ' + tempDown + '℃ 낮추기 (' + Math.min(50, tempDown * HEATING_GAS.tempCutPct) + '%)' },
{ key: 'cut10', pct: 10, label: '사용량 10% 줄이기' },
{ key: 'cut20', pct: 20, label: '사용량 20% 줄이기' }
];
var saveTable = [];
for (i = 0; i < saveDefs.length; i++) {
var sd = saveDefs[i];
var afterUsage = usageM3 * (1 - sd.pct / 100);
var sb = hgBillOf(afterUsage, corr, heat, region, discount, season);
var saving = valid ? Math.max(0, bill.total - sb.total) : 0;
saveTable.push({
key: sd.key, label: sd.label, pct: sd.pct, afterTotal: sb.total, afterUsage: afterUsage,
saving: saving, winterSaving: saving * HEATING_GAS.winterMonths
});
}
return {
valid: valid, mode: mode, usageM3: usageM3, corr: corr, heat: heat, season: season,
region: region.key, regionLabel: region.label, regionCompany: region.company,
rate: region.rate, cookRate: region.cookRate != null ? region.cookRate : null, base: region.base,
mj: valid ? bill.mj : 0, gasCharge: valid ? bill.gasCharge : 0, discountKey: bill.discountKey, discountLabel: bill.discountLabel,
discountLimit: bill.discountLimit, discountAmt: valid ? bill.discountAmt : 0, discountApplied: valid && bill.discountApplied,
voucherApplied: bill.voucherApplied, taxable: valid ? bill.taxable : 0, vat: valid ? bill.vat : 0, total: valid ? bill.total : 0,
unitPerM3: valid ? bill.unitPerM3 : 0, tempDown: tempDown, tempCutPct: tempDown * HEATING_GAS.tempCutPct,
verdictKey: verdictKey, verdictLabel: verdictLabel, warnings: warnings,
usageTable: usageTable, regionTable: regionTable, saveTable: saveTable
};
}
Calc.HEATING_GAS = HEATING_GAS;
Calc.hgRegionOf = hgRegionOf;
Calc.hgDiscountOf = hgDiscountOf;
Calc.hgGasChargeOf = hgGasChargeOf;
Calc.hgBillOf = hgBillOf;
Calc.heatingGasCalc = heatingGasCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
