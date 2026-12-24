// OWNER: infra agent (PLAN.md §9, package F). All sounds are synthesized with Web Audio — no files.
import { useEffect, useRef } from 'react';
import type { Cue, Fx } from '../game/types';

/** Seconds from the start of a cue to the start of the next one (PLAN.md §7). */
const CUE_GAP: Record<Cue, number> = {
  ding: 0.45,
  strike: 0.9,
  buzzer: 0.5,
  fanfare: 0.9,
  roundStart: 0.8,
  win: 2,
  duplicate: 0.4,
  timeUp: 1.2,
  flip: 0.1,
};

// Cues asked for while the context is still starting are played once it runs,
// unless they would arrive this late.
const MAX_START_DELAY_MS = 600;

const SILENCE = 0.0001;

interface Engine {
  ctx: AudioContext;
  out: GainNode;
}

let engine: Engine | null = null;

type AudioContextCtor = typeof AudioContext;

function audioContextCtor(): AudioContextCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.AudioContext ?? (window as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
}

// Creating a context before any gesture only earns an autoplay warning, so wait for one.
function hasUserActivation(): boolean {
  if (typeof navigator === 'undefined') return false;
  const activation = (navigator as { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return activation ? activation.hasBeenActive : true;
}

function getEngine(): Engine | null {
  if (engine) return engine;
  const Ctor = audioContextCtor();
  if (!Ctor) return null;
  try {
    const ctx = new Ctor();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 12;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.25;
    const out = ctx.createGain();
    out.gain.value = 0.8;
    out.connect(compressor);
    compressor.connect(ctx.destination);
    engine = { ctx, out };
  } catch {
    return null;
  }
  return engine;
}

/** Resume the AudioContext. Call from a user gesture (click/keydown). */
export async function unlockAudio(): Promise<void> {
  const e = getEngine();
  if (!e) return;
  try {
    // A silent buffer played inside the gesture unlocks iOS Safari too.
    const blip = e.ctx.createBufferSource();
    blip.buffer = e.ctx.createBuffer(1, 1, e.ctx.sampleRate);
    blip.connect(e.out);
    blip.start();
    if (e.ctx.state !== 'running') await e.ctx.resume();
  } catch {
    // Not allowed yet; the next gesture tries again.
  }
}

export function isAudioUnlocked(): boolean {
  return engine?.ctx.state === 'running';
}

export function playCue(cue: Cue): void {
  playCues([cue]);
}

/** Plays cues one after another with natural gaps. */
export function playCues(cues: Cue[]): void {
  try {
    if (cues.length === 0) return;
    const e = engine ?? (hasUserActivation() ? getEngine() : null);
    if (!e) return;
    const { ctx } = e;
    if (ctx.state === 'running') {
      scheduleCues(ctx, e.out, cues, ctx.currentTime + 0.01);
      return;
    }
    // Scheduling on a suspended clock would queue sounds and play them all at
    // once on resume, so only play if the context starts promptly.
    if (!hasUserActivation()) return;
    const asked = performance.now();
    ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running' && performance.now() - asked < MAX_START_DELAY_MS) {
          scheduleCues(ctx, e.out, cues, ctx.currentTime + 0.01);
        }
      })
      .catch(() => {});
  } catch {
    // Sound is decoration; never let it break the game.
  }
}

/**
 * Schedules cues on any context (also an OfflineAudioContext) starting at
 * `at`, and returns when the sequence ends.
 */
export function scheduleCues(ctx: BaseAudioContext, destination: AudioNode, cues: Cue[], at: number): number {
  let t = at;
  for (const cue of cues) {
    const voice = VOICES[cue];
    if (!voice) continue;
    voice({ ctx, out: destination }, t);
    t += CUE_GAP[cue];
  }
  return t;
}

/** Plays fx.cues whenever fx.id changes after mount (never on first render) and enabled is true. */
export function useFxPlayer(fx: Fx | undefined, enabled: boolean): void {
  const seenId = useRef(fx?.id);
  useEffect(() => {
    if (!fx || seenId.current === fx.id) return;
    // The first fx seen after mounting without one is a baseline, not news.
    const fresh = seenId.current !== undefined;
    seenId.current = fx.id;
    if (fresh && enabled && fx.cues.length > 0) playCues(fx.cues);
  }, [fx, enabled]);
}

// ---------------------------------------------------------------------------
// Synthesis
// ---------------------------------------------------------------------------

interface Bus {
  ctx: BaseAudioContext;
  out: AudioNode;
}

type Voice = (bus: Bus, at: number) => void;

const NOTE = {
  C4: 261.63,
  G4: 392,
  C5: 523.25,
  E5: 659.25,
  G5: 783.99,
  C6: 1046.5,
  E6: 1318.51,
};

function gain(bus: Bus, value: number, to: AudioNode = bus.out): GainNode {
  const node = bus.ctx.createGain();
  node.gain.value = value;
  node.connect(to);
  return node;
}

function filter(bus: Bus, type: BiquadFilterType, frequency: number, q: number, to: AudioNode, dbGain = 0): BiquadFilterNode {
  const node = bus.ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  node.gain.value = dbGain;
  node.connect(to);
  return node;
}

function osc(bus: Bus, type: OscillatorType, freq: number, at: number, stop: number, to: AudioNode, detune = 0): OscillatorNode {
  const node = bus.ctx.createOscillator();
  node.type = type;
  node.frequency.setValueAtTime(freq, at);
  node.detune.value = detune;
  node.connect(to);
  node.start(at);
  node.stop(stop);
  node.onended = () => node.disconnect();
  return node;
}

/** Fast attack, exponential decay. */
function strikeEnvelope(param: AudioParam, at: number, peak: number, attack: number, decay: number): void {
  param.setValueAtTime(SILENCE, at);
  param.exponentialRampToValueAtTime(peak, at + attack);
  param.exponentialRampToValueAtTime(SILENCE, at + attack + decay);
}

/** Attack, flat hold, exponential release. */
function holdEnvelope(param: AudioParam, at: number, peak: number, attack: number, hold: number, release: number): void {
  param.setValueAtTime(0, at);
  param.linearRampToValueAtTime(peak, at + attack);
  param.setValueAtTime(peak, at + attack + hold);
  param.exponentialRampToValueAtTime(SILENCE, at + attack + hold + release);
}

/** A struck tone: one oscillator with its own decaying envelope. */
function pluck(bus: Bus, freq: number, at: number, peak: number, decay: number, type: OscillatorType = 'sine', to = bus.out): void {
  const env = gain(bus, 0, to);
  strikeEnvelope(env.gain, at, peak, 0.004, decay);
  osc(bus, type, freq, at, at + decay + 0.05, env);
}

/** Gentle pitch wobble for held notes. */
function vibrato(bus: Bus, targets: OscillatorNode[], at: number, stop: number, cents: number): void {
  const depth = bus.ctx.createGain();
  depth.gain.setValueAtTime(0, at);
  depth.gain.linearRampToValueAtTime(cents, at + 0.25);
  for (const target of targets) depth.connect(target.detune);
  osc(bus, 'sine', 5.5, at, stop, depth);
}

/** The game-show "ehhhh": detuned low saws, lowpassed and given a nasal "eh" formant. */
function buzz(bus: Bus, at: number, length: number, base: number): void {
  const formant2 = filter(bus, 'peaking', 1750, 2, bus.out, 4);
  const formant1 = filter(bus, 'peaking', 620, 1.4, formant2, 7);
  const tone = filter(bus, 'lowpass', 1100, 0.8, formant1);
  const env = gain(bus, 0, tone);
  const release = Math.min(0.1, length / 4);
  holdEnvelope(env.gain, at, 0.3, 0.015, length - 0.015 - release, release);
  const stop = at + length + 0.05;
  osc(bus, 'sawtooth', base, at, stop, gain(bus, 0.5, env));
  osc(bus, 'sawtooth', base, at, stop, gain(bus, 0.45, env), 24);
  osc(bus, 'square', base / 2, at, stop, gain(bus, 0.25, env), -9);
}

/** A soft brass-like chord: detuned saws through a lowpass that opens on the attack. */
function brass(bus: Bus, freqs: number[], at: number, hold: number, release: number, peak: number): OscillatorNode[] {
  const tone = filter(bus, 'lowpass', 700, 1, bus.out);
  tone.frequency.setValueAtTime(700, at);
  tone.frequency.linearRampToValueAtTime(2600, at + 0.06);
  tone.frequency.exponentialRampToValueAtTime(1500, at + 0.5);
  const env = gain(bus, 0, tone);
  holdEnvelope(env.gain, at, peak, 0.04, hold, release);
  const stop = at + 0.04 + hold + release + 0.05;
  const oscs: OscillatorNode[] = [];
  for (const freq of freqs) {
    oscs.push(osc(bus, 'sawtooth', freq, at, stop, env, -5));
    oscs.push(osc(bus, 'sawtooth', freq, at, stop, env, 5));
    pluck(bus, freq, at, 0.08, hold + release, 'triangle');
  }
  return oscs;
}

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseCache.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.1), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, buffer);
  }
  return buffer;
}

const VOICES: Record<Cue, Voice> = {
  ding(bus, at) {
    pluck(bus, 1568, at, 0.26, 1.1);
    pluck(bus, 1572, at, 0.12, 0.95);
    pluck(bus, 3136, at, 0.09, 0.45);
    pluck(bus, 4327, at, 0.035, 0.22);
    pluck(bus, 784, at, 0.07, 0.6);
  },

  strike(bus, at) {
    buzz(bus, at, 0.85, 116);
  },

  buzzer(bus, at) {
    buzz(bus, at, 0.45, 116);
  },

  timeUp(bus, at) {
    buzz(bus, at, 1.15, 104);
  },

  fanfare(bus, at) {
    const notes = [NOTE.C5, NOTE.E5, NOTE.G5];
    notes.forEach((freq, i) => {
      pluck(bus, freq, at + i * 0.1, 0.26, 0.28, 'triangle');
      pluck(bus, freq * 2, at + i * 0.1, 0.03, 0.15);
    });
    const t = at + notes.length * 0.1;
    const env = gain(bus, 0);
    holdEnvelope(env.gain, t, 0.32, 0.01, 0.3, 0.28);
    const stop = t + 0.65;
    const held = [osc(bus, 'triangle', NOTE.C6, t, stop, env), osc(bus, 'triangle', NOTE.C5, t, stop, gain(bus, 0.4, env))];
    vibrato(bus, held, t, stop, 9);
    pluck(bus, NOTE.C6 * 2, t, 0.03, 0.4);
  },

  roundStart(bus, at) {
    const sweepEnv = gain(bus, 0, filter(bus, 'lowpass', 3200, 0.7, bus.out));
    holdEnvelope(sweepEnv.gain, at, 0.16, 0.03, 0.16, 0.06);
    const sweep = osc(bus, 'triangle', 220, at, at + 0.3, sweepEnv);
    sweep.frequency.exponentialRampToValueAtTime(1320, at + 0.22);
    const t = at + 0.24;
    for (const freq of [NOTE.C4, NOTE.C5, NOTE.E5, NOTE.G5]) pluck(bus, freq, t, 0.12, 0.55, 'triangle');
    pluck(bus, NOTE.C6, t, 0.05, 0.45);
  },

  win(bus, at) {
    const notes = [NOTE.G4, NOTE.C5, NOTE.E5, NOTE.G5];
    notes.forEach((freq, i) => {
      pluck(bus, freq, at + i * 0.11, 0.18, 0.3, 'triangle');
      pluck(bus, freq * 2, at + i * 0.11, 0.025, 0.15);
    });
    const t = at + 0.48;
    const held = brass(bus, [NOTE.C4, NOTE.G4, NOTE.C5, NOTE.E5, NOTE.G5], t, 0.95, 0.5, 0.07);
    vibrato(bus, held, t + 0.2, t + 1.6, 7);
    for (const [i, freq] of [NOTE.C6, NOTE.E6].entries()) pluck(bus, freq, t + i * 0.04, 0.05, 1.1);
  },

  duplicate(bus, at) {
    const tone = filter(bus, 'lowpass', 1800, 0.7, bus.out);
    for (const t of [at, at + 0.17]) {
      const env = gain(bus, 0, tone);
      holdEnvelope(env.gain, t, 0.2, 0.006, 0.08, 0.04);
      osc(bus, 'square', 660, t, t + 0.15, env);
    }
  },

  flip(bus, at) {
    const source = bus.ctx.createBufferSource();
    source.buffer = noiseBuffer(bus.ctx);
    const env = gain(bus, 0, filter(bus, 'bandpass', 3200, 1.6, bus.out));
    strikeEnvelope(env.gain, at, 0.35, 0.002, 0.04);
    source.connect(env);
    source.start(at);
    source.stop(at + 0.08);
    source.onended = () => source.disconnect();
    pluck(bus, 1900, at, 0.05, 0.05);
  },
};
