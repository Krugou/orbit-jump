import { load, save } from './storage';

const en = {
  description: 'A one-button arcade game. Jump between orbits, dodge debris, chain sparks.',
  playfield: 'Orbit Jump playfield',
  best: 'Best',
  resetScores: 'Reset scores',
  resetConfirm: 'Reset your best score?',
  mute: 'Mute sound',
  /** Label of the switch, which names the other language in that language. */
  switchTo: 'Vaihda suomeksi',
  launch: (touch: boolean) => `${touch ? 'Tap' : 'Click or press Space'} to launch`,
  retry: (touch: boolean) => `${touch ? 'Tap' : 'Click or press Space'} to retry`,
  resume: (touch: boolean) => `${touch ? 'Tap' : 'Click or press Space'} to resume`,
  paused: 'Paused',
  help: 'Each jump takes you one ring out. From the last ring you dive back to the core, sweeping up sparks on the way.',
  scored: (score: number) => `You scored ${score}`,
  newBest: (score: number) => `New best: ${score}`,
};

export type Strings = typeof en;

const fi: Strings = {
  description: 'Yhden napin arcadepeli. Hypi kiertoradalta toiselle, väistä romua ja kerää kipinöitä.',
  playfield: 'Orbit Jump -pelikenttä',
  best: 'Ennätys',
  resetScores: 'Nollaa tulokset',
  resetConfirm: 'Nollataanko ennätyksesi?',
  mute: 'Mykistä äänet',
  switchTo: 'Switch to English',
  launch: (touch) => `Aloita ${touch ? 'napauttamalla' : 'klikkaamalla tai välilyönnillä'}`,
  retry: (touch) => `Yritä uudelleen ${touch ? 'napauttamalla' : 'klikkaamalla tai välilyönnillä'}`,
  resume: (touch) => `Jatka ${touch ? 'napauttamalla' : 'klikkaamalla tai välilyönnillä'}`,
  paused: 'Tauko',
  help: 'Jokainen hyppy vie yhden renkaan ulommas. Uloimmalta renkaalta syöksyt takaisin ytimeen ja keräät kipinät matkan varrelta.',
  scored: (score) => `Pisteet: ${score}`,
  newBest: (score) => `Uusi ennätys: ${score}`,
};

const languages = { en, fi };
export type Language = keyof typeof languages;

const isLanguage = (value: string | null): value is Language => value === 'en' || value === 'fi';

/** A saved choice wins; otherwise the first supported browser language. */
function detect(): Language {
  const saved = load('language');
  if (isLanguage(saved)) return saved;
  return navigator.languages.map((tag) => tag.toLowerCase().split('-')[0]).find(isLanguage) ?? 'en';
}

export let language = detect();
export let t: Strings = languages[language];

export function toggleLanguage() {
  language = language === 'en' ? 'fi' : 'en';
  t = languages[language];
  save('language', language);
}
