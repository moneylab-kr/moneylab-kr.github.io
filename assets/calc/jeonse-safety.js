/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var nonNeg = S.nonNeg, won = S.won, comma = S.comma;
var JEONSE = {
year: 2026,
hugCap: { metro: 700000000, local: 500000000 },
hugLtvPct: 90,
hugPriceMultiplier: 1.4,
hugSeniorLimitPct: 60,
hugSurchargePct: 10,
hugRates: {
apt: [[0.097, 0.117, 0.137], [0.102, 0.124, 0.146], [0.107, 0.131, 0.154], [0.113, 0.138, 0.164]],
other: [[0.111, 0.142, 0.172], [0.117, 0.151, 0.184], [0.124, 0.161, 0.197], [0.132, 0.172, 0.211]]
},
hfPriceCap: 1200000000,
hfPrefPct: 0.02,
hfMinRatePct: 0.02,
sgiRates: { apt: 0.229, other: 0.260 },
sgiCapOther: 1000000000,
sgiPriceMultiplier: 1.3
};
function jeonseTypeLabel(key) {
if (key === 'villa') return '연립·다세대(빌라)';
if (key === 'officetel') return '주거용 오피스텔';
if (key === 'house') return '단독·다가구·다중';
return '아파트';
}
function jeonseSafetyCalc(input) {
input = input || {};
var houseType = ['apartment', 'villa', 'officetel', 'house'].indexOf(input.houseType) >= 0 ? input.houseType : 'apartment';
var region = input.region === 'local' ? 'local' : 'metro';
var guarantor = ['hug', 'hf', 'sgi'].indexOf(input.guarantor) >= 0 ? input.guarantor : 'hug';
var isApt = houseType === 'apartment';
var isVilla = houseType === 'villa';
var isOfficetel = houseType === 'officetel';
var isHouseType = houseType === 'house';
var marketIn = nonNeg(input.marketPrice);
var announced = nonNeg(input.announced);
var deposit = nonNeg(input.deposit);
var senior = nonNeg(input.senior);
var years = (input.years === 1 || String(input.years) === '1') ? 1 : 2;
var days = years * 365;
var estimatedMarket = false;
var marketPrice = marketIn > 0 ? marketIn : (announced > 0 ? won(announced * JEONSE.hugPriceMultiplier) : 0);
if (marketIn <= 0 && announced > 0) estimatedMarket = true;
var recognizedPrice;
if (isApt || isOfficetel) recognizedPrice = marketPrice > 0 ? marketPrice : won(announced * JEONSE.hugPriceMultiplier);
else recognizedPrice = announced > 0 ? won(announced * JEONSE.hugPriceMultiplier) : marketPrice;
var sgiPrice = Math.max(marketPrice, announced > 0 ? won(announced * JEONSE.sgiPriceMultiplier) : 0);
var valid = deposit > 0 && marketPrice > 0;
var jeonseRatioPct = marketPrice > 0 ? deposit / marketPrice * 100 : 0;
var totalRatioPct = marketPrice > 0 ? (deposit + senior) / marketPrice * 100 : 0;
var totalClaim = deposit + senior;
var hugPriceValue = recognizedPrice * JEONSE.hugLtvPct / 100;
var hugLimit = Math.max(0, hugPriceValue - senior);
var hug126Limit = announced > 0 ? won(announced * 126 / 100) : 0;
var hug126Pass = valid && announced > 0 ? totalClaim <= hug126Limit + 0.5 : null;
var hug90Pass = valid && recognizedPrice > 0 ? totalClaim <= hugPriceValue + 0.5 : false;
var seniorLimit = recognizedPrice * JEONSE.hugSeniorLimitPct / 100;
var seniorPass = senior <= seniorLimit + 0.5;
var seniorRatioPct = recognizedPrice > 0 ? senior / recognizedPrice * 100 : 0;
var depositCap = JEONSE.hugCap[region];
var depositCapPass = deposit <= depositCap;
var hugSurcharge = senior > hugPriceValue * 0.5;
var debtRatioPct = hugPriceValue > 0 ? totalClaim / hugPriceValue * 100 : 0;
var hfLtvPct = recognizedPrice > 0 ? totalClaim / recognizedPrice * 100 : 0;
var sgiLtvPct = sgiPrice > 0 ? totalClaim / sgiPrice * 100 : 0;
var taxDelinq = !!input.taxDelinq;
var trust = !!input.trust;
var illegal = !!input.illegal;
var seizure = !!input.seizure;
var ownerMismatch = !!input.ownerMismatch;
var moveIn = input.moveIn !== false;       // 전입신고 완료/예정
var fixDate = input.fixDate !== false;     // 확정일자 확보/예정
var brokerSeal = input.brokerSeal !== false;
var contractYear = input.contractYear !== false;
var illegalBlock = illegal && !isApt;      // HUG는 아파트만 위반건축물 예외
var hugReasons = [];
if (!depositCapPass) hugReasons.push('보증금이 ' + (region === 'metro' ? '수도권 7억' : '그 외 지역 5억') + ' 원 상한을 넘습니다');
if (!hug90Pass) hugReasons.push('보증금+선순위채권이 HUG 인정가격의 90%(' + comma(hugPriceValue) + '원)를 넘습니다');
if (!seniorPass) hugReasons.push('선순위채권이 주택가격의 60%(' + comma(seniorLimit) + '원)를 넘습니다');
if (illegalBlock) hugReasons.push('위반건축물입니다(아파트 제외)');
if (!contractYear) hugReasons.push('계약기간이 1년 미만입니다');
if (!brokerSeal) hugReasons.push('공인중개사 확인·날인이 없는 계약서입니다');
if (!moveIn) hugReasons.push('전입신고가 되어 있지 않습니다');
if (!fixDate) hugReasons.push('확정일자를 받지 않았습니다');
if (trust) hugReasons.push('신탁 등기 주택입니다');
if (seizure) hugReasons.push('경매·압류 등 권리침해가 있습니다');
if (ownerMismatch) hugReasons.push('계약서 임대인과 등기부 소유자가 다릅니다');
var hugEligible = valid && hugReasons.length === 0;
var hfReasons = [];
if (!depositCapPass) hfReasons.push('보증금이 ' + (region === 'metro' ? '수도권 7억' : '그 외 지역 5억') + ' 원 상한을 넘습니다');
if (recognizedPrice > JEONSE.hfPriceCap) hfReasons.push('주택가격이 12억 원을 넘습니다');
if (!hug90Pass) hfReasons.push('보증금+선순위채권이 주택가격의 90%를 넘습니다');
if (senior > hugPriceValue * 0.6 + 0.5) hfReasons.push('선순위채권이 주택가액(주택가격×90%)의 60%를 넘습니다');
if (illegalBlock) hfReasons.push('위반건축물입니다');
if (!contractYear) hfReasons.push('계약기간이 1년 미만입니다');
if (!moveIn) hfReasons.push('전입신고가 되어 있지 않습니다');
if (!fixDate) hfReasons.push('확정일자를 받지 않았습니다');
if (trust) hfReasons.push('신탁 등기 주택입니다');
if (seizure) hfReasons.push('경매·압류 등 권리침해가 있습니다');
if (ownerMismatch) hfReasons.push('계약서 임대인과 등기부 소유자가 다릅니다');
var hfEligible = valid && hfReasons.length === 0;
var sgiReasons = [];
if (!isApt && deposit > JEONSE.sgiCapOther) sgiReasons.push('아파트 외 주택은 보증금 10억 원 이하만 가입할 수 있습니다');
if (sgiPrice > 0 && totalClaim > sgiPrice + 0.5) sgiReasons.push('보증금+선순위채권이 SGI 인정가격을 넘습니다');
if (!contractYear) sgiReasons.push('계약기간이 1년 미만입니다');
if (!moveIn) sgiReasons.push('전입신고가 되어 있지 않습니다');
if (!fixDate) sgiReasons.push('확정일자를 받지 않았습니다');
if (trust) sgiReasons.push('신탁 등기 주택입니다');
if (seizure) sgiReasons.push('경매·압류 등 권리침해가 있습니다');
if (ownerMismatch) sgiReasons.push('계약서 임대인과 등기부 소유자가 다릅니다');
var sgiEligible = valid && sgiReasons.length === 0;
var bracket = deposit <= 100000000 ? 0 : (deposit <= 200000000 ? 1 : (deposit <= 500000000 ? 2 : 3));
var debtCol = debtRatioPct <= 70 ? 0 : (debtRatioPct <= 80 ? 1 : 2);
var hugRatePct = JEONSE.hugRates[isApt ? 'apt' : 'other'][bracket][debtCol];
var social = input.social === '60' ? 0.6 : (input.social === '40' ? 0.4 : 0);
var hugBasePremium = Math.round(deposit * hugRatePct / 100 * days / 365);
var hugPremium = Math.round(hugBasePremium * (1 - social) *
(input.econtract ? 0.97 : 1) * (input.mobile ? 0.97 : 1) * (input.lumpsum ? 0.97 : 1) *
(hugSurcharge ? 1 + JEONSE.hugSurchargePct / 100 : 1));
var hugDiscountPct = hugBasePremium > 0 ? Math.round((1 - hugPremium / hugBasePremium) * 1000) / 10 : 0;
var hugEffRatePct = deposit > 0 && days > 0 ? hugPremium / (deposit * days / 365) * 100 : 0;
var hfBaseRatePct = hfLtvPct <= 70 ? 0.04 : (hfLtvPct <= 80 ? 0.11 : 0.18);
var hfRatePct = hfBaseRatePct;
if (input.hfPref) hfRatePct = Math.max(JEONSE.hfMinRatePct, Math.round((hfRatePct - JEONSE.hfPrefPct) * 1000) / 1000);
var hfPremium = Math.round(deposit * hfRatePct / 100 * days / 365);
var sgiBaseRatePct = isApt ? JEONSE.sgiRates.apt : JEONSE.sgiRates.other;
var sgiRatePct = sgiBaseRatePct;
if (sgiLtvPct <= 50) sgiRatePct = sgiBaseRatePct * 0.7;
else if (sgiLtvPct <= 60) sgiRatePct = sgiBaseRatePct * 0.8;
else if (sgiLtvPct > 80 && sgiLtvPct <= 90) sgiRatePct = sgiBaseRatePct * 1.2;
sgiRatePct = Math.round(sgiRatePct * 1000) / 1000;
var sgiPremium = Math.round(deposit * sgiRatePct / 100 * days / 365);
var guarantee = [
{
key: 'hug', label: 'HUG 전세반환보증', shortLabel: 'HUG',
baseRatePct: hugRatePct, ratePct: Math.round(hugEffRatePct * 1000) / 1000,
premium: hugPremium, eligible: hugEligible, reasons: hugReasons,
note: '보증한도 ' + comma(hugLimit) + '원' + (hugSurcharge ? ' · 선순위 50% 초과 10% 할증' : '') +
(hugDiscountPct !== 0 ? ' · 할인 반영 ' + hugDiscountPct + '%' : '')
},
{
key: 'hf', label: 'HF 전세지킴보증', shortLabel: 'HF',
baseRatePct: hfBaseRatePct, ratePct: hfRatePct,
premium: hfPremium, eligible: hfEligible, reasons: hfReasons,
note: 'HF 전세자금보증 이용·동시 신청자만' + (input.hfPref ? ' · 우대 0.02%p 반영' : '')
},
{
key: 'sgi', label: 'SGI 전세금보장신용보험', shortLabel: 'SGI',
baseRatePct: sgiBaseRatePct, ratePct: sgiRatePct,
premium: sgiPremium, eligible: sgiEligible, reasons: sgiReasons,
note: 'LTV ' + (Math.round(sgiLtvPct * 10) / 10) + '% 구간 요율 반영'
}
];
var selected = guarantee[0];
for (var gi = 0; gi < guarantee.length; gi++) if (guarantee[gi].key === guarantor) selected = guarantee[gi];
var score = 0;
var reasons = [];
function addRisk(points, text) { score += points; reasons.push({ points: points, text: text }); }
if (valid) {
if (jeonseRatioPct >= 90) addRisk(45, '전세가율 ' + (Math.round(jeonseRatioPct * 10) / 10) + '% — 시세의 90% 이상(깡통전세 위험)');
else if (jeonseRatioPct >= 80) addRisk(30, '전세가율 ' + (Math.round(jeonseRatioPct * 10) / 10) + '% — 시세의 80% 이상');
else if (jeonseRatioPct >= 70) addRisk(15, '전세가율 ' + (Math.round(jeonseRatioPct * 10) / 10) + '% — 시세의 70% 이상');
if (totalRatioPct >= 100) addRisk(35, '(보증금+선순위)/시세 ' + (Math.round(totalRatioPct * 10) / 10) + '% — 집값보다 채권이 큽니다');
else if (totalRatioPct >= 90) addRisk(20, '(보증금+선순위)/시세 ' + (Math.round(totalRatioPct * 10) / 10) + '% — 90% 이상');
else if (totalRatioPct >= 80) addRisk(10, '(보증금+선순위)/시세 ' + (Math.round(totalRatioPct * 10) / 10) + '% — 80% 이상');
if (announced > 0 && hug126Pass === false) addRisk(20, 'HUG 공시가 126% 기준 초과 — ' + comma(totalClaim) + '원 > ' + comma(hug126Limit) + '원');
if (!hug90Pass) addRisk(20, 'HUG 보증한도(인정가격×90% − 선순위) 초과 — 보증금 ' + comma(deposit) + '원 > 한도 ' + comma(hugLimit) + '원');
if (!seniorPass) addRisk(15, '선순위채권이 주택가격의 60%를 넘습니다(' + comma(senior) + '원)');
if (!depositCapPass) addRisk(10, '보증금이 ' + (region === 'metro' ? '수도권 7억' : '그 외 지역 5억') + ' 원 상한을 넘습니다');
if (taxDelinq) addRisk(25, '임대인 국세·지방세 체납');
if (trust) addRisk(30, '임대인 신탁 등기');
if (illegalBlock) addRisk(20, '위반건축물(아파트 제외)');
if (seizure) addRisk(25, '경매·압류·가압류 등 권리침해');
if (ownerMismatch) addRisk(20, '계약서 임대인과 등기부 소유자 불일치');
if (!moveIn) addRisk(15, '전입신고 안 됨');
if (!fixDate) addRisk(15, '확정일자 미확보');
if (!brokerSeal) addRisk(10, '공인중개사 확인·날인 없는 계약서');
if (!contractYear) addRisk(10, '계약기간 1년 미만');
}
var grade = score >= 50 ? 'danger' : (score >= 15 ? 'caution' : 'safe');
var gradeLabel = grade === 'danger' ? '위험' : (grade === 'caution' ? '주의' : '안전');
var checks = [
{
key: 'hug126', label: 'HUG 공시가 126% 기준', group: '금액',
detail: announced > 0
? '보증금+선순위 ' + comma(totalClaim) + '원 ' + (hug126Pass ? '≤' : '>') + ' 공시가×126% ' + comma(hug126Limit) + '원'
: '공시가격을 입력하면 확인할 수 있습니다',
state: hug126Pass === null ? 'unknown' : (hug126Pass ? 'pass' : 'fail')
},
{
key: 'hug90', label: 'HUG·HF 보증한도 (인정가격×90% − 선순위)', group: '금액',
detail: '보증금 ' + comma(deposit) + '원 ' + (deposit <= hugLimit + 0.5 ? '≤' : '>') + ' 한도 ' + comma(hugLimit) + '원',
state: hug90Pass && deposit <= hugLimit + 0.5 ? 'pass' : 'fail'
},
{
key: 'senior', label: '선순위채권 주택가격의 60% 이내', group: '금액',
detail: '선순위 ' + comma(senior) + '원 (' + (Math.round(seniorRatioPct * 10) / 10) + '%) vs 기준 ' + comma(seniorLimit) + '원',
state: seniorPass ? 'pass' : 'fail'
},
{
key: 'cap', label: 'HUG·HF 보증금 상한', group: '금액',
detail: (region === 'metro' ? '수도권 7억 원' : '그 외 지역 5억 원') + ' — 보증금 ' + comma(deposit) + '원',
state: depositCapPass ? 'pass' : 'fail'
},
{ key: 'term', label: '계약기간 1년 이상', group: '계약', detail: contractYear ? '충족' : '1년 미만', state: contractYear ? 'pass' : 'fail' },
{ key: 'broker', label: '공인중개사 확인·날인 계약서', group: '계약', detail: brokerSeal ? '확인' : '확인·날인 없음', state: brokerSeal ? 'pass' : 'fail' },
{ key: 'movein', label: '전입신고', group: '권리', detail: moveIn ? '완료·예정' : '미이행', state: moveIn ? 'pass' : 'fail' },
{ key: 'fixdate', label: '확정일자', group: '권리', detail: fixDate ? '확보·예정' : '미확보', state: fixDate ? 'pass' : 'fail' },
{ key: 'trust', label: '임대인 신탁 등기 없음', group: '임대인', detail: trust ? '신탁 등기 있음' : '없음', state: trust ? 'fail' : 'pass' },
{ key: 'seizure', label: '경매·압류 등 권리침해 없음', group: '권리', detail: seizure ? '권리침해 있음' : '없음', state: seizure ? 'fail' : 'pass' },
{ key: 'owner', label: '계약서 임대인 = 등기부 소유자', group: '임대인', detail: ownerMismatch ? '불일치' : '일치', state: ownerMismatch ? 'fail' : 'pass' },
{ key: 'illegal', label: '위반건축물 아님', group: '임대인', detail: illegal ? (isApt ? '위반건축물 (아파트는 HUG 예외)' : '위반건축물') : '아님', state: illegalBlock ? 'fail' : (illegal ? 'warn' : 'pass') },
{ key: 'tax', label: '임대인 세금 체납 없음', group: '임대인', detail: taxDelinq ? '국세·지방세 체납' : '체납 없음(안심임대인 조회 확인)', state: taxDelinq ? 'fail' : 'pass' }
];
var warnings = [];
if (!valid) warnings.push('전세보증금과 주택 시세(또는 공시가격)를 입력하면 위험도와 예상 보증료를 계산합니다.');
if (estimatedMarket) warnings.push('시세를 비워 공시가격×140%를 시세로 추정했습니다. KB시세·실거래가를 넣으면 전세가율이 정확해집니다.');
if (announced <= 0) warnings.push('공시가격을 넣으면 HUG 공시가 126% 기준과 빌라·단독의 HUG 인정가격을 확인할 수 있습니다.');
if (isVilla || isHouseType) warnings.push('연립·다세대·단독·다가구는 HUG가 공시가격×140%를 주택가격으로 보고 여기에 90%를 적용합니다(공시가×126% 룰). 단독·다가구·다중은 다른 세입자 보증금을 합쳐 80% 이내인지도 봅니다.');
if (isOfficetel) warnings.push('주거용 오피스텔은 HUG가 KB시세 하위평균가를 먼저 보고, 없으면 국세청 기준시가×140%를 적용합니다.');
if (hugSurcharge) warnings.push('선순위채권이 주택가액(인정가격×90%)의 50%를 넘어 HUG 예상 보증료에 10% 할증을 반영했습니다.');
if (taxDelinq) warnings.push('임대인 세금 체납은 안심전세 앱의 안심임대인 조회와 국세·지방세 완납증명서로 꼭 확인하세요. 체납이 있으면 보증금을 돌려받기 어려울 수 있습니다.');
return {
valid: valid,
year: JEONSE.year,
houseType: houseType,
houseTypeLabel: jeonseTypeLabel(houseType),
region: region,
regionLabel: region === 'metro' ? '수도권' : '그 외 지역',
guarantor: guarantor,
years: years,
days: days,
marketPrice: marketPrice,
marketInput: marketIn,
announced: announced,
estimatedMarket: estimatedMarket,
recognizedPrice: recognizedPrice,
sgiPrice: sgiPrice,
deposit: deposit,
senior: senior,
totalClaim: totalClaim,
jeonseRatioPct: jeonseRatioPct,
totalRatioPct: totalRatioPct,
debtRatioPct: debtRatioPct,
hfLtvPct: hfLtvPct,
sgiLtvPct: sgiLtvPct,
seniorRatioPct: seniorRatioPct,
hugPriceValue: hugPriceValue,
hugLimit: hugLimit,
hug126Limit: hug126Limit,
hug126Pass: hug126Pass,
hug90Pass: hug90Pass,
seniorPass: seniorPass,
seniorLimit: seniorLimit,
depositCap: depositCap,
depositCapPass: depositCapPass,
hugSurcharge: hugSurcharge,
hugEligible: hugEligible,
hfEligible: hfEligible,
sgiEligible: sgiEligible,
hugReasons: hugReasons,
hfReasons: hfReasons,
sgiReasons: sgiReasons,
hugRatePct: hugRatePct,
hugBasePremium: hugBasePremium,
hugPremium: hugPremium,
hugDiscountPct: hugDiscountPct,
hugEffRatePct: hugEffRatePct,
hfRatePct: hfRatePct,
hfPremium: hfPremium,
sgiRatePct: sgiRatePct,
sgiPremium: sgiPremium,
guarantee: guarantee,
selected: selected,
score: score,
grade: grade,
gradeLabel: gradeLabel,
reasons: reasons,
checks: checks,
warnings: warnings
};
}
Calc.JEONSE = JEONSE;
Calc.jeonseSafetyCalc = jeonseSafetyCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
