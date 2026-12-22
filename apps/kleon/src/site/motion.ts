// Movement for the front page: weighted scrolling, headings that rise line by line, a ribbon
// that draws itself, cards that settle over each other and a ground that changes colour slowly.
// Loaded after the page is readable; without it, or with "reduce motion" on, every piece
// simply stands in its final place.
export async function move(root: HTMLElement): Promise<() => void> {
  const [{ gsap }, { ScrollTrigger }, { SplitText }, { default: Lenis }] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger'), import('gsap/SplitText'), import('lenis'), document.fonts.ready]);
  if (!root.isConnected) return () => undefined;
  gsap.registerPlugin(ScrollTrigger, SplitText); gsap.config({ nullTargetWarn: false });
  const media = gsap.matchMedia(root);
  media.add('(prefers-reduced-motion: no-preference)', () => {
    const lenis = new Lenis({ autoRaf: false, anchors: { offset: -76 }, lerp: .075 }), tick = (time: number) => lenis.raf(time * 1000);
    lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add(tick); gsap.ticker.lagSmoothing(0);
    const all = <T extends Element = HTMLElement>(selector: string) => gsap.utils.toArray<T>(selector, root), ease = 'expo.out';

    for (const heading of all('[data-rise]')) SplitText.create(heading, { type: 'lines', mask: 'lines', linesClass: 'rise', autoSplit: true, onSplit: (split) => gsap.from(split.lines, { yPercent: 118, duration: 1.6, ease, stagger: .1, scrollTrigger: { trigger: heading, start: 'top 96%' } }) });
    for (const text of all('[data-fill]')) SplitText.create(text, { type: 'words', aria: 'none', autoSplit: true, onSplit: (split) => gsap.fromTo(split.words, { opacity: .13 }, { opacity: 1, ease: 'none', stagger: .12, scrollTrigger: { trigger: text, start: 'top 76%', end: 'bottom 52%', scrub: 1 } }) });
    for (const item of all('[data-fade]')) gsap.from(item, { y: 44, autoAlpha: 0, duration: 1.5, ease, scrollTrigger: { trigger: item, start: 'top 92%' } });

    for (const path of all<SVGPathElement>('.ribbon path')) {
      const length = path.getTotalLength();
      gsap.fromTo(path, { strokeDasharray: length, strokeDashoffset: length * .72 }, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '.opening', start: 'top top', end: 'bottom 70%', scrub: 1.2 } });
    }
    const cards = all('.stage');
    cards.forEach((card, index) => {
      gsap.from(card.querySelectorAll('[data-part]'), { y: 130, opacity: 0, duration: 1.6, ease, stagger: .16, scrollTrigger: { trigger: card, start: 'top 60%' } });
      const next = cards[index + 1];
      if (!next) return;
      gsap.to(card.firstElementChild, { scale: .93, ease: 'none', scrollTrigger: { trigger: next, start: 'top bottom', end: 'top 90px', scrub: true } });
      // Once covered, a card is gone: nothing of it can show around or through the next one.
      ScrollTrigger.create({ trigger: next, start: 'top 89px', onEnter: () => { card.style.visibility = 'hidden'; }, onLeaveBack: () => { card.style.visibility = ''; } });
    });
    for (const row of all('.own li, .big-doors li')) {
      const scrollTrigger = { trigger: row, start: 'top 94%' };
      gsap.from(row.querySelector('i'), { scaleX: 0, duration: 1.8, ease, scrollTrigger }); gsap.from(row.querySelectorAll('b, span, .door-arrow'), { y: 40, opacity: 0, duration: 1.5, ease, stagger: .08, scrollTrigger });
    }
    // The ground under the whole page follows the section in the middle of the screen.
    for (const section of all('[data-ground]')) { const name = section.dataset.ground!; ScrollTrigger.create({ trigger: section, start: 'top 55%', end: 'bottom 55%', onToggle: ({ isActive }) => root.classList.toggle(name, isActive) }); }

    if (root.querySelector('.hero') && innerWidth > 896) {
      gsap.to('.hero-mark', { yPercent: 22, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
      gsap.to('.hero .sc-card', { y: -70, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 1 } });
    }
    gsap.from('.base .mark path', { y: 1100, stagger: .08, ease: 'power2.out', scrollTrigger: { trigger: '.base .mark', start: 'top 98%', end: 'bottom 101%', scrub: 1 } });
    return () => { gsap.ticker.remove(tick); lenis.destroy(); root.classList.remove('dark', 'tint'); cards.forEach((card) => { card.style.visibility = ''; }); };
  });
  return () => media.revert();
}
