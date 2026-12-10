# ✅ Daily Routine — iPhone 습관 트래커 · 가계부 PWA

<p align="center">
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=flat&logo=html5&logoColor=white"/>
  <img src="https://img.shields.io/badge/CSS3-1572B6?style=flat&logo=css3&logoColor=white"/>
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=flat&logo=javascript&logoColor=black"/>
  <img src="https://img.shields.io/badge/PWA-5A0FC8?style=flat&logo=pwa&logoColor=white"/>
  <img src="https://img.shields.io/badge/IndexedDB-FF6F00?style=flat"/>
  <img src="https://img.shields.io/badge/GitHub%20Pages-222222?style=flat&logo=githubpages&logoColor=white"/>
</p>

<p align="center">
  빌드 도구 없이 HTML · CSS · JavaScript로 만든 iPhone 홈 화면용 습관 트래커 · 가계부 PWA<br/>
  시간대별 습관 체크 · 연속 일수 · 스프레드시트형 월간 대시보드 · 기분/의욕 기록 · 지출 관리 · 오프라인 사용을 제공합니다.
</p>

<p align="center">
  🔗 <b><a href="https://2002109seo.github.io/daily-routine/">https://2002109seo.github.io/daily-routine/</a></b>
</p>

---

## 📌 프로젝트 개요

매일의 루틴을 iPhone에서 바로 체크하고, 한 달 동안의 달성 현황을 스프레드시트처럼 한눈에 볼 수 있는 습관 트래커입니다. v1.2에서는 하루 지출을 기록하고 주간 · 월간으로 분석하는 **가계부** 탭을 추가했습니다.

개발 PC는 Windows, 사용 기기는 iPhone이라 네이티브 앱(Swift, Mac 필요) 대신 **PWA(Progressive Web App)**로 만들었습니다. Safari에서 홈 화면에 추가하면 앱처럼 실행되고, Service Worker 캐시로 오프라인에서도 동작합니다. 기록은 서버 없이 기기 안의 IndexedDB에 저장하며, JSON 백업 내보내기 · 가져오기를 지원합니다.

**개인 프로젝트**로 기획부터 배포(GitHub Pages)까지 진행했으며, 구현은 AI 코딩 도구와 함께 했습니다.

---

## 🤖 AI 활용 개발

이 프로젝트는 AI 코딩 도구(Claude Code)와 함께 개발했습니다.

| 구분 | 내용 |
|------|------|
| **직접 한 일** | 요구사항과 기능 기획, 기술 선택(iPhone + Windows 환경에서 네이티브 앱 대신 PWA), 참고 디자인(스프레드시트형 대시보드) 선정과 화면 방향 결정, iPhone 실사용 테스트와 수정 요청, GitHub Pages 배포 |
| **AI와 함께 한 일** | HTML · CSS · JavaScript 구현, IndexedDB 저장 구조, 가계부 통계 계산, PWA 오프라인 처리(Service Worker) |

---

## ⚙️ 주요 기능

### 오늘

| 기능 | 설명 |
|------|------|
| **시간대별 체크** | 아침 · 낮 · 저녁 · 언제든 시간대별로 오늘 할 습관 체크 |
| **달성률** | 오늘 완료한 습관 비율 표시 |
| **🔥 연속 일수** | 습관별 스트릭 계산 (반복 요일이 아닌 날은 건너뛰고, 오늘 아직 안 했어도 어제까지의 연속 유지) |
| **기분 · 의욕** | 오늘의 기분과 의욕을 1~10으로 기록 |

### 트래커 (월간 대시보드)

| 기능 | 설명 |
|------|------|
| **달력 설정** | 연도 · 월 선택 |
| **일별 달성률** | 날짜별 달성률 막대 그래프 |
| **전체 현황** | 목표 · 완료 · 남음 + 도넛 차트 |
| **습관 × 날짜 표** | 주차별로 묶은 체크 표 + 분석(목표 · 실제 · 남음 · 진행률), 기분 · 의욕 행 |
| **컨디션 추이** | 기분 · 의욕 선 그래프 |
| **TOP 10** | 달성률 상위 습관 |
| **반응형 배치** | 넓은 화면(iPad 가로 · PC)은 3단, iPhone은 세로로 쌓이고 표는 가로 스크롤 |

### 가계부 (v1.2)

| 기능 | 설명 |
|------|------|
| **지출 입력** | 금액(자동 쉼표), 카테고리 8개(식비 · 카페 · 교통 · 쇼핑 · 생활 · 문화 · 의료 · 기타), 날짜, 메모 |
| **요약** | 오늘 · 이번 주 · 이번 달 합계, 월 예산을 정하면 남은 금액 표시 |
| **주간 분석** | 월~일 요일별 막대 그래프, 하루 평균, 지난주 대비, 카테고리별 비율 |
| **월간 분석** | 일별 막대 그래프, 주별 합계(누르면 그 주로 이동), 지난달 대비, 카테고리별 비율 |
| **내역 관리** | 기간별 지출 목록, ✕ 버튼으로 삭제 |

### 설정

| 기능 | 설명 |
|------|------|
| **습관 관리** | 습관 추가 · 편집 · 삭제 · 순서 변경, 반복 요일 · 시간대 지정 |
| **백업** | 습관 기록과 가계부 내역 전체를 JSON 파일로 내보내기 · 가져오기 |

---

## 🔄 구조

```
[iPhone Safari] ──홈 화면에 추가──▶ [PWA (standalone 실행)]
                                        │
                ┌───────────────────────┼────────────────────────┐
                ▼                       ▼                        ▼
        [index.html · style.css]   [app.js]                 [sw.js (Service Worker)]
         화면 · iOS 메타 태그        4개 탭 렌더링              앱 파일 캐시 → 오프라인 실행
                                   스트릭 · 지출 통계          VERSION 변경 시 새 버전 반영
                                        │
                                        ▼
                                  [IndexedDB]
                                  습관 · 일별 기록 · 기분/의욕 · 지출
```

> 서버가 없어서 기록은 사용하는 기기 안에만 저장됩니다. 기기 변경이나 iOS 저장 공간 정리에 대비해 **설정 → 백업 내보내기**를 사용합니다.

---

## 📁 프로젝트 구조

```
daily-routine/
├── index.html      # 화면 뼈대, iOS 홈 화면용 메타 태그, 4개 탭 (오늘 · 트래커 · 가계부 · 설정)
├── style.css       # 스프레드시트형 대시보드 디자인, 노치 · 홈 바 여백 처리
├── app.js          # IndexedDB 저장, 스트릭 · 달성률 · 지출 통계 계산, 차트 · 표 렌더링, 백업
├── manifest.json   # PWA 설치 정보 (이름, 아이콘, standalone)
├── sw.js           # Service Worker 오프라인 캐시
├── icons/          # 앱 아이콘 (180 · 192 · 512)
└── .nojekyll       # GitHub Pages 설정
```

---

## 🛠️ 기술 스택

| 분류 | 기술 |
|------|------|
| **프론트엔드** | HTML5, CSS3, JavaScript (Vanilla, 빌드 도구 없음) |
| **PWA** | Web App Manifest, Service Worker (오프라인 캐시) |
| **저장소** | IndexedDB, JSON 백업 파일 |
| **차트** | SVG · CSS 직접 그리기 (외부 라이브러리 없음) |
| **배포** | GitHub Pages (HTTPS) |
| **대상 기기** | iPhone (Safari 홈 화면 설치), iPad, PC 브라우저 |

---

## 📱 iPhone에 설치하기

1. iPhone **Safari**로 https://2002109seo.github.io/daily-routine/ 열기
2. 아래 공유 버튼 → **홈 화면에 추가**
3. 홈 화면의 아이콘으로 실행 (Safari 탭과 저장 공간이 따로라서 설치 후에는 아이콘으로만 사용)
