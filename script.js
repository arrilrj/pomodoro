const STORAGE_KEY = "petal-pomodoro-state-v1";
const SOUND_PRESETS = {
  "soft-chime": [
    { frequency: 660, startAt: 0, duration: 0.45, volume: 0.12 },
    { frequency: 780, startAt: 0.18, duration: 0.55, volume: 0.11 },
  ],
  bell: [
    { frequency: 523.25, startAt: 0, duration: 0.28, volume: 0.15 },
    { frequency: 659.25, startAt: 0.18, duration: 0.35, volume: 0.13 },
    { frequency: 783.99, startAt: 0.42, duration: 0.7, volume: 0.12 },
  ],
  piano: [
    { frequency: 392, startAt: 0, duration: 0.5, volume: 0.09 },
    { frequency: 523.25, startAt: 0.25, duration: 0.62, volume: 0.08 },
    { frequency: 659.25, startAt: 0.55, duration: 0.75, volume: 0.08 },
  ],
  kawaii: [
    { frequency: 740, startAt: 0, duration: 0.12, volume: 0.11 },
    { frequency: 840, startAt: 0.2, duration: 0.12, volume: 0.11 },
    { frequency: 960, startAt: 0.4, duration: 0.16, volume: 0.1 },
    { frequency: 760, startAt: 0.75, duration: 0.32, volume: 0.08 },
  ],
};

function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

const defaultSettings = {
  focus: 25,
  shortBreak: 5,
  longBreak: 15,
  theme: "pastel",
  soundPreset: "soft-chime",
  accentColor: "#8f7abf",
};

const state = {
  mode: "focus",
  remainingSeconds: defaultSettings.focus * 60,
  isRunning: false,
  intervalId: null,
  completedFocusSessions: 0,
  warningIssued: false,
  soundEnabled: true,
  tasks: [],
  streakCount: 0,
  lastActiveDate: getTodayKey(),
  theme: defaultSettings.theme,
  soundPreset: defaultSettings.soundPreset,
  accentColor: defaultSettings.accentColor,
  sessionHistory: [],
  isFocusMode: false,
  lastCompletedFocusAt: 0,
};

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;

    const saved = JSON.parse(raw);
    if (saved.focus) defaultSettings.focus = clamp(Number(saved.focus), 1, 60);
    if (saved.shortBreak) defaultSettings.shortBreak = clamp(Number(saved.shortBreak), 1, 30);
    if (saved.longBreak) defaultSettings.longBreak = clamp(Number(saved.longBreak), 1, 30);
    if (typeof saved.soundEnabled === "boolean") state.soundEnabled = saved.soundEnabled;
    if (typeof saved.completedFocusSessions === "number") state.completedFocusSessions = saved.completedFocusSessions;
    if (typeof saved.streakCount === "number") state.streakCount = saved.streakCount;
    if (Array.isArray(saved.tasks)) state.tasks = saved.tasks.slice(0, 10);
    if (typeof saved.lastActiveDate === "string") state.lastActiveDate = saved.lastActiveDate;
    if (Array.isArray(saved.sessionHistory)) state.sessionHistory = saved.sessionHistory.filter((entry) => Number.isFinite(entry));
    if (typeof saved.theme === "string") state.theme = saved.theme;
    if (typeof saved.soundPreset === "string") state.soundPreset = saved.soundPreset;
    if (typeof saved.accentColor === "string") state.accentColor = saved.accentColor;
    if (typeof saved.isFocusMode === "boolean") state.isFocusMode = false;
    if (saved.remainingSeconds) state.remainingSeconds = clamp(Number(saved.remainingSeconds), 0, getModeDuration(saved.mode || state.mode));
  } catch (error) {
    console.warn("Failed to load saved timer state", error);
  }
}

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const value = clean.length === 3 ? clean.split("").map((char) => char + char).join("") : clean;
  const numeric = Number.parseInt(value, 16);
  return {
    r: (numeric >> 16) & 255,
    g: (numeric >> 8) & 255,
    b: numeric & 255,
  };
}

function rgbToHex(r, g, b) {
  return `#${[r, g, b].map((channel) => clamp(channel, 0, 255).toString(16).padStart(2, "0")).join("")}`;
}

function mixHex(base, target, weight) {
  const a = hexToRgb(base);
  const b = hexToRgb(target);
  const ratio = clamp(weight, 0, 1);
  const r = Math.round(a.r * (1 - ratio) + b.r * ratio);
  const g = Math.round(a.g * (1 - ratio) + b.g * ratio);
  const bValue = Math.round(a.b * (1 - ratio) + b.b * ratio);
  return rgbToHex(r, g, bValue);
}

function getModeDuration(mode) {
  if (mode === "focus") return defaultSettings.focus * 60;
  if (mode === "shortBreak") return defaultSettings.shortBreak * 60;
  return defaultSettings.longBreak * 60;
}

loadSettings();

const timeDisplay = document.getElementById("timeDisplay");
const modeLabel = document.getElementById("modeLabel");
const roundCounter = document.getElementById("roundCounter");
const timerRing = document.getElementById("timerRing");
const focusMinutesInput = document.getElementById("focusMinutes");
const breakMinutesInput = document.getElementById("breakMinutes");
const soundToggleButton = document.getElementById("soundToggle");
const mascotStage = document.querySelector(".mascot-stage");
const animeGirl = document.querySelector(".anime-girl");
const taskInput = document.getElementById("taskInput");
const addTaskButton = document.getElementById("addTask");
const taskList = document.getElementById("taskList");
const themeSelect = document.getElementById("themeSelect");
const accentColorInput = document.getElementById("accentColor");
const soundPresetSelect = document.getElementById("soundPreset");
const focusModeToggle = document.getElementById("focusModeToggle");
const returnButton = document.getElementById("returnButton");
const todaySessionsEl = document.getElementById("todaySessions");
const weekFocusBlocksEl = document.getElementById("weekFocusBlocks");
const pageShell = document.querySelector(".page-shell");
const mascotStageSize = { width: 180, height: 170 };

const modeButtons = [...document.querySelectorAll(".mode-button")];
const startPauseButton = document.getElementById("startPause");
const resetButton = document.getElementById("reset");

function persistState() {
  const payload = {
    focus: defaultSettings.focus,
    shortBreak: defaultSettings.shortBreak,
    longBreak: defaultSettings.longBreak,
    theme: state.theme,
    soundPreset: state.soundPreset,
    accentColor: state.accentColor,
    soundEnabled: state.soundEnabled,
    completedFocusSessions: state.completedFocusSessions,
    tasks: state.tasks,
    streakCount: state.streakCount,
    lastActiveDate: state.lastActiveDate,
    mode: state.mode,
    remainingSeconds: state.remainingSeconds,
    sessionHistory: state.sessionHistory,
  };

  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function updateModeButtonState() {
  modeButtons.forEach((button) => {
    const isActive = button.dataset.mode === state.mode;
    button.classList.toggle("active", isActive);
  });
}

function updateSessionHistory() {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()).getTime();
  const todayCount = state.sessionHistory.filter((timestamp) => timestamp >= startOfToday).length;
  const weekCount = state.sessionHistory.filter((timestamp) => timestamp >= startOfWeek).length;

  todaySessionsEl.textContent = `${todayCount} ${todayCount === 1 ? "session" : "sessions"}`;
  weekFocusBlocksEl.textContent = `${weekCount} focus blocks`;
}

function updateMascotMood() {
  if (Date.now() - state.lastCompletedFocusAt < 4000 && !state.isRunning && state.mode === "focus") {
    animeGirl.dataset.mood = "done";
    return;
  }

  if (state.mode === "shortBreak" || state.mode === "longBreak") {
    animeGirl.dataset.mood = "break";
    return;
  }

  animeGirl.dataset.mood = "focus";
}

function updateDisplay() {
  timeDisplay.textContent = formatTime(state.remainingSeconds);
  roundCounter.textContent = String(Math.min(state.completedFocusSessions + 1, 4));
  const dashboardStreak = document.getElementById("dashboardStreak");
  if (dashboardStreak) dashboardStreak.textContent = `${state.streakCount} ${state.streakCount === 1 ? "day" : "days"}`;

  if (state.mode === "focus") {
    modeLabel.textContent = "Focus";
  } else if (state.mode === "shortBreak") {
    modeLabel.textContent = "Break";
  } else {
    modeLabel.textContent = "Long break";
  }

  const progress = Math.min(Math.max(getProgressPercent(), 0), 100);
  timerRing.style.setProperty("--progress", progress.toFixed(2));
  updateModeButtonState();
  updateSessionHistory();
  updateMascotMood();
  document.body.classList.toggle("is-running", state.isRunning);
  persistState();
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getProgressPercent() {
  const duration = getModeDuration(state.mode);
  return ((duration - state.remainingSeconds) / duration) * 100;
}

function petMascot() {
  animeGirl.classList.remove("is-petted");
  void animeGirl.offsetWidth;
  animeGirl.classList.add("is-petted");

  setTimeout(() => {
    updateDisplay();
  }, 900);
}

function stopTimer() {
  if (state.intervalId) {
    clearInterval(state.intervalId);
    state.intervalId = null;
  }
  state.isRunning = false;
  startPauseButton.textContent = "Start";
}

function switchMode(nextMode) {
  stopTimer();
  state.mode = nextMode;
  state.remainingSeconds = getModeDuration(nextMode);
  state.warningIssued = false;
  updateDisplay();
}

function playTone(audioContext, frequency, startAt, duration, volume) {
  const gainNode = audioContext.createGain();
  const oscillator = audioContext.createOscillator();

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime + startAt);

  gainNode.gain.setValueAtTime(0.0001, audioContext.currentTime + startAt);
  gainNode.gain.exponentialRampToValueAtTime(volume, audioContext.currentTime + startAt + 0.03);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + startAt + duration);

  oscillator.connect(gainNode);
  gainNode.connect(audioContext.destination);

  oscillator.start(audioContext.currentTime + startAt);
  oscillator.stop(audioContext.currentTime + startAt + duration);
}

function setSoundEnabled(enabled) {
  state.soundEnabled = enabled;
  soundToggleButton.textContent = enabled ? "🔊" : "🔇";
  soundToggleButton.setAttribute("aria-pressed", String(enabled));
  soundToggleButton.title = enabled ? "Sound on" : "Sound off";
  persistState();
}

function playWarningSound() {
  if (!state.soundEnabled) return;

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  const audioContext = new AudioCtx();
  playTone(audioContext, 440, 0, 0.18, 0.12);
  playTone(audioContext, 370, 0.22, 0.18, 0.1);

  setTimeout(() => audioContext.close().catch(() => {}), 700);
}

function getSoundSequence(type) {
  return SOUND_PRESETS[type] || SOUND_PRESETS["soft-chime"];
}

function playFinishSound() {
  if (!state.soundEnabled) return;

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  const audioContext = new AudioCtx();
  const sequence = getSoundSequence(state.soundPreset);

  sequence.forEach((tone) => {
    playTone(audioContext, tone.frequency, tone.startAt, tone.duration, tone.volume);
  });

  setTimeout(() => audioContext.close().catch(() => {}), 2200);
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.textContent = message;
  toast.style.position = "fixed";
  toast.style.left = "50%";
  toast.style.bottom = "22px";
  toast.style.transform = "translateX(-50%) translateY(18px)";
  toast.style.minWidth = "220px";
  toast.style.maxWidth = "min(90vw, 360px)";
  toast.style.padding = "12px 16px";
  toast.style.borderRadius = "999px";
  toast.style.background = "rgba(93, 77, 130, 0.94)";
  toast.style.color = "#fff";
  toast.style.fontWeight = "700";
  toast.style.letterSpacing = "0.02em";
  toast.style.boxShadow = "0 18px 30px rgba(86, 69, 117, 0.18)";
  toast.style.opacity = "0";
  toast.style.transition = "opacity 0.25s ease, transform 0.25s ease";
  toast.style.zIndex = "30";
  toast.style.textAlign = "center";

  document.body.appendChild(toast);

  requestAnimationFrame(() => {
    toast.style.opacity = "1";
    toast.style.transform = "translateX(-50%) translateY(0)";
  });

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(-50%) translateY(18px)";
    setTimeout(() => toast.remove(), 300);
  }, 2200);
}

function triggerSessionAlert() {
  const message = state.mode === "focus" ? "Time to focus!" : "Break time!";

  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(message);
  }

  playFinishSound();
  showToast(message);
}

function triggerWarningAlert() {
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification("5 seconds left!");
  }

  playWarningSound();
  showToast("5 seconds left!");
}

function advanceCycle() {
  if (state.mode === "focus") {
    state.completedFocusSessions += 1;
    state.streakCount = state.completedFocusSessions;
    state.sessionHistory.push(Date.now());
    state.lastCompletedFocusAt = Date.now();

    if (state.completedFocusSessions % 4 === 0) {
      state.mode = "longBreak";
    } else {
      state.mode = "shortBreak";
    }
  } else {
    state.mode = "focus";
  }

  state.remainingSeconds = getModeDuration(state.mode);
  state.warningIssued = false;
  state.lastActiveDate = getTodayKey();
  updateDisplay();
  triggerSessionAlert();
}

function tick() {
  if (state.remainingSeconds > 0 && state.remainingSeconds <= 5 && !state.warningIssued) {
    state.warningIssued = true;
    triggerWarningAlert();
  }

  if (state.remainingSeconds > 0) {
    state.remainingSeconds -= 1;
    updateDisplay();
    return;
  }

  advanceCycle();
}

function setFocusMode(enabled) {
  state.isFocusMode = enabled;
  pageShell.classList.toggle("focus-mode-active", enabled);
  focusModeToggle.textContent = enabled ? "Exit focus mode" : "Focus mode";
  focusModeToggle.setAttribute("aria-pressed", String(enabled));
  returnButton.textContent = enabled ? "Dashboard" : "Back";
  returnButton.hidden = !enabled;
  persistState();
}

function startTimer() {
  if (state.isRunning) {
    stopTimer();
    return;
  }

  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission().catch(() => {});
  }

  state.isRunning = true;
  state.warningIssued = false;
  startPauseButton.textContent = "Pause";
  state.intervalId = setInterval(tick, 1000);
  setFocusMode(state.isFocusMode);
  updateDisplay();
}

function resetTimer() {
  stopTimer();
  state.completedFocusSessions = 0;
  state.streakCount = 0;
  state.mode = "focus";
  state.remainingSeconds = defaultSettings.focus * 60;
  state.warningIssued = false;
  state.lastCompletedFocusAt = 0;
  updateDisplay();
}

function updateDurationInputValue(stepKey, value) {
  const sanitized = clamp(value, 1, stepKey === "focus" ? 60 : 30);

  if (stepKey === "focus") {
    focusMinutesInput.value = String(sanitized);
  } else {
    breakMinutesInput.value = String(sanitized);
  }

  return sanitized;
}

function adjustDuration(stepKey, direction) {
  const nextValue = direction === "up" ? 1 : -1;
  const currentValue = Number(defaultSettings[stepKey]);
  const updatedValue = clamp(currentValue + nextValue, 1, stepKey === "focus" ? 60 : 30);

  defaultSettings[stepKey] = updatedValue;

  if (state.mode === stepKey) {
    state.remainingSeconds = updatedValue * 60;
  }

  updateDurationInputValue(stepKey, updatedValue);
  updateDisplay();
}

function handleDirectDurationInput(event) {
  const input = event.target;
  const stepKey = input.id === "focusMinutes" ? "focus" : "shortBreak";
  const maxValue = stepKey === "focus" ? 60 : 30;
  const numericValue = Number.parseInt(input.value, 10);

  if (!Number.isFinite(numericValue)) {
    updateDurationInputValue(stepKey, defaultSettings[stepKey]);
    return;
  }

  const sanitizedValue = clamp(numericValue, 1, maxValue);
  defaultSettings[stepKey] = sanitizedValue;

  if (state.mode === stepKey) {
    state.remainingSeconds = sanitizedValue * 60;
  }

  input.value = String(sanitizedValue);
  updateDisplay();
}

function renderTasks() {
  taskList.innerHTML = "";

  state.tasks.forEach((task) => {
    const item = document.createElement("li");
    item.className = `task-item ${task.done ? "done" : ""}`;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(task.done);
    checkbox.setAttribute("aria-label", `Toggle task ${task.text}`);
    checkbox.addEventListener("change", () => {
      task.done = checkbox.checked;
      renderTasks();
      persistState();
    });

    const label = document.createElement("span");
    label.textContent = task.text;

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "task-remove";
    removeButton.textContent = "×";
    removeButton.setAttribute("aria-label", `Remove task ${task.text}`);
    removeButton.addEventListener("click", () => {
      state.tasks = state.tasks.filter((entry) => entry.id !== task.id);
      renderTasks();
      persistState();
    });

    item.appendChild(checkbox);
    item.appendChild(label);
    item.appendChild(removeButton);
    taskList.appendChild(item);
  });
}

function addTask() {
  const value = taskInput.value.trim();
  if (!value) return;

  state.tasks.unshift({
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    text: value,
    done: false,
  });

  taskInput.value = "";
  renderTasks();
  persistState();
}

function initTasks() {
  if (!Array.isArray(state.tasks)) state.tasks = [];
  renderTasks();
}

function applyTheme(themeName) {
  const selectedTheme = themeName || state.theme || "pastel";
  document.body.dataset.theme = selectedTheme;
  state.theme = selectedTheme;
  themeSelect.value = selectedTheme;
  persistState();
}

function applyAccentColor(colorValue) {
  const accent = colorValue || state.accentColor || "#8f7abf";
  const soft = mixHex(accent, "#fff8fb", 0.78);
  const deep = mixHex(accent, "#3d2d5f", 0.4);
  const lavender = mixHex(accent, "#f3ecff", 0.58);
  const skinTone = mixHex(accent, "#f6d9bf", 0.25);
  const purple = accent;
  const purpleRgb = hexToRgb(purple);
  const deepRgb = hexToRgb(deep);
  const softRgb = hexToRgb(soft);

  document.documentElement.style.setProperty("--purple", purple);
  document.documentElement.style.setProperty("--purple-rgb", `${purpleRgb.r}, ${purpleRgb.g}, ${purpleRgb.b}`);
  document.documentElement.style.setProperty("--purple-deep", deep);
  document.documentElement.style.setProperty("--purple-deep-rgb", `${deepRgb.r}, ${deepRgb.g}, ${deepRgb.b}`);
  document.documentElement.style.setProperty("--pink", soft);
  document.documentElement.style.setProperty("--pink-rgb", `${softRgb.r}, ${softRgb.g}, ${softRgb.b}`);
  document.documentElement.style.setProperty("--pink-soft", skinTone);
  document.documentElement.style.setProperty("--pink-deep", mixHex(accent, "#efbfd0", 0.45));
  document.documentElement.style.setProperty("--lavender", lavender);
  document.documentElement.style.setProperty("--lavender-deep", mixHex(accent, "#cfb8ff", 0.48));
  document.documentElement.style.setProperty("--mascot-main", accent);
  document.documentElement.style.setProperty("--mascot-alt", soft);
  document.documentElement.style.setProperty("--mascot-detail", deep);
  document.documentElement.style.setProperty("--accent", accent);
  document.documentElement.style.setProperty("--accent-strong", deep);
  document.documentElement.style.setProperty("--accent-soft", soft);

  state.accentColor = accent;
  accentColorInput.value = accent;
  persistState();
}

function bindEvents() {
  modeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const selectedMode = button.dataset.mode;
      switchMode(selectedMode);
    });
  });

  startPauseButton.addEventListener("click", startTimer);
  resetButton.addEventListener("click", resetTimer);

  document.querySelectorAll("[data-step]").forEach((button) => {
    button.addEventListener("click", () => {
      const stepKey = button.dataset.step;
      const direction = button.dataset.direction;
      adjustDuration(stepKey, direction);
    });
  });

  focusMinutesInput.addEventListener("input", handleDirectDurationInput);
  breakMinutesInput.addEventListener("input", handleDirectDurationInput);

  soundToggleButton.addEventListener("click", () => {
    setSoundEnabled(!state.soundEnabled);
    setTimeout(() => updateDisplay(), 600);
  });

  themeSelect.addEventListener("change", (event) => {
    applyTheme(event.target.value);
  });

  accentColorInput.addEventListener("input", (event) => {
    applyAccentColor(event.target.value);
  });

  soundPresetSelect.addEventListener("change", (event) => {
    state.soundPreset = event.target.value;
    persistState();
    setTimeout(() => updateDisplay(), 450);
  });

  focusModeToggle.addEventListener("click", () => {
    setFocusMode(!state.isFocusMode);
  });

  returnButton.addEventListener("click", () => {
    setFocusMode(false);
  });

  addTaskButton.addEventListener("click", addTask);
  taskInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      addTask();
    }
  });

  animeGirl.addEventListener("click", (event) => {
    event.stopPropagation();
    petMascot();
  });

  document.addEventListener("keydown", (event) => {
    const isTypingField = event.target && ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName);
    if (isTypingField) return;

    if (event.code === "Space") {
      event.preventDefault();
      startTimer();
    }

    if (event.key.toLowerCase() === "r") {
      resetTimer();
    }

    if (event.key.toLowerCase() === "m") {
      setSoundEnabled(!state.soundEnabled);
      setTimeout(() => updateDisplay(), 600);
    }

    if (event.key === "Escape" && state.isFocusMode) {
      setFocusMode(false);
    }
  });
}

const mascotDrag = {
  active: false,
  offsetX: 0,
  offsetY: 0,
};

const mascotPosition = {
  x: 0,
  y: 0,
};

function syncMascotPosition(x, y) {
  const maxX = window.innerWidth - mascotStageSize.width;
  const maxY = window.innerHeight - mascotStageSize.height;
  const clampedX = clamp(x, 0, Math.max(maxX, 0));
  const clampedY = clamp(y, 0, Math.max(maxY, 0));

  mascotStage.style.left = `${clampedX}px`;
  mascotStage.style.top = `${clampedY}px`;
  mascotPosition.x = clampedX;
  mascotPosition.y = clampedY;
}

function bindMascotDrag() {
  mascotStage.addEventListener("pointerdown", (event) => {
    mascotDrag.active = true;
    mascotStage.setPointerCapture(event.pointerId);

    const currentLeft = parseFloat(mascotStage.style.left || `${mascotPosition.x}`) || mascotPosition.x;
    const currentTop = parseFloat(mascotStage.style.top || `${mascotPosition.y}`) || mascotPosition.y;
    mascotDrag.offsetX = event.clientX - currentLeft;
    mascotDrag.offsetY = event.clientY - currentTop;

    animeGirl.style.zIndex = "2";
  });

  mascotStage.addEventListener("pointermove", (event) => {
    if (!mascotDrag.active) return;

    const nextX = event.clientX - mascotDrag.offsetX;
    const nextY = event.clientY - mascotDrag.offsetY;
    syncMascotPosition(nextX, nextY);
  });

  mascotStage.addEventListener("pointerup", () => {
    mascotDrag.active = false;
    animeGirl.style.zIndex = "1";
  });

  mascotStage.addEventListener("pointerleave", () => {
    mascotDrag.active = false;
    animeGirl.style.zIndex = "1";
  });

  window.addEventListener("resize", () => {
    const soundRect = soundToggleButton.getBoundingClientRect();
    const defaultX = clamp(soundRect.right + 10, 0, Math.max(window.innerWidth - mascotStageSize.width, 0));
    const defaultY = clamp(soundRect.top - 14, 0, Math.max(window.innerHeight - mascotStageSize.height, 0));

    if (!mascotDrag.active) {
      syncMascotPosition(defaultX, defaultY);
    } else {
      syncMascotPosition(mascotPosition.x, mascotPosition.y);
    }
  });
}

function initDefaults() {
  focusMinutesInput.value = String(defaultSettings.focus);
  breakMinutesInput.value = String(defaultSettings.shortBreak);
  themeSelect.value = state.theme;
  soundPresetSelect.value = state.soundPreset;
  accentColorInput.value = state.accentColor;
  setSoundEnabled(state.soundEnabled);
  state.remainingSeconds = getModeDuration(state.mode);
  applyTheme(state.theme);
  applyAccentColor(state.accentColor);
  setFocusMode(state.isFocusMode);

  const soundRect = soundToggleButton.getBoundingClientRect();
  const defaultX = clamp(soundRect.right + 10, 0, Math.max(window.innerWidth - mascotStageSize.width, 0));
  const defaultY = clamp(soundRect.top - 14, 0, Math.max(window.innerHeight - mascotStageSize.height, 0));
  syncMascotPosition(defaultX, defaultY);

  initTasks();
  updateDisplay();
}

bindEvents();
bindMascotDrag();
initDefaults();
