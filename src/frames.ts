/** Nível leve: as mesmas cenas em imagens prontas, desenhadas em um canvas 2D. Sem WebGL. */
import gsap from 'gsap';
import { END, HOLD, STARTS, S } from './score';
import type { Choice, View } from './types';

export const COUNT = 148, SPINS = 16;
const CHIP: [number, number] = [STARTS[3] - 0.18, STARTS[4] + 0.6];
/** Trechos em que dá para girar, e o prefixo das imagens de cada um. */
const TURNS: [number, number, string][] = [[STARTS[6] + 0.9, STARTS[7] - 0.42, ''], [STARTS[7] + 0.68, STARTS[8] - 0.72, 'c']];
/** Trecho claro em que a cor escolhida continua valendo fora do giro. */
const LIGHT: [number, number] = [STARTS[6] - 0.12, STARTS[8] - 0.36];

export function createFrames(canvas: HTMLCanvasElement, time: () => number, onLoad: (count: number) => void = () => {}): View {
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
  const thrifty = !!nav.connection?.saveData || /2g|3g/.test(nav.connection?.effectiveType ?? '');
  const step = thrifty ? 2 : 1;
  const set = innerWidth < innerHeight ? 'v' : 'h';
  const ready = new Map<string, HTMLImageElement>(), asked = new Set<string>();
  const choice = { chip: 'pro', size: '14', finish: 'preto' };
  let spin = 0, dirty = true, active = 0;

  const id = (i: number) => String(i).padStart(3, '0');
  const baseIndex = () => {
    let t = time();
    if (still) { let s = 0; STARTS.forEach((v, i) => { if (t >= v - 0.3) s = i; }); t = STARTS[s] + HOLD[s]; }
    const i = Math.round((t / END) * (COUNT - 1));
    return Math.min(COUNT - 1, Math.round(i / step) * step);
  };
  const spinIndex = () => ((Math.round((spin / (Math.PI * 2)) * SPINS) % SPINS) + SPINS) % SPINS;
  const turn = () => (S.drag > 0.95 ? TURNS.find((r) => time() > r[0] && time() < r[1])?.[2] : undefined);
  const current = () => {
    const t = time(), i = baseIndex();
    const g = turn();
    if (g !== undefined) return `${g}${choice.finish}-${id(spinIndex())}`;
    if (choice.chip === 'max' && t > CHIP[0] && t < CHIP[1]) return `max-${id(i)}`;
    if (choice.finish === 'prata' && t > LIGHT[0] && t < LIGHT[1]) return `bprata-${id(i)}`;
    return `f-${id(i)}`;
  };

  /* Carrega primeiro o que está na tela, depois o que vem a seguir; três por vez. */
  const load = (name: string) => {
    if (asked.has(name)) return;
    asked.add(name); active++;
    const im = new Image(); im.decoding = 'async';
    im.onload = () => { ready.set(name, im); active--; dirty = true; onLoad(ready.size); };
    im.onerror = () => { active--; };
    im.src = `./quadros/${set}/${name}.webp`;
  };
  const feed = () => {
    const c = current();
    if (!asked.has(c)) load(c);
    if (active >= 3) return;
    const g = turn();
    if (g !== undefined) for (let i = 0; i < SPINS && active < 3; i++) load(`${g}${choice.finish}-${id(i)}`);
    const i = baseIndex();
    for (let d = 0; d < 30 && active < 3; d += step) for (const j of [i + d, i - d / 2])
      if (Number.isInteger(j) && j >= 0 && j < COUNT && active < 3) load(`f-${id(j)}`);
  };
  const nearest = () => {
    const c = current();
    if (ready.has(c)) return ready.get(c)!;
    const i = baseIndex();
    for (let d = 0; d < COUNT; d++) for (const j of [i - d, i + d]) if (ready.has(`f-${id(j)}`)) return ready.get(`f-${id(j)}`)!;
    return null;
  };

  let shown: HTMLImageElement | null = null;
  const paint = (im: HTMLImageElement, zoom: number) => {
    const cw = canvas.width, ch = canvas.height, k = Math.max(cw / im.width, ch / im.height) * zoom;
    ctx.drawImage(im, (cw - im.width * k) / 2, (ch - im.height * k) / 2, im.width * k, im.height * k);
  };
  let cut: gsap.core.Tween | null = null;
  const draw = () => {
    const im = nearest(); if (!im) return;
    const zoom = choice.size === '16' ? 1 + (3.555 / 3.108 - 1) * S.big : 1;
    if (still && shown && im !== shown) {
      cut?.kill(); const o = { a: 0 };
      cut = gsap.to(o, { a: 1, duration: 0.5, onUpdate: () => { ctx.globalAlpha = o.a; paint(im, zoom); ctx.globalAlpha = 1; } });
    } else if (!cut?.isActive()) paint(im, zoom);
    shown = im;
  };
  const resize = () => {
    const k = Math.min(1, 1280 / innerWidth);
    canvas.width = Math.round(canvas.clientWidth * k); canvas.height = Math.round(canvas.clientHeight * k); dirty = true;
  };
  const tick = () => { if (document.hidden) return; if (S.drag === 0) spin = 0; feed(); if (dirty) { dirty = false; draw(); } };
  resize();
  gsap.ticker.add(tick);
  return {
    invalidate: () => { dirty = true; }, resize,
    touch() {}, reset() { dirty = true; },
    choose(c: Choice) { Object.assign(choice, c); dirty = true; },
    drag(dx, phase) { if (phase === 'move') { spin += dx * 0.008; dirty = true; } },
    snap: draw,
    destroy() { gsap.ticker.remove(tick); },
  };
}
