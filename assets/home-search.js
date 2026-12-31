/* =========================================================
   세후지갑 홈 — 계산기 빠른 검색 · 주제 필터
   ---------------------------------------------------------
   · 실시간 검색: 띄어쓰기 무시 부분일치 + 한글 초성(ㅇㅂㅅㄹ → 연봉 실수령액) + 동의어 키워드
   · 주제 필터 칩 6개: 전체 / 연말·세금 / 급여·노무 / 대출·부동산 / 투자·자산 / 생활·복지
     (각 계산기 카드의 data-cat 값 — 카드 하나가 두 주제에 걸릴 수 있음)
   · 검색·필터 결과가 0건이면 안내 + '검색 초기화' 버튼
   · 외부 요청 없음. 검색어는 브라우저 안에서만 쓰고 어디에도 저장·전송하지 않음
   ========================================================= */
(function (global) {
  'use strict';

  var CATS = {
    tax: '연말·세금',
    pay: '급여·노무',
    loan: '대출·부동산',
    invest: '투자·자산',
    life: '생활·복지'
  };

  /* 검색 동의어·보조 키워드 (제목·설명에 없어도 찾아지게) */
  var KEYWORDS = {
    'dividend.html': '배당 배당금 ISA 절세 ETF 재투자 금융소득 건보료',
    'salary.html': '연봉 월급 실수령 실수령액 4대보험 세금 급여 식대 비과세',
    'salary-raise.html': '연봉 인상 인상률 성과급 이직 협상 급여',
    'freelance.html': '프리랜서 원천징수 3.3 사업소득 견적 종소세',
    'rent.html': '전세 월세 보증금 반전세 관리비 전월세',
    'rent-vs-jeonse.html': '전세 월세 반전세 전환율 보증보험 세액공제',
    'realestate.html': '부동산 취득세 중개보수 복비 등기',
    'severance.html': '퇴직금 퇴직 실업급여 퇴직소득세',
    'retire.html': '퇴직금 퇴직소득세 실업급여 IRP 퇴직',
    'loan.html': '대출 이자 상환 원리금',
    'dsr.html': 'DSR 주담대 대출 한도 스트레스',
    'savings.html': '예금 적금 이자 단리 복리',
    'pension.html': '연금저축 IRP 연말정산 세액공제 노후 연금',
    'national-pension.html': '국민연금 노후 조기 연기 연금',
    'yearend.html': '연말정산 환급 13월의 월급 세금 소득공제',
    'card-deduction.html': '카드 소득공제 신용 체크 체크카드 공제',
    'gift.html': '증여세 상속세 증여 상속 공제',
    'capital.html': '양도소득세 양도세 주택 부동산',
    'income.html': '종합소득세 종소세 N잡 부업 5월',
    'fin-income-tax.html': '금융소득종합과세 금융소득 이자 배당',
    'car.html': '자동차세 자동차 연납 취득세 차',
    'insurance.html': '건강보험료 건보료 피부양자 지역가입자',
    'health-ins-dep.html': '건보료 피부양자 지역가입자 전환',
    'vat.html': '부가가치세 VAT 일반 간이 사업자',
    'eitc.html': '근로장려금 자녀장려금 장려금',
    'housing-loan.html': '정책대출 디딤돌 보금자리 버팀목 신생아 특례 전세대출',
    'subscription-score.html': '청약 주택청약 가점 특별공급 청약저축',
    'real-estate-fee.html': '부동산 중개수수료 복비 취득세 등기비용',
    'four-insurance.html': '4대보험 국민연금 건강보험 고용보험 산재보험 두루누리',
    'jeonse-safety.html': '전세사기 전세 보증보험 HUG 전세보증금',
    'isa-youth.html': 'ISA 청년도약 청년미래 내일저축 만기',
    'refinance.html': '대환대출 갈아타기 대출 손익분기',
    'parental-leave.html': '육아휴직 부모급여 양육 출산 6+6',
    'installment-vs-cash.html': '할부 일시불 리볼빙 카드 이자',
    'pension-tax.html': '연금저축 IRP 세액공제 연금소득세',
    'housing-tax-benefit.html': '양도세 비과세 생애최초 취득세 감면 1주택',
    'car-finance.html': '차량 할부 리스 장기렌트 자동차',
    'sme-tax-reduction.html': '중소기업 취업자 소득세 감면 청년',
    'retirement-pension.html': '퇴직연금 DB DC IRP 퇴직',
    'gift-tax-plan.html': '상속 증여 절세 분할 사전증여',
    'prepayment-fee.html': '중도상환수수료 대출 갈아타기',
    'mortgage-reverse.html': '대출 한도 월 상환액 역산 주담대',
    'overseas-stock-tax.html': '해외주식 양도소득세 주식 손익통산 미국주식',
    'annual-leave-pay.html': '연차수당 연차 휴가 수당',
    'rent-tax-credit.html': '월세 세액공제 환급 전세대출',
    'student-loan.html': '학자금대출 학자금 상환 대출',
    'congrat-money.html': '축의금 부의금 경조사 봉투',
    'median-income.html': '중위소득 복지 지원금 급여 자격',
    'capital-gains-stock.html': '주식 양도소득세 국내주식 증권거래세 대주주',
    'parttime-weekly.html': '알바 아르바이트 주휴수당 최저시급 최저임금',
    'holding-tax.html': '재산세 종부세 종합부동산세 보유세',
    'rental-income-tax.html': '임대소득세 주택임대 월세 소득세',
    'dependent-credit.html': '부양가족 인적공제 자녀 공제 기본공제 양육',
    'hometown-donation.html': '고향사랑기부 고향사랑 기부금 답례품',
    'medical-education-credit.html': '의료비 교육비 세액공제 연말정산 난임 미숙아 산후조리원 안경 학원비 학자금대출 3%',
    'basic-pension.html': '기초연금 노인 연금 소득인정액 선정기준액 부부감액 복지 65세',
    'savings-goal.html': '목돈 목표 적금 목표금액 매달 납입액 역산 단리 월복리 ISA 비과세 분리과세 저축',
    'seollal-allowance.html': '설 세뱃돈 세뱃돈 용돈 명절 설날 증여세 미성년 증여재산공제 2000만 예산',
    'fixed-cost-saving.html': '구독료 구독 고정비 절감 절약 OTT 넷플릭스 유튜브 배달 커피 통신비 복리 적립 최저임금 시간 환산',
    'emergency-fund.html': '비상금 생활비 버팀목 권장 비상금 비상금 계산기 몇 개월 소득 중단 실직 실업 버티기 runway CMA 파킹통장 예금 이자 비과세종합저축 예금자보호',
    'fx-card-fee.html': '해외결제 환전 DCC 원화결제 트래블카드 해외카드 카드 수수료 국제브랜드 해외서비스 해외원화결제 환율 우대 현찰 스프레드 달러 엔화 유로 동 바트 여행 경비',
    'holiday-pay.html': '공휴일 휴일 근로수당 휴일근로수당 가산수당 150 200 대체공휴일 황금연휴 2027 공휴일 5인 미만 월급제 시급제 알바 설날 추석 연휴 수당 연차',
    'electricity-bill.html': '전기요금 전기세 한전 누진 누진제 전기장판 온풍기 전기히터 에어컨 난방비 겨울 슈퍼유저 저압 고압 kWh 가전 소비전력 기후환경요금 연료비조정요금',
    'heating-gas-bill.html': '도시가스 가스비 도시가스요금 가스요금 난방비 보일러 온도 1℃ 7% 절감 열량 MJ 보정계수 평균열량 서울 경기 인천 부산 대구 울산 대전 광주 기본요금 부가세 취사 에너지바우처 요금경감 사회적 배려대상자 겨울',
    'kpass-compare.html': 'K패스 K-패스 케이패스 모두의카드 기후동행카드 기후동행패스 기후동행패스 경기패스 The 경기패스 인천 i패스 인천아이패스 교통비 환급 환급률 정률형 정액형 기준금액 청년 39세 청소년 어르신 다자녀 저소득 따릉이 시차시간 출퇴근 손익분기 월 15회 광역버스 GTX 신분당선 단기권 2027 예산 8720',
    'water-bill.html': '수도요금 상수도 하수도 상하수도 물이용부담금 수도세 아리수 고지서 격월 2개월 기본요금 구경 15mm 13mm 20mm 25mm 32mm 누진 서울 인천 부산 대구 광주 대전 울산 수원 경기 감면 기초생활수급자 다자녀 검침 지침 톤 ㎥',
    'moveout-settlement.html': '이사 퇴거 정산 장기수선충당금 충당금 장충금 반환 돌려받기 아파트 오피스텔 보증금 반환 반환일 임대인 소유자 대납 납부확인서 확인서 관리비 일할 검침 전기 가스 수도 미납 월세 원상복구 수선 금액 손모 특약 지연이자 법정이율 민법 5% 상법 6% 소송촉진법 12% 소멸시효 10년 집합건물 수선적립금 이사갈때',
    'child-benefit.html': '출산 육아 지원금 정부지원금 첫만남이용권 첫만남 부모급여 아동수당 가정양육수당 양육수당 아동기본수당 아이맞이지원금 2027 개편안 200만 300만 100만 50만 20만 30만 1000만 1200만 1500만 타임라인 월별 누적 0세 1세 13세 156개월 95개월 어린이집 유치원 보육료 차액 41만 56000 584000 수도권 비수도권 인구감소 우대 특별 상품권 지역사랑상품권 출산축하금 출산지원금 맞벌이',
    'ev-vs-gas.html': '전기차 전기차유지비 전기차 보조금 보조금 2026 2027 하이브리드 가솔린 유지비 손익분기 자동차세 취득세 감면 충전요금 완속 급속 초급속 휘발유 연비 전비 오피넷 손익분기',
    'crypto-tax.html': '가상자산 가상화폐 코인 비트코인 이더리움 세금 양도소득세 양도세 2029 2027 250만 공제 22% 분리과세 손익통산 결손금 이월결손금 3년 의제취득가액 시가 50% 필요경비 업비트 빗썸 거래소 신고 5월 비과세',
    'unemployment-benefit.html': '실업급여 구직급여 실업수당 퇴사 이직 해고 권고사직 자진퇴사 180일 120일 150일 270일 소정급여일수 하한 68480 상한 70568 상한액 하한액 최저임금 10700 2027 평균임금 월급 60% 고용보험 고용센터 수급자격 이직확인서 대기기간',
  };

  /* ---------- 한글 초성 ---------- */
  var CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

  function choseong(s) {
    var out = '';
    var str = String(s == null ? '' : s).toLowerCase();
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xac00 && c <= 0xd7a3) out += CHO[Math.floor((c - 0xac00) / 588)];
      else if (c >= 0x3131 && c <= 0x314e) out += str.charAt(i);
      else if (c === 32 || c === 9 || c === 10 || c === 13) continue;
      else out += str.charAt(i);
    }
    return out;
  }

  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[\s\u00a0]+/g, '');
  }

  function isJamo(s) { return /^[ㄱ-ㅎ]+$/.test(s); }

  function tokensOf(query) {
    var q = String(query == null ? '' : query).toLowerCase().replace(/[\u00a0]+/g, ' ').trim();
    if (!q) return [];
    var parts = q.split(/\s+/);
    var out = [];
    for (var i = 0; i < parts.length; i++) if (parts[i]) out.push(parts[i]);
    return out;
  }

  /** entry = {hay, cho} — 모든 토큰이 부분일치 또는 초성일치해야 통과 */
  function matches(query, entry) {
    if (!entry) return false;
    var toks = tokensOf(query);
    if (!toks.length) return true;
    for (var i = 0; i < toks.length; i++) {
      var t = norm(toks[i]);
      if (!t) continue;
      if (entry.hay.indexOf(t) >= 0) continue;
      if (isJamo(t) && entry.cho.indexOf(t) >= 0) continue;
      return false;
    }
    return true;
  }

  function buildEntry(href, cats, text) {
    var kw = KEYWORDS[href] || '';
    var labels = '';
    for (var i = 0; i < cats.length; i++) if (CATS[cats[i]]) labels += ' ' + CATS[cats[i]];
    var hay = String(text || '') + ' ' + kw + ' ' + labels;
    return { href: href, cats: cats, hay: norm(hay), cho: choseong(hay) };
  }

  function init(d) {
    d = d || global.document;
    if (!d || typeof d.querySelectorAll !== 'function') return null;
    var input = d.getElementById ? d.getElementById('tool-search') : null;
    var grid = d.getElementById ? d.getElementById('tool-grid') : null;
    if (!input || !grid) return null;
    var tools = grid.querySelectorAll ? grid.querySelectorAll('.tool') : [];
    var chips = d.querySelectorAll('.filter__chip');
    var note = d.getElementById('filter-note');
    var emptyBox = d.getElementById('tool-empty');
    var clearBtn = d.getElementById('tool-search-clear');
    var resetBtn = d.getElementById('tool-search-reset');
    if (!tools || !tools.length || !chips || !chips.length) return null;

    var entries = [];
    for (var i = 0; i < tools.length; i++) {
      var tool = tools[i];
      var href = tool.getAttribute('href') || '';
      var catStr = tool.getAttribute('data-cat') || '';
      var cats = catStr.split(/\s+/).filter(function (c) { return !!c; });
      entries.push({ el: tool, entry: buildEntry(href, cats, tool.textContent || '') });
    }
    var total = entries.length;
    var activeCat = 'all';

    function catLabel(cat) { return cat === 'all' ? '전체' : (CATS[cat] || cat); }

    function apply() {
      var q = String(input.value || '').trim();
      var shown = 0;
      for (var n = 0; n < entries.length; n++) {
        var e = entries[n];
        var catOK = activeCat === 'all' || e.entry.cats.indexOf(activeCat) >= 0;
        var qOK = matches(q, e.entry);
        var on = catOK && qOK;
        e.el.hidden = !on;
        if (on) shown++;
      }
      for (var c = 0; c < chips.length; c++) {
        var chip = chips[c];
        var on2 = (chip.getAttribute('data-cat') || 'all') === activeCat;
        if (typeof chip.setAttribute === 'function') chip.setAttribute('aria-pressed', on2 ? 'true' : 'false');
      }
      if (clearBtn) clearBtn.hidden = !q;
      if (emptyBox) emptyBox.hidden = shown > 0;
      if (note) {
        if (shown === 0) {
          note.textContent = '조건에 맞는 계산기를 찾지 못했습니다.';
        } else if (q) {
          note.textContent = '‘' + q + '’ 검색 결과 ' + shown + '개' + (activeCat === 'all' ? '' : ' · ' + catLabel(activeCat));
        } else if (activeCat !== 'all') {
          note.textContent = catLabel(activeCat) + ' 계산기 ' + shown + '개';
        } else {
          note.textContent = '계산기 ' + total + '종을 모두 보여줍니다.';
        }
      }
      return shown;
    }

    function reset() {
      input.value = '';
      activeCat = 'all';
      apply();
      if (typeof input.focus === 'function') { try { input.focus(); } catch (e) { /* 무시 */ } }
    }

    function onInput() { apply(); }
    if (typeof input.addEventListener === 'function') {
      input.addEventListener('input', onInput);
      input.addEventListener('search', onInput);
    }
    if (clearBtn && typeof clearBtn.addEventListener === 'function') {
      clearBtn.addEventListener('click', function () {
        input.value = '';
        apply();
        if (typeof input.focus === 'function') { try { input.focus(); } catch (e) { /* 무시 */ } }
      });
    }
    if (resetBtn && typeof resetBtn.addEventListener === 'function') {
      resetBtn.addEventListener('click', reset);
    }
    for (var k = 0; k < chips.length; k++) {
      (function (chip) {
        if (typeof chip.addEventListener !== 'function') return;
        chip.addEventListener('click', function () {
          activeCat = chip.getAttribute('data-cat') || 'all';
          apply();
        });
      })(chips[k]);
    }

    apply();
    return { apply: apply, reset: reset, state: function () { return { cat: activeCat }; } };
  }

  global.MoneyHomeSearch = {
    CATS: CATS,
    KEYWORDS: KEYWORDS,
    choseong: choseong,
    norm: norm,
    tokensOf: tokensOf,
    matches: matches,
    buildEntry: buildEntry,
    init: init
  };

  if (global.document) {
    if (typeof global.document.addEventListener === 'function' && global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', function () { init(global.document); });
    } else if (typeof global.document.querySelectorAll === 'function') {
      init(global.document);
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
