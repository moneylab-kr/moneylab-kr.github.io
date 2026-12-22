/* 머니랩 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
function toNum(v, fallback) {
var n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''));
return isFinite(n) ? n : (fallback || 0);
}
function nonNeg(v) {
var n = toNum(v, 0);
return n < 0 ? 0 : n;
}
function floorTo(n, unit) {
return Math.floor(n / unit) * unit;
}
function won(n) {
if (!isFinite(n)) return 0;
return Math.round(n);
}
function comma(n) {
var v = won(n);
var neg = v < 0;
var s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
return (neg ? '-' : '') + s;
}
var INCOME_TAX_BRACKETS = [
{ limit: 14000000, rate: 0.06, deduction: 0 },
{ limit: 50000000, rate: 0.15, deduction: 1260000 },
{ limit: 88000000, rate: 0.24, deduction: 5760000 },
{ limit: 150000000, rate: 0.35, deduction: 15440000 },
{ limit: 300000000, rate: 0.38, deduction: 19940000 },
{ limit: 500000000, rate: 0.40, deduction: 25940000 },
{ limit: 1000000000, rate: 0.42, deduction: 35940000 },
{ limit: Infinity, rate: 0.45, deduction: 65940000 }
];
function incomeTaxBracketOf(taxBase) {
var base = Math.max(0, toNum(taxBase, 0));
for (var i = 0; i < INCOME_TAX_BRACKETS.length; i++) {
if (base <= INCOME_TAX_BRACKETS[i].limit) return INCOME_TAX_BRACKETS[i];
}
return INCOME_TAX_BRACKETS[INCOME_TAX_BRACKETS.length - 1];
}
function earnedIncomeDeduction(gross) {
var g = Math.max(0, toNum(gross, 0));
var d;
if (g <= 5000000) d = g * 0.7;
else if (g <= 15000000) d = 3500000 + (g - 5000000) * 0.4;
else if (g <= 45000000) d = 7500000 + (g - 15000000) * 0.15;
else if (g <= 100000000) d = 12000000 + (g - 45000000) * 0.05;
else d = 14750000 + (g - 100000000) * 0.02;
if (d > 20000000) d = 20000000;   // 한도 2,000만 원
if (d > g) d = g;
return won(d);
}
S.toNum = toNum;
S.nonNeg = nonNeg;
S.floorTo = floorTo;
S.won = won;
S.comma = comma;
S.INCOME_TAX_BRACKETS = INCOME_TAX_BRACKETS;
S.incomeTaxBracketOf = incomeTaxBracketOf;
S.earnedIncomeDeduction = earnedIncomeDeduction;
Calc.version = '1.18.0';
Calc.INCOME_TAX_BRACKETS = INCOME_TAX_BRACKETS;
Calc.earnedIncomeDeduction = earnedIncomeDeduction;
Calc.floorTo = floorTo;
})(typeof globalThis !== 'undefined' ? globalThis : this);
