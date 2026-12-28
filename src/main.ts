import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { buildTimeline, END, HEIGHTS, HOLD, S, STARTS } from './score';
import { detectTier, type Tier } from './tier';
import type { Choice, View } from './types';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });
history.scrollRestoration = 'manual';

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const root = document.documentElement;
const main = $('main');
const scenes = [...document.querySelectorAll<HTMLElement>('.cena')];
const links = [...document.querySelectorAll<HTMLAnchorElement>('.indice a')];
const capture = new URLSearchParams(location.search).has('captura');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

let tier: Tier = capture ? 'alto' : detectTier();
root.dataset.nivel = tier;
let view: View | null = null;

/* Linha do tempo única, presa ao scroll */
const tl = buildTimeline();
const hours = $('#horas'), hoursBar = $('#horas-barra'), bar = $('.indice .linha');
let active = -1, shownHours = -1;

/** Janela em que o texto de cada cena fica na tela, em telas de scroll. */
const TEXT: [number, number][] = [[-1, 0.2], [0.75, 2.35], [1.05, 2.45], [0.15, 2.75], [1.0, 3.3], [0.1, 2.5], [0.05, 1.95], [0.25, 1.6], [0.55, 9]];

function sync() {
  const t = tl.time();
  let now = 0;
  STARTS.forEach((s, i) => { if (t >= s - 0.3) now = i; });
  scenes.forEach((el, i) => el.classList.toggle('on', t >= STARTS[i] + TEXT[i][0] && t < STARTS[i] + TEXT[i][1]));
  if (now !== active) {
    active = now;
    links.forEach((a, i) => (i === now ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')));
  }
  root.classList.toggle('ceu', S.sky > 0.5);
  root.classList.toggle('claro', S.r > 0.8 ? S.cov < 0.6 : S.covL > 0.5 && S.cov > 0.6);
  // a linha do índice cresce ao lado dos nomes, na mesma proporção das cenas
  const span = HEIGHTS[now] - (now === STARTS.length - 1 ? 1 : 0);
  bar.style.transform = `scaleY(${(now + gsap.utils.clamp(0, 1, (t - STARTS[now]) / span)) / STARTS.length})`;
  const h = Math.round(S.hours);
  if (h !== shownHours) { shownHours = h; hours.textContent = String(h); }
  hoursBar.style.transform = `scaleX(${S.hours / 24})`;
  view?.invalidate();
}
tl.eventCallback('onUpdate', sync);

const st = ScrollTrigger.create({ trigger: main, start: 'top top', end: 'bottom bottom', animation: tl, scrub: tier === 'leve' ? true : 0.7 });
const yOf = (t: number) => (t / END) * (ScrollTrigger.maxScroll(window) as number);

let glide: gsap.core.Tween | null = null;
function glideTo(t: number, duration: number, delay = 0) {
  glide?.kill();
  if (reduced) { scrollTo(0, yOf(t)); return; }
  const o = { y: scrollY };
  glide = gsap.to(o, { y: yOf(t), duration, delay, ease: 'power2.inOut', onUpdate: () => scrollTo(0, o.y) });
}
for (const e of ['wheel', 'touchstart', 'keydown'] as const) addEventListener(e, () => { glide?.kill(); glide = null; }, { passive: true });

/* Cena 0: encostar acende */
let lit = false;
function ignite(x: number, y: number) {
  if (lit || scrollY > innerHeight * 0.4) return;
  lit = true;
  root.classList.add('aceso');
  view?.touch(x, y);
  glideTo(STARTS[1] + HOLD[1], 3.6, tier === 'leve' ? 0 : 1.25);
}
const hero = scenes[0];
hero.addEventListener('click', (e) => {
  const m = e as MouseEvent;
  ignite(m.detail ? m.clientX : innerWidth / 2, m.detail ? m.clientY : innerHeight / 2);
});
ScrollTrigger.create({ start: 0, end: 10, onLeaveBack: relight, onEnterBack: relight });
function relight() { if (glide?.isActive()) return; lit = false; root.classList.remove('aceso'); view?.reset(); }

/* Cena 7: a última imagem é igual à primeira, então a volta ao início não tem corte */
$('#de-novo').addEventListener('click', () => {
  glide?.kill(); scrollTo(0, 0); ScrollTrigger.update();
  gsap.getTweensOf(tl).forEach((t) => t.progress(1)); tl.time(0); sync(); relight();
  $('#acender').focus({ preventScroll: true });
});

$('.topo a').addEventListener('click', (e) => { e.preventDefault(); glideTo(STARTS[7] + HOLD[7], 1.8); });
links.forEach((a, i) => a.addEventListener('click', (e) => { e.preventDefault(); glideTo(STARTS[i] + HOLD[i], 1.6); }));
/* Quem navega por teclado leva a cena junto com o foco */
scenes.forEach((el, i) => el.addEventListener('focusin', () => {
  if (!el.classList.contains('on') && !glide?.isActive()) glideTo(STARTS[i] + HOLD[i], 0.8);
}));

/* Escolhas */
const SIZES = {
  '14': ['31,08 × 21,63 cm', '1,5 cm', '1,38 kg'],
  '16': ['35,55 × 24,42 cm', '1,6 cm', '1,82 kg'],
} as const;
/** Preços ilustrativos. */
const PRICES = { '14pro': '34.999', '16pro': '41.999', '14max': '53.999', '16max': '57.999' } as const;
const picked = { chip: 'pro', size: '14', finish: 'preto' };
const radios = [...document.querySelectorAll<HTMLInputElement>('input[type=radio]')];
radios.forEach((r) => r.addEventListener('change', () => {
  // o mesmo item aparece em mais de uma cena; todas mostram a mesma escolha
  const group = r.name.replace('-compra', '') as keyof typeof picked;
  picked[group] = r.value;
  for (const o of radios) if (o.name.replace('-compra', '') === group) o.checked = o.value === r.value;
  view?.choose({ [group]: r.value } as Choice);
  SIZES[picked.size as '14' | '16'].forEach((v, i) => { $(`#medida-${i}`).textContent = v; });
  $('#pedido').textContent = `${picked.size} polegadas, ${picked.finish === 'prata' ? 'prateado' : 'preto'}, com chip N${picked.chip === 'max' ? 40 : 20}`;
  $('#preco').textContent = PRICES[`${picked.size}${picked.chip}` as keyof typeof PRICES];
}));

/* O produto não existe: o botão diz isso, em vez de simular uma venda */
$('#botao-comprar').addEventListener('click', () => {
  $('.aviso').textContent = 'O Nuvo é um conceito e ainda não está à venda.';
});

/* Girar */
document.querySelectorAll<HTMLElement>('.giro').forEach((grip) => {
let px: number | null = null;
grip.addEventListener('pointerdown', (e) => { px = e.clientX; grip.setPointerCapture(e.pointerId); view?.drag(0, 'start'); });
grip.addEventListener('pointermove', (e) => { if (px === null) return; view?.drag(e.clientX - px, 'move'); px = e.clientX; });
for (const n of ['pointerup', 'pointercancel'] as const) grip.addEventListener(n, () => { px = null; view?.drag(0, 'end'); });
grip.addEventListener('keydown', (e) => {
  const d = e.key === 'ArrowLeft' ? -50 : e.key === 'ArrowRight' ? 50 : 0;
  if (d) { e.preventDefault(); view?.drag(d, 'move'); view?.drag(0, 'end'); }
});
});

/* Preloader: cada marca é uma etapa que terminou de verdade. O número anda no máximo de 1 em 1,
   e entre uma marca e outra segue devagar, para nunca parar nem pular. */
const meter = $('.carga'), meterText = $('.carga span');
let shown = 0, mark = 0, meterLast = 0, waiting: { v: number; go: () => void }[] = [];
const count = (now: number) => {
  const dt = meterLast ? now - meterLast : 16; meterLast = now;
  if (shown < mark) shown = Math.min(mark, shown + Math.min(1, dt * 0.08));
  else if (shown < Math.min(97, mark + 14)) shown += Math.min(1, dt * 0.01);
  const n = String(Math.floor(shown + 1e-6));
  if (n !== meterText.textContent) { meterText.textContent = n; meter.setAttribute('aria-valuenow', n); }
  waiting = waiting.filter((w) => shown < w.v || (w.go(), false));
  if (shown < 100) requestAnimationFrame(count);
};
if (!capture) requestAnimationFrame(count);
const reach = (v: number) => new Promise<void>((go) => {
  mark = Math.max(mark, v);
  if (capture) go(); else waiting.push({ v, go });
});

/* Palco */
const newCanvas = () => {
  const old = $<HTMLCanvasElement>('#palco'), c = old.cloneNode() as HTMLCanvasElement;
  old.replaceWith(c); return c;
};
async function light() {
  tier = 'leve'; root.dataset.nivel = 'leve';
  view?.destroy(); view = null;
  const { createFrames } = await import('./frames');
  // no nível leve, abre com as seis primeiras imagens prontas; o resto chega durante o scroll
  const FIRST = 6;
  await new Promise<void>((go) => {
    const late = setTimeout(go, 6000);
    view = createFrames(newCanvas(), () => tl.time(), (n) => {
      if (n > FIRST) return;
      void reach(40 + (n / FIRST) * 55);
      if (n === FIRST) { clearTimeout(late); go(); }
    });
  });
}
async function boot() {
  if (tier === 'leve') await light();
  else try {
    const { createStage } = await import('./stage');
    void reach(50);
    view = await createStage($<HTMLCanvasElement>('#palco'), tier, light, (p) => void reach(50 + p * 45), capture);
    $('#palco').addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (tier !== 'leve') void light(); });
  } catch { await light(); }
  view?.choose(picked as Choice);
  sync();
  await reach(100);
  if (!capture) {
    root.classList.add('saindo');
    await new Promise((r) => setTimeout(r, 480)); // a contagem some antes de a hero começar
  }
  root.classList.add('pronto');
}
let rw = innerWidth;
addEventListener('resize', () => {
  // a barra de endereço do celular muda só a altura; ignorar evita redesenho à toa
  if (innerWidth === rw && matchMedia('(pointer: coarse)').matches) return;
  rw = innerWidth; view?.resize();
});

if (capture) {
  root.classList.add('captura'); st.disable(false);
  Object.assign(window, { __END: END, __at: (t: number) => { tl.time(t); sync(); view!.snap(Math.min(t, STARTS[6] + 0.9) * 2.2); }, __choose: (c: Choice) => view!.choose(c), __drag: (d: number) => view!.drag(d, 'move'), __t: tl });
}
const idle = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 600 }) : setTimeout(f, 60));
sync();
const fontes = Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
void reach(15);
fontes.then(() => { void reach(40); }).then(() => idle(() => void boot()));
