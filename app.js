(function () {
  const DATA = window.STUDY_DATA;
  const STORAGE_KEY = "bscpe_exam_prep_sy2627_v1";

  const state = {
    view: "reviewer",
    course: "all",
    term: "all",
    search: "",
    fcIndex: 0,
    fcUnmasteredOnly: false,
    fcOrder: [],
    quiz: null,
    progress: loadProgress(),
  };

  function loadProgress() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return {
        reviewed: saved.reviewed || {},
        mastered: saved.mastered || {},
        quizCorrect: saved.quizCorrect || 0,
        quizAttempted: saved.quizAttempted || 0,
      };
    } catch {
      return { reviewed: {}, mastered: {}, quizCorrect: 0, quizAttempted: 0 };
    }
  }

  function saveProgress() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
    updateStats();
  }

  const courseMap = Object.fromEntries(DATA.courses.map((c) => [c.id, c]));

  // Init header links and course select
  document.getElementById("driveArchiveLink").href = DATA.meta.driveArchiveUrl;
  document.getElementById("finalsPdfLink").href = DATA.meta.finalsPdfFolderUrl;
  document.getElementById("statTotalHandouts").textContent = DATA.meta.totalHandouts;
  document.getElementById("statTotalCards").textContent = DATA.meta.totalFlashcards;

  const courseSelect = document.getElementById("courseSelect");
  DATA.courses.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.id;
    opt.textContent = `${c.code} — ${c.name}`;
    courseSelect.appendChild(opt);
  });

  function updateStats() {
    const revCount = Object.keys(state.progress.reviewed).length;
    const mastCount = Object.keys(state.progress.mastered).length;
    document.getElementById("statReviewed").textContent = revCount;
    document.getElementById("statMastered").textContent = mastCount;
    const att = state.progress.quizAttempted;
    document.getElementById("statAccuracy").textContent = att
      ? `${Math.round((state.progress.quizCorrect / att) * 100)}%`
      : "--";
    const pct = Math.min(
      100,
      Math.round(((revCount + mastCount) / (DATA.meta.totalHandouts + DATA.meta.totalFlashcards)) * 100)
    );
    document.getElementById("overallProgressBar").style.width = `${pct}%`;
  }

  function matchesFilters(itemCourseId, itemTerm, searchableText) {
    if (state.course !== "all" && itemCourseId !== state.course) return false;
    if (state.term !== "all" && itemTerm !== state.term) return false;
    if (state.search) {
      const q = state.search.toLowerCase();
      if (!searchableText.toLowerCase().includes(q)) return false;
    }
    return true;
  }

  // --- REVIEWER ---
  function renderReviewer() {
    const list = document.getElementById("reviewerList");
    const items = [];
    DATA.courses.forEach((c) => {
      c.handouts.forEach((h) => {
        const hay = `${c.code} ${c.name} ${h.term} ${h.label} ${h.title} ${h.summary}`;
        if (matchesFilters(c.id, h.term, hay)) items.push({ course: c, handout: h });
      });
    });

    document.getElementById("reviewerCount").textContent = `${items.length} handout${items.length === 1 ? "" : "s"}`;
    if (!items.length) {
      list.innerHTML = `<div class="glass panel muted">No handouts match the current filter.</div>`;
      return;
    }

    list.innerHTML = items
      .map(({ course, handout }) => {
        const done = !!state.progress.reviewed[handout.id];
        return `
        <article class="handout-card glass ${done ? "reviewed" : ""}">
          <div class="card-top">
            <span class="badge">${course.code} &middot; ${handout.label}</span>
            <span class="badge term-${handout.term}">${handout.term}</span>
          </div>
          <div>
            <h3 class="handout-title">${escapeHtml(handout.title)}</h3>
            <div class="handout-course">${escapeHtml(course.name)}</div>
          </div>
          <p class="handout-summary">${escapeHtml(handout.summary)}</p>
          <div class="card-foot">
            <div class="card-links">
              ${course.elmsUrl ? `<a href="${course.elmsUrl}" target="_blank" rel="noopener">eLMS</a>` : ""}
              ${course.driveUrl ? `<a href="${course.driveUrl}" target="_blank" rel="noopener">Drive</a>` : ""}
            </div>
            <button class="check-btn ${done ? "done" : ""}" data-review-id="${handout.id}">
              ${done ? "Reviewed" : "Mark Reviewed"}
            </button>
          </div>
        </article>`;
      })
      .join("");
  }

  document.getElementById("reviewerList").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-review-id]");
    if (!btn) return;
    const id = btn.dataset.reviewId;
    if (state.progress.reviewed[id]) delete state.progress.reviewed[id];
    else state.progress.reviewed[id] = true;
    saveProgress();
    renderReviewer();
  });

  // --- FLASHCARDS ---
  function getFilteredFlashcards() {
    let cards = DATA.flashcards.filter((fc) => {
      const c = courseMap[fc.courseId];
      const hay = `${c.code} ${c.name} ${fc.term} ${fc.handout} ${fc.front} ${fc.back}`;
      if (!matchesFilters(fc.courseId, fc.term, hay)) return false;
      if (state.fcUnmasteredOnly && state.progress.mastered[fc.id]) return false;
      return true;
    });
    if (state.fcOrder.length) {
      const rank = new Map(state.fcOrder.map((id, i) => [id, i]));
      cards.sort((a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999));
    }
    return cards;
  }

  function renderFlashcards() {
    const cards = getFilteredFlashcards();
    const cardEl = document.getElementById("fcCard");
    cardEl.classList.remove("flipped");

    if (!cards.length) {
      document.getElementById("fcFrontText").textContent = "No flashcards match this filter (or all are mastered).";
      document.getElementById("fcBackText").textContent = "Adjust your course/term filter or toggle Unmastered Only.";
      document.getElementById("fcBadge").textContent = "--";
      document.getElementById("fcBadgeBack").textContent = "--";
      document.getElementById("fcCounter").textContent = "0 / 0";
      document.getElementById("fcStatus").classList.remove("mastered");
      return;
    }

    if (state.fcIndex >= cards.length) state.fcIndex = 0;
    if (state.fcIndex < 0) state.fcIndex = cards.length - 1;
    const fc = cards[state.fcIndex];
    const c = courseMap[fc.courseId];
    const label = `${c.code} · ${fc.term} · ${fc.handout}`;

    document.getElementById("fcBadge").textContent = label;
    document.getElementById("fcBadgeBack").textContent = label;
    document.getElementById("fcFrontText").textContent = fc.front;
    document.getElementById("fcBackText").textContent = fc.back;
    document.getElementById("fcCounter").textContent = `${state.fcIndex + 1} / ${cards.length}`;
    document.getElementById("fcStatus").classList.toggle("mastered", !!state.progress.mastered[fc.id]);
  }

  function markFlashcard(isMastered) {
    const cards = getFilteredFlashcards();
    if (!cards.length) return;
    const fc = cards[state.fcIndex];
    if (isMastered) state.progress.mastered[fc.id] = true;
    else delete state.progress.mastered[fc.id];
    saveProgress();
    if (!state.fcUnmasteredOnly) state.fcIndex = (state.fcIndex + 1) % cards.length;
    renderFlashcards();
  }

  const fcCardEl = document.getElementById("fcCard");
  fcCardEl.addEventListener("click", () => fcCardEl.classList.toggle("flipped"));
  document.getElementById("fcPrevBtn").addEventListener("click", () => { state.fcIndex--; renderFlashcards(); });
  document.getElementById("fcNextBtn").addEventListener("click", () => { state.fcIndex++; renderFlashcards(); });
  document.getElementById("fcMasterBtn").addEventListener("click", () => markFlashcard(true));
  document.getElementById("fcReviewBtn").addEventListener("click", () => markFlashcard(false));

  document.getElementById("fcUnmasteredBtn").addEventListener("click", (e) => {
    state.fcUnmasteredOnly = !state.fcUnmasteredOnly;
    e.target.classList.toggle("active", state.fcUnmasteredOnly);
    state.fcIndex = 0;
    renderFlashcards();
  });

  document.getElementById("fcShuffleBtn").addEventListener("click", () => {
    const ids = DATA.flashcards.map((f) => f.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    state.fcOrder = ids;
    state.fcIndex = 0;
    renderFlashcards();
  });

  // Mobile swipe gestures on flashcard
  let touchStartX = 0;
  fcCardEl.addEventListener("touchstart", (e) => { touchStartX = e.changedTouches[0].clientX; }, { passive: true });
  fcCardEl.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 65) {
      fcCardEl.classList.add(dx > 0 ? "swipe-ok" : "swipe-warn");
      setTimeout(() => {
        fcCardEl.classList.remove("swipe-ok", "swipe-warn");
        markFlashcard(dx > 0);
      }, 150);
    }
  }, { passive: true });

  // --- QUIZ ---
  function getMatchingQuizzes() {
    return DATA.quizzes.filter((q) => {
      const c = courseMap[q.courseId];
      const hay = `${c.code} ${c.name} ${q.term} ${q.handout} ${q.question} ${q.explanation}`;
      return matchesFilters(q.courseId, q.term, hay);
    });
  }

  function updateQuizAvailability() {
    const avail = getMatchingQuizzes().length;
    document.getElementById("quizAvailableNote").textContent = `${avail} question${avail === 1 ? "" : "s"} available`;
    document.getElementById("startQuizBtn").disabled = avail === 0;
  }

  function startQuiz(customPool) {
    const pool = customPool ? [...customPool] : [...getMatchingQuizzes()];
    if (!pool.length) return;
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const lenSel = document.getElementById("quizLengthSelect").value;
    const questions = customPool || lenSel === "all" ? pool : pool.slice(0, Number(lenSel));
    const mins = Number(document.getElementById("quizTimerSelect").value);

    if (state.quiz?.timerId) clearInterval(state.quiz.timerId);
    state.quiz = {
      questions,
      index: 0,
      answered: false,
      score: 0,
      missed: [],
      byCourse: {},
      remainingSec: mins * 60,
      timerId: null,
    };

    if (mins > 0) {
      updateTimerDisplay();
      state.quiz.timerId = setInterval(() => {
        state.quiz.remainingSec--;
        updateTimerDisplay();
        if (state.quiz.remainingSec <= 0) finishQuiz();
      }, 1000);
    } else {
      document.getElementById("quizTimerDisplay").textContent = "";
    }

    document.getElementById("quizSetup").classList.add("hidden");
    document.getElementById("quizResults").classList.add("hidden");
    document.getElementById("quizRunner").classList.remove("hidden");
    renderQuizQuestion();
  }

  function updateTimerDisplay() {
    const s = Math.max(0, state.quiz.remainingSec);
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    document.getElementById("quizTimerDisplay").textContent = `${mm}:${ss}`;
  }

  function renderQuizQuestion() {
    const qz = state.quiz;
    const item = qz.questions[qz.index];
    const c = courseMap[item.courseId];
    qz.answered = false;

    document.getElementById("quizMetaBadge").textContent = `${c.code} · ${item.term} · ${item.handout}`;
    document.getElementById("quizProgressText").textContent = `${qz.index + 1} / ${qz.questions.length}`;
    document.getElementById("quizProgressBar").style.width = `${((qz.index) / qz.questions.length) * 100}%`;
    document.getElementById("quizQuestionText").textContent = item.question;
    document.getElementById("quizExplanation").classList.add("hidden");
    document.getElementById("quizNextBtn").classList.add("hidden");

    const list = document.getElementById("quizOptionsList");
    list.innerHTML = item.options
      .map(
        (opt, i) => `
      <button class="choice-btn" data-choice="${i}">
        <span class="choice-key">${i + 1}</span>
        <span>${escapeHtml(opt)}</span>
      </button>`
      )
      .join("");
  }

  function submitChoice(choiceIdx) {
    const qz = state.quiz;
    if (!qz || qz.answered) return;
    qz.answered = true;
    const item = qz.questions[qz.index];
    const buttons = document.querySelectorAll("#quizOptionsList .choice-btn");
    buttons.forEach((btn, i) => {
      btn.disabled = true;
      if (i === item.answerIndex) btn.classList.add("correct");
      else if (i === choiceIdx) btn.classList.add("wrong");
    });

    const isRight = choiceIdx === item.answerIndex;
    if (!qz.byCourse[item.courseId]) qz.byCourse[item.courseId] = { right: 0, total: 0 };
    qz.byCourse[item.courseId].total++;
    state.progress.quizAttempted++;

    if (isRight) {
      qz.score++;
      qz.byCourse[item.courseId].right++;
      state.progress.quizCorrect++;
    } else {
      qz.missed.push(item);
    }
    saveProgress();

    const exp = document.getElementById("quizExplanation");
    exp.textContent = item.explanation;
    exp.classList.remove("hidden");

    const nextBtn = document.getElementById("quizNextBtn");
    nextBtn.textContent = qz.index + 1 === qz.questions.length ? "Finish Exam" : "Next Question →";
    nextBtn.classList.remove("hidden");
  }

  function finishQuiz() {
    const qz = state.quiz;
    if (qz?.timerId) clearInterval(qz.timerId);
    document.getElementById("quizRunner").classList.add("hidden");
    document.getElementById("quizResults").classList.remove("hidden");

    const total = qz.questions.length;
    const pct = total ? Math.round((qz.score / total) * 100) : 0;
    document.getElementById("resultScoreBig").textContent = `${pct}%`;
    document.getElementById("resultScoreSub").textContent = `${qz.score} of ${total} correct`;

    const bd = document.getElementById("resultBreakdown");
    bd.innerHTML = Object.entries(qz.byCourse)
      .map(([cid, stat]) => {
        const c = courseMap[cid];
        return `<div class="breakdown-item"><span>${c.code}</span><span class="mono">${stat.right}/${stat.total}</span></div>`;
      })
      .join("");

    document.getElementById("retryMissedBtn").classList.toggle("hidden", qz.missed.length === 0);
  }

  document.getElementById("startQuizBtn").addEventListener("click", () => startQuiz());
  document.getElementById("quizOptionsList").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-choice]");
    if (btn) submitChoice(Number(btn.dataset.choice));
  });
  document.getElementById("quizNextBtn").addEventListener("click", () => {
    if (!state.quiz) return;
    if (state.quiz.index + 1 >= state.quiz.questions.length) finishQuiz();
    else { state.quiz.index++; renderQuizQuestion(); }
  });
  document.getElementById("quitQuizBtn").addEventListener("click", () => {
    if (state.quiz?.timerId) clearInterval(state.quiz.timerId);
    document.getElementById("quizRunner").classList.add("hidden");
    document.getElementById("quizSetup").classList.remove("hidden");
  });
  document.getElementById("retryMissedBtn").addEventListener("click", () => startQuiz(state.quiz.missed));
  document.getElementById("newQuizBtn").addEventListener("click", () => {
    document.getElementById("quizResults").classList.add("hidden");
    document.getElementById("quizSetup").classList.remove("hidden");
  });

  // --- FORMULAS ---
  function renderFormulas() {
    const items = DATA.formulas.filter((f) => {
      const c = courseMap[f.courseId];
      return matchesFilters(f.courseId, f.term, `${c.code} ${c.name} ${f.term} ${f.name}`);
    });
    document.getElementById("formulaCount").textContent = `${items.length} formulas`;
    document.getElementById("formulaGrid").innerHTML = items
      .map((f) => {
        const c = courseMap[f.courseId];
        return `
        <div class="formula-card glass">
          <div class="card-top">
            <span class="badge">${c.code}</span>
            <span class="badge term-${f.term}">${f.term}</span>
          </div>
          <div class="formula-name">${escapeHtml(f.name)}</div>
          <div class="formula-expr">${f.html}</div>
        </div>`;
      })
      .join("");
  }

  // --- GLOBAL CONTROLS & KEYBOARD ---
  function refreshAll() {
    renderReviewer();
    renderFlashcards();
    updateQuizAvailability();
    renderFormulas();
  }

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.view = btn.dataset.view;
      document.querySelectorAll(".tab-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
        b.setAttribute("aria-selected", String(b === btn));
      });
      document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${state.view}`));
    });
  });

  courseSelect.addEventListener("change", () => { state.course = courseSelect.value; state.fcIndex = 0; refreshAll(); });
  document.getElementById("termPills").addEventListener("click", (e) => {
    const pill = e.target.closest("[data-term]");
    if (!pill) return;
    state.term = pill.dataset.term;
    document.querySelectorAll("#termPills .pill").forEach((p) => p.classList.toggle("active", p === pill));
    state.fcIndex = 0;
    refreshAll();
  });
  document.getElementById("searchInput").addEventListener("input", (e) => {
    state.search = e.target.value.trim();
    state.fcIndex = 0;
    refreshAll();
  });
  document.getElementById("resetProgressBtn").addEventListener("click", () => {
    if (!confirm("Reset all saved review, flashcard mastery, and quiz stats?")) return;
    state.progress = { reviewed: {}, mastered: {}, quizCorrect: 0, quizAttempted: 0 };
    saveProgress();
    refreshAll();
  });

  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
    if (state.view === "flashcards") {
      if (e.code === "Space") { e.preventDefault(); fcCardEl.classList.toggle("flipped"); }
      else if (e.key === "ArrowRight") { state.fcIndex++; renderFlashcards(); }
      else if (e.key === "ArrowLeft") { state.fcIndex--; renderFlashcards(); }
      else if (e.key.toLowerCase() === "m") markFlashcard(true);
      else if (e.key.toLowerCase() === "r") markFlashcard(false);
    } else if (state.view === "quiz" && state.quiz && !document.getElementById("quizRunner").classList.contains("hidden")) {
      if (["1", "2", "3", "4"].includes(e.key)) submitChoice(Number(e.key) - 1);
      else if (e.key === "Enter" && state.quiz.answered) document.getElementById("quizNextBtn").click();
    }
  });

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  updateStats();
  refreshAll();
})();
