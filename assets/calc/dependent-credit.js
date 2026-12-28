/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, comma = S.comma, earnedIncomeDeduction = S.earnedIncomeDeduction;
function childTaxCredit(children) {
var n = Math.floor(Math.max(0, toNum(children, 0)));
if (n <= 0) return 0;
if (n === 1) return 250000;
if (n === 2) return 550000;
return 550000 + (n - 2) * 400000;
}
var DEPENDENT_CREDIT = {
years: {
'2026': { label: '2026년 귀속', incomeLimit: 1000000, salaryLimit: 5000000,
parentBirthMax: 1966, childBirthMin: 2006, seniorBirthMax: 1956,
childCreditBirthMax: 2016, birthCredit: true },
'2027': { label: '2027년 귀속', incomeLimit: 3000000, salaryLimit: 7500000,
parentBirthMax: 1967, childBirthMin: 2007, seniorBirthMax: 1957,
childCreditBirthMax: 2016, birthCredit: false }
},
baseCredit: 1500000,
seniorCredit: 1000000,
disabledCredit: 2000000,
femaleCredit: 500000,
singleParentCredit: 1000000,
femaleIncomeLimit: 30000000,
localRatePct: 10,
bracketRates: [6, 15, 24, 35, 38, 40, 42, 45],
relLabels: { spouse: '배우자', parent: '직계존속', child: '직계비속·입양자', sibling: '형제자매', other: '수급자·위탁아동' },
birthCreditAmounts: { none: 0, first: 300000, second: 500000, third: 700000 },
birthCreditLabels: { none: '없음', first: '첫째 30만 원', second: '둘째 50만 원', third: '셋째 이상 70만 원' }
};
function dependentCreditCalc(input) {
input = input || {};
var yearKey = String(input.year) === '2027' ? '2027' : '2026';
var y = DEPENDENT_CREDIT.years[yearKey];
var female = input.female === true || input.female === '1' || input.female === 'y' || input.female === 'female';
var hasSpouse = input.spouse === true || input.spouse === '1' || input.spouse === 'y';
var head = !(input.head === false || input.head === '0' || input.head === 'n');
var gross = Math.max(0, toNum(input.gross, 0));
var earned = gross > 0 ? earnedIncomeDeduction(gross) : 0;
var compIncome = Math.max(0, gross - earned);
var bcKey = String(input.birthCredit || 'none');
if (DEPENDENT_CREDIT.birthCreditAmounts[bcKey] == null) bcKey = 'none';
var membersIn = (input.members && input.members.length) ? input.members : [];
var members = [];
var basicMemberTotal = 0, seniorTotal = 0, disabledTotal = 0;
var eligibleCount = 0, eligibleChildTotal = 0, childCreditCount = 0;
var dupCount = 0, birth2017 = 0;
var warnings = [];
for (var i = 0; i < membersIn.length; i++) {
var m = membersIn[i] || {};
var rel = String(m.rel || 'none');
if (rel === 'none' || DEPENDENT_CREDIT.relLabels[rel] == null) continue;
var birth = Math.floor(toNum(m.birth, 0));
var incomeType = String(m.incomeType || 'none');
var income = Math.max(0, toNum(m.income, 0));
var live = !(m.live === false || m.live === '0' || m.live === 'n');
var disabled = m.disabled === true || m.disabled === '1' || m.disabled === 'y';
var dup = m.dup === true || m.dup === '1' || m.dup === 'y';
var reasons = [];
var notes = [];
if (dup) { reasons.push('다른 가족이 이미 공제 중(중복 공제 불가)'); dupCount++; }
if (!disabled) {
if (birth <= 0) reasons.push('출생연도 확인 필요');
else if (rel === 'parent' && birth > y.parentBirthMax) reasons.push('직계존속은 60세 이상(' + y.parentBirthMax + '.12.31 이전 출생)이어야 함');
else if (rel === 'child' && birth < y.childBirthMin) reasons.push('직계비속·입양자는 20세 이하(' + y.childBirthMin + '.1.1 이후 출생)이어야 함');
else if (rel === 'sibling' && !(birth <= y.parentBirthMax || birth >= y.childBirthMin)) reasons.push('형제자매는 20세 이하 또는 60세 이상이어야 함');
}
if (incomeType === 'work' && income > y.salaryLimit) reasons.push('근로소득만 있는 경우 총급여 ' + comma(y.salaryLimit) + '원 이하 필요');
else if (incomeType === 'other' && income > y.incomeLimit) reasons.push('연간 소득금액 합계 ' + comma(y.incomeLimit) + '원 이하 필요');
if (!live) {
if (rel === 'sibling' || rel === 'other') reasons.push('생계를 같이 해야 함(동거 필요)');
else if (rel === 'parent') notes.push('주거형편상 별거는 생계를 같이하는 것으로 인정(취학·질병·근무 등 일시퇴거 포함)');
}
var eligible = reasons.length === 0;
var base = eligible ? DEPENDENT_CREDIT.baseCredit : 0;
var senior = (eligible && birth > 0 && birth <= y.seniorBirthMax) ? DEPENDENT_CREDIT.seniorCredit : 0;
var dis = (eligible && disabled) ? DEPENDENT_CREDIT.disabledCredit : 0;
var childCreditOk = false;
if (eligible) {
eligibleCount++;
basicMemberTotal += base; seniorTotal += senior; disabledTotal += dis;
if (rel === 'child') {
eligibleChildTotal++;
if (birth <= y.childCreditBirthMax) { childCreditOk = true; childCreditCount++; }
else if (birth === 2017) { birth2017++; notes.push('2017년생은 아동수당 지급으로 자녀세액공제 제외(13세 도달 시까지)'); }
}
}
members.push({
rel: rel, relLabel: DEPENDENT_CREDIT.relLabels[rel], birth: birth,
eligible: eligible, reasons: reasons, notes: notes,
base: base, senior: senior, disabled: dis, total: base + senior + dis,
childCreditEligible: childCreditOk
});
}
var femaleOK = female && compIncome <= DEPENDENT_CREDIT.femaleIncomeLimit && (hasSpouse || (!hasSpouse && head && eligibleCount > 0));
var singleOK = !hasSpouse && eligibleChildTotal > 0;
var additionalLabel = '없음';
var ownAdditional = 0;
if (singleOK) { ownAdditional = DEPENDENT_CREDIT.singleParentCredit; additionalLabel = '한부모 100만 원'; }
else if (femaleOK) { ownAdditional = DEPENDENT_CREDIT.femaleCredit; additionalLabel = '부녀자 50만 원'; }
var additionalNote = (singleOK && female) ? '한부모 공제와 부녀자 공제는 중복되지 않아 한부모 공제(100만 원)를 적용합니다.' : '';
var personalRaw = DEPENDENT_CREDIT.baseCredit + basicMemberTotal + seniorTotal + disabledTotal + ownAdditional;
var cap = compIncome;
var personalTotal = Math.min(personalRaw, cap);
var capped = personalRaw > cap;
var childCredit = childTaxCredit(childCreditCount);
var birthCredit = (y.birthCredit && bcKey !== 'none') ? DEPENDENT_CREDIT.birthCreditAmounts[bcKey] : 0;
var taxCreditTotal = childCredit + birthCredit;
var brackets = [];
for (var b = 0; b < DEPENDENT_CREDIT.bracketRates.length; b++) {
var rate = DEPENDENT_CREDIT.bracketRates[b];
var inc = Math.round(personalTotal * rate / 100);
brackets.push({ ratePct: rate, income: inc, local: Math.round(inc * DEPENDENT_CREDIT.localRatePct / 100), total: inc + Math.round(inc * DEPENDENT_CREDIT.localRatePct / 100) });
}
if (capped) warnings.push('인적공제 합계(' + comma(personalRaw) + '원)가 종합소득금액(' + comma(compIncome) + '원)을 넘어 초과분은 공제되지 않습니다(소득세법 제51조 제4항).');
if (dupCount > 0) warnings.push('맞벌이 부부·형제자매 사이에 같은 부양가족을 중복 공제할 수 없습니다. 한 명만 공제 대상으로 올리세요.');
if (yearKey === '2027' && bcKey !== 'none') warnings.push('2027년 귀속부터 출산·입양 세액공제는 폐지(법률 제22151호)되어 반영하지 않았습니다.');
if (yearKey === '2026' && bcKey !== 'none') warnings.push('출산·입양 세액공제는 2026년 12월 31일까지 출생·입양 신고한 자녀까지만 적용됩니다(법률 제22151호 부칙 제21조).');
if (female && hasSpouse && compIncome > DEPENDENT_CREDIT.femaleIncomeLimit) warnings.push('부녀자 추가공제(50만 원)는 종합소득금액 3,000만 원 이하인 여성만 대상입니다(현재 근로소득금액 ' + comma(compIncome) + '원).');
if (birth2017 > 0) warnings.push('2017년 출생 자녀는 아동수당 지급으로 자녀세액공제 경과규정이 적용되지 않아 13세가 될 때까지 자녀세액공제 대상에서 빠집니다.');
if (gross > 0 && compIncome === 0) warnings.push('총급여가 0원이면 인적공제는 종합소득금액 한도(0원)에 걸려 공제 효과가 없습니다.');
var verdictLabel = '대상 ' + (eligibleCount + 1) + '명 · 인적공제 ' + comma(personalTotal) + '원';
return {
valid: true,
year: yearKey,
yearLabel: y.label,
female: female,
hasSpouse: hasSpouse,
head: head,
gross: gross,
earnedDeduction: earned,
compIncome: compIncome,
incomeLimit: y.incomeLimit,
salaryLimit: y.salaryLimit,
parentBirthMax: y.parentBirthMax,
childBirthMin: y.childBirthMin,
seniorBirthMax: y.seniorBirthMax,
childCreditBirthMax: y.childCreditBirthMax,
birthCreditAllowed: y.birthCredit,
members: members,
eligibleCount: eligibleCount,
eligibleChildTotal: eligibleChildTotal,
friendCount: eligibleCount + 1,
selfBase: DEPENDENT_CREDIT.baseCredit,
basicMemberTotal: basicMemberTotal,
seniorTotal: seniorTotal,
disabledTotal: disabledTotal,
femaleOK: femaleOK,
singleOK: singleOK,
ownAdditional: ownAdditional,
additionalLabel: additionalLabel,
additionalNote: additionalNote,
personalRaw: personalRaw,
personalTotal: personalTotal,
capped: capped,
cap: cap,
childCreditCount: childCreditCount,
childCredit: childCredit,
birthCreditKey: bcKey,
birthCredit: birthCredit,
taxCreditTotal: taxCreditTotal,
brackets: brackets,
verdictKey: eligibleCount > 0 ? 'ok' : 'warn',
verdictLabel: verdictLabel,
warnings: warnings
};
}
Calc.childTaxCredit = childTaxCredit;
Calc.DEPENDENT_CREDIT = DEPENDENT_CREDIT;
Calc.dependentCreditCalc = dependentCreditCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
