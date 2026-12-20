// Sound: tiny WebAudio tones, no audio files. The engine listens to simulation events, just like the
// renderer does, and plays the prototype's sounds. It is off until the viewer turns it on, and the
// browser only allows audio after a click, so the AudioContext is created on first use.

import type { Engine } from '../sim/engine';
import type { SimEvent } from '../sim/events';

/** One note of a sound effect. */
export interface Note {
  freq: number;
  duration: number;
  type: OscillatorType;
  volume: number;
  /** Seconds after the sound starts. */
  delay?: number;
}

/** The notes for an event, or an empty list for events with no sound. Pure, so it is testable. */
export function notesFor(e: SimEvent): Note[] {
  const chime: Note[] = [
    { freq: 523, duration: 0.25, type: 'triangle', volume: 0.04 },
    { freq: 659, duration: 0.25, type: 'triangle', volume: 0.04, delay: 0.08 },
    { freq: 784, duration: 0.35, type: 'triangle', volume: 0.04, delay: 0.16 },
  ];
  const fanfare: Note[] = [523, 659, 784, 1047].map((freq, i) => ({
    freq,
    duration: 0.4,
    type: 'triangle',
    volume: 0.05,
    delay: i * 0.12,
  }));
  switch (e.type) {
    case 'matchStarted':
    case 'newVersion':
    case 'allianceFormed':
    case 'betrayal':
      return chime;
    case 'matchWon':
    case 'seasonWon':
      return fanfare;
    case 'breach': {
      const deep = e.target === 'dc';
      const note: Note = {
        freq: deep ? 82 : 110,
        duration: 0.3,
        type: 'sawtooth',
        volume: 0.035,
      };
      return e.tech === 'zeroday' || e.target === 'dc' || e.target === 'db'
        ? [note, ...chime]
        : [note];
    }
    case 'blocked':
      return [{ freq: 660, duration: 0.08, type: 'square', volume: 0.02 }];
    case 'detected':
      return [
        { freq: 880, duration: 0.1, type: 'square', volume: 0.025 },
        { freq: 660, duration: 0.12, type: 'square', volume: 0.025, delay: 0.1 },
      ];
    case 'honeypotTrap':
      return [
        { freq: 440, duration: 0.15, type: 'triangle', volume: 0.04 },
        { freq: 330, duration: 0.2, type: 'triangle', volume: 0.04, delay: 0.12 },
      ];
    default:
      return [];
  }
}

/** Never play the same kind of sound more often than this (real seconds), so 8x speed is not noise. */
const MIN_GAP_SECONDS = 0.07;
/** And never more than this many notes at once. */
const MAX_NOTES_PER_SECOND = 24;

export class Sound {
  private context: AudioContext | null = null;
  private on = false;
  private volume = 1;
  private lastPlayed = new Map<string, number>();
  private recent: number[] = [];

  constructor(engine: Engine) {
    engine.bus.onAny((event) => this.play(event));
  }

  get enabled(): boolean {
    return this.on;
  }

  /** Turn sound on or off. Must be called from a click or key press the first time. */
  setEnabled(on: boolean): void {
    this.on = on;
    if (!on) return;
    try {
      const Context =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      this.context ??= Context ? new Context() : null;
      void this.context?.resume();
      // A short blip so the viewer knows it works.
      this.tone({ freq: 660, duration: 0.15, type: 'triangle', volume: 0.04 });
    } catch {
      // No audio support: stay silent.
    }
  }

  /** Master volume, 0 to 1. */
  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
  }

  private play(event: SimEvent): void {
    if (!this.on || document.hidden) return;
    const notes = notesFor(event);
    if (notes.length === 0) return;
    const now = performance.now() / 1000;
    const last = this.lastPlayed.get(event.type) ?? -1;
    if (now - last < MIN_GAP_SECONDS) return;
    this.recent = this.recent.filter((t) => now - t < 1);
    if (this.recent.length + notes.length > MAX_NOTES_PER_SECOND) return;
    this.lastPlayed.set(event.type, now);
    for (const note of notes) {
      this.recent.push(now);
      this.tone(note);
    }
  }

  private tone(note: Note): void {
    const context = this.context;
    if (!context || this.volume === 0) return;
    try {
      const start = context.currentTime + (note.delay ?? 0);
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = note.type;
      oscillator.frequency.value = note.freq;
      gain.gain.setValueAtTime(note.volume * this.volume, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + note.duration + 0.02);
    } catch {
      // Ignore audio errors: sound is a bonus.
    }
  }
}
