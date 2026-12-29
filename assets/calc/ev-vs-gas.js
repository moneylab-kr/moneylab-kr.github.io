/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var nonNeg = S.nonNeg, floorTo = S.floorTo, comma = S.comma;
var EV_VS_GAS = {
sourceDate: '2026-12-28',
subsidy: {
midLargeMax: 5800000, smallMax: 5300000,
priceFullLimit: 53000000, priceHalfLimit: 85000000,
localMinRate: 0.3,
priceFullLimit2027Plan: 50000000, priceHalfLimit2027Plan: 80000000
},
evCarTaxBase: 100000,
localEduRate: 0.3,
evCarTax: 130000,
acqRate: 0.07,
acqVatDiv: 1.1,
evAcqReduction2026: 1400000,
evAcqReduction2027Plan: 900000,
evAcqReduction2028: 700000,
evAcqReduction2029: 700000,
charge: [
{ key: 'slow', label: '완속 (30kW 미만)', price: 295.0 },
{ key: 'mid', label: '중속 (30~50kW)', price: 307.2 },
{ key: 'fast', label: '급속 (50~100kW)', price: 325.6 },
{ key: 'high', label: '고속급속 (100~200kW)', price: 348.4 },
{ key: 'ultra', label: '초급속 (200kW 이상)', price: 393.1 }
],
gasolineAvg: 1806.19,
gasolineAvgDate: '2026-12-27',
dieselAvg: 1798.37,
refEfficiency: 5.0,
maxKm: 100000,
maxCarPrice: 300000000,
maxRate: 5000,
maxEfficiency: 30,
maxMileage: 100,
maxTax: 5000000,
maxSubsidy: 20000000,
kmGrid: [5000, 10000, 15000, 20000, 30000, 40000],
yearGrid: [1, 3, 5, 7, 10],
presets: [
{ key: 'commute', label: '전기차 출퇴근 연 15,000km (완속 70%)', mode: 'ev', annualKm: 15000, gasMileage: 15, gasPrice: 1806.19, evEfficiency: 5.0, slowShare: 70, slowPrice: 295.0, fastPrice: 325.6, hybridMileage: 18, gasCarPrice: 35000000, altCarPrice: 50000000, subsidyNational: 5800000, subsidyLocal: 1740000, acqReduction: 1400000, gasCarTax: 520000 },
{ key: 'long', label: '장거리 전기차 연 30,000km (급속 100%)', mode: 'ev', annualKm: 30000, gasMileage: 15, gasPrice: 1806.19, evEfficiency: 5.0, slowShare: 0, slowPrice: 295.0, fastPrice: 325.6, hybridMileage: 18, gasCarPrice: 35000000, altCarPrice: 50000000, subsidyNational: 5800000, subsidyLocal: 1740000, acqReduction: 1400000, gasCarTax: 520000 },
{ key: 'hybrid', label: '하이브리드 vs 가솔린 연 15,000km', mode: 'hybrid', annualKm: 15000, gasMileage: 15, gasPrice: 1806.19, evEfficiency: 5.0, slowShare: 70, slowPrice: 295.0, fastPrice: 325.6, hybridMileage: 18, gasCarPrice: 35000000, altCarPrice: 38000000, subsidyNational: 0, subsidyLocal: 0, acqReduction: 0, gasCarTax: 520000 },
{ key: 'plan2027', label: '2027 전기차 · 보조금 미반영 · 감면 90만', mode: 'ev', annualKm: 15000, gasMileage: 15, gasPrice: 1806.19, evEfficiency: 5.0, slowShare: 70, slowPrice: 295.0, fastPrice: 325.6, hybridMileage: 18, gasCarPrice: 35000000, altCarPrice: 50000000, subsidyNational: 0, subsidyLocal: 0, acqReduction: 900000, gasCarTax: 520000 }
]
};
function evModeOf(key) { return key === 'hybrid' ? 'hybrid' : 'ev'; }
function evAcqTaxOf(price) {
var p = nonNeg(price);
var taxable = Math.round(p / EV_VS_GAS.acqVatDiv); // 부가세 뺀 공급가액
return floorTo(taxable * EV_VS_GAS.acqRate, 10);   // 10원 미만 절사
}
function evSubsidyRatioOf(price) {
var p = nonNeg(price);
if (p < EV_VS_GAS.subsidy.priceFullLimit) return 1;
if (p < EV_VS_GAS.subsidy.priceHalfLimit) return 0.5;
return 0;
}
function evYearsTextOf(y) {
if (y === 0) return '0';
if (y >= 99.95) return '99.9+';
return (Math.round(y * 10) / 10).toFixed(1);
}
function evVsGasCalc(input) {
input = input || {};
var mode = evModeOf(input.mode);
var isEv = mode === 'ev';
var rawKm = nonNeg(input.annualKm);
var km = Math.min(Math.round(rawKm), EV_VS_GAS.maxKm);
var rawGasMileage = nonNeg(input.gasMileage);
var gasMileage = Math.min(rawGasMileage, EV_VS_GAS.maxMileage);
var rawGasPrice = nonNeg(input.gasPrice);
var gasPrice = Math.min(rawGasPrice, EV_VS_GAS.maxRate);
var rawEvEff = nonNeg(input.evEfficiency);
var evEff = Math.min(rawEvEff, EV_VS_GAS.maxEfficiency);
var rawHybridMileage = nonNeg(input.hybridMileage);
var hybridMileage = Math.min(rawHybridMileage, EV_VS_GAS.maxMileage);
var rawSlowShare = nonNeg(input.slowShare);
var slowShare = Math.min(rawSlowShare, 100);
var rawSlowPrice = nonNeg(input.slowPrice);
var slowPrice = Math.min(rawSlowPrice, EV_VS_GAS.maxRate);
var rawFastPrice = nonNeg(input.fastPrice);
var fastPrice = Math.min(rawFastPrice, EV_VS_GAS.maxRate);
var rawGasCarPrice = nonNeg(input.gasCarPrice);
var gasCarPrice = Math.min(rawGasCarPrice, EV_VS_GAS.maxCarPrice);
var rawAltCarPrice = nonNeg(input.altCarPrice);
var altCarPrice = Math.min(rawAltCarPrice, EV_VS_GAS.maxCarPrice);
var rawSubNat = isEv ? nonNeg(input.subsidyNational) : 0;
var subNat = Math.min(rawSubNat, EV_VS_GAS.maxSubsidy);
var rawSubLocal = isEv ? nonNeg(input.subsidyLocal) : 0;
var subLocal = Math.min(rawSubLocal, EV_VS_GAS.maxSubsidy);
var rawGasTax = nonNeg(input.gasCarTax);
var gasTax = Math.min(rawGasTax, EV_VS_GAS.maxTax);
var altTax = isEv ? EV_VS_GAS.evCarTax : gasTax;
var rawAcqRed = isEv ? nonNeg(input.acqReduction) : 0;
var gasAcqTax = evAcqTaxOf(gasCarPrice);
var altAcqRaw = evAcqTaxOf(altCarPrice);
var acqReduction = isEv ? Math.min(rawAcqRed, altAcqRaw) : 0;
var altAcqTax = Math.max(0, altAcqRaw - acqReduction);
var acqGap = altAcqTax - gasAcqTax;
var priceGap = altCarPrice - gasCarPrice;
var subsidyTotal = subNat + subLocal;
var effectiveGap = priceGap + acqGap - subsidyTotal;
var blendedPrice = isEv ? (slowPrice * slowShare / 100 + fastPrice * (100 - slowShare) / 100) : 0;
var gasCostPerKm = gasMileage > 0 ? gasPrice / gasMileage : 0;
var altCostPerKm = isEv ? (evEff > 0 ? blendedPrice / evEff : 0) : (hybridMileage > 0 ? gasPrice / hybridMileage : 0);
var valid = km > 0 && gasMileage > 0 && gasPrice > 0 && (isEv ? evEff > 0 : hybridMileage > 0);
var annualGasEnergy = valid ? Math.round(gasCostPerKm * km) : 0;
var annualAltEnergy = valid ? Math.round(altCostPerKm * km) : 0;
var annualGasTotal = annualGasEnergy + gasTax;
var annualAltTotal = annualAltEnergy + altTax;
var energySaving = annualGasEnergy - annualAltEnergy;
var taxSaving = gasTax - altTax;
var annualSaving = energySaving + taxSaving;
var energySavingPerKm = gasCostPerKm - altCostPerKm;
var savingPerKm = km > 0 ? annualSaving / km : 0;
var breakEvenYears = null;
var breakEvenKm = null;
if (valid) {
if (effectiveGap <= 0) {
breakEvenYears = 0;
breakEvenKm = 0;
} else if (annualSaving > 0) {
breakEvenYears = effectiveGap / annualSaving;
breakEvenKm = breakEvenYears * km;
}
}
var net5 = valid ? Math.round(annualSaving * 5 - effectiveGap) : 0;
var net10 = valid ? Math.round(annualSaving * 10 - effectiveGap) : 0;
var verdictKey = 'none';
var verdictLabel = '주행 조건을 입력하세요';
var breakEvenLabel = '연 주행거리를 입력하세요';
if (valid) {
if (effectiveGap <= 0) {
verdictKey = 'safe';
verdictLabel = '구매 즉시 이득';
breakEvenLabel = '초기 차액 없음 (보조금·감면이 차액을 덮음)';
} else if (breakEvenYears === null) {
verdictKey = 'over';
verdictLabel = '손익분기 없음';
breakEvenLabel = '연간 절감액이 없어 회수 불가';
} else {
verdictLabel = '손익분기 ' + evYearsTextOf(breakEvenYears) + '년';
breakEvenLabel = '손익분기 ' + evYearsTextOf(breakEvenYears) + '년 · 약 ' + comma(breakEvenKm) + 'km';
verdictKey = breakEvenYears <= 5 ? 'safe' : (breakEvenYears <= 10 ? 'warn' : 'over');
}
}
var warnings = [];
if (rawKm > EV_VS_GAS.maxKm) warnings.push('연 주행거리는 최대 ' + comma(EV_VS_GAS.maxKm) + 'km까지 계산합니다.');
if (rawGasMileage > EV_VS_GAS.maxMileage) warnings.push('가솔린 연비는 최대 ' + EV_VS_GAS.maxMileage + 'km/L까지 계산합니다.');
if (rawHybridMileage > EV_VS_GAS.maxMileage) warnings.push('하이브리드 연비는 최대 ' + EV_VS_GAS.maxMileage + 'km/L까지 계산합니다.');
if (rawEvEff > EV_VS_GAS.maxEfficiency) warnings.push('전비는 최대 ' + EV_VS_GAS.maxEfficiency + 'km/kWh까지 계산합니다.');
if (rawGasPrice > EV_VS_GAS.maxRate) warnings.push('휘발유 단가는 최대 ' + comma(EV_VS_GAS.maxRate) + '원/L까지 계산합니다.');
if (rawSlowPrice > EV_VS_GAS.maxRate) warnings.push('완속 충전 단가는 최대 ' + comma(EV_VS_GAS.maxRate) + '원/kWh까지 계산합니다.');
if (rawFastPrice > EV_VS_GAS.maxRate) warnings.push('급속 충전 단가는 최대 ' + comma(EV_VS_GAS.maxRate) + '원/kWh까지 계산합니다.');
if (rawGasCarPrice > EV_VS_GAS.maxCarPrice || rawAltCarPrice > EV_VS_GAS.maxCarPrice) warnings.push('차량 가격은 최대 ' + comma(EV_VS_GAS.maxCarPrice) + '원까지 계산합니다.');
if (rawGasTax > EV_VS_GAS.maxTax) warnings.push('가솔린 자동차세는 최대 ' + comma(EV_VS_GAS.maxTax) + '원까지 계산합니다.');
if (rawSlowShare > 100) warnings.push('완속 충전 비중은 0~100% 범위로 계산합니다.');
if (isEv && altCarPrice >= EV_VS_GAS.subsidy.priceFullLimit && subNat > 0) {
warnings.push('차량 기본가격이 5,300만 원 이상이면 2026년 국비 보조금은 50%(8,500만 원 이상은 0%)만 붙습니다. 국비·지방비를 실제 금액으로 직접 고쳐 넣으세요.');
}
if (isEv && subNat + subLocal > altCarPrice && altCarPrice > 0) warnings.push('보조금 합계가 차량 가격보다 큽니다. 보조금 입력을 확인하세요.');
if (valid && rawKm > 0 && rawKm < 5000) warnings.push('연 주행거리가 5,000km 미만이면 연간 절감액이 작아 손익분기가 길어집니다.');
if (valid && effectiveGap > 0 && breakEvenYears === null) warnings.push('이 조건에서는 연간 유지비 절감액이 없어 차액을 회수하지 못합니다. 연비·전비·충전 단가를 확인해 보세요.');
if (valid && breakEvenYears !== null && breakEvenYears > 10) warnings.push('손익분기까지 10년을 넘습니다. 연 주행거리를 늘리거나 차량 가격 차액·보조금 입력을 조정해 보세요.');
if (valid && isEv && slowShare === 0) warnings.push('급속 충전만 넣은 조건입니다. 완속 비중을 늘리면 kWh당 단가가 내려가 손익분기가 짧아집니다.');
if (valid && isEv && slowShare === 100) warnings.push('완속 100% 조건입니다. 공공 완속(295.0원/kWh) 기준이며, 집 전기요금으로 충전하면 주택용 누진 단가(3단계 307.3원/kWh + 기후환경 9원·연료비조정 5원 + 부가세·기금)라 고지서 기준으로 완속 단가를 직접 고쳐 넣으세요.');
var kmTable = [];
var nearest = -1, nearestGap = Infinity;
for (var i = 0; i < EV_VS_GAS.kmGrid.length; i++) {
var d = Math.abs(EV_VS_GAS.kmGrid[i] - km);
if (d < nearestGap) { nearestGap = d; nearest = i; }
}
for (var j = 0; j < EV_VS_GAS.kmGrid.length; j++) {
var gKm = EV_VS_GAS.kmGrid[j];
var gRawSaving = energySavingPerKm * gKm + taxSaving;
var gSaving = Math.round(gRawSaving);
var gYears = null;
if (effectiveGap <= 0) gYears = 0;
else if (gRawSaving > 0) gYears = effectiveGap / gRawSaving;
kmTable.push({
km: gKm,
annualSaving: gSaving,
breakEvenYears: gYears,
breakEvenText: gYears === null ? '없음' : evYearsTextOf(gYears) + '년',
breakEvenKm: gYears === null ? null : Math.round(gYears * gKm),
net10: Math.round(gSaving * 10 - effectiveGap),
isCurrent: km > 0 && j === nearest
});
}
var yearTable = [];
var crossedMarked = false;
for (var k = 0; k < EV_VS_GAS.yearGrid.length; k++) {
var yr = EV_VS_GAS.yearGrid[k];
var gasCum = annualGasEnergy * yr + gasTax * yr;
var altCum = annualAltEnergy * yr + altTax * yr;
var cumSaving = gasCum - altCum;
var net = Math.round(cumSaving - effectiveGap);
var isCross = false;
if (valid && !crossedMarked && net >= 0) { isCross = true; crossedMarked = true; }
yearTable.push({ year: yr, gasCum: gasCum, altCum: altCum, cumSaving: cumSaving, net: net, isCross: isCross });
}
return {
valid: valid,
mode: mode, isEv: isEv,
annualKm: km, gasMileage: gasMileage, gasPrice: gasPrice,
evEfficiency: evEff, slowShare: slowShare, slowPrice: slowPrice, fastPrice: fastPrice,
hybridMileage: hybridMileage, blendedPrice: Math.round(blendedPrice * 100) / 100,
gasCarPrice: gasCarPrice, altCarPrice: altCarPrice, priceGap: priceGap,
gasAcqTax: gasAcqTax, altAcqTax: altAcqTax, acqReduction: acqReduction, acqGap: acqGap,
subsidyNational: subNat, subsidyLocal: subLocal, subsidyTotal: subsidyTotal,
subsidyRatio: isEv ? evSubsidyRatioOf(altCarPrice) : 0,
effectiveGap: effectiveGap,
gasCarTax: gasTax, altCarTax: altTax, taxSaving: taxSaving,
gasCostPerKm: Math.round(gasCostPerKm * 10) / 10,
altCostPerKm: Math.round(altCostPerKm * 10) / 10,
per100Gas: Math.round(gasCostPerKm * 100), per100Alt: Math.round(altCostPerKm * 100),
annualGasEnergy: annualGasEnergy, annualAltEnergy: annualAltEnergy,
annualGasTotal: annualGasTotal, annualAltTotal: annualAltTotal,
energySaving: energySaving, annualSaving: annualSaving,
savingPerKm: Math.round(savingPerKm * 10) / 10,
breakEvenYears: breakEvenYears,
breakEvenKm: breakEvenKm === null ? null : Math.round(breakEvenKm),
breakEvenText: breakEvenLabel,
net5: net5, net10: net10,
verdictKey: verdictKey, verdictLabel: verdictLabel,
warnings: warnings, kmTable: kmTable, yearTable: yearTable
};
}
Calc.EV_VS_GAS = EV_VS_GAS;
Calc.evAcqTaxOf = evAcqTaxOf;
Calc.evSubsidyRatioOf = evSubsidyRatioOf;
Calc.evYearsTextOf = evYearsTextOf;
Calc.evVsGasCalc = evVsGasCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
