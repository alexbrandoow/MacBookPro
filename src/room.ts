/** O escritório da cena da bateria: mesa de madeira junto à janela, com luminária, planta, livros, caneca e caderno. */
import * as THREE from 'three';

const DESK_Y = -0.13, PI = Math.PI;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
};
const texture = (c: HTMLCanvasElement, rx: number, ry: number, color = false) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** Nogueira: cor e relevo saem do mesmo desenho, para o veio claro ser também o mais alto. */
function wood() {
  const [c, g] = canvas(1024, 1024), [b, h] = canvas(1024, 1024);
  g.fillStyle = '#3b281c'; g.fillRect(0, 0, 1024, 1024); h.fillStyle = '#909090'; h.fillRect(0, 0, 1024, 1024);
  const vein = (y: number, a: number, p: number, w: number, color: string, relief: string) => {
    for (const [k, s] of [[g, color], [h, relief]] as const) {
      k.strokeStyle = s; k.lineWidth = w; k.beginPath();
      for (let x = 0; x <= 1024; x += 32) k.lineTo(x, y + a * Math.sin((x / 1024) * 2 * PI + p) + a * 0.4 * Math.sin((x / 1024) * 4 * PI + p * 2));
      k.stroke();
    }
  };
  for (let i = 0; i < 40; i++) vein(rnd() * 1024, 6 + rnd() * 10, rnd() * 6.28, 14 + rnd() * 40, rnd() < 0.5 ? 'rgba(20,11,6,.10)' : 'rgba(140,96,62,.06)', 'rgba(128,128,128,0)');
  for (let i = 0; i < 700; i++) {
    const dark = rnd() < 0.62, s = rnd();
    vein(rnd() * 1024, 2 + rnd() * 7, rnd() * 6.28, 0.5 + rnd() * 2, dark ? `rgba(18,10,6,${0.06 + s * 0.24})` : `rgba(158,110,74,${0.03 + s * 0.1})`, dark ? `rgba(30,30,30,${0.1 + s * 0.4})` : `rgba(220,220,220,${0.06 + s * 0.14})`);
  }
  // poros curtos
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * 1024, y = rnd() * 1024, l = 4 + rnd() * 16, a = 0.15 + rnd() * 0.4;
    g.fillStyle = `rgba(12,7,4,${a})`; g.fillRect(x, y, l, 1); h.fillStyle = `rgba(0,0,0,${a})`; h.fillRect(x, y, l, 1.4);
  }
  return { map: texture(c, 2, 2.4, true), bump: texture(b, 2, 2.4) };
}

/** Ruído fino em camadas, usado como relevo e como variação de brilho. */
function grain(layers: [number, number][]) {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  for (const [n, a] of layers) {
    const [s, k] = canvas(n, n), d = k.createImageData(n, n);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = rnd() * 255; d.data[i + 3] = 255; }
    k.putImageData(d, 0, 0); g.globalAlpha = a; g.drawImage(s, 0, 0, 256, 256);
  }
  return c;
}

export function buildRoom(env: THREE.Texture, shadows: boolean) {
  const root = new THREE.Group();
  const mats: { m: THREE.MeshStandardMaterial; base: THREE.Color }[] = [];
  const mat = (color: number, roughness: number, o: THREE.MeshStandardMaterialParameters = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, envMap: env, ...o });
    mats.push({ m, base: m.color.clone() }); return m;
  };
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = root) => {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = shadows; to.add(o); return o;
  };
  const fine = grain([[256, 0.55], [128, 0.3]]), rough = grain([[16, 0.5], [64, 0.45], [256, 0.35]]);

  // sombra de contato: escurece onde cada objeto encosta na mesa
  const [sc, sg] = canvas(128, 128), gr = sg.createRadialGradient(64, 64, 10, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,.9)'); gr.addColorStop(0.5, 'rgba(0,0,0,.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = gr; sg.fillRect(0, 0, 128, 128);
  const contact = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false });
  let lift = 0;
  const ground = (x: number, z: number, w: number, d: number, ry = 0) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), contact);
    o.position.set(x, DESK_Y + 0.003 + (lift += 0.0006), z); o.rotation.y = ry; o.renderOrder = 1; root.add(o);
  };

  // mesa: passa por baixo da câmera, então só a borda de trás aparece
  const w = wood();
  add(new THREE.BoxGeometry(18, 0.12, 21), mat(0xffffff, 1.3, { map: w.map, bumpMap: w.bump, bumpScale: shadows ? 0.4 : 0.22, roughnessMap: w.bump }), 0, DESK_Y - 0.06, 8.2);

  // parede de reboco e caixilho da janela
  const plaster = texture(rough, 14, 3), brushed = texture(fine, 3, 3);
  const wall = mat(0x4a443f, 1, { bumpMap: plaster, bumpScale: 5 });
  const frame = mat(0x1a1b1d, 0.6, { metalness: 0.4, bumpMap: brushed, bumpScale: 0.6 });
  add(new THREE.BoxGeometry(40, 8, 0.3), wall, 0, -4.02, -6);
  add(new THREE.BoxGeometry(40, 0.09, 0.75), frame, 0, 0.02, -5.8);
  for (const x of [-10.2, -6.8, -3.4, 0, 3.4, 6.8, 10.2]) add(new THREE.BoxGeometry(0.13, 12, 0.22), frame, x, 6, -6);

  // luminária
  const metal = mat(0x232326, 0.5, { metalness: 0.6, bumpMap: brushed, bumpScale: 0.5 });
  const shade = mat(0x232326, 0.5, { metalness: 0.6, bumpMap: brushed, bumpScale: 0.5, side: THREE.DoubleSide });
  const lamp = new THREE.Group(); lamp.position.set(2.75, DESK_Y, -1.25); root.add(lamp);
  add(new THREE.CylinderGeometry(0.34, 0.36, 0.05, 40), metal, 0, 0.025, 0, lamp);
  add(new THREE.CylinderGeometry(0.022, 0.022, 1.66, 12), metal, 0, 0.86, 0, lamp);
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.85, 12).rotateZ(PI / 2), metal, -0.38, 1.68, 0, lamp);
  add(new THREE.CylinderGeometry(0.1, 0.36, 0.34, 40, 1, true), shade, -0.8, 1.54, 0, lamp);
  const bulb = new THREE.MeshBasicMaterial({ color: 0x000000 });
  add(new THREE.SphereGeometry(0.11, 20, 14), bulb, -0.8, 1.45, 0, lamp).castShadow = false;
  const light = new THREE.PointLight(0xffb978, 0, 9, 1.7); light.position.set(1.95, 1.24, -1.25);
  ground(2.75, -1.25, 1.1, 1.1);

  // livros, com a caneca na frente deles
  const cloth = texture(fine, 2, 2);
  const book = (color: number, W: number, H: number, D: number, x: number, y: number, z: number, ry: number) => {
    const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = ry; root.add(b);
    const cover = mat(color, 0.85, { bumpMap: cloth, bumpScale: 1.4 });
    add(new THREE.BoxGeometry(W, 0.018, D), cover, 0, 0.009, 0, b); add(new THREE.BoxGeometry(W, 0.018, D), cover, 0, H - 0.009, 0, b);
    add(new THREE.BoxGeometry(0.018, H, D), cover, -W / 2 + 0.009, H / 2, 0, b);
    add(new THREE.BoxGeometry(W - 0.05, H - 0.036, D - 0.05), paper, 0.005, H / 2, 0, b);
  };
  const paper = mat(0xb9b2a4, 0.95, { bumpMap: texture(fine, 1, 6), bumpScale: 1 });
  book(0x27323b, 1.25, 0.15, 0.9, 2.72, DESK_Y, -0.32, 0.16);
  book(0x6b3a2a, 1.08, 0.12, 0.8, 2.68, DESK_Y + 0.15, -0.34, -0.1);
  ground(2.72, -0.3, 1.75, 1.35, 0.16);

  const glaze = texture(rough, 2, 1);
  const cup = mat(0xcfcac1, 0.5, { bumpMap: glaze, bumpScale: 0.22, roughnessMap: glaze });
  const prof = [[0, 0], [0.18, 0], [0.205, 0.03], [0.205, 0.44], [0.187, 0.44], [0.182, 0.06], [0, 0.05]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(prof, 40), cup, 2.2, DESK_Y, 0.42);
  add(new THREE.CylinderGeometry(0.183, 0.183, 0.01, 32), mat(0x140b06, 0.15), 2.2, DESK_Y + 0.37, 0.42);
  add(new THREE.TorusGeometry(0.125, 0.027, 12, 28, PI).rotateZ(-PI / 2), cup, 2.395, DESK_Y + 0.23, 0.42);
  ground(2.2, 0.45, 0.72, 0.72);

  // planta atrás do notebook, contra a janela
  const clay = mat(0x6a5d52, 0.95, { bumpMap: glaze, bumpScale: 1.2 });
  const pot = [[0, 0], [0.24, 0], [0.33, 0.5], [0.29, 0.5], [0.27, 0.42], [0, 0.42]].map(([x, y]) => new THREE.Vector2(x, y));
  const px = -2.6, pz = -2.35;
  add(new THREE.LatheGeometry(pot, 36), clay, px, DESK_Y, pz); ground(px, pz, 1.15, 1.15);
  const leafMat = mat(0x2f4a30, 0.62, { side: THREE.DoubleSide, bumpMap: texture(fine, 1, 3), bumpScale: 0.8 });
  for (let i = 0; i < 17; i++) {
    const len = 1.0 + rnd() * 0.75, bend = 0.25 + rnd() * 0.75, g = new THREE.PlaneGeometry(1, 1, 4, 12), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const t = p.getY(k) + 0.5, u = p.getX(k) * 2, half = 0.105 * Math.pow(Math.sin(PI * Math.min(1, t * 0.94 + 0.05)), 0.8), a = bend * t * 1.5;
      p.setXYZ(k, u * half, (Math.sin(a + 0.001) / (bend * 1.5 + 0.001)) * len, ((1 - Math.cos(a)) / (bend * 1.5)) * len + Math.abs(u) * half * 0.45);
    }
    g.computeVertexNormals();
    const o = add(g, leafMat, px, DESK_Y + 0.4, pz); o.rotation.set(0.1 + rnd() * 0.25, i * 2.4, 0, 'YXZ');
  }

  // caderno em primeiro plano, cortado pela borda da tela
  book(0x1f2022, 1.15, 0.09, 1.5, 2.5, DESK_Y, 2.05, -0.28);
  add(new THREE.CylinderGeometry(0.026, 0.026, 1.05, 14).rotateX(PI / 2), metal, 2.42, DESK_Y + 0.116, 2.0).rotation.y = 0.5;
  ground(2.5, 2.08, 1.65, 2, -0.28);

  const warm = new THREE.Color(2.4, 1.6, 0.85);
  return {
    root, light,
    /** fade: presença da cena; night: 0 a 1, quanto a luminária está acesa. */
    set(fade: number, night: number) {
      for (const { m, base } of mats) { m.color.copy(base).multiplyScalar(fade); m.envMapIntensity = (0.45 - 0.22 * night) * fade; }
      contact.opacity = 0.85 * fade;
      bulb.color.copy(warm).multiplyScalar(night * fade); light.intensity = 5 * night * fade;
    },
  };
}
