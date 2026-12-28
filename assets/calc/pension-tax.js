/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
var PENSION_LIMITS = {
savingsLimit: 6000000,        // 연금저축 단독 세액공제 한도(연)
combinedLimit: 9000000,       // 연금저축 + IRP 합산 세액공제 한도(연)
annualLimit: 18000000,        // 연금계좌 연 납입한도(DC·IRP 자기부담금 포함)
salaryThreshold: 55000000,    // 총급여 5,500만 원 기준(종합소득금액 4,500만 원)
pensionIncomeThreshold: 15000000, // 사적연금 저율 분리과세 한도(연)
maxAge: 100,
minPayoutAge: 55,
maxReturnPct: 20,
maxPayoutYears: 50
};
var PENSION_CREDIT = {
low: {
key: 'low',
salaryMax: 55000000,
ratePct: 16.5,
incomePct: 15,
localPct: 1.5,
label: '총급여 5,500만 원 이하 · 16.5%'
},
high: {
key: 'high',
salaryMax: Infinity,
ratePct: 13.2,
incomePct: 12,
localPct: 1.2,
label: '총급여 5,500만 원 초과 · 13.2%'
}
};
var PENSION_PAYOUT_TAX = [
{ key: 'over80', minAge: 80, ratePct: 3.3, incomePct: 3, localPct: 0.3, label: '80세 이상 · 3.3%' },
{ key: '70s', minAge: 70, ratePct: 4.4, incomePct: 4, localPct: 0.4, label: '70~79세 · 4.4%' },
{ key: '55to69', minAge: 55, ratePct: 5.5, incomePct: 5, localPct: 0.5, label: '55~69세 · 5.5%' },
{ key: 'under55', minAge: 0, ratePct: 16.5, incomePct: 15, localPct: 1.5, label: '55세 미만 · 16.5% (연금 외 수령)' }
];
function pensionBracketOf(salary) {
return nonNeg(salary) > PENSION_LIMITS.salaryThreshold ? PENSION_CREDIT.high : PENSION_CREDIT.low;
}
function pensionCredit(savings, irp, salary) {
var s = Math.min(won(nonNeg(savings)), PENSION_LIMITS.annualLimit);
var i = Math.min(won(nonNeg(irp)), PENSION_LIMITS.annualLimit);
var bracket = pensionBracketOf(salary);
var savingsEligible = Math.min(s, PENSION_LIMITS.savingsLimit);
var irpEligible = Math.min(i, PENSION_LIMITS.combinedLimit - savingsEligible);
var eligible = savingsEligible + irpEligible;
var incomeTax = Math.floor(eligible * bracket.incomePct / 100);
var localTax = Math.floor(incomeTax * 0.1);
var total = incomeTax + localTax;
var contribution = s + i;
return {
bracket: bracket,
savings: s,
irp: i,
contribution: contribution,
savingsEligible: savingsEligible,
irpEligible: irpEligible,
eligible: eligible,
savingsUnused: Math.max(0, s - savingsEligible),
irpUnused: Math.max(0, i - irpEligible),
excess: Math.max(0, contribution - eligible),
incomeTax: incomeTax,
localTax: localTax,
total: total,
effectivePct: contribution > 0 ? (total / contribution * 100) : 0
};
}
var PENSION_TAX = {
yearsMin: 1,
yearsMax: 40,
terminationRatePct: 16.5,
overLimitRatePct: 16.5,
incomeThreshold: PENSION_LIMITS.pensionIncomeThreshold
};
function pensionTaxCalc(input) {
input = input || {};
var warnings = [];
var yearsRaw = Math.round(toNum(input.years, 5));
var years = Math.max(PENSION_TAX.yearsMin, Math.min(PENSION_TAX.yearsMax, yearsRaw));
if (yearsRaw !== years) {
warnings.push('납입 기간은 ' + PENSION_TAX.yearsMin + '~' + PENSION_TAX.yearsMax + '년 범위로 계산합니다. ' + years + '년을 적용했습니다.');
}
var credit = pensionCredit(input.savings, input.irp, input.salary);
var ageKey = String(input.ageKey || '55to69');
var ageTax = null;
for (var i = 0; i < PENSION_PAYOUT_TAX.length; i++) {
if (PENSION_PAYOUT_TAX[i].key === ageKey) { ageTax = PENSION_PAYOUT_TAX[i]; break; }
}
if (!ageTax || ageTax.key === 'under55') ageTax = PENSION_PAYOUT_TAX[2];
var annualPension = won(nonNeg(input.annualPension));
var gain = won(nonNeg(input.gain));
var overLimit = annualPension > PENSION_TAX.incomeThreshold;
var pensionRatePct = overLimit ? PENSION_TAX.overLimitRatePct : ageTax.ratePct;
var valid = credit.contribution > 0;
var eligibleTotal = credit.eligible * years;
var contributionTotal = credit.contribution * years;
var excessTotal = credit.excess * years;
var taxableBalance = eligibleTotal + gain;
var totalBalance = contributionTotal + gain;
var creditTotal = credit.total * years;
var terminationTax = won(taxableBalance * PENSION_TAX.terminationRatePct / 100);
var pensionTotalTax = won(taxableBalance * pensionRatePct / 100);
var pensionAnnualTax = won(annualPension * pensionRatePct / 100);
var pensionAnnualNet = annualPension - pensionAnnualTax;
var netPension = creditTotal - pensionTotalTax;
var netTerm = creditTotal - terminationTax;
var savingVsTerm = terminationTax - pensionTotalTax;
var payoutYears = (annualPension > 0 && totalBalance > 0) ? Math.ceil(totalBalance / annualPension) : 0;
var otherBracket = credit.bracket.key === 'low' ? PENSION_CREDIT.high : PENSION_CREDIT.low;
var otherIncome = Math.floor(credit.eligible * otherBracket.incomePct / 100);
var otherLocal = Math.floor(otherIncome * 0.1);
var otherTotal = otherIncome + otherLocal;
var ageOptions = [];
for (var a = 2; a >= 0; a--) {
var opt = PENSION_PAYOUT_TAX[a];
var oAnnual = won(annualPension * opt.ratePct / 100);
ageOptions.push({
key: opt.key,
label: opt.label,
ratePct: opt.ratePct,
annualTax: oAnnual,
annualNet: annualPension - oAnnual,
totalTax: won(taxableBalance * opt.ratePct / 100),
highlighted: !overLimit && opt.key === ageTax.key
});
}
ageOptions.push({
key: 'overLimit',
label: '연 1,500만 원 초과 · 16.5% 분리과세(또는 종합과세)',
ratePct: PENSION_TAX.overLimitRatePct,
annualTax: won(annualPension * PENSION_TAX.overLimitRatePct / 100),
annualNet: annualPension - won(annualPension * PENSION_TAX.overLimitRatePct / 100),
totalTax: won(taxableBalance * PENSION_TAX.overLimitRatePct / 100),
highlighted: overLimit
});
var verdict, verdictKey;
if (!valid) {
verdict = '입력 대기';
verdictKey = 'none';
} else if (overLimit) {
verdict = '연 1,500만 원 초과 · 16.5%';
verdictKey = 'over';
} else {
verdict = ageTax.ratePct + '% 연금수령 유리';
verdictKey = 'safe';
}
if (credit.contribution <= 0) {
warnings.push('연금저축·IRP 납입액을 입력하면 세액공제액과 수령 방식별 세금을 계산합니다.');
}
if (credit.savingsUnused > 0) {
warnings.push('연금저축은 단독으로 연 600만 원까지만 세액공제됩니다. 600만 원을 넘긴 ' + comma(credit.savingsUnused) + '원은 올해 세액공제 대상이 아닙니다(과세이연 효과는 유지).');
}
if (credit.irpUnused > 0) {
warnings.push('연금저축과 IRP를 합친 공제 한도(900만 원)를 넘은 ' + comma(credit.irpUnused) + '원은 올해 세액공제 대상이 아닙니다.');
}
if (nonNeg(input.salary) <= 0) {
warnings.push('총급여를 입력하면 16.5%·13.2% 구간이 자동으로 정해집니다. 지금은 5,500만 원 이하(16.5%)로 계산했습니다.');
}
if (overLimit) {
warnings.push('연간 연금 수령액 ' + comma(annualPension) + '원이 1,500만 원을 넘어, 3.3~5.5% 저율 분리과세 대신 16.5% 분리과세 또는 종합과세를 선택해야 합니다.');
}
if (annualPension <= 0) {
warnings.push('연간 연금 수령액을 입력하면 나이대별 연금소득세와 1,500만 원 한도 적용 여부를 계산합니다.');
}
if (gain > 0 && credit.eligible <= 0) {
warnings.push('세액공제 받은 납입금이 없으면 중도해지 시 운용수익에만 기타소득세가 붙습니다.');
}
return {
valid: valid,
years: years,
salary: won(nonNeg(input.salary)),
annualPension: annualPension,
gain: gain,
ageKey: ageTax.key,
ageLabel: ageTax.label,
ageRatePct: ageTax.ratePct,
overLimit: overLimit,
incomeThreshold: PENSION_TAX.incomeThreshold,
pensionRatePct: pensionRatePct,
credit: credit,
bracket: credit.bracket,
otherBracketLabel: otherBracket.label,
otherBracketRatePct: otherBracket.ratePct,
otherBracketTotal: otherTotal,
bracketDiff: credit.total - otherTotal,
eligible: credit.eligible,
contribution: credit.contribution,
excess: credit.excess,
savings: credit.savings,
irp: credit.irp,
savingsEligible: credit.savingsEligible,
irpEligible: credit.irpEligible,
savingsUnused: credit.savingsUnused,
irpUnused: credit.irpUnused,
creditRatePct: credit.bracket.ratePct,
creditLabel: credit.bracket.label,
creditIncomeTax: credit.incomeTax,
creditLocalTax: credit.localTax,
creditTotal: credit.total,
creditEffectivePct: credit.effectivePct,
remainingLimit: Math.max(0, PENSION_LIMITS.combinedLimit - credit.eligible),
eligibleTotal: eligibleTotal,
contributionTotal: contributionTotal,
excessTotal: excessTotal,
taxableBalance: taxableBalance,
totalBalance: totalBalance,
creditTotalCumulative: creditTotal,
terminationTax: terminationTax,
pensionTotalTax: pensionTotalTax,
pensionAnnualTax: pensionAnnualTax,
pensionAnnualNet: pensionAnnualNet,
netPension: netPension,
netTerm: netTerm,
savingVsTerm: savingVsTerm,
payoutYears: payoutYears,
ageOptions: ageOptions,
verdict: verdict,
verdictKey: verdictKey,
limits: PENSION_LIMITS,
warnings: warnings
};
}
Calc.PENSION_LIMITS = PENSION_LIMITS;
Calc.PENSION_CREDIT = PENSION_CREDIT;
Calc.PENSION_PAYOUT_TAX = PENSION_PAYOUT_TAX;
Calc.pensionBracketOf = pensionBracketOf;
Calc.pensionCredit = pensionCredit;
Calc.PENSION_TAX = PENSION_TAX;
Calc.pensionTaxCalc = pensionTaxCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
