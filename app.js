(function () {
  const DATA = window.STUDY_DATA;
  const STORAGE_KEY = "bscpe_exam_prep_sy2627_v2";

  const state = {
    view: "reviewer",
    course: "all",
    term: "all",
    search: "",
    expandAllNotes: false,
    openNotes: {},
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

  document.getElementById("driveArchiveLink").href = DATA.meta.driveArchiveUrl;
  document.getElementById("finalsPdfLink").href = DATA.meta.finalsPdfFolderUrl;
  document.getElementById("statTotalHandouts").textContent = DATA.meta.totalHandouts;
  document.getElementById("statTotalCards").textContent = DATA.meta.totalFlashcards;

  // --- COURSE & QUARTER DRAWER MENU ---
  const drawer = document.getElementById("filterDrawer");
  const backdrop = document.getElementById("drawerBackdrop");
  const openMenuBtn = document.getElementById("openMenuBtn");
  const closeMenuBtn = document.getElementById("closeMenuBtn");

  function openDrawer() {
    renderDrawerMenu();
    drawer.classList.remove("hidden");
    backdrop.classList.remove("hidden");
    openMenuBtn.setAttribute("aria-expanded", "true");
  }

  function closeDrawer() {
    drawer.classList.add("hidden");
    backdrop.classList.add("hidden");
    openMenuBtn.setAttribute("aria-expanded", "false");
  }

  openMenuBtn.addEventListener("click", openDrawer);
  closeMenuBtn.addEventListener("click", closeDrawer);
  backdrop.addEventListener("click", closeDrawer);

  // Swipe-down gesture to close bottom sheet on mobile
  let sheetTouchY = 0;
  document.getElementById("drawerHandle").addEventListener("touchstart", (e) => {
    sheetTouchY = e.changedTouches[0].clientY;
  }, { passive: true });
  document.getElementById("drawerHandle").addEventListener("touchend", (e) => {
    if (e.changedTouches[0].clientY - sheetTouchY > 45) closeDrawer();
  }, { passive: true });

  function updateScopeLabel() {
    const cLabel = state.course === "all" ? "All Courses" : courseMap[state.course].code;
    const tLabel = state.term === "all" ? "All Quarters" : state.term;
    document.getElementById("activeScopeLabel").textContent = `${cLabel} · ${tLabel}`;
  }

  function renderDrawerMenu() {
    document.querySelectorAll("#drawerTermPills .q-pill").forEach((p) => {
      p.classList.toggle("active", p.dataset.term === state.term);
    });

    const list = document.getElementById("drawerCourseList");
    const totalForTerm = DATA.courses.reduce(
      (sum, c) => sum + c.handouts.filter((h) => state.term === "all" || h.term === state.term).length,
      0
    );

    const rows = [
      `
      <button class="course-item ${state.course === "all" ? "active" : ""}" data-course="all">
        <div class="course-item-main">
          <span class="course-item-code">ALL</span>
          <span class="course-item-name">All 9 Courses</span>
        </div>
        <span class="course-item-count">${totalForTerm}</span>
      </button>`,
    ];

    DATA.courses.forEach((c) => {
      const cnt = c.handouts.filter((h) => state.term === "all" || h.term === state.term).length;
      rows.push(`
      <button class="course-item ${state.course === c.id ? "active" : ""}" data-course="${c.id}">
        <div class="course-item-main">
          <span class="course-item-code">${c.code}</span>
          <span class="course-item-name">${escapeHtml(c.name)}</span>
        </div>
        <span class="course-item-count">${cnt}</span>
      </button>`);
    });

    list.innerHTML = rows.join("");
  }

  document.getElementById("drawerTermPills").addEventListener("click", (e) => {
    const pill = e.target.closest("[data-term]");
    if (!pill) return;
    state.term = pill.dataset.term;
    state.fcIndex = 0;
    renderDrawerMenu();
    updateScopeLabel();
    refreshAll();
  });

  document.getElementById("drawerCourseList").addEventListener("click", (e) => {
    const item = e.target.closest("[data-course]");
    if (!item) return;
    state.course = item.dataset.course;
    state.fcIndex = 0;
    updateScopeLabel();
    refreshAll();
    closeDrawer();
  });

  // --- STATS & FILTERS ---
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

  // --- REVIEWER (ALL 72 HANDOUTS WITH FULL EXPANDABLE NOTES) ---
  function renderReviewer() {
    const list = document.getElementById("reviewerList");
    const items = [];
    DATA.courses.forEach((c) => {
      c.handouts.forEach((h) => {
        const termsTxt = (h.keyTerms || []).join(" ");
        const ptsTxt = (h.corePoints || []).join(" ");
        const hay = `${c.code} ${c.name} ${h.term} ${h.label} ${h.title} ${h.summary} ${termsTxt} ${ptsTxt} ${h.examTip || ""}`;
        if (matchesFilters(c.id, h.term, hay)) items.push({ course: c, handout: h });
      });
    });

    document.getElementById("reviewerCount").textContent = `${items.length} handout${items.length === 1 ? "" : "s"} covered`;
    if (!items.length) {
      list.innerHTML = `<div class="glass panel muted">No handouts match this course, quarter, or search filter.</div>`;
      return;
    }

    list.innerHTML = items
      .map(({ course, handout }) => {
        const done = !!state.progress.reviewed[handout.id];
        const isOpen = state.expandAllNotes || !!state.openNotes[handout.id];
        const keyTermsHtml = (handout.keyTerms || [])
          .map((t) => `<li>${escapeHtml(t)}</li>`)
          .join("");
        const corePtsHtml = (handout.corePoints || [])
          .map((p) => `<li>${escapeHtml(p)}</li>`)
          .join("");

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

          ${
            isOpen
              ? `<div class="notes-panel">
                  ${keyTermsHtml ? `<div><div class="notes-block-title">Key Terms &amp; Definitions</div><ul class="notes-list">${keyTermsHtml}</ul></div>` : ""}
                  ${corePtsHtml ? `<div><div class="notes-block-title">Core Concepts &amp; Principles</div><ul class="notes-list">${corePtsHtml}</ul></div>` : ""}
                  ${handout.examTip ? `<div class="exam-tip"><strong>Exam Focus:</strong> ${escapeHtml(handout.examTip)}</div>` : ""}
                </div>`
              : ""
          }

          <div class="card-foot">
            <div class="card-actions-left">
              <button class="notes-toggle-btn" data-notes-id="${handout.id}">
                ${isOpen ? "Hide Notes" : "Full Notes"}
              </button>
              <div class="card-links">
                ${course.elmsUrl ? `<a href="${course.elmsUrl}" target="_blank" rel="noopener">eLMS</a>` : ""}
                ${course.driveUrl ? `<a href="${course.driveUrl}" target="_blank" rel="noopener">Drive</a>` : ""}
              </div>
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
    const revBtn = e.target.closest("[data-review-id]");
    if (revBtn) {
      const id = revBtn.dataset.reviewId;
      if (state.progress.reviewed[id]) delete state.progress.reviewed[id];
      else state.progress.reviewed[id] = true;
      saveProgress();
      renderReviewer();
      return;
    }
    const notesBtn = e.target.closest("[data-notes-id]");
    if (notesBtn) {
      const id = notesBtn.dataset.notesId;
      state.openNotes[id] = !(state.expandAllNotes || state.openNotes[id]);
      if (state.expandAllNotes && !state.openNotes[id]) state.expandAllNotes = false;
      renderReviewer();
    }
  });

  document.getElementById("toggleAllNotesBtn").addEventListener("click", (e) => {
    state.expandAllNotes = !state.expandAllNotes;
    state.openNotes = {};
    e.target.classList.toggle("active", state.expandAllNotes);
    e.target.textContent = state.expandAllNotes ? "Collapse All Notes" : "Expand All Notes";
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
      document.getElementById("fcBackText").textContent = "Open Course & Quarter menu to switch scope.";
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

  let touchStartX = 0;
  fcCardEl.addEventListener("touchstart", (e) => { touchStartX = e.changedTouches[0].clientX; }, { passive: true });
  fcCardEl.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 65) {
      fcCardEl.classList.add(dx > 0 ? "swipe-ok" : "swipe-warn");
      setTimeout(() => {
        fcCardEl.classList.remove("swipe-ok", "swipe-warn");
        markFlashcard(dx > 0);
      }, 140);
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
    document.getElementById("quizProgressBar").style.width = `${(qz.index / qz.questions.length) * 100}%`;
    document.getElementById("quizQuestionText").textContent = item.question;
    document.getElementById("quizExplanation").classList.add("hidden");
    document.getElementById("quizNextBtn").classList.add("hidden");

    document.getElementById("quizOptionsList").innerHTML = item.options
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
    document.querySelectorAll("#quizOptionsList .choice-btn").forEach((btn, i) => {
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
    nextBtn.textContent = qz.index + 1 === qz.questions.length ? "Finish Exam" : "Next →";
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

    document.getElementById("resultBreakdown").innerHTML = Object.entries(qz.byCourse)
      .map(([cid, stat]) => `<div class="breakdown-item"><span>${courseMap[cid].code}</span><span class="mono">${stat.right}/${stat.total}</span></div>`)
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
      .map((f) => `
      <div class="formula-card glass">
        <div class="card-top">
          <span class="badge">${courseMap[f.courseId].code}</span>
          <span class="badge term-${f.term}">${f.term}</span>
        </div>
        <div class="formula-name">${escapeHtml(f.name)}</div>
        <div class="formula-expr">${f.html}</div>
      </div>`)
      .join("");
  }

  // --- NAVIGATION, SEARCH & KEYBOARD ---
  function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll("[data-view]").forEach((btn) => {
      const active = btn.dataset.view === viewName;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${viewName}`));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  const searchInput = document.getElementById("searchInput");
  const clearSearchBtn = document.getElementById("clearSearchBtn");
  searchInput.addEventListener("input", () => {
    state.search = searchInput.value.trim();
    clearSearchBtn.classList.toggle("hidden", !state.search);
    state.fcIndex = 0;
    refreshAll();
  });
  clearSearchBtn.addEventListener("click", () => {
    searchInput.value = "";
    state.search = "";
    clearSearchBtn.classList.add("hidden");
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
    if (e.key === "Escape" && !drawer.classList.contains("hidden")) { closeDrawer(); return; }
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


  // --- EXAM SCHEDULE ---
  function formatCountdown(ms) {
    if (ms <= 0) return "In Progress";
    const totalMin = Math.floor(ms / 60000);
    const d = Math.floor(totalMin / 1440);
    const h = Math.floor((totalMin % 1440) / 60);
    const m = totalMin % 60;
    if (d > 0) return `${d}d ${h}h ${m}m`;
    return `${h}h ${m}m`;
  }

  function renderSchedule() {
    const sched = DATA.examSchedule;
    if (!sched) return;
    document.getElementById("scheduleSub").textContent = `${sched.campus} · ${sched.dates}`;
    const now = Date.now();
    const upcoming = sched.exams.find((ex) => new Date(ex.endIso).getTime() > now);

    const banner = document.getElementById("nextExamBanner");
    if (upcoming) {
      const diff = new Date(upcoming.startIso).getTime() - now;
      banner.innerHTML = `
        <div>
          <div class="next-exam-label">${diff > 0 ? "Next Scheduled Exam" : "Exam In Progress"}</div>
          <div class="next-exam-title">${escapeHtml(upcoming.courseTitle)}</div>
          <div class="next-exam-meta">${upcoming.dayLabel} &middot; ${upcoming.timeLabel} &middot; Room <strong>${upcoming.room}</strong></div>
        </div>
        <div class="countdown-box">${formatCountdown(diff)}</div>`;
    } else {
      banner.innerHTML = `<div><div class="next-exam-label">Final Exams</div><div class="next-exam-title">All Dec 15&ndash;18 departmental exams completed.</div></div>`;
    }

    const byDay = {};
    sched.exams.forEach((ex) => {
      if (!byDay[ex.dayLabel]) byDay[ex.dayLabel] = [];
      byDay[ex.dayLabel].push(ex);
    });

    const daysEl = document.getElementById("scheduleDays");
    const dayHtml = Object.entries(byDay).map(([day, list]) => {
      const cards = list.map((ex) => {
        const isDone = new Date(ex.endIso).getTime() <= now;
        const isNext = upcoming && upcoming.courseId === ex.courseId && upcoming.startIso === ex.startIso;
        return `
        <article class="exam-card glass ${isNext ? "is-next" : ""} ${isDone ? "is-done" : ""}">
          <div class="exam-time-room">
            <span class="badge">${ex.courseCode} &middot; ${ex.timeLabel}</span>
            <span class="room-chip">Room ${ex.room}</span>
          </div>
          <h3 class="exam-course-title">${escapeHtml(ex.courseTitle)}</h3>
          <div class="exam-actions">
            <button class="notes-toggle-btn" data-jump-course="${ex.courseId}" data-jump-view="reviewer">Reviewer</button>
            <button class="check-btn" data-jump-course="${ex.courseId}" data-jump-view="flashcards">Flashcards</button>
            <button class="check-btn" data-jump-course="${ex.courseId}" data-jump-view="quiz">Quiz</button>
          </div>
        </article>`;
      }).join("");
      return `<div class="day-group"><div class="day-heading">${day}</div><div class="exam-row-grid">${cards}</div></div>`;
    });

    dayHtml.push(`
      <div class="day-group">
        <div class="day-heading">Friday, December 18, 2026</div>
        <div class="glass exam-card"><span class="muted small">No BSCPE 3-1 departmental exams scheduled on Friday.</span></div>
      </div>`);

    daysEl.innerHTML = dayHtml.join("");

    document.getElementById("scheduleNotes").innerHTML = `
      <div class="notes-block-title">Reminders</div>
      <ul>${sched.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}</ul>
      <div class="small muted">${escapeHtml(sched.otherCoursesNote)}</div>`;
  }

  document.getElementById("scheduleDays").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-jump-course]");
    if (!btn) return;
    state.course = btn.dataset.jumpCourse;
    state.term = "all";
    state.fcIndex = 0;
    updateScopeLabel();
    refreshAll();
    switchView(btn.dataset.jumpView);
  });

  function refreshAll() {
    renderReviewer();
    renderFlashcards();
    updateQuizAvailability();
    renderFormulas();
    renderSchedule();
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  updateScopeLabel();
  updateStats();
  refreshAll();
})();
