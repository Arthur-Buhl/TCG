// Sons du booster, synthétisés avec Web Audio (aucun fichier). Son coupé / volume : menu Réglages (localStorage).
import type { Rarity } from "./types";

const KEY = "sfx-muted";
const VOL_KEY = "sfx-volume";
const listeners = new Set<() => void>();
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let master: GainNode | null = null;
let portalBus: GainNode | null = null;

export function isMuted() {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(KEY) === "1";
}
export function setMuted(m: boolean) {
  localStorage.setItem(KEY, m ? "1" : "0");
  listeners.forEach((l) => l());
}
/** Volume 0 → 1 (0,7 par défaut). */
export function getVolume() {
  if (typeof window === "undefined") return 0.7;
  const v = Number(localStorage.getItem(VOL_KEY));
  return localStorage.getItem(VOL_KEY) === null || Number.isNaN(v) ? 0.7 : Math.min(1, Math.max(0, v));
}
export function setVolume(v: number) {
  localStorage.setItem(VOL_KEY, String(v));
  if (master && ctx) master.gain.setTargetAtTime(v, ctx.currentTime, 0.02);
  listeners.forEach((l) => l());
}
export function subscribeMuted(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** À appeler sur un geste (clic / toucher) : les navigateurs bloquent le son avant. */
export function unlockAudio() {
  if (typeof window === "undefined") return;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    master = ctx.createGain();
    master.gain.value = getVolume();
    master.connect(ctx.destination);
  }
  // iOS : état « interrupted » après un appel ou un verrouillage
  if (ctx.state !== "running") ctx.resume().catch(() => {});
}

function audio() {
  if (isMuted()) return null;
  unlockAudio();
  return ctx && noise && master ? { c: ctx, n: noise, out: master } : null;
}

/** Bruit filtré (déchirure, froissement, souffle). */
function burst(o: { dur: number; gain: number; freq: number; freqEnd?: number; q?: number; type?: BiquadFilterType; delay?: number; attack?: number }) {
  const a = audio();
  if (!a) return;
  const t = a.c.currentTime + (o.delay ?? 0);
  const src = a.c.createBufferSource();
  src.buffer = a.n;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = a.c.createBiquadFilter();
  f.type = o.type ?? "bandpass";
  f.Q.value = o.q ?? 1.2;
  f.frequency.setValueAtTime(o.freq, t);
  if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, t + o.dur);
  const g = a.c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + (o.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f).connect(g).connect(a.out);
  src.start(t, Math.random() * 0.5, o.dur + 0.05);
}

/** Note (carillon, impact grave). */
function tone(o: { freq: number; freqEnd?: number; dur: number; gain: number; type?: OscillatorType; delay?: number }) {
  const a = audio();
  if (!a) return;
  const t = a.c.currentTime + (o.delay ?? 0);
  const osc = a.c.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(o.freqEnd, t + o.dur);
  const g = a.c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(g).connect(a.out);
  osc.start(t);
  osc.stop(t + o.dur + 0.05);
}

let lastScrub = 0;
/** Petit bout de déchirure pendant le glissé (volume selon la vitesse). */
export function sfxScrub(delta: number) {
  const now = performance.now();
  if (now - lastScrub < 35) return;
  lastScrub = now;
  const v = Math.min(1, delta * 12);
  burst({ dur: 0.07, gain: 0.08 + 0.35 * v, freq: 2600 + Math.random() * 1500, q: 1.5 });
  if (Math.random() < 0.5) burst({ dur: 0.04, gain: 0.1 * v + 0.03, freq: 5500, q: 3, delay: 0.02 });
}

/** Déchirure complète (clic) ou fin de déchirure (glissé déjà avancé). */
export function sfxTear(remaining: number) {
  const dur = 0.12 + 0.35 * remaining;
  const n = Math.max(2, Math.round(10 * remaining));
  for (let i = 0; i < n; i++) {
    burst({ dur: 0.06 + Math.random() * 0.05, gain: 0.25 + Math.random() * 0.2, freq: 2000 + Math.random() * 2500, q: 1.4, delay: (i / n) * dur });
  }
  burst({ dur: dur + 0.1, gain: 0.12, freq: 3500, freqEnd: 1500, q: 0.8 });
}

/** La bande s'arrache et la lumière sort. */
export function sfxPop() {
  tone({ freq: 220, freqEnd: 70, dur: 0.18, gain: 0.35 });
  burst({ dur: 0.9, gain: 0.12, freq: 600, freqEnd: 4000, q: 0.7, attack: 0.25 });
  [784, 1175, 1568].forEach((f, i) => tone({ freq: f, dur: 0.9, gain: 0.05, type: "triangle", delay: 0.12 + i * 0.07 }));
}

/** Carte qui part de la pile. */
export function sfxSwish() {
  burst({ dur: 0.18, gain: 0.12, freq: 900, freqEnd: 2800, q: 0.9, attack: 0.04 });
}

/** Montée de tension pendant que la dernière carte se charge. */
export function sfxCharge(ms: number) {
  const s = ms / 1000;
  burst({ dur: s, gain: 0.18, freq: 150, freqEnd: 1800, q: 1.1, attack: s * 0.9 });
  tone({ freq: 55, freqEnd: 110, dur: s, gain: 0.12, type: "sawtooth" });
}

let lastTick = 0;
/** Cliquetis de la roulette à chaque case qui passe sous le repère. */
export function sfxTick() {
  const now = performance.now();
  if (now - lastTick < 40) return;
  lastTick = now;
  burst({ dur: 0.03, gain: 0.22, freq: 2400, q: 4 });
  tone({ freq: 900, freqEnd: 500, dur: 0.03, gain: 0.05, type: "triangle" });
}

/** Mise perdue : deux notes graves, sans insister. */
export function sfxLose() {
  tone({ freq: 196, freqEnd: 185, dur: 0.35, gain: 0.12, type: "triangle" });
  tone({ freq: 147, freqEnd: 131, dur: 0.6, gain: 0.12, type: "triangle", delay: 0.18 });
}

const CHORDS: Partial<Record<Rarity, number[]>> = {
  legendaire: [523, 659, 784, 1047],
  prismatique: [587, 740, 880, 1175, 1480],
  unique: [440, 554, 659, 880, 1109, 1319],
};

/** La carte se retourne : impact + carillon selon la rareté. */
export function sfxReveal(r: Rarity) {
  tone({ freq: 160, freqEnd: 40, dur: 0.5, gain: 0.45 });
  burst({ dur: 0.5, gain: 0.25, freq: 3000, freqEnd: 800, q: 0.6 });
  (CHORDS[r] ?? CHORDS.legendaire!).forEach((f, i) => {
    tone({ freq: f, dur: 1.6, gain: 0.07, type: "triangle", delay: 0.08 + i * 0.09 });
    tone({ freq: f * 2, dur: 1.2, gain: 0.025, delay: 0.08 + i * 0.09 });
  });
}

const SECRET_SOUNDS = {
  corrupt: "/sounds/secret-corrupt.mp3",
  breach: "/sounds/secret-breach.mp3",
  boot: "/sounds/secret-boot.mp3",
  out: "/sounds/secret-out.mp3",
} as const;

type SecretSoundKey = keyof typeof SECRET_SOUNDS;

const rawCache = new Map<string, Promise<ArrayBuffer | null>>();
const decodedCache = new Map<string, AudioBuffer>();
let portalGen = 0;

function fetchRawSound(url: string): Promise<ArrayBuffer | null> {
  let p = rawCache.get(url);
  if (!p) {
    p = fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);
    rawCache.set(url, p);
  }
  return p;
}

/** Précharge en mémoire les bruitages du portail Secrète avant le clic. */
export function preloadSecretSfx() {
  if (typeof window === "undefined") return;
  for (const url of Object.values(SECRET_SOUNDS)) {
    void fetchRawSound(url);
  }
}

function getPortalBus(a: { c: AudioContext; out: GainNode }) {
  if (!portalBus) {
    portalBus = a.c.createGain();
    portalBus.gain.setValueAtTime(1, a.c.currentTime);
    portalBus.connect(a.out);
  }
  return portalBus;
}

/** Coupe proprement les effets sonores du portail Secrète (sortie anticipée ou démontage). */
export function sfxSecretStop() {
  portalGen += 1;
  if (!portalBus || !ctx) return;
  const bus = portalBus;
  const c = ctx;
  portalBus = null;
  const now = c.currentTime;
  bus.gain.cancelScheduledValues(now);
  bus.gain.setValueAtTime(bus.gain.value, now);
  bus.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
  setTimeout(() => {
    try {
      bus.disconnect();
    } catch {
      // Déjà déconnecté
    }
  }, 80);
}

async function getDecodedSound(c: AudioContext, url: string): Promise<AudioBuffer | null> {
  const cached = decodedCache.get(url);
  if (cached) return cached;
  const raw = await fetchRawSound(url);
  if (!raw) return null;
  try {
    const buf = await c.decodeAudioData(raw.slice(0));
    decodedCache.set(url, buf);
    return buf;
  } catch {
    return null;
  }
}

function playSecretSample(
  key: SecretSoundKey,
  o: { gain: number; delay?: number; maxDur?: number; fadeOut?: number; playbackRate?: number },
) {
  const a = audio();
  if (!a) return;
  const gen = portalGen;
  const bus = getPortalBus(a);
  const url = SECRET_SOUNDS[key];

  void getDecodedSound(a.c, url).then((buf) => {
    if (!buf || gen !== portalGen) return;
    const rate = o.playbackRate ?? 1;
    const naturalDur = buf.duration / rate;
    const dur = Math.min(naturalDur, o.maxDur ?? Infinity);
    const fadeOut = Math.min(o.fadeOut ?? 0.16, dur * 0.45);
    const t = a.c.currentTime + (o.delay ?? 0);

    const src = a.c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;

    const g = a.c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.gain, t + 0.015);
    g.gain.setValueAtTime(o.gain, Math.max(t + 0.015, t + dur - fadeOut));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(g).connect(bus);
    src.start(t);
    src.stop(t + dur + 0.02);
  });
}

/** Corruption informatique dès le clic sur la carte Secrète (couvre impact + zoom-in). */
export function sfxSecretImpact(totalEntryMs = 1470) {
  playSecretSample("corrupt", {
    gain: 0.95,
    maxDur: totalEntryMs / 1000,
    fadeOut: 0.18,
  });
}

/** Rupture de faille pendant le zoom dans la carte (~1,3 s). */
export function sfxSecretPortalIn(durMs = 1300) {
  const s = durMs / 1000;
  playSecretSample("breach", {
    gain: 0.72,
    delay: s * 0.25,
    maxDur: s * 0.75,
    fadeOut: 0.16,
  });
}

/** Séquence sonore de l'écran de chargement / erreur système avant la vidéo (~1,85 s). */
export function sfxSecretBoot(durMs = 1850) {
  playSecretSample("boot", {
    gain: 0.85,
    maxDur: durMs / 1000,
    fadeOut: 0.24,
  });
}

/** Retour / dézoom depuis la vidéo vers la carte. */
export function sfxSecretPortalOut(durMs = 1250) {
  playSecretSample("out", {
    gain: 0.7,
    maxDur: durMs / 1000,
    fadeOut: 0.22,
  });
}
