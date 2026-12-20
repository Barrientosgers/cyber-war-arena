// The "Skip" button over the kill chain replay. It is a real <button>, so it works with the
// keyboard and screen readers, and it is only visible while the replay is on screen.

export class ReplaySkip {
  private readonly button: HTMLButtonElement;
  private visible = false;

  constructor(stageBox: HTMLElement, onSkip: () => void) {
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'skip-replay';
    this.button.textContent = 'Skip replay';
    this.button.hidden = true;
    this.button.addEventListener('click', onSkip);
    stageBox.append(this.button);
  }

  /** Called every frame: only touches the page when the visibility changes. */
  sync(show: boolean): void {
    if (show === this.visible) return;
    this.visible = show;
    this.button.hidden = !show;
  }
}
