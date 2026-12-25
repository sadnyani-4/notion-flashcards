# Notion SRS: Full-Stack Spaced Repetition Engine 🧠

A professional-grade flashcard application that uses the **Notion API** as a live backend. This tool implements a Spaced Repetition System (SRS) that syncs study metrics (levels, intervals, and review dates) directly to a Notion database in real-time.



## 🚀 Live Demo

## ✨ Features
* **Real-time Sync:** Uses Notion `PATCH` requests to update card metadata (Level, Last Reviewed, Times Studied) instantly.
* **Universal Compatibility:** Support for any Notion database following the required schema.
* **SaaS Architecture:** Stateless backend proxy handling secure API communication.
* **Optimized UI:** Built with React, featuring CSS-3D card flip animations and mobile-responsive design.

## 🛠️ Technical Stack
* **Frontend:** React.js, CSS3 (3D Transforms), LocalStorage for session persistence.
* **Backend:** Node.js, Express.js.
* **API:** Notion SDK / REST API.
* **Deployment:** Railway (CI/CD via GitHub Actions).

## 🏗️ System Design
Unlike simple "read-only" integrations, this project implements a **two-way data flow**:
1. **Fetch:** Querying the database with specific filters to find cards due for review.
2. **Update:** Dynamically calculating the next study state and pushing a `PATCH` update to the Notion Page properties.



---

## 📖 Setup Your Own
1. **Duplicate the Template:** [\[Link to Notion Template\]](https://www.notion.so/30962270a2cc809c9cd7e8383f522e4e?v=30962270a2cc803bbdbd000ce73dd7c4&source=copy_link)
2. **Create Integration:** Head to [Notion My-Integrations](https://www.notion.so/my-integrations) and create an internal integration.
3. **Connect Database:** On your Notion page, go to `...` -> `Connect to` -> [Your Integration Name].
4. **Run Locally:**
   ```bash
   git clone https://github.com/sadnyani-4/notion-cards.git
   npm install
   npm start
