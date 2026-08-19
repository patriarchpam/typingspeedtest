// =============================================
// TYPING SPEED TEST — Main Application Logic
// (with all 7 upgrades)
// =============================================

(function () {
  'use strict';

  // ---- State ----
  let passages = { easy: [], medium: [], hard: [] };
  let currentDifficulty = 'easy';
  let currentMode = 'timed'; // 'timed' | 'passage'
  let currentPassage = '';
  let appState = 'idle'; // 'idle' | 'running' | 'finished'

  let typedChars = []; // { expected, typed, correct }
  let cursorIndex = 0;
  let totalErrors = 0; // cumulative errors (even if corrected)
  let totalKeystrokes = 0;
  let timerInterval = null;
  let elapsedSeconds = 0;
  let timeLimit = 60;
  let confettiAnimationId = null;

  // ---- DOM Elements ----
  const $passageText = document.getElementById('passage-text');
  const $typingInput = document.getElementById('typing-input');
  const $startOverlay = document.getElementById('start-overlay');
  const $startBtn = document.getElementById('start-btn');
  const $restartActions = document.getElementById('actions-restart');
  const $restartBtn = document.getElementById('restart-btn');
  const $typingView = document.getElementById('typing-view');
  const $resultsScreen = document.getElementById('results-screen');
  const $headerSubtitle = document.getElementById('header-subtitle');
  const $srAnnouncer = document.getElementById('sr-announcer');

  // Progress bar
  const $progressBar = document.getElementById('progress-bar');
  const $progressBarFill = document.getElementById('progress-bar-fill');

  // Stats
  const $statWpm = document.getElementById('stat-wpm');
  const $statAccuracy = document.getElementById('stat-accuracy');
  const $statTime = document.getElementById('stat-time');

  // Personal Best
  const $pbValue = document.getElementById('pb-value');

  // Results
  const $resultsTitle = document.getElementById('results-title');
  const $resultsSubtitle = document.getElementById('results-subtitle');
  const $resultsWpm = document.getElementById('results-wpm');
  const $resultsAccuracy = document.getElementById('results-accuracy');
  const $resultsCharacters = document.getElementById('results-characters');
  const $resultsActionBtn = document.getElementById('results-action-btn');
  const $resultsIconCompleted = document.getElementById('results-icon-completed');
  const $resultsIconNewPb = document.getElementById('results-icon-new-pb');
  const $confettiCanvas = document.getElementById('confetti-canvas');
  const $decoStar1 = document.getElementById('deco-star-1');
  const $decoStar2 = document.getElementById('deco-star-2');

  // History
  const $historySection = document.getElementById('history-section');
  const $sparklineCanvas = document.getElementById('sparkline-canvas');

  // Controls — Desktop pills
  const $pillBtns = document.querySelectorAll('.pill-btn');

  // Controls — Mobile dropdowns
  const $dropdownDifficulty = document.getElementById('dropdown-difficulty');
  const $dropdownMode = document.getElementById('dropdown-mode');
  const $triggerDifficulty = document.getElementById('trigger-difficulty');
  const $triggerMode = document.getElementById('trigger-mode');
  const $triggerDifficultyLabel = document.getElementById('trigger-difficulty-label');
  const $triggerModeLabel = document.getElementById('trigger-mode-label');

  // ---- Screen Reader Announcements ----
  function announce(message) {
    $srAnnouncer.textContent = '';
    // Force a DOM reflow so the screen reader picks up the new text
    void $srAnnouncer.offsetHeight;
    $srAnnouncer.textContent = message;
  }

  // ---- Load Data ----
  async function loadPassages() {
    try {
      const res = await fetch('./data.json');
      passages = await res.json();
      selectRandomPassage();
    } catch (err) {
      console.error('Failed to load passages:', err);
      currentPassage = 'The quick brown fox jumps over the lazy dog.';
      renderPassage();
    }
  }

  // ---- Passage Selection & Rendering ----
  function selectRandomPassage() {
    const pool = passages[currentDifficulty];
    if (!pool || pool.length === 0) return;
    const idx = Math.floor(Math.random() * pool.length);
    currentPassage = pool[idx].text;
    renderPassage();
  }

  function renderPassage() {
    $passageText.innerHTML = '';
    currentPassage.split('').forEach((char, i) => {
      const span = document.createElement('span');
      span.classList.add('char');
      span.textContent = char;
      if (i === 0 && appState === 'running') {
        span.classList.add('char--current');
      }
      $passageText.appendChild(span);
    });
  }

  function fadePassageAndReload() {
    $passageText.classList.add('is-fading');
    setTimeout(() => {
      selectRandomPassage();
      $passageText.classList.remove('is-fading');
    }, 250);
  }

  function updatePassageDisplay() {
    const chars = $passageText.querySelectorAll('.char');
    chars.forEach((span, i) => {
      span.classList.remove('char--correct', 'char--incorrect', 'char--current');
      if (i < cursorIndex) {
        if (typedChars[i] && typedChars[i].correct) {
          span.classList.add('char--correct');
        } else {
          span.classList.add('char--incorrect');
        }
      } else if (i === cursorIndex) {
        span.classList.add('char--current');
      }
    });
  }

  // ---- Progress Bar ----
  function updateProgressBar() {
    if (!currentPassage.length) return;
    const pct = Math.min((cursorIndex / currentPassage.length) * 100, 100);
    $progressBarFill.style.width = pct + '%';
  }

  // ---- Stats Calculation ----
  function calculateWPM() {
    if (elapsedSeconds === 0) return 0;
    const correctChars = typedChars.filter(c => c.correct).length;
    const minutes = elapsedSeconds / 60;
    return Math.round((correctChars / 5) / minutes);
  }

  function calculateAccuracy() {
    if (totalKeystrokes === 0) return 100;
    const correctCount = typedChars.filter(c => c.correct).length;
    return Math.round((correctCount / totalKeystrokes) * 100);
  }

  function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  function updateStatsDisplay() {
    const wpm = calculateWPM();
    const accuracy = calculateAccuracy();

    $statWpm.textContent = wpm;
    $statAccuracy.textContent = accuracy + '%';
    if (accuracy < 100) {
      $statAccuracy.classList.add('stat__value--warning');
    } else {
      $statAccuracy.classList.remove('stat__value--warning');
    }

    if (currentMode === 'timed') {
      const remaining = Math.max(0, timeLimit - elapsedSeconds);
      $statTime.textContent = formatTime(remaining);
    } else {
      $statTime.textContent = formatTime(elapsedSeconds);
    }
  }

  // ---- Timer ----
  function startTimer() {
    timerInterval = setInterval(() => {
      elapsedSeconds++;
      updateStatsDisplay();

      // Screen reader time warnings in timed mode
      if (currentMode === 'timed') {
        const remaining = timeLimit - elapsedSeconds;
        if (remaining === 30) announce('30 seconds remaining');
        if (remaining === 10) announce('10 seconds remaining');
        if (remaining <= 0) endTest();
      }
    }, 1000);
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  // ---- Test Lifecycle ----
  function startTest() {
    if (appState === 'running') return;
    appState = 'running';

    // Reset counters
    typedChars = [];
    cursorIndex = 0;
    totalErrors = 0;
    totalKeystrokes = 0;
    elapsedSeconds = 0;

    // UI transitions
    $startOverlay.classList.add('is-hidden');
    $passageText.classList.remove('is-blurred');
    $restartActions.classList.remove('is-hidden');
    $progressBar.classList.add('is-visible');
    $progressBarFill.style.width = '0%';

    // Focus the hidden input
    $typingInput.value = '';
    $typingInput.focus();

    // Render passage with cursor at position 0
    renderPassage();
    updatePassageDisplay();
    updateStatsDisplay();

    // Start timer
    startTimer();

    // Screen reader announcement
    announce('Typing test started. Begin typing.');
  }

  function endTest() {
    if (appState === 'finished') return;
    appState = 'finished';
    stopTimer();

    const wpm = calculateWPM();
    const accuracy = calculateAccuracy();
    const correctChars = typedChars.filter(c => c.correct).length;
    const incorrectChars = typedChars.filter(c => !c.correct).length;

    // Determine result type using per-difficulty PBs
    const personalBest = getPersonalBest(currentDifficulty);
    let resultType = 'normal';

    if (personalBest === null) {
      resultType = 'baseline';
      setPersonalBest(currentDifficulty, wpm);
    } else if (wpm > personalBest) {
      resultType = 'new-pb';
      setPersonalBest(currentDifficulty, wpm);
    }

    // Save to session history
    saveSessionResult(wpm, accuracy, currentDifficulty, currentMode);

    // Show results with smooth transition
    showResultsWithTransition(resultType, wpm, accuracy, correctChars, incorrectChars);
  }

  function resetTest() {
    appState = 'idle';
    stopTimer();
    stopConfetti();

    typedChars = [];
    cursorIndex = 0;
    totalErrors = 0;
    totalKeystrokes = 0;
    elapsedSeconds = 0;

    // Select new passage with fade
    fadePassageAndReload();

    // UI reset
    $passageText.classList.add('is-blurred');
    $startOverlay.classList.remove('is-hidden');
    $restartActions.classList.add('is-hidden');
    $progressBar.classList.remove('is-visible');
    $progressBarFill.style.width = '0%';
    $typingView.classList.remove('is-hidden', 'is-fading-out');
    $resultsScreen.classList.remove('is-visible');
    $confettiCanvas.classList.add('is-hidden');

    $typingInput.value = '';

    // Reset stats display
    $statWpm.textContent = '0';
    $statAccuracy.textContent = '100%';
    $statAccuracy.classList.remove('stat__value--warning');
    if (currentMode === 'timed') {
      $statTime.textContent = formatTime(timeLimit);
    } else {
      $statTime.textContent = '0:00';
    }

    updateSubtitle();
    updatePBDisplay();

    // Focus management — put focus on start button
    setTimeout(() => $startBtn.focus(), 300);

    announce('Test reset. Press start or begin typing to start a new test.');
  }

  // ---- Smooth View Transition ----
  function showResultsWithTransition(type, wpm, accuracy, correctChars, incorrectChars) {
    // Fade out typing view
    $typingView.classList.add('is-fading-out');

    setTimeout(() => {
      $typingView.classList.add('is-hidden');
      $typingView.classList.remove('is-fading-out');
      showResults(type, wpm, accuracy, correctChars, incorrectChars);

      // Focus management — move focus to results action button
      setTimeout(() => $resultsActionBtn.focus(), 500);
    }, 250);
  }

  // ---- Typing Handler ----
  function handleTyping(e) {
    if (appState !== 'running') return;

    // Handle backspace
    if (e.inputType === 'deleteContentBackward') {
      if (cursorIndex > 0) {
        cursorIndex--;
        typedChars.pop();
      }
      updatePassageDisplay();
      updateStatsDisplay();
      updateProgressBar();
      $typingInput.value = '';
      return;
    }

    // Get the typed character
    const data = e.data;
    if (!data) return;

    const typedChar = data[data.length - 1];
    const expectedChar = currentPassage[cursorIndex];

    if (cursorIndex >= currentPassage.length) return;

    const isCorrect = typedChar === expectedChar;
    typedChars.push({ expected: expectedChar, typed: typedChar, correct: isCorrect });
    totalKeystrokes++;

    if (!isCorrect) {
      totalErrors++;
    }

    cursorIndex++;

    updatePassageDisplay();
    updateStatsDisplay();
    updateProgressBar();

    $typingInput.value = '';

    // Check if passage is complete
    if (cursorIndex >= currentPassage.length) {
      endTest();
    }
  }

  // ---- Results Screen ----
  function showResults(type, wpm, accuracy, correctChars, incorrectChars) {
    $resultsScreen.classList.add('is-visible');

    // Set stats
    $resultsWpm.textContent = wpm;
    $resultsAccuracy.textContent = accuracy + '%';
    $resultsCharacters.innerHTML = `<span>${correctChars}</span>/<span>${incorrectChars}</span>`;

    // Show/hide decorative elements based on result type
    if (type === 'baseline') {
      $resultsTitle.textContent = 'Baseline Established!';
      $resultsSubtitle.textContent = "You've set the bar. Now the real challenge begins—time to beat it.";
      $resultsActionBtn.querySelector('.action-btn__icon').previousSibling.textContent = 'Beat This Score ';
      $resultsIconCompleted.style.display = '';
      $resultsIconNewPb.style.display = 'none';
      $confettiCanvas.classList.add('is-hidden');
      $decoStar1.style.display = '';
      $decoStar2.style.display = '';
      announce(`Baseline established! ${wpm} words per minute with ${accuracy}% accuracy.`);
    } else if (type === 'new-pb') {
      $resultsTitle.textContent = 'High Score Smashed!';
      $resultsSubtitle.textContent = "You're getting faster. That was incredible typing.";
      $resultsActionBtn.querySelector('.action-btn__icon').previousSibling.textContent = 'Beat This Score ';
      $resultsIconCompleted.style.display = 'none';
      $resultsIconNewPb.style.display = '';
      $decoStar1.style.display = 'none';
      $decoStar2.style.display = 'none';
      // Launch confetti!
      launchConfetti();
      announce(`New personal best! ${wpm} words per minute with ${accuracy}% accuracy. High score smashed!`);
    } else {
      $resultsTitle.textContent = 'Test Complete!';
      $resultsSubtitle.textContent = 'Solid run. Keep pushing to beat your high score.';
      $resultsActionBtn.querySelector('.action-btn__icon').previousSibling.textContent = 'Go Again ';
      $resultsIconCompleted.style.display = '';
      $resultsIconNewPb.style.display = 'none';
      $confettiCanvas.classList.add('is-hidden');
      $decoStar1.style.display = '';
      $decoStar2.style.display = '';
      announce(`Test complete. ${wpm} words per minute with ${accuracy}% accuracy.`);
    }

    updatePBDisplay();
    renderSparkline();
  }

  // =============================================
  // CONFETTI PARTICLE ENGINE (Canvas-based)
  // =============================================

  const CONFETTI_COLORS = [
    '#2b8ff2', // blue
    '#4dd67b', // green
    '#f4dc73', // yellow
    '#d84a4a', // red
    '#e8517e', // pink
  ];

  let confettiParticles = [];

  function launchConfetti() {
    // Check reduced motion preference
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    $confettiCanvas.classList.remove('is-hidden');
    $confettiCanvas.width = window.innerWidth;
    $confettiCanvas.height = window.innerHeight;
    const ctx = $confettiCanvas.getContext('2d');

    confettiParticles = [];

    // Create 100 particles
    for (let i = 0; i < 100; i++) {
      confettiParticles.push({
        x: Math.random() * $confettiCanvas.width,
        y: $confettiCanvas.height + Math.random() * 200, // start below screen
        w: Math.random() * 8 + 4,
        h: Math.random() * 4 + 2,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        vx: (Math.random() - 0.5) * 3,
        vy: -(Math.random() * 12 + 6), // shoot upward
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 10,
        gravity: 0.12 + Math.random() * 0.08,
        opacity: 1,
        decay: 0.003 + Math.random() * 0.002,
      });
    }

    function animateConfetti() {
      ctx.clearRect(0, 0, $confettiCanvas.width, $confettiCanvas.height);

      let stillAlive = false;

      for (const p of confettiParticles) {
        p.vy += p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.rotationSpeed;
        p.opacity -= p.decay;

        if (p.opacity <= 0) continue;
        stillAlive = true;

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.opacity);
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      if (stillAlive) {
        confettiAnimationId = requestAnimationFrame(animateConfetti);
      } else {
        ctx.clearRect(0, 0, $confettiCanvas.width, $confettiCanvas.height);
        $confettiCanvas.classList.add('is-hidden');
      }
    }

    confettiAnimationId = requestAnimationFrame(animateConfetti);
  }

  function stopConfetti() {
    if (confettiAnimationId) {
      cancelAnimationFrame(confettiAnimationId);
      confettiAnimationId = null;
    }
    confettiParticles = [];
    if ($confettiCanvas) {
      const ctx = $confettiCanvas.getContext('2d');
      ctx.clearRect(0, 0, $confettiCanvas.width, $confettiCanvas.height);
      $confettiCanvas.classList.add('is-hidden');
    }
  }

  // =============================================
  // PER-DIFFICULTY PERSONAL BESTS (localStorage)
  // =============================================

  function getPersonalBest(difficulty) {
    const key = `typing-speed-test-pb-${difficulty || currentDifficulty}`;
    const val = localStorage.getItem(key);
    return val !== null ? parseInt(val, 10) : null;
  }

  function setPersonalBest(difficulty, wpm) {
    const key = `typing-speed-test-pb-${difficulty}`;
    localStorage.setItem(key, wpm.toString());
  }

  function updatePBDisplay() {
    const pb = getPersonalBest(currentDifficulty);
    if (pb !== null) {
      $pbValue.textContent = pb;
    } else {
      $pbValue.textContent = '--';
    }
  }

  // =============================================
  // SESSION HISTORY (localStorage)
  // =============================================

  const HISTORY_KEY = 'typing-speed-test-history';
  const MAX_HISTORY = 10;

  function getSessionHistory() {
    try {
      const data = localStorage.getItem(HISTORY_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  function saveSessionResult(wpm, accuracy, difficulty, mode) {
    const history = getSessionHistory();
    history.push({
      wpm,
      accuracy,
      difficulty,
      mode,
      timestamp: Date.now(),
    });
    // Keep only the last MAX_HISTORY entries
    while (history.length > MAX_HISTORY) {
      history.shift();
    }
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  }

  // =============================================
  // SPARKLINE CHART
  // =============================================

  function renderSparkline() {
    const history = getSessionHistory();

    if (history.length < 2) {
      $historySection.style.display = 'none';
      return;
    }

    $historySection.style.display = '';

    const canvas = $sparklineCanvas;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    const padding = 8;

    ctx.clearRect(0, 0, width, height);

    const wpmValues = history.map(h => h.wpm);
    const minWpm = Math.max(0, Math.min(...wpmValues) - 5);
    const maxWpm = Math.max(...wpmValues) + 5;
    const range = maxWpm - minWpm || 1;

    const stepX = (width - padding * 2) / (wpmValues.length - 1);

    // Draw gradient fill
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, 'hsla(210, 100%, 65%, 0.3)');
    gradient.addColorStop(1, 'hsla(210, 100%, 65%, 0.0)');

    ctx.beginPath();
    ctx.moveTo(padding, height - padding);

    for (let i = 0; i < wpmValues.length; i++) {
      const x = padding + i * stepX;
      const y = height - padding - ((wpmValues[i] - minWpm) / range) * (height - padding * 2);
      if (i === 0) {
        ctx.lineTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }

    ctx.lineTo(padding + (wpmValues.length - 1) * stepX, height - padding);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    // Draw line
    ctx.beginPath();
    for (let i = 0; i < wpmValues.length; i++) {
      const x = padding + i * stepX;
      const y = height - padding - ((wpmValues[i] - minWpm) / range) * (height - padding * 2);
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.strokeStyle = 'hsl(210, 100%, 65%)';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // Draw dots
    for (let i = 0; i < wpmValues.length; i++) {
      const x = padding + i * stepX;
      const y = height - padding - ((wpmValues[i] - minWpm) / range) * (height - padding * 2);

      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = i === wpmValues.length - 1 ? 'hsl(140, 63%, 57%)' : 'hsl(210, 100%, 65%)';
      ctx.fill();
    }

    // Label last value
    const lastX = padding + (wpmValues.length - 1) * stepX;
    const lastY = height - padding - ((wpmValues[wpmValues.length - 1] - minWpm) / range) * (height - padding * 2);
    ctx.font = '600 10px Sora, sans-serif';
    ctx.fillStyle = 'hsl(140, 63%, 57%)';
    ctx.textAlign = 'center';
    ctx.fillText(wpmValues[wpmValues.length - 1], lastX, lastY - 8);
  }

  // ---- Subtitle updater ----
  function updateSubtitle() {
    if (currentMode === 'timed') {
      $headerSubtitle.textContent = 'Type as fast as you can in 60 seconds';
    } else {
      $headerSubtitle.textContent = 'Complete the passage as fast as you can';
    }
  }

  // ---- Controls: Difficulty ----
  function setDifficulty(difficulty) {
    currentDifficulty = difficulty;

    // Update desktop pills
    document.querySelectorAll('[data-difficulty]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.difficulty === difficulty);
      if (btn.hasAttribute('aria-selected')) {
        btn.setAttribute('aria-selected', btn.dataset.difficulty === difficulty);
      }
    });

    // Update mobile dropdown label
    const labels = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
    $triggerDifficultyLabel.textContent = labels[difficulty];

    // Close dropdown
    $dropdownDifficulty.classList.remove('is-open');
    $triggerDifficulty.setAttribute('aria-expanded', 'false');

    // Update PB display for new difficulty
    updatePBDisplay();

    // Reset test with new passage
    if (appState === 'running') {
      resetTest();
    } else {
      fadePassageAndReload();
    }
  }

  // ---- Controls: Mode ----
  function setMode(mode) {
    currentMode = mode;

    // Update desktop pills
    document.querySelectorAll('[data-mode]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.mode === mode);
      if (btn.hasAttribute('aria-selected')) {
        btn.setAttribute('aria-selected', btn.dataset.mode === mode);
      }
    });

    // Update mobile dropdown label
    const labels = { timed: 'Timed (60s)', passage: 'Passage' };
    $triggerModeLabel.textContent = labels[mode];

    // Close dropdown
    $dropdownMode.classList.remove('is-open');
    $triggerMode.setAttribute('aria-expanded', 'false');

    // Update time display
    if (mode === 'timed') {
      $statTime.textContent = formatTime(timeLimit);
    } else {
      $statTime.textContent = '0:00';
    }

    updateSubtitle();

    // Reset test
    if (appState === 'running') {
      resetTest();
    }
  }

  // ---- Event Listeners ----
  function initEventListeners() {
    // Start button
    $startBtn.addEventListener('click', () => {
      startTest();
    });

    // Click on passage to start
    $passageText.addEventListener('click', () => {
      if (appState === 'idle') {
        startTest();
      } else if (appState === 'running') {
        $typingInput.focus();
      }
    });

    // Typing input
    $typingInput.addEventListener('input', handleTyping);

    // Keep focus on input while typing + keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      // Escape = restart from any state
      if (e.key === 'Escape') {
        e.preventDefault();
        if (appState === 'running' || appState === 'finished') {
          resetTest();
        }
        return;
      }

      // Tab on results = restart (prevent default tab behavior)
      if (e.key === 'Tab' && appState === 'finished') {
        e.preventDefault();
        resetTest();
        return;
      }

      // Start typing from idle with any printable character
      if (appState === 'idle' && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        startTest();
        return;
      }

      if (appState === 'running') {
        $typingInput.focus();
      }
    });

    // Restart button
    $restartBtn.addEventListener('click', resetTest);

    // Results action button
    $resultsActionBtn.addEventListener('click', resetTest);

    // Desktop pill buttons
    $pillBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.difficulty) {
          setDifficulty(btn.dataset.difficulty);
        } else if (btn.dataset.mode) {
          setMode(btn.dataset.mode);
        }
      });
    });

    // Mobile dropdown triggers
    $triggerDifficulty.addEventListener('click', () => {
      const isOpen = $dropdownDifficulty.classList.toggle('is-open');
      $triggerDifficulty.setAttribute('aria-expanded', isOpen);
      $dropdownMode.classList.remove('is-open');
      $triggerMode.setAttribute('aria-expanded', 'false');
    });

    $triggerMode.addEventListener('click', () => {
      const isOpen = $dropdownMode.classList.toggle('is-open');
      $triggerMode.setAttribute('aria-expanded', isOpen);
      $dropdownDifficulty.classList.remove('is-open');
      $triggerDifficulty.setAttribute('aria-expanded', 'false');
    });

    // Mobile dropdown options
    document.querySelectorAll('#menu-difficulty .control-dropdown__option').forEach(opt => {
      opt.addEventListener('click', () => {
        setDifficulty(opt.dataset.difficulty);
      });
    });

    document.querySelectorAll('#menu-mode .control-dropdown__option').forEach(opt => {
      opt.addEventListener('click', () => {
        setMode(opt.dataset.mode);
      });
    });

    // Close dropdowns when clicking outside
    document.addEventListener('click', (e) => {
      if (!$dropdownDifficulty.contains(e.target)) {
        $dropdownDifficulty.classList.remove('is-open');
        $triggerDifficulty.setAttribute('aria-expanded', 'false');
      }
      if (!$dropdownMode.contains(e.target)) {
        $dropdownMode.classList.remove('is-open');
        $triggerMode.setAttribute('aria-expanded', 'false');
      }
    });

    // Resize confetti canvas if window resizes during animation
    window.addEventListener('resize', () => {
      if (!$confettiCanvas.classList.contains('is-hidden')) {
        $confettiCanvas.width = window.innerWidth;
        $confettiCanvas.height = window.innerHeight;
      }
    });
  }

  // ---- Initialize ----
  function init() {
    updatePBDisplay();
    updateSubtitle();
    if (currentMode === 'timed') {
      $statTime.textContent = formatTime(timeLimit);
    }
    initEventListeners();
    loadPassages();
  }

  // Wait for DOM
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
