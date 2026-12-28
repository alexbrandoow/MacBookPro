// Testes de uso: node scripts/testes.mjs [url]
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:5173/';
const b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const out = [];
const ok = (n, v, x = '') => out.push(`${v ? 'ok    ' : 'FALHOU'} ${n} ${x}`);
const open = async (q, o = {}) => {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, ...o }), p = await c.newPage();
  p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e))); p.on('console', (m) => m.type() === 'error' && p.errs.push(m.text()));
  p.reqs = []; p.on('request', (r) => p.reqs.push(r.url()));
  await p.goto(url + q); await p.waitForSelector('html.pronto', { timeout: 20000 }); return p;
};
const on = (p) => p.evaluate(() => [...document.querySelectorAll('.cena.on')].map((e) => e.id).join());
const go = async (p, t) => { await p.evaluate((t) => scrollTo(0, (t / 23) * (document.documentElement.scrollHeight - innerHeight)), t); await p.waitForTimeout(1500); };
const lum = (p, clip) => p.screenshot({ type: 'png', clip }).then((s) => s.length);

async function uso(nivel, mobile) {
  const tag = `[${nivel}${mobile ? ' celular' : ''}]`;
  const p = await open(`?nivel=${nivel}`, mobile ? { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true } : {});
  const w = mobile ? 360 : 1280;
  if (mobile) await p.touchscreen.tap(200, 260); else await p.mouse.click(800, 300);
  await p.waitForTimeout(5600);
  ok(`${tag} tocar acende e leva à cena 1`, (await on(p)) === 'toque', await on(p));
  await go(p, 8.3);
  const c = { x: Math.round(w * 0.35), y: 40, width: Math.round(w * 0.5), height: 260 };
  const a0 = await p.screenshot({ clip: c });
  await p.locator('input[name=chip][value=max]').check({ force: true }); await p.waitForTimeout(1400);
  ok(`${tag} M5 Max muda a cena`, !a0.equals(await p.screenshot({ clip: c })));
  await go(p, 18.3);
  await p.locator('input[name=size][value="16"]').check({ force: true }); await p.locator('input[name=finish][value=prata]').check({ force: true }); await p.waitForTimeout(1200);
  ok(`${tag} medidas do 16 polegadas`, (await p.textContent('#medida-2')) === '1,82 kg');
  const s0 = await p.screenshot({ clip: c });
  await p.mouse.move(w * 0.7, 200); await p.mouse.down(); await p.mouse.move(w * 0.4, 205, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(700);
  ok(`${tag} arrastar gira`, !s0.equals(await p.screenshot({ clip: c })));
  ok(`${tag} sem rolagem lateral`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await go(p, 20.8);
  ok(`${tag} compra herda a escolha e o preço`, (await p.textContent('#preco')) === '57.999' && (await p.textContent('#pedido')).includes('16 polegadas, prateado, com chip N40'));
  await p.locator('input[name=chip-compra][value=pro]').check({ force: true });
  ok(`${tag} trocar o chip muda o preço`, (await p.textContent('#preco')) === '41.999');
  const g0 = await p.screenshot({ clip: c });
  await p.mouse.move(w * 0.8, 180); await p.mouse.down(); await p.mouse.move(w * 0.45, 185, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(900);
  const g1 = await p.screenshot({ clip: c }); ok(`${tag} arrastar gira também no Comprar`, !g0.equals(g1));
  await p.locator('#botao-comprar').click(); ok(`${tag} botão de compra avisa que é conceito`, (await p.textContent('.aviso')).includes('conceito'));
  const over = [];
  for (const [i, t] of [0, 2.7, 5.6, 8.3, 12.6, 15, 18.3, 20.8, 23].entries()) {
    await p.evaluate((t) => scrollTo(0, (t / 23) * (document.documentElement.scrollHeight - innerHeight)), t); await p.waitForTimeout(1300);
    const r = await p.evaluate((i) => [...document.querySelectorAll('.cena')[i].querySelectorAll('.quadro > :not(.giro), label, dd')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < 0; }).map((e) => e.tagName + e.className), i);
    if (r.length) over.push(`${i}:${r}`);
  }
  ok(`${tag} nenhum texto cortado`, !over.length, over.join(' '));
  await p.locator('#de-novo').click(); await p.waitForTimeout(900);
  ok(`${tag} Acender de novo volta ao início`, (await p.evaluate(() => scrollY)) < 5 && (await on(p)) === 'apagado');
  if (nivel === 'leve') ok(`${tag} não baixa o 3D`, !p.reqs.some((r) => /three|stage/.test(r)), `${p.reqs.length} pedidos`);
  ok(`${tag} sem erros`, !p.errs.length, p.errs.slice(0, 2).join(' | '));
}
async function teclado() {
  const p = await open('?nivel=medio');
  await p.keyboard.press('Tab'); await p.keyboard.press('Enter'); await p.waitForTimeout(1800);
  for (let i = 0; i < 40 && !(await p.evaluate(() => document.activeElement?.id === 'de-novo')); i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(30); }
  await p.waitForTimeout(2200);
  ok('[teclado] chega ao fim e a cena acompanha o foco', (await on(p)) === 'fim', await on(p));
}
async function reduzido() {
  const p = await open('', { reducedMotion: 'reduce' });
  ok('[movimento reduzido] usa imagens paradas', (await p.evaluate(() => document.documentElement.dataset.nivel)) === 'leve');
}
async function preloader() {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage();
  await p.addInitScript(() => { window.__v = []; window.__juntos = 0; const o = (q) => { const e = document.querySelector(q); return e && getComputedStyle(e).visibility !== 'hidden' ? +getComputedStyle(e).opacity : 0; }; (function f() { if (document.body && o('.carga') > .02 && (o('#palco') > .02 || o('.topo') > .02 || o('.abertura h1') > .02)) window.__juntos++; requestAnimationFrame(f); })(); new MutationObserver(() => { const e = document.querySelector('.carga span'); if (e) { const v = +e.textContent; if (window.__v.at(-1) !== v) window.__v.push(v); } }).observe(document, { subtree: true, childList: true, characterData: true }); });
  await p.goto(url + '?nivel=leve'); await p.waitForSelector('html.pronto');
  const v = await p.evaluate(() => window.__v);
  ok('[preloader] conta de 0 a 100 sem voltar', v[0] === 0 && v.at(-1) === 100 && v.every((x, i) => !i || x >= v[i - 1]), v.length + ' passos');
  ok('[preloader] passa por todos os números, sem pular', v.every((x, i) => !i || x - v[i - 1] <= 1), 'maior salto ' + Math.max(...v.slice(1).map((x, i) => x - v[i])));
  await p.waitForTimeout(500); ok('[preloader] nunca aparece junto com a hero', (await p.evaluate(() => window.__juntos)) === 0);
  ok('[preloader] sai da tela', !(await p.locator('.carga').isVisible()));
}
async function semJs() {
  const c = await b.newContext({ javaScriptEnabled: false }), p = await c.newPage(); await p.goto(url);
  ok('[sem JavaScript] textos visíveis', await p.locator('#bateria h2').isVisible());
}
const r = await Promise.allSettled([uso('alto'), uso('medio', true), uso('leve'), uso('leve', true), teclado(), reduzido(), preloader(), semJs()]);
r.forEach((x) => x.status === 'rejected' && out.push('FALHOU ' + String(x.reason).slice(0, 300)));
console.log(out.sort().join('\n'));
await b.close();
