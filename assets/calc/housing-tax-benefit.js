/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var toNum = S.toNum, nonNeg = S.nonNeg, won = S.won, comma = S.comma;
function roundTo10(n) {
if (!isFinite(n)) return 0;
return Math.round(n / 10) * 10;
}
var ACQ_TAX = {
firstTimeMaxPrice: 1200000000,   // 생애최초 감면 취득당시가액 기준
standardMidBase: 300000000,      // 6억~9억 구간식의 기준금액(3억 원)
standardLowPrice: 600000000,     // 1% 구간 상한
standardHighPrice: 900000000,    // 3% 구간 시작
eduSurchargePct: 0.4,            // 중과 구간 지방교육세율
ruralStandardPct: 0.2,           // 85㎡ 초과 표준 농특세율
ruralRate8Pct: 0.6,
ruralRate12Pct: 1.0,
reliefNormal: 2000000,           // 생애최초 감면 한도(일반)
reliefSmall: 3000000,            // 생애최초 감면 한도(소형·인구감소지역)
reliefRuralPct: 20               // 감면세액의 20% → 농특세
};
var ACQ_HOUSES = {
one: {
key: 'one',
label: '1주택 · 중과 없음',
shortLabel: '중과 없음',
ratePct: 0,
desc: '1주택, 일시적 2주택, 비조정대상지역 2주택은 표준세율(1~3%)입니다.'
},
adj2: {
key: 'adj2',
label: '조정대상지역 2주택',
shortLabel: '조정 2주택',
ratePct: 8,
desc: '조정대상지역에서 두 번째 집을 사면 8% 중과입니다. 일시적 2주택은 표준세율입니다.'
},
nonAdj3: {
key: 'nonAdj3',
label: '비조정대상지역 3주택',
shortLabel: '비조정 3주택',
ratePct: 8,
desc: '조정대상지역 밖에서 세 번째 집을 사면 8% 중과입니다.'
},
adj3: {
key: 'adj3',
label: '조정대상지역 3주택 이상',
shortLabel: '조정 3주택 이상',
ratePct: 12,
desc: '조정대상지역에서 세 번째 집부터는 12% 중과입니다.'
},
nonAdj4: {
key: 'nonAdj4',
label: '비조정대상지역 4주택 이상',
shortLabel: '비조정 4주택 이상',
ratePct: 12,
desc: '조정대상지역 밖에서 네 번째 집부터는 12% 중과입니다.'
}
};
function standardAcqRatePct(price) {
var p = nonNeg(price);
if (p <= 0) return 0;
if (p <= ACQ_TAX.standardLowPrice) return 1;
if (p <= ACQ_TAX.standardHighPrice) {
var r = p * 2 / ACQ_TAX.standardMidBase - 3;
return Math.round(r * 10000) / 10000;   // 넷째 자리까지
}
return 3;
}
function acquisitionTaxOf(input) {
input = input || {};
var price = won(nonNeg(input.price));
var house = ACQ_HOUSES[input.houseKey] || ACQ_HOUSES.one;
var areaOver85 = !!input.areaOver85;
var firstTime = !!input.firstTime;
var firstLimit = toNum(input.firstLimit, ACQ_TAX.reliefNormal);
firstLimit = firstLimit === ACQ_TAX.reliefSmall ? ACQ_TAX.reliefSmall : ACQ_TAX.reliefNormal;
var standardRatePct = standardAcqRatePct(price);
var surcharge = !!house.ratePct && !firstTime;
var ratePct = surcharge ? house.ratePct : standardRatePct;
var rateUnits = Math.round(ratePct * 10000);
var acquisitionTax = roundTo10(price * rateUnits / 1000000);
var eduRatePct = surcharge ? ACQ_TAX.eduSurchargePct : ratePct / 10;
var eduUnits = surcharge ? Math.round(ACQ_TAX.eduSurchargePct * 10000) : rateUnits / 10;
var reliefEligible = firstTime && price > 0 && price <= ACQ_TAX.firstTimeMaxPrice;
var relief = reliefEligible ? Math.min(firstLimit, acquisitionTax) : 0;
var taxAfterRelief = acquisitionTax - relief;
var reliefRatio = acquisitionTax > 0 ? relief / acquisitionTax : 0;
var educationTax = roundTo10(price * eduUnits / 1000000 * (1 - reliefRatio));
var ruralRatePct = 0;
if (areaOver85 && price > 0) {
if (!surcharge) ruralRatePct = ACQ_TAX.ruralStandardPct;
else ruralRatePct = ratePct >= 12 ? ACQ_TAX.ruralRate12Pct : ACQ_TAX.ruralRate8Pct;
}
var ruralTaxBase = roundTo10(price * Math.round(ruralRatePct * 10000) / 1000000);
var ruralReliefTax = areaOver85 ? roundTo10(relief * ACQ_TAX.reliefRuralPct / 100) : 0;
var ruralTax = ruralTaxBase + ruralReliefTax;
var total = taxAfterRelief + educationTax + ruralTax;
var warnings = [];
if (price <= 0) {
warnings.push('취득가액을 입력하면 취득세·지방교육세·농어촌특별세를 계산합니다.');
}
if (firstTime && price > ACQ_TAX.firstTimeMaxPrice) {
warnings.push('생애최초 감면은 취득당시가액 12억 원 이하일 때만 받을 수 있습니다. 이 조건에서는 감면 없이 표준세율로 계산했습니다.');
}
if (firstTime && house.ratePct) {
warnings.push('생애최초 감면은 본인과 배우자가 무주택일 때만 받을 수 있습니다. 주택 수 선택과 관계없이 1주택 표준세율과 감면으로 계산했습니다.');
}
if (relief > 0 && relief === firstLimit && acquisitionTax > firstLimit) {
warnings.push('산출 취득세가 감면 한도(' + comma(firstLimit) + '원)를 넘어 한도만큼만 감면했습니다.');
}
if (relief > 0 && areaOver85) {
warnings.push('전용 85㎡를 넘는 주택은 감면받은 세액의 20%(' + comma(ruralReliefTax) + '원)가 농어촌특별세로 다시 부과됩니다.');
}
return {
valid: price > 0,
price: price,
houseKey: house.key,
houseLabel: house.label,
houseShortLabel: house.shortLabel,
houseDesc: house.desc,
areaOver85: areaOver85,
surcharge: surcharge,
standardRatePct: standardRatePct,
ratePct: ratePct,
eduRatePct: eduRatePct,
ruralRatePct: ruralRatePct,
firstTime: firstTime,
firstLimit: firstLimit,
reliefEligible: reliefEligible,
relief: relief,
reliefRatio: reliefRatio,
acquisitionTax: acquisitionTax,
taxAfterRelief: taxAfterRelief,
educationTax: educationTax,
ruralTaxBase: ruralTaxBase,
ruralReliefTax: ruralReliefTax,
ruralTax: ruralTax,
total: total,
totalRatePct: price > 0 ? total / price * 100 : 0,
warnings: warnings
};
}
var HOUSING_BENEFIT = {
exemptLimit: 1200000000,
minHoldMonths: 24,
minLiveMonths: 24,
tempLimitYears: 3,
tempBothAdjLimitYears: 2,
tempGapYears: 1,
firstMaxPrice: 1200000000,
firstReliefNormal: 2000000,
firstReliefSmall: 3000000,
firstReliefUnder40: 3000000,
firstDeadline: '2028-12-31',
officetelRatePct: 4,
officetelEduRatePct: 0.4,
officetelRuralRatePct: 0.2,
firstEduSharePct: 20
};
function housingTaxBenefitTransfer(input) {
input = input || {};
var H = HOUSING_BENEFIT;
var warnings = [];
var sale = won(nonNeg(input.salePrice));
var acq = won(nonNeg(input.acquirePrice));
var hY = Math.max(0, Math.floor(toNum(input.holdYears, 0)));
var hM = Math.max(0, Math.min(11, Math.floor(toNum(input.holdMonths, 0))));
var holdMonths = hY * 12 + hM;
if (holdMonths > 1200) holdMonths = 1200;
var lY = Math.max(0, Math.floor(toNum(input.liveYears, 0)));
var lM = Math.max(0, Math.min(11, Math.floor(toNum(input.liveMonths, 0))));
var liveMonths = lY * 12 + lM;
if (liveMonths > holdMonths) {
if (liveMonths > 0 && holdMonths > 0) warnings.push('거주기간이 보유기간보다 길어 보유기간에 맞춰 계산했습니다.');
liveMonths = holdMonths;
}
var caseKey = String(input.caseKey || 'one');
if (caseKey !== 'one' && caseKey !== 'temp' && caseKey !== 'multi') caseKey = 'one';
var sameHousehold = (input.sameHousehold === undefined) ? true : !!input.sameHousehold;
var acquiredAdjusted = !!input.acquiredAdjusted;
var tempYears = Math.max(0, toNum(input.tempYears, 0));
var tempBothAdjusted = !!input.tempBothAdjusted;
var tempGapOk = (input.tempGapOk === undefined) ? true : !!input.tempGapOk;
var tempLimit = tempBothAdjusted ? H.tempBothAdjLimitYears : H.tempLimitYears;
var tempOk = caseKey === 'temp' ? (tempGapOk && tempYears <= tempLimit) : (caseKey === 'one');
var householdOk = sameHousehold && caseKey !== 'multi';
var holdOk = holdMonths >= H.minHoldMonths;
var liveOk = !acquiredAdjusted || liveMonths >= H.minLiveMonths;
var valid = sale > 0 && acq > 0;
var eligible = valid && householdOk && tempOk && holdOk && liveOk;
var gain = Math.max(0, sale - acq);
var highPrice = sale > H.exemptLimit;
var overAmount = Math.max(0, sale - H.exemptLimit);
var taxableRatio, exemptGain, taxableGain, fullExempt;
if (eligible) {
if (highPrice) {
taxableRatio = overAmount / sale;
taxableGain = won(gain * taxableRatio);
exemptGain = gain - taxableGain;
fullExempt = false;
} else {
taxableRatio = 0;
taxableGain = 0;
exemptGain = gain;
fullExempt = true;
}
} else {
taxableRatio = 1;
taxableGain = gain;
exemptGain = 0;
fullExempt = false;
}
var checks = [];
checks.push({
label: '1세대 구성',
pass: sameHousehold,
detail: sameHousehold ? '양도일 현재 1세대' : '양도일 현재 1세대가 아님'
});
if (caseKey === 'temp') {
checks.push({
label: '일시적 2주택 처분기한',
pass: tempOk,
detail: '처분까지 ' + (Math.round(tempYears * 100) / 100) + '년 · 기준 ' + tempLimit + '년' + (tempBothAdjusted ? ' (둘 다 조정대상지역)' : '')
});
checks.push({
label: '신규 주택 취득 요건',
pass: tempGapOk,
detail: '종전 주택 취득 후 1년 이상 지난 뒤 신규 주택 취득'
});
} else if (caseKey === 'multi') {
checks.push({ label: '주택 수', pass: false, detail: '다주택은 1세대 1주택 비과세 대상이 아님' });
} else {
checks.push({ label: '1세대 1주택', pass: sameHousehold, detail: '국내 주택 1채 보유' });
}
checks.push({
label: '보유 2년 이상',
pass: holdOk,
detail: '보유 ' + Math.floor(holdMonths / 12) + '년 ' + (holdMonths % 12) + '개월'
});
checks.push({
label: '거주 2년 이상 (취득 당시 조정대상지역)',
pass: liveOk,
detail: acquiredAdjusted
? '거주 ' + Math.floor(liveMonths / 12) + '년 ' + (liveMonths % 12) + '개월'
: '취득 당시 조정대상지역 아님 — 거주 요건 없음'
});
checks.push({
label: '양도가액 12억 원 이하 (초과 시 초과분만 과세)',
pass: !highPrice,
detail: highPrice ? '12억 원 초과 ' + comma(overAmount) + '원 — 초과분 비율만큼 과세' : '12억 원 이하 — 전액 비과세'
});
var verdict, verdictKey;
if (!valid) {
verdict = '입력 대기';
verdictKey = 'none';
} else if (gain <= 0) {
verdict = '양도차익 없음';
verdictKey = 'safe';
} else if (fullExempt) {
verdict = '전액 비과세';
verdictKey = 'safe';
} else if (eligible && highPrice) {
verdict = '고가주택 부분 과세';
verdictKey = 'warn';
} else {
verdict = '비과세 대상 아님';
verdictKey = 'over';
}
if (!valid) {
warnings.push('양도가액과 취득가액을 입력하면 비과세 판정과 고가주택 안분 과세를 계산합니다.');
} else if (!eligible) {
var miss = [];
if (!sameHousehold) miss.push('1세대 구성');
if (caseKey === 'multi') miss.push('다주택');
if (caseKey === 'temp' && !tempOk) miss.push('일시적 2주택 처분기한(또는 신규 취득 요건)');
if (!holdOk) miss.push('보유 2년 미만');
if (!liveOk) miss.push('취득 당시 조정대상지역인데 거주 2년 미만');
warnings.push('1세대 1주택 비과세 요건(' + miss.join(', ') + ')을 충족하지 못해 양도차익 전액이 과세됩니다.');
} else if (highPrice) {
warnings.push('양도가액이 12억 원을 넘는 고가주택입니다. 양도차익 ' + comma(gain) + '원 × (양도가액 − 12억 원) ÷ 양도가액 = 과세대상 양도차익 ' + comma(taxableGain) + '원만 과세합니다.');
}
if (caseKey === 'temp' && tempBothAdjusted) {
warnings.push('종전·신규 주택이 모두 조정대상지역이면 종전 주택 처분기한은 3년이 아니라 2년입니다.');
}
if (caseKey === 'multi') {
warnings.push('다주택은 1세대 1주택 비과세 대상이 아닙니다. 양도일 현재 조정대상지역 주택이면 다주택 중과(+20%p·+30%p) 여부를 양도소득세 계산기에서 확인하세요.');
}
return {
valid: valid,
sale: sale,
acquire: acq,
gain: gain,
holdYears: hY,
holdMonthsPart: hM,
holdTotalMonths: holdMonths,
liveYears: Math.floor(liveMonths / 12),
liveMonthsPart: liveMonths % 12,
liveTotalMonths: liveMonths,
caseKey: caseKey,
sameHousehold: sameHousehold,
acquiredAdjusted: acquiredAdjusted,
tempYears: tempYears,
tempBothAdjusted: tempBothAdjusted,
tempGapOk: tempGapOk,
tempLimit: tempLimit,
tempOk: tempOk,
householdOk: householdOk,
holdOk: holdOk,
liveOk: liveOk,
highPrice: highPrice,
overAmount: overAmount,
exemptEligible: eligible,
fullExempt: fullExempt,
taxableRatio: taxableRatio,
taxableRatioPct: taxableRatio * 100,
exemptGain: exemptGain,
taxableGain: taxableGain,
checks: checks,
verdict: verdict,
verdictKey: verdictKey,
threshold: H.exemptLimit,
warnings: warnings
};
}
function housingTaxBenefitFirst(input) {
input = input || {};
var H = HOUSING_BENEFIT;
var warnings = [];
var price = won(nonNeg(input.price));
var priceOk = price > 0 && price <= H.firstMaxPrice;
var propertyType = input.propertyType === 'officetel' ? 'officetel' : 'house';
var isOfficetel = propertyType === 'officetel';
var under40 = !!input.under40;
var disposedSmall = !!input.disposedSmall;
var noHouseRaw = (input.noHouse === undefined) ? true : !!input.noHouse;
var noHouse = noHouseRaw || disposedSmall;   // 제3항 제7호: 소형 주택등 1채 처분 → 무주택으로 봄
var adult = (input.adult === undefined) ? true : !!input.adult;
var paid = (input.paid === undefined) ? true : !!input.paid;
var reside3 = (input.reside3 === undefined) ? true : !!input.reside3;
var areaOver85 = !!input.areaOver85;
var small = !!input.small;
var limit = (under40 || small) ? H.firstReliefSmall : H.firstReliefNormal;
if (under40) limit = H.firstReliefUnder40;
var limitBasis = under40 ? '40세 미만' : (small ? '소형·인구감소지역' : '그 밖의 주택등');
var valid = price > 0;
var eligible = valid && priceOk && noHouse && adult && paid && reside3;
var acq;
if (isOfficetel) {
var ofRateUnits = Math.round(H.officetelRatePct * 10000);
var ofGross = roundTo10(price * ofRateUnits / 1000000);
var ofRelief = eligible ? Math.min(limit, ofGross) : 0;
var ofRatio = ofGross > 0 ? ofRelief / ofGross : 0;
var ofEdu = roundTo10(price * Math.round(H.officetelEduRatePct * 10000) / 1000000 * (1 - ofRatio));
var ofRuralBase = roundTo10(price * Math.round(H.officetelRuralRatePct * 10000) / 1000000);
var ofRuralRelief = roundTo10(ofRelief * H.firstEduSharePct / 100);
var ofRural = ofRuralBase + ofRuralRelief;
acq = {
ratePct: H.officetelRatePct,
standardRatePct: H.officetelRatePct,
acquisitionTax: ofGross,
relief: ofRelief,
reliefEligible: eligible,
firstLimit: limit,
taxAfterRelief: ofGross - ofRelief,
educationTax: ofEdu,
ruralTaxBase: ofRuralBase,
ruralReliefTax: ofRuralRelief,
ruralTax: ofRural,
total: ofGross - ofRelief + ofEdu + ofRural
};
} else {
acq = acquisitionTaxOf({
price: price,
houseKey: 'one',
areaOver85: areaOver85,
firstTime: eligible,
firstLimit: limit
});
}
var checks = [];
checks.push({
label: '취득당시가액 12억 원 이하',
pass: priceOk,
detail: price > 0 ? comma(price) + '원' : '취득가액 입력 필요'
});
checks.push({
label: '생애최초 주택등 — 본인·배우자 무주택',
pass: noHouse,
detail: disposedSmall
? '전용 40㎡ 이하·시가표준액 2억(수도권 4억) 이하 주택등 1채 처분 → 무주택으로 보는 특례(제3항 제7호) 적용'
: (noHouse ? '취득일 현재 본인·배우자 모두 주택 소유 없음' : '본인 또는 배우자가 주택을 소유한 적 있음')
});
checks.push({
label: '성인·대한민국 국민',
pass: adult,
detail: adult ? '미성년자 아님' : '미성년자는 감면 대상이 아님'
});
checks.push({
label: '유상취득',
pass: paid,
detail: paid ? '매매·분양 등 유상거래 (부담부증여 제외)' : '상속·증여·부담부증여는 감면 대상이 아님'
});
checks.push({
label: '본인 거주 목적 · 3년 내 처분·임대 없음',
pass: reside3,
detail: reside3 ? '취득일부터 3년 이내 매각·증여·임대하지 않음' : '3년 이내 매각·증여·임대 시 감면액 추징'
});
checks.push({
label: isOfficetel ? '주거용 오피스텔 포함 (2027.1.1. 시행 예정)' : '주택 대상',
pass: true,
detail: isOfficetel
? '주택법 제2조 제4호 오피스텔 — 2026-12-29 국회 본회의 통과·공포 전(2026-12-31 18시 기준, 2027.1.1. 이후 취득분)'
: '지방세법 제11조제1항제8호 주택'
});
checks.push({
label: '40세 미만 300만 원 한도 (2027.1.1. 시행 예정)',
pass: true,
detail: under40 ? '만 40세 미만 취득 — 300만 원 한도 적용' : '만 40세 이상 — 기본 한도 적용'
});
checks.push({
label: '2028년 12월 31일까지 취득',
pass: true,
detail: '2027.1.1. 이후 취득분부터 개정 적용(국회 통과·공포 전, 2026-12-31 18시 기준)'
});
checks.push({
label: '감면 한도',
pass: eligible,
detail: comma(limit) + '원 (' + limitBasis + (isOfficetel ? ' · 오피스텔' : '') + ')'
});
var verdict, verdictKey;
if (!valid) {
verdict = '입력 대기';
verdictKey = 'none';
} else if (eligible) {
verdict = '생애최초 감면 대상';
verdictKey = 'safe';
} else {
verdict = '감면 대상 아님';
verdictKey = 'over';
}
if (!valid) {
warnings.push('취득가액을 입력하면 생애최초 취득세 감면 요건과 감면액을 계산합니다.');
} else if (!eligible) {
var miss = [];
if (!priceOk) miss.push('취득당시가액 12억 원 초과');
if (!noHouse) miss.push('본인·배우자 무주택 아님');
if (!adult) miss.push('성인·대한민국 국민 아님');
if (!paid) miss.push('유상취득 아님');
if (!reside3) miss.push('3년 내 처분·임대 계획');
warnings.push('생애최초 취득세 감면 요건(' + miss.join(', ') + ')을 충족하지 못해 감면 없이 표준세율로 계산했습니다.');
} else if (acq.relief > 0 && acq.relief === limit && acq.acquisitionTax > limit) {
warnings.push('산출 취득세가 감면 한도(' + comma(limit) + '원)를 넘어 한도만큼만 감면했습니다.');
} else if (acq.relief > 0 && acq.acquisitionTax <= limit) {
warnings.push('산출 취득세가 감면 한도보다 작아 취득세 전액(' + comma(acq.relief) + '원)을 감면했습니다.');
}
if (isOfficetel && eligible) {
warnings.push('오피스텔은 주택이 아니어서 취득세 4%·지방교육세 0.4%·농어촌특별세 0.2%가 적용되고, 감면받은 세액의 20%(' + comma(acq.ruralReliefTax) + '원)가 농어촌특별세로 다시 부과됩니다. 지방교육세는 감면 비율만큼 함께 감면했습니다(지자체 고지 방식에 따라 원 단위 차이 가능).');
}
if (isOfficetel && valid) {
warnings.push('오피스텔 생애최초 감면은 2026-12-29 국회 본회의를 통과한 개정안(공포 전, 2026-12-31 18시 기준)으로 2027년 1월 1일 이후 취득분부터 적용됩니다. 2026년 12월 31일까지 취득분은 종전 기준(주택만 대상)입니다.');
}
if (under40 && valid) {
warnings.push('40세 미만 300만 원 한도는 2026-12-29 국회 본회의를 통과한 개정안(공포 전, 2026-12-31 18시 기준)으로 2027년 1월 1일 이후 취득분부터 적용됩니다(취득일 현재 만 40세 미만).');
}
if (disposedSmall && valid && eligible) {
warnings.push('소형 주택등 처분 특례(제3항 제7호)는 전용 40㎡ 이하·시가표준액 2억 원(수도권 4억 원) 이하 주택등(아파트 제외)을 1채 처분한 경우에만 적용되며, 둘 이상 처분하면 해당되지 않습니다.');
}
if (eligible && !isOfficetel && areaOver85) {
warnings.push('전용 85㎡를 넘는 주택은 감면받은 세액의 20%(' + comma(acq.ruralTax - acq.ruralTaxBase) + '원)가 농어촌특별세로 다시 부과됩니다.');
}
return {
valid: valid,
price: price,
priceOk: priceOk,
propertyType: propertyType,
under40: under40,
disposedSmall: disposedSmall,
noHouse: noHouse,
adult: adult,
paid: paid,
reside3: reside3,
areaOver85: areaOver85,
small: small,
limit: limit,
limitBasis: limitBasis,
eligible: eligible,
acq: acq,
ratePct: acq.ratePct,
acquisitionTax: acq.acquisitionTax,
relief: acq.relief,
taxAfterRelief: acq.taxAfterRelief,
educationTax: acq.educationTax,
ruralTax: acq.ruralTax,
total: acq.total,
checks: checks,
verdict: verdict,
verdictKey: verdictKey,
warnings: warnings
};
}
function housingTaxBenefitCalc(input) {
input = input || {};
var tab = String(input.tab) === 'first' ? 'first' : 'transfer';
var transfer = housingTaxBenefitTransfer(input);
var first = housingTaxBenefitFirst(input);
return {
tab: tab,
transfer: transfer,
first: first,
valid: tab === 'first' ? first.valid : transfer.valid
};
}
Calc.ACQ_TAX = ACQ_TAX;
Calc.ACQ_HOUSES = ACQ_HOUSES;
Calc.standardAcqRatePct = standardAcqRatePct;
Calc.acquisitionTaxOf = acquisitionTaxOf;
Calc.HOUSING_BENEFIT = HOUSING_BENEFIT;
Calc.housingTaxBenefitTransfer = housingTaxBenefitTransfer;
Calc.housingTaxBenefitFirst = housingTaxBenefitFirst;
Calc.housingTaxBenefitCalc = housingTaxBenefitCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
