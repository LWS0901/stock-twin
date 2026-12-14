# 내 종목은 누구와 같이 움직일까

종목을 입력하면 국내·미국 주요 종목 중 최근 가장 비슷하게 움직인 종목을 찾고, 같은 금액을 다른 종목에 투자했을 때의 결과를 비교하는 웹 기반 주가 데이터 분석 프로젝트.

**Demo** · `https://<github-id>.github.io/stock-analysis/`

> 데이터 분석 학습용 프로젝트이며 투자 권유가 아니다.

## 주요 기능

- **유사 종목 탐색**: 시장 영향을 제거한 잔차 수익률의 상관계수로 유사도를 계산하고 순위를 매긴다. 비교 기간(20~250거래일)과 계산 방식은 화면에서 바꿀 수 있다.
- **임의 종목 조회**: 미리 수집한 약 270개 종목 외의 종목도 종목코드(KRX 6자리, 미국 티커)로 조회한다. Cloudflare Worker가 시세를 프록시한다.
- **What-if 비교**: 매수일·금액을 입력하면 같은 금액을 다른 종목, 코스피, S&P 500에 투자했을 때의 현재 평가금액을 원화 기준으로 비교한다.
- **시장 지도**: 수익률 패턴만으로 군집화한 코스피 종목 지도(K-means + t-SNE)에서 선택 종목의 위치를 보여준다.
- **이상 거래 탐지**: Isolation Forest로 가격·거래량이 평소와 다르게 움직인 거래일을 찾는다 (프로젝트 노트).
- **자동 업데이트**: GitHub Actions가 매주 시세를 다시 수집해 커밋한다.

## 분석 방법

### 유사도

종목 *i* 의 일간 수익률 *r<sub>i</sub>* 를 시장 수익률 *m* (국내: 코스피, 미국: S&P 500)에 회귀해 잔차를 구한다.

```
r_i = α_i + β_i · m + ε_i
similarity(i, j) = corr(ε_i, ε_j)    # 최근 W거래일
```

시장 전체가 함께 움직인 날의 영향을 제거해, 두 종목 고유의 움직임이 얼마나 같은지를 본다.
한국과 미국은 장 마감 시각이 달라 한국 거래일 *t* 에는 미국 *t − 1* 종가를 대응시킨다.

### 군집화

- 거리: `d = sqrt((1 − ρ) / 2)`, 평균 연결법 계층적 군집화
- 날짜별로 표준화한 수익률 행렬을 PCA(10차원)로 축소한 뒤 K-means
- 실제 업종 분류와 조정 랜드 지수(ARI)로 비교해 검증

### 이상 거래 탐지

일간 수익률, 코스피 대비 초과수익률, 거래량 비율(직전 20일 평균 대비, log), 장중 변동폭, 시가 갭을 특징으로 Isolation Forest(contamination 2%)를 학습한다.

## 구조

```mermaid
flowchart LR
  A[FinanceDataReader] --> B[notebooks/*.ipynb]
  B -->|docs/data/*.js| C[GitHub Pages<br/>docs/]
  D[GitHub Actions<br/>매주 토요일] --> B
  E[브라우저] --> C
  E -->|목록에 없는 종목| F[Cloudflare Worker]
  F --> G[Naver / Yahoo / Stooq]
```

```
.
├── docs/                      # GitHub Pages 루트
│   ├── index.html
│   ├── assets/css/style.css
│   ├── assets/js/
│   │   ├── config.js          # 배포 설정 (Worker 주소)
│   │   ├── app.js             # 공통 초기화
│   │   ├── stock-select.js    # 종목 검색·조회·URL 상태
│   │   ├── reveal.js          # 유사 종목 애니메이션 (SVG)
│   │   ├── compare.js         # 상세 비교
│   │   ├── what-if.js         # What-if 비교
│   │   ├── market.js          # 시장 지도·프로젝트 노트
│   │   └── summary.js         # 요약 카드·지도 강조
│   └── data/                  # 노트북이 생성하는 데이터 (anomaly, cluster, universe)
├── notebooks/
│   ├── 01_anomaly_detection.ipynb
│   ├── 02_stock_clustering.ipynb
│   └── 03_similarity_universe.ipynb
├── scripts/run_notebooks.py   # 노트북 일괄 실행 (로컬·CI 공용)
├── worker/                    # Cloudflare Worker (시세 프록시)
│   ├── src/index.js
│   ├── test/index.test.mjs
│   └── wrangler.toml
├── cache/                     # 종목 목록 캐시 (CI에서 목록 조회 실패 시 사용)
└── .github/workflows/update-data.yml
```

## 실행

```bash
pip install -r requirements.txt
python scripts/run_notebooks.py            # docs/data 갱신
python -m http.server -d docs 8000         # http://localhost:8000
```

노트북을 하나씩 열어 실행해도 된다. 각 노트북은 `notebooks/`를 작업 디렉터리로 가정한다.

## 배포

### GitHub Pages

Settings → Pages → Source: `Deploy from a branch`, Branch: `main` / `/docs`

### Cloudflare Worker (선택)

목록에 없는 종목 조회에 필요하다. 없으면 `docs/data/universe.js`에 포함된 종목만 조회된다.

```bash
cd worker
npm install
npm test
npx wrangler deploy
```

`wrangler.toml`의 `ALLOWED_ORIGIN`을 Pages 주소로 바꾸고, 배포된 Worker 주소를 `docs/assets/js/config.js`의 `priceApi`에 넣는다.

### 주간 데이터 업데이트

`.github/workflows/update-data.yml`이 매주 토요일 08:17(KST)에 노트북을 실행하고 `docs/data`, `cache`의 변경분을 커밋한다.
Settings → Actions → General → Workflow permissions를 `Read and write`로 설정해야 한다. Actions 탭에서 수동 실행(`workflow_dispatch`)도 가능하다.

## 데이터

| 구분 | 출처 | 범위 |
|---|---|---|
| 국내 시세·종목 목록 | FinanceDataReader (KRX, Naver) | 시가총액 상위 약 200종목 + 관심 종목, 약 3년 |
| 미국 시세 | FinanceDataReader | S&P 500 시가총액 상위 60종목 + 관심 종목, SPY, USD/KRW |
| 미국 시가총액 | 나스닥 스크리너 API | 매주 S&P 500 상위 종목 선정용 (실패 시 `cache/` 사용) |
| 실시간 조회 | Naver 차트, Yahoo Finance, Stooq (Worker 경유) | 요청 종목 |

## 한계

- 유사도는 과거에 함께 움직인 정도이며 이후에도 유지된다는 보장은 없다.
- What-if 비교는 종가 기준이며 수수료·세금·배당을 반영하지 않는다.
- 이상 거래일은 contamination 비율에 따라 달라진다.
- Worker가 사용하는 차트 엔드포인트는 공식 API가 아니어서 응답 형식이 바뀔 수 있다.
- 군집 기반 포트폴리오는 같은 기간으로 종목을 고르고 평가해 결과가 낙관적일 수 있다.

## 추후 계획

- 기간을 나눠 유사 종목 관계의 지속성 검증 (walk-forward)
- 업종·재무 정보와 결합해 유사성의 원인 설명
