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

// Replace this with your own SHA-256 hash from Step 1
// Default below is the hash for: "study123"
const OWNER_PASSWORD_HASH =
  "36b4e265a5a06de1a897d6bcf33cb676dc306be5606bea0022bab08baddbff37";

async function sha256(text) {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text)
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/* ---------- Cute Zero-DB Emoji Memory Mini-Game ---------- */
const EMOJIS = ["🌸", "🍓", "🐱", "🌙", "☕", "✨"];

function makeDeck() {
  return [...EMOJIS, ...EMOJIS]
    .sort(() => Math.random() - 0.5)
    .map((emoji, i) => ({ id: i, emoji, flipped: false, matched: false }));
}

function MiniGame({ onClose }) {
  const [tiles, setTiles] = useState(() => makeDeck());
  const [picked, setPicked] = useState([]);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);

  const allMatched = tiles.every((t) => t.matched);

  const handlePick = (id) => {
    if (locked) return;
    const tile = tiles.find((t) => t.id === id);
    if (!tile || tile.flipped || tile.matched) return;

    const nextTiles = tiles.map((t) =>
      t.id === id ? { ...t, flipped: true } : t
    );
    const nextPicked = [...picked, id];
    setTiles(nextTiles);
    setPicked(nextPicked);

    if (nextPicked.length === 2) {
      setMoves((m) => m + 1);
      const [firstId, secondId] = nextPicked;
      const first = nextTiles.find((t) => t.id === firstId);
      const second = nextTiles.find((t) => t.id === secondId);

      if (first.emoji === second.emoji) {
        setTiles((curr) =>
          curr.map((t) =>
            t.id === firstId || t.id === secondId ? { ...t, matched: true } : t
          )
        );
        setPicked([]);
      } else {
        setLocked(true);
        setTimeout(() => {
          setTiles((curr) =>
            curr.map((t) =>
              t.id === firstId || t.id === secondId ? { ...t, flipped: false } : t
            )
          );
          setPicked([]);
          setLocked(false);
        }, 650);
      }
    }
  };

  const reset = () => {
    setTiles(makeDeck());
    setPicked([]);
    setMoves(0);
    setLocked(false);
  };

  return (
    <div className="game-box">
      <div className="game-header">
        <h2>Mini Memory Match</h2>
        <button className="link-btn" onClick={onClose}>
          Back to Cards
        </button>
      </div>
      <p className="game-stats">
        Moves: <strong>{moves}</strong>
        {allMatched && " — You matched them all!"}
      </p>
      <div className="game-grid">
        {tiles.map((t) => (
          <button
            key={t.id}
            className={`game-tile ${t.flipped || t.matched ? "open" : ""} ${
              t.matched ? "matched" : ""
            }`}
            onClick={() => handlePick(t.id)}
          >
            {t.flipped || t.matched ? t.emoji : "?"}
          </button>
        ))}
      </div>
      <button className="primary-btn" onClick={reset}>
        {allMatched ? "Play Again" : "Restart"}
      </button>
    </div>
  );
}

/* ---------- Main App ---------- */
function App() {
  const [cards, setCards] = useState([]);
  const [progressMap, setProgressMap] = useState(() => loadProgress());
  const [sessionQueue, setSessionQueue] = useState([]);
  const [browseIndex, setBrowseIndex] = useState(0);
  const [practiceAhead, setPracticeAhead] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState("All");
  const [selectedLecture, setSelectedLecture] = useState("All");
  const [isFlipped, setIsFlipped] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem("srs_theme");
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("srs_theme", theme);
  }, [theme]);

  // Lock / Unlock & Mini-game states
  const [isUnlocked, setIsUnlocked] = useState(
    () => sessionStorage.getItem("srs_unlocked") === "true"
  );
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [showGame, setShowGame] = useState(false);

  const fileInputRef = useRef(null);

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

  const mergedCards = useMemo(() => {
    return cards.map((card) => ({
      ...card,
      progress: progressMap[card.id] || getInitialCardProgress(card.status),
    }));
  }, [cards, progressMap]);

  const courses = useMemo(() => {
    const set = new Set(mergedCards.map((c) => c.course || "General"));
    return ["All", ...Array.from(set).sort()];
  }, [mergedCards]);

  const lectures = useMemo(() => {
    const courseCards =
      selectedCourse === "All"
        ? mergedCards
        : mergedCards.filter((c) => (c.course || "General") === selectedCourse);
    const set = new Set(
      courseCards
        .map((c) => (typeof c.lecture === "string" ? c.lecture.trim() : ""))
        .filter(Boolean)
    );
    return ["All", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [mergedCards, selectedCourse]);

  const scopedCards = useMemo(() => {
    return mergedCards.filter((c) => {
      if (selectedCourse !== "All" && (c.course || "General") !== selectedCourse) {
        return false;
      }
      if (selectedLecture !== "All" && (c.lecture || "") !== selectedLecture) {
        return false;
      }
      return true;
    });
  }, [mergedCards, selectedCourse, selectedLecture]);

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

  useEffect(() => {
    const queue = scopedCards
      .filter((c) => practiceAhead || isDueToday(c.progress))
      .sort((a, b) => a.progress.nextReviewDate.localeCompare(b.progress.nextReviewDate))
      .map((c) => c.id);
    setSessionQueue(queue);
    setBrowseIndex(0);
    setIsFlipped(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, selectedCourse, selectedLecture, practiceAhead]);

  // In Owner mode show the due queue; in Guest mode let them swipe/browse all scoped cards
  const currentCard = useMemo(() => {
    if (!isUnlocked) {
      return scopedCards[browseIndex] || null;
    }
    if (sessionQueue.length === 0) return null;
    return mergedCards.find((c) => c.id === sessionQueue[0]) || null;
  }, [isUnlocked, scopedCards, browseIndex, sessionQueue, mergedCards]);

  const handleRate = useCallback(
    (rating) => {
      if (!isUnlocked || !currentCard) return;

      const updated = calculateNextReview(currentCard.progress, rating);
      const nextMap = { ...progressMap, [currentCard.id]: updated };
      setProgressMap(nextMap);
      saveProgress(nextMap);
      setIsFlipped(false);

      setTimeout(() => {
        setSessionQueue((prev) => {
          const rest = prev.slice(1);
          if (rating === 1 || rating === 2) {
            const insertAt = Math.min(rest.length, rating === 1 ? 2 : 4);
            return [...rest.slice(0, insertAt), currentCard.id, ...rest.slice(insertAt)];
          }
          return rest;
        });
      }, 120);
    },
    [isUnlocked, currentCard, progressMap]
  );

  const handleBrowse = useCallback(
    (delta) => {
      if (scopedCards.length === 0) return;
      setIsFlipped(false);
      setTimeout(() => {
        setBrowseIndex((idx) => (idx + delta + scopedCards.length) % scopedCards.length);
      }, 80);
    },
    [scopedCards.length]
  );

  const handleUnlockSubmit = async (e) => {
    e.preventDefault();
    setPasswordError("");
    const hash = await sha256(passwordInput);
    if (hash === OWNER_PASSWORD_HASH) {
      setIsUnlocked(true);
      sessionStorage.setItem("srs_unlocked", "true");
      setShowUnlockModal(false);
      setPasswordInput("");
    } else {
      setPasswordError("Wrong password. You can still browse or play the mini-game!");
    }
  };

  const handleLock = () => {
    setIsUnlocked(false);
    sessionStorage.removeItem("srs_unlocked");
    setIsFlipped(false);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (showUnlockModal || showGame || !currentCard) return;
      if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;

      if (e.code === "Space") {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (!isUnlocked) {
        if (e.key === "ArrowRight") handleBrowse(1);
        else if (e.key === "ArrowLeft") handleBrowse(-1);
      } else if (isFlipped) {
        if (e.key === "1") handleRate(1);
        else if (e.key === "2") handleRate(2);
        else if (e.key === "3") handleRate(3);
        else if (e.key === "4") handleRate(4);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showUnlockModal, showGame, currentCard, isUnlocked, isFlipped, handleRate, handleBrowse]);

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

  const previewIntervals =
    isUnlocked && currentCard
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
              setSelectedLecture("All");
              setPracticeAhead(false);
            }}
          >
            {courses.map((course) => (
              <option key={course} value={course}>
                {course === "All" ? "All Courses" : course}
              </option>
            ))}
          </select>
          <select
            className="course-select"
            value={selectedLecture}
            onChange={(e) => setSelectedLecture(e.target.value)}
            disabled={lectures.length <= 1}
            title={lectures.length <= 1 ? "No lectures in this course" : "Filter by lecture"}
          >
            {lectures.map((lecture) => (
              <option key={lecture} value={lecture}>
                {lecture === "All" ? "All Lectures" : lecture}
              </option>
            ))}
          </select>
          <button
            className="icon-btn theme-toggle"
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? "Light" : "Dark"}
          </button>
          <button
            className="icon-btn"
            onClick={() => setShowGame((g) => !g)}
            title="Play mini memory game"
          >
            {showGame ? "Cards" : "Mini Game"}
          </button>
          {isUnlocked ? (
            <button className="icon-btn" onClick={handleLock}>
              Lock
            </button>
          ) : (
            <button className="icon-btn unlock-btn" onClick={() => setShowUnlockModal(true)}>
              Unlock
            </button>
          )}
        </div>
      </header>

      {!isUnlocked && !showGame && (
        <div className="guest-banner">
          Read-only view: feel free to flip & swipe cards, or play the mini-game. Rating buttons are locked.
        </div>
      )}

      {showGame ? (
        <main className="main-area">
          <MiniGame onClose={() => setShowGame(false)} />
        </main>
      ) : (
        <>
          <div className="stats-bar">
            <div className="stat-pill due">
              <span className="stat-num">
                {isUnlocked ? sessionQueue.length : `${browseIndex + 1}/${scopedCards.length || 0}`}
              </span>
              <span className="stat-label">
                {isUnlocked ? (practiceAhead ? "Remaining" : "Due Today") : "Browsing"}
              </span>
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
                  <p>
                    Next scheduled review: <strong>{stats.nextDate}</strong>
                  </p>
                ) : (
                  <p>No cards found in this course.</p>
                )}
                {isUnlocked && scopedCards.length > 0 && (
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
                        <span
                          className={`badge status-badge status-${currentCard.progress.status.toLowerCase()}`}
                        >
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
                        <div className="card-text">
                          {currentCard.answer || "(No answer text)"}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rating-area">
                  {!isUnlocked ? (
                    <div className="browse-buttons">
                      <button className="nav-btn" onClick={() => handleBrowse(-1)}>
                        Previous
                      </button>
                      <button className="primary-btn" onClick={() => setIsFlipped((f) => !f)}>
                        {isFlipped ? "Show Question" : "Show Answer"}
                      </button>
                      <button className="nav-btn" onClick={() => handleBrowse(1)}>
                        Next
                      </button>
                    </div>
                  ) : isFlipped ? (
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
                    <button
                      className="primary-btn show-answer-btn"
                      onClick={() => setIsFlipped(true)}
                    >
                      Show Answer
                    </button>
                  )}
                </div>
              </>
            )}
          </main>
        </>
      )}

      {showUnlockModal && (
        <div className="modal-backdrop" onClick={() => setShowUnlockModal(false)}>
          <form
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleUnlockSubmit}
          >
            <h2>Owner Unlock</h2>
            <p className="modal-sub">Enter your password to enable spaced repetition ratings.</p>
            <input
              type="password"
              className="password-input"
              placeholder="Password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              autoFocus
            />
            {passwordError && <p className="error-text">{passwordError}</p>}
            <div className="modal-actions">
              <button
                type="button"
                className="nav-btn"
                onClick={() => setShowUnlockModal(false)}
              >
                Cancel
              </button>
              <button type="submit" className="primary-btn">
                Unlock
              </button>
            </div>
          </form>
        </div>
      )}

      <footer className="footer">
        {isUnlocked ? (
          <>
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
          </>
        ) : (
          <span className="footer-note">Read-only mode • Progress protected</span>
        )}
      </footer>
    </div>
  );
}

export default App;