// The Settings dialog: seed, speed, sound volume, reduced effects, MITRE IDs, a share link and
// "Reset everything". It is a native <dialog>, so the browser handles focus trapping and Escape.
// (The Rookie / Veteran agent mode joins this list in Phase 8.)

import type { AgentMode } from '../sim/agents';
import { SPEEDS } from './controls';

export interface SettingsValues {
  seed: number;
  speed: number;
  /** 0 to 1. */
  volume: number;
  reducedEffects: boolean;
  showMitre: boolean;
  agents: AgentMode;
  ollama: boolean;
}

export interface SettingsHandlers {
  /** Start a new season with this seed. */
  applySeed(seed: number): void;
  setSpeed(speed: number): void;
  setVolume(volume: number): void;
  setReducedEffects(on: boolean): void;
  setShowMitre(on: boolean): void;
  /** Switch Rookie / Veteran agents and start a new season. Resolves to an error message, or null. */
  setAgentMode(mode: AgentMode): Promise<string | null>;
  /** Turn the local AI narrator on or off. Resolves to an error message, or null. */
  setOllama(on: boolean): Promise<string | null>;
  /** Is the local AI narrator offered here? (Only when the page is served from this computer.) */
  ollamaOffered: boolean;
  /** The link for "Copy link to this season". */
  shareLink(): string;
  resetEverything(): void;
}

/** The largest seed the game accepts (the random generator uses 32-bit numbers). */
export const MAX_SEED = 2 ** 31 - 1;

/** Parse a seed typed by the viewer: a whole number from 1 to MAX_SEED, or null. */
export function parseSeed(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,10}$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= 1 && value <= MAX_SEED ? value : null;
}

export class SettingsDialog {
  private readonly dialog: HTMLDialogElement;
  private readonly status: HTMLElement;
  private readonly seed: HTMLInputElement;
  private readonly speed: HTMLSelectElement;
  private readonly volume: HTMLInputElement;
  private readonly reduced: HTMLInputElement;
  private readonly mitre: HTMLInputElement;
  private readonly link: HTMLInputElement;
  private readonly agents: HTMLSelectElement;
  private readonly ollama: HTMLInputElement;
  private readonly reset: HTMLButtonElement;
  private resetTimer: number | undefined;

  constructor(private readonly handlers: SettingsHandlers) {
    this.dialog = document.createElement('dialog');
    this.dialog.className = 'modal settings-modal';
    this.dialog.setAttribute('aria-labelledby', 'settingsTitle');
    this.dialog.innerHTML = `
      <div class="modal-head">
        <h2 id="settingsTitle">Settings</h2>
        <button type="button" class="close" aria-label="Close settings">Close</button>
      </div>
      <div class="modal-body" tabindex="0" role="region" aria-label="Settings options">
        <div class="field">
          <label for="setSeed">Seed</label>
          <div class="row">
            <input id="setSeed" type="text" inputmode="numeric" autocomplete="off" aria-describedby="seedHint" />
            <button type="button" id="applySeed">Start new season with this seed</button>
          </div>
          <p class="hint" id="seedHint">A whole number from 1 to ${MAX_SEED.toLocaleString('en-US')}. The same seed always plays the same war.</p>
        </div>
        <div class="field">
          <label for="setAgents">Agents</label>
          <select id="setAgents">
            <option value="rookie">Rookie: start from zero and learn live</option>
            <option value="veteran">Veteran: start with experience from self-play training</option>
          </select>
          <p class="hint">Changing this starts a new season. Veterans were trained by a computer playing thousands of seasons against Rookies.</p>
        </div>
        <div class="field">
          <label for="setSpeed">Speed</label>
          <select id="setSpeed">${SPEEDS.map((s) => `<option value="${s}">${s}×</option>`).join('')}</select>
        </div>
        <div class="field">
          <label for="setVolume">Sound volume</label>
          <input id="setVolume" type="range" min="0" max="100" step="5" />
          <p class="hint">Sound itself is switched on with the Sound button.</p>
        </div>
        <div class="field">
          <label class="check"><input id="setReduced" type="checkbox" /> Reduced effects (no shake, zoom or glitch; fewer particles)</label>
          <label class="check"><input id="setMitre" type="checkbox" /> Show MITRE ATT&amp;CK IDs in captions, the replay and reports</label>
        </div>
        <div class="field" id="ollamaField" hidden>
          <label class="check"><input id="setOllama" type="checkbox" /> Local AI narrator (Ollama)</label>
          <p class="hint">Only for people running this game on their own computer. A small local model writes each nation's doctrine speech and a two-sentence recap. Nothing leaves your computer, the game never waits for it, and it never changes who wins. Setup is in the README.</p>
        </div>
        <div class="field">
          <span class="label">Share this season</span>
          <div class="row">
            <input id="setLink" type="text" readonly aria-label="Link to this season" />
            <button type="button" id="copyLink">Copy link to this season</button>
          </div>
          <p class="hint">Anyone who opens the link watches the same war from the start.</p>
        </div>
        <div class="field">
          <span class="label">Reset everything</span>
          <p class="hint">Erases your saved season, statistics and settings on this device.</p>
          <div class="row"><button type="button" id="resetAll" class="danger">Reset everything</button></div>
        </div>
        <p class="status" id="settingsStatus" role="status"></p>
      </div>`;
    document.body.append(this.dialog);

    const q = <T extends HTMLElement>(selector: string): T =>
      this.dialog.querySelector(selector) as T;
    this.status = q('#settingsStatus');
    this.seed = q('#setSeed');
    this.speed = q('#setSpeed');
    this.volume = q('#setVolume');
    this.reduced = q('#setReduced');
    this.mitre = q('#setMitre');
    this.link = q('#setLink');
    this.agents = q('#setAgents');
    this.ollama = q('#setOllama');
    q<HTMLElement>('#ollamaField').hidden = !handlers.ollamaOffered;
    this.reset = q('#resetAll');

    q<HTMLButtonElement>('.close').addEventListener('click', () => this.dialog.close());
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) this.dialog.close();
    });
    q<HTMLButtonElement>('#applySeed').addEventListener('click', () => this.applySeed());
    this.seed.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') this.applySeed();
    });
    this.agents.addEventListener('change', () => void this.changeAgents());
    this.ollama.addEventListener('change', () => void this.changeOllama());
    this.speed.addEventListener('change', () => handlers.setSpeed(Number(this.speed.value)));
    this.volume.addEventListener('input', () =>
      handlers.setVolume(Number(this.volume.value) / 100),
    );
    this.reduced.addEventListener('change', () => handlers.setReducedEffects(this.reduced.checked));
    this.mitre.addEventListener('change', () => handlers.setShowMitre(this.mitre.checked));
    q<HTMLButtonElement>('#copyLink').addEventListener('click', () => void this.copyLink());
    this.reset.addEventListener('click', () => this.confirmReset());
    this.link.addEventListener('focus', () => this.link.select());
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  open(values: SettingsValues): void {
    this.sync(values);
    this.setStatus('');
    if (!this.dialog.open) this.dialog.showModal();
  }

  /** Update the fields from the current values (also used when speed changes elsewhere). */
  sync(values: SettingsValues): void {
    this.seed.value = String(values.seed);
    this.agents.value = values.agents;
    this.ollama.checked = values.ollama;
    this.speed.value = String(values.speed);
    this.volume.value = String(Math.round(values.volume * 100));
    this.reduced.checked = values.reducedEffects;
    this.mitre.checked = values.showMitre;
    this.link.value = this.handlers.shareLink();
  }

  private setStatus(text: string): void {
    this.status.textContent = text;
  }

  private async changeOllama(): Promise<void> {
    const on = this.ollama.checked;
    this.setStatus(on ? 'Looking for Ollama...' : 'Local AI narrator is off.');
    this.ollama.disabled = true;
    const error = await this.handlers.setOllama(on);
    this.ollama.disabled = false;
    if (error) {
      this.ollama.checked = false;
      this.setStatus(error);
    } else if (on) {
      this.setStatus('Local AI narrator is on. It starts with the next match.');
    }
  }

  private async changeAgents(): Promise<void> {
    const mode: AgentMode = this.agents.value === 'veteran' ? 'veteran' : 'rookie';
    this.setStatus(
      mode === 'veteran' ? 'Loading the Veteran agents...' : 'Switching to Rookies...',
    );
    this.agents.disabled = true;
    const error = await this.handlers.setAgentMode(mode);
    this.agents.disabled = false;
    if (error) {
      this.agents.value = 'rookie';
      this.setStatus(error);
    } else {
      this.link.value = this.handlers.shareLink();
      this.setStatus(
        `New season started with ${mode === 'veteran' ? 'Veteran' : 'Rookie'} agents.`,
      );
    }
  }

  private applySeed(): void {
    const seed = parseSeed(this.seed.value);
    if (seed === null) {
      this.setStatus(`Enter a whole number from 1 to ${MAX_SEED.toLocaleString('en-US')}.`);
      this.seed.focus();
      return;
    }
    this.handlers.applySeed(seed);
    this.link.value = this.handlers.shareLink();
    this.setStatus(`New season started with seed ${seed}.`);
  }

  private async copyLink(): Promise<void> {
    const url = this.handlers.shareLink();
    this.link.value = url;
    try {
      await navigator.clipboard.writeText(url);
      this.setStatus('Link copied.');
    } catch {
      // Clipboard access can be blocked: select the text so the viewer can copy it themselves.
      this.link.focus();
      this.link.select();
      this.setStatus('Press Ctrl+C (or Cmd+C) to copy the selected link.');
    }
  }

  /** Two clicks are needed: the first one only asks "are you sure?". */
  private confirmReset(): void {
    if (this.reset.dataset.armed === 'yes') {
      window.clearTimeout(this.resetTimer);
      this.handlers.resetEverything();
      return;
    }
    this.reset.dataset.armed = 'yes';
    this.reset.textContent = 'Click again to erase everything';
    this.resetTimer = window.setTimeout(() => {
      delete this.reset.dataset.armed;
      this.reset.textContent = 'Reset everything';
    }, 5000);
  }
}
