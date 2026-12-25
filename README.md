# Notion Flashcards (Spaced Repetition)

A lightweight, Notion-inspired flashcard web app with **SM-2 spaced repetition**, automatically synced from a Notion database via **GitHub Actions** and hosted on **GitHub Pages**.

**Live site:** https://sadnyani-4.github.io/notion-flashcards/

## Features

- **Daily Spaced Repetition Queue:** Uses an SM-2-style algorithm (`Again`, `Hard`, `Good`, `Easy`) so opening the app only shows cards due today.
- **Automated Notion Sync:** A GitHub Action pulls cards daily at 6:00 AM UTC (and on every push to `main` or manual run) into a static `cards.json` file.
- **Linked Lecture Support:** Resolves `@`-mentioned/linked Notion pages in the `Lecture` column to their actual page titles.
- **Course Filtering & Stats:** Filter due cards by course and track `Due Today`, `New`, `Learning`, and `Mastered` counts.
- **Owner Unlock (Read-Only Guest Mode):** Visitors can flip and browse cards freely—or play a built-in **Mini Memory Match** game—while the spaced-repetition rating buttons stay locked behind a password hash.
- **Keyboard Shortcuts:**
  - `Space` — Flip card
  - `1` / `2` / `3` / `4` — Rate card (`Again` / `Hard` / `Good` / `Easy`) when unlocked and flipped
  - `ArrowLeft` / `ArrowRight` — Browse previous/next card in guest mode
- **Progress Backups:** Progress is stored locally in `localStorage` with built-in **Export Progress** and **Import Progress** JSON buttons.

## Notion Database Schema

Your Notion database should include these properties:

| Property | Type | Notes |
| --- | --- | --- |
| `Question` | Title | Front of the flashcard |
| `Answer` | Text (`rich_text`) | Back of the flashcard |
| `Course` | Select | Used for badges and the course filter dropdown |
| `Lecture` | Text (`rich_text`) | Plain text or linked Notion page mention |
| `Status` | Select | `New`, `Learning`, or `Mastered` |
| `Created` | Created time | Creation timestamp |

## Setup & Deployment (GitHub Pages)

1. **Create a Notion internal integration** at https://www.notion.so/profile/integrations and copy the secret token.
2. **Connect the integration** to your flashcards database via `•••` -> **Connections** (and to any linked lecture pages/databases so their titles can be fetched).
3. **Add repository secrets** under **Settings -> Secrets and variables -> Actions**:
   - `NOTION_KEY` — Your Notion integration secret
   - `NOTION_DATABASE_ID` — The 32-character ID from your database URL
4. **Enable GitHub Pages** under **Settings -> Pages -> Build and deployment -> Source -> GitHub Actions**.
5. **Run the workflow:** Push to `main` or manually trigger **Sync Notion & Deploy to GitHub Pages** from the **Actions** tab.

## Local Development

```bash
# 1. Sync cards locally (requires NOTION_KEY and NOTION_DATABASE_ID in .env)
node scripts/sync-notion.js

# 2. Run the React frontend
cd frontend
npm install
npm start
```

To build the production bundle manually:

```bash
cd frontend
npm run build
```

## Updating the Owner Unlock Password

The password is stored as a SHA-256 hash (`OWNER_PASSWORD_HASH`) in `frontend/src/App.js`. Generate a new hash with:

```bash
node -e "console.log(require('crypto').createHash('sha256').update('YOUR_PASSWORD').digest('hex'))"
```

Replace `OWNER_PASSWORD_HASH` in `frontend/src/App.js` with the output and push to `main`.

> **Note:** Since GitHub Pages is static, this lock is meant to prevent accidental edits from casual visitors rather than provide backend-grade authentication. Progress is saved per browser in `localStorage`.