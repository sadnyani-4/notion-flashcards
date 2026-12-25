import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  loadProgress,
  saveProgress,
  getInitialCardProgress,
  calculateNextReview,
  formatIntervalLabel,
  isDueToday,
} from "./srs";
import "./App.css";

function App() {
  const [cards, setCards] = useState([]);
  const [progressMap, setProgressMap] = useState(() => loadProgress());
  const [sessionQueue, setSessionQueue] = useState([]);
  const [practiceAhead, setPracticeAhead] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState("All");
  const [isFlipped, setIsFlipped] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  // Load cards.json from public/
  useEffect(() => {
    const cardsUrl = `${process.env.PUBLIC_URL || ""}/cards.json`;
    fetch(cardsUrl)
      .then((res) => {
        if (!res.ok) {
          throw new Error(
            "Could not load cards.json. Run scripts/sync-notion.js or deploy via GitHub Actions."
          );
        }
        return res.json();
      })
      .then((data) => {
        setCards(Array.isArray(data) ? data : []);
        setIsLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setIsLoading(false);
      });
  }, []);

  // Merge cards with localStorage progress
  const mergedCards = useMemo(() => {
    return cards.map((card) => ({
      ...card,
      progress: progressMap[card.id] || getInitialCardProgress(card.status),
    }));
  }, [cards, progressMap]);

  // Unique courses for dropdown filter
  const courses = useMemo(() => {
    const set = new Set(mergedCards.map((c) => c.course || "General"));
    return ["All", ...Array.from(set).sort()];
  }, [mergedCards]);

  // Stats across all cards (or filtered by course)
  const scopedCards = useMemo(() => {
    if (selectedCourse === "All") return mergedCards;
    return mergedCards.filter((c) => (c.course || "General") === selectedCourse);
  }, [mergedCards, selectedCourse]);

  const stats = useMemo(() => {
    let due = 0;
    let newCount = 0;
    let learning = 0;
    let mastered = 0;
    let nextDate = null;

    for (const c of scopedCards) {
      const p = c.progress;
      if (isDueToday(p)) {
        due++;
      } else if (!nextDate || p.nextReviewDate < nextDate) {
        nextDate = p.nextReviewDate;
      }

      if (p.status === "New") newCount++;
      else if (p.status === "Mastered") mastered++;
      else learning++;
    }

    return { due, newCount, learning, mastered, nextDate };
  }, [scopedCards]);

  // Rebuild session queue when cards, course filter, or practiceAhead changes
  useEffect(() => {
    const queue = scopedCards
      .filter((c) => practiceAhead || isDueToday(c.progress))
      .sort((a, b) => a.progress.nextReviewDate.localeCompare(b.progress.nextReviewDate))
      .map((c) => c.id);
    setSessionQueue(queue);
    setIsFlipped(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, selectedCourse, practiceAhead]);

  const currentCard = useMemo(() => {
    if (sessionQueue.length === 0) return null;
    return mergedCards.find((c) => c.id === sessionQueue[0]) || null;
  }, [sessionQueue, mergedCards]);

  const handleRate = useCallback(
    (rating) => {
      if (!currentCard) return;

      const updated = calculateNextReview(currentCard.progress, rating);
      const nextMap = { ...progressMap, [currentCard.id]: updated };
      setProgressMap(nextMap);
      saveProgress(nextMap);
      setIsFlipped(false);

      setTimeout(() => {
        setSessionQueue((prev) => {
          const rest = prev.slice(1);
          // Re-queue "Again" cards slightly later in this session
          if (rating === 1) {
            const insertAt = Math.min(rest.length, 2);
            return [...rest.slice(0, insertAt), currentCard.id, ...rest.slice(insertAt)];
          }
          return rest;
        });
      }, 120);
    },
    [currentCard, progressMap]
  );

  // Keyboard shortcuts: Space to flip, 1-4 to rate
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!currentCard) return;
      if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;

      if (e.code === "Space") {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (isFlipped) {
        if (e.key === "1") handleRate(1);
        else if (e.key === "2") handleRate(2);
        else if (e.key === "3") handleRate(3);
        else if (e.key === "4") handleRate(4);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentCard, isFlipped, handleRate]);

  // Export localStorage progress as JSON
  const handleExport = () => {
    const blob = new Blob([JSON.stringify(progressMap, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `flashcard-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Import progress JSON
  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (parsed && typeof parsed === "object") {
          setProgressMap(parsed);
          saveProgress(parsed);
          alert("Progress imported successfully.");
        }
      } catch {
        alert("Invalid progress JSON file.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  if (isLoading) {
    return (
      <div className="app-container">
        <p className="status-message">Loading flashcards...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="app-container">
        <div className="empty-state">
          <h2>Unable to load flashcards</h2>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  const previewIntervals = currentCard
    ? {
        1: "Again",
        2: formatIntervalLabel(calculateNextReview(currentCard.progress, 2).interval),
        3: formatIntervalLabel(calculateNextReview(currentCard.progress, 3).interval),
        4: formatIntervalLabel(calculateNextReview(currentCard.progress, 4).interval),
      }
    : null;

  return (
    <div className="app-container">
      <header className="top-bar">
        <h1 className="app-title">Notion Flashcards</h1>
        <div className="filter-group">
          <select
            className="course-select"
            value={selectedCourse}
            onChange={(e) => {
              setSelectedCourse(e.target.value);
              setPracticeAhead(false);
            }}
          >
            {courses.map((course) => (
              <option key={course} value={course}>
                {course === "All" ? "All Courses" : course}
              </option>
            ))}
          </select>
        </div>
      </header>

      <div className="stats-bar">
        <div className="stat-pill due">
          <span className="stat-num">{sessionQueue.length}</span>
          <span className="stat-label">{practiceAhead ? "Remaining" : "Due Today"}</span>
        </div>
        <div className="stat-pill new">
          <span className="stat-num">{stats.newCount}</span>
          <span className="stat-label">New</span>
        </div>
        <div className="stat-pill learning">
          <span className="stat-num">{stats.learning}</span>
          <span className="stat-label">Learning</span>
        </div>
        <div className="stat-pill mastered">
          <span className="stat-num">{stats.mastered}</span>
          <span className="stat-label">Mastered</span>
        </div>
      </div>

      <main className="main-area">
        {!currentCard ? (
          <div className="empty-state">
            <h2>All caught up for today!</h2>
            {stats.nextDate ? (
              <p>Next scheduled review: <strong>{stats.nextDate}</strong></p>
            ) : (
              <p>No cards found in this course.</p>
            )}
            {scopedCards.length > 0 && (
              <button
                className="primary-btn"
                onClick={() => setPracticeAhead(true)}
              >
                Practice Ahead / Review All
              </button>
            )}
          </div>
        ) : (
          <>
            <div
              className={`card-container ${isFlipped ? "flipped" : ""}`}
              onClick={() => setIsFlipped((f) => !f)}
            >
              <div className="card-inner">
                <div className="card-front">
                  <div className="card-meta">
                    <span className="badge course-badge">{currentCard.course}</span>
                    {currentCard.lecture && (
                      <span className="badge lecture-badge">{currentCard.lecture}</span>
                    )}
                    <span className={`badge status-badge status-${currentCard.progress.status.toLowerCase()}`}>
                      {currentCard.progress.status}
                    </span>
                  </div>
                  <div className="card-text-wrapper">
                    <div className="card-text">{currentCard.question}</div>
                  </div>
                  <div className="card-hint">Click or press Space to flip</div>
                </div>
                <div className="card-back">
                  <div className="card-meta">
                    <span className="badge course-badge">{currentCard.course}</span>
                    <span className="answer-label">Answer</span>
                  </div>
                  <div className="card-text-wrapper">
                    <div className="card-text">{currentCard.answer || "(No answer text)"}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="rating-area">
              {isFlipped ? (
                <div className="rating-buttons">
                  <button className="rate-btn again" onClick={() => handleRate(1)}>
                    <span>Again</span>
                    <small>{previewIntervals[1]} (1)</small>
                  </button>
                  <button className="rate-btn hard" onClick={() => handleRate(2)}>
                    <span>Hard</span>
                    <small>{previewIntervals[2]} (2)</small>
                  </button>
                  <button className="rate-btn good" onClick={() => handleRate(3)}>
                    <span>Good</span>
                    <small>{previewIntervals[3]} (3)</small>
                  </button>
                  <button className="rate-btn easy" onClick={() => handleRate(4)}>
                    <span>Easy</span>
                    <small>{previewIntervals[4]} (4)</small>
                  </button>
                </div>
              ) : (
                <button className="primary-btn show-answer-btn" onClick={() => setIsFlipped(true)}>
                  Show Answer
                </button>
              )}
            </div>
          </>
        )}
      </main>

      <footer className="footer">
        <button className="link-btn" onClick={handleExport}>
          Export Progress
        </button>
        <span className="divider">•</span>
        <button className="link-btn" onClick={() => fileInputRef.current?.click()}>
          Import Progress
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          style={{ display: "none" }}
          onChange={handleImport}
        />
      </footer>
    </div>
  );
}

export default App;