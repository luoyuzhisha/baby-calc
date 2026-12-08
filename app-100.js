const ROUND_SIZE = 10;
const AUTO_NEXT_CORRECT_MS = 1200;
const MAX_ANSWER_DIGITS = 3;

const REWARD_CLIP_COUNT = 40;
// 每完成一轮连续播放几段，约 10 秒一段，合计约 30 秒。
const REWARD_CLIPS_PER_ROUND = 3;
const REWARD_FILE_PREFIX = "jiesuan_";
const REWARD_FILE_EXT = ".mp4";
const REWARD_NEXT_COOKIE = "bc100_reward_next";
const REWARD_NEXT_STORAGE = "bc100_reward_next";
const COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 365;
const REWARD_LOAD_TIMEOUT_MS = 5000;
const REWARD_MISSING_NOTICE_MS = 900;

const SETTINGS_KEY = "baby_calc_100_settings_v1";

// 音效来源：慢答对用 right，10 秒内答对用 fast，答错用 error。
const SOUND_SOURCES = {
  right: "./sound/right.wav",
  fast: "./sound/unbelievable.wav",
  error: "./sound/error.wav",
};

// 从题目出现到提交，落在这个时长内算“快速答对”。
const FAST_ANSWER_MS = 10000;
// 快答笑脸的停留时长，与 10 以内页面保持一致。
const LIGHT_REWARD_MS = 1500;

const CORRECT_LINES = [
  "答对啦！",
  "算得真准！",
  "就是这样！",
  "很棒，继续！",
];

const state = {
  phase: "idle",
  round: 0,
  correct: 0,
  wrong: 0,
  question: null,
  questionStartedAt: 0,
  lastAnswerMs: 0,
  input: "",
  previousSignature: "",
  signatures: [],
  settings: {
    soundOn: true,
  },
  ui: {
    autoNextTimerId: null,
    rewardOpen: false,
    rewardCompleted: false,
    rewardIndex: 1,
    rewardQueue: [],
    rewardPlayedCount: 0,
    rewardClipPending: false,
    rewardWatchdogId: null,
    missingNoticeTimerId: null,
    lightRewardTimerId: null,
  },
};

const elements = {
  roundText: document.getElementById("roundText"),
  progressText: document.getElementById("progressText"),
  roundDots: document.getElementById("roundDots"),
  soundBtn: document.getElementById("soundBtn"),
  fullscreenBtn: document.getElementById("fullscreenBtn"),

  clipBtn: document.getElementById("clipBtn"),
  clipModal: document.getElementById("clipModal"),
  clipIndexInput: document.getElementById("clipIndexInput"),
  clipRange: document.getElementById("clipRange"),
  clipError: document.getElementById("clipError"),
  clipCancelBtn: document.getElementById("clipCancelBtn"),
  clipSaveBtn: document.getElementById("clipSaveBtn"),

  questionText: document.getElementById("questionText"),
  answerPreview: document.getElementById("answerPreview"),
  statusText: document.getElementById("statusText"),
  lightReward: document.getElementById("lightReward"),

  answerPad: document.getElementById("answerPad"),
  clearBtn: document.getElementById("clearBtn"),
  submitBtn: document.getElementById("submitBtn"),
  nextBtn: document.getElementById("nextBtn"),

  rewardOverlay: document.getElementById("rewardOverlay"),
  rewardVideo: document.getElementById("rewardVideo"),
  tapToPlayBtn: document.getElementById("tapToPlayBtn"),
  rewardHint: document.getElementById("rewardHint"),
};

document.addEventListener("DOMContentLoaded", init);

document.addEventListener("contextmenu", (event) => {
  event.preventDefault();
});

document.addEventListener("selectstart", (event) => {
  event.preventDefault();
});

document.addEventListener(
  "touchstart",
  (event) => {
    if (event.touches && event.touches.length > 1) {
      event.preventDefault();
    }
  },
  { passive: false },
);

document.addEventListener(
  "touchmove",
  (event) => {
    if (event.touches && event.touches.length > 1) {
      event.preventDefault();
    }
  },
  { passive: false },
);

function init() {
  loadSettings();
  mountNumberPad();
  buildRoundDots();
  bindEvents();
  setupFullscreenSupport();
  renderSoundButton();
  preloadSounds();
  startNewRound();
}

/* ---------------- 设置 ---------------- */

function loadSettings() {
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
  } catch (error) {
    raw = null;
  }

  // 默认开着；只有用户手动关过（存了 false）才保持关闭。
  if (raw && typeof raw.soundOn === "boolean") {
    state.settings.soundOn = raw.soundOn;
  }
}

function persistSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ soundOn: state.settings.soundOn }));
  } catch (error) {
    // 隐私模式下写入失败，忽略即可，不影响答题。
  }
}

function renderSoundButton() {
  elements.soundBtn.textContent = state.settings.soundOn ? "音效：开" : "音效：关";
}

/* ---------------- 键盘 ---------------- */

function mountNumberPad() {
  // 计算器布局：第一行 7 8 9，第二行 4 5 6，第三行 1 2 3，第四行 0
  const order = [7, 8, 9, 4, 5, 6, 1, 2, 3, 0];
  const fragment = document.createDocumentFragment();

  order.forEach((value) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "number-btn";
    button.dataset.value = String(value);
    button.textContent = String(value);
    button.setAttribute("aria-label", `数字 ${value}`);
    fragment.appendChild(button);
  });

  elements.answerPad.innerHTML = "";
  elements.answerPad.appendChild(fragment);
}

function buildRoundDots() {
  const fragment = document.createDocumentFragment();
  for (let index = 0; index < ROUND_SIZE; index += 1) {
    const dot = document.createElement("span");
    dot.className = "round-dot";
    dot.setAttribute("role", "listitem");
    dot.setAttribute("aria-label", `第 ${index + 1} 题`);
    fragment.appendChild(dot);
  }

  elements.roundDots.innerHTML = "";
  elements.roundDots.appendChild(fragment);
}

function renderRoundDots() {
  const dots = elements.roundDots.children;
  for (let index = 0; index < dots.length; index += 1) {
    // 圆点表示“已答对几个”，答错的那一题把当前圆点临时标红，换题后恢复空心。
    const isDone = index < state.correct;
    const isWrongNow = state.phase === "waiting-next" && index === state.correct;
    const isCurrent = state.phase === "answering" && index === state.correct;

    dots[index].classList.toggle("ok", isDone);
    dots[index].classList.toggle("bad", isWrongNow);
    dots[index].classList.toggle("current", isCurrent);
  }
}

/* ---------------- 事件 ---------------- */

function bindEvents() {
  elements.answerPad.addEventListener("click", (event) => {
    const target = event.target.closest("button[data-value]");
    if (!target || state.phase !== "answering") {
      return;
    }

    appendDigit(target.dataset.value);
  });

  elements.clearBtn.addEventListener("click", () => {
    if (state.phase !== "answering") {
      return;
    }
    clearOneDigit();
  });

  elements.submitBtn.addEventListener("click", submitAnswer);

  elements.nextBtn.addEventListener("click", () => {
    if (state.phase !== "waiting-next") {
      return;
    }
    startQuestion();
  });

  elements.soundBtn.addEventListener("click", () => {
    state.settings.soundOn = !state.settings.soundOn;
    persistSettings();
    renderSoundButton();
  });

  elements.fullscreenBtn.addEventListener("click", toggleFullscreen);

  elements.clipBtn.addEventListener("click", openClipModal);
  elements.clipCancelBtn.addEventListener("click", closeClipModal);
  elements.clipSaveBtn.addEventListener("click", saveClipIndex);

  elements.clipIndexInput.addEventListener("input", () => {
    const digitsOnly = elements.clipIndexInput.value.replace(/\D/g, "");
    if (digitsOnly !== elements.clipIndexInput.value) {
      elements.clipIndexInput.value = digitsOnly;
    }
    clearClipError();
  });

  elements.clipIndexInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      saveClipIndex();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closeClipModal();
    }
  });

  elements.clipModal.addEventListener("click", (event) => {
    if (event.target === elements.clipModal) {
      closeClipModal();
    }
  });

  elements.tapToPlayBtn.addEventListener("click", () => {
    hideTapToPlay();
    const playPromise = elements.rewardVideo.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(showTapToPlay);
    }
  });

  elements.rewardVideo.addEventListener("ended", handleRewardEnded);

  elements.rewardVideo.addEventListener("error", () => {
    if (state.ui.rewardOpen) {
      handleRewardUnavailable();
    }
  });

  document.addEventListener("keydown", handleKeyboardInput);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !state.ui.rewardOpen) {
      return;
    }

    const video = elements.rewardVideo;
    if (video.duration && video.currentTime >= video.duration - 0.3) {
      handleRewardEnded();
    }
  });
}

function handleKeyboardInput(event) {
  if (isEditableTarget(event.target)) {
    return;
  }

  if (!elements.clipModal.classList.contains("hidden")) {
    return;
  }

  if (/^[0-9]$/.test(event.key)) {
    if (state.phase !== "answering") {
      return;
    }
    event.preventDefault();
    appendDigit(event.key);
    return;
  }

  if (event.code && /^Numpad[0-9]$/.test(event.code)) {
    if (state.phase !== "answering") {
      return;
    }
    event.preventDefault();
    appendDigit(event.code.slice(-1));
    return;
  }

  if (event.key === "Backspace") {
    if (state.phase !== "answering") {
      return;
    }
    event.preventDefault();
    clearOneDigit();
    return;
  }

  if (event.key === "Enter" || event.code === "NumpadEnter") {
    if (state.phase === "answering") {
      event.preventDefault();
      submitAnswer();
      return;
    }

    if (state.phase === "waiting-next") {
      event.preventDefault();
      startQuestion();
      return;
    }
  }
}

function isEditableTarget(target) {
  if (!(target instanceof Element)) {
    return false;
  }

  const tagName = target.tagName;
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true;
  }

  return target.isContentEditable;
}

/* ---------------- 轮次与出题 ---------------- */

function startNewRound() {
  clearAutoNextTimer();

  state.round += 1;
  state.correct = 0;
  state.wrong = 0;
  state.signatures = [];
  state.input = "";
  state.question = null;
  state.phase = "answering";

  elements.roundText.textContent = `第 ${state.round} 轮`;

  startQuestion();
}

// 出当前这一题。答对后推进到下一题；答错后点“换一题”会重新出题，
// 但这一题的位置不变（不计入本轮进度），因为进度只看答对次数。
function startQuestion() {
  const question = generateQuestion(state.signatures, state.previousSignature);
  state.question = question;
  state.previousSignature = question.signature;
  state.signatures.push(question.signature);

  state.input = "";
  state.phase = "answering";
  state.questionStartedAt = Date.now();

  renderQuestion();
  renderInputPreview();
  syncSelectedNumberButton();
  setAnswerControlsEnabled(true);
  hideNextButton();
  hideLightReward();
  setStatus("info", "慢慢算，不用着急。");
}

function generateQuestion(usedSignatures, previousSignature) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const isAdd = Math.random() < 0.5;
    const question = isAdd ? randomAddQuestion() : randomSubtractQuestion();
    const signature = `${question.left}${question.operator}${question.right}`;

    if (signature === previousSignature || usedSignatures.indexOf(signature) !== -1) {
      continue;
    }

    return { ...question, signature };
  }

  return { left: 46, operator: "+", right: 27, answer: 73, signature: "46+27" };
}

function randomAddQuestion() {
  const left = randomIntInRange(11, 89);
  const right = randomIntInRange(2, 100 - left);
  return { left, operator: "+", right, answer: left + right };
}

function randomSubtractQuestion() {
  const left = randomIntInRange(12, 100);
  const right = randomIntInRange(2, left - 1);
  return { left, operator: "-", right, answer: left - right };
}

function renderQuestion() {
  const { left, operator, right } = state.question;
  elements.questionText.textContent = `${left} ${operator} ${right} = ?`;
  elements.progressText.textContent = `已答对 ${state.correct} / ${ROUND_SIZE}`;
  renderRoundDots();
}

/* ---------------- 输入与判定 ---------------- */

function appendDigit(digit) {
  if (!/^[0-9]$/.test(String(digit))) {
    return;
  }

  if (state.input === "") {
    state.input = digit;
  } else if (state.input === "0") {
    state.input = digit;
  } else if (state.input.length < MAX_ANSWER_DIGITS) {
    state.input += digit;
  }

  renderInputPreview();
  syncSelectedNumberButton();
}

function clearOneDigit() {
  state.input = state.input.length <= 1 ? "" : state.input.slice(0, -1);
  renderInputPreview();
  syncSelectedNumberButton();
}

function renderInputPreview() {
  elements.answerPreview.textContent = state.input === "" ? "_" : state.input;
}

function syncSelectedNumberButton() {
  const highlight = state.input.length > 0 ? state.input.slice(-1) : "";
  const buttons = elements.answerPad.querySelectorAll("button[data-value]");
  buttons.forEach((button) => {
    button.classList.toggle("selected", button.dataset.value === highlight);
  });
}

function submitAnswer() {
  if (state.phase !== "answering") {
    return;
  }

  if (state.input === "") {
    setStatus("warning", "先点数字，再提交。");
    return;
  }

  const value = Number(state.input);
  if (value === state.question.answer) {
    handleCorrect();
    return;
  }

  handleWrong();
}

function handleCorrect() {
  state.correct += 1;

  const elapsedMs = state.questionStartedAt ? Date.now() - state.questionStartedAt : Number.POSITIVE_INFINITY;
  state.lastAnswerMs = elapsedMs;

  const isFastAnswer = elapsedMs <= FAST_ANSWER_MS;
  playSound(isFastAnswer ? "fast" : "right");
  if (isFastAnswer) {
    showLightReward();
  } else {
    hideLightReward();
  }
  setStatus("correct", CORRECT_LINES[(state.correct - 1) % CORRECT_LINES.length]);
  renderRoundDots();

  // 本轮只认答对的题数：答对满 10 道才结束，错题不占进度。
  if (state.correct >= ROUND_SIZE) {
    endRound();
    return;
  }

  state.phase = "result";
  setAnswerControlsEnabled(false);
  clearAutoNextTimer();
  state.ui.autoNextTimerId = window.setTimeout(startQuestion, AUTO_NEXT_CORRECT_MS);
}

function handleWrong() {
  state.wrong += 1;
  playSound("error");
  setStatus("wrong", `没关系，正确答案是 ${state.question.answer}，换一道再试试。`);
  state.phase = "waiting-next";
  setAnswerControlsEnabled(false);
  showNextButton();
  renderRoundDots();
}

function clearAutoNextTimer() {
  if (state.ui.autoNextTimerId) {
    window.clearTimeout(state.ui.autoNextTimerId);
    state.ui.autoNextTimerId = null;
  }
}

function showLightReward() {
  hideLightReward();
  elements.lightReward.classList.remove("hidden");
  state.ui.lightRewardTimerId = window.setTimeout(() => {
    elements.lightReward.classList.add("hidden");
    state.ui.lightRewardTimerId = null;
  }, LIGHT_REWARD_MS);
}

function hideLightReward() {
  if (state.ui.lightRewardTimerId) {
    window.clearTimeout(state.ui.lightRewardTimerId);
    state.ui.lightRewardTimerId = null;
  }
  elements.lightReward.classList.add("hidden");
}

function setAnswerControlsEnabled(enabled) {
  const buttons = elements.answerPad.querySelectorAll("button[data-value]");
  buttons.forEach((button) => {
    button.disabled = !enabled;
  });

  elements.clearBtn.disabled = !enabled;
  elements.submitBtn.disabled = !enabled;
}

function showNextButton() {
  elements.nextBtn.disabled = false;
}

function hideNextButton() {
  elements.nextBtn.disabled = true;
}

function setStatus(kind, message) {
  elements.statusText.className = `status-line status-${kind}`;
  elements.statusText.textContent = message;
}

/* ---------------- 轮次结算 ---------------- */

function endRound() {
  clearAutoNextTimer();
  setAnswerControlsEnabled(false);
  hideNextButton();
  hideLightReward();

  state.phase = "round-done";
  playReward();
}

/* ---------------- 动画片 ---------------- */

function playReward() {
  const startIndex = readNextRewardIndex();
  state.ui.rewardQueue = [];
  for (let offset = 0; offset < REWARD_CLIPS_PER_ROUND; offset += 1) {
    state.ui.rewardQueue.push(wrapRewardIndex(startIndex + offset));
  }
  state.ui.rewardPlayedCount = 0;
  state.ui.rewardCompleted = false;

  elements.rewardOverlay.classList.remove("hidden");
  state.ui.rewardOpen = true;

  loadRewardClip(state.ui.rewardQueue.shift());
}

function loadRewardClip(index) {
  state.ui.rewardIndex = index;
  state.ui.rewardClipPending = true;

  hideTapToPlay();
  elements.rewardHint.classList.add("hidden");
  elements.rewardVideo.classList.remove("hidden");

  if (state.ui.missingNoticeTimerId) {
    window.clearTimeout(state.ui.missingNoticeTimerId);
    state.ui.missingNoticeTimerId = null;
  }

  const video = elements.rewardVideo;
  video.pause();
  video.removeAttribute("src");
  video.load();
  video.muted = !state.settings.soundOn;
  video.src = buildRewardSrc(index);
  video.load();

  attemptRewardPlay();
  startRewardWatchdog();
}

function attemptRewardPlay() {
  const video = elements.rewardVideo;
  const playPromise = video.play();
  if (!playPromise || typeof playPromise.catch !== "function") {
    return;
  }

  playPromise.catch(() => {
    if (!video.muted) {
      video.muted = true;
      const retryPromise = video.play();
      if (retryPromise && typeof retryPromise.catch === "function") {
        retryPromise.catch(showTapToPlay);
      }
      return;
    }

    showTapToPlay();
  });
}

function showTapToPlay() {
  if (!state.ui.rewardOpen) {
    return;
  }
  elements.tapToPlayBtn.classList.remove("hidden");
}

function hideTapToPlay() {
  elements.tapToPlayBtn.classList.add("hidden");
}

function startRewardWatchdog() {
  clearRewardWatchdog();
  state.ui.rewardWatchdogId = window.setTimeout(() => {
    if (!state.ui.rewardOpen) {
      return;
    }

    if (elements.rewardVideo.readyState < 2) {
      handleRewardUnavailable();
    }
  }, REWARD_LOAD_TIMEOUT_MS);
}

function clearRewardWatchdog() {
  if (state.ui.rewardWatchdogId) {
    window.clearTimeout(state.ui.rewardWatchdogId);
    state.ui.rewardWatchdogId = null;
  }
}

function handleRewardEnded() {
  if (!state.ui.rewardOpen || state.ui.rewardCompleted || !state.ui.rewardClipPending) {
    return;
  }

  state.ui.rewardClipPending = false;
  clearRewardWatchdog();
  advanceRewardIndex(state.ui.rewardIndex);
  state.ui.rewardPlayedCount += 1;

  playNextRewardClip();
}

function playNextRewardClip() {
  const next = state.ui.rewardQueue.shift();

  if (typeof next !== "number") {
    state.ui.rewardCompleted = true;
    closeReward();
    startNewRound();
    return;
  }

  loadRewardClip(next);
}

function handleRewardUnavailable() {
  if (!state.ui.rewardOpen || state.ui.rewardCompleted || !state.ui.rewardClipPending) {
    return;
  }

  state.ui.rewardClipPending = false;
  clearRewardWatchdog();

  // 单段缺失时直接跳过，本轮剩下的段落照常播。
  if (state.ui.rewardQueue.length > 0) {
    loadRewardClip(state.ui.rewardQueue.shift());
    return;
  }

  state.ui.rewardCompleted = true;
  elements.rewardVideo.classList.add("hidden");
  elements.rewardHint.classList.remove("hidden");
  setStatus("warning", "这一段动画片还没准备好，先开始下一轮。");

  if (state.ui.missingNoticeTimerId) {
    window.clearTimeout(state.ui.missingNoticeTimerId);
  }

  state.ui.missingNoticeTimerId = window.setTimeout(() => {
    elements.rewardHint.classList.add("hidden");
    elements.rewardVideo.classList.remove("hidden");
    state.ui.missingNoticeTimerId = null;
    closeReward();
    startNewRound();
  }, REWARD_MISSING_NOTICE_MS);
}

function closeReward() {
  clearRewardWatchdog();
  state.ui.rewardOpen = false;
  state.ui.rewardClipPending = false;
  state.ui.rewardQueue = [];
  elements.rewardOverlay.classList.add("hidden");

  const video = elements.rewardVideo;
  video.pause();
  video.removeAttribute("src");
  video.load();
}

function buildRewardSrc(index) {
  return `./video/${REWARD_FILE_PREFIX}${index}${REWARD_FILE_EXT}`;
}

function wrapRewardIndex(index) {
  const zeroBased = (index - 1) % REWARD_CLIP_COUNT;
  return (zeroBased + REWARD_CLIP_COUNT) % REWARD_CLIP_COUNT + 1;
}

/* ---------------- 播放进度：cookie + localStorage 兜底 ---------------- */

function readNextRewardIndex() {
  const fromCookie = readCookie(REWARD_NEXT_COOKIE);
  const raw = fromCookie !== null ? fromCookie : readStorage(REWARD_NEXT_STORAGE);
  const value = Number(raw);

  if (!Number.isInteger(value) || value < 1 || value > REWARD_CLIP_COUNT) {
    return 1;
  }

  return value;
}

function advanceRewardIndex(playedIndex) {
  const next = playedIndex >= REWARD_CLIP_COUNT ? 1 : playedIndex + 1;
  writeCookie(REWARD_NEXT_COOKIE, next);
  writeStorage(REWARD_NEXT_STORAGE, next);
}

/* ---------------- 动画进度设置浮层 ---------------- */

function openClipModal() {
  if (state.ui.rewardOpen) {
    return;
  }

  elements.clipRange.textContent = `可填 1 ~ ${REWARD_CLIP_COUNT}，每轮连播 ${REWARD_CLIPS_PER_ROUND} 段，从这里开始`;
  elements.clipIndexInput.maxLength = String(REWARD_CLIP_COUNT).length;
  elements.clipIndexInput.value = String(readNextRewardIndex());
  clearClipError();
  elements.clipModal.classList.remove("hidden");

  window.setTimeout(() => {
    elements.clipIndexInput.focus();
    const length = elements.clipIndexInput.value.length;
    elements.clipIndexInput.setSelectionRange(length, length);
  }, 30);
}

function closeClipModal() {
  elements.clipModal.classList.add("hidden");
  clearClipError();
}

function clearClipError() {
  elements.clipError.textContent = "";
  elements.clipError.classList.add("hidden");
  elements.clipIndexInput.classList.remove("is-invalid");
}

function showClipError(message) {
  elements.clipError.textContent = message;
  elements.clipError.classList.remove("hidden");
  elements.clipIndexInput.classList.add("is-invalid");
  elements.clipIndexInput.focus();
  const length = elements.clipIndexInput.value.length;
  elements.clipIndexInput.setSelectionRange(0, length);
}

function saveClipIndex() {
  const raw = elements.clipIndexInput.value.trim();

  if (!/^\d+$/.test(raw)) {
    showClipError("只能填数字");
    return;
  }

  const index = Number(raw);
  if (!Number.isInteger(index) || index < 1 || index > REWARD_CLIP_COUNT) {
    showClipError(`编号要在 1 ~ ${REWARD_CLIP_COUNT} 之间`);
    return;
  }

  writeCookie(REWARD_NEXT_COOKIE, index);
  writeStorage(REWARD_NEXT_STORAGE, index);
  closeClipModal();
}

function readCookie(name) {
  const pattern = new RegExp(`(?:^|;\\s*)${name}=([^;]*)`);
  const match = document.cookie.match(pattern);
  return match ? decodeURIComponent(match[1]) : null;
}

function writeCookie(name, value) {
  try {
    document.cookie = `${name}=${encodeURIComponent(String(value))}; path=/; max-age=${COOKIE_MAX_AGE_SEC}; SameSite=Lax`;
    return readCookie(name) === String(value);
  } catch (error) {
    return false;
  }
}

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch (error) {
    // 存储不可用时放弃记录，不影响本轮流程。
  }
}

/* ---------------- 音效 ---------------- */

const soundCache = {};

function preloadSounds() {
  Object.keys(SOUND_SOURCES).forEach((type) => {
    try {
      const audio = new Audio(SOUND_SOURCES[type]);
      audio.preload = "auto";
      soundCache[type] = audio;
    } catch (error) {
      // 不支持音频的环境直接跳过。
    }
  });
}

function playSound(type) {
  if (!state.settings.soundOn) {
    return;
  }

  const audio = soundCache[type];
  if (!audio) {
    return;
  }

  try {
    // 复用同一个音频对象，重头播放，避免连点时叠音。
    audio.currentTime = 0;
    audio.play().catch(() => {
      // 素材缺失或浏览器拦截时静默处理。
    });
  } catch (error) {
    // 忽略不支持音频的环境。
  }
}

/* ---------------- 全屏 ---------------- */

function setupFullscreenSupport() {
  if (!isFullscreenAvailable()) {
    elements.fullscreenBtn.disabled = true;
    elements.fullscreenBtn.textContent = "不支持全屏";
    return;
  }

  updateFullscreenButtonState();
  document.addEventListener("fullscreenchange", updateFullscreenButtonState);
  document.addEventListener("webkitfullscreenchange", updateFullscreenButtonState);
}

function isFullscreenAvailable() {
  const rootElement = document.documentElement;
  return Boolean(
    document.fullscreenEnabled ||
      document.webkitFullscreenEnabled ||
      typeof rootElement.requestFullscreen === "function" ||
      typeof rootElement.webkitRequestFullscreen === "function",
  );
}

function isFullscreenActive() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

function updateFullscreenButtonState() {
  elements.fullscreenBtn.textContent = isFullscreenActive() ? "退出全屏" : "全屏";
}

async function toggleFullscreen() {
  try {
    if (isFullscreenActive()) {
      if (typeof document.exitFullscreen === "function") {
        await document.exitFullscreen();
      } else if (typeof document.webkitExitFullscreen === "function") {
        await document.webkitExitFullscreen();
      }
    } else if (typeof document.documentElement.requestFullscreen === "function") {
      await document.documentElement.requestFullscreen();
    } else if (typeof document.documentElement.webkitRequestFullscreen === "function") {
      await document.documentElement.webkitRequestFullscreen();
    }
  } catch (error) {
    console.warn("切换全屏失败", error);
  } finally {
    updateFullscreenButtonState();
  }
}

/* ---------------- 工具 ---------------- */

function randomIntInRange(min, max) {
  const lower = Math.ceil(min);
  const upper = Math.floor(max);
  return Math.floor(Math.random() * (upper - lower + 1)) + lower;
}
