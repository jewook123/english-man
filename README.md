# 📚 매일 영어 공부 (english-man)

Notion 데이터베이스에 영어 단어/표현을 쌓으면, GitHub Actions가 매일 새벽 자동으로
데이터를 가져와 GitHub Pages 학습 페이지를 갱신합니다.

```
Notion DB  ──(매일 새벽 5시 KST, GitHub Actions)──▶  site/data.json  ──▶  GitHub Pages
```

## 기능

- **오늘의 학습**: 매일 최대 10개 단어를 자동 선정 (새 단어 우선, 날짜 기반이라 매일 다른 세트)
- **플래시카드**: 카드를 눌러 뒤집으며 뜻/예문/메모 확인
- **간격 반복 복습**: "알고 있어요"를 누를 때마다 레벨 상승, 1일 → 3일 → 7일 → 14일 간격으로 복습 큐에 등장. 레벨 5가 되면 졸업 🎓
- **연속 학습일(스트릭)** 및 학습 기록 — 브라우저 localStorage에 저장 (서버 불필요)
- **전체 단어 목록**: 검색, 품사 필터, 학습 상태 확인

## 1. Notion 데이터베이스 만들기

Notion에서 새 데이터베이스(Table)를 만들고 아래 **정확한 이름과 타입**으로 속성을 추가하세요.
(이름이 다르면 동기화 스크립트가 값을 읽지 못합니다 — 바꾸고 싶으면 `scripts/sync-notion.mjs`의 `PROP`도 함께 수정)

| 속성 이름 | Notion 타입 | 필수 | 설명 |
|---|---|---|---|
| `단어` | **제목(Title)** | ✅ | 단어, 숙어, 문장 패턴 |
| `뜻` | 텍스트(Text) | ✅ | 한국어 뜻 |
| `예문` | 텍스트(Text) | 권장 | 영어 예문 |
| `예문 해석` | 텍스트(Text) | 선택 | 예문의 한국어 해석 |
| `발음` | 텍스트(Text) | 선택 | 발음 기호 예: /dɪˈlɪbərət/ |
| `품사` | 선택(Select) | 선택 | 명사, 동사, 형용사, 부사, 숙어, 문장 패턴 등 |
| `난이도` | 선택(Select) | 선택 | `쉬움` / `보통` / `어려움` (이 세 값이면 색상 표시됨) |
| `태그` | 다중 선택(Multi-select) | 선택 | 회화, 시험, 비즈니스 등 자유롭게 |
| `메모` | 텍스트(Text) | 선택 | 콜로케이션, 암기 팁 등 |

> 등록일은 별도 컬럼이 필요 없습니다 — Notion 페이지의 생성 시각을 자동으로 사용합니다.

## 2. Notion Integration 연결

1. https://www.notion.so/my-integrations 에서 **New integration** 생성 → **Internal Integration Secret** 복사
2. 만든 데이터베이스 페이지 우측 상단 `⋯` → **연결(Connections)** → 방금 만든 Integration 추가
3. 데이터베이스 ID 확인: 데이터베이스를 전체 페이지로 열었을 때 URL이
   `https://www.notion.so/워크스페이스/<32자리 ID>?v=...` 형태 — 이 32자리가 ID

## 3. GitHub 설정

1. 저장소 **Settings → Secrets and variables → Actions → New repository secret**:
   - `NOTION_TOKEN`: Integration Secret
   - `NOTION_DATABASE_ID`: 데이터베이스 ID
2. **Settings → Pages → Source**를 **GitHub Actions**로 변경
3. 이 브랜치를 `main`에 머지하면 워크플로우가 자동 실행됩니다

## 동작 방식

- `.github/workflows/sync-and-deploy.yml`: 매일 UTC 20:00(KST 오전 5시)에 실행. Actions 탭에서 **Run workflow**로 수동 갱신도 가능
- `scripts/sync-notion.mjs`: Notion API로 데이터베이스 전체를 읽어 `site/data.json` 생성. Secrets가 없으면 기존 데이터를 그대로 사용 (Notion 연결 전에도 샘플 데이터로 사이트가 동작)
- `site/`: 순수 HTML/CSS/JS 정적 사이트. 빌드 도구 없음

## 로컬에서 미리보기

```bash
cd site && python3 -m http.server 8000
# http://localhost:8000 접속
```

Notion 동기화를 로컬에서 테스트하려면:

```bash
NOTION_TOKEN=secret_xxx NOTION_DATABASE_ID=xxx node scripts/sync-notion.mjs
```
