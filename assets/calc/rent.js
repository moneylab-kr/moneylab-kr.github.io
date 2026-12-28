/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won;
var RENT_CREDIT = {
'5500': { key: '5500', rate: 0.17, label: '총급여 5,500만 원 이하 (17%)' },
'8000': { key: '8000', rate: 0.15, label: '총급여 5,500만~8,000만 원 (15%)' },
'over': { key: 'over', rate: 0, label: '총급여 8,000만 원 초과 (해당 없음)' }
};
var RENT_CREDIT_LIMIT = 10000000;
function compareRent(input) {
var jDeposit = nonNeg(input.jeonseDeposit);
var jLoanRaw = nonNeg(input.jeonseLoan);
var jRatePct = Math.max(0, Math.min(toNum(input.jeonseRatePct, 0), 30));
var oppPct = Math.max(0, Math.min(toNum(input.opportunityPct, 0), 20));
var wDeposit = nonNeg(input.monthlyDeposit);
var wRent = nonNeg(input.monthlyRent);
var wMaint = toNum(input.maintDiff, 0); // 관리비 차이(월). 음수 가능
var bracket = RENT_CREDIT[input.salaryBracket] || RENT_CREDIT['5500'];
var useCredit = input.useRentCredit !== false;
var warnings = [];
var jLoan = jLoanRaw;
if (jLoan > jDeposit && jDeposit > 0) {
jLoan = jDeposit;
warnings.push('전세대출이 보증금보다 큽니다. 보증금과 같은 금액으로 계산했습니다.');
}
if (jDeposit === 0 && jLoanRaw > 0) {
jLoan = 0;
warnings.push('전세 보증금이 0원이면 전세대출도 0원으로 계산됩니다.');
}
var jInterestYear = jLoan * jRatePct / 100;
var jOwnCapital = Math.max(0, jDeposit - jLoan);
var jOpportunityYear = jOwnCapital * oppPct / 100;
var jYear = jInterestYear + jOpportunityYear;
var wRentYear = wRent * 12;
var wMaintYear = wMaint * 12;
var wOpportunityYear = wDeposit * oppPct / 100;
var creditBase = Math.min(wRentYear, RENT_CREDIT_LIMIT);
var credit = useCredit ? won(creditBase * bracket.rate) : 0;
var creditCapped = useCredit && wRentYear > RENT_CREDIT_LIMIT;
var wYear = wRentYear + wMaintYear + wOpportunityYear - credit;
var jYearR = won(jYear);
var wYearR = won(wYear);
var diffYear = jYearR - wYearR;   // 양수면 월세가 유리
var diffMonth = diffYear / 12;
var breakEvenRatePct = null;
if (jLoan > 0) {
breakEvenRatePct = ((wYearR - won(jOpportunityYear)) / jLoan) * 100;
}
return {
warnings: warnings,
jeonse: {
deposit: won(jDeposit),
loan: won(jLoan),
ratePct: jRatePct,
ownCapital: won(jOwnCapital),
interestYear: won(jInterestYear),
opportunityYear: won(jOpportunityYear),
totalYear: jYearR,
totalMonth: won(jYearR / 12)
},
monthly: {
deposit: won(wDeposit),
rent: won(wRent),
maintDiff: won(wMaint),
rentYear: won(wRentYear),
maintYear: won(wMaintYear),
opportunityYear: won(wOpportunityYear),
credit: won(credit),
creditRatePct: useCredit ? bracket.rate * 100 : 0,
creditCapped: creditCapped,
creditLimit: RENT_CREDIT_LIMIT,
totalYear: wYearR,
totalMonth: won(wYearR / 12)
},
diffYear: won(diffYear),
diffMonth: won(diffMonth),
winner: diffYear > 0 ? 'monthly' : (diffYear < 0 ? 'jeonse' : 'tie'),
winnerAmountYear: won(Math.abs(diffYear)),
winnerAmountMonth: won(Math.abs(diffMonth)),
breakEvenRatePct: breakEvenRatePct === null ? null : breakEvenRatePct,
salaryBracket: bracket.key,
creditApplied: useCredit,
opportunityPct: oppPct
};
}
Calc.RENT_CREDIT = RENT_CREDIT;
Calc.RENT_CREDIT_LIMIT = RENT_CREDIT_LIMIT;
Calc.compareRent = compareRent;
})(typeof globalThis !== 'undefined' ? globalThis : this);
