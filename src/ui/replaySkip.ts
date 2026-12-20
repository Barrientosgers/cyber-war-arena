// The buttons over the kill chain replay: "Skip replay" and "Match report". They are real
// <button>s (keyboard and screen reader friendly) and only visible while the replay is on screen.

export class ReplaySkip {
  private readonly skip: HTMLButtonElement;
  private readonly report: HTMLButtonElement;
  private visible = false;

  constructor(stageBox: HTMLElement, onSkip: () => void, onReport: () => void) {
    this.skip = this.makeButton(stageBox, 'skip-replay', 'Skip replay', onSkip);
    this.report = this.makeButton(stageBox, 'report-btn', 'Match report', onReport);
  }

  private makeButton(
    stageBox: HTMLElement,
    className: string,
    label: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.hidden = true;
    button.addEventListener('click', onClick);
    stageBox.append(button);
    return button;
  }

  /** Called every frame: only touches the page when the visibility changes. */
  sync(show: boolean): void {
    if (show === this.visible) return;
    this.visible = show;
    this.skip.hidden = !show;
    this.report.hidden = !show;
  }
}
