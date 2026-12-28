/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
var RENT_VS = {
year: 2026,
baseRatePct: 3.25,           // 한국은행 기준금리 (2026.11.26 기준)
legalSpreadPct: 2,
legalCapPct: 10,
creditLimit: 10000000,       // 연 월세 세액공제 한도
creditRates: { '17': 0.17, '15': 0.15, 'none': 0 },
guaranteeDefaultPct: 0.128,  // 전세보증보험료율 기본값(연, 참고)
defaultOppPct: 3.0,
tieMonthly: 10000,           // 월 평균 차이 1만 원 미만 → 거의 동일
maxRatePct: 30,
maxGuaranteePct: 5,
maxOppPct: 20,
maxBaseRatePct: 10,
minYears: 0.5,
maxYears: 10
};
function rentVsJeonseCalc(input) {
input = input || {};
var jDeposit = nonNeg(input.jeonseDeposit);
var jCashRaw = nonNeg(input.jeonseCash);
var jRatePct = Math.max(0, Math.min(toNum(input.jeonseRatePct, 0), RENT_VS.maxRatePct));
var gRatePct = Math.max(0, Math.min(toNum(input.jeonseGuaranteeRatePct, RENT_VS.guaranteeDefaultPct), RENT_VS.maxGuaranteePct));
var wDeposit = nonNeg(input.monthlyDeposit);
var wRentMonthly = nonNeg(input.monthlyRent);
var maintDiff = toNum(input.maintDiff, 0);
var wLoanRaw = nonNeg(input.monthlyLoan);
var wLoanRatePct = Math.max(0, Math.min(toNum(input.monthlyLoanRatePct, 0), RENT_VS.maxRatePct));
var oppPct = Math.max(0, Math.min(toNum(input.opportunityPct, RENT_VS.defaultOppPct), RENT_VS.maxOppPct));
var baseRatePct = Math.max(0, Math.min(toNum(input.baseRatePct, RENT_VS.baseRatePct), RENT_VS.maxBaseRatePct));
var termYearsIn = toNum(input.termYears, 2);
var termYears = termYearsIn > 0 ? Math.min(Math.max(termYearsIn, RENT_VS.minYears), RENT_VS.maxYears) : 2;
var creditKey = String(input.creditKey == null ? '17' : input.creditKey);
if (!Object.prototype.hasOwnProperty.call(RENT_VS.creditRates, creditKey)) creditKey = '17';
var creditRate = RENT_VS.creditRates[creditKey];
var warnings = [];
var valid = jDeposit > 0 && (wRentMonthly > 0 || wDeposit > 0);
var jLoan = Math.max(0, jDeposit - jCashRaw);
if (jDeposit > 0 && jCashRaw > jDeposit) {
warnings.push('보유 현금이 전세 보증금보다 큽니다. 자기자본은 전세 보증금(' + comma(jDeposit) + '원)까지만 반영했습니다.');
}
var jOwn = jDeposit - jLoan;
var jInterestYear = jLoan * jRatePct / 100;
var jOpportunityYear = jOwn * oppPct / 100;
var jGuaranteeYear = jDeposit * gRatePct / 100;
var jYearR = won(jInterestYear + jOpportunityYear + jGuaranteeYear);
var wLoan = Math.min(wLoanRaw, wDeposit);
if (wDeposit > 0 && wLoanRaw > wDeposit) {
warnings.push('월세 보증금 대출이 보증금보다 큽니다. 보증금과 같은 금액으로 계산했습니다.');
}
var wOwn = wDeposit - wLoan;
var wInterestYear = wLoan * wLoanRatePct / 100;
var wOpportunityYear = wOwn * oppPct / 100;
var wRentYear = wRentMonthly * 12;
var wMaintYear = maintDiff * 12;
var creditBase = Math.min(wRentYear, RENT_VS.creditLimit);
var credit = creditRate > 0 ? won(creditBase * creditRate) : 0;
var creditCapped = creditRate > 0 && wRentYear > RENT_VS.creditLimit;
var wYearR = won(wRentYear + wMaintYear + wInterestYear + wOpportunityYear - credit);
if (maintDiff < 0) {
warnings.push('관리비 차이가 음수입니다. 월세 쪽 관리비가 전세 쪽보다 적다는 뜻으로 넣었습니다.');
}
var diffYear = jYearR - wYearR;          // 양수면 전세가 비쌈 → 월세 유리
var diffMonthRaw = diffYear / 12;
var tie = Math.abs(diffMonthRaw) < RENT_VS.tieMonthly;
var winner = tie ? 'tie' : (diffYear > 0 ? 'monthly' : 'jeonse');
var winnerLabel = winner === 'monthly' ? '월세 유리' : (winner === 'jeonse' ? '전세 유리' : '거의 동일');
var jTotal = won(jYearR * termYears);
var wTotal = won(wYearR * termYears);
var diffTerm = jTotal - wTotal;
var conversionBase = jDeposit - wDeposit;
var conversionRatePct = conversionBase > 0 ? (wRentMonthly * 12) / conversionBase * 100 : null;
var legalRatePct = Math.min(baseRatePct + RENT_VS.legalSpreadPct, RENT_VS.legalCapPct);
var legalMonthlyRent = conversionBase > 0 ? won(conversionBase * legalRatePct / 100 / 12) : null;
if (!valid) {
warnings.push('전세 보증금과 월세(또는 월세 보증금)를 입력하면 두 조건의 주거비를 비교합니다.');
}
return {
year: RENT_VS.year,
valid: valid,
warnings: warnings,
termYears: termYears,
termMonths: Math.round(termYears * 12),
jeonse: {
deposit: won(jDeposit),
cash: won(jCashRaw),
loan: won(jLoan),
ownCapital: won(jOwn),
ratePct: jRatePct,
guaranteeRatePct: gRatePct,
interestYear: won(jInterestYear),
opportunityYear: won(jOpportunityYear),
guaranteeYear: won(jGuaranteeYear),
guaranteeTotal: won(jGuaranteeYear * termYears),
totalYear: jYearR,
totalMonth: won(jYearR / 12),
totalTerm: jTotal
},
monthly: {
deposit: won(wDeposit),
loan: won(wLoan),
ownCapital: won(wOwn),
loanRatePct: wLoanRatePct,
rentMonthly: won(wRentMonthly),
rentYear: won(wRentYear),
maintDiff: won(maintDiff),
maintYear: won(wMaintYear),
interestYear: won(wInterestYear),
opportunityYear: won(wOpportunityYear),
creditBase: won(creditBase),
creditRatePct: creditRate * 100,
credit: won(credit),
creditCapped: creditCapped,
creditLimit: RENT_VS.creditLimit,
totalYear: wYearR,
totalMonth: won(wYearR / 12),
totalTerm: wTotal
},
diffYear: won(diffYear),
diffMonth: won(diffMonthRaw),
diffTerm: won(diffTerm),
winner: winner,
winnerLabel: winnerLabel,
savingsYear: won(Math.abs(diffYear)),
savingsMonth: won(Math.abs(diffMonthRaw)),
savingsTerm: won(Math.abs(diffTerm)),
conversionBase: won(conversionBase),
conversionRatePct: conversionRatePct,
legalRatePct: legalRatePct,
legalMonthlyRent: legalMonthlyRent,
baseRatePct: baseRatePct,
creditKey: creditKey,
creditApplied: creditRate > 0,
opportunityPct: oppPct
};
}
Calc.RENT_VS = RENT_VS;
Calc.rentVsJeonseCalc = rentVsJeonseCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
