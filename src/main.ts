import './style.css';
import { Sound } from './audio';
import { Game, type GameEvent } from './game';
import { Renderer } from './render';
import { load, save } from './storage';

const $ = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;

const STEP = 1 / 120;
const VERB = matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click or press Space';

const bestEl = $<HTMLElement>('#best');
const muteEl = $<HTMLButtonElement>('#mute');
const promptEl = $<HTMLElement>('#prompt');
const titleEl = $<HTMLElement>('#prompt-title');
const detailEl = $<HTMLElement>('#prompt-detail');

let best = Number(load('best')) || 0;
let paused = false;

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
      showPrompt(`${VERB} to retry`, record ? `New best: ${e.score}` : `You scored ${e.score}`);
    }
  }
}

function showPrompt(title: string, detail: string) {
  titleEl.textContent = title;
  detailEl.textContent = detail;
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

const onMuteButton = (e: Event) => e.target instanceof Node && muteEl.contains(e.target);

window.addEventListener('pointerdown', (e) => {
  if (e.button === 0 && !onMuteButton(e)) press();
});
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyM' && !e.repeat) toggleMute();
  // With the mute button focused, Space must operate the button instead.
  if (e.code !== 'Space' || onMuteButton(e)) return;
  e.preventDefault();
  if (!e.repeat) press();
});
window.addEventListener('contextmenu', (e) => e.preventDefault());
muteEl.addEventListener('click', (e) => {
  toggleMute();
  // After a mouse or touch click, hand Space back to the game.
  if (e.detail > 0) muteEl.blur();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'playing' && !paused) {
    paused = true;
    showPrompt('Paused', `${VERB} to resume`);
  }
});
new ResizeObserver(() => renderer.resize()).observe($('#stage'));

showBest();
showMute();
showPrompt(
  `${VERB} to launch`,
  'Each jump takes you one ring out. From the last ring you dive back to the core, sweeping up sparks on the way.',
);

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
