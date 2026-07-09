// Notion 데이터베이스를 읽어 site/data.json 으로 변환하는 스크립트.
// GitHub Actions에서 매일 실행되며, 로컬에서도 실행 가능:
//   NOTION_TOKEN=secret_xxx NOTION_DATABASE_ID=xxx node scripts/sync-notion.mjs

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TOKEN = process.env.NOTION_TOKEN;
const DATABASE_ID = process.env.NOTION_DATABASE_ID;
const NOTION_VERSION = "2022-06-28";

// Notion 데이터베이스의 컬럼(속성) 이름. Notion에서 컬럼명을 바꾸면 여기도 맞춰야 함.
const PROP = {
  word: "단어",          // Title
  meaning: "뜻",         // Rich text
  example: "예문",       // Rich text
  exampleKo: "예문 해석", // Rich text
  pronunciation: "발음",  // Rich text
  pos: "품사",           // Select
  difficulty: "난이도",   // Select
  tags: "태그",          // Multi-select
  memo: "메모",          // Rich text
};

const outPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "site",
  "data.json"
);

if (!TOKEN || !DATABASE_ID) {
  console.warn(
    "NOTION_TOKEN 또는 NOTION_DATABASE_ID가 설정되지 않았습니다. " +
      "기존 site/data.json을 그대로 사용합니다."
  );
  process.exit(0);
}

function plainText(richTextArray) {
  return (richTextArray ?? []).map((t) => t.plain_text).join("").trim();
}

function readProp(props, name, type) {
  const p = props[name];
  if (!p) return type === "multi_select" ? [] : "";
  switch (type) {
    case "title":
      return plainText(p.title);
    case "rich_text":
      return plainText(p.rich_text);
    case "select":
      return p.select?.name ?? "";
    case "multi_select":
      return (p.multi_select ?? []).map((s) => s.name);
    default:
      return "";
  }
}

// 컬럼명이 달라도 Title 속성은 반드시 하나 존재하므로, 이름 매칭 실패 시 타입으로 찾는다.
function findTitle(props) {
  const byName = readProp(props, PROP.word, "title");
  if (byName) return byName;
  for (const p of Object.values(props)) {
    if (p.type === "title") return plainText(p.title);
  }
  return "";
}

async function queryAll() {
  const results = [];
  let cursor = undefined;
  do {
    const res = await fetch(
      `https://api.notion.com/v1/databases/${DATABASE_ID}/query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          "Notion-Version": NOTION_VERSION,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          page_size: 100,
          ...(cursor ? { start_cursor: cursor } : {}),
        }),
      }
    );
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Notion API ${res.status}: ${body}`);
    }
    const data = await res.json();
    results.push(...data.results);
    cursor = data.has_more ? data.next_cursor : undefined;
  } while (cursor);
  return results;
}

const pages = await queryAll();

const words = pages
  .map((page) => {
    const props = page.properties;
    return {
      id: page.id,
      word: findTitle(props),
      meaning: readProp(props, PROP.meaning, "rich_text"),
      example: readProp(props, PROP.example, "rich_text"),
      exampleKo: readProp(props, PROP.exampleKo, "rich_text"),
      pronunciation: readProp(props, PROP.pronunciation, "rich_text"),
      pos: readProp(props, PROP.pos, "select"),
      difficulty: readProp(props, PROP.difficulty, "select"),
      tags: readProp(props, PROP.tags, "multi_select"),
      memo: readProp(props, PROP.memo, "rich_text"),
      createdAt: page.created_time.slice(0, 10),
    };
  })
  .filter((w) => w.word); // 제목이 비어 있는 행은 제외

words.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

await writeFile(
  outPath,
  JSON.stringify({ updatedAt: new Date().toISOString(), words }, null, 2)
);

console.log(`동기화 완료: ${words.length}개 항목 → ${outPath}`);
