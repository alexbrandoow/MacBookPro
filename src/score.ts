/**
 * Partitura do site: um único estado, animado por uma única linha do tempo.
 * Não importa three.js, para que o nível leve use a mesma narrativa sem baixar o 3D.
 * Unidade de tempo: uma altura de tela de scroll.
 */
import gsap from 'gsap';

/** Alturas das seções em telas. Precisam bater com o style.css (--h). */
export const HEIGHTS = [1.3, 2.6, 3.2, 3.2, 3.8, 3.2, 2.6, 2.4, 1.7];
export const STARTS = HEIGHTS.reduce<number[]>((a, _, i) => [...a, i ? a[i - 1] + HEIGHTS[i - 1] : 0], []);
export const END = HEIGHTS.reduce((a, b) => a + b, 0) - 1;
/** Ponto de cada seção (em telas, a partir do início dela) em que a cena está no auge. */
export const HOLD = [0, 1.35, 1.75, 1.3, 2.75, 1.6, 1.0, 0.9, 0.7];

/** Medidas oficiais do modelo de 14 polegadas, em decímetros. */
export const W = 3.108, D = 2.163, DISP_W = 3.024, DISP_H = 1.986;
export const OPEN = 108;
export const GRID: [number, number] = [378, 248];
/** Pixel apagado por onde a câmera atravessa a tela. */
export const HOLE: [number, number] = [214, 118];

const rad = Math.PI / 180;
/** Ponto da tela (u, v de 0 a 1) em coordenadas do mundo, com a tampa em OPEN. */
export function onDisplay(u: number, v: number): [number, number, number] {
  const z = D / 2 + (v - 0.5) * DISP_H;
  return [(u - 0.5) * DISP_W, z * Math.sin(OPEN * rad), z * Math.cos(OPEN * rad) - D / 2];
}

const c0 = onDisplay(0.5, 0.5);
const hole = onDisplay((HOLE[0] + 0.5) / GRID[0], (HOLE[1] + 0.5) / GRID[1]);
const L = Math.log;

export const S = {
  // câmera: alvo, azimute e elevação em graus, distância em log, deslocamento em tela
  tx: c0[0], ty: c0[1], tz: c0[2], az: 0, el: 18, ld: L(0.95),
  sx: 0, sy: 0, sp: 0, fit: 0,
  // enquadramento: com frame = 1, o contorno do notebook é centrado em (cx, cy) e ocupa até gw x gh da tela.
  // cyp e gwp valem para telas em pé
  frame: 0, cx: 0, cy: 0, gw: 0.7, gh: 0.78, cyp: 0.1, gwp: 0.92,
  lid: OPEN, explode: 0, ry: 0, drag: 0, big: 0,
  ignite: 0, screen: 1, env: 0, key: 0, bloom: 0.5,
  flow: 0,
  // cena da bateria: hora do dia (0 nascer, 1 noite) e presença do céu
  day: 0, sky: 0,
  // fundo
  r: 0, g: 0, b: 0, lr: 1, lg: 1, lb: 1, shadow: 0,
  // cobertura de pixels: quantidade, claridade, direção
  cov: 0, covL: 0, covD: 0,
  hours: 0, blur: 0,
};

export function buildTimeline() {
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'sine.inOut' } });
  const at = (i: number, t: number) => STARTS[i] + t;
  const to = (when: number, dur: number, v: Partial<typeof S>, ease?: string) =>
    tl.to(S, { ...v, duration: dur, ...(ease ? { ease } : {}) }, when);
  const set = (when: number, v: Partial<typeof S>) => tl.set(S, v, when);

  // 0 Apagado: a página é a tela
  to(at(0, 0.12), 1.15, { ignite: 1 }, 'none');

  // 1 Toque: a câmera recua e revela que o preto era um notebook
  to(at(1, -0.25), 1.5, { ld: L(7.2), fit: 1, tx: 0, ty: 0.72, tz: -0.35, el: 13, sx: 0, sy: 0.14, sp: 0.26, env: 1.7, bloom: 0.35, frame: 1 }, 'power2.inOut');
  to(at(1, -0.1), 1.3, { az: -27 }, 'power2.inOut');
  to(at(1, 1.2), 1.4, { az: -5, el: 9 });

  // 2 Pixel: mergulho até um pixel apagado
  to(at(2, 0), 0.95, { tx: hole[0], ty: hole[1], tz: hole[2], az: 0, el: 18, sx: 0, sy: 0, sp: 0, frame: 0 }, 'power2.inOut');
  to(at(2, 0), 1.45, { ld: L(0.13), fit: 0, bloom: 0.16 }, 'power2.inOut');
  to(at(2, 0.3), 0.6, { blur: 1 });
  to(at(2, 0.9), 0.6, { blur: 0 });
  to(at(2, 1.45), 0.95, { ld: L(0.095) }, 'none');
  to(at(2, 2.4), 0.6, { ld: L(0.0034) }, 'power2.in');
  set(at(2, 3.0), { cov: 1, covL: 0, covD: 0 });

  // 3 Chip: do outro lado do pixel, as peças estão separadas
  set(at(2, 3.02), {
    lid: 0, explode: 1.8, ignite: 0, bloom: 0.26, env: 0.55, fit: 0.3,
    tx: 0, ty: 0, tz: -0.55, az: 28, el: 48, ld: L(0.95), sx: 0, sy: 0.24, sp: 0.36, flow: 0,
  });
  to(at(2, 3.04), 0.55, { cov: 0 }, 'power1.inOut');
  to(at(2, 3.04), 0.8, { flow: 1 });
  to(at(2, 3.04), 2.9, { az: -18, el: 40, ld: L(1.08) }, 'none');

  // 4 Corpo: recuo, peças separadas, e tudo se fecha
  to(at(4, -0.3), 1.35, { ld: L(8), fit: 1, el: 19, az: -34, tx: 0, ty: 0.28, tz: 0, sx: 0, sy: 0.16, sp: 0.26, env: 2.6, key: 0.9, frame: 1, cx: 0, cy: 0.08, gw: 0.56, gh: 0.78, cyp: 0.16 }, 'power2.inOut');
  to(at(4, -0.1), 1.1, { explode: 1 }, 'power2.inOut');
  to(at(4, 0.5), 0.6, { flow: 0 });
  to(at(4, 1.15), 1.25, { explode: 0, ty: 0 }, 'power2.inOut');
  to(at(4, 1.6), 1.15, { el: 4, az: -16, ld: L(6.2), sx: 0, sy: 0.12, sp: 0.12, cy: 0, gw: 0.62, cyp: 0.1 }, 'power2.inOut');
  to(at(4, 2.75), 0.6, { az: -9 }, 'none');

  // 5 Bateria: do nascer do sol à noite, visto da janela do escritório, junto com o contador de horas
  to(at(5, -0.45), 0.95, { lid: OPEN, ignite: 1, ty: 0.72, tz: -0.3, el: 7, az: -17, ld: L(8.5), sx: 0, sy: 0.26, sp: 0.28, shadow: 0.9, bloom: 0.3, env: 1.1, cx: -0.04, cy: 0, gw: 0.86, gh: 0.8, cyp: 0.16, gwp: 0.94 }, 'power2.inOut');
  to(at(5, -0.35), 0.45, { sky: 1, key: 1 }, 'none');
  to(at(5, -0.05), 2.25, { day: 1 }, 'none');
  to(at(5, 0), 2.2, { hours: 24 }, 'none');
  to(at(5, 0.4), 2.2, { az: -6 });
  to(at(5, 1.65), 0.45, { key: 0.35, env: 0.95 });

  // 6 Escolha: os pixels acendem o fundo inteiro
  set(at(6, -0.65), { covL: 1, covD: 1 });
  to(at(6, -0.65), 0.5, { cov: 1, bloom: 0 }, 'power1.in');
  set(at(6, -0.13), {
    r: 0.9, g: 0.905, b: 0.915, lr: 1, lg: 1, lb: 1, key: 0.55, env: 1.35, sky: 0, shadow: 0.55,
    az: 0, el: 14, ry: 44, ld: L(8.1), ty: 0.62, tz: -0.2, cx: 0.25, cy: 0, gw: 0.6, gh: 0.86, cyp: 0.28, gwp: 0.92, sx: 0, sy: 0.21, sp: 0.28,
  });
  to(at(6, -0.11), 0.45, { cov: 0, drag: 1, big: 1 }, 'power1.out');
  to(at(6, -0.11), 1.0, { ry: 22 }, 'power2.out');

  // 7 Comprar: o notebook vira de costas e mostra o acabamento escolhido
  to(at(7, -0.45), 0.5, { drag: 0 });
  to(at(7, 0.3), 0.35, { drag: 1 });
  to(at(7, -0.45), 1.15, { cx: 0.27, gw: 0.6, cyp: 0.42, ry: 202, lid: 96, el: 17, ld: L(8.1), sx: 0, sy: 0.2, sp: 0.3 }, 'power2.inOut');

  // 8 Fim: escurece, fecha e apaga
  set(at(8, -0.75), { covL: 0, covD: 2 });
  to(at(8, -0.75), 0.4, { cov: 1, drag: 0 }, 'power1.in');
  set(at(8, -0.33), { frame: 0, lid: OPEN, big: 0, r: 0, g: 0, b: 0, shadow: 0, key: 0, env: 1.5, bloom: 0.4, ry: 0, az: 0, el: 7, ld: L(6.4), ty: 0.45, tz: 0, sx: 0, sy: 0.05, sp: 0.05 });
  to(at(8, -0.31), 0.35, { cov: 0 }, 'power1.out');
  to(at(8, -0.2), 0.65, { lid: 0, ty: 0 }, 'power1.in');
  to(at(8, 0.25), 0.2, { ignite: 0 }, 'none');
  to(at(8, 0.42), 0.28, { env: 0, sy: 0, sp: 0, el: 0 }, 'none');
  tl.set({}, {}, END);
  return tl;
}
