// A tiny router for the Learn and Stats pages. They live in the same HTML file: the address ends
// in #learn or #stats, the main page is hidden and the page is drawn into #viewContent. The
// browser's Back button works because each page is a normal address change.

export type ViewName = 'learn' | 'stats';

const TITLES: Record<ViewName, string> = { learn: 'Learn', stats: 'Stats' };

/** "#learn" -> "learn"; anything else (including "") -> null, meaning the main page. */
export function viewFromHash(hash: string): ViewName | null {
  const name = hash.replace(/^#/, '');
  return name === 'learn' || name === 'stats' ? name : null;
}

export class Views {
  private current: ViewName | null = null;

  constructor(
    private readonly home: HTMLElement,
    private readonly view: HTMLElement,
    private readonly content: HTMLElement,
    private readonly controls: HTMLElement,
    private readonly render: Record<ViewName, (root: HTMLElement) => void>,
    /** Called when a page opens (true) or the main page returns (false). */
    private readonly onChange: (open: boolean) => void,
  ) {
    window.addEventListener('hashchange', () => this.sync());
    this.sync();
  }

  get open(): ViewName | null {
    return this.current;
  }

  private sync(): void {
    const next = viewFromHash(location.hash);
    if (next === this.current) return;
    const wasOpen = this.current !== null;
    this.current = next;
    if (next) {
      this.render[next](this.content);
      this.home.hidden = true;
      this.view.hidden = false;
      this.controls.hidden = true;
      document.title = `${TITLES[next]} · Cyber War Arena`;
      window.scrollTo(0, 0);
      (this.content.querySelector('#viewTitle') as HTMLElement | null)?.focus({
        preventScroll: true,
      });
      if (!wasOpen) this.onChange(true);
    } else {
      this.home.hidden = false;
      this.view.hidden = true;
      this.controls.hidden = false;
      document.title = 'Cyber War Arena';
      this.onChange(false);
    }
  }
}
