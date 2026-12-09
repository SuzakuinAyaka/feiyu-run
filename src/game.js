import { Runner } from './engine.js';
import { Renderer, drawPixelAvatar } from './render.js';
import { readPreferences, savePreference } from './preferences.js';
import { applyTranslations, translate } from './i18n.js';
import { readBestScore, clearBestScore, isNewRecord } from './score.js';

const $ = (id) => document.getElementById(id);
const game = new Runner();
let renderer, soundEnabled = false, audio, lastTime = 0, previousState = 'ready', loadAttempt = 0;
let lastRenderedScore = -1, lastRenderedRecord = null, lastRenderedLocale = '';
let storage;
try { storage = window.localStorage; } catch { /* 隐私模式允许无存储游戏。 */ }
const preferences = readPreferences(storage);
const t = (key, values) => translate(preferences.locale, key, values);
const touchLayout = matchMedia('(pointer: coarse), (max-width: 700px)');
const singleHandControls = () => touchLayout.matches && preferences.touchMode !== 'two-hands';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let loadState = 'loading', departureTimer, finishEntranceMotion;
const jumpPointers = new Set(), duckPointers = new Set();
const jumpKeys = new Set(['Space', 'ArrowUp', 'KeyW']);
const duckKeys = new Set(['ArrowDown', 'KeyS']);
const heldJumpKeys = new Set(), heldDuckKeys = new Set();
let best = readBestScore(storage), startingBest = best, wasRecord = false;
const modalOpen = () => !!document.querySelector('dialog[open]');
drawPixelAvatar($('pixel-avatar'), preferences.theme);

function announce(key, values) {
  if (touchLayout.matches && ['announceReady', 'announceRunning'].includes(key)) {
    key += key === 'announceRunning' && singleHandControls() ? 'SingleHand' : 'Touch';
  }
  $('status').textContent = t(key, values);
}

function refreshPreferences() {
  document.documentElement.dataset.theme = preferences.theme;
  document.documentElement.lang = preferences.locale;
  document.title = t('pageTitle');
  applyTranslations(document, preferences.locale);
  if ($('help-dialog').open) requestAnimationFrame(updateHelpScroll);
  drawPixelAvatar($('pixel-avatar'), preferences.theme);
  updateUI();
}

function tone(frequency, duration = 0.09) {
  if (!soundEnabled) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') void audio.resume().catch(() => {});
    const oscillator = audio.createOscillator(), gain = audio.createGain();
    oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(frequency, audio.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.6, audio.currentTime + duration);
    gain.gain.setValueAtTime(0.055, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
    oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(); oscillator.stop(audio.currentTime + duration);
  } catch { /* 无音频设备或浏览器不支持时保持无声。 */ }
}

function clearInput() {
  jumpPointers.clear(); duckPointers.clear(); heldJumpKeys.clear(); heldDuckKeys.clear();
  $('jump').classList.remove('is-pressed');
  $('duck').classList.remove('is-pressed');
  game.releaseJump(); game.duck(false);
}

// 分数每 12 个世界单位才变化一次；仅在数字、纪录状态或语言改变时写 DOM，避免高刷新率下每帧白白触发样式与布局。
function updateScore() {
  const score = game.score;
  const record = game.state !== 'ready' && isNewRecord(score, startingBest);
  if (score !== lastRenderedScore || record !== lastRenderedRecord || preferences.locale !== lastRenderedLocale) {
    $('score').textContent = String(score).padStart(5, '0');
    $('score').classList.toggle('new-record', record);
    $('score').setAttribute('aria-label', t(record ? 'recordScore' : 'currentScore', { score }));
    lastRenderedScore = score; lastRenderedRecord = record; lastRenderedLocale = preferences.locale;
  }
  if (record && !wasRecord && game.state === 'running') announce('announceRecord');
  wasRecord = record;
  const seal = $('lighthouse-seal');
  if (seal.hidden === game.reachedLighthouse) {
    seal.hidden = !game.reachedLighthouse;
    if (game.reachedLighthouse && game.state === 'running') announce('lighthouseReached');
  }
}

function updateResumeCountdown() {
  const countdown = $('resume-countdown');
  const seconds = String(Math.ceil(game.resumeRemaining));
  if (countdown.textContent !== seconds) countdown.textContent = seconds;
}

function updateUI() {
  const state = game.state;
  const resuming = state === 'resuming';
  const helpColumns = document.querySelector('.help-columns');
  const firstHelp = $(touchLayout.matches ? 'mobile-controls-title' : 'desktop-controls-title').parentElement;
  if (helpColumns.firstElementChild !== firstHelp) helpColumns.prepend(firstHelp);
  const oneHand = singleHandControls();
  $('touch-mode-setting').hidden = !touchLayout.matches;
  $('touch-mode').value = preferences.touchMode;
  $('touch-buttons-setting').hidden = !touchLayout.matches || oneHand;
  $('toggle-touch-buttons').checked = preferences.touchButtons === 'on';
  $('mobile-jump-help').textContent = t(oneHand ? 'singleHandJumpHelp' : 'mobileJumpHelp');
  $('mobile-duck-help').textContent = t(oneHand ? 'singleHandDuckHelp' : 'mobileDuckHelp');
  const arriving = game.entranceRemaining > 0 && state !== 'ready';
  const entranceMotion = document.body.dataset.entranceMotion;
  const returning = entranceMotion === 'returning';
  document.body.classList.toggle('arriving', arriving);
  $('preferences').hidden = state !== 'ready'; $('utilities').inert = state === 'entering' || resuming || returning;
  $('settings-locale').value = preferences.locale;
  document.body.dataset.state = state;
  $('entrance').hidden = state !== 'ready' && !entranceMotion;
  $('entrance').inert = state !== 'ready';
  $('playfield').hidden = state === 'ready';
  $('playfield').inert = returning;
  $('start').disabled = loadState !== 'ready';
  $('start-hint').textContent = t(loadState === 'ready' ? touchLayout.matches ? 'readyTouch' : 'ready' : loadState === 'error' ? 'loadFailed' : 'loading');
  $('scene').setAttribute('aria-label', t(oneHand ? 'sceneSingleHand' : touchLayout.matches ? 'sceneTouch' : 'scene'));
  $('pause').hidden = state !== 'running';
  $('pause').textContent = t('pause');
  $('home').hidden = state !== 'paused' && state !== 'over';
  $('reset-score').hidden = state !== 'ready';
  $('reset-note').textContent = t('resetNote', { score: best });
  $('overlay').hidden = state !== 'paused' && state !== 'over' && !resuming;
  const touchControls = $('touch-controls');
  touchControls.dataset.mode = oneHand ? preferences.touchMode : 'two-hands';
  const firstTouchButton = $(touchControls.dataset.mode === 'left-hand' ? 'jump' : 'duck');
  if (touchControls.firstElementChild !== firstTouchButton) touchControls.prepend(firstTouchButton);
  const showTouchControls = oneHand
    ? state === 'running' || (state === 'entering' && !entranceMotion)
    : state === 'running' && preferences.touchButtons === 'on';
  touchControls.hidden = !touchLayout.matches || !showTouchControls;
  $('theme').hidden = state !== 'ready';
  $('theme').setAttribute('aria-label', t(preferences.theme === 'dark' ? 'switchLight' : 'switchDark'));
  $('theme').title = t(preferences.theme === 'dark' ? 'switchLight' : 'switchDark');
  $('sound-label').textContent = t(soundEnabled ? 'soundOn' : 'soundOff');
  document.querySelector('meta[name="theme-color"]').content = state === 'ready' ? preferences.theme === 'dark' ? '#202124' : '#ffffff' : '#eaf5fa';
  updateScore();
  $('best').textContent = String(best).padStart(5, '0');
  const over = state === 'over';
  const record = over && isNewRecord(game.score, startingBest);
  $('overlay-title').textContent = t(over ? 'overTitle' : resuming ? 'resumingTitle' : 'pausedTitle');
  $('overlay-note').textContent = t(over ? 'overNote' : 'pausedNote', { score: game.score });
  $('overlay-note').hidden = resuming;
  $('resume-countdown').hidden = !resuming;
  if (resuming) updateResumeCountdown();
  $('arrival-note').hidden = !over || !game.reachedLighthouse;
  $('postmark-place').textContent = t(game.reachedLighthouse ? 'lighthousePostmark' : 'postmarkFrom');
  // 结束时才在明信片上写下留言，破纪录再加一枚红章；留言在更新前先清空，暂停时不残留。
  $('overlay-message').textContent = over ? t(record ? 'postcardRecord' : 'postcardPlain') : '';
  $('overlay-message').hidden = !over;
  $('record-stamp').hidden = !record;
  $('continue').textContent = t(over ? 'again' : 'continue');
  if (state !== previousState) {
    if (over) {
      // 邮戳只认寄出当天，跨午夜结束也不改写。
      const sent = new Date();
      $('postmark-year').textContent = String(sent.getFullYear());
      $('postmark-day').textContent = `${String(sent.getMonth() + 1).padStart(2, '0')}.${String(sent.getDate()).padStart(2, '0')}`;
      best = Math.max(best, game.score);
      try { localStorage.setItem('feiyu-run.best', String(best)); } catch { /* 本次会话仍记录最高分。 */ }
      $('best').textContent = String(best).padStart(5, '0');
      announce('announceOver', { score: game.score });
      tone(190, 0.23); clearInput(); $('continue').focus({ preventScroll: true });
    } else if (state === 'paused') {
      announce('announcePaused'); $('continue').focus({ preventScroll: true });
    } else if (resuming) announce('announceResuming', { seconds: game.resumeRemaining });
    else if (state === 'entering') announce('announceEntering');
    else if (state === 'running') announce('announceRunning');
    previousState = state;
  }
}

function hideDeparture() {
  clearTimeout(departureTimer);
  $('departure-message').hidden = true;
}

function showDeparture() {
  $('departure-message').hidden = false;
  departureTimer = setTimeout(hideDeparture, 3400);
}

function animateEntrance(direction, onFinish) {
  document.body.dataset.entranceMotion = direction;
  updateUI();
  const [animation] = $('entrance').getAnimations?.() ?? [];
  const finish = () => {
    if (finishEntranceMotion !== finish) return;
    finishEntranceMotion = null;
    delete document.body.dataset.entranceMotion;
    onFinish();
  };
  finishEntranceMotion = finish;
  if (animation) void animation.finished.then(finish, finish);
  else finish();
}

function begin() {
  if (!renderer || modalOpen() || finishEntranceMotion || !['ready', 'over'].includes(game.state)) return;
  const fromEntrance = game.state === 'ready';
  clearInput(); hideDeparture(); startingBest = best; game.start({ entrance: fromEntrance }); lastTime = 0;
  document.body.classList.remove('hud-arrive');
  renderer.resetScenery();
  if (fromEntrance && !reducedMotion.matches) animateEntrance('opening', updateUI);
  else updateUI();
  renderer.draw(game); $('scene').focus({ preventScroll: true });
}
function pause() {
  if (!['running', 'entering', 'resuming'].includes(game.state)) return;
  clearInput(); game.pause();
  if (finishEntranceMotion) finishEntranceMotion();
  else updateUI();
  renderer.draw(game);
}
function resume() {
  if (modalOpen() || finishEntranceMotion) return;
  clearInput(); game.resume(); lastTime = 0; updateUI(); $('scene').focus({ preventScroll: true });
}
function showHome() {
  game.reset(); game.state = 'ready';
  updateUI(); announce('announceReady'); $('start').focus({ preventScroll: true });
}
function jump() { if (game.jump()) tone(640); }
function activate() {
  if (game.state === 'ready' || game.state === 'over') begin();
  else if (game.state === 'paused') resume();
}

async function loadSprite() {
  const attempt = ++loadAttempt;
  loadState = 'loading'; updateUI();
  $('load-error').hidden = true; $('retry-load').hidden = true;
  const sprite = new Image(), runSprite = new Image();
  const timer = setTimeout(() => failed(), 15000);
  function failed() {
    if (attempt !== loadAttempt) return;
    clearTimeout(timer); loadAttempt++;
    loadState = 'error'; updateUI(); $('load-error').hidden = false; $('retry-load').hidden = false;
    announce('announceError');
  }
  const loaded = (image, source) => new Promise((resolve, reject) => {
    image.onload = resolve; image.onerror = reject; image.src = source;
  });
  Promise.all([
    loaded(sprite, $('action-sprites').href),
    loaded(runSprite, $('run-sprites').href),
  ]).then(() => {
    if (attempt !== loadAttempt) return;
    clearTimeout(timer); renderer = new Renderer($('scene'), sprite, runSprite); game.resize(renderer.width);
    loadState = 'ready'; updateUI(); announce('announceReady');
  }).catch(failed);
}

$('start').addEventListener('click', begin);
document.addEventListener('click', (event) => {
  if (!touchLayout.matches || game.state !== 'ready' || loadState !== 'ready' || modalOpen() || event.defaultPrevented) return;
  if (!(event.target instanceof Element) || event.target.closest('button, a, nav, dialog')) return;
  begin();
});
touchLayout.addEventListener('change', updateUI);
$('retry-load').addEventListener('click', loadSprite);
$('continue').addEventListener('click', activate);
$('pause').addEventListener('click', pause);
$('home').addEventListener('click', () => {
  if (modalOpen() || finishEntranceMotion || !['paused', 'over'].includes(game.state)) return;
  const dialog = $('home-dialog');
  dialog.returnValue = '';
  $('home-note').textContent = t(game.state === 'paused' ? 'homeConfirmPaused' : 'homeConfirmOver');
  dialog.showModal();
});
$('home-dialog').addEventListener('close', (event) => {
  if (event.target.returnValue !== 'confirm') {
    $('home').focus({ preventScroll: true });
    return;
  }
  document.body.classList.remove('hud-arrive');
  clearInput(); hideDeparture();
  if (reducedMotion.matches || document.hidden) showHome();
  else animateEntrance('returning', showHome);
});
$('sound').addEventListener('click', () => {
  soundEnabled = !soundEnabled; updateUI();
  $('sound').setAttribute('aria-pressed', String(soundEnabled)); tone(520);
});
$('theme').addEventListener('click', () => {
  preferences.theme = preferences.theme === 'dark' ? 'light' : 'dark';
  savePreference(storage, 'theme', preferences.theme); refreshPreferences();
});
function setLocale(locale) {
  preferences.locale = locale;
  savePreference(storage, 'locale', preferences.locale); refreshPreferences();
  const key = game.state === 'over' ? 'announceOver' : game.state === 'paused' ? 'announcePaused' : game.state === 'entering' ? 'announceEntering' : game.state === 'running' ? 'announceRunning' : loadState === 'ready' ? 'announceReady' : loadState === 'error' ? 'announceError' : 'loading';
  announce(key, { score: game.score });
}
$('language').addEventListener('click', () => setLocale(preferences.locale === 'zh-CN' ? 'en' : 'zh-CN'));
$('settings-locale').addEventListener('change', event => setLocale(event.target.value));
function updateHelpScroll() {
  const scroll = $('help-scroll'), frame = scroll.parentElement;
  frame.classList.toggle('can-scroll-up', scroll.scrollTop > 1);
  frame.classList.toggle('can-scroll-down', scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop > 2);
}
$('help-scroll').addEventListener('scroll', updateHelpScroll, { passive: true });
if (typeof ResizeObserver !== 'undefined') {
  const helpObserver = new ResizeObserver(updateHelpScroll);
  helpObserver.observe($('help-scroll'));
  helpObserver.observe(document.querySelector('.help-columns'));
}
let helpCloseTimer;
$('touch-mode').addEventListener('change', (event) => {
  preferences.touchMode = event.target.value;
  savePreference(storage, 'touchMode', preferences.touchMode);
  clearInput(); updateUI();
  requestAnimationFrame(updateHelpScroll);
});
$('toggle-touch-buttons').addEventListener('change', (event) => {
  preferences.touchButtons = event.target.checked ? 'on' : 'off';
  savePreference(storage, 'touchButtons', preferences.touchButtons);
  clearInput(); updateUI();
  requestAnimationFrame(updateHelpScroll);
});
let helpBackdropDown = false;
function outsideHelp(event) {
  const rect = $('help-dialog').getBoundingClientRect();
  return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
}
function finishHelpClose() {
  if ($('help-dialog').open && $('help-dialog').dataset.motion === 'closing') $('help-dialog').close();
}
function closeHelp() {
  const dialog = $('help-dialog');
  if (!dialog.open || dialog.dataset.motion === 'closing') return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { dialog.close(); return; }
  dialog.dataset.motion = 'closing';
  // 动画事件不可用或被样式覆盖时，也能可靠关闭。
  helpCloseTimer = setTimeout(finishHelpClose, 220);
}
$('help').addEventListener('click', () => {
  if ($('help-dialog').open) return;
  pause(); clearTimeout(helpCloseTimer);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) $('help-dialog').dataset.motion = 'opening';
  $('help-dialog').showModal(); $('help-scroll').scrollTop = 0;
  requestAnimationFrame(updateHelpScroll);
});
$('help-dialog').querySelector('form').addEventListener('submit', (event) => { event.preventDefault(); closeHelp(); });
$('help-dialog').addEventListener('cancel', (event) => { event.preventDefault(); closeHelp(); });
$('help-dialog').addEventListener('pointerdown', (event) => {
  helpBackdropDown = event.button === 0 && event.target === $('help-dialog') && outsideHelp(event);
});
$('help-dialog').addEventListener('pointercancel', () => { helpBackdropDown = false; });
$('help-dialog').addEventListener('click', (event) => {
  if (helpBackdropDown && event.target === $('help-dialog') && outsideHelp(event)) closeHelp();
  helpBackdropDown = false;
});
$('help-dialog').addEventListener('animationend', (event) => {
  if (event.target !== $('help-dialog')) return;
  if (event.animationName === 'help-out') finishHelpClose();
  else if (event.animationName === 'help-in' && $('help-dialog').dataset.motion === 'opening') delete $('help-dialog').dataset.motion;
});
$('help-dialog').addEventListener('close', () => {
  helpBackdropDown = false;
  clearTimeout(helpCloseTimer); delete $('help-dialog').dataset.motion;
  clearInput();
  if (game.state === 'paused') $('continue').focus({ preventScroll: true });
});
$('reset-score').addEventListener('click', () => {
  if (game.state !== 'ready') return;
  clearInput(); $('reset-error').hidden = true; updateUI(); $('reset-dialog').showModal();
});
$('confirm-reset').addEventListener('click', () => {
  if (!$('reset-dialog').open || game.state !== 'ready') return;
  if (!clearBestScore(storage)) { $('reset-error').hidden = false; return; }
  best = 0; startingBest = 0; updateUI(); $('reset-dialog').close('confirmed'); announce('scoreCleared');
});
$('reset-dialog').addEventListener('close', clearInput);

document.addEventListener('keydown', (event) => {
  if (modalOpen() || event.ctrlKey || event.metaKey || event.altKey) return;
  const code = event.code;
  // 保留 Tab 选中设置按钮后的原生 Space/Enter 激活行为。
  if (event.target instanceof HTMLButtonElement && !['start', 'continue'].includes(event.target.id)) return;
  if (![...jumpKeys, ...duckKeys, 'KeyP', 'Escape', 'Enter'].includes(code)) return;
  event.preventDefault();
  if (event.repeat) return;
  if (code === 'KeyP' || code === 'Escape') { if (game.state === 'paused') resume(); else pause(); return; }
  if (game.state === 'resuming') return;
  if (code === 'Enter') { activate(); return; }
  if (jumpKeys.has(code)) {
    if (!['running', 'entering'].includes(game.state)) {
      activate();
      if (game.state === 'resuming') return;
    } else jump();
    heldJumpKeys.add(code);
  } else if (duckKeys.has(code)) { heldDuckKeys.add(code); game.duck(true); }
});
document.addEventListener('keyup', (event) => {
  heldJumpKeys.delete(event.code); heldDuckKeys.delete(event.code);
  if (jumpKeys.has(event.code) && !heldJumpKeys.size && !jumpPointers.size) game.releaseJump();
  if (duckKeys.has(event.code) && !heldDuckKeys.size && !duckPointers.size) game.duck(false);
});

function bindHold(id, pointers, down, up) {
  const button = $(id);
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault(); button.setPointerCapture(event.pointerId); pointers.add(event.pointerId);
    button.classList.add('is-pressed');
    down();
  });
  const release = (event) => {
    pointers.delete(event.pointerId);
    if (!pointers.size) {
      button.classList.remove('is-pressed');
      up();
    }
  };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
  // 为屏幕阅读器生成的 click 保留等价操作。
  button.addEventListener('click', (event) => { if (event.detail === 0) { down(); up(); } });
}
bindHold('jump', jumpPointers, jump, () => { if (!heldJumpKeys.size) game.releaseJump(); });
bindHold('duck', duckPointers, () => game.duck(true), () => { if (!heldDuckKeys.size) game.duck(false); });
$('scene').addEventListener('pointerdown', (event) => {
  if (!['running', 'entering'].includes(game.state) || event.button !== 0 || singleHandControls()) return;
  event.preventDefault(); $('scene').setPointerCapture(event.pointerId);
  const rect = $('scene').getBoundingClientRect();
  if (touchLayout.matches && event.clientX < rect.left + rect.width / 2) {
    duckPointers.add(event.pointerId); game.duck(true);
  } else { jumpPointers.add(event.pointerId); jump(); }
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  $('scene').addEventListener(type, (event) => {
    jumpPointers.delete(event.pointerId); duckPointers.delete(event.pointerId);
    if (!jumpPointers.size && !heldJumpKeys.size) game.releaseJump();
    if (!duckPointers.size && !heldDuckKeys.size) game.duck(false);
  });
}
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  pause(); finishEntranceMotion?.();
});
window.addEventListener('pagehide', pause);
window.addEventListener('resize', () => {
  if ($('help-dialog').open) requestAnimationFrame(updateHelpScroll);
  if (renderer) { pause(); renderer.resize(); game.resize(renderer.width); renderer.draw(game); }
});
reducedMotion.addEventListener('change', (event) => {
  if (event.matches) finishEntranceMotion?.();
  if (renderer) { renderer.reduced = event.matches; renderer.draw(game); }
});

function frame(time) {
  const state = game.state;
  if (renderer && (state === 'entering' || state === 'running' || state === 'resuming')) {
    const dt = lastTime ? (time - lastTime) / 1000 : 0;
    if (game.update(dt)) tone(640);
    if (state === 'entering' && game.state === 'running') {
      document.body.classList.add('hud-arrive'); showDeparture();
    }
    if (game.state !== 'resuming') renderer.draw(game);
    if (game.state !== previousState) updateUI();
    else if (game.state === 'running') updateScore();
    else if (game.state === 'resuming') updateResumeCountdown();
  }
  lastTime = time; requestAnimationFrame(frame);
}
refreshPreferences(); void loadSprite(); requestAnimationFrame(frame);
