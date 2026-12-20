// The intro overlay on the stage, with the "Start the war" button.

export class Intro {
  private readonly root: HTMLElement;

  constructor(stage: HTMLElement, onStart: () => void, resumeLabel: string | null = null) {
    this.root = document.createElement('div');
    this.root.className = 'intro';
    this.root.innerHTML = resumeLabel
      ? `<div>
      <h2>Welcome back.</h2>
      <p>Your war is saved: ${resumeLabel}. The nations remember everything they learned.</p>
      <button type="button" class="go">Continue the war</button>
      <p class="tip">Want a fresh start? Use New season in the header.</p>
    </div>`
      : `<div>
      <h2>Three AI nations.<br>One network war.</h2>
      <p>They start knowing nothing. Every attack teaches them something. Watch them hack, defend, ally, betray and invent new weapons. All simulated: no real system is touched.</p>
      <button type="button" class="go">Start the war</button>
      <p class="tip">Tip: turn on sound and try 2× speed.</p>
    </div>`;
    const button = this.root.querySelector('button') as HTMLButtonElement;
    button.addEventListener('click', onStart);
    stage.append(this.root);
    button.focus({ preventScroll: true });
  }

  hide(): void {
    this.root.hidden = true;
  }

  show(): void {
    this.root.hidden = false;
  }
}
