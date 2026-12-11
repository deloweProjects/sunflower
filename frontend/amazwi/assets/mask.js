// Amazwi's mask on the website. Data: window.AMAZWI_MASKS (assets/masks.js, made by the Windows
// app's src/appui/mask/export.py). Same rules as the apps' MaskDeck:
//   - the official LOGO is the tsero basket on the disc, still (logo(), hero());
//   - the STAGE is the apps' motion: the tsero folds into the main face, then the faces in turn.
// Lines undraw and redraw; the edge pattern stays when the next mark shares it. "Reduce motion"
// shows the mark still. face() draws a face alone (no disc, no edge) for icons on the page.
(() => {
  const D = window.AMAZWI_MASKS, NS = 'http://www.w3.org/2000/svg';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PAL = {brand: D.palettes.brand, mono: D.palettes.mono};
  const mainMark = id => D.mains.find(m => m.id === id);
  const maskMark = id => D.masks.find(m => m.id === id);

  function el(name, attrs) { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function group(shapes, pal) {
    const g = el('g', {});
    for (const s of shapes) {
      const p = el('path', {d: s.d, fill: s.fill ? pal[s.fill] : 'none'});
      if (s.stroke) { p.setAttribute('stroke', pal[s.stroke]); p.setAttribute('stroke-width', s.width); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round'); }
      g.appendChild(p);
    }
    return g;
  }
  function draw(g, on, ms) {
    const kids = [...g.children];
    if (reduce || ms === 0) { kids.forEach(k => { k.style.opacity = on ? 1 : 0; }); return Promise.resolve(); }
    return Promise.all(kids.map((k, i) => {
      k.getAnimations().forEach(a => a.cancel());
      const delay = (i / kids.length) * ms * 0.45, dur = ms * 0.55;
      if (k.getAttribute('fill') === 'none') {
        const L = k.getTotalLength() + 1;
        k.style.strokeDasharray = `${L} ${L}`;
        const kf = on ? [{strokeDashoffset: L, opacity: 1}, {strokeDashoffset: 0, opacity: 1}]
                      : [{strokeDashoffset: 0, opacity: 1}, {strokeDashoffset: L, opacity: 1}, {strokeDashoffset: L, opacity: 0}];
        k.style.opacity = on ? 0 : 1;
        return k.animate(kf, {duration: dur, delay, easing: 'ease-in-out', fill: 'forwards'}).finished;
      }
      k.style.opacity = on ? 0 : 1;
      return k.animate([{opacity: on ? 0 : 1}, {opacity: on ? 1 : 0}], {duration: dur, delay, fill: 'forwards'}).finished;
    }));
  }

  // A mask on an <svg viewBox="0 0 120 120">: the disc, an edge, a face; show() shifts to another.
  function Mask(svg, palette = 'brand') {
    const pal = PAL[palette];
    svg.setAttribute('viewBox', '0 0 120 120');
    svg.replaceChildren(el('circle', {cx: 60, cy: 60, r: D.disc.r, fill: pal.disc}));
    let edgeKey = null, edge = null, face = null, queue = Promise.resolve(), busy = 0;
    const shift = async (mark, ms) => {
      const sameEdge = mark.edge === edgeKey;
      await Promise.all([face && draw(face, false, ms * 0.6), edge && !sameEdge && draw(edge, false, ms * 0.6)]);
      face?.remove();
      if (!sameEdge) { edge?.remove(); edge = group(D.edges[mark.edge].shapes, pal); svg.appendChild(edge); edgeKey = mark.edge; draw(edge, false, 0); }
      face = group(D.faces[mark.face].shapes, pal); svg.appendChild(face); draw(face, false, 0);
      await Promise.all([draw(face, true, ms), sameEdge ? null : draw(edge, true, ms)]);
    };
    return {
      show(mark, ms = 1200) {
        busy++;
        queue = queue.then(() => shift(mark, ms)).finally(() => busy--);
        return queue;
      },
      get busy() { return busy > 0; },      // a timer skips its turn rather than pile up
      basket() {                                                  // the tsero, then it folds away
        const t = group(D.tsero, pal); t.style.transformOrigin = '60px 60px'; svg.appendChild(t);
        if (reduce) { t.remove(); return Promise.resolve(); }
        return t.animate([{transform: 'rotate(-200deg) scale(.55)', opacity: 0}, {transform: 'none', opacity: 1}],
                         {duration: 1500, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards'}).finished
          .then(() => new Promise(r => setTimeout(r, 350)))
          .then(() => t.animate([{transform: 'none', opacity: 1}, {transform: 'rotate(160deg) scale(.05)', opacity: 0}],
                                {duration: 1200, easing: 'cubic-bezier(.6,0,.4,1)', fill: 'forwards'}).finished)
          .then(() => t.remove());
      },
    };
  }

  function wordmark(svg, color = '#111111') {
    const W = D.wordmark;
    svg.setAttribute('viewBox', `0 0 ${W.width} ${W.height}`);
    svg.replaceChildren(group(W.shapes, {ink: color, disc: color}));
  }

  // A face alone: just the drawing, no disc and no edge (for icons on the page).
  function face(svg, id, color = '#111111') {
    const F = D.faces[id];
    svg.setAttribute('viewBox', '26 26 68 68');
    svg.replaceChildren(group(F.shapes, {ink: color, disc: 'none'}));
  }

  // ---- one clock for everything that moves, with one Pause --------------------------------------
  let playing = !reduce;
  const ticks = [];
  function every(ms, fn) { const t = {ms, fn, id: null}; ticks.push(t); if (playing) t.id = setInterval(fn, ms); }
  function setPlaying(p) {
    playing = p;
    for (const t of ticks) { clearInterval(t.id); t.id = p ? setInterval(t.fn, t.ms) : null; }
    document.querySelectorAll('[data-motion-toggle]').forEach(b => {
      b.setAttribute('aria-pressed', String(!p)); b.textContent = p ? 'Pause motion' : 'Play motion';
    });
    document.documentElement.classList.toggle('still', !p);   // CSS motion (ripples) stops too
  }

  // The official logo: the tsero basket on the disc, still.
  function tsero(svg, palette = 'brand', weight = 1.8) {   // weight: thicker lines, so it reads small
    const pal = PAL[palette];
    svg.setAttribute('viewBox', '0 0 120 120');
    const t = group(D.tsero.map(sh => sh.stroke ? {...sh, width: sh.width * weight} : sh), pal); t.style.transformOrigin = '60px 60px';
    svg.replaceChildren(el('circle', {cx: 60, cy: 60, r: D.disc.r, fill: pal.disc}), t);
    return t;
  }
  function logo(svg, palette = 'brand') { tsero(svg, palette, 2.4); }

  // The hero: the tsero turns in once and stays.
  function hero(svg) {
    const t = tsero(svg, 'brand', 1.8);
    if (reduce) return Promise.resolve();
    return t.animate([{transform: 'rotate(-120deg) scale(.6)', opacity: 0}, {transform: 'none', opacity: 1}],
                     {duration: 1600, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both'}).finished;
  }

  // The stage: the basket, the main, then every face in turn (as in the apps).
  function stage(svg, caption) {
    const m = Mask(svg, 'brand'), main = mainMark(D.main);
    const say = (mark, isMain) => {
      const f = D.faces[mark.face];
      if (caption) caption.textContent = isMain ? 'Amazwi' : `${mark.name}, after ${f.after}`;
    };
    let slot = -1;                                    // -1 = the main
    const step = () => {
      if (m.busy) return;
      slot = slot + 1 >= D.masks.length ? -1 : slot + 1;
      const mark = slot < 0 ? main : D.masks[slot];
      say(mark, slot < 0); m.show(mark);
    };
    (reduce ? Promise.resolve() : m.basket()).then(() => { say(main, true); return m.show(main); })
      .then(() => every(3400, step));
  }

  window.AmazwiMask = {Mask, logo, tsero, hero, stage, every, face, wordmark, setPlaying, get playing() { return playing; }, mainMark, maskMark};
  document.addEventListener('click', e => { if (e.target.closest('[data-motion-toggle]')) setPlaying(!playing); });
  document.addEventListener('DOMContentLoaded', () => setPlaying(playing));
})();
