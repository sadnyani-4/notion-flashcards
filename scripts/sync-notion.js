const fs = require("fs");
const path = require("path");

// Load .env locally if dotenv is installed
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

  const cards = pages
    .map((page) => {
      const props = page.properties || {};
      return {
        id: page.id,
        question: getTitle(props.Question),
        answer: getRichText(props.Answer),
        course: getSelect(props.Course) || "General",
        lecture: getRichText(props.Lecture),
        status: getSelect(props.Status) || "New",
        created: page.created_time || (props.Created && props.Created.created_time) || "",
      };
    })
    .filter((card) => card.question.length > 0);

  const outputPath = path.join(__dirname, "..", "frontend", "public", "cards.json");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(cards, null, 2), "utf8");

  console.log(`Synced ${cards.length} flashcards to ${outputPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});