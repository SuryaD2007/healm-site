/**
 * <healm-carousel>: a row of slides under CSS scroll-snap, with previous and next buttons and the left and right
 * arrow keys. It never moves on its own: only a button, a key, or the reader's own swipe moves it.
 *
 * Inside it: [data-carousel-track] (the scroller), its [data-slide] children, [data-carousel-prev] and
 * [data-carousel-next] (in [data-carousel-controls], hidden until this runs, so a page without JavaScript shows no
 * button that does nothing), and an optional [data-carousel-status] live line that names the slide a button or key
 * brought into view. The logic is src/lib/carousel.ts. Under Reduce Motion the track jumps instead of gliding.
 */
import { actionForKey, Carousel, type CarouselAction } from '@/lib/carousel';
import { prefersReducedMotion } from '@/lib/motion';

class HealmCarousel extends HTMLElement {
  private carousel?: Carousel;
  private track?: HTMLElement;
  private slides: HTMLElement[] = [];
  private prev?: HTMLButtonElement;
  private next?: HTMLButtonElement;
  private status?: HTMLElement | null;
  private resize?: ResizeObserver;

  private sync = () => {
    if (this.carousel && this.prev && this.next) this.carousel.sync(this.prev, this.next);
  };
  private onScroll = () => {
    this.carousel?.settle();
    this.sync();
  };
  private onTake = () => this.carousel?.release();
  private onPrev = () => this.move('prev');
  private onNext = () => this.move('next');
  private onKey = (e: KeyboardEvent) => {
    const action = actionForKey(e);
    if (!action) return;
    e.preventDefault();
    this.move(action);
  };

  connectedCallback() {
    const track = this.querySelector<HTMLElement>('[data-carousel-track]');
    const prev = this.querySelector<HTMLButtonElement>('[data-carousel-prev]');
    const next = this.querySelector<HTMLButtonElement>('[data-carousel-next]');
    if (!track || !prev || !next) return;
    this.track = track;
    this.prev = prev;
    this.next = next;
    this.slides = Array.from(track.querySelectorAll<HTMLElement>(':scope > [data-slide]'));
    this.status = this.querySelector<HTMLElement>('[data-carousel-status]');
    this.carousel = new Carousel(track, this.slides, () => !prefersReducedMotion());

    prev.addEventListener('click', this.onPrev);
    next.addEventListener('click', this.onNext);
    this.addEventListener('keydown', this.onKey);
    track.addEventListener('scroll', this.onScroll, { passive: true });
    for (const type of ['pointerdown', 'touchstart', 'wheel'] as const) {
      track.addEventListener(type, this.onTake, { passive: true });
    }
    this.resize = new ResizeObserver(this.sync);
    this.resize.observe(track);

    this.querySelector('[data-carousel-controls]')?.removeAttribute('hidden');
    this.classList.add('is-ready');
    this.sync();
  }

  disconnectedCallback() {
    this.prev?.removeEventListener('click', this.onPrev);
    this.next?.removeEventListener('click', this.onNext);
    this.removeEventListener('keydown', this.onKey);
    this.track?.removeEventListener('scroll', this.onScroll);
    for (const type of ['pointerdown', 'touchstart', 'wheel'] as const) this.track?.removeEventListener(type, this.onTake);
    this.resize?.disconnect();
  }

  private move(action: CarouselAction) {
    const shown = this.carousel?.go(action);
    if (shown == null) return;
    // Say which slide came into view, for anyone who can't see it move.
    if (this.status) this.status.textContent = this.slides[shown]?.getAttribute('aria-label') ?? '';
  }
}

if (!customElements.get('healm-carousel')) customElements.define('healm-carousel', HealmCarousel);
