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

