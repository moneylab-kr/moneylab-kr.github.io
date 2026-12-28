/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma, incomeTaxBracketOf = S.incomeTaxBracketOf, earnedIncomeDeduction = S.earnedIncomeDeduction;
var CARD_OPT = {
year: 2026,
rateOptions: [6, 15, 24, 35, 38, 42, 45],
incomeDeductionBasic: 1500000,
localTaxRatePct: 10,
strategyLabels: {
golden: '문턱까지 신용 + 나머지 체크 (추천)',
allCredit: '전부 신용카드',
allDebit: '전부 체크카드·현금영수증',
keepMix: '지금 비율 유지'
}
};
function estimatedMarginalRatePct(salary) {
var g = nonNeg(salary);
if (g <= 0) return 6;
var base = Math.max(0, g - earnedIncomeDeduction(g) - CARD_OPT.incomeDeductionBasic);
return incomeTaxBracketOf(base).rate * 100;
}
function deductionTaxSaveOf(deductible, ratePct) {
var d = Math.max(0, toNum(deductible, 0));
var r = Math.max(0, toNum(ratePct, 0));
var income = Math.round(d * r / 100);
var local = Math.round(income * CARD_OPT.localTaxRatePct / 100);
return {
ratePct: r,
effectivePct: r * (1 + CARD_OPT.localTaxRatePct / 100),
income: income,
local: local,
total: income + local
};
}
var SUBSCRIPTION = {
year: 2026,
maxScore: 84,
noHouseMax: 32,
dependentsMax: 35,
accountMax: 17,
spouseAccountMax: 3,
savings: {
ratePct: 40,
monthlyLimit: 250000,
annualLimit: 3000000,
salaryLimit: 70000000,
combinedLimit: 4000000
},
guide: {
year: 2026,
nationalMedian: 54,
seoul: { label: '서울', median: 64, low: 62, high: 67 },
gyeonggi: { label: '경기', median: 47, low: 38, high: 54 },
incheon: { label: '인천', median: 43, low: 35, high: 54 },
localNote: '지방은 광역시·도별 중간값 29~52점(부산 45·대전 51·경남 52·울산 40·충남 36·강원 32·광주 29)으로 편차가 큽니다.'
}
};
function subscriptionNoHouseOf(key) {
var k = String(key == null ? '' : key);
if (k === 'minor' || k === '0') {
return { key: 'minor', score: 0, label: '만 30세 미만 미혼 (기간 시작 전)' };
}
if (k === 'lt1') {
return { key: 'lt1', score: 2, label: '1년 미만 (무주택자)' };
}
var n = Math.floor(toNum(k, NaN));
if (isNaN(n) || n < 1) n = 1;
if (n >= 15) return { key: '15', score: 32, label: '15년 이상' };
return { key: String(n), score: 2 + 2 * n, label: n + '년 이상~' + (n + 1) + '년 미만' };
}
function subscriptionDependentsOf(count) {
var n = Math.floor(toNum(count, 0));
if (n < 0) n = 0;
if (n > 6) n = 6;
return { count: n, score: 5 + 5 * n, label: n >= 6 ? '6명 이상' : n + '명' };
}
function subscriptionAccountOf(key) {
var k = String(key == null ? '' : key);
if (k === 'lt6m') return { key: 'lt6m', score: 1, label: '6개월 미만' };
if (k === '6m') return { key: '6m', score: 2, label: '6개월 이상~1년 미만' };
var n = Math.floor(toNum(k, NaN));
if (isNaN(n) || n < 1) n = 1;
if (n >= 15) return { key: '15', score: 17, label: '15년 이상' };
return { key: String(n), score: n + 2, label: n + '년 이상~' + (n + 1) + '년 미만' };
}
function subscriptionSpouseAccountOf(key) {
var k = String(key == null ? '' : key);
if (k === 'lt1') return { key: 'lt1', score: 1, label: '배우자 1년 미만 (+1점)' };
if (k === '1to2') return { key: '1to2', score: 2, label: '배우자 1년 이상~2년 미만 (+2점)' };
if (k === '2plus') return { key: '2plus', score: 3, label: '배우자 2년 이상 (+3점·상한)' };
return { key: 'none', score: 0, label: '합산 없음' };
}
function subscriptionScoreCalc(input) {
input = input || {};
var noHouse = subscriptionNoHouseOf(input.noHouse);
var dependents = subscriptionDependentsOf(input.dependents);
var account = subscriptionAccountOf(input.account);
var spouse = subscriptionSpouseAccountOf(input.spouseAccount);
var accountScore = Math.min(SUBSCRIPTION.accountMax, account.score + spouse.score);
var spouseBonus = accountScore - account.score;
var total = noHouse.score + dependents.score + accountScore;
var g = SUBSCRIPTION.guide;
var verdictKey, verdictLabel;
if (total >= g.seoul.high) { verdictKey = 'seoul-top'; verdictLabel = '서울 주력 단지 당첨권'; }
else if (total >= g.seoul.median) { verdictKey = 'seoul'; verdictLabel = '서울 일부 단지 도전'; }
else if (total >= g.gyeonggi.high) { verdictKey = 'metro-top'; verdictLabel = '수도권 상위·서울 외곽 일부 도전'; }
else if (total >= g.gyeonggi.median) { verdictKey = 'metro'; verdictLabel = '수도권 일반 단지 도전'; }
else if (total >= 35) { verdictKey = 'local'; verdictLabel = '지방 중소 단지·추첨제 검토'; }
else { verdictKey = 'low'; verdictLabel = '추첨제·특별공급 중심으로 검토'; }
function regionRow(region) {
var status, statusText;
if (total >= region.high) { status = 'high'; statusText = '여유'; }
else if (total >= region.median) { status = 'mid'; statusText = '도전 가능'; }
else if (total >= region.low) { status = 'low'; statusText = '하위권'; }
else { status = 'below'; statusText = '어려움'; }
return {
key: region.label,
label: region.label,
median: region.median,
low: region.low,
high: region.high,
status: status,
statusText: statusText
};
}
var guides = [regionRow(g.seoul), regionRow(g.gyeonggi), regionRow(g.incheon)];
var houseOk = !!input.householder;
var special = [];
function pushSpecial(key, label, checked, items, note, eligibleLabel) {
if (!checked) {
special.push({ key: key, label: label, checked: false, status: 'na', statusLabel: '해당 없음', items: [], note: '' });
return;
}
var ok = houseOk;
var rows = [{ ok: houseOk ? true : false, text: '무주택세대구성원 (세대원 전원 무주택·분양권 포함)' }].concat(items);
special.push({
key: key,
label: label,
checked: true,
status: ok ? 'eligible' : 'check',
statusLabel: ok ? (eligibleLabel || '가능성 있음') : '요건 확인 필요',
items: rows,
note: note
});
}
pushSpecial('firstHome', '생애최초 특별공급', !!input.firstHome, [
{ ok: null, text: '생애 최초 주택 구입 — 세대원 전원 과거 주택 소유 이력 없음' },
{ ok: null, text: '1순위 통장 — 수도권 12개월·12회 이상(수도권 외 6개월·6회), 저축액 600만 원 이상' },
{ ok: null, text: '근로자·자영업자로 통산 5년 이상 소득세 납부' },
{ ok: null, text: '혼인 중이거나 자녀 있음 (미혼·무자녀면 소득 기준 충족 시 신청 가능)' },
{ ok: null, text: '소득 — 전년도 도시근로자 월평균소득 160% 이하(민영 85㎡ 이하)·130% 이하(국민)' },
{ ok: null, text: '단독세대주·세대원은 전용 60㎡ 이하 주택만 신청 가능' }
], '민영 85㎡ 이하 공급량의 17%(공공택지 외 7%), 국민주택 20%를 추첨으로 공급합니다. 우선공급 50%는 소득 130%(민영)·100%(국민) 이하입니다.');
pushSpecial('newlywed', '신혼부부 특별공급', !!input.newlywed, [
{ ok: null, text: '혼인기간 7년 이내 (혼인신고일 기준·재혼 포함, 예비신혼부부는 공고일부터 1년 내 혼인 증빙)' },
{ ok: null, text: '소득 — 월평균소득 140% 이하(배우자 소득 있으면 160% 이하), 초과 시 부동산가액 기준' },
{ ok: null, text: '1순위 — 혼인기간 중 자녀 출산(임신·입양 포함) / 2순위 — 그 외' },
{ ok: null, text: '입주자저축 가입 6개월·납입 6회 이상' }
], '민영 85㎡ 이하 15%, 국민주택 20%를 공급합니다. 우선공급 50%는 소득 100%(배우자 소득 있으면 120%) 이하입니다.');
pushSpecial('newborn', '신생아 특별공급', !!input.newborn, [
{ ok: null, text: '입주자모집공고일 현재 2세 미만 자녀(2세가 되는 날 포함, 태아·입양 포함)' },
{ ok: null, text: '소득 — 월평균소득 160% 이하(민영)·130% 이하(국민), 공공분양은 140%(맞벌이 200%) 이하' },
{ ok: null, text: '1순위 통장 — 가입 6개월·납입 6회 이상' }
], '민영 85㎡ 이하 10%, 국민주택 15%를 추첨으로 공급합니다. 우선공급 50%는 소득 130%(민영)·100%(국민) 이하입니다.');
var salary = won(nonNeg(input.salary));
var monthly = won(nonNeg(input.monthlySaving));
var S = SUBSCRIPTION.savings;
var annualPaid = monthly * 12;
var eligibleAnnual = Math.min(annualPaid, S.annualLimit);
var salaryEmpty = salary <= 0;
var salaryOver = salary > S.salaryLimit;
var savingsEligible = !salaryEmpty && !salaryOver && houseOk;
var deductible = savingsEligible ? Math.floor(eligibleAnnual * S.ratePct / 100) : 0;
var manualRate = toNum(input.marginalRatePct, 0);
var autoRate = estimatedMarginalRatePct(salary);
var ratePct = manualRate > 0 ? manualRate : autoRate;
var rateSource = manualRate > 0 ? 'manual' : 'auto';
var taxSave = deductionTaxSaveOf(deductible, ratePct);
var warnings = [];
if (salaryEmpty) warnings.push('총급여를 입력하면 청약저축 소득공제액과 절세액이 계산됩니다.');
if (salaryOver) warnings.push('총급여가 7,000만 원을 넘어 청약저축 소득공제 대상이 아닙니다.');
if (!houseOk) warnings.push('무주택 세대주(또는 세대주의 배우자)가 아니면 청약저축 소득공제를 받을 수 없습니다.');
if (!salaryEmpty && monthly <= 0) warnings.push('월 납입액을 입력하면 청약저축 소득공제액이 계산됩니다.');
if (monthly > S.monthlyLimit) {
warnings.push('월 25만 원(연 300만 원)을 넘는 납입액은 소득공제 대상이 아닙니다. 소득공제에 반영되지 않는 금액은 ' + comma(annualPaid - S.annualLimit) + '원입니다.');
}
return {
year: SUBSCRIPTION.year,
maxScore: SUBSCRIPTION.maxScore,
noHouse: noHouse,
dependents: dependents,
account: account,
spouseAccount: spouse,
accountScore: accountScore,
spouseBonus: spouseBonus,
total: total,
pctOfMax: total / SUBSCRIPTION.maxScore * 100,
verdictKey: verdictKey,
verdictLabel: verdictLabel,
guides: guides,
guideYear: g.year,
guideNationalMedian: g.nationalMedian,
guideLocalNote: g.localNote,
scoreRows: [
{ key: 'noHouse', label: '무주택기간', score: noHouse.score, max: SUBSCRIPTION.noHouseMax, detail: noHouse.label },
{ key: 'dependents', label: '부양가족 수', score: dependents.score, max: SUBSCRIPTION.dependentsMax, detail: dependents.label },
{ key: 'account', label: '청약통장 가입기간', score: accountScore, max: SUBSCRIPTION.accountMax, detail: account.label + (spouseBonus > 0 ? ' · 배우자 +' + spouseBonus + '점' : '') }
],
houseOk: houseOk,
firstHome: !!input.firstHome,
newlywed: !!input.newlywed,
newborn: !!input.newborn,
special: special,
salary: salary,
monthlySaving: monthly,
annualPaid: annualPaid,
monthlyLimit: S.monthlyLimit,
annualLimit: S.annualLimit,
combinedLimit: S.combinedLimit,
eligibleAnnual: eligibleAnnual,
savingsEligible: savingsEligible,
salaryEmpty: salaryEmpty,
salaryOver: salaryOver,
savingsRatePct: S.ratePct,
deductible: deductible,
marginalRatePct: ratePct,
marginalRateSource: rateSource,
autoRatePct: autoRate,
taxSave: taxSave,
warnings: warnings
};
}
Calc.CARD_OPT = CARD_OPT;
Calc.estimatedMarginalRatePct = estimatedMarginalRatePct;
Calc.deductionTaxSaveOf = deductionTaxSaveOf;
Calc.SUBSCRIPTION = SUBSCRIPTION;
Calc.subscriptionNoHouseOf = subscriptionNoHouseOf;
Calc.subscriptionDependentsOf = subscriptionDependentsOf;
Calc.subscriptionAccountOf = subscriptionAccountOf;
Calc.subscriptionSpouseAccountOf = subscriptionSpouseAccountOf;
Calc.subscriptionScoreCalc = subscriptionScoreCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
