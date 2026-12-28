/* 세후지갑 계산기 — tools/build_calc_modules.py 자동 생성 파일. 직접 수정하지 말고 assets/calc-core.js 를 고친 뒤 재생성하세요. */
(function (root) {
'use strict';
var S = root.__ML_CALC__ || (root.__ML_CALC__ = {});
var Calc = root.Calc || (root.Calc = {});
var nonNeg = S.nonNeg, won = S.won, comma = S.comma;
var STOCK_GAIN = {
basicDeduction: 2500000,
localPct: 10,
highThreshold: 300000000,
dividendTaxPct: 15.4,
dividendThreshold: 20000000,
maxAmount: 1000000000000,
majorCap: 5000000000,
markets: {
kospi: { key: 'kospi', label: '코스피(유가증권)', short: '코스피', transferPct: 0.20,
transferNote: '증권거래세 0.05% + 농어촌특별세 0.15%', listed: true, etf: false, majorSharePct: 1 },
kosdaq: { key: 'kosdaq', label: '코스닥', short: '코스닥', transferPct: 0.20,
transferNote: '증권거래세 0.20%', listed: true, etf: false, majorSharePct: 2 },
konex: { key: 'konex', label: '코넥스', short: '코넥스', transferPct: 0.10,
transferNote: '증권거래세 0.10%', listed: true, etf: false, majorSharePct: 4 },
unlisted: { key: 'unlisted', label: '비상장주식(장외)', short: '비상장', transferPct: 0.35,
transferNote: '증권거래세 0.35%', listed: false, etf: false, majorSharePct: 4 },
etfDomestic: { key: 'etfDomestic', label: '국내주식형 ETF', short: '국내주식형 ETF', transferPct: 0,
transferNote: 'ETF는 증권거래세 면제', listed: true, etf: true, majorSharePct: null },
etfOther: { key: 'etfOther', label: '기타 ETF(해외·채권·레버리지 등)', short: '기타 ETF', transferPct: 0,
transferNote: 'ETF는 증권거래세 면제', listed: true, etf: true, majorSharePct: null },
overseas: { key: 'overseas', label: '해외주식(국외주식)', short: '해외주식', transferPct: 0,
transferNote: '해외주식은 증권거래세 없음', listed: false, etf: false, majorSharePct: null }
},
scenarios: [
{ key: 'kospiMinor', market: 'kospi', major: false, sme: false, shortTerm: false, label: '코스피 소액주주 (장내)' },
{ key: 'kosdaqMinor', market: 'kosdaq', major: false, sme: false, shortTerm: false, label: '코스닥 소액주주 (장내)' },
{ key: 'kospiMajor', market: 'kospi', major: true, sme: false, shortTerm: false, label: '코스피 대주주 (1년 이상)' },
{ key: 'unlistedSme', market: 'unlisted', major: false, sme: true, shortTerm: false, label: '비상장 소액주주 · 중소기업' },
{ key: 'unlistedOther', market: 'unlisted', major: false, sme: false, shortTerm: false, label: '비상장 소액주주 · 중소기업 외' },
{ key: 'etfDomestic', market: 'etfDomestic', major: false, sme: false, shortTerm: false, label: '국내주식형 ETF' },
{ key: 'etfOther', market: 'etfOther', major: false, sme: false, shortTerm: false, label: '기타 ETF (해외·채권 등)' },
{ key: 'overseas', market: 'overseas', major: true, sme: false, shortTerm: false, label: '해외주식 직접투자 (22%·250만 원 공제)' }
]
};
function stockGainMarketOf(key) {
var k = String(key == null ? 'kospi' : key);
return STOCK_GAIN.markets[k] || STOCK_GAIN.markets.kospi;
}
function stockGainTaxBreakdown(opts) {
var m = stockGainMarketOf(opts.market);
var gain = opts.gain;
var ratePct = 0, incomeTax = 0, localTax = 0, taxBase = 0;
var kind = 'exemptListed', taxable = false, rateLabel = '0% (비과세)';
if (m.etf) {
if (m.key === 'etfDomestic') {
kind = 'etfDomestic'; taxable = false; ratePct = 0; rateLabel = '0% (매매차익 비과세)';
} else {
var basis = opts.basisGain;
var taxableGain = Math.max(0, Math.min(Math.max(0, gain), basis));
kind = 'etfOther'; taxable = taxableGain > 0; ratePct = STOCK_GAIN.dividendTaxPct;
taxBase = taxableGain;
incomeTax = won(taxableGain * 14 / 100);
localTax = won(taxableGain * 1.4 / 100);
rateLabel = '15.4% (배당소득세)';
}
} else if (m.listed && !opts.major) {
kind = 'exemptListed'; taxable = false; ratePct = 0; rateLabel = '0% (양도세 비과세)';
} else if (!(gain > 0)) {
kind = opts.major ? 'major' : 'minorUnlisted'; taxable = false; ratePct = 0; taxBase = 0;
rateLabel = '양도차손 (0%)';
} else {
taxable = true;
kind = opts.major ? 'major' : 'minorUnlisted';
taxBase = Math.max(0, gain - STOCK_GAIN.basicDeduction);
if (opts.major && opts.shortTerm && !opts.sme) {
ratePct = 30;
incomeTax = won(taxBase * 30 / 100);
rateLabel = '30% + 지방소득세 10% = 33%';
} else if (opts.major) {
if (taxBase <= STOCK_GAIN.highThreshold) {
ratePct = 20;
incomeTax = won(taxBase * 20 / 100);
rateLabel = '20% + 지방소득세 2% = 22%';
} else {
ratePct = 25;
incomeTax = won(60000000 + (taxBase - STOCK_GAIN.highThreshold) * 25 / 100);
rateLabel = '25% + 지방소득세 2.5% = 27.5%';
}
} else {
ratePct = opts.sme ? 10 : 20;
incomeTax = won(taxBase * ratePct / 100);
rateLabel = opts.sme ? '10% + 지방소득세 1% = 11%' : '20% + 지방소득세 2% = 22%';
}
localTax = won(incomeTax * STOCK_GAIN.localPct / 100);
}
var transferTax = m.etf ? 0 : won(opts.sell * m.transferPct / 100);
return {
kind: kind, taxable: taxable, taxBase: taxBase, ratePct: ratePct, rateLabel: rateLabel,
incomeTax: incomeTax, localTax: localTax, capitalTax: incomeTax + localTax,
transferTax: transferTax, totalTax: incomeTax + localTax + transferTax
};
}
function stockGainCalc(input) {
input = input || {};
var m = stockGainMarketOf(input.market);
var sell = Math.min(nonNeg(input.sell), STOCK_GAIN.maxAmount);
if (!(sell > 0)) return { valid: false, reason: 'sell' };
var buy = Math.min(nonNeg(input.buy), STOCK_GAIN.maxAmount);
var expense = Math.min(nonNeg(input.expense), STOCK_GAIN.maxAmount);
var gain = won(sell - buy - expense);
var major = !!input.major && !m.etf;
var sme = !!input.sme;
var shortTerm = !!input.shortTerm;
var basisRaw = input.basisGain;
var basisGain = (basisRaw === undefined || basisRaw === null || basisRaw === '')
? Math.max(0, gain) : Math.min(nonNeg(basisRaw), STOCK_GAIN.maxAmount);
var r = stockGainTaxBreakdown({
market: m.key, major: major, sme: sme, shortTerm: shortTerm,
gain: gain, sell: sell, basisGain: basisGain
});
var dividend = Math.min(nonNeg(input.dividend), STOCK_GAIN.maxAmount);
var dividendTax = won(dividend * STOCK_GAIN.dividendTaxPct / 100);
var dividendNet = dividend - dividendTax;
var dividendOver = dividend > STOCK_GAIN.dividendThreshold;
var netProfit = gain - r.totalTax;
var exempt = r.kind === 'exemptListed' || r.kind === 'etfDomestic';
var verdictKey = 'safe';
var verdictLabel = '양도세 비과세';
if (r.kind === 'etfDomestic') {
verdictKey = 'safe'; verdictLabel = '매매차익 비과세';
} else if (r.kind === 'etfOther') {
verdictKey = 'warn'; verdictLabel = '배당소득세 15.4%';
} else if (r.kind === 'exemptListed') {
verdictKey = 'safe'; verdictLabel = '양도세 비과세';
} else if (!(gain > 0)) {
verdictKey = 'warn'; verdictLabel = '양도차손 · 양도세 0원';
} else if (r.ratePct >= 25) {
verdictKey = 'over'; verdictLabel = '세금 ' + comma(r.totalTax) + '원';
} else {
verdictKey = 'warn'; verdictLabel = '세금 ' + comma(r.totalTax) + '원';
}
var scenarios = [];
for (var i = 0; i < STOCK_GAIN.scenarios.length; i++) {
var sc = STOCK_GAIN.scenarios[i];
var sr = stockGainTaxBreakdown({
market: sc.market, major: sc.major, sme: sc.sme, shortTerm: sc.shortTerm,
gain: gain, sell: sell, basisGain: basisGain
});
scenarios.push({
key: sc.key, label: sc.label, ratePct: sr.ratePct,
capitalTax: sr.capitalTax, transferTax: sr.transferTax,
totalTax: sr.totalTax, netProfit: gain - sr.totalTax
});
}
var warnings = [];
if (m.key === 'kospi' || m.key === 'kosdaq') {
warnings.push('2026년부터 증권거래세율이 코스피 0.05%(농어촌특별세 0.15% 포함 총 0.20%)·코스닥 0.20%로 인상되었습니다(증권거래세법 시행령 제5조, 2025.12.29. 체결분부터).');
}
if (m.listed && !m.etf && major) {
warnings.push('대주주 여부는 양도일이 속한 해의 직전 사업연도 종료일(12월 결산 법인은 12월 31일) 현재 종목당 시가총액 50억 원 이상이거나 지분율이 코스피 1%·코스닥 2%·코넥스 4% 이상이면 해당합니다. 상장주식은 결제일(T+2) 기준으로 보유분을 셉니다.');
}
if (m.listed && !m.etf && !major) {
warnings.push('소액주주가 증권시장에서 장내 매도한 상장주식의 양도차익은 양도소득세가 비과세입니다. 다만 아래 증권거래세는 매도할 때 부과되고, 장외거래로 넘긴 경우에는 양도소득세가 과세됩니다.');
}
if (m.key === 'unlisted') {
warnings.push('비상장주식은 대주주가 아니어도 양도소득세가 과세됩니다. 세율 판정용 대주주는 지분율 4% 이상 또는 시가총액 10억 원 이상(벤처기업 K-OTC 40억 원) 기준이고, 아니면 중소기업 10%·그 외 20%(지방소득세 포함 11%·22%)입니다.');
}
if (major && shortTerm && !sme) {
warnings.push('대주주가 1년 미만 보유한 중소기업 외 법인 주식을 양도하면 20%·25% 대신 30%(지방소득세 포함 33%)가 적용됩니다.');
}
if (r.taxable && r.taxBase > STOCK_GAIN.highThreshold) {
warnings.push('과세표준이 3억 원을 넘어 초과분에 25%(지방소득세 포함 27.5%)가 적용됩니다.');
}
if (!(gain > 0) && !exempt) {
warnings.push('양도차손입니다. 같은 해 다른 국내 과세 주식·해외주식 양도차익과 손익통산할 수 있고, 양도차손은 다음 해로 이월되지 않습니다.');
}
if (r.kind === 'etfOther') {
warnings.push('기타 ETF의 매매차익은 실제 매매차익과 보유기간 중 과표기준가 상승분 중 적은 금액에 배당소득세 15.4%가 과세됩니다(보유기간과세). 과표기준가 상승분을 모르면 매매차익 전액을 과세 대상으로 계산합니다.');
}
if (r.kind === 'etfDomestic') {
warnings.push('국내주식형 ETF는 매매차익이 비과세이고 증권거래세도 면제됩니다. 다만 분배금에는 배당소득세 15.4%가 붙습니다.');
}
if (dividendOver) {
warnings.push('배당소득이 연 2,000만 원을 넘습니다. 이자소득과 합산한 금융소득이 2,000만 원을 초과하면 금융소득종합과세 대상이 되어 다음 해 5월 다른 소득과 합산 신고합니다.');
}
if (dividend > 0) {
warnings.push('국내 상장주식 현금배당은 배당소득세 15.4%(소득세 14% + 지방소득세 1.4%)가 원천징수된 뒤 입금됩니다.');
}
return {
valid: true,
market: m.key,
marketLabel: m.label,
marketShort: m.short,
transferPct: m.transferPct,
transferNote: m.transferNote,
major: major,
sme: sme,
shortTerm: shortTerm,
buy: buy,
sell: sell,
expense: expense,
gain: gain,
basisGain: basisGain,
kind: r.kind,
taxable: r.taxable,
taxBase: r.taxBase,
ratePct: r.ratePct,
rateLabel: r.rateLabel,
incomeTax: r.incomeTax,
localTax: r.localTax,
capitalTax: r.capitalTax,
transferTax: r.transferTax,
totalTax: r.totalTax,
netProfit: netProfit,
exempt: exempt,
dividend: dividend,
dividendTax: dividendTax,
dividendNet: dividendNet,
dividendOver: dividendOver,
verdictKey: verdictKey,
verdictLabel: verdictLabel,
scenarios: scenarios,
warnings: warnings
};
}
Calc.STOCK_GAIN = STOCK_GAIN;
Calc.stockGainMarketOf = stockGainMarketOf;
Calc.stockGainTaxBreakdown = stockGainTaxBreakdown;
Calc.stockGainCalc = stockGainCalc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
