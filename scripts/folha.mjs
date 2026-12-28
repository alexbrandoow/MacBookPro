// Folha de contato: node scripts/folha.mjs <saida.png> <nivel> <largura> <altura> <t1,t2,...> [url]
import { chromium } from 'playwright-core';
const [out, nivel, w, h, list, url = 'http://localhost:5173/'] = process.argv.slice(2);
const W = +w, H = +h, mobile = W < H;
const b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: mobile, isMobile: mobile, reducedMotion: nivel === 'parado' ? 'reduce' : 'no-preference' });
const p = await ctx.newPage();
const errs = [];
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && errs.push(m.text().slice(0, 400)));
p.on('pageerror', (e) => errs.push(String(e).slice(0, 400)));
await p.goto(`${url}?nivel=${nivel}`);
await p.waitForSelector('html.pronto', { timeout: 20000 });
const shots = [];
for (const t of list.split(',')) {
  await p.evaluate((t) => { const m = document.documentElement.scrollHeight - innerHeight; scrollTo(0, (t / 23) * m); }, +t);
  await p.waitForTimeout(1900);
  shots.push([t, (await p.screenshot({ type: 'jpeg', quality: 80 })).toString('base64')]);
}
console.log('nivel final:', await p.evaluate(() => document.documentElement.dataset.nivel), '| erros:', [...new Set(errs)].join('\n') || 'nenhum');
const cols = mobile ? 6 : 3, cw = mobile ? 260 : 620;
const s = await b.newPage({ viewport: { width: cols * (cw + 6), height: 400 } });
await s.setContent(`<body style="margin:0;background:#555;display:grid;grid-template-columns:repeat(${cols},${cw}px);gap:6px;font:12px sans-serif;color:#fff">${shots.map(([t, d]) => `<div>t=${t}<img style="width:100%;display:block" src="data:image/jpeg;base64,${d}"></div>`).join('')}`);
await s.waitForTimeout(200);
await s.screenshot({ path: out, fullPage: true });
await b.close();
