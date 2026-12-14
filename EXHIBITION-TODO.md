# 전시 페이지 — 남은 일 (2026-12-14 갱신)

2026-12-14 집 컴퓨터 인스타(@peaceminusonedotcom)에서 확인해 반영함:
- 파리 2017.1.22 – 1.25, 66 rue de Turenne (공지 BPnVgTfh7O5) · 사진 4
- 서울 2017.6.9 – 6.12 (BVFTvt6B_6u, BVFeBHTBBhH, BVJ1B4_Bytl) · 사진 3
- 마이애미 2017.7.24 – 7.30, ALCHEMIST (BW2b-kJhpYK) · 사진 1
- 오사카 2017.8.19 – 8.23 (WWD재팬 기사, 매장 사진 BYBA0PEhLvr) · 사진 1
- 홍콩 2017.8 (BYCnSNlh1Bg 영상 첫 화면) · 정확한 날짜·장소 못 찾음
- 제주 2018.3.30 – 4.22, 제주신화월드 AC.III.T (Bg5REJTn1SJ) · 사진 2

## 남은 것
- 홍콩 팝업 정확한 날짜 · 장소
- 콜레트 반팔 후드 (운영자가 있다고 함)

---
(이전 기록)
# 전시 페이지 — 집 컴퓨터에서 이어서 할 일 (2026-12-11, 브랜치 exhibition-solo)

운영자 결정: **피마원이 직접 연 단독 전시 · 단독 팝업스토어만** 다룬다. 협업 팝업(보그 2017.10, 모남희 2024, CU 하이볼 2025, 토이스토리 2026, 조앤프렌즈 2026), 입점 매장(콜레트·도버·조이스), 파티(+82), 남의 전시(리바이스·주피터·나이키 KFA)는 뺐다.

`data/exhibitions.json`에 5건이 있고 전부 사진이 없다. 2015 서울시립미술관 Beyond the Stage는 운영자 지시로 뺐다. 설명(note)은 비워 둔다(운영자: 부연설명 빼기).
**사진이 없는 항목은 페이지에 안 나온다**(exhibition.astro가 걸러냄). 그래서 이 브랜치는 사진을 채운 뒤 main에 합쳐야 한다.

## 인스타(@peaceminusonedotcom)에서 찾을 것 — 회사 컴퓨터에서는 크롬·인스타 금지라 집에서
| id | 언제 게시물을 볼지 | 찾을 사진 |
|---|---|---|
| 2017-paris-exhibition | 2017.1 (파리 패션위크, 1월 한 달에 게시물 103개) | 갤러리 프랑크 엘바즈 전시 현장 — 파티(르 퐁퐁) 사진 말고 전시장 |
| 2017-seoul-popup | 2017.6.1 – 6.20 | 서울 심야 팝업 현장 · 입장권 · '장끼' 계산서 |
| 2017-miami-alchemist | 2017.7.20 – 8.5 | 알케미스트 매장 · 12피트 클립 조형물 |
| 2017-osaka-hongkong | 2017.8 – 9 | 오사카 · 홍콩 팝업 매대(데이지·클립·티포트·젓가락). **정확한 날짜 · 장소도 확인해서 dateLabel/location 고치기** |
| 2018-jeju-popup | 2018.3 – 4 | 제주 팝업 현장 · 한정 반팔. **끝난 날짜 · 장소 확인** |

- **콜레트 반팔 후드** — 운영자가 있다고 함. 웹에선 못 찾음(긴팔 화이트 후디만 있어 복원함). 2016 콜레트 입점 무렵 게시물에서 찾아 제품으로 추가

혹시 위에 없는 **단독** 팝업 · 전시가 인스타에 더 있으면 추가한다(운영자는 "주요 도시 몇 곳"이라고 함).

## 넣는 방법
1. 사진을 `public/assets/exhibitions/{id의 연도}_{슬러그}_01.jpg …`로 저장 (예: `2017_seoul-popup_01.jpg`)
2. `data/exhibitions.json` 해당 항목 `images`에 `assets/exhibitions/파일명` 추가, 필요하면 `captions`에 `{"파일명": "한 줄 설명"}`
3. `npm run prep:exh` → 여백 정리 + 크기 기록
4. `npm run build` 경고 없는지 확인 → main에 합치기 → 배포(Actions)

## 같이 할 것
- 빠진 신상 4개(닥터마틴 시아노 블랙, 긴팔 티 #3 블랙, 코튼 티 #5 블랙, 5패널 볼캡 #6 블랙) — 공식몰 사진 22장은 회사 컴퓨터 임시 폴더에 받아 둠(집에서는 공식몰 상품 페이지에서 다시 받으면 됨)
- 주소를 Vercel 새 주소로 옮기기(운영자 선택) — astro.config.mjs의 site/base 변경 + Vercel에서 저장소 가져오기
- 다 되면 공유 사이트 맨 아래 아카이브 링크 다시 달기(companion-entry-share f636f44 참고)

## 제품 이름 확인 (2026-12-11 추가) — 인스타 원 게시물 보고 공식 이름으로
예전 세션이 사진만 보고 이름을 지어 붙인 항목. 판매품이 아니면(이름 없는 연출 사진 등) 삭제한다 — 예: FOLDING STOOL BLACK(2019.4.24)은 판매품 아니라 삭제함.
운영자 확인 끝: TIE-DYE T-SHIRT #1(블랙)·#2, 2023.8.3 → T-SHIRT
- 2019.5.10 반다나 셔츠 블랙 — 라벨에 MIYAGIHIDETAKA, 협업 표시함. 공식 이름(#1 BLACK?) 확인 필요(2020.9.18 NAVY #1과 다른 색)
- 2017.12.20 LOGO BALL CAP BLACK / BLUE — 콜레트 마지막 날(PMO💙COLETTE 2017.12.19 게시물 Bc6I4lgndjL) 무렵
- 2017.8.9 CLEAR PVC BACKPACK · 2017.8.8 DAISY PHONE CASE SET · 2017.8.5 GOLD CHAIN NECKLACE (DSM)
- 2017.1.19 KNIT BEANIE BLACK · 2017.1.18 OVERSIZED T-SHIRT WHITE · 날짜 없음 BLACK HOODIE
- 2016.12.21 EARPHONES BLACK / BLACK GOLD · NECKBAND EARPHONES · 2016.12.7 TOTE BAG BLACK · 2016.11.8 PEACE PENDANT NECKLACE
- 콜레트 반팔 후드 — 운영자가 있다고 함, 아직 못 찾음
