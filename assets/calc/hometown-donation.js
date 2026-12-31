/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, comma = S.comma;
var HOMETOWN_DONATION = {
annualLimit: 20000000,
replyRatePct: 30,
disasterRatePct: 33,
rates: {
'2026': { '12': [100, 44, 16.5], '3': [100, 44, 16.5], '4': [100, 44, 16.5] },
'2027': { '12': [100, 44, 16.5], '3': [100, 55, 16.5], '4': [100, 55, 27.5] }
},
regionLabels: { '12': '1·2권역', '3': '3권역', '4': '4권역 우대지역' },
tableAmounts: [100000, 200000, 300000, 500000, 1000000, 5000000, 20000000]
};
function hometownCreditOf(amount, yearKey, regionKey, disaster) {
var a = Math.max(0, Math.min(HOMETOWN_DONATION.annualLimit, toNum(amount, 0)));
var table = yearKey === '2027' ? HOMETOWN_DONATION.rates['2027'] : HOMETOWN_DONATION.rates['2026'];
var r = table[regionKey] || table['12'];
var seg1 = Math.min(a, 100000);
var seg2 = Math.min(Math.max(a - 100000, 0), 100000);
var seg3 = Math.max(a - 200000, 0);
var rate3 = disaster ? HOMETOWN_DONATION.disasterRatePct : r[2];
var c1 = Math.round(seg1 * r[0] / 100);
var c2 = Math.round(seg2 * r[1] / 100);
var c3 = Math.round(seg3 * rate3 / 100);
return { amount: a, seg1: seg1, seg2: seg2, seg3: seg3, rate1Pct: r[0], rate2Pct: r[1], rate3Pct: rate3,
c1: c1, c2: c2, c3: c3, total: c1 + c2 + c3 };
}
function hometownDonationCalc(input) {
input = input || {};
var yearKey = String(input.year) === '2027' ? '2027' : '2026';
var regionKey = (input.region === '3' || input.region === '4' || input.region === '12') ? String(input.region) : '12';
var disaster = input.disaster === true || input.disaster === '1' || input.disaster === 'y';
var requested = Math.max(0, toNum(input.amount, 0));
var a = Math.min(requested, HOMETOWN_DONATION.annualLimit);
var overLimit = requested > HOMETOWN_DONATION.annualLimit;
var taxDue = Math.max(0, toNum(input.taxDue, 0));
var credit = hometownCreditOf(a, yearKey, regionKey, disaster);
var applied = taxDue > 0 ? Math.min(credit.total, taxDue) : credit.total;
var limitedByTax = taxDue > 0 && credit.total > taxDue;
var national = Math.round(credit.total * 100 / 110);
var local = credit.total - national;
var replyGift = Math.round(a * HOMETOWN_DONATION.replyRatePct / 100);
var totalBenefit = applied + replyGift;
var comp = [];
var compDefs = [
['y2026', '2026년 기부분 (전국 동일)', '2026', '12'],
['y2027-12', '2027년 1·2권역', '2027', '12'],
['y2027-3', '2027년 3권역', '2027', '3'],
['y2027-4', '2027년 4권역 (우대)', '2027', '4']
];
for (var i = 0; i < compDefs.length; i++) {
var cd = compDefs[i];
var cc = hometownCreditOf(a, cd[2], cd[3], disaster);
comp.push({ key: cd[0], label: cd[1], year: cd[2], region: cd[3], total: cc.total, gift: replyGift, benefit: cc.total + replyGift,
active: (yearKey === cd[2] && (yearKey === '2026' || regionKey === cd[3])) });
}
var table = [];
for (var j = 0; j < HOMETOWN_DONATION.tableAmounts.length; j++) {
var amt = HOMETOWN_DONATION.tableAmounts[j];
table.push({
amount: amt,
y2026: hometownCreditOf(amt, '2026', '12', disaster).total,
y2027_12: hometownCreditOf(amt, '2027', '12', disaster).total,
y2027_3: hometownCreditOf(amt, '2027', '3', disaster).total,
y2027_4: hometownCreditOf(amt, '2027', '4', disaster).total,
current: hometownCreditOf(amt, yearKey, regionKey, disaster).total,
isCurrent: amt === a
});
}
var warnings = [];
if (overLimit) warnings.push('1인 연간 기부 한도는 2,000만 원입니다. 한도를 넘은 ' + comma(requested - HOMETOWN_DONATION.annualLimit) + '원은 세액공제·답례품에서 제외됩니다.');
if (yearKey === '2027' && (regionKey === '3' || regionKey === '4')) {
var nb = hometownCreditOf(a, '2027', regionKey, false);
var altRate3 = disaster ? HOMETOWN_DONATION.disasterRatePct : (regionKey === '4' ? 25 : 15);
var altTotal = Math.round(nb.seg1 * 1) + Math.round(nb.seg2 * 50 / 100) + Math.round(nb.seg3 * altRate3 / 100);
warnings.push('2027년 ' + (regionKey === '3' ? '3권역 55%' : '4권역 55%·27.5%') + '는 소득세 공제율 50%·25%(조세특례제한법 제58조, 법률 제22152호)에 지방소득세 10% 감면을 더한 비율입니다. 지방세특례제한법 제167조의2 감면은 2026.12.31 일몰 예정이었으나 2026-12-29 국회 본회의를 통과한 개정안(의안 2224184, 공포 전, 2026-12-31 18시 기준)으로 2029.12.31까지 연장됩니다. 공포 전이므로 공포되지 않으면 세액공제는 ' + comma(altTotal) + '원(소득세 기준 50%' + (regionKey === '4' ? '·25%' : '') + ')으로 낮아집니다. 세액공제용 권역 명단도 시행령 확정 전이라 고향사랑e음 공지로 확인하세요.');
}
if (limitedByTax) warnings.push('종합소득산출세액(' + comma(taxDue) + '원)을 넘는 세액공제 ' + comma(credit.total - taxDue) + '원은 공제되지 않고 다음 해로 이월되지 않습니다(조세특례제한법 제58조 제2항).');
if (requested > 0 && requested < 100000) warnings.push('10만 원 이하 기부는 세액공제 100%지만, 기부처가 거주지가 아닌 다른 지자체여야 합니다(주민등록 기준).');
var verdictLabel = yearKey === '2027'
? HOMETOWN_DONATION.regionLabels[regionKey] + ' · 세액공제 ' + comma(credit.total) + '원'
: '2026년 기부분 · 세액공제 ' + comma(credit.total) + '원';
return {
valid: requested > 0,
year: yearKey,
yearLabel: yearKey === '2027' ? '2027년 기부분' : '2026년 기부분',
region: regionKey,
regionLabel: yearKey === '2027' ? HOMETOWN_DONATION.regionLabels[regionKey] : '전국 동일',
disaster: disaster,
requested: requested,
amount: a,
overLimit: overLimit,
credit: credit,
national: national,
local: local,
taxDue: taxDue,
applied: applied,
limitedByTax: limitedByTax,
replyGift: replyGift,
totalBenefit: totalBenefit,
annualLimit: HOMETOWN_DONATION.annualLimit,
comparison: comp,
table: table,
verdictKey: (yearKey === '2027' && (regionKey === '3' || regionKey === '4')) ? 'warn' : 'safe',
verdictLabel: verdictLabel,
warnings: warnings
};
}
Calc.HOMETOWN_DONATION = HOMETOWN_DONATION;
Calc.hometownCreditOf = hometownCreditOf;
Calc.hometownDonationCalc = hometownDonationCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
