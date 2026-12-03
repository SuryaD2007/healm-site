/**
 * <healm-try>: the sample questions in "Try a question" (TryChapter.astro) as tabs (the ARIA tabs pattern).
 * The questions show, one answer at a time; a tap or the arrow keys (and Home, End) choose, and the chosen answer
 * fades in on the app's reveal curve (none under Reduce Motion, in CSS). Without this script every answer shows.
 * Nothing here talks to a server: the answers are in the page.
 */
class HealmTry extends HTMLElement {
  private tabs: HTMLButtonElement[] = [];
  private panels: HTMLElement[] = [];

  connectedCallback() {
    const list = this.querySelector<HTMLElement>('[data-try-tabs]');
    this.tabs = Array.from(this.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    this.panels = Array.from(this.querySelectorAll<HTMLElement>('[data-try-panel]'));
    if (!list || !this.tabs.length || this.tabs.length !== this.panels.length) return;

    this.panels.forEach((p, i) => {
      p.setAttribute('role', 'tabpanel');
      p.setAttribute('aria-labelledby', this.tabs[i].id);
      p.tabIndex = 0;
    });
    list.hidden = false;
    this.select(0, false);

    this.tabs.forEach((tab, i) => tab.addEventListener('click', () => this.select(i)));
    list.addEventListener('keydown', (e) => {
      const at = this.tabs.indexOf(document.activeElement as HTMLButtonElement);
      if (at < 0) return;
      const last = this.tabs.length - 1;
      const next = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: last }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      const i = (next + this.tabs.length) % this.tabs.length;
      this.select(i);
      this.tabs[i].focus();
    });
  }

  private select(index: number, animate = true) {
    this.tabs.forEach((tab, i) => {
      const on = i === index;
      if (on && tab.getAttribute('aria-selected') === 'true' && animate) return;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      const panel = this.panels[i];
      panel.hidden = !on;
      panel.classList.remove('is-entering');
      if (on && animate) {
        void panel.offsetWidth; // restart the fade
        panel.classList.add('is-entering');
      }
    });
  }
}

if (!customElements.get('healm-try')) customElements.define('healm-try', HealmTry);
