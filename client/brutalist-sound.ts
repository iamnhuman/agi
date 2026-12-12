// Bencho, © 2026 Lorenzo Cabra. MIT licence in public/licenses/bencho-sounds.txt.
// Selected note recipes from github.com/cabralorenzo/bencho/blob/main/sounds/sounds.ts.
type Note = {
  hz: number;
  to?: number;
  glide?: number;
  ms: number;
  gain: number;
  wave?: OscillatorType;
  cut?: number;
  at?: number;
  atk?: number;
  noise?: BiquadFilterType;
  q?: number;
};

const sounds = {
  clack: [
    { hz: 2600, ms: 5, gain: 0.19, noise: "bandpass", q: 0.5, atk: 0.5 },
    { hz: 75, to: 48, ms: 48, gain: 0.071, at: 2, atk: 2, glide: 12 },
    { hz: 55, ms: 48, gain: 0.026, at: 3, atk: 3 },
    { hz: 2800, ms: 5, gain: 0.19, noise: "bandpass", q: 0.5, at: 106, atk: 0.5 },
    { hz: 75, to: 48, ms: 48, gain: 0.077, at: 108, atk: 2, glide: 12 },
    { hz: 55, ms: 48, gain: 0.03, at: 110, atk: 3 },
  ],
  crinkle: [
    { hz: 3400, ms: 22, gain: 0.05, at: 0, q: 2, noise: "bandpass", atk: 1 },
    { hz: 2600, ms: 18, gain: 0.04, at: 34, q: 2, noise: "bandpass", atk: 1 },
    { hz: 4200, ms: 16, gain: 0.035, at: 61, q: 2, noise: "bandpass", atk: 1 },
    { hz: 3000, ms: 24, gain: 0.045, at: 92, q: 2, noise: "bandpass", atk: 1 },
  ],
  tick: [
    { hz: 196, to: 130, ms: 150, gain: 0.07, wave: "sine", cut: 900 },
  ],
  hover: [
    { hz: 790, to: 1140, ms: 44, gain: 0.067, wave: 'sine', atk: 3, glide: 22 },
    { hz: 1620, to: 1390, ms: 26, gain: 0.019, wave: 'sine', atk: 2 },
  ],
} satisfies Record<string, Note[]>;
export type BrutalistSound = keyof typeof sounds;

let context: AudioContext | undefined;
let output: GainNode | undefined;
let noiseBuffer: AudioBuffer | undefined;
let latestRequest = 0;
let hoverEnabled = false;
let lastHover = -Infinity;

function noise(context: AudioContext) {
  if (!noiseBuffer) {
    noiseBuffer = context.createBuffer(1, Math.floor(context.sampleRate * 2), context.sampleRate);
    const channel = noiseBuffer.getChannelData(0);
    for (let index = 0; index < channel.length; index++) channel[index] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

function schedule(context: AudioContext, destination: GainNode, notes: readonly Note[]) {
  const start = context.currentTime + 0.005;
  for (const note of notes) {
    const when = start + (note.at ?? 0) / 1000;
    const end = when + note.ms / 1000;
    let source: AudioScheduledSourceNode;
    let voice: AudioNode;
    if (note.noise) {
      const sample = context.createBufferSource();
      sample.buffer = noise(context);
      sample.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = note.noise;
      filter.frequency.setValueAtTime(note.hz, when);
      filter.Q.value = note.q ?? 1;
      voice = sample.connect(filter);
      sample.start(when, Math.random() * 1.5);
      source = sample;
    } else {
      const oscillator = context.createOscillator();
      oscillator.type = note.wave ?? 'sine';
      oscillator.frequency.setValueAtTime(note.hz, when);
      if (note.to) oscillator.frequency.exponentialRampToValueAtTime(note.to, when + (note.glide ?? note.ms) / 1000);
      source = voice = oscillator;
      if (note.cut) {
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = note.cut;
        voice = oscillator.connect(filter);
      }
      oscillator.start(when);
    }
    source.stop(end + 0.02);
    const gain = context.createGain();
    const attack = Math.min(note.atk ?? 4, note.ms * 0.6) / 1000;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(note.gain, when + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    voice.connect(gain).connect(destination);
  }
}

export function setBrutalistHoverEnabled(enabled: boolean) {
  hoverEnabled = enabled;
  lastHover = -Infinity;
}

export function muteBrutalistSounds() {
  setBrutalistHoverEnabled(false);
  latestRequest++;
  output?.disconnect();
  output = undefined;
}

function audioContext() {
  if (typeof window === 'undefined') return;
  if (!context || context.state === 'closed') {
    const Audio = window.AudioContext ?? (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!Audio) return;
    context = new Audio();
    noiseBuffer = undefined;
    output = undefined;
  }
  return context;
}

function master(ctx: AudioContext) {
  if (!output) {
    output = ctx.createGain();
    output.gain.value = .75;
    output.connect(ctx.destination);
  }
  return output;
}

export function primeBrutalistAudio() {
  if (!hoverEnabled) return;
  try {
    const ctx = audioContext();
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
  } catch { /* Audio is optional. */ }
}

export function playBrutalistHover() {
  if (!hoverEnabled || document.hidden || performance.now() - lastHover < 90) return;
  try {
    const ctx = audioContext();
    // A hover that preceded browser audio activation should never play later.
    if (ctx?.state !== 'running') return;
    lastHover = performance.now();
    schedule(ctx, master(ctx), sounds.hover);
  } catch { /* The pointer stays usable without audio. */ }
}

export async function playBrutalistSound(name: Exclude<BrutalistSound, 'hover'>) {
  if (!Object.hasOwn(sounds, name)) return;
  const request = ++latestRequest;
  try {
    const ctx = audioContext();
    if (!ctx) return;
    if (ctx.state !== 'running') await ctx.resume();
    // A mute or another gesture during resume supersedes this pending cue.
    if (request !== latestRequest || ctx.state !== 'running') return;
    schedule(ctx, master(ctx), sounds[name]);
  } catch {
    // Audio can be unavailable or denied while the interface still works.
  }
}
