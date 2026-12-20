// Season highlights: the last 8 big moments, labeled "S<season> M<match> · ...".

import { highlight } from '../narration/templates';
import type { Engine } from '../sim/engine';
import { esc } from './dom';

const MAX_ITEMS = 8;
const EMPTY = '<p class="ts muted0">Big moments will land here.</p>';

export class Highlights {
  private items: { text: string; color: string; reportId: number | null }[] = [];

  /**
   * `latestReportId` says which after-action report belongs to a match that just ended;
   * `onOpenReport` is called when the viewer presses a "Report" button.
   */
  constructor(
    private readonly root: HTMLElement,
    engine: Engine,
    latestReportId: () => number | null = () => null,
    private readonly onOpenReport: (id: number) => void = () => undefined,
  ) {
    engine.bus.onAny((event) => {
      const item = highlight(event);
      if (!item) return;
      this.items = [
        {
          text: `S${event.season} M${event.match} · ${item.text}`,
          color: item.color,
          reportId: event.type === 'matchWon' ? latestReportId() : null,
        },
        ...this.items,
      ].slice(0, MAX_ITEMS);
      this.render();
    });
    this.root.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
        'button[data-report]',
      );
      if (button) this.onOpenReport(Number(button.dataset.report));
    });
    this.render();
  }

  reset(): void {
    this.items = [];
    this.render();
  }

  private render(): void {
    this.root.innerHTML = this.items.length
      ? this.items
          .map(
            (h) =>
              `<div class="hl"><span class="dot" style="background:${h.color}" aria-hidden="true"></span><span>${esc(h.text)}</span>${
                h.reportId === null
                  ? ''
                  : `<button type="button" class="hl-report" data-report="${h.reportId}" aria-label="Open the after-action report: ${esc(h.text)}">Report</button>`
              }</div>`,
          )
          .join('')
      : EMPTY;
  }
}
