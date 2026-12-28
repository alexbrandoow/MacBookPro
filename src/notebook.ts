/** Notebook de 14 polegadas modelado em código, nas proporções de um MacBook Pro (1 unidade = 1 dm). */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { D, DISP_H, DISP_W, W } from './score';
import { traceMaterial } from './shaders';

const BASE_T = 0.105, LID_T = 0.045, R = 0.115;

function rr(w: number, h: number, r: number, S: typeof THREE.Shape | typeof THREE.Path = THREE.Shape) {
  const s = new S(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s as THREE.Shape;
}

/** Placa deitada, com a base em y = 0 e quinas chanfradas. */
function slab(shape: THREE.Shape, t: number, bevel: number, seg = 3, curve = 10) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: t - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel,
    bevelSegments: seg, curveSegments: curve,
  });
  g.translate(0, 0, bevel);
  g.rotateX(-Math.PI / 2);
  return g;
}
const flat = (shape: THREE.Shape) => new THREE.ShapeGeometry(shape, 10).rotateX(-Math.PI / 2);

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* Teclado ANSI de 78 teclas: rótulo e largura em unidades (cada fileira soma 14,5). */
const ROWS: [string, number][][] = [
  [['esc', 1.5], ...Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, 1] as [string, number]), ['', 1]],
  [...'`1234567890-='.split('').map((k) => [k, 1] as [string, number]), ['delete', 1.5]],
  [['tab', 1.5], ...'QWERTYUIOP[]\\'.split('').map((k) => [k, 1] as [string, number])],
  [['caps lock', 1.75], ..."ASDFGHJKL;'".split('').map((k) => [k, 1] as [string, number]), ['return', 1.75]],
  [['shift', 2.25], ...'ZXCVBNM,./'.split('').map((k) => [k, 1] as [string, number]), ['shift', 2.25]],
  [['fn', 1], ['control', 1], ['option', 1], ['command', 1.25], ['', 5], ['command', 1.25], ['option', 1]],
];
const PX = 0.1875, PZ = 0.183, KB_W = PX * 14.5 + 0.02, KB_D = PZ * 6 + 0.02, KB_Z = -0.415;

function keyboard(lowPoly: boolean) {
  const geos: THREE.BufferGeometry[] = [];
  const labels: { t: string; x: number; z: number; w: number }[] = [];
  const add = (x: number, z: number, w: number, h: number, t: string) => {
    const g = slab(rr(w - 0.02, h - 0.02, 0.02), 0.014, 0.003, 1, lowPoly ? 1 : 3);
    g.translate(x, 0, z);
    geos.push(g);
    labels.push({ t, x, z, w });
  };
  ROWS.forEach((row, r) => {
    let x = (-14.5 * PX) / 2;
    const z = (r - 2.5) * PZ;
    for (const [t, w] of row) { add(x + (w * PX) / 2, z, w * PX, PZ, t); x += w * PX; }
    if (r === 5) {
      add(x + PX * 0.5, z + PZ / 4, PX, PZ / 2, '◂');
      add(x + PX * 1.5, z - PZ / 4, PX, PZ / 2, '▴');
      add(x + PX * 1.5, z + PZ / 4, PX, PZ / 2, '▾');
      add(x + PX * 2.5, z + PZ / 4, PX, PZ / 2, '▸');
    }
  });
  const res = lowPoly ? 1024 : 2048;
  const tex = canvasTexture(res, Math.round((res * KB_D) / KB_W), (c) => {
    const k = res / KB_W;
    c.fillStyle = '#fff'; c.textBaseline = 'middle';
    for (const l of labels) {
      const cx = (l.x + KB_W / 2) * k, cy = (l.z + KB_D / 2) * k, long = l.t.length > 2 || /^F\d/.test(l.t);
      c.font = `${(long ? 0.03 : 0.062) * k}px "Host Grotesk Variable", Arial, sans-serif`;
      if (long && l.w > PX * 1.1) {
        const left = l.x < 0;
        c.textAlign = left ? 'left' : 'right';
        c.fillText(l.t, cx + (left ? -1 : 1) * (l.w / 2 - 0.035) * k, cy + 0.045 * k);
      } else { c.textAlign = 'center'; c.fillText(l.t, cx, cy); }
    }
  });
  return { geo: mergeGeometries(geos)!, tex };
}

function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

/** Trilhas da placa: fitas que correm até o chip, com o comprimento acumulado em aT. */
function traces(bw: number, bd: number, chip: number) {
  const pos: number[] = [], t: number[] = [], seed: number[] = [], idx: number[] = [];
  const rand = rng(77), n = 30, hw = 0.0016;
  for (let side = 0; side < 4; side++) for (let i = 0; i < n; i++) {
    const o = ((i + 0.5) / n - 0.5) * chip * 0.92;
    const dir = [[1, 0], [0, 1], [-1, 0], [0, -1]][side], nor = [-dir[1], dir[0]];
    const fan = Math.sign(o || 1), out = 0.03 + (1 - Math.abs(o) / (chip / 2)) * 0.09;
    const maxAlong = (side % 2 ? bd : bw) / 2 - chip / 2 - 0.03, maxAcross = (side % 2 ? bw : bd) / 2 - 0.04;
    const diag = Math.min(0.04 + rand() * 0.24, maxAlong - out - 0.01, maxAcross - Math.abs(o));
    const last = Math.min(0.05 + rand() * 0.6, maxAlong - out - diag);
    const a = chip / 2;
    const pts = [[a, o], [a + out, o], [a + out + diag, o + fan * diag], [a + out + diag + last, o + fan * diag]]
      .map(([p, q]) => [dir[0] * p + nor[0] * q, dir[1] * p + nor[1] * q]);
    const s = rand();
    let len = 0;
    for (let k = 0; k < 3; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1];
      const l = Math.hypot(bx - ax, bz - az);
      if (l < 1e-4) continue;
      const nx = (-(bz - az) / l) * hw, nz = ((bx - ax) / l) * hw, b = pos.length / 3;
      pos.push(ax + nx, 0, az + nz, ax - nx, 0, az - nz, bx + nx, 0, bz + nz, bx - nx, 0, bz - nz);
      t.push(len, len, len + l, len + l);
      seed.push(s, s, s, s);
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      len += l;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
  g.setIndex(idx);
  return g;
}

export function buildNotebook(displayMat: THREE.Material, lowPoly: boolean) {
  const root = new THREE.Group();
  const std = (color: number, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const alu = std(0x2a2a2d, 0.4, 1);
  const black = std(0x050506, 0.55), glass = std(0x020203, 0.16);
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o;
  };
  const seg = lowPoly ? 2 : 4, cur = lowPoly ? 6 : 14;

  /* Fundo */
  const bottom = new THREE.Group(); root.add(bottom);
  mesh(slab(rr(W - 0.03, D - 0.03, R), 0.03, 0.012, seg, cur), alu, bottom, 0, -BASE_T);
  const foot = new THREE.CylinderGeometry(0.07, 0.07, 0.012, 20);
  for (const x of [-1.32, 1.32]) for (const z of [-0.85, 0.85]) mesh(foot, black, bottom, x, -BASE_T - 0.004, z);

  /* Peças internas */
  const inner = new THREE.Group(); root.add(inner);
  const BW = 1.72, BD = 0.86, CZ = -0.55, CHIP = 0.26;
  const boardMat = std(0x0a0c0d, 0.5, 0.2), pack = std(0x0c0c0e, 0.35, 0.3), metal = std(0x8d9094, 0.35, 1);
  const board = new THREE.Group(); inner.add(board); board.position.set(0, -0.06, CZ);
  mesh(slab(rr(BW, BD, 0.03), 0.01, 0.002, 1, 4), boardMat, board, 0, -0.01);
  const trace = traceMaterial();
  mesh(traces(BW, BD, CHIP), trace, board, 0, 0.0008);
  mesh(slab(rr(CHIP, CHIP, 0.012), 0.012, 0.003, 2, 4), pack, board);
  const smalls: THREE.BufferGeometry[] = [], r2 = rng(5);
  for (const [x, z, w, h] of [[-0.6, -0.28, 0.2, 0.14], [0.6, -0.28, 0.2, 0.14], [-0.62, 0.3, 0.16, 0.12], [0.62, 0.3, 0.16, 0.12], [0.28, 0.35, 0.1, 0.08], [-0.28, -0.35, 0.1, 0.08]])
    smalls.push(slab(rr(w, h, 0.006), 0.014, 0.002, 1, 1).translate(x, 0, z));
  for (let i = 0; i < 90; i++) {
    const x = (r2() - 0.5) * (BW - 0.1), z = (r2() - 0.5) * (BD - 0.08);
    if (Math.abs(x) < 0.17 && Math.abs(z) < 0.17) continue;
    smalls.push(new THREE.BoxGeometry(0.012 + r2() * 0.01, 0.008, 0.008).translate(x, 0.004, z).toNonIndexed());
  }
  mesh(mergeGeometries(smalls.map((g) => (g.index ? g.toNonIndexed() : g)))!, pack, board);

  /* Matriz de GPU: 40 blocos, um por núcleo. Os acesos são os do chip escolhido. */
  const cores = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.0225, 0.032).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), 40);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  for (let i = 0; i < 40; i++) {
    cores.setMatrixAt(i, m4.makeTranslation(((i % 8) - 3.5) * 0.0262, 0.0125, (Math.floor(i / 8) - 2) * 0.0375));
    cores.setColorAt(i, col.setScalar(0.03));
  }
  cores.frustumCulled = false;
  board.add(cores);
  const setCores = (lit: number, power: number) => {
    for (let i = 0; i < 40; i++) {
      const k = THREE.MathUtils.clamp(lit - i, 0, 1) * power;
      cores.setColorAt(i, col.setRGB(0.02 + k * 0.62, 0.022 + k * 0.66, 0.026 + k * 0.74));
    }
    cores.instanceColor!.needsUpdate = true;
  };

  const blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 37; i++) blades.push(new THREE.BoxGeometry(0.15, 0.025, 0.004).translate(0.155, 0, 0).rotateY((i / 37) * Math.PI * 2));
  const bladeGeo = mergeGeometries(blades)!;
  const fans: THREE.Mesh[] = [];
  for (const x of [-1.16, 1.16]) {
    const ring = rr(0.54, 0.56, 0.12);
    ring.holes.push(new THREE.Path().absarc(0, 0, 0.24, 0, Math.PI * 2, true) as THREE.Path);
    mesh(slab(ring, 0.04, 0.004, 1, 16), pack, inner, x, -0.07, CZ - 0.02);
    fans.push(mesh(bladeGeo, pack, inner, x, -0.052, CZ - 0.02));
    mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.036, 24), metal, inner, x, -0.052, CZ - 0.02);
  }
  mesh(slab(rr(1.75, 0.05, 0.02), 0.014, 0.004, 2, 4), std(0xa0643c, 0.3, 1), inner, 0, -0.045, CZ - 0.47);
  const cell = std(0x141416, 0.62, 0.1);
  for (const [x, w] of [[-1.02, 0.44], [-0.5, 0.5], [0, 0.42], [0.5, 0.5], [1.02, 0.44]])
    mesh(slab(rr(w, 0.86, 0.03), 0.05, 0.012, 2, 5), cell, inner, x, -0.075, 0.44);
  for (const x of [-1.38, 1.38]) for (const [z, h] of [[-0.12, 0.2], [0.24, 0.42], [0.74, 0.42]])
    mesh(slab(rr(0.18, h, 0.03), 0.045, 0.008, 2, 4), pack, inner, x, -0.072, z);

  /* Corpo com teclado */
  const deck = new THREE.Group(); root.add(deck);
  mesh(slab(rr(W, D, R), BASE_T - 0.032 - 0.018, 0.006, seg, cur), alu, deck, 0, -BASE_T + 0.03);
  const top = rr(W, D, R);
  const well = rr(KB_W + 0.02, KB_D + 0.02, 0.035, THREE.Path) as unknown as THREE.Path;
  const holePts = well.getPoints(6).map((p) => new THREE.Vector2(p.x, p.y - KB_Z)).reverse();
  top.holes.push(new THREE.Path(holePts));
  mesh(slab(top, 0.024, 0.006, seg, cur), alu, deck, 0, -0.024);
  mesh(flat(rr(KB_W + 0.03, KB_D + 0.03, 0.035)), black, deck, 0, -0.0195, KB_Z);
  const kb = keyboard(lowPoly);
  mesh(kb.geo, std(0x0b0b0c, 0.62), deck, 0, -0.018, KB_Z);
  const legend = new THREE.MeshBasicMaterial({ map: kb.tex, transparent: true, opacity: 0.75, depthWrite: false });
  mesh(new THREE.PlaneGeometry(KB_W, KB_D).rotateX(-Math.PI / 2), legend, deck, 0, -0.0035, KB_Z);
  const padEdge = std(0x000000, 0.8);
  mesh(flat(rr(1.312, 0.822, 0.045)), padEdge, deck, 0, 0.0004, 0.605);
  const pad = std(0x2a2a2d, 0.5, 1);
  mesh(flat(rr(1.3, 0.81, 0.04)), pad, deck, 0, 0.0009, 0.605);
  const dots = canvasTexture(64, 512, (c) => {
    c.fillStyle = '#000';
    for (let y = 0; y < 64; y++) for (let x = 0; x < 5; x++) { c.beginPath(); c.arc(8 + x * 12, 4 + y * 8, 2.3, 0, 7); c.fill(); }
  });
  const grille = new THREE.MeshBasicMaterial({ map: dots, transparent: true, depthWrite: false, opacity: 0.85 });
  for (const x of [-1.457, 1.457]) mesh(new THREE.PlaneGeometry(0.085, KB_D).rotateX(-Math.PI / 2), grille, deck, x, 0.0006, KB_Z);
  /* Portas: MagSafe, duas Thunderbolt e fone à esquerda; HDMI, Thunderbolt e SDXC à direita. */
  const port = (sx: number, z: number, w: number, h: number) =>
    mesh(new THREE.BoxGeometry(0.004, h, w), padEdge, deck, sx * (W / 2 - 0.0005), -0.048, z);
  port(-1, -0.86, 0.15, 0.022); port(-1, -0.62, 0.09, 0.026); port(-1, -0.46, 0.09, 0.026); port(-1, -0.32, 0.035, 0.035);
  port(1, -0.84, 0.14, 0.036); port(1, -0.62, 0.09, 0.026); port(1, -0.36, 0.24, 0.02);
  mesh(new THREE.BoxGeometry(0.42, 0.018, 0.006), padEdge, deck, 0, -0.008, D / 2 - 0.0015);

  /* Tampa: eixo na borda de trás */
  const lidLift = new THREE.Group(); root.add(lidLift);
  const lid = new THREE.Group(); lid.position.set(0, 0.002, -D / 2); lidLift.add(lid);
  mesh(slab(rr(W, D, R), LID_T, 0.012, seg, cur), alu, lid, 0, 0.003, D / 2);
  // símbolo da Nuvo na tampa, de pé para quem olha o notebook aberto por trás
  const u = 0.4 / 22, X = (x: number) => (x - 14) * u, Y = (y: number) => (14 - y) * u;
  const left = new THREE.Shape(); left.moveTo(X(3), Y(3)); left.lineTo(X(4), Y(3)); left.absarc(X(4), Y(12), 9 * u, Math.PI / 2, 0, true); left.lineTo(X(13), Y(25)); left.lineTo(X(3), Y(25));
  const right = new THREE.Shape(); right.moveTo(X(25), Y(25)); right.lineTo(X(24), Y(25)); right.absarc(X(24), Y(16), 9 * u, -Math.PI / 2, -Math.PI, true); right.lineTo(X(15), Y(3)); right.lineTo(X(25), Y(3));
  const markMat = new THREE.MeshStandardMaterial({ metalness: 0.6, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mesh(new THREE.ShapeGeometry([left, right], 20).rotateX(-Math.PI / 2).rotateY(Math.PI), markMat, lid, 0, 0.003 + LID_T + 0.0015, D / 2);
  mesh(new THREE.ShapeGeometry(rr(W - 0.018, D - 0.018, R - 0.009), cur).rotateX(Math.PI / 2), glass, lid, 0, 0.002, D / 2);
  const display = mesh(new THREE.PlaneGeometry(DISP_W, DISP_H).rotateX(Math.PI / 2), displayMat, lid, 0, 0.0005, D / 2);
  mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.5, 12).rotateZ(Math.PI / 2), black, lidLift, 0, -0.012, -D / 2 + 0.012);

  const setExplode = (e: number) => {
    inner.visible = e > 0.001;
    bottom.position.y = -0.5 * e;
    inner.position.y = 0.06 * Math.min(e, 1);
    deck.position.y = 0.72 * e;
    lidLift.position.y = 1.25 * e;
    legend.opacity = 0.75;
  };
  const dark = new THREE.Color(0x2a2a2d), darkLit = new THREE.Color(0x48484a), silver = new THREE.Color(0xdcdddf);
  // sobre fundo claro, o preto-espacial aparece como metal cinza-escuro, não como silhueta
  const setFinish = (k: number, bright: boolean) => {
    alu.color.lerpColors(bright ? darkLit : dark, silver, k); pad.color.copy(alu.color);
    // prata: parte da luz é difusa, para a tampa continuar clara quando reflete algo escuro
    markMat.color.setHex(0xd2d3d6).lerp(new THREE.Color(0x4a4a4e), k);
    alu.roughness = 0.4; alu.metalness = pad.metalness = 1 - k * 0.45;
  };
  return { root, lid, display, fans, trace, setExplode, setFinish, setCores };
}
