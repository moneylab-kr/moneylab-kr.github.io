/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
var GIFT_TAX = {
brackets: [
{ max: 100000000, ratePct: 10, deduction: 0, label: '1억 원 이하 · 10%' },
{ max: 500000000, ratePct: 20, deduction: 10000000, label: '1억 초과 5억 원 이하 · 20%' },
{ max: 1000000000, ratePct: 30, deduction: 60000000, label: '5억 초과 10억 원 이하 · 30%' },
{ max: 3000000000, ratePct: 40, deduction: 160000000, label: '10억 초과 30억 원 이하 · 40%' },
{ max: Infinity, ratePct: 50, deduction: 460000000, label: '30억 원 초과 · 50%' }
],
minTaxable: 500000,                // 과세표준 50만 원 미만은 과세하지 않음(제25조②·제55조②)
filingCreditRatePct: 3,            // 기한 내 신고세액공제 3%(제69조)
marriageBirthDeduction: 100000000, // 혼인·출산 증여재산공제 1억 원(제53조의2)
skipRatePct: 30,                   // 세대생략 할증(제57조)
skipMinorRatePct: 40,              // 수증자가 미성년자이고 증여재산가액 20억 원 초과 시
skipMinorThreshold: 2000000000,
priorYears: 10                     // 10년 이내 기증여 합산(제47조②)
};
function bracketTaxOf(taxBase) {
var base = Math.max(0, won(taxBase));
var b = GIFT_TAX.brackets[GIFT_TAX.brackets.length - 1];
for (var i = 0; i < GIFT_TAX.brackets.length; i++) {
if (base <= GIFT_TAX.brackets[i].max) { b = GIFT_TAX.brackets[i]; break; }
}
var belowMin = base < GIFT_TAX.minTaxable;
var tax = belowMin ? 0 : Math.max(0, Math.round(base * b.ratePct / 100 - b.deduction));
return {
taxBase: base,
ratePct: b.ratePct,
deduction: b.deduction,
label: b.label,
tax: tax,
belowMin: belowMin
};
}
var GIFT_PLAN = {
maxRounds: 5,
filingCreditRatePct: 3,
adultMax: 5,
minorMax: 5,
inlawMax: 4,
deductions: {
spouse: 600000000,
adultChild: 50000000,
minorChild: 20000000,
inlaw: 10000000
},
marriageBirthDeduction: 100000000,
inheritBasicDeduction: 200000000,
inheritLumpSumDeduction: 500000000,
inheritChildDeduction: 50000000,
spouseInheritMin: 500000000,
spouseInheritMax: 3000000000
};
function giftPlanShares(total, n) {
var out = [];
if (n <= 0) return out;
var base = Math.floor(total / n);
var rem = total - base * n;
for (var i = 0; i < n; i++) out.push(base + (i === 0 ? rem : 0));
return out;
}
function giftPlanTaxOf(amount, deduction) {
var amt = won(nonNeg(amount));
var ded = nonNeg(deduction);
var taxable = Math.max(0, amt - ded);
var bt = bracketTaxOf(taxable);
var computed = bt.tax;
var filing = Math.round(computed * GIFT_PLAN.filingCreditRatePct / 100);
return {
amount: amt,
deduction: ded,
taxable: taxable,
ratePct: bt.ratePct,
bracketLabel: bt.label,
computedTax: computed,
filingCredit: filing,
tax: computed - filing
};
}
function giftTaxPlanCalc(input) {
input = input || {};
var warnings = [];
var G = GIFT_PLAN;
var total = won(nonNeg(input.total));
var spouseRaw = Math.round(toNum(input.spouse, 0));
var spouse = spouseRaw > 0 ? 1 : 0;
var adultRaw = Math.round(toNum(input.adultChildren, 0));
var adult = Math.max(0, Math.min(G.adultMax, adultRaw));
if (adultRaw !== adult) warnings.push('성인 자녀는 0~' + G.adultMax + '명 범위로 계산합니다. ' + adult + '명을 적용했습니다.');
var minorRaw = Math.round(toNum(input.minorChildren, 0));
var minor = Math.max(0, Math.min(G.minorMax, minorRaw));
if (minorRaw !== minor) warnings.push('미성년 자녀는 0~' + G.minorMax + '명 범위로 계산합니다. ' + minor + '명을 적용했습니다.');
var inlawRaw = Math.round(toNum(input.inlaws, 0));
var inlaw = Math.max(0, Math.min(G.inlawMax, inlawRaw));
if (inlawRaw !== inlaw) warnings.push('사위·며느리는 0~' + G.inlawMax + '명 범위로 계산합니다. ' + inlaw + '명을 적용했습니다.');
var marriageBirth = !!input.marriageBirth;
var roundsRaw = Math.round(toNum(input.rounds, 2));
var rounds = Math.max(2, Math.min(G.maxRounds, roundsRaw));
if (roundsRaw !== rounds) warnings.push('10년 단위 분할 횟수는 2~' + G.maxRounds + '회 범위로 계산합니다. ' + rounds + '회를 적용했습니다.');
var pctRaw = Math.round(toNum(input.preGiftPct, 50));
var preGiftPct = Math.max(0, Math.min(100, pctRaw));
if (pctRaw !== preGiftPct) warnings.push('사전증여 비율은 0~100% 범위로 계산합니다. ' + preGiftPct + '%를 적용했습니다.');
var recipients = [];
if (spouse) {
recipients.push({ type: 'spouse', label: '배우자', deduction: G.deductions.spouse, mb: 0, heir: true });
}
for (var a = 1; a <= adult; a++) {
recipients.push({ type: 'adultChild', label: '성인 자녀 ' + a, deduction: G.deductions.adultChild,
mb: marriageBirth ? G.marriageBirthDeduction : 0, heir: true });
}
for (var m = 1; m <= minor; m++) {
recipients.push({ type: 'minorChild', label: '미성년 자녀 ' + m, deduction: G.deductions.minorChild,
mb: marriageBirth ? G.marriageBirthDeduction : 0, heir: true });
}
for (var l = 1; l <= inlaw; l++) {
recipients.push({ type: 'inlaw', label: '사위·며느리 ' + l, deduction: G.deductions.inlaw, mb: 0, heir: false });
}
for (var ri = 0; ri < recipients.length; ri++) {
recipients[ri].deductionTotal = recipients[ri].deduction + recipients[ri].mb;
}
var peopleCount = recipients.length;
var heirCount = spouse + adult + minor;
var valid = total > 0 && peopleCount > 0;
if (total <= 0) warnings.push('총 이전 재산을 입력하면 세 가지 전략의 세금을 비교합니다.');
if (peopleCount === 0) warnings.push('수증자를 1명 이상 지정해야 증여세를 계산할 수 있습니다.');
if (valid && marriageBirth && adult + minor === 0) {
warnings.push('혼인·출산 증여재산공제는 직계존속이 자녀에게 증여할 때만 적용됩니다. 자녀가 없어 반영하지 않았습니다.');
}
function taxForRecipients(amount) {
var shares = giftPlanShares(amount, peopleCount);
var rows = [];
var sumTax = 0, sumComputed = 0, sumBase = 0, sumDeduction = 0;
for (var i = 0; i < peopleCount; i++) {
var rec = recipients[i];
var row = giftPlanTaxOf(shares[i], rec.deductionTotal);
rows.push({
label: rec.label,
type: rec.type,
amount: row.amount,
deduction: row.deduction,
taxable: row.taxable,
computedTax: row.computedTax,
filingCredit: row.filingCredit,
tax: row.tax
});
sumTax += row.tax;
sumComputed += row.computedTax;
sumBase += row.taxable;
sumDeduction += row.deduction;
}
return { amount: amount, rows: rows, tax: sumTax, computedTax: sumComputed, taxBase: sumBase, deductionTotal: sumDeduction };
}
var oneTax, oneComputed, oneBase, oneRows;
if (valid) {
var one = taxForRecipients(total);
oneTax = one.tax; oneComputed = one.computedTax; oneBase = one.taxBase; oneRows = one.rows;
} else {
oneTax = 0; oneComputed = 0; oneBase = 0; oneRows = [];
}
var splitRounds = [];
var splitTax = 0, splitComputed = 0, splitBase = 0;
if (valid) {
var perRound = Math.floor(total / rounds);
for (var rd = 1; rd <= rounds; rd++) {
var roundAmount = (rd === rounds) ? (total - perRound * (rounds - 1)) : perRound;
var rr = taxForRecipients(roundAmount);
splitTax += rr.tax;
splitComputed += rr.computedTax;
splitBase += rr.taxBase;
splitRounds.push({
round: rd,
amount: roundAmount,
tax: rr.tax,
computedTax: rr.computedTax,
taxBase: rr.taxBase,
cumulativeTax: splitTax,
rows: rr.rows
});
}
}
function mixedAt(pct) {
var p = Math.max(0, Math.min(100, Math.round(pct)));
var preGift = Math.floor(total * p / 100);
var remaining = total - preGift;
var pre = valid ? taxForRecipients(preGift) : { amount: 0, rows: [], tax: 0, computedTax: 0, taxBase: 0, deductionTotal: 0 };
var out = {
pct: p,
preGift: preGift,
remaining: remaining,
preGiftTax: pre.tax,
preGiftComputedTax: pre.computedTax,
preGiftTaxBase: pre.taxBase,
preRows: pre.rows,
inheritTaxBase: 0,
inheritComputedTax: 0,
basicOrLump: 0,
personalTotal: 0,
baseMode: 'lump',
spouseDeduction: 0,
totalDeduction: 0,
priorCredit: 0,
inhFilingCredit: 0,
inheritTax: 0,
totalTax: pre.tax
};
if (!valid) return out;
if (remaining <= 0) return out;
if (heirCount === 0) {
var allNow = taxForRecipients(total);
out.preGiftTax = allNow.tax;
out.preGiftComputedTax = allNow.computedTax;
out.preGiftTaxBase = allNow.taxBase;
out.preRows = allNow.rows;
out.remaining = 0;
out.totalTax = allNow.tax;
out.noHeirFallback = true;
return out;
}
var estateAggregate = remaining + preGift;
var childCount = adult + minor;
var personalTotal = G.inheritBasicDeduction + childCount * G.inheritChildDeduction;
var spouseOnly = spouse === 1 && childCount === 0;
var lumpAllowed = !spouseOnly;
var basicOrLump = Math.max(personalTotal, lumpAllowed ? G.inheritLumpSumDeduction : 0);
var spouseDeduction = 0;
if (spouse === 1) {
var share = childCount > 0 ? 1.5 / (1.5 + childCount) : 1;
var spouseActual = Math.floor(remaining * share);
var spouseLimit = Math.min(G.spouseInheritMax, Math.floor(estateAggregate * share));
spouseDeduction = Math.max(G.spouseInheritMin, Math.min(spouseActual, spouseLimit));
}
var totalDeduction = Math.min(estateAggregate, basicOrLump + spouseDeduction);
var inheritTaxBase = Math.max(0, estateAggregate - totalDeduction);
var inhBracket = bracketTaxOf(inheritTaxBase);
var inheritComputed = inhBracket.tax;
var priorCap = inheritTaxBase > 0 ? Math.floor(inheritComputed * pre.taxBase / inheritTaxBase) : 0;
var priorCredit = Math.min(pre.computedTax, priorCap, inheritComputed);
var afterCredit = inheritComputed - priorCredit;
var inhFiling = Math.round(afterCredit * G.filingCreditRatePct / 100);
var inheritTax = afterCredit - inhFiling;
out.inheritTaxBase = inheritTaxBase;
out.inheritComputedTax = inheritComputed;
out.personalTotal = personalTotal;
out.basicOrLump = basicOrLump;
out.baseMode = (lumpAllowed && G.inheritLumpSumDeduction >= personalTotal) ? 'lump' : 'basic';
out.spouseDeduction = spouseDeduction;
out.totalDeduction = totalDeduction;
out.priorCredit = priorCredit;
out.inhFilingCredit = inhFiling;
out.inheritTax = inheritTax;
out.totalTax = pre.tax + inheritTax;
return out;
}
var mixed = valid ? mixedAt(preGiftPct) : mixedAt(50);
if (valid && heirCount === 0) {
warnings.push('배우자·자녀가 없어 상속 대상이 없습니다. 사전증여+상속 혼합은 전액 한 번에 증여로 계산했습니다.');
}
var inheritOnlyTax = 0;
var bestMixPct = null, bestMixTax = null;
if (valid && heirCount > 0) {
inheritOnlyTax = mixedAt(0).totalTax;
for (var p = 0; p <= 100; p += 5) {
var mm = mixedAt(p).totalTax;
if (bestMixTax === null || mm < bestMixTax) { bestMixTax = mm; bestMixPct = p; }
}
} else if (valid) {
inheritOnlyTax = 0;
}
var options = [
{ key: 'one', label: '한 번에 증여', tax: oneTax },
{ key: 'split', label: '10년 단위 분할 증여', tax: splitTax },
{ key: 'mixed', label: '사전증여+상속 혼합', tax: mixed.totalTax }
];
var best = options[0];
for (var oi = 1; oi < options.length; oi++) {
if (options[oi].tax < best.tax) best = options[oi];
}
var bestSaving = oneTax - best.tax;
var verdict, verdictKey;
if (!valid) {
verdict = '입력 대기';
verdictKey = 'none';
} else if (best.key === 'one' || bestSaving <= 0) {
verdict = '한 번에 증여가 그대로 최선';
verdictKey = 'one';
bestSaving = 0;
} else if (best.key === 'split') {
verdict = '10년 단위 분할 증여가 유리';
verdictKey = 'split';
} else {
verdict = '사전증여+상속 혼합이 유리';
verdictKey = 'mixed';
}
if (valid && spouse === 1 && mixed.remaining > 0 && oneRows.length) {
var spouseRow = oneRows[0];
if (spouseRow.type === 'spouse' && spouseRow.amount < G.deductions.spouse) {
warnings.push('한 번에 증여할 때 배우자에게 배정된 금액(' + comma(spouseRow.amount) + '원)이 배우자 공제 한도 6억 원보다 적어 공제가 일부 남습니다. 배우자 몫을 늘리는 배분은 세금이 더 줄 수 있습니다.');
}
}
if (valid && heirCount > 0 && bestMixPct !== null && (bestMixTax < mixed.totalTax)) {
warnings.push('이 구성에서는 사전증여 ' + bestMixPct + '%·상속 ' + (100 - bestMixPct) + '%일 때 세금이 가장 적습니다(' + comma(bestMixTax) + '원).');
}
return {
valid: valid,
warnings: warnings,
total: total,
spouse: spouse,
adultChildren: adult,
minorChildren: minor,
inlaws: inlaw,
marriageBirth: marriageBirth,
peopleCount: peopleCount,
heirCount: heirCount,
rounds: rounds,
preGiftPct: preGiftPct,
one: {
tax: oneTax,
computedTax: oneComputed,
taxBase: oneBase,
rows: oneRows,
netAfterTax: total - oneTax,
effectiveRatePct: total > 0 ? Math.round(oneTax / total * 10000) / 100 : 0
},
split: {
rounds: splitRounds,
tax: splitTax,
computedTax: splitComputed,
taxBase: splitBase,
saving: oneTax - splitTax,
netAfterTax: total - splitTax
},
mixed: mixed,
mixedSaving: oneTax - mixed.totalTax,
inheritOnlyTax: inheritOnlyTax,
bestMixPct: bestMixPct,
bestMixTax: bestMixTax,
bestKey: best.key,
bestLabel: best.label,
bestTax: best.tax,
bestSaving: bestSaving,
verdict: verdict,
verdictKey: verdictKey
};
}
Calc.GIFT_TAX = GIFT_TAX;
Calc.bracketTaxOf = bracketTaxOf;
Calc.GIFT_PLAN = GIFT_PLAN;
Calc.giftPlanShares = giftPlanShares;
Calc.giftPlanTaxOf = giftPlanTaxOf;
Calc.giftTaxPlanCalc = giftTaxPlanCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
