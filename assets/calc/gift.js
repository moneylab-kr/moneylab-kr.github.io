/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won;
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
var GIFT_DEDUCTIONS = {
spouse:   { key: 'spouse',   label: '배우자', shortLabel: '배우자', amount: 600000000 },
ascAdult: { key: 'ascAdult', label: '직계존속 → 성인 자녀', shortLabel: '직계존속→성인', amount: 50000000 },
ascMinor: { key: 'ascMinor', label: '직계존속 → 미성년 자녀', shortLabel: '직계존속→미성년', amount: 20000000 },
desc:     { key: 'desc',     label: '직계비속(자녀) → 부모', shortLabel: '직계비속', amount: 50000000 },
other:    { key: 'other',    label: '기타친족(4촌 이내 혈족·3촌 이내 인척)', shortLabel: '기타친족', amount: 10000000 }
};
var INHERITANCE_TAX = {
basicDeduction: 200000000,     // 기초공제(제18조)
lumpSumDeduction: 500000000,   // 일괄공제(제21조)
childDeduction: 50000000,      // 자녀 1명당(제20조①1호)
minorPerYear: 10000000,        // 미성년자 1천만 원 × 19세까지 남은 연수(제20조①2호)
elderDeduction: 50000000,      // 65세 이상 1명당(제20조①3호)
spouseMin: 500000000,          // 배우자 상속공제 최소 5억(제19조④)
spouseMax: 3000000000,         // 배우자 상속공제 최대 30억(제19조①2호)
financeThreshold: 20000000,    // 순금융재산 2천만 원(제22조)
financeRatePct: 20,            // 2천만 원 초과 시 20%
financeFloor: 20000000,        // 20%와 2천만 원 중 큰 금액
financeMax: 200000000,         // 최대 2억 원
funeralMin: 5000000,           // 장례비는 500만 원 미만이어도 500만 원(영 제9조②)
funeralMax: 10000000,          // 직접 장례비 최대 1,000만 원
bonganMax: 5000000             // 봉안시설·자연장지 사용료 최대 500만 원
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
function giftTaxOf(input) {
input = input || {};
var warnings = [];
var relation = GIFT_DEDUCTIONS[input.relation] ? input.relation : 'ascAdult';
var rel = GIFT_DEDUCTIONS[relation];
var amount = nonNeg(input.amount);
var priorAmount = nonNeg(input.priorAmount);
var priorPaidInput = nonNeg(input.priorPaid);
var isAsc = relation === 'ascAdult' || relation === 'ascMinor';
var marriageBirth = !!input.marriageBirth;
var generationSkip = !!input.generationSkip;
var valid = amount > 0;
if (amount <= 0) warnings.push('증여재산가액을 입력하면 증여세를 계산합니다.');
if (marriageBirth && !isAsc) {
warnings.push('혼인·출산 증여재산공제는 직계존속에게서 증여받을 때만 적용됩니다. 이번 계산에서는 적용하지 않았습니다.');
marriageBirth = false;
}
if (generationSkip && !isAsc) {
warnings.push('세대생략 할증은 조부모 등 직계존속이 손자녀 등에게 직접 증여할 때 적용됩니다. 이번 계산에서는 적용하지 않았습니다.');
generationSkip = false;
}
if (priorPaidInput > 0 && priorAmount <= 0) {
warnings.push('10년 이내 기증여재산가액이 없으면 기납부세액은 차감하지 않습니다.');
}
var totalGift = amount + priorAmount;
var deductionLimit = rel.amount;
var deduction = Math.min(deductionLimit, totalGift);
var mbLimit = isAsc ? GIFT_TAX.marriageBirthDeduction : 0;
var mbDeduction = marriageBirth ? Math.min(mbLimit, Math.max(0, totalGift - deduction)) : 0;
var taxBase = Math.max(0, totalGift - deduction - mbDeduction);
var bt = bracketTaxOf(taxBase);
var surchargeRatePct = 0;
if (generationSkip) {
surchargeRatePct = (relation === 'ascMinor' && totalGift > GIFT_TAX.skipMinorThreshold)
? GIFT_TAX.skipMinorRatePct : GIFT_TAX.skipRatePct;
}
var surcharge = Math.round(bt.tax * surchargeRatePct / 100);
var taxBeforeCredit = bt.tax + surcharge;
var priorPaidCredit = 0;
if (priorAmount > 0 && priorPaidInput > 0 && taxBeforeCredit > 0) {
var priorTaxBase = Math.max(0, priorAmount - Math.min(deductionLimit, priorAmount));
var priorCap = taxBase > 0 ? Math.floor(bt.tax * priorTaxBase / taxBase) : 0;
priorPaidCredit = Math.min(priorPaidInput, priorCap, taxBeforeCredit);
}
var creditBase = Math.max(0, taxBeforeCredit - priorPaidCredit);
var filingCredit = Math.round(creditBase * GIFT_TAX.filingCreditRatePct / 100);
var finalTax = Math.max(0, taxBeforeCredit - priorPaidCredit - filingCredit);
return {
mode: 'gift',
valid: valid,
relation: relation,
relationLabel: rel.label,
relationShort: rel.shortLabel,
amount: amount,
priorAmount: priorAmount,
totalGift: totalGift,
deductionLimit: deductionLimit,
deduction: deduction,
marriageBirth: marriageBirth,
marriageBirthLimit: mbLimit,
marriageBirthDeduction: mbDeduction,
taxBase: taxBase,
bracket: bt,
computedTax: bt.tax,
generationSkip: generationSkip,
surchargeRatePct: surchargeRatePct,
surcharge: surcharge,
taxBeforeCredit: taxBeforeCredit,
priorPaidInput: priorPaidInput,
priorPaidCredit: priorPaidCredit,
filingCredit: filingCredit,
finalTax: finalTax,
effectiveRatePct: totalGift > 0 ? Math.round(finalTax / totalGift * 10000) / 100 : 0,
remainingBasic: Math.max(0, deductionLimit - totalGift),
remainingWithMb: isAsc ? Math.max(0, deductionLimit + GIFT_TAX.marriageBirthDeduction - totalGift) : Math.max(0, deductionLimit - totalGift),
warnings: warnings
};
}
function inheritanceTaxOf(input) {
input = input || {};
var warnings = [];
var C = INHERITANCE_TAX;
var estate = nonNeg(input.estate);
var debt = nonNeg(input.debt);
var funeralInput = nonNeg(input.funeral);
var bongan = !!input.bongan;
var finance = nonNeg(input.finance);
var hasSpouse = !!input.hasSpouse;
var spouseActual = nonNeg(input.spouseActual);
var children = Math.min(10, Math.max(0, Math.round(toNum(input.children, 0))));
var minorYears = Math.min(20, Math.max(0, Math.round(toNum(input.minorYears, 0))));
var elders = Math.min(4, Math.max(0, Math.round(toNum(input.elders, 0))));
var valid = estate > 0;
if (estate <= 0) warnings.push('상속재산가액을 입력하면 상속세를 계산합니다.');
var funeralDirect = funeralInput > 0 ? Math.min(C.funeralMax, Math.max(C.funeralMin, funeralInput)) : 0;
var funeralBongan = bongan ? C.bonganMax : 0;
var funeralDeduction = funeralDirect + funeralBongan;
var deductibleTotal = debt + funeralDeduction;
var fromEstate = Math.min(estate, deductibleTotal);
if (estate > 0 && deductibleTotal > estate) {
warnings.push('채무·장례비용이 상속재산가액보다 커서 차감은 상속재산가액까지만 반영했습니다.');
}
var taxableEstate = estate - fromEstate;
var childDeduction = children * C.childDeduction;
var minorDeduction = minorYears * C.minorPerYear;
var elderDeduction = elders * C.elderDeduction;
var personalTotal = C.basicDeduction + childDeduction + minorDeduction + elderDeduction;
var spouseOnly = hasSpouse && children === 0 && elders === 0;
var lumpAllowed = !spouseOnly;   // 배우자 단독 상속이면 일괄공제 적용 불가(제21조②)
var basicMode, basicOrLump;
if (lumpAllowed && C.lumpSumDeduction >= personalTotal) {
basicMode = 'lump';
basicOrLump = C.lumpSumDeduction;
} else {
basicMode = 'basic';
basicOrLump = personalTotal;
}
var spouseShare = 0, spouseLimitRaw = 0, spouseLimit = 0, spouseDeduction = 0;
if (hasSpouse) {
if (children > 0) spouseShare = 1.5 / (1.5 + children);
else if (elders > 0) spouseShare = 1.5 / (1.5 + elders);
else spouseShare = 1;
spouseLimitRaw = Math.floor(taxableEstate * spouseShare);
spouseLimit = Math.min(spouseLimitRaw, C.spouseMax);
spouseDeduction = Math.max(C.spouseMin, Math.min(spouseActual, spouseLimit));
if (estate > 0 && spouseActual > estate) {
warnings.push('배우자가 실제 상속받은 금액이 상속재산가액보다 큽니다. 입력값을 확인하세요.');
}
}
var financeDeduction = 0;
if (finance > 0) {
if (finance <= C.financeThreshold) financeDeduction = finance;
else financeDeduction = Math.min(C.financeMax, Math.max(Math.round(finance * C.financeRatePct / 100), C.financeFloor));
}
var totalDeductionRaw = basicOrLump + spouseDeduction + financeDeduction;
var totalDeduction = Math.min(taxableEstate, totalDeductionRaw);
var deductionCapApplied = totalDeductionRaw > taxableEstate;
var taxBase = Math.max(0, taxableEstate - totalDeduction);
var bt = bracketTaxOf(taxBase);
var filingCredit = Math.round(bt.tax * GIFT_TAX.filingCreditRatePct / 100);
var finalTax = Math.max(0, bt.tax - filingCredit);
return {
mode: 'inherit',
valid: valid,
estate: estate,
debt: debt,
funeralInput: funeralInput,
funeralDirect: funeralDirect,
bongan: bongan,
funeralBongan: funeralBongan,
funeralDeduction: funeralDeduction,
fromEstate: fromEstate,
taxableEstate: taxableEstate,
basicDeduction: C.basicDeduction,
children: children,
minorYears: minorYears,
elders: elders,
childCountText: children + '명',
childDeduction: childDeduction,
minorDeduction: minorDeduction,
elderDeduction: elderDeduction,
personalTotal: personalTotal,
lumpSumDeduction: C.lumpSumDeduction,
spouseOnly: spouseOnly,
lumpAllowed: lumpAllowed,
basicMode: basicMode,
basicOrLump: basicOrLump,
hasSpouse: hasSpouse,
spouseActual: spouseActual,
spouseShare: spouseShare,
spouseLegalSharePct: Math.round(spouseShare * 10000) / 100,
spouseLimitRaw: spouseLimitRaw,
spouseLimit: spouseLimit,
spouseDeduction: spouseDeduction,
finance: finance,
financeDeduction: financeDeduction,
totalDeductionRaw: totalDeductionRaw,
totalDeduction: totalDeduction,
deductionCapApplied: deductionCapApplied,
taxBase: taxBase,
bracket: bt,
computedTax: bt.tax,
filingCredit: filingCredit,
finalTax: finalTax,
effectiveRatePct: estate > 0 ? Math.round(finalTax / estate * 10000) / 100 : 0,
warnings: warnings
};
}
Calc.GIFT_TAX = GIFT_TAX;
Calc.GIFT_DEDUCTIONS = GIFT_DEDUCTIONS;
Calc.INHERITANCE_TAX = INHERITANCE_TAX;
Calc.bracketTaxOf = bracketTaxOf;
Calc.giftTaxOf = giftTaxOf;
Calc.inheritanceTaxOf = inheritanceTaxOf;
})(typeof globalThis !== 'undefined' ? globalThis : this);
