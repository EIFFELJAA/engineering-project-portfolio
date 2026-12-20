// Mobile navigation (used by the older layout; harmless if the elements are absent)
const toggle = document.querySelector('.nav-toggle');
const nav = document.querySelector('#site-nav');

toggle?.addEventListener('click', () => {
  const isOpen = toggle.getAttribute('aria-expanded') === 'true';
  toggle.setAttribute('aria-expanded', String(!isOpen));
  nav.classList.toggle('open', !isOpen);
});

nav?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    toggle?.setAttribute('aria-expanded', 'false');
    nav.classList.remove('open');
  });
});

// Image viewer: click a picture to enlarge it.
// Click the enlarged picture to switch between "fit to screen" and actual size
// (scroll or drag to move around). Esc, the Close button or the dark area closes it.
// Pictures that link to a PDF drawing still open the PDF.
(() => {
  const css = `
  .iv { position: fixed; inset: 0; z-index: 1000; display: none; flex-direction: column; background: rgba(0,0,0,.88); }
  .iv.open { display: flex; }
  .iv-bar { display: flex; align-items: center; gap: 16px; padding: 10px 16px; color: #eee; font: 14px/1.4 system-ui, sans-serif; }
  .iv-cap { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .iv-bar a, .iv-bar button { color: #fff; background: none; border: 1px solid #777; padding: 5px 10px; font: inherit; text-decoration: none; cursor: pointer; white-space: nowrap; }
  .iv-bar a:hover, .iv-bar button:hover { border-color: #fff; }
  .iv-stage { flex: 1; overflow: auto; display: flex; align-items: center; justify-content: center; }
  .iv-stage img { max-width: 96vw; max-height: calc(100vh - 70px); background: #fff; cursor: zoom-in; }
  .iv.full .iv-stage { display: block; cursor: grab; }
  .iv.full .iv-stage img { max-width: none; max-height: none; cursor: zoom-out; }
  .iv-hint { padding: 0 16px 10px; color: #aaa; font: 12px system-ui, sans-serif; }
  main img.iv-able { cursor: zoom-in; }
  @media (max-width: 600px) { .iv-hint { display: none; } }`;
  document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`);

  const box = document.createElement('div');
  box.className = 'iv';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Enlarged image');
  box.innerHTML = `
    <div class="iv-bar">
      <span class="iv-cap"></span>
      <button type="button" class="iv-size">Actual size</button>
      <a class="iv-orig" target="_blank" rel="noreferrer">Open original</a>
      <button type="button" class="iv-close">Close ✕</button>
    </div>
    <div class="iv-stage"><img alt=""></div>
    <div class="iv-hint">Click the picture to switch between fit-to-screen and actual size. Press Esc to close.</div>`;
  document.body.appendChild(box);

  const stage = box.querySelector('.iv-stage');
  const big = stage.querySelector('img');
  const cap = box.querySelector('.iv-cap');
  const orig = box.querySelector('.iv-orig');
  const sizeBtn = box.querySelector('.iv-size');
  let lastFocus = null;

  const isImageUrl = (href) => /\.(png|jpe?g|webp|gif|svg)(\?|#|$)/i.test(href || '');

  function setFull(on) {
    box.classList.toggle('full', on);
    // actual size, but capped so very large (2x) images stay readable rather than huge
    big.style.width = on && big.naturalWidth ? Math.min(big.naturalWidth, 2000) + 'px' : '';
    sizeBtn.textContent = on ? 'Fit to screen' : 'Actual size';
  }

  function open(src, alt, caption) {
    lastFocus = document.activeElement;
    big.src = src;
    big.alt = alt || '';
    cap.textContent = caption || alt || '';
    orig.href = src;
    setFull(false);
    box.classList.add('open');
    document.body.style.overflow = 'hidden';
    box.querySelector('.iv-close').focus();
  }

  function close() {
    box.classList.remove('open');
    document.body.style.overflow = '';
    big.removeAttribute('src');
    lastFocus?.focus();
  }

  function captionFor(img) {
    const fig = img.closest('figure, .fig, a');
    const fc = fig?.querySelector('figcaption, .fig-cap, span');
    return fc ? fc.textContent.replace(/\s+/g, ' ').trim() : '';
  }

  document.querySelectorAll('main img').forEach((img) => {
    if (img.closest('.portrait, .tb-photo') || img.classList.contains('portrait')) return;
    const link = img.closest('a');
    if (link && !isImageUrl(link.getAttribute('href'))) return; // e.g. PDF drawings keep their link
    img.classList.add('iv-able');
    const target = link || img;
    target.addEventListener('click', (e) => {
      e.preventDefault();
      const src = link ? link.href : (img.currentSrc || img.src);
      open(src, img.alt, captionFor(img));
    });
  });

  big.addEventListener('click', (e) => {
    e.stopPropagation();
    if (moved) return;
    setFull(!box.classList.contains('full'));
  });
  sizeBtn.addEventListener('click', () => setFull(!box.classList.contains('full')));
  box.querySelector('.iv-close').addEventListener('click', close);
  stage.addEventListener('click', (e) => { if (e.target === stage) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.classList.contains('open')) close(); });

  // drag to pan in actual-size mode (mouse); touch screens scroll natively
  let drag = null, moved = false;
  stage.addEventListener('mousedown', (e) => {
    if (!box.classList.contains('full')) return;
    drag = { x: e.clientX, y: e.clientY, l: stage.scrollLeft, t: stage.scrollTop };
    moved = false;
    e.preventDefault();
  });
  window.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    stage.scrollLeft = drag.l - dx;
    stage.scrollTop = drag.t - dy;
  });
  window.addEventListener('mouseup', () => { drag = null; setTimeout(() => { moved = false; }, 0); });
})();
