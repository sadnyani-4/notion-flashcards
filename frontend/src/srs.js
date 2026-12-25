const STORAGE_KEY = "srs_progress_v1";

export function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysStr(days) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveProgress(progressMap) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progressMap));
}

export function getInitialCardProgress(notionStatus) {
  const today = getTodayStr();
  if (notionStatus === "Mastered") {
    return {
      interval: 7,
      easeFactor: 2.5,
      repetitions: 2,
      lapses: 0,
      nextReviewDate: addDaysStr(7),
      lastReviewed: null,
      status: "Mastered",
    };
  }
  return {
    interval: 0,
    easeFactor: 2.5,
    repetitions: 0,
    lapses: 0,
    nextReviewDate: today,
    lastReviewed: null,
    status: notionStatus === "Learning" ? "Learning" : "New",
  };
}

/**
 * rating: 1 = Again, 2 = Hard, 3 = Good, 4 = Easy
 */
export function calculateNextReview(prev, rating) {
  let { interval = 0, easeFactor = 2.5, repetitions = 0, lapses = 0 } = prev;
  const today = getTodayStr();

  if (rating === 1) {
    // Again
    repetitions = 0;
    lapses += 1;
    interval = 1;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
  } else if (rating === 2) {
    // Hard
    if (repetitions === 0) {
      interval = 1;
    } else {
      interval = Math.max(1, Math.round(interval * 1.2));
    }
    repetitions += 1;
    easeFactor = Math.max(1.3, easeFactor - 0.15);
  } else if (rating === 3) {
    // Good
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = 6;
    } else {
      interval = Math.max(1, Math.round(interval * easeFactor));
    }
    repetitions += 1;
  } else if (rating === 4) {
    // Easy
    if (repetitions === 0) {
      interval = 4;
    } else {
      interval = Math.max(2, Math.round(interval * easeFactor * 1.3));
    }
    repetitions += 1;
    easeFactor += 0.15;
  }

  let status = "Learning";
  if (interval >= 21 || (rating === 4 && interval >= 14)) {
    status = "Mastered";
  }

  return {
    interval,
    easeFactor: Number(easeFactor.toFixed(2)),
    repetitions,
    lapses,
    nextReviewDate: addDaysStr(interval),
    lastReviewed: today,
    status,
  };
}

export function formatIntervalLabel(days) {
  if (days <= 0) return "Now";
  if (days === 1) return "1d";
  if (days < 30) return `${days}d`;
  const months = Math.round(days / 30);
  return `${months}mo`;
}

export function isDueToday(cardProgress) {
  return cardProgress.nextReviewDate <= getTodayStr();
}