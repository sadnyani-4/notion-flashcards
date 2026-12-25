const fs = require("fs");
const path = require("path");

try {
  require("dotenv").config();
} catch {
  // In GitHub Actions, env vars are injected directly
}

const NOTION_KEY = process.env.NOTION_KEY;
const NOTION_DATABASE_ID = process.env.NOTION_DATABASE_ID;
const NOTION_VERSION = "2022-06-28";

if (!NOTION_KEY || !NOTION_DATABASE_ID) {
  console.error("Missing NOTION_KEY or NOTION_DATABASE_ID environment variables.");
  process.exit(1);
}

const pageTitleCache = new Map();

function getTitle(prop) {
  if (!prop || !Array.isArray(prop.title)) return "";
  return prop.title.map((t) => t.plain_text || "").join("").trim();
}

function getRichText(prop) {
  if (!prop || !Array.isArray(prop.rich_text)) return "";
  return prop.rich_text.map((t) => t.plain_text || "").join("").trim();
}

function getSelect(prop) {
  return prop && prop.select && prop.select.name ? prop.select.name.trim() : "";
}

async function fetchPageTitle(pageId) {
  if (pageTitleCache.has(pageId)) return pageTitleCache.get(pageId);

  try {
    const response = await fetch(`https://api.notion.com/v1/pages/${pageId}`, {
      headers: {
        Authorization: `Bearer ${NOTION_KEY}`,
        "Notion-Version": NOTION_VERSION,
      },
    });

    if (!response.ok) {
      return "";
    }

    const page = await response.json();
    const props = page.properties || {};
    const titleProp = Object.values(props).find((p) => p && p.type === "title");
    const title = titleProp ? getTitle(titleProp) : "";

    pageTitleCache.set(pageId, title);
    return title;
  } catch {
    return "";
  }
}

async function getRichTextWithMentions(prop) {
  if (!prop || !Array.isArray(prop.rich_text)) return "";

  const parts = [];
  for (const seg of prop.rich_text) {
    if (
      seg.type === "mention" &&
      seg.mention?.type === "page" &&
      seg.mention.page?.id
    ) {
      const fetched = await fetchPageTitle(seg.mention.page.id);
      const fallback = seg.plain_text && seg.plain_text !== "Untitled" ? seg.plain_text : "";
      if (fetched || fallback) {
        parts.push(fetched || fallback);
      }
    } else if (seg.plain_text) {
      parts.push(seg.plain_text);
    }
  }

  return parts.join("").trim();
}

async function fetchAllPages() {
  const results = [];
  let cursor = undefined;

  do {
    const body = { page_size: 100 };
    if (cursor) body.start_cursor = cursor;

    const response = await fetch(
      `https://api.notion.com/v1/databases/${NOTION_DATABASE_ID}/query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${NOTION_KEY}`,
          "Notion-Version": NOTION_VERSION,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Notion API error (${response.status}): ${errorText}`);
    }

    const data = await response.json();
    results.push(...data.results);
    cursor = data.has_more ? data.next_cursor : undefined;
  } while (cursor);

  return results;
}

async function main() {
  const pages = await fetchAllPages();
  const cards = [];

  for (const page of pages) {
    const props = page.properties || {};
    const question = getTitle(props.Question);
    if (!question) continue;

    const lecture = await getRichTextWithMentions(props.Lecture);

    cards.push({
      id: page.id,
      question,
      answer: getRichText(props.Answer),
      course: getSelect(props.Course) || "General",
      lecture,
      status: getSelect(props.Status) || "New",
      created: page.created_time || (props.Created && props.Created.created_time) || "",
    });
  }

  const outputPath = path.join(__dirname, "..", "frontend", "public", "cards.json");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(cards, null, 2), "utf8");

  console.log(`Synced ${cards.length} flashcards to ${outputPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});