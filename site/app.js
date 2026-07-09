/* 매일 영어 공부 - 프론트엔드 로직
 *
 * 데이터: data.json (GitHub Actions가 Notion에서 매일 동기화)
 * 학습 기록: localStorage (서버 없이 브라우저에만 저장)
 *
 * 간격 반복(SRS) 모델:
 *   각 단어는 레벨 0~5를 가진다. "알고 있어요"를 누르면 레벨 +1,
 *   "다시 볼래요"를 누르면 레벨 -1 (최소 0).
 *   다음 복습까지의 간격(일): 레벨 0→1, 1→1, 2→3, 3→7, 4→14. 레벨 5 = 졸업.
 */

const TODAY_COUNT = 10; // 오늘의 학습 단어 수
const INTERVALS = [1, 1, 3, 7, 14]; // 레벨별 다음 복습 간격(일)
const MASTER_LEVEL = 5;

const LS_SRS = "em-srs";
const LS_STREAK = "em-streak";
const LS_TODAY = "em-today";

let WORDS = [];
let srs = loadJSON(LS_SRS, {});

// ---------- 유틸 ----------

function loadJSON(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function daysBetween(fromStr, toStr) {
  return Math.round((new Date(toStr) - new Date(fromStr)) / 86400000);
}

// 날짜 문자열을 시드로 쓰는 결정적 셔플: 같은 날에는 항상 같은 순서가 나온다.
function seededShuffle(arr, seedStr) {
  let h = 1779033703;
  for (let i = 0; i < seedStr.length; i++) {
    h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  const rand = () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function levelOf(id) {
  return srs[id]?.l ?? -1; // -1 = 아직 한 번도 학습 안 함
}

function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}

// ---------- SRS ----------

function answer(id, known) {
  const cur = srs[id] ?? { l: 0, d: null };
  const level = known
    ? Math.min((srs[id] ? cur.l : 0) + 1, MASTER_LEVEL)
    : Math.max(cur.l - 1, 0);
  srs[id] = { l: level, d: todayStr() };
  saveJSON(LS_SRS, srs);
}

function dueForReview(word) {
  const rec = srs[word.id];
  if (!rec || rec.l >= MASTER_LEVEL) return false;
  return daysBetween(rec.d, todayStr()) >= INTERVALS[rec.l];
}

// ---------- 오늘의 학습 단어 선정 ----------

function pickTodayWords() {
  const saved = loadJSON(LS_TODAY, null);
  if (saved && saved.date === todayStr()) {
    // 새로고침해도 오늘 세트와 진행 상황 유지
    const byId = new Map(WORDS.map((w) => [w.id, w]));
    const ids = saved.ids.filter((id) => byId.has(id));
    return { words: ids.map((id) => byId.get(id)), doneIds: new Set(saved.doneIds) };
  }

  // 미학습(새 단어) 우선, 부족하면 레벨 낮은 순으로 채운다.
  const notMastered = WORDS.filter((w) => levelOf(w.id) < MASTER_LEVEL);
  const fresh = seededShuffle(notMastered.filter((w) => levelOf(w.id) === -1), todayStr());
  const rest = seededShuffle(notMastered.filter((w) => levelOf(w.id) >= 0), todayStr())
    .sort((a, b) => levelOf(a.id) - levelOf(b.id));
  const picked = [...fresh, ...rest].slice(0, TODAY_COUNT);

  saveJSON(LS_TODAY, { date: todayStr(), ids: picked.map((w) => w.id), doneIds: [] });
  return { words: picked, doneIds: new Set() };
}

function markTodayDone(id) {
  const saved = loadJSON(LS_TODAY, null);
  if (saved && saved.date === todayStr() && !saved.doneIds.includes(id)) {
    saved.doneIds.push(id);
    saveJSON(LS_TODAY, saved);
  }
}

// ---------- 스트릭 ----------

function updateStreakOnComplete() {
  const s = loadJSON(LS_STREAK, { count: 0, last: null });
  const today = todayStr();
  if (s.last === today) return s.count;
  s.count = s.last && daysBetween(s.last, today) === 1 ? s.count + 1 : 1;
  s.last = today;
  saveJSON(LS_STREAK, s);
  return s.count;
}

// ---------- 렌더링 ----------

function renderStats() {
  const streak = loadJSON(LS_STREAK, { count: 0, last: null });
  // 어제 이후 학습이 없으면 스트릭이 끊긴 것으로 표시
  const alive = streak.last && daysBetween(streak.last, todayStr()) <= 1;
  document.getElementById("stat-streak").textContent = `🔥 ${alive ? streak.count : 0}일`;
  document.getElementById("stat-total").textContent = `전체 ${WORDS.length}`;
  const mastered = WORDS.filter((w) => levelOf(w.id) >= MASTER_LEVEL).length;
  document.getElementById("stat-mastered").textContent = `졸업 ${mastered}`;

  const due = WORDS.filter(dueForReview).length;
  const badge = document.getElementById("review-badge");
  badge.hidden = due === 0;
  badge.textContent = due;
}

function chipRowHTML(w) {
  const chips = [];
  if (w.pos) chips.push(`<span class="chip">${escapeHTML(w.pos)}</span>`);
  if (w.difficulty)
    chips.push(`<span class="chip difficulty-${escapeHTML(w.difficulty)}">${escapeHTML(w.difficulty)}</span>`);
  for (const t of w.tags ?? []) chips.push(`<span class="chip tag">${escapeHTML(t)}</span>`);
  return chips.length ? `<div class="chip-row">${chips.join("")}</div>` : "";
}

function cardHTML(w) {
  return `
    <div class="flashcard-wrap">
      <div class="flashcard" id="flashcard">
        <div class="card-face front">
          ${chipRowHTML(w)}
          <p class="card-word">${escapeHTML(w.word)}</p>
          ${w.pronunciation ? `<p class="card-pron">${escapeHTML(w.pronunciation)}</p>` : ""}
          <span class="card-hint">카드를 눌러 뜻 확인</span>
        </div>
        <div class="card-face back">
          <p class="card-meaning">${escapeHTML(w.meaning)}</p>
          ${w.example ? `<p class="card-example">${escapeHTML(w.example)}</p>` : ""}
          ${w.exampleKo ? `<p class="card-example-ko">${escapeHTML(w.exampleKo)}</p>` : ""}
          ${w.memo ? `<div class="card-memo">💡 ${escapeHTML(w.memo)}</div>` : ""}
        </div>
      </div>
    </div>
    <div class="answer-buttons">
      <button class="btn-again" id="btn-again">🤔 다시 볼래요</button>
      <button class="btn-know" id="btn-know">✅ 알고 있어요</button>
    </div>`;
}

/* 플래시카드 세션 (오늘의 학습 / 복습 공용)
 * queue의 단어를 순서대로 보여주고, "다시 볼래요"한 단어는 큐 끝에 다시 넣는다. */
function runSession({ container, progressEl, queue, onEachDone, onComplete, emptyMessage }) {
  const total = new Set(queue.map((w) => w.id)).size;
  const finished = new Set();
  let pending = [...queue];

  function next() {
    progressEl.textContent = total ? `${finished.size} / ${total}` : "";

    if (pending.length === 0) {
      if (total === 0) {
        container.innerHTML = `<div class="empty-note">${emptyMessage}</div>`;
        return;
      }
      onComplete?.();
      container.innerHTML = `
        <div class="done-screen">
          <div class="emoji">🎉</div>
          <h2>오늘 분량 완료!</h2>
          <p>${total}개 단어를 학습했어요. 내일 또 만나요!</p>
        </div>`;
      renderStats();
      return;
    }

    const w = pending[0];
    container.innerHTML = cardHTML(w);

    const card = container.querySelector("#flashcard");
    card.addEventListener("click", () => card.classList.toggle("flipped"));

    container.querySelector("#btn-know").addEventListener("click", () => {
      answer(w.id, true);
      finished.add(w.id);
      pending.shift();
      onEachDone?.(w.id);
      renderStats();
      next();
    });

    container.querySelector("#btn-again").addEventListener("click", () => {
      answer(w.id, false);
      pending.shift();
      pending.push(w); // 같은 세션 안에서 한 번 더 보여준다
      renderStats();
      next();
    });
  }

  next();
}

function renderToday() {
  const { words, doneIds } = pickTodayWords();
  const remaining = words.filter((w) => !doneIds.has(w.id));

  const container = document.getElementById("card-area");
  const progressEl = document.getElementById("today-progress");

  if (words.length > 0 && remaining.length === 0) {
    progressEl.textContent = `${words.length} / ${words.length}`;
    container.innerHTML = `
      <div class="done-screen">
        <div class="emoji">🎉</div>
        <h2>오늘 분량 완료!</h2>
        <p>복습 탭에서 이전 단어들을 다시 확인해보세요.</p>
      </div>`;
    return;
  }

  const finishedCount = words.length - remaining.length;
  runSession({
    container,
    progressEl,
    queue: remaining,
    onEachDone: markTodayDone,
    onComplete: updateStreakOnComplete,
    emptyMessage:
      "학습할 단어가 없어요.<br/>Notion 데이터베이스에 단어를 추가하면 다음 동기화 때 나타납니다.",
  });
  if (finishedCount > 0) {
    progressEl.textContent = `${finishedCount} / ${words.length}`;
  }
}

function renderReview() {
  const due = seededShuffle(WORDS.filter(dueForReview), "review-" + todayStr());
  runSession({
    container: document.getElementById("review-area"),
    progressEl: document.getElementById("review-progress"),
    queue: due,
    emptyMessage: "지금 복습할 단어가 없어요. 👏<br/>단어를 학습하면 1일 → 3일 → 7일 → 14일 간격으로 복습 큐에 올라옵니다.",
  });
}

function levelBadgeHTML(id) {
  const l = levelOf(id);
  if (l < 0) return `<span class="level-dot level-new">신규</span>`;
  if (l >= MASTER_LEVEL) return `<span class="level-dot level-master">졸업</span>`;
  return `<span class="level-dot level-learning">Lv.${l}</span>`;
}

function renderAllList() {
  const q = document.getElementById("search-input").value.trim().toLowerCase();
  const pos = document.getElementById("filter-pos").value;
  const list = document.getElementById("word-list");

  const filtered = WORDS.filter((w) => {
    if (pos && w.pos !== pos) return false;
    if (!q) return true;
    const hay = [w.word, w.meaning, w.example, w.memo, ...(w.tags ?? [])].join(" ").toLowerCase();
    return hay.includes(q);
  });

  if (filtered.length === 0) {
    list.innerHTML = `<div class="empty-note">검색 결과가 없어요.</div>`;
    return;
  }

  list.innerHTML = filtered
    .map(
      (w) => `
    <li class="word-item" data-id="${escapeHTML(w.id)}">
      <div class="row1">
        <span class="w">${escapeHTML(w.word)}</span>
        <span class="m">${escapeHTML(w.meaning)}</span>
        <span class="spacer"></span>
        ${levelBadgeHTML(w.id)}
      </div>
      <div class="word-detail">
        ${w.example ? `<div>${escapeHTML(w.example)}</div>` : ""}
        ${w.exampleKo ? `<div class="ko">${escapeHTML(w.exampleKo)}</div>` : ""}
        ${w.memo ? `<div class="ko">💡 ${escapeHTML(w.memo)}</div>` : ""}
        <div class="ko">등록일: ${escapeHTML(w.createdAt)}</div>
      </div>
    </li>`
    )
    .join("");

  list.querySelectorAll(".word-item").forEach((el) =>
    el.addEventListener("click", () => el.classList.toggle("open"))
  );
}

function setupAllTab() {
  const posSelect = document.getElementById("filter-pos");
  const posList = [...new Set(WORDS.map((w) => w.pos).filter(Boolean))];
  for (const p of posList) {
    const opt = document.createElement("option");
    opt.value = p;
    opt.textContent = p;
    posSelect.appendChild(opt);
  }
  document.getElementById("search-input").addEventListener("input", renderAllList);
  posSelect.addEventListener("change", renderAllList);
  renderAllList();
}

// ---------- 탭 ----------

function setupTabs() {
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("panel-" + btn.dataset.tab).classList.add("active");
      if (btn.dataset.tab === "review") renderReview();
      if (btn.dataset.tab === "all") renderAllList();
    });
  });
}

// ---------- 시작 ----------

async function init() {
  try {
    const res = await fetch("data.json?v=" + todayStr());
    const data = await res.json();
    WORDS = data.words ?? [];
    const updated = data.updatedAt
      ? new Date(data.updatedAt).toLocaleString("ko-KR")
      : "-";
    document.getElementById("updated-at").textContent = `데이터 업데이트: ${updated}`;
  } catch (e) {
    document.getElementById("card-area").innerHTML =
      `<div class="empty-note">data.json을 불러오지 못했어요.<br/>${escapeHTML(e.message)}</div>`;
    return;
  }

  setupTabs();
  renderStats();
  renderToday();
  setupAllTab();
}

init();
