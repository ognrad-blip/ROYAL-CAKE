import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/* Geometrije torte i ukrasa. Sve mere su u centimetrima. Ugao 0 gleda ka kameri: x = r·sin, z = r·cos. */

export const TAU = Math.PI * 2;
export type Rez = [number, number] | null; // ugao isečenog parčeta

export function slucajni(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const h2 = (x: number, y: number) => {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
/** Glatki šum 0..1; px je period po x osi da nema šava oko torte. */
export function sum(x: number, y: number, px: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const m = (v: number) => ((v % px) + px) % px;
  const a = h2(m(xi), yi), b = h2(m(xi + 1), yi), c = h2(m(xi), yi + 1), d = h2(m(xi + 1), yi + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export type OpisSprata = {
  R: (ugao: number) => number; // spoljni poluprečnik
  h: number;
  obrada: string;
  boja: (ugao: number, y: number, gore: boolean) => THREE.Color;
};

/** Izbočina kreme na strani torte. */
function reljef(s: OpisSprata, a: number, y: number) {
  const u = a / TAU;
  switch (s.obrada) {
    case "rusticna":
      return 0.22 * sum(u * 9, y * 1.9 + sum(u * 5, 3, 5) * 2, 9) + 0.07 * sum(u * 60, y * 5, 60);
    case "cesljana": {
      const f = (y / 0.62) % 1;
      return 0.2 * Math.sin(Math.PI * f) + 0.05 * sum(u * 30, y * 2, 30);
    }
    case "talasi": {
      const n = Math.round((TAU * s.R(0)) / 1.15);
      const k = u * n + 0.35 * Math.sin(y * 1.5 + 5 * sum(u * n, 1, n)) ;
      return 0.62 * Math.pow(Math.abs(Math.sin(Math.PI * k)), 0.7) * (0.75 + 0.35 * sum(u * n, y * 0.8, n));
    }
    case "polugola":
      return 0.09 * sum(u * 14, y * 1.4, 14);
    case "akvarel":
      return 0.1 * sum(u * 8, y * 2.4, 8);
    default:
      return 0.035 * sum(u * 18, y * 1.2, 18);
  }
}

const ZAOBLJENJE = 0.55;
function profil(h: number, korak: number) {
  const p: { y: number; uvuci: number; strana: number }[] = [];
  const n = Math.max(6, Math.round((h - ZAOBLJENJE) / korak));
  for (let i = 0; i <= n; i++) p.push({ y: ((h - ZAOBLJENJE) * i) / n, uvuci: 0, strana: 1 });
  for (let i = 1; i <= 7; i++) {
    const t = (i / 7) * (Math.PI / 2);
    p.push({ y: h - ZAOBLJENJE + ZAOBLJENJE * Math.sin(t), uvuci: ZAOBLJENJE * (1 - Math.cos(t)), strana: 1 - i / 7 });
  }
  return p;
}

function mreza(kolone: number, redovi: number, poz: number[], boje: number[]) {
  const g = new THREE.BufferGeometry();
  const idx: number[] = [];
  for (let j = 0; j < redovi - 1; j++)
    for (let i = 0; i < kolone - 1; i++) {
      const a = j * kolone + i;
      idx.push(a, a + 1, a + kolone, a + 1, a + kolone + 1, a + kolone);
    }
  g.setAttribute("position", new THREE.Float32BufferAttribute(poz, 3));
  if (boje.length) g.setAttribute("color", new THREE.Float32BufferAttribute(boje, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Spaja normale na šavu (prva i poslednja kolona). */
function zatvoriSav(g: THREE.BufferGeometry, kolone: number, redovi: number) {
  const n = g.attributes.normal as THREE.BufferAttribute;
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let j = 0; j < redovi; j++) {
    const a = j * kolone, b = a + kolone - 1;
    v.fromBufferAttribute(n, a).add(w.fromBufferAttribute(n, b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
}
const opseg = (rez: Rez): [number, number] => (rez ? [rez[1], rez[0] + TAU] : [0, TAU]);

/** Spoljna krema sprata (strana + vrh), sa isečenim parčetom ako je zadat rez. */
export function geoKrema(s: OpisSprata, rez: Rez) {
  const [a0, a1] = opseg(rez);
  const fino = s.obrada === "talasi" ? 900 : 300;
  const kolone = Math.round((fino * (a1 - a0)) / TAU) + 1;
  const pr = profil(s.h, s.obrada === "cesljana" ? 0.09 : 0.2);
  const poz: number[] = [], boje: number[] = [];
  const red = (f: (a: number) => [number, number, boolean]) => {
    for (let i = 0; i < kolone; i++) {
      const a = a0 + ((a1 - a0) * i) / (kolone - 1);
      const [r, y, gore] = f(a);
      poz.push(r * Math.sin(a), y, r * Math.cos(a));
      const c = s.boja(a, y, gore);
      boje.push(c.r, c.g, c.b);
    }
  };
  for (const p of pr) red((a) => [s.R(a) - p.uvuci + reljef(s, a, p.y) * p.strana, p.y, p.strana < 0.5]);
  // Vrh torte, od ivice ka sredini.
  const kruznih = 22;
  for (let j = 1; j <= kruznih; j++) {
    const t = j / kruznih;
    red((a) => {
      const r = (s.R(a) - ZAOBLJENJE) * (1 - t);
      const vrh = s.obrada === "glatka" ? 0.03 : 0.12;
      return [r, s.h + vrh * Math.sin(Math.PI * Math.min(1, t * 6) * 0.5) * (sum((a / TAU) * 12, r * 0.9, 12) - 0.5) * Math.min(1, r / 2), true];
    });
  }
  const g = mreza(kolone, pr.length + kruznih, poz, boje);
  if (!rez) zatvoriSav(g, kolone, pr.length + kruznih);
  return g;
}

/** Ravan preseka na zadatom uglu; uv.x ide od sredine ka kremi, uv.y od dna ka vrhu. */
export function geoPresek(s: OpisSprata, ugao: number, okreni: boolean) {
  const pr = profil(s.h, 0.2);
  const Rm = s.R(ugao) + 0.7;
  const poz: number[] = [], uv: number[] = [], idx: number[] = [];
  pr.forEach((p, j) => {
    const r = s.R(ugao) - p.uvuci + reljef(s, ugao, p.y) * p.strana;
    poz.push(0, p.y, 0, r * Math.sin(ugao), p.y, r * Math.cos(ugao));
    uv.push(0, p.y / s.h, r / Rm, p.y / s.h);
    if (j) {
      const a = (j - 1) * 2;
      if (okreni) idx.push(a, a + 3, a + 1, a, a + 2, a + 3);
      else idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(poz, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Čokoladni preliv koji curi niz ivicu. */
export function geoPreliv(s: OpisSprata, rez: Rez, seed: number) {
  const rnd = slucajni(seed);
  const [a0, a1] = opseg(rez);
  const obim = TAU * s.R(0);
  const n = Math.round(obim / 2.3);
  const kapi = Array.from({ length: n }, (_, i) => ({
    a: ((i + (rnd() - 0.5) * 0.45) / n) * TAU,
    d: Math.min(s.h * 0.68, 1.2 + rnd() * rnd() * s.h * 0.55 + rnd() * 1.2),
    w: (0.5 + rnd() * 0.28) / s.R(0),
  }));
  const kolone = Math.round((1100 * (a1 - a0)) / TAU) + 1;
  const duz = (a: number): [number, number] => {
    let L = 0.75 + 0.25 * Math.sin(a * n * 0.5), deb = 0.55;
    for (const k of kapi) {
      let d = Math.abs(a - k.a) % TAU;
      if (d > Math.PI) d = TAU - d;
      const x = d / k.w;
      if (x < 1) {
        const o = Math.sqrt(1 - x * x);
        L = Math.max(L, 0.7 + k.d * Math.pow(o, 0.55));
        deb = Math.max(deb, 0.55 + 0.75 * o);
      }
    }
    return [L, deb];
  };
  const cur = Array.from({ length: kolone }, (_, i) => duz(a0 + ((a1 - a0) * i) / (kolone - 1)));
  const poz: number[] = [];
  let redovi = 0;
  const red = (f: (a: number, i: number) => [number, number]) => {
    redovi++;
    for (let i = 0; i < kolone; i++) {
      const a = a0 + ((a1 - a0) * i) / (kolone - 1);
      const [r, y] = f(a, i);
      poz.push(r * Math.sin(a), y, r * Math.cos(a));
    }
  };
  const M = 26;
  for (let j = 0; j <= M; j++) {
    const t = 1 - j / M; // od vrha kapi naviše
    red((a, i) => {
      const [L, deb] = cur[i];
      const y = s.h - ZAOBLJENJE - (L - 0.5) * t;
      const kraj = 1 - t;
      const oblik = Math.pow(Math.min(1, kraj * 5), 0.5) * (1 + 0.55 * Math.exp(-((kraj - 0.16) ** 2) / 0.012));
      return [s.R(a) + reljef(s, a, y) * 0.5 - 0.06 + 0.26 * deb * oblik, y];
    });
  }
  for (let i = 1; i <= 6; i++) {
    const t = (i / 6) * (Math.PI / 2);
    red((a, k) => {
      const d = 0.2 + 0.14 * cur[k][1] * (1 - i / 6);
      return [s.R(a) - ZAOBLJENJE + (ZAOBLJENJE + d) * Math.cos(t), s.h - ZAOBLJENJE + (ZAOBLJENJE + 0.2) * Math.sin(t)];
    });
  }
  for (let i = 1; i <= 14; i++) red((a) => [(s.R(a) - ZAOBLJENJE) * (1 - i / 14), s.h + 0.2 + 0.03 * sum((a / TAU) * 9, i * 0.6, 9)]);
  const g = mreza(kolone, redovi, poz, []);
  if (!rez) zatvoriSav(g, kolone, redovi);
  return g;
}

/** Zakrivljena podloga za natpis, prati stranu torte. */
export function geoNatpis(R: (a: number) => number, ugao: number, sirina: number, visina: number, y: number, odmak: number) {
  const n = 60, poz: number[] = [], uv: number[] = [], idx: number[] = [];
  // Ugao za datu dužinu luka, da slova ne budu razvučena.
  const luk: [number, number][] = [];
  for (const smer of [-1, 1]) {
    let a = ugao, d = 0;
    const niz: [number, number][] = [[0, ugao]];
    while (d < sirina / 2 + 0.2) {
      const b = a + smer * 0.004;
      const p = R(a), q = R(b);
      d += Math.hypot(p * Math.sin(a) - q * Math.sin(b), p * Math.cos(a) - q * Math.cos(b));
      a = b;
      niz.push([smer * d, a]);
    }
    if (smer < 0) luk.push(...niz.reverse());
    else luk.push(...niz.slice(1));
  }
  const uglu = (x: number) => {
    let i = 1;
    while (i < luk.length - 1 && luk[i][0] < x) i++;
    const [x0, a] = luk[i - 1], [x1, b] = luk[i];
    return a + ((b - a) * (x - x0)) / (x1 - x0 || 1);
  };
  for (let i = 0; i <= n; i++) {
    const a = uglu(-sirina / 2 + (sirina * i) / n);
    const r = R(a) + odmak;
    poz.push(r * Math.sin(a), y - visina / 2, r * Math.cos(a), r * Math.sin(a), y + visina / 2, r * Math.cos(a));
    uv.push(i / n, 0, i / n, 1);
    if (i) {
      const k = (i - 1) * 2;
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(poz, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ---------------- Ukrasi (jedinične geometrije koje se umnožavaju) ---------------- */

function obojiPo(g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => THREE.Color) {
  const p = g.attributes.position, c: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const b = f(p.getX(i), p.getY(i), p.getZ(i));
    c.push(b.r, b.g, b.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  return g;
}
export const hex = (h: string) => new THREE.Color("#" + h);

/** Jedna latica: savijena površ, osnova u koordinatnom početku. */
function latica(sir: number, vis: number, nagib: number, uvijanje: number, r0: number, fi: number, y0: number) {
  const U = 4, V = 5, poz: number[] = [], t: number[] = [], idx: number[] = [];
  for (let j = 0; j <= V; j++)
    for (let i = 0; i <= U; i++) {
      const u = (i / U) * 2 - 1, v = j / V;
      const w = sir * Math.pow(Math.sin(Math.PI * Math.min(0.97, 0.16 + v * 0.72)), 0.75);
      const x = u * w;
      const y = v * vis * (1 - 0.13 * u * u * v);
      const cup = -0.5 * u * u * w * (1 - v * 0.55);
      const z = r0 + cup + uvijanje * vis * Math.pow(v, 3) * (0.7 + 0.5 * u * u) + 0.04 * Math.sin(u * 6 + fi * 3) * v;
      const yy = y * Math.cos(nagib) - (z - r0) * Math.sin(nagib) * 0.4;
      const zz = z + y * Math.sin(nagib);
      poz.push(x * Math.cos(fi) + zz * Math.sin(fi), yy + y0, -x * Math.sin(fi) + zz * Math.cos(fi));
      t.push(v);
      if (i && j) {
        const a = (j - 1) * (U + 1) + i - 1;
        idx.push(a, a + 1, a + U + 1, a + 1, a + U + 2, a + U + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(poz, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(t.flatMap((v) => {
    const k = 0.74 + 0.26 * v; // tamnije u dubini cveta
    return [Math.pow(k, 0.3), k, k];
  }), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Ruža poluprečnika oko 1. */
export function geoRuza() {
  const d: THREE.BufferGeometry[] = [];
  let fi = 0;
  const krug = (n: number, sir: number, vis: number, nagib: number, uv: number, r0: number, y0: number) => {
    for (let i = 0; i < n; i++) d.push(latica(sir, vis, nagib + (i % 2) * 0.04, uv, r0, fi + (i / n) * TAU, y0));
    fi += 0.7;
  };
  krug(3, 0.24, 0.82, -0.16, -0.12, 0.09, 0.1);
  krug(3, 0.36, 0.86, -0.1, -0.02, 0.2, 0.06);
  krug(4, 0.48, 0.86, -0.02, 0.06, 0.32, 0.02);
  krug(5, 0.58, 0.84, 0.12, 0.16, 0.42, -0.02);
  krug(5, 0.66, 0.8, 0.38, 0.24, 0.48, -0.06);
  return mergeGeometries(d)!;
}
export function geoList() {
  const V = 10, U = 4, poz: number[] = [], idx: number[] = [], c: number[] = [];
  for (let j = 0; j <= V; j++)
    for (let i = 0; i <= U; i++) {
      const u = (i / U) * 2 - 1, v = j / V;
      const w = 0.36 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.9);
      poz.push(u * w, 0.16 * Math.abs(u) * w * 2 + 0.32 * Math.sin(v * 2.4), v * 1.5);
      const k = u === 0 ? 1.25 : 0.95 + 0.1 * v;
      c.push(k, k, k);
      if (i && j) {
        const a = (j - 1) * (U + 1) + i - 1;
        idx.push(a, a + U + 1, a + 1, a + 1, a + U + 1, a + U + 2);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(poz, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Grančica gipsofile: sitni beli cvetići na tankim drškama. */
export function geoGipsofila() {
  const rnd = slucajni(11), d: THREE.BufferGeometry[] = [];
  const bela = new THREE.Color(1, 1, 0.97), zel = hex("7f9a5f");
  for (let i = 0; i < 26; i++) {
    const v = new THREE.Vector3((rnd() - 0.5) * 1.7, 0.7 + rnd() * 1.1, (rnd() - 0.5) * 1.7);
    const c = new THREE.IcosahedronGeometry(0.11 + rnd() * 0.07, 0).translate(v.x, v.y, v.z);
    d.push(obojiPo(c, () => bela).deleteAttribute("uv"));
    const s = new THREE.CylinderGeometry(0.018, 0.018, v.length(), 3, 1, true).toNonIndexed();
    s.translate(0, v.length() / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize()));
    d.push(obojiPo(s, () => zel).deleteAttribute("uv"));
  }
  return mergeGeometries(d)!;
}
export function geoMalina() {
  const g = new THREE.SphereGeometry(1, 26, 20);
  const p = g.attributes.position, v = new THREE.Vector3();
  const tacke: THREE.Vector3[] = [];
  for (let j = 0; j < 9; j++) {
    const la = -1.35 + (j / 8) * 2.75, n = Math.max(1, Math.round(11 * Math.cos(la)));
    for (let i = 0; i < n; i++) {
      const lo = ((i + (j % 2) / 2) / n) * TAU;
      tacke.push(new THREE.Vector3(Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)));
    }
  }
  const boja: number[] = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let m = 9;
    for (const t of tacke) m = Math.min(m, v.distanceToSquared(t));
    const b = Math.sqrt(Math.max(0, 1 - m / 0.085));
    const k = 0.84 + 0.17 * b;
    p.setXYZ(i, v.x * k * 0.92, v.y * k * 1.05, v.z * k * 0.92);
    const s = 0.4 + 0.6 * b;
    boja.push(s, s, s);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(boja, 3));
  g.computeVertexNormals();
  return g;
}
export function geoBorovnica() {
  const g = new THREE.SphereGeometry(1, 16, 14);
  const p = g.attributes.position, c: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r = Math.hypot(x, z), zv = 0.3 + 0.07 * Math.cos(5 * Math.atan2(x, z));
    if (y > 0 && r < zv) p.setY(i, y - 0.25 * (1 - r / zv) - 0.05);
    const k = y > 0 && r < zv + 0.05 ? 0.35 : 1;
    c.push(k, k, k);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}
/** Jagoda sa semenkama i peteljkom, vrh nadole duž -y. */
export function geoJagoda() {
  const tacke = Array.from({ length: 19 }, (_, i) => {
    const t = i / 18;
    return new THREE.Vector2(0.86 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.8) + 0.0001, -1.15 + 2 * t);
  });
  const g = new THREE.LatheGeometry(tacke, 36).deleteAttribute("uv");
  const crv = hex("c5121c"), sv = hex("e2323a"), sem = hex("e8b04a");
  const semenke: THREE.Vector3[] = [];
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 10; i++) {
      const y = -0.85 + j * 0.24, a = ((i + (j % 2) / 2) / 10) * TAU, t = (y + 1.15) / 2;
      const r = 0.86 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.8);
      semenke.push(new THREE.Vector3(r * Math.sin(a), y, r * Math.cos(a)));
    }
  obojiPo(g, (x, y) => crv.clone().lerp(sv, Math.max(0, y)));
  g.computeVertexNormals();
  const delovi: THREE.BufferGeometry[] = [g.toNonIndexed()];
  for (const s of semenke) delovi.push(obojiPo(new THREE.OctahedronGeometry(0.045).translate(s.x, s.y, s.z).deleteAttribute("uv"), () => sem));
  const zel = hex("5c8a34");
  for (let i = 0; i < 7; i++) {
    const l = geoList().toNonIndexed();
    l.scale(0.55, 0.6, 0.5).rotateX(-0.1).rotateY((i / 7) * TAU).translate(0, 0.78, 0);
    delovi.push(obojiPo(l, () => zel));
  }
  return mergeGeometries(delovi)!;
}
/** Uvijena rozeta od šlaga, poluprečnik 1. */
export function geoRozeta() {
  const A = 60, V = 26, poz: number[] = [];
  for (let j = 0; j <= V; j++)
    for (let i = 0; i <= A; i++) {
      const a = (i / A) * TAU, v = j / V;
      const zig = 0.5 + 0.5 * Math.cos(7 * (a + v * 2.6));
      const st = 0.5 + 0.5 * Math.cos(v * Math.PI * 6);
      const r = (1 - Math.pow(v, 1.5)) * (0.84 + 0.2 * zig) * (0.94 + 0.08 * st) * (v < 0.08 ? 0.86 + v * 1.75 : 1);
      poz.push(r * Math.sin(a), v * 1.35, r * Math.cos(a));
    }
  const g = mreza(A + 1, V + 1, poz, []);
  zatvoriSav(g, A + 1, V + 1);
  return g;
}
export function geoZvezda() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU, r = i % 2 ? 0.45 : 1;
    if (i) s.lineTo(Math.sin(a) * r, Math.cos(a) * r);
    else s.moveTo(0, r);
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 });
}
/** Listić jestivog zlata, zgužvan. */
export function geoZlatniList() {
  const g = new THREE.PlaneGeometry(1, 1, 5, 5);
  const p = g.attributes.position, r = slucajni(5);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.7 + r() * 0.6), p.getY(i) * (0.7 + r() * 0.6), (r() - 0.5) * 0.28);
  return g.toNonIndexed();
}
export function geoKeks() {
  const cr = hex("241611"), kr = hex("f7efe2");
  const d = [-0.17, 0.17].map((y) => {
    const g = new THREE.CylinderGeometry(1, 1, 0.2, 36, 1).deleteAttribute("uv").translate(0, y, 0);
    return obojiPo(g, () => cr);
  });
  d.push(obojiPo(new THREE.CylinderGeometry(0.93, 0.93, 0.16, 30).deleteAttribute("uv"), () => kr));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    for (const y of [0.28, -0.28]) d.push(obojiPo(new THREE.SphereGeometry(0.07, 6, 5).deleteAttribute("uv").translate(0.82 * Math.sin(a), y, 0.82 * Math.cos(a)), () => cr));
  }
  for (const y of [0.28, -0.28]) d.push(obojiPo(new THREE.TorusGeometry(0.42, 0.06, 6, 24).rotateX(Math.PI / 2).deleteAttribute("uv").translate(0, y, 0), () => cr));
  return mergeGeometries(d)!;
}
/** Štanglica čokolade, 1 široka i 4 duga. */
export function geoStanglica() {
  const s = new THREE.Shape([[-0.6, 0], [0.6, 0], [0.46, 0.62], [-0.46, 0.62]].map(([x, y]) => new THREE.Vector2(x, y)));
  const d: THREE.BufferGeometry[] = Array.from({ length: 3 }, (_, i) =>
    new THREE.ExtrudeGeometry(s, { depth: 1.05, bevelSize: 0.05, bevelThickness: 0.08, bevelSegments: 2 }).translate(0, 0.05, i * 1.27));
  d.push(new THREE.BoxGeometry(1.3, 0.3, 3.8).translate(0, 0.05, 1.8).toNonIndexed());
  return mergeGeometries(d.map((g) => (g.index ? g.toNonIndexed() : g)))!;
}

function lopta(r: number, x: number, y: number, z: number, b: THREE.Color, sx = 1, sy = 1, sz = 1) {
  return obojiPo(new THREE.SphereGeometry(r, 26, 20).deleteAttribute("uv").scale(sx, sy, sz).translate(x, y, z), () => b);
}
/** Medvedić koji sedi, visok oko 2. */
export function geoMeda(masna: THREE.Color) {
  const b = hex("9a5a2e"), sv = hex("d9a873"), cr = hex("1c100b");
  return mergeGeometries([
    lopta(0.55, 0, 0.55, 0, b, 1, 1.05, 0.92),
    lopta(0.36, 0, 0.52, 0.27, sv, 1, 1.05, 0.72),
    lopta(0.48, 0, 1.42, 0.04, b, 1.06, 0.95, 0.95),
    lopta(0.2, 0, 1.31, 0.43, sv, 1.15, 0.85, 0.8),
    lopta(0.07, 0, 1.4, 0.6, cr, 1.3, 0.9, 0.8),
    ...[-1, 1].flatMap((s) => [
      lopta(0.17, s * 0.38, 1.8, 0, b, 1, 1, 0.6),
      lopta(0.1, s * 0.38, 1.8, 0.07, sv, 1, 1, 0.6),
      lopta(0.055, s * 0.17, 1.5, 0.45, cr),
      lopta(0.19, s * 0.5, 0.72, 0.2, b, 0.8, 1.7, 0.9),
      lopta(0.23, s * 0.36, 0.2, 0.48, b, 0.95, 0.9, 1.6),
      lopta(0.14, s * 0.38, 0.23, 0.82, sv, 1, 1, 0.4),
      lopta(0.15, s * 0.16, 1, 0.42, masna, 1.3, 0.9, 0.55),
    ]),
    lopta(0.07, 0, 1, 0.5, masna),
  ])!;
}
/** Par mladenaca, visok oko 3. */
export function geoMladenci() {
  const koza = hex("eec3a2"), bela = hex("fffaf2"), crna = hex("1d1b20"), kosa = hex("4a2a18"), zl = hex("cfa04a");
  const okret = (t: [number, number][], b: THREE.Color, x: number) =>
    obojiPo(new THREE.LatheGeometry(t.map(([r, y]) => new THREE.Vector2(r, y)), 30).deleteAttribute("uv").translate(x, 0, 0), () => b);
  return mergeGeometries([
    okret([[0.001, 0], [0.86, 0], [0.8, 0.12], [0.5, 0.8], [0.26, 1.42], [0.3, 1.75], [0.27, 2], [0.09, 2.08], [0.001, 2.1]], bela, -0.5),
    lopta(0.27, -0.5, 2.36, 0, koza),
    lopta(0.29, -0.5, 2.44, -0.07, kosa, 1, 0.95, 1),
    lopta(0.15, -0.5, 2.74, -0.1, kosa),
    obojiPo(new THREE.CylinderGeometry(0.16, 0.62, 2, 20, 1, true, Math.PI * 0.62, Math.PI * 0.76).deleteAttribute("uv").translate(-0.5, 1.72, -0.06), () => bela),
    okret([[0.001, 0], [0.3, 0], [0.27, 0.9], [0.33, 1.05], [0.38, 1.85], [0.3, 2.1], [0.1, 2.18], [0.001, 2.2]], crna, 0.42),
    obojiPo(new THREE.ConeGeometry(0.13, 0.5, 3).rotateX(Math.PI).deleteAttribute("uv").scale(1, 1, 0.4).translate(0.42, 1.88, 0.33), () => bela),
    lopta(0.27, 0.42, 2.48, 0, koza),
    lopta(0.285, 0.42, 2.56, -0.06, kosa, 1, 0.9, 1),
    lopta(0.12, 0.06, 1.5, 0.3, crna, 2.1, 0.8, 0.8),
    lopta(0.12, -0.28, 1.5, 0.32, koza, 1.9, 0.7, 0.7),
    ...Array.from({ length: 7 }, (_, i) => lopta(0.11, -0.1 + 0.13 * Math.cos(i), 1.48 + 0.12 * Math.sin(i * 1.9), 0.45, i % 3 ? hex("ee9fb4") : zl)),
  ])!;
}
