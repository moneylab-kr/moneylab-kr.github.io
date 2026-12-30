/* =========================================================
   세후지갑 — 계산 결과에 맞춘 쿠팡 추천 1줄 (24차)
   ---------------------------------------------------------
   결과·입력값이 바뀌면 .result-pick 의 안내 문구·검색어(pageKey)·subId 구간이
   그 결과에 맞게 바뀝니다. 공정위 대가성 고지 문구는 건드리지 않습니다.

   · 구간 키: HTML 정적 내용 = 기본 구간(d). 계산 결과가 다른 구간이면 JS가 덮어씁니다(고지 문구·링크 수는 그대로).
   · subId = rc-<페이지>-<구간>   예) rc-salary-hi · rc-salary-mid · rc-salary-lo
   · 링크는 모두 쿠팡 파트너스 AFFSRP · lptag=AF5533407 · rel="noopener sponsored nofollow"
   · 결과 화면 바로 아래 1블록만 바꿉니다(링크 개수·고지문·디자인 유지).
   ========================================================= */
(function (global) {
  'use strict';

  var BASE = 'https://link.coupang.com/re/AFFSRP?lptag=AF5533407&pageKey=';
  var REL = 'noopener sponsored nofollow';

  function byId(id) { return id ? document.getElementById(id) : null; }
  function num(id) {
    var e = byId(id);
    if (!e) return 0;
    var v = (e.value !== undefined && e.value !== null && String(e.value) !== '') ? e.value : (e.textContent || '');
    v = String(v).replace(/−/g, '-').replace(/[^0-9.\-]/g, '');
    var x = parseFloat(v);
    return isFinite(x) ? x : 0;
  }
  function txt(id) { var e = byId(id); return e ? String(e.textContent || '').trim() : ''; }
  function chk(id) { var e = byId(id); return !!(e && e.checked); }
  function val(id) { var e = byId(id); return e ? String(e.value === undefined || e.value === null ? '' : e.value) : ''; }

  /* 구간별 대체 내용: [구간 키, 조건 함수, 안내 문구, [[링크 문구, 검색어], [링크 문구, 검색어]]] */
  var RULES = {
    "annual-leave-pay": { d: 'mid', a: [
      ['small', function (h) { return h.n('out-al-hero') < 500000; }, '연차 적으면 남은 날짜·정산부터', [['2027 플래너', '2027 플래너'], ['미니 캘린더', '미니 캘린더']]],
      ['hi', function (h) { return h.n('out-al-hero') >= 3000000; }, '연차수당 300만 넘으면 퇴사 전 정산', [['근로기준법 입문서', '근로기준법 입문서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "basic-pension": { d: 'mid', a: [
      ['over', function (h) { return h.t('out-bp-verdict').indexOf('수급 가능') < 0; }, '수급 경계라면 소득·재산 산정부터', [['정부지원금 안내서', '정부지원금 안내서'], ['부모님 건강기능식품', '부모님 건강기능식품']]],
      ['couple', function (h) { return h.c('bp-house-couple'); }, '부부 수급이면 감액 후 생활비 계산', [['부모님 건강기능식품', '부모님 건강기능식품'], ['가정용 혈압계', '가정용 혈압계·건강측정']]]
    ] },
    "capital-gains-stock": { d: 'mid', a: [
      ['tax', function (h) { return h.t('out-sg-verdict').indexOf('비과세') < 0; }, '양도세 나오면 손익통산·기본공제 먼저', [['주식 세금 입문서', '주식 세금 입문서'], ['절세 입문서', '절세 입문서']]],
      ['big', function (h) { return h.n('out-sg-gain') >= 50000000; }, '차익 5천 넘으면 대주주·거래세 점검', [['주식 세금 입문서', '주식 세금 입문서'], ['절세 입문서', '절세 입문서']]]
    ] },
    "capital": { d: 'house', a: [
      ['other', function (h) { return h.v('cap-asset') !== 'house'; }, '주택 외 자산은 세율·공제가 다릅니다', [['부동산 세금 입문서', '부동산 세금 입문서'], ['절세 입문서', '절세 입문서']]],
      ['zero', function (h) { return h.n('out-tax-total') === 0; }, '양도세 0원이어도 신고 대상인지 확인', [['부동산 세금 입문서', '부동산 세금 입문서'], ['문서 정리 파일', '문서 정리 파일']]],
      ['big', function (h) { return h.n('out-tax-total') >= 30000000; }, '양도세 3천 넘으면 비과세·장특공제 점검', [['절세 입문서', '절세 입문서'], ['부동산 세금 입문서', '부동산 세금 입문서']]]
    ] },
    "car-finance": { d: 'mid', a: [
      ['inst', function (h) { return h.t('out-cf-verdict').indexOf('할부') >= 0; }, '할부가 유리하면 선수금·중도상환 조건', [['차량용품', '차량용품'], ['재테크 입문서', '재테크 입문서']]],
      ['hi', function (h) { return h.n('cf-price') >= 60000000; }, '6천 넘는 차는 보험·세금까지 합쳐서', [['차량용품', '차량용품'], ['재테크 입문서', '재테크 입문서']]]
    ] },
    "car": { d: 'tax', a: [
      ['acq', function (h) { return h.c('tab-acq'); }, '취득세·공채는 차값에 더해 잡을 돈', [['차량용품', '차량용품'], ['재테크 입문서', '재테크 입문서']]],
      ['ev', function (h) { return h.c('car-kind-ev'); }, '전기차는 취득세·자동차세 감면부터', [['차량용품', '차량용품'], ['전기차 충전기', '전기차 충전기']]]
    ] },
    "card-deduction": { d: 'over', a: [
      ['under', function (h) { var s = h.n('cd-credit') + h.n('cd-debit') + h.n('cd-market') + h.n('cd-transit') + h.n('cd-culture'); return s > 0 && h.n('cd-salary') > 0 && s <= h.n('cd-salary') * 0.25; }, '문턱 못 채웠다면 공제율 높은 결제부터', [['2027 가계부', '2027 가계부'], ['생활비 절약 생필품', '생활비 절약 생필품']]],
      ['save', function (h) { return h.n('out-cd-save') >= 500000; }, '절세 50만 넘으면 실제 카드 사용 점검', [['2027 가계부', '2027 가계부'], ['생활비 절약 생필품', '생활비 절약 생필품']]]
    ] },
    "congrat-money": { d: 'mid', a: [
      ['hi', function (h) { return h.n('out-cm-hero') >= 300000; }, '30만 이상은 봉투·전달 방법까지', [['축의금 봉투·펜', '축의금 봉투·펜'], ['답례품 세트', '답례품 세트']]],
      ['no', function (h) { return h.c('cm-attend-no'); }, '불참이면 식사·교제 여부로 조정', [['축의금 봉투·펜', '축의금 봉투·펜'], ['명절 선물 포장', '명절 선물 포장']]]
    ] },
    "dependent-credit": { d: 'mid', a: [
      ['child', function (h) { return h.n('out-dc-taxcredit') >= 500000; }, '자녀 둘 이상이면 자녀세액공제까지', [['연말정산 절세 가이드', '연말정산 절세 가이드'], ['육아용품', '육아용품']]],
      ['few', function (h) { return h.n('out-dc-personal') <= 1500000; }, '공제 대상 적으면 증빙부터 챙기기', [['증빙 서류 정리 파일', '증빙 서류 정리 파일'], ['2027 가계부', '2027 가계부']]]
    ] },
    "dividend": { d: 'mid', a: [
      ['isa', function (h) { return h.t('out-account-label').indexOf('ISA') >= 0; }, 'ISA로 운용하면 세금 얼마 아끼는지', [['배당·ETF 입문서', '배당·ETF 입문서'], ['절세 입문서', '절세 입문서']]],
      ['big', function (h) { return h.n('principal') >= 100000000 || h.n('monthly') >= 1000000; }, '월 배당 100만 넘으면 세금·계좌 점검', [['배당·ETF 입문서', '배당·ETF 입문서'], ['절세 입문서', '절세 입문서']]]
    ] },
    "dsr": { d: 'mid', a: [
      ['hi', function (h) { return h.n('income') >= 100000000; }, '연소득 1억 넘으면 스트레스 금리까지', [['대출·신용관리 도서', '대출·신용관리 도서'], ['2027 가계부', '2027 가계부']]],
      ['tight', function (h) { return h.n('existing') >= 100000000; }, '기존 대출 크면 한도·신용점수 정리', [['대출·신용관리 도서', '대출·신용관리 도서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "eitc": { d: 'mid', a: [
      ['zero', function (h) { return h.n('out-eitc-total') === 0; }, '지원금 0원이면 기준·재산 요건부터', [['정부지원금 안내서', '정부지원금 안내서'], ['2027 가계부', '2027 가계부']]],
      ['big', function (h) { return h.n('out-eitc-total') >= 4000000; }, '장려금 400만 넘으면 사용 계획부터', [['생활비 절약 생필품', '생활비 절약 생필품'], ['용돈기입장', '용돈기입장']]]
    ] },
    "fin-income-tax": { d: 'over', a: [
      ['under', function (h) { return h.n('ft-interest') + h.n('ft-div-domestic') + h.n('ft-div-foreign') <= 20000000; }, '2,000만 이하면 분리과세로 끝', [['절세 입문서', '절세 입문서'], ['재테크 입문서', '재테크 입문서']]],
      ['big', function (h) { return h.n('ft-interest') + h.n('ft-div-domestic') + h.n('ft-div-foreign') >= 50000000; }, '금융소득 5천 넘으면 종합과세·공제 점검', [['절세 입문서', '절세 입문서'], ['배당·ETF 입문서', '배당·ETF 입문서']]]
    ] },
    "four-insurance": { d: 'mid', a: [
      ['hi', function (h) { return h.n('fi-amount') >= 7000000; }, '월 보수 700만 넘으면 상한·절세 점검', [['연금저축·IRP 안내서', '연금저축 IRP 안내서'], ['재테크 입문서', '재테크 입문서']]],
      ['lo', function (h) { return h.n('fi-amount') > 0 && h.n('fi-amount') <= 2500000; }, '보수 적을 땐 직장·지역 부담 비교', [['재테크 입문서', '재테크 입문서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "freelance": { d: 'mid', a: [
      ['r22', function (h) { return h.c('rate-r22'); }, '원천징수 2.2%면 5월 정산은 따로', [['장부·영수증 정리 파일', '장부·영수증 정리 파일'], ['절세 입문서', '절세 입문서']]],
      ['one', function (h) { return h.n('gross-amount') >= 10000000; }, '거래 단가 크면 5월 종합소득세까지', [['장부·영수증 정리 파일', '장부·영수증 정리 파일'], ['절세 입문서', '절세 입문서']]]
    ] },
    "gift-tax-plan": { d: 'mix', a: [
      ['small', function (h) { return h.n('gp-total') > 0 && h.n('gp-total') <= 1000000000; }, '증여 규모 작으면 한 번에가 단순', [['증여세 신고 안내서', '증여세 신고 안내서'], ['재테크 입문서', '재테크 입문서']]],
      ['big', function (h) { return h.n('gp-total') >= 3000000000; }, '30억 넘으면 10년 주기 분할부터', [['증여세 신고 안내서', '증여세 신고 안내서'], ['부동산 세금 입문서', '부동산 세금 입문서']]]
    ] },
    "gift": { d: 'gift', a: [
      ['inherit', function (h) { return h.c('mode-inherit'); }, '상속세 신고 전 공제·분할부터', [['증여세 신고 안내서', '증여세 신고 안내서'], ['문서 정리 파일', '문서 정리 파일']]],
      ['hi', function (h) { return h.n('out-hero') >= 100000000; }, '세액 1억 넘으면 분할·신고 기한 확인', [['증여세 신고 안내서', '증여세 신고 안내서'], ['절세 입문서', '절세 입문서']]]
    ] },
    "health-ins-dep": { d: 'mid', a: [
      ['dep', function (h) { return h.t('out-hd-badge').indexOf('유지 가능') < 0; }, '탈락이면 지역가입 전환 보험료부터', [['2027 가계부', '2027 가계부'], ['건강기능식품', '건강기능식품']]],
      ['hi', function (h) { return h.n('out-hd-annual') >= 6000000; }, '연 600만 넘으면 소득·재산 정리', [['정부지원금 안내서', '정부지원금 안내서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "holding-tax": { d: 'property', a: [
      ['jongbu', function (h) { return h.c('tab-hold-jongbu'); }, '종부세 대상이면 공제·세액 계산 먼저', [['부동산 세금 입문서', '부동산 세금 입문서'], ['2027 가계부', '2027 가계부']]],
      ['hi', function (h) { return h.n('hp-price') >= 1200000000; }, '공시가 12억 넘으면 재산세 특례 확인', [['부동산 세금 입문서', '부동산 세금 입문서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "hometown-donation": { d: 'mid', a: [
      ['small', function (h) { return h.n('hd-amount') > 0 && h.n('hd-amount') <= 300000; }, '소액 기부도 세액공제·답례품 챙기기', [['지역 특산품 선물세트', '지역 특산품 선물세트'], ['과일 선물세트', '과일 선물세트']]],
      ['big', function (h) { return h.n('hd-amount') > 1000000; }, '100만 초과 기부는 세액공제 한도 확인', [['지역 특산품 선물세트', '지역 특산품 선물세트'], ['2027 가계부', '2027 가계부']]]
    ] },
    "housing-loan": { d: 'mid', a: [
      ['rent', function (h) { return h.c('hl-mode-rent'); }, '전세대출이면 버팀목 한도·금리부터', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]],
      ['fail', function (h) { return h.t('out-hl-badge').indexOf('미달') >= 0; }, '자격 미달이면 소득·순자산 기준부터', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "housing-tax-benefit": { d: 'mid', a: [
      ['first', function (h) { return h.c('tab-hb-first'); }, '생애최초 감면은 주택가격·소득 기준', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]],
      ['hi', function (h) { return h.n('hb-sale') > 1200000000; }, '양도가 12억 넘으면 비과세 안분 계산', [['부동산 세금 입문서', '부동산 세금 입문서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "income": { d: 'mid', a: [
      ['refund', function (h) { return h.t('out-hero-label').indexOf('환급') >= 0; }, '5월 환급 예상이라면 놓친 경비부터', [['장부·영수증 정리', '장부·영수증 정리'], ['2027 가계부', '2027 가계부']]],
      ['big', function (h) { return h.n('sal-gross') + h.n('biz-revenue') >= 100000000; }, '소득 합계 1억 넘으면 경비 증빙이 먼저', [['장부·영수증 정리 파일', '장부·영수증 정리 파일'], ['절세 입문서', '절세 입문서']]]
    ] },
    "installment-vs-cash": { d: 'free', a: [
      ['cash', function (h) { return h.t('out-ic-verdict').indexOf('일시불') >= 0; }, '일시불이 이득이면 카드 혜택·한도 확인', [['2027 가계부', '2027 가계부'], ['절세 입문서', '절세 입문서']]],
      ['paid', function (h) { return h.c('ic-type-paid'); }, '유이자 할부는 수수료·리볼빙 비교', [['절세 입문서', '절세 입문서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "insurance": { d: 'mid', a: [
      ['no', function (h) { return h.t('out-dep-verdict').indexOf('가능') < 0; }, '피부양자 자격 상실이면 지역보험료부터', [['2027 가계부', '2027 가계부'], ['건강기능식품', '건강기능식품']]],
      ['prem', function (h) { return h.c('tab-premium'); }, '임의계속가입·지역 전환 비교할 때', [['정부지원금 안내서', '정부지원금 안내서'], ['건강용품', '건강용품']]]
    ] },
    "isa-youth": { d: 'mid', a: [
      ['isa', function (h) { return h.t('out-iy-badge').indexOf('청년도약') < 0; }, '청년도약 대상 아니면 ISA·일반계좌 비교', [['절세 입문서', '절세 입문서'], ['재테크 입문서', '재테크 입문서']]]
    ] },
    "jeonse-safety": { d: 'mid', a: [
      ['safe', function (h) { return h.t('out-js-grade').indexOf('안전') >= 0; }, '안전 등급이어도 보증보험·특약 확인', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]],
      ['danger', function (h) { return h.t('out-js-grade').indexOf('위험') >= 0; }, '위험 신호 있으면 계약 전 등기·보증부터', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "loan": { d: 'mid', a: [
      ['big', function (h) { return h.n('loan-amount') >= 500000000; }, '대출 5억 넘으면 중도상환·갈아타기 함께', [['대출·신용관리 도서', '대출·신용관리 도서'], ['2027 가계부', '2027 가계부']]],
      ['princ', function (h) { return h.c('method-equal-principal') || h.c('method-interest-only'); }, '원금균등·만기일시는 초기 현금흐름 점검', [['대출·신용관리 도서', '대출·신용관리 도서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "median-income": { d: 'mid', a: [
      ['over', function (h) { return h.t('out-mi-verdict').indexOf('대상') < 0; }, '지원 대상 밖이면 다음 해 기준부터', [['정부지원금 안내서', '정부지원금 안내서'], ['2027 가계부', '2027 가계부']]],
      ['many', function (h) { return h.n('mi-household') >= 5; }, '대가구는 인정액·신청 서류부터', [['문서 정리 파일·보관함', '문서 정리 파일·보관함'], ['2027 가계부', '2027 가계부']]]
    ] },
    "medical-education-credit": { d: 'mid', a: [
      ['none', function (h) { return h.n('out-me-hero') < 100000; }, '공제 문턱 미달이면 영수증 챙기기부터', [['증빙 서류 정리 파일', '증빙 서류 정리 파일'], ['가정용 혈압계', '가정용 혈압계·체온계']]],
      ['hi', function (h) { return h.n('out-me-hero') >= 700000; }, '공제 70만 넘으면 증빙·한도 점검', [['연말정산 절세 가이드', '연말정산 절세 가이드'], ['안경 테·렌즈 케어', '안경 테·렌즈 케어']]],
      ['child', function (h) { return h.n('out-me-child-credit') > 0; }, '자녀 교육비는 1명당 300만 한도', [['증빙 서류 정리 파일', '증빙 서류 정리 파일'], ['안경 테·렌즈 케어', '안경 테·렌즈 케어']]]
    ] },
    "mortgage-reverse": { d: 'mid', a: [
      ['hi', function (h) { return h.n('mr-monthly') >= 2500000; }, '월 250만 상환은 DSR·생활비 함께', [['대출·신용관리 도서', '대출·신용관리 도서'], ['절세 입문서', '절세 입문서']]],
      ['princ', function (h) { return h.c('mr-m-equal-principal'); }, '원금균등은 초기 부담·한도 차이 확인', [['대출·신용관리 도서', '대출·신용관리 도서'], ['재테크 입문서', '재테크 입문서']]]
    ] },
    "national-pension": { d: 'mid', a: [
      ['early', function (h) { return h.t('out-np-badge').indexOf('조기') >= 0; }, '조기수령은 감액·생활비 계산부터', [['연금·노후 준비서', '연금·노후 준비서'], ['절세 입문서', '절세 입문서']]],
      ['late', function (h) { return h.t('out-np-badge').indexOf('연기') >= 0; }, '연기수령이면 65세 전 소득 공백 점검', [['연금·노후 준비서', '연금·노후 준비서'], ['재테크 입문서', '재테크 입문서']]]
    ] },
    "overseas-stock-tax": { d: 'mid', a: [
      ['nooffset', function (h) { return h.n('out-os-saving') === 0; }, '통산할 손실 없으면 250만 공제부터', [['해외주식 입문서', '해외주식 입문서'], ['주식 세금 입문서', '주식 세금 입문서']]],
      ['hi', function (h) { return h.n('out-os-hero') >= 5000000; }, '양도세 500만 넘으면 매도 순서 조정', [['해외주식 입문서', '해외주식 입문서'], ['절세 입문서', '절세 입문서']]]
    ] },
    "parental-leave": { d: 'mid', a: [
      ['single', function (h) { return !h.c('ps-use66'); }, '6+6 미적용이면 내 급여 수준 먼저', [['육아용품', '육아용품'], ['생활비 절약 가계부', '생활비 절약 가계부']]],
      ['hi', function (h) { return h.n('ps-wage') >= 6000000; }, '월급 600만 넘으면 상한액 적용', [['육아용품', '육아용품'], ['분유·기저귀', '분유·기저귀']]]
    ] },
    "parttime-weekly": { d: 'mid', a: [
      ['zero', function (h) { return h.n('out-pw-hero') === 0; }, '주휴수당 0원이면 근로시간·요일부터', [['근로기준법 입문서', '근로기준법 입문서'], ['생활비 절약 가계부', '생활비 절약 가계부']]],
      ['hi', function (h) { return h.n('pw-hours') >= 30; }, '주 30시간 넘으면 4대보험·주휴 같이', [['근로기준법 입문서', '근로기준법 입문서'], ['생활비 절약 가계부', '생활비 절약 가계부']]]
    ] },
    "pension-tax": { d: 'mid', a: [
      ['hi', function (h) { return h.n('pt-salary') > 55000000; }, '총급여 5,500만 넘으면 공제율 13.2%', [['연금·노후 준비서', '연금·노후 준비서'], ['절세 입문서', '절세 입문서']]],
      ['over', function (h) { return h.n('pt-savings') + h.n('pt-irp') > 9000000; }, '900만 초과 납입은 이월·과세이연 확인', [['연금·노후 준비서', '연금·노후 준비서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "pension": { d: 'full', a: [
      ['room', function (h) { return h.n('pension-savings') + h.n('pension-irp') < 9000000; }, '한도 남았다면 IRP 추가 납입', [['연금·노후 준비서', '연금·노후 준비서'], ['절세 입문서', '절세 입문서']]],
      ['hi', function (h) { return h.n('pension-salary') > 55000000; }, '총급여 5,500만 넘으면 공제율 13.2%', [['연금·노후 준비서', '연금·노후 준비서'], ['절세 입문서', '절세 입문서']]]
    ] },
    "prepayment-fee": { d: 'mid', a: [
      ['no', function (h) { return h.t('out-pf-verdict').indexOf('유리') < 0; }, '지금 갈아탐 손해면 면제 기간부터', [['대출·신용관리 도서', '대출·신용관리 도서'], ['2027 가계부', '2027 가계부']]],
      ['hi', function (h) { return h.n('out-pf-fee') >= 3000000; }, '수수료 300만 넘으면 시점 재계산', [['대출·신용관리 도서', '대출·신용관리 도서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "real-estate-fee": { d: 'mid', a: [
      ['rent', function (h) { return h.c('rf-deal-jeonse') || h.c('rf-deal-monthly'); }, '임대차는 취득세 0원·보증금 기준', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]],
      ['hi', function (h) { return h.n('rf-price') >= 1000000000; }, '10억 이상 거래는 중개보수 상한·VAT 확인', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "realestate": { d: 'sale', a: [
      ['rent', function (h) { return h.c('mode-rent'); }, '임대차 계약이면 보증금·월세 중개보수', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]],
      ['first', function (h) { return h.t('out-cond').indexOf('생애최초') >= 0; }, '생애최초 감면은 취득세 신고 기한 확인', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "refinance": { d: 'mid', a: [
      ['no', function (h) { return h.t('out-ref-verdict').indexOf('유리') < 0; }, '갈아타기 불리해도 수수료 면제 기간 확인', [['대출·신용관리 도서', '대출·신용관리 도서'], ['2027 가계부', '2027 가계부']]],
      ['small', function (h) { return h.n('ref-balance') <= 100000000; }, '소액 대출은 수수료 실익부터', [['대출·신용관리 도서', '대출·신용관리 도서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "rent-tax-credit": { d: 'mid', a: [
      ['zero', function (h) { return h.n('out-rt-hero') === 0 || h.t('out-rt-verdict').indexOf('미적용') >= 0 || h.t('out-rt-verdict').indexOf('대상 아님') >= 0; }, '공제 0원이면 총급여·무주택 요건부터', [['절세 입문서', '절세 입문서'], ['정부지원금 안내서', '정부지원금 안내서']]],
      ['hi', function (h) { return h.n('rt-salary') > 55000000; }, '총급여 5,500만 넘으면 공제율 15%', [['절세 입문서', '절세 입문서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "rent-vs-jeonse": { d: 'mid', a: [
      ['jeonse', function (h) { return h.t('out-rv-verdict').indexOf('전세') >= 0; }, '전세가 유리하면 전환율·보증금 점검', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]],
      ['tie', function (h) { return h.t('out-rv-verdict').indexOf('비슷') >= 0 || h.t('out-rv-verdict').indexOf('같') >= 0; }, '차이가 작으면 관리비·이사 비용 포함', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "rent": { d: 'mid', a: [
      ['jeonse', function (h) { return h.t('out-verdict').indexOf('전세') >= 0; }, '전세가 유리하면 보증금 대출·보증부터', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]],
      ['hi', function (h) { return h.n('w-rent') >= 1500000; }, '월세 150만 넘으면 세액공제·관리비 포함', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "rental-income-tax": { d: 'mid', a: [
      ['sep', function (h) { return h.t('out-rt-verdict').indexOf('분리과세') >= 0; }, '분리과세가 유리하면 경비율·등록 확인', [['장부·영수증 정리 파일', '장부·영수증 정리 파일'], ['절세 입문서', '절세 입문서']]],
      ['many', function (h) { return h.c('rt-houses-3'); }, '3주택 이상은 장부·간주임대료까지', [['장부·영수증 정리 파일', '장부·영수증 정리 파일'], ['절세 입문서', '절세 입문서']]]
    ] },
    "retire": { d: 'mid', a: [
      ['unemp', function (h) { return h.c('tab-unemp'); }, '실업급여 신청 전 이직 사유부터', [['재테크 입문서', '재테크 입문서'], ['문서 정리 파일', '문서 정리 파일']]],
      ['hi', function (h) { return h.n('out-retire-net') >= 100000000; }, '퇴직금 1억 넘으면 IRP 이체·세금 점검', [['연금·노후 준비서', '연금·노후 준비서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "retirement-pension": { d: 'mid', a: [
      ['db', function (h) { return h.t('out-rp-verdict').indexOf('DB형') >= 0; }, 'DB가 유리하면 퇴직 전 급여·근속 점검', [['연금·노후 준비서', '연금·노후 준비서'], ['재테크 입문서', '재테크 입문서']]],
      ['hi', function (h) { return h.n('rp-pay') >= 80000000; }, '연봉 8천 넘으면 IRP 추가 납입까지', [['연금·노후 준비서', '연금·노후 준비서'], ['절세 입문서', '절세 입문서']]]
    ] },
    "salary-raise": { d: 'mid', a: [
      ['hi', function (h) { return h.n('sr-current') >= 80000000 || h.n('sr-rate') >= 10; }, '인상 폭 클 때, 늘어난 월급 배분부터', [['절세 입문서', '절세 입문서'], ['연금저축·IRP 안내서', '연금저축 IRP 안내서']]],
      ['bonus', function (h) { return h.c('sr-mode-bonus'); }, '성과급은 떼고 나서 계획부터', [['2027 가계부', '2027 가계부'], ['연금저축·IRP 안내서', '연금저축 IRP 안내서']]]
    ] },
    "salary": { d: 'mid', a: [
      ['lo', function (h) { var y = h.c('sal-mode-monthly') ? h.n('sal-amount') * 12 : h.n('sal-amount'); return y > 0 && y <= 35000000; }, '3,000만 원대 월급, 새는 고정비부터', [['생활비 절약 가계부', '생활비 절약 가계부'], ['직장인 도시락통', '직장인 도시락통']]],
      ['hi', function (h) { var y = h.c('sal-mode-monthly') ? h.n('sal-amount') * 12 : h.n('sal-amount'); return y >= 80000000; }, '8천 넘으면 세금·연금 순서부터', [['2027 절세 가이드', '2027 절세 가이드'], ['연금저축·IRP 안내서', '연금저축 IRP 안내서']]]
    ] },
    "savings": { d: 'mid', a: [
      ['taxfree', function (h) { return h.v('savings-tax') !== 'general'; }, '비과세·세금우대면 한도부터 채우기', [['재테크 입문서', '재테크 입문서'], ['절세 입문서', '절세 입문서']]],
      ['big', function (h) { return h.n('savings-amount') >= 50000000; }, '목돈 5천 넘으면 예금자보호·분산', [['재테크 입문서', '재테크 입문서'], ['절세 입문서', '절세 입문서']]]
    ] },
    "severance": { d: 'mid', a: [
      ['unemp', function (h) { return h.c('tab-unemployment'); }, '실업급여 신청 전 서류·기간부터', [['재테크 입문서', '재테크 입문서'], ['문서 정리 파일', '문서 정리 파일']]],
      ['hi', function (h) { return h.n('out-sev-net') >= 100000000; }, '퇴직금 1억 넘으면 IRP 이체·세금 점검', [['연금·노후 준비서', '연금·노후 준비서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "sme-tax-reduction": { d: 'mid', a: [
      ['senior', function (h) { return h.c('st-type-senior'); }, '60세 이상 감면은 기간·한도 확인', [['절세 입문서', '절세 입문서'], ['재테크 입문서', '재테크 입문서']]],
      ['hi', function (h) { return h.n('st-salary') >= 50000000; }, '급여 높을수록 감면 한도가 먼저', [['절세 입문서', '절세 입문서'], ['사무용품', '사무용품']]]
    ] },
    "student-loan": { d: 'mid', a: [
      ['repay', function (h) { return h.c('tab-repay'); }, '일반 상환은 금리·거치기간부터', [['대출·신용관리 도서', '대출·신용관리 도서'], ['2027 가계부', '2027 가계부']]],
      ['none', function (h) { return !h.c('tab-repay') && h.t('out-icl-verdict').indexOf('대상') < 0; }, '의무상환 대상 밖이면 기준소득 확인', [['대출·신용관리 도서', '대출·신용관리 도서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "subscription-score": { d: 'low', a: [
      ['mid', function (h) { return h.n('out-ss-total') >= 40 && h.n('out-ss-total') < 55; }, '40점 넘으면 통장 기간·부양가족 점수', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]],
      ['hi', function (h) { return h.n('out-ss-total') >= 55; }, '55점 넘으면 인기 단지·특공 전략', [['부동산·청약 입문서', '부동산·청약 입문서'], ['2027 가계부', '2027 가계부']]]
    ] },
    "vat": { d: 'gen', a: [
      ['simple', function (h) { return h.c('vat-type-simplified'); }, '간이과세자는 장부·현금영수증부터', [['장부·영수증 정리 파일', '장부·영수증 정리 파일'], ['사무용품', '사무용품']]],
      ['refund', function (h) { return h.t('out-vat-badge').indexOf('환급') >= 0; }, '매입세액이 더 크면 환급 신고분부터', [['장부·영수증 정리 파일', '장부·영수증 정리 파일'], ['사무용품', '사무용품']]]
    ] },
    "yearend": { d: 'mid', a: [
      ['lo', function (h) { return h.n('ye-gross') > 0 && h.n('ye-gross') <= 30000000; }, '총급여 3천 이하, 받을 공제부터', [['연말정산 절세 가이드', '연말정산 절세 가이드'], ['2027 가계부', '2027 가계부']]],
      ['hi', function (h) { return h.n('ye-gross') >= 70000000; }, '총급여 7천 넘으면 공제 순서가 달라집니다', [['2027 절세 가이드', '2027 절세 가이드'], ['증빙 서류 정리 파일', '증빙 서류 정리 파일']]]
    ] },
    "savings-goal": { d: 'mid', a: [
      ['done', function (h) { return h.n('out-sg-hero') < 100; }, '이미 목표 달성이면 굴리는 쪽으로', [['재테크 입문서', '재테크 입문서'], ['절세 입문서', '절세 입문서']]],
      ['big', function (h) { return h.n('sg-target') >= 300000000; }, '목표 3억 넘으면 분산·세제 한도 점검', [['절세 입문서', '절세 입문서'], ['2027 절세 가이드', '2027 절세 가이드']]],
      ['isa', function (h) { return h.v('sg-tax') !== 'general'; }, 'ISA로 바꿨다면 3년 유지·한도 확인', [['2027 가계부', '2027 가계부'], ['절세 입문서', '절세 입문서']]]
    ] },
    "seollal-allowance": { d: 'mid', a: [
      ['over', function (h) { return h.t('out-sa-verdict').indexOf('한도 초과') >= 0; }, '한도 초과면 증여세 신고 기한부터', [['증여세 신고 안내서', '증여세 신고 안내서'], ['문서 정리 파일', '문서 정리 파일']]],
      ['big', function (h) { return h.n('out-sa-hero') >= 1000000; }, '설 지출 100만 넘으면 항목별 점검', [['2027 가계부', '2027 가계부'], ['명절 선물 포장', '명절 선물 포장']]],
      ['prior', function (h) { return h.n('sa-gift-prior') >= 10000000; }, '10년 합산 증여면 공제 사용액 확인', [['증여세 신고 안내서', '증여세 신고 안내서'], ['절세 입문서', '절세 입문서']]]
    ] },
    "fixed-cost-saving": { d: 'mid', a: [
      ['small', function (h) { return h.n('out-fc-annual') > 0 && h.n('out-fc-annual') < 600000; }, '월 5만 원도 1년이면 60만 원, 작게 시작해도 됩니다', [['2027 가계부', '2027 가계부'], ['용돈기입장', '용돈기입장']]],
      ['big', function (h) { return h.n('out-fc-annual') >= 2000000; }, '연 200만 넘게 아끼면 자동이체·계좌 분리부터', [['2027 가계부', '2027 가계부'], ['재테크 입문서', '재테크 입문서']]],
      ['long', function (h) { return h.n('fc-years') >= 10; }, '10년 넘게 굴리면 세제·수익률을 함께 점검', [['재테크 입문서', '재테크 입문서'], ['절세 입문서', '절세 입문서']]],
      ['isa', function (h) { return h.v('fc-tax') !== 'general'; }, 'ISA로 바꿨다면 3년 유지·한도 확인', [['2027 가계부', '2027 가계부'], ['절세 입문서', '절세 입문서']]]
    ] },
    "emergency-fund": { d: 'mid', a: [
      ['done', function (h) { return h.t('out-ef-verdict').indexOf('충족') >= 0; }, '이미 채웠다면 예치처 분산·예금자보호 한도부터', [['재테크 입문서', '재테크 입문서'], ['절세 입문서', '절세 입문서']]],
      ['half', function (h) { return h.n('out-ef-shortfall') >= 5000000; }, '부족액 500만 넘으면 월 저축 여력부터 점검', [['2027 가계부', '2027 가계부'], ['용돈기입장', '용돈기입장']]],
      ['small', function (h) { return h.n('out-ef-shortfall') > 0 && h.n('out-ef-shortfall') < 1000000; }, '부족액 100만 이하면 몇 달이면 채웁니다', [['용돈기입장', '용돈기입장'], ['재테크 입문서', '재테크 입문서']]]
    ] },
    "fx-card-fee": { d: 'mid', a: [
      ['dcc', function (h) { return h.n('out-fx-dcc-loss') >= 50000; }, 'DCC 손실 5만 원 넘으면 결제 전 현지통화로', [['여행 준비물', '여행 준비물'], ['여행용 파우치', '여행용 파우치']]],
      ['big', function (h) { return h.n('out-fx-base') >= 1000000; }, '100만 원 넘으면 수수료 차이도 수만 원, 결제 수단부터', [['여행용 파우치', '여행용 파우치'], ['상비약 파우치', '상비약 파우치']]]
    ] },
    "electricity-bill": { d: 'mid', a: [
      ['jump', function (h) { var t = h.t('out-eb-verdict'); return t.indexOf('점프') >= 0 || t.indexOf('슈퍼유저') >= 0; }, '다음 누진 구간 넘기 전에 절전부터', [['절전 멀티탭', '절전 멀티탭'], ['전기요금 절약용품', '전기요금 절약용품']]],
      ['heat', function (h) { return h.v('eb-season') === 'winter' && h.n('out-eb-appliance-cost') >= 20000; }, '겨울 난방 가전 오래 쓸수록 보온용품부터', [['전기장판', '전기장판'], ['온풍기', '온풍기']]]
    ] },
    "heating-gas-bill": { d: 'mid', a: [
      ['winter', function (h) { return h.v('hg-region') !== 'custom' && h.n('out-hg-usage') >= 100; }, '100㎥ 넘으면 보온·단열용품부터 점검', [['단열시트', '단열시트'], ['가습기', '가습기']]],
      ['cut', function (h) { return h.n('out-hg-temp-month') >= 5000; }, '절감액 5천 넘으면 단열·보일러 점검', [['보일러 온도조절기', '보일러 온도조절기'], ['스마트 멀티탭', '스마트 멀티탭']]]
    ] },
    "kpass-compare": { d: 'mid', a: [
      ['wide', function (h) { return h.c('kp-wide'); }, '광역버스·GTX로 오래 타면 목베개·이어폰부터', [['목베개', '목베개'], ['블루투스 이어폰', '블루투스 이어폰']]],
      ['bike', function (h) { return h.c('kp-bike'); }, '따릉이 정기권을 샀다면 헬멧·라이트부터', [['자전거 헬멧', '자전거 헬멧'], ['자전거 라이트', '자전거 라이트']]],
      ['big', function (h) { return h.n('out-kp-refund') >= 50000; }, '월 환급 5만 넘으면 절약금 적립부터', [['2027 가계부', '2027 가계부'], ['용돈기입장', '용돈기입장']]]
    ] },
    "child-benefit": { d: 'mid', a: [
      ['current', function (h) { return h.v('cb-year') === '2026'; }, '2026년생이면 현행 제도·부모급여 차액부터', [['2026 출산용품', '2026 출산용품'], ['2026 육아 가계부', '2026 육아 가계부']]],
      ['center', function (h) { return h.v('cb-care') === 'center'; }, '어린이집 이용 중이면 가정양육수당·가산금 확인', [['어린이집 준비물', '어린이집 준비물'], ['육아용품', '육아용품']]],
      ['local', function (h) { return h.n('out-cb-local') > 0; }, '지자체 출산축하금 넣었다면 신청 서류부터', [['문서 정리 파일', '문서 정리 파일'], ['육아용품', '육아용품']]]
    ] },
    "moveout-settlement": { d: 'mid', a: [
      ['office', function (h) { return h.v('mo-type') === 'officetel' || h.v('mo-type') === 'house'; }, '오피스텔·단독주택이면 계약서 특약부터 확인', [['계약서 정리 파일', '계약서 정리 파일'], ['문서 정리 파일', '문서 정리 파일']]],
      ['delay', function (h) { return h.n('out-mo-delay') > 0; }, '지연 반환이면 내용증명·기록부터', [['문서 정리 파일', '문서 정리 파일'], ['이사 청소용품', '이사 청소용품']]],
      ['big', function (h) { return h.n('out-mo-lsc') >= 1000000; }, '충당금 100만 넘으면 납부확인서부터', [['이사 박스·테이프', '이사 박스·테이프'], ['이사 청소용품', '이사 청소용품']]]
    ] },
    "water-bill": { d: 'mid', a: [
      ['tier', function (h) { var r = h.v('wb-region'); return r === 'incheon' || r === 'busan' || r === 'ulsan'; }, '하수도 누진 지역이면 절수 샤워헤드부터', [['절수 샤워헤드', '절수 샤워헤드'], ['절수 수도꼭지', '절수 수도꼭지']]],
      ['big', function (h) { return h.n('out-wb-hero') >= 40000; }, '월 4만 원 넘으면 양변기 절수·수도꼭지 점검부터', [['절수 수도꼭지', '절수 수도꼭지'], ['양변기 절수키트', '양변기 절수키트']]],
      ['bimonth', function (h) { return h.v('wb-period') === '2'; }, '2개월 고지서면 절수 용품으로 아끼기부터', [['절수 수도꼭지', '절수 수도꼭지'], ['변기 누수 점검', '변기 누수 점검']]]
    ] },
    "ev-vs-gas": { d: 'mid', a: [
      ['short', function (h) { var t = h.t('out-ev-verdict'); return t.indexOf('즉시') >= 0 || (t.indexOf('손익분기') >= 0 && h.n('out-ev-breakeven') > 0 && h.n('out-ev-breakeven') <= 5); }, '손익분기 5년 안이면 충전·차량용품부터', [['전기차 충전케이블', '전기차 충전케이블'], ['차량용품', '차량용품']]],
      ['long', function (h) { return h.n('out-ev-breakeven') > 10 || h.t('out-ev-verdict').indexOf('없음') >= 0; }, '10년 넘으면 중고차 시세·유지비부터', [['차량용품', '차량용품'], ['중고차 시세표', '중고차 시세표']]]
    ] },
    "crypto-tax": { d: 'mid', a: [
      ['pre', function (h) { return h.t('out-ct-verdict').indexOf('과세 없음') >= 0; }, '2029년 시행 전, 거래 기록부터 남겨두기', [['거래 기록장', '거래 기록장'], ['문서 정리 파일', '문서 정리 파일']]],
      ['loss', function (h) { return h.t('out-ct-verdict').indexOf('결손금') >= 0; }, '손실 난 해에도 신고해야 3년 이월공제', [['절세 입문서', '절세 입문서'], ['증빙 서류 정리 파일', '증빙 서류 정리 파일']]],
      ['tax', function (h) { return h.n('out-ct-total') >= 10000000; }, '세금 1,000만 넘으면 이월결손금·시가 의제부터', [['절세 입문서', '절세 입문서'], ['주식 세금 입문서', '주식 세금 입문서']]]
    ] },
    "unemployment-benefit": { d: 'low', a: [
      ['base', function (h) { return h.t('out-ub-verdict').indexOf('60%') >= 0; }, '평균임금 60% 적용이면 월급명세서·이직확인서부터', [['문서 정리 파일', '문서 정리 파일'], ['2027 가계부', '2027 가계부']]],
      ['cap', function (h) { return h.t('out-ub-verdict').indexOf('상한') >= 0; }, '상한액이면 재취업 준비 서류·기록부터', [['재취업 준비서', '재취업 준비서'], ['문서 정리 파일', '문서 정리 파일']]]
    ] },
    "holiday-pay": { d: 'mid', a: [
      ['small', function (h) { return h.v('hp-size') === 'small'; }, '5인 미만이면 근로계약·취업규칙부터 확인', [['근로기준법 입문서', '근로기준법 입문서'], ['2027 가계부', '2027 가계부']]],
      ['over', function (h) { return h.n('hp-hours') > 8; }, '8시간 넘는 공휴일 근무는 초과 가산 200%까지', [['초과근무 간식', '초과근무 간식'], ['보온 도시락', '보온 도시락']]]
    ] }
  };

  var H = { n: num, t: txt, c: chk, v: val };

  function pageId() {
    var m = /([a-z0-9-]+)\.html$/.exec((global.location && global.location.pathname) || '');
    return m ? m[1] : '';
  }

  function tierFor(page, rule) {
    var alts = rule.a || [];
    for (var i = 0; i < alts.length; i++) {
      var hit = false;
      try { hit = alts[i][1](H) === true; } catch (e) { hit = false; }
      if (hit) return alts[i];
    }
    return null;
  }

  function hrefFor(page, keyword, key) {
    return BASE + encodeURIComponent(keyword) + '&subId=rc-' + page + '-' + key;
  }

  function pickNode() {
    if (!document || !document.querySelector) return null;
    return document.querySelector('.result-pick');
  }

  function apply() {
    var page = pageId();
    var rule = RULES[page];
    var box = pickNode();
    if (!rule || !box) return null;
    var lead = box.querySelector ? box.querySelector('.result-pick__lead') : null;
    var links = box.querySelectorAll ? box.querySelectorAll('.result-pick__link') : [];
    if (!lead || !links || links.length < 2) return null;

    if (!box._recoBase) {
      box._recoBase = {
        lead: lead.textContent,
        labels: [links[0].textContent, links[1].textContent],
        hrefs: [links[0].getAttribute('href') || '', links[1].getAttribute('href') || '']
      };
    }
    var base = box._recoBase;
    var alt = tierFor(page, rule);
    var key = alt ? alt[0] : rule.d;
    var labels = alt ? [alt[3][0][0], alt[3][1][0]] : base.labels;
    var keywords = alt ? [alt[3][0][1], alt[3][1][1]] : null;

    lead.textContent = alt ? alt[2] : base.lead;
    for (var i = 0; i < 2; i++) {
      var a = links[i];
      a.textContent = labels[i];
      a.setAttribute('href', alt ? hrefFor(page, keywords[i], key) : base.hrefs[i]);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', REL);
    }
    box.setAttribute('data-tier', key);
    return key;
  }

  global.MoneyReco = {
    rules: RULES,
    apply: apply,
    tier: function (page) { var r = RULES[page]; if (!r) return ''; var a = tierFor(page, r); return a ? a[0] : r.d; },
    keywords: function (page) { var r = RULES[page]; if (!r) return []; var a = tierFor(page, r); return a ? a[3] : []; }
  };

  var PAGE = pageId();
  if (PAGE && RULES[PAGE]) {
    if (document.readyState === 'complete') {
      apply();
    } else {
      document.addEventListener('DOMContentLoaded', apply);
    }
    var t = null;
    function later() { if (t) clearTimeout(t); t = setTimeout(apply, 0); }
    document.addEventListener('input', later, true);
    document.addEventListener('change', later, true);
    document.addEventListener('click', later, false);
    if (global.addEventListener) global.addEventListener('load', apply);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
