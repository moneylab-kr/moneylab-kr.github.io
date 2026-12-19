# 머니랩 계산기 (money-calc-site)

연봉 실수령액·배당·절세·전월세·부동산 취득세·중개보수·양도소득세·증여세·상속세·종합소득세(N잡)·퇴직금·퇴직소득세·실업급여·국민연금 조기·연기·부가가치세·근로장려금·자녀장려금·대출·DSR·예적금·연금저축·IRP와 연말정산을 다루는 **정적 금융 계산기 20종** 사이트입니다. 빌드 도구 없이 HTML·CSS·바닐라 JS만으로 동작하므로 어떤 정적 호스팅에도 그대로 올릴 수 있습니다.

| 파일 | 역할 |
| --- | --- |
| `index.html` | 허브(홈). 계산기 20종 소개 · 상황별 빠른 필터 |
| `dividend.html` | 배당금·월배당 ETF 복리 & ISA 절세 계산기 (목표 배당금 역산·결과 이미지 저장·배당률/수익률·배당락일·금융소득 기준선 포함) |
| `salary.html` | 연봉 실수령액 (4대 보험·근로소득세·지방소득세, 부양가족·자녀 수 반영) |
| `freelance.html` | 프리랜서 3.3% 원천징수 & 견적 역산 + 연간 종소세 정산 |
| `income.html` | 종합소득세(N잡·부업 5월 정산) — 근로+사업(3.3%)+기타(필요경비 60%)+금융소득 합산, 업종별 단순경비율(2025년 귀속 고시)과 인적용역 4,000만 원 초과분 초과율, 기타소득금액 300만 원·금융소득 2,000만 원 기준과 제62조 비교과세, 인적공제 150만 원·4대 보험료, 근로소득세액공제 안분·자녀세액공제·표준세액공제(13만·7만), 기본세율 6~45%, 지방소득세 10%, 환급·추가납부 |
| `car.html` | 자동차세 연납·취득세 — 배기량별 비영업용 승용차 세율(80·140·200원/cc), 지방교육세 30%, 차령 경감(3년차 5%~12년차 50%), 전기차 연 10만 원 정액, 2026년 시행 연납 공제(1월 334/365×5%≈4.58%·3월 3.77%·6월 2.5%·9월 1.25%), 차량 취득세(부가세 제외 7%·경차 4%·승합·화물 5%·영업용 4%, 지방교육세 없음), 경차 75만·전기차 140만(2026.12.31까지)·수소차 140만·다자녀 140만/70만 원 감면, 서울·경기 공채 매입·할인 참고 |
| `insurance.html` | 건강보험료 피부양자·임의계속가입 — 합산소득 2,000만 원·사업소득 500만 원(사업자등록 시 0원)·주택임대 제외·재산세 과표 5.4억/9억 원·형제자매 1.8억 원 판정, 지역가입자(2026년 7.19%·장기요양 0.9448%·재산 60등급 점수×211.5원·재산 1억 공제·전월세 평가·월 20,160~4,591,740원·자동차 폐지), 임의계속가입(최근 12개월 평균 보수월액×7.19%×50%+보수 외 소득 초과분, 최대 36개월) 비교 |
| `rent.html` | 전세 vs 월세 손익분기점 & 월세 세액공제 비교 |
| `realestate.html` | 부동산 취득세·중개보수 (취득세·지방교육세·농어촌특별세, 표준 1~3%·중과 8%·12%, 생애최초 감면 200만·300만 원, 매매·전월세 상한요율과 한도액, 월세 환산보증금, 부가세 10%·4%, 총 필요 현금) |
| `gift.html` | 증여세·상속세 (증여재산공제 배우자 6억·성인 자녀 5천만·미성년 2천만·직계비속 5천만·기타친족 1천만, 혼인·출산 공제 1억, 10년 합산·기납부세액, 세대생략 할증 30%·40%, 일괄공제 5억 vs 기초 2억+인적공제, 배우자 상속공제 5~30억, 금융재산 상속공제 최대 2억, 누진세율 10~50%, 신고세액공제 3%) |
| `capital.html` | 양도소득세 (1세대 1주택 비과세 12억 원·2년 보유·조정대상지역 거주 2년, 고가주택 안분 (양도차액 × (양도가액−12억)÷양도가액), 장기보유특별공제 표2 최대 80%·표1 최대 30%, 다주택 중과 2026.5.10. 이후 +20%p·+30%p·장특공제 배제, 단기양도 주택·입주권 70%·60%·분양권 60%·토지건물 50%·40%, 기본세율 6~45% 8단계 누진공제, 기본공제 250만, 지방소득세 10%, 세후 양도차익) |
| `severance.html` | 퇴직금 실수령액(퇴직소득세) & 실업급여(구직급여) 예상 수령액·수급기간 (2026년 기준) |
| `retire.html` | 퇴직금·퇴직소득세 & 실업급여 — 3개월 임금 직접 / 연봉 간편(÷4) 입력, 근속연수공제·환산급여공제·기본세율 6~45%·지방소득세 10%, IRP 과세이연(연금수령 1~10년차 이연퇴직소득세 70%) 절세액 비교, 이직 사유별 수급 판정, 이직 전 3개월 임금÷3개월 일수 기초일액(상한 113,500원)×60%, 2026년 상한 68,100원·하한 66,048원(최저임금 10,320원×시간×80%), 소정급여일수 120~270일 표, 월 환산·총액 |
| `national-pension.html` | 국민연금 예상 수령액 & 조기·연기수령 손익분기 — 2026년 A값 3,193,511원·비례상수 1.29(소득대체율 43%)·보험료율 9.5%(사업장 4.75%)·기준소득월액 41만~659만 원, 가입기간 지급률(10년 50%·20년 100%·20년 초과 1년 5% 가산), 조기수령 최대 5년(연 6% 감액·5년 30%) vs 정상(출생연도별 61~65세) vs 연기 최대 5년(연 7.2% 증액·5년 36%), 11가지 시기 월액·누적 수령액(75·80·85·90·95·100세)·손익분기 나이 비교표, SVG 누적 곡선 차트 |
| `vat.html` | 부가가치세(일반과세자 vs 간이과세자) — 일반 매출세액 10% − 매입세액 10% − 신용카드·현금영수증 세액공제 1.3%(2026년까지, 연 1,000만 원 한도), 매입세액 초과 시 환급, 간이과세(직전 연도 공급대가 1억 400만 원 미만) 공급대가 × 업종별 부가가치율 15~40% × 10% − 매입 공급대가 × 0.5%, 공급대가 4,800만 원 미만 납부의무 면제, 공급가액/부가세 포함 금액 분리(÷1.1), 간이 vs 일반 비교 카드, 1월 25일(2기 확정)·7월 25일(1기 확정) 신고 일정 |
| `eitc.html` | 근로장려금·자녀장려금 모의계산기(2026년 신청·2025년 귀속) — 단독 2,200만·홑벌이 3,200만·맞벌이 4,400만 원 미만(최대 165·285·330만 원), 점증·평탄·점감 구간 산정식, 자녀장려금 7,000만 원 미만·자녀 1인당 100~50만 원, 재산 2.4억 원 미만(1.7억~2.4억 원 50% 감액), 기한 후 신청 95%, 최소 지급 규칙, 소득 곡선 차트·구간별 비교표, 반기·정기 신청 일정 |
| `loan.html` | 대출 이자·상환 방식 비교 (원리금균등·원금균등·만기일시 3종 동시 비교, 연도별 잔액 추이·초기 12개월 스케줄) |
| `dsr.html` | 주담대 DSR·스트레스 DSR 한도 (2026년 하반기 행정지도 기준, 수도권·지방·변동·혼합·주기형·은행 40%·2금융 50%, DSR 비율 게이지, 금리 0.5%p 변동 비교) |
| `savings.html` | 예·적금 이자 (정기예금·정기적금, 단리·월복리 동시 비교, 일반과세 15.4%·세금우대 9.5%·비과세·농특세 1.4%, 세후 만기 수령액·실질 연이율·월별/연차별 추이) |
| `pension.html` | 연금저축·IRP 세액공제 & 복리 수령 (총급여 5,500만 원 기준 16.5%·13.2%, 연금저축 600만·합산 900만 원 한도, 은퇴 적립금·월 연금·연금소득세 3.3~5.5%, SVG 추이 그래프, 결과 PNG·공유 링크) + **2026년 귀속 연말정산 핵심 체크**(카드 소득공제·월세 세액공제 탭 계산) |
| `guide.html` | 실전 금융·절세 가이드 (배당세·4대 보험·3.3%·전월세 전환율·퇴직금·실업급여·대출 상환 방식·예적금 이자와 과세·연금저축·IRP와 연말정산·취득세와 중개보수·증여세와 상속세·양도소득세, 각 장에서 계산기로 연결) |
| `about.html` | 사이트 소개·계산 기준·출처 |
| `privacy.html` | 개인정보처리방침 (쿠키·AdSense 안내 포함) |
| `404.html` | 오류 페이지 (noindex) |
| `sitemap.xml`, `robots.txt`, `ads.txt` | 검색엔진·AdSense용 |
| `assets/style.css` | 전체 디자인(라이트/다크, 반응형) |
| `assets/calc-core.js` | **계산 로직 전부** (DOM 비의존, 브라우저·Node 공용) |
| `assets/ui.js` | 숫자 포맷·입력 바인딩·SVG 차트 |
| `assets/dividend.js`, `salary.js`, `freelance.js`, `income.js`, `car.js`, `insurance.js`, `retire.js`, `national-pension.js`, `vat.js`, `eitc.js`, `rent.js`, `realestate.js`, `gift.js`, `capital.js`, `severance.js`, `loan.js`, `dsr.js`, `savings.js`, `pension.js`, `yearend.js` | 각 페이지의 화면 연결 (pension.js는 연말정산 카드·월세 탭 포함) |
| `assets/nav.js` | 상단 '계산기 전체' 드롭다운(<details>) 바깥 클릭·Esc 닫기 |
| `assets/card.js` | 계산 결과를 PNG 요약 카드로 그려 저장 (계산기 공통 레이아웃) |
| `assets/share.js` | 조건이 담긴 공유 링크(쿼리스트링) 복원·복사, 결과 요약 텍스트 복사, 교차 추천 링크에 현재 조건 전달 |
| `tests/calc.test.js` | 계산 로직 단위 테스트 1,479건 (DSR·스트레스 DSR, 취득세·중개보수, 증여세·상속세, 양도소득세, 종합소득세, 자동차세·취득세, 건강보험료 피부양자·임의계속가입, 퇴직금·퇴직소득세·실업급여, 국민연금 조기·연기, 부가가치세, 근로·자녀장려금 포함) |
| `tests/verify_site.py` | HTTP·HTML·링크·id 바인딩·실행·공유 URL 복원·PNG 카드 검증 |
| `tests/share.test.js` | 공유 링크(직렬화·파싱·교차 추천 매핑)·요약 복사 단위 테스트 |
| `tests/dom-stub.js` | 검증용 최소 DOM 스텁 |

---

## 1. 로컬 미리보기

```bash
cd money-calc-site
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000
```

`index.html`을 파일로 바로 열어도 계산은 동작하지만, 상대 경로 확인은 서버로 여는 편이 정확합니다.

## 2. 배포 (정적 호스팅)

**GitHub Pages**
1. 저장소 루트에 파일을 올립니다.
2. Settings → Pages → Branch `main`, 폴더 `/ (root)` 선택.
3. 이 사이트는 `https://moneylab-kr.github.io/` 로 게시되어 있습니다. 다른 계정이라면 `https://<아이디>.github.io/<저장소>/` 형식이 됩니다.

**Cloudflare Pages**
1. 저장소 연결 → Build command 없음, Output directory `money-calc-site`(저장소 루트가 이 폴더라면 `/`).
2. `https://<프로젝트>.pages.dev/`로 게시됩니다.

**Netlify**: 드래그 앤 드롭 배포(Drag & drop your site folder)로 끝납니다. 커스텀 도메인을 붙이면 `https`가 자동 적용됩니다.

## 3. 배포 후 남은 작업 (AdSense)

- [x] **도메인 치환** — 7개 HTML의 `canonical`·`og:url`·JSON-LD, `sitemap.xml`, `robots.txt` → `https://moneylab-kr.github.io`
- [x] **운영자 정보** — `about.html`, `privacy.html`의 운영·문의 항목을 머니랩(MoneyLab)/ksakist4@gmail.com으로 기재 (AdSense 심사에서 확인합니다).
- [x] **AdSense 게시자 ID** — 게시자 ID `ca-pub-2802554156227715`로 모든 페이지 `<head>`에 스크립트 적용(404 제외).
- [ ] **광고 슬롯** — `<!-- AdSense Slot: ... -->` 주석 자리의 `.ad-slot` 박스를 `<ins class="adsbygoogle" ...>`로 바꿉니다. 위치: 홈 배너 / 각 계산기 본문 상단 / 데스크톱 사이드바.
- [x] **ads.txt** — `google.com, pub-2802554156227715, DIRECT, f08c47fec0942fa0` 저장.
- [ ] `robots.txt`의 `Sitemap:` 주소 확인, 배포 후 Search Console·네이버 서치어드바이저에 `sitemap.xml` 제출.
- [x] 모바일에서 계산기 20종을 한 번씩 직접 만져 보기 (입력 → 결과 → 차트).

### AdSense 관점에서 갖춘 것

- 정책 페이지: 개인정보처리방침(쿠키·제3자 광고·맞춤 광고 해제 링크), 사이트 소개(운영 주체·연락처·계산 기준)
- 계산기마다 **충분한 설명 콘텐츠**(계산 기준·가정·해설·FAQ 6~7문항)와 `FAQPage` 구조화 데이터
- 광고가 없어도 레이아웃이 깨지지 않는 자리(빈 상태에서 점선 박스로 표시)
- 회원가입·개인정보 수집 없음 → 개인정보 처리 부담이 적음

> EEA·영국 트래픽이 많다면 Google의 동의 관리 플랫폼(CMP) 연동이 필요합니다. 국내 트래픽만 대상이면 현재 구성으로 충분합니다.

## 4. 계산 로직과 테스트

계산은 전부 `assets/calc-core.js`에 있습니다. 화면(HTML)과 분리되어 있어 숫자만 따로 검증할 수 있습니다.

```bash
# 1) 로직 단위 테스트 (Node.js가 있을 때)
node tests/calc.test.js

# 2) 전체 검증: HTTP 200 · HTML 구조 · 내부 링크 · id 바인딩 · 실제 실행 결과 대조
python3 tests/verify_site.py
```

`verify_site.py`는 quickjs가 있으면 페이지 스크립트를 실제로 실행해 화면 출력값을 독립 계산 결과와 비교합니다.

```bash
pip install quickjs        # 선택(있으면 JS 실행 검증까지 수행)
```

최근 실행 결과: **557개 검사 전부 통과**, 단위 테스트 1,479건·공유 단위 테스트 33건 통과.

### 세율·제도가 바뀌면 고칠 곳

| 항목 | 위치 |
| --- | --- |
| 배당소득세 15.4% · 미국 15%, ISA 비과세 한도·9.9% | `calc-core.js` → `ACCOUNTS` |
| 건보료 1,000만·종합과세 2,000만 기준선 | `calc-core.js` → `DIVIDEND_THRESHOLDS` |
| 배당락일·마지막 매수일 (국내 T+2 / 미국 T+1) | `calc-core.js` → `SETTLEMENT_MARKETS` |
| 원천징수 세율(3% / 2%), 지방소득세 10% | `calc-core.js` → `WITHHOLDING_RATES` |
| 종합소득세 기본세율표 | `calc-core.js` → `INCOME_TAX_BRACKETS` |
| 월세 세액공제율·한도 | `calc-core.js` → `RENT_CREDIT`, `RENT_CREDIT_LIMIT` |
| 실업급여 최저임금·상한액·지급률 | `calc-core.js` → `UNEMPLOYMENT` |
| 퇴직금 지급 대상 일수·퇴직소득세 공제표 | `calc-core.js` → `SEVERANCE_MIN_DAYS`, `serviceDeduction()`, `convertedSalaryDeduction()` |
| 실업급여 2026 상한 68,100·하한 66,048·기초일액 113,500·이직 사유·IRP 과세이연 70% | `calc-core.js` → `RETIRE`, `UNEMPLOYMENT_BANDS`, `UNEMPLOYMENT_REASONS`, `retireSeveranceCalc()`, `retireUnemploymentCalc()` |
| 국민연금 A값 3,193,511·비례상수 1.29·보험료율 9.5%·기준소득월액 41만~659만·조기 6%/연기 7.2%·지급개시연령 | `calc-core.js` → `NATIONAL_PENSION`, `normalPensionAgeOf()`, `pensionPayoutFactor()`, `nationalPensionCalc()` |
| 부가가치세율 10%·간이과세 기준 1억 400만·납부면제 4,800만·업종별 부가가치율 15~40%·매입공제 0.5%·카드 세액공제 1.3%(연 1,000만) | `calc-core.js` → `VAT`, `vatIndustryOf()`, `vatSplit()`, `vatCalc()` |
| 근로장려금 기준금액·최대액·점증/평탄/점감 구간, 자녀장려금 7,000만·1인당 100~50만, 재산 2.4억·1.7억 50%, 기한 후 95%, 최소 지급 | `calc-core.js` → `EITC`, `eitcHouseholdOf()`, `eitcBaseCalc()`, `eitcChildPerChild()`, `eitcDecide()`, `eitcCalc()` |
| 연금저축·IRP 세액공제 한도·공제율, 연금소득세 | `calc-core.js` → `PENSION_LIMITS`, `PENSION_CREDIT`, `PENSION_PAYOUT_TAX` |
| 카드 소득공제 공제율·기본 한도(자녀 수)·추가공제 한도 | `calc-core.js` → `CARD_DEDUCTION` |
| 월세 세액공제 공제율·한도 | `calc-core.js` → `RENT_CREDIT`, `RENT_CREDIT_LIMIT` |
| 취득세율·중과·지방교육세·농특세·생애최초 감면 | `calc-core.js` → `ACQ_TAX`, `ACQ_HOUSES`, `standardAcqRatePct()`, `acquisitionTaxOf()` |
| 중개보수 상한요율·한도액·부가세 | `calc-core.js` → `BROKER_BANDS`, `BROKER_VAT`, `brokerageFeeOf()` |
| 증여재산공제 한도·혼인·출산 공제·세대생략 할증·누진세율·신고세액공제 | `calc-core.js` → `GIFT_TAX`, `GIFT_DEDUCTIONS`, `bracketTaxOf()`, `giftTaxOf()` |
| 상속세 기초·일괄공제·인적공제·배우자 상속공제·금융재산 상속공제·장례비 | `calc-core.js` → `INHERITANCE_TAX`, `inheritanceTaxOf()` |
| 양도소득세 비과세 12억·고가주택 안분·장특공제율·단기·중과 세율·기본세율·기본공제 | `calc-core.js` → `CAPITAL_GAIN`, `CAPITAL_ASSETS`, `capitalBracketTax()`, `capitalShortRatePct()`, `capitalLthdOf()`, `capitalGainTax()` |
| 종합소득세 인적공제·표준세액공제·기타소득 300만·금융소득 2,000만·업종별 단순경비율 | `calc-core.js` → `COMPREHENSIVE`, `BIZ_TYPES`, `bizExpenseOf()`, `salaryOnlySettlement()`, `comprehensiveSettlement()` |
| 자동차세 세율·차령 경감·전기차 정액·연납 공제(이자율 5%) | `calc-core.js` → `CAR_TAX`, `carTaxTierOf()`, `carTaxCalc()` |
| 자동차 취득세율·감면 한도·기한·공채 비율 | `calc-core.js` → `CAR_ACQ`, `carTypeOf()`, `carAcqCalc()` |
| 피부양자 요건·지역가입자 요율·재산 60등급 점수표·임의계속가입 | `calc-core.js` → `INSURANCE`, `PROPERTY_POINTS`, `propertyGradeOf()`, `dependentCheck()`, `regionalPremium()`, `voluntaryContinue()`, `insuranceCompare()` |
| 화면에 적힌 설명 문구 | 각 HTML의 '계산 기준과 가정' 절 |

정책이 바뀌면 **로직 + 안내 문구 + `about.html`의 기준 표**를 함께 고치고, `html`의 `lastmod`(사이트맵)도 갱신하세요.

## 5. 주의

이 사이트의 계산 결과는 입력값과 공개된 세율·제도에 근거한 **참고용 추정치**이며 투자·세무·법률 자문이 아닙니다. 실제 세액은 개인별 공제·감면과 제도 변경에 따라 달라집니다. 세율·한도를 수정할 때는 국세청·법령 원문을 확인하세요.

© 2026 머니랩 계산기
