// Header controls (Play/Pause, Speed, Sound, New season) and the keyboard shortcuts:
//   Space = play/pause   + / - = speed   M = sound   S = step one event (while paused)

export const SPEEDS = [0.5, 1, 2, 4, 8];

export interface ControlHandlers {
  togglePlay(): void;
  setSpeed(speed: number): void;
  toggleSound(): void;
  newSeason(): void;
  step(): void;
  openSettings(): void;
}

export class Controls {
  private readonly play: HTMLButtonElement;
  private readonly speed: HTMLSelectElement;
  private readonly sound: HTMLButtonElement;
  private currentSpeed = 1;

  constructor(
    root: HTMLElement,
    private readonly handlers: ControlHandlers,
  ) {
    this.play = root.querySelector('#play') as HTMLButtonElement;
    this.speed = root.querySelector('#speed') as HTMLSelectElement;
    this.sound = root.querySelector('#sound') as HTMLButtonElement;
    const newSeason = root.querySelector('#newSeason') as HTMLButtonElement;
    const step = root.querySelector('#step') as HTMLButtonElement;
    const settings = root.querySelector('#settings') as HTMLButtonElement;

    this.play.addEventListener('click', () => handlers.togglePlay());
    this.speed.addEventListener('change', () => handlers.setSpeed(Number(this.speed.value)));
    this.sound.addEventListener('click', () => handlers.toggleSound());
    newSeason.addEventListener('click', () => handlers.newSeason());
    step.addEventListener('click', () => handlers.step());
    settings.addEventListener('click', () => handlers.openSettings());
    document.addEventListener('keydown', (event) => this.onKey(event));
  }

  setRunning(running: boolean): void {
    this.play.textContent = running ? 'Pause' : 'Play';
    this.play.setAttribute('aria-label', running ? 'Pause' : 'Play');
  }

  setSpeed(speed: number): void {
    this.currentSpeed = speed;
    this.speed.value = String(speed);
  }

  setSound(on: boolean): void {
    this.sound.textContent = on ? 'Sound on' : 'Sound off';
    this.sound.setAttribute('aria-pressed', String(on));
  }

  private onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // Dialogs (settings, reports) own the keyboard while they are open.
    if (document.querySelector('dialog[open]')) return;
    const target = event.target as HTMLElement;
    const typing = target.matches('input, textarea') || target.isContentEditable;
    if (typing) return;
    // Space on a focused button or select keeps its normal meaning (click / open).
    const onControl = target.matches('button, select, a');

    switch (event.key) {
      case ' ':
        if (onControl) return;
        event.preventDefault();
        this.handlers.togglePlay();
        break;
      case '+':
      case '=':
        this.handlers.setSpeed(this.nextSpeed(1));
        break;
      case '-':
      case '_':
        this.handlers.setSpeed(this.nextSpeed(-1));
        break;
      case 'm':
      case 'M':
        this.handlers.toggleSound();
        break;
      case 's':
      case 'S':
        this.handlers.step();
        break;
      default:
        break;
    }
  }

  private nextSpeed(direction: 1 | -1): number {
    const index = SPEEDS.indexOf(this.currentSpeed);
    const next = Math.max(0, Math.min(SPEEDS.length - 1, (index < 0 ? 1 : index) + direction));
    return SPEEDS[next] as number;
  }
}
