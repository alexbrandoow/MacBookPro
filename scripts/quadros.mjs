// Gera as imagens do nível leve a partir do próprio site: npm run quadros (com o npm run dev ligado)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const url = 'http://localhost:5173/?captura=1', COUNT = 148, SPINS = 16;
const START = [0, 1.3, 3.9, 7.1, 10.3, 14.1, 17.3, 19.9, 22.3];
const id = (i) => String(i).padStart(3, '0');
const b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bytes = 0, n = 0;
async function run(set, w, h, part) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto(url); await p.waitForSelector('html.pronto');
  const dir = `public/quadros/${set}`; fs.mkdirSync(dir, { recursive: true });
  const shoot = async (name, t) => {
    const d = await p.evaluate(async (t) => {
      window.__at(t);
      return document.querySelector('#palco').toDataURL('image/webp', 0.5);
    }, t);
    const buf = Buffer.from(d.split(',')[1], 'base64');
    bytes += buf.length; n++; fs.writeFileSync(`${dir}/${name}.webp`, buf);
  };
  const end = await p.evaluate(() => window.__END), T = (i) => (i / (COUNT - 1)) * end;
  if (part === 'base') for (let i = 0; i < COUNT; i++) await shoot(`f-${id(i)}`, T(i));
  else {
    await p.evaluate(() => window.__choose({ chip: 'max' })); await p.waitForTimeout(1300);
    for (let i = 0; i < COUNT; i++) if (T(i) > START[3] - 0.35 && T(i) < START[4] + 0.75) await shoot(`max-${id(i)}`, T(i));
    await p.evaluate(() => window.__choose({ finish: 'prata' })); await p.waitForTimeout(900);
    for (let i = 0; i < COUNT; i++) if (T(i) > START[6] - 0.3 && T(i) < START[8] - 0.2) await shoot(`bprata-${id(i)}`, T(i));
    for (const c of ['preto', 'prata']) {
      await p.evaluate((c) => window.__choose({ finish: c }), c); await p.waitForTimeout(900);
      for (let i = 0; i < SPINS; i++) { await shoot(`${c}-${id(i)}`, START[6] + 1.2); await p.evaluate((d) => window.__drag(d), (Math.PI * 2) / SPINS / 0.008); }
      for (let i = 0; i < SPINS; i++) { await shoot(`c${c}-${id(i)}`, START[7] + 1); await p.evaluate((d) => window.__drag(d), (Math.PI * 2) / SPINS / 0.008); }
    }
  }
}
await Promise.all([run('h', 1280, 720, 'base'), run('h', 1280, 720, 'extra'), run('v', 540, 1170, 'base'), run('v', 540, 1170, 'extra')]);
await b.close();
console.log(`${n} quadros, ${(bytes / 1024 / 1024).toFixed(2)} MB no total, média ${(bytes / n / 1024).toFixed(1)} KB`);
