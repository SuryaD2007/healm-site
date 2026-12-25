/**
 * <healm-waitlist>: posts {email, source: "web", website} to the web-waitlist endpoint and shows what
 * happened (the HTTP status and the JSON reply, through replyOutcome, loaded on submit). A request that runs
 * past WAITLIST_TIMEOUT_MS is cut off and, like a network failure, says to check the connection. Errors say what
 * to do next, sit right under the field, and move focus to it. Success swaps the form for a small ring that fills and checks, and moves focus to the confirmation. Under Reduce Motion
 * the ring shows full and checked at once.
 *
 * The live count: only when WaitlistForm.astro put data-waitlist-count-min and data-waitlist-count-round on the
 * count line (.waitlist-count) (the live URL and both site.waitlistCount numbers are set), and only after the page has loaded, the
 * count code loads lazily and GETs the aggregate count. A failure, the time limit or no number leaves the line
 * hidden, with no error (the count code never throws).
 */
import { prefersReducedMotion } from '@/lib/motion';
import type { HealmScanRing } from '@/scripts/scan-ring';
import {
  OFFLINE_MESSAGE,
  WAITLIST_TIMEOUT_MS,
  emailLooksRight,
  emailProblem,
  notReadyMessage,
  requestBody,
} from '@/lib/waitlist-form';

/** True only when countLineOn holds for site.ts's settings; set at build time by astro.config.mjs. */
declare const __HEALM_WAITLIST_COUNT__: boolean;

class HealmWaitlist extends HTMLElement {
  private sending = false;

  connectedCallback() {
    const form = this.querySelector<HTMLFormElement>('[data-form]');
    if (!form || form.dataset.bound) return;
    form.dataset.bound = 'true';
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submit();
    });
    // Once someone has been told what to fix, the message clears as soon as the email looks right.
    this.input.addEventListener('input', () => {
      if (this.input.getAttribute('aria-invalid') === 'true' && emailLooksRight(this.input.value)) this.clearError();
    });
    // The live count, only when the form carries both settings: its code (src/lib/waitlist-count-show.ts and
    // waitlist-count.ts) loads after the page has, to keep it out of the first-load JavaScript. While the count line
    // is off (countLineOn), the build drops this block, so it costs the page nothing.
    if (__HEALM_WAITLIST_COUNT__) {
      const count = this.querySelector<HTMLElement>('[data-waitlist-count-min][data-waitlist-count-round]');
      if (count) {
        const show = () => import('@/lib/waitlist-count-show').then((m) => m.fillCount(count, this.dataset.ready === 'true', this.dataset.url!));
        if (document.readyState === 'complete') show();
        else addEventListener('load', show, { once: true });
      }
    }
  }

  private get input() {
    return this.querySelector<HTMLInputElement>('[data-email-input]')!;
  }

  private async submit() {
    if (this.sending) return;
    const email = this.input.value.trim();
    const problem = emailProblem(email);
    if (problem) {
      this.showError(problem);
      return;
    }
    this.clearError();

    const contact = this.dataset.email ?? '';
    if (this.dataset.ready !== 'true') {
      this.showError(notReadyMessage(contact), false);
      return;
    }

    const website = this.querySelector<HTMLInputElement>('[data-honeypot]')?.value ?? '';
    this.setSending(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), WAITLIST_TIMEOUT_MS);
    try {
      const res = await fetch(this.dataset.url!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody(email, website),
        signal: controller.signal,
      });
      // The reply rules load only now, to keep them out of the home page's first-load JavaScript.
      const { replyOutcome } = await import('@/lib/waitlist-reply');
      const outcome = replyOutcome(res.status, await res.json().catch(() => null));
      if ('done' in outcome) this.showDone();
      else this.showError(outcome.message, outcome.aboutField);
    } catch {
      // An abort (the time limit) or a network failure.
      this.showError(OFFLINE_MESSAGE, false);
    } finally {
      // Whatever happened, the form is never left sending.
      window.clearTimeout(timer);
      this.setSending(false);
    }
  }

  private setSending(on: boolean) {
    this.sending = on;
    const button = this.querySelector<HTMLButtonElement>('[data-submit]')!;
    const label = this.querySelector('[data-submit-label]')!;
    // The button stays enabled until the request starts, and says what is happening while it runs.
    button.setAttribute('aria-busy', String(on));
    label.textContent = on ? 'Joining…' : 'Join the waitlist';
  }

  /** `field` is false when the email is fine and something else went wrong (the network, the service). */
  private showError(text: string, field = true) {
    const box = this.querySelector<HTMLElement>('[data-error]')!;
    this.querySelector('[data-error-text]')!.textContent = text;
    box.hidden = false;
    if (field) this.input.setAttribute('aria-invalid', 'true');
    else this.input.removeAttribute('aria-invalid');
    this.input.focus();
  }

  private clearError() {
    this.querySelector<HTMLElement>('[data-error]')!.hidden = true;
    this.input.removeAttribute('aria-invalid');
  }

  private showDone() {
    this.querySelector<HTMLElement>('[data-form]')!.hidden = true;
    const done = this.querySelector<HTMLElement>('[data-done]')!;
    done.hidden = false;
    this.querySelector<HTMLElement>('[data-done-title]')?.focus();
    // The ring's code loads after first paint (ScanRing.astro); this waits for it when the sign-up came first, and
    // resolves at once otherwise. The thank-you above never waits for it. The ring needs a frame to lay out before it
    // fills.
    import('@/scripts/scan-ring')
      .then(() =>
        requestAnimationFrame(() => {
          const ring = done.querySelector<HealmScanRing>('healm-scan-ring');
          if (prefersReducedMotion()) ring?.setProgress(1);
          else ring?.play();
        }),
      )
      .catch(() => {});
  }
}

if (!customElements.get('healm-waitlist')) customElements.define('healm-waitlist', HealmWaitlist);
