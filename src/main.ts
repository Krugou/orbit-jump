import './style.css';
import { Sound } from './audio';
import { Game, type GameEvent } from './game';
import { language, t, toggleLanguage } from './i18n';
import { Renderer } from './render';
import { load, save } from './storage';

const $ = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;

const STEP = 1 / 120;
const TOUCH = matchMedia('(pointer: coarse)').matches;

const bestEl = $<HTMLElement>('#best');
const languageEl = $<HTMLButtonElement>('#language');
const muteEl = $<HTMLButtonElement>('#mute');
const promptEl = $<HTMLElement>('#prompt');
const titleEl = $<HTMLElement>('#prompt-title');
const detailEl = $<HTMLElement>('#prompt-detail');

let best = Number(load('best')) || 0;
let paused = false;
/** Builds the current prompt, so it can be redrawn when the language changes. */
let prompt = () => [t.launch(TOUCH), t.help];

const sound = new Sound(load('muted') === '1');
const renderer = new Renderer($<HTMLCanvasElement>('#stage'));
const game = new Game(onEvent);

function onEvent(e: GameEvent) {
  renderer.handle(e);
  switch (e.type) {
    case 'start':
      sound.start();
      hidePrompt();
      break;
    case 'jump':
      sound.jump(e.ring, e.dive);
      break;
    case 'spark':
      sound.spark(e.multiplier, e.raised);
      break;
    case 'crash':
      sound.crash();
      navigator.vibrate?.(40);
      break;
    case 'over': {
      const record = e.score > best;
      if (record) {
        best = e.score;
        save('best', String(best));
        showBest();
      }
      showPrompt(() => [t.retry(TOUCH), record ? t.newBest(e.score) : t.scored(e.score)]);
    }
  }
}

function writePrompt() {
  [titleEl.textContent, detailEl.textContent] = prompt();
}

function showPrompt(build: () => string[]) {
  prompt = build;
  writePrompt();
  promptEl.removeAttribute('data-hidden');
}

function hidePrompt() {
  promptEl.setAttribute('data-hidden', '');
}

function showBest() {
  bestEl.textContent = String(best);
}

function showMute() {
  muteEl.setAttribute('aria-pressed', String(sound.muted));
}

function showLanguage() {
  document.documentElement.lang = language;
  $('meta[name=description]').setAttribute('content', t.description);
  $('#stage').setAttribute('aria-label', t.playfield);
  $('#best-label').textContent = t.best;
  $('#reset-scores').textContent = t.resetScores;
  muteEl.setAttribute('aria-label', t.mute);
  languageEl.setAttribute('aria-label', t.switchTo);
  languageEl.textContent = language === 'en' ? 'FI' : 'EN';
  languageEl.lang = language === 'en' ? 'fi' : 'en';
  writePrompt();
}

function toggleMute() {
  sound.unlock();
  sound.setMuted(!sound.muted);
  save('muted', sound.muted ? '1' : '0');
  showMute();
}

function press() {
  sound.unlock();
  if (paused) {
    paused = false;
    hidePrompt();
    return;
  }
  game.press();
}

const onButton = (e: Event) => e.target instanceof Element && e.target.closest('button') !== null;

window.addEventListener('pointerdown', (e) => {
  if (e.button === 0 && !onButton(e)) press();
});
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyM' && !e.repeat) toggleMute();
  // With a button focused, Space must operate that button instead.
  if (e.code !== 'Space' || onButton(e)) return;
  e.preventDefault();
  if (!e.repeat) press();
});
window.addEventListener('contextmenu', (e) => e.preventDefault());
muteEl.addEventListener('click', (e) => {
  toggleMute();
  // After a mouse or touch click, hand Space back to the game.
  if (e.detail > 0) muteEl.blur();
});
$<HTMLButtonElement>('#reset-scores').addEventListener('click', (e) => {
  // After a mouse or touch click, hand Space back to the game.
  if (e.detail > 0) (e.currentTarget as HTMLButtonElement).blur();
  if (!confirm(t.resetConfirm)) return;
  best = 0;
  save('best', '0');
  showBest();
});
languageEl.addEventListener('click', (e) => {
  toggleLanguage();
  showLanguage();
  if (e.detail > 0) languageEl.blur();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'playing' && !paused) {
    paused = true;
    showPrompt(() => [t.paused, t.resume(TOUCH)]);
  }
});
new ResizeObserver(() => renderer.resize()).observe($('#stage'));

showBest();
showMute();
showLanguage();

let last = performance.now();
let pending = 0;

function frame(now: number) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (!paused) {
    pending += dt;
    while (pending >= STEP) {
      game.step(STEP);
      pending -= STEP;
    }
  }
  renderer.draw(game, paused ? 0 : dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (import.meta.env.DEV) Object.assign(window, { game });
