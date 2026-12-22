import * as THREE from "three";
import { slucajni } from "./oblici";

const platno = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
};
const kao = (c: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

/** Presek sprata: kore i fil u slojevima, krema spolja. Desna ivica je spolja. */
export function slikaPreseka(p: { kora: string; filovi: string[]; komadi?: string[] }, krema: string, r: number, h: number, seed: number) {
  const k = 56; // piksela po cm
  const W = Math.min(1600, Math.round(r * k)), H = Math.round((h * W) / r), cm = W / r;
  const [c, x] = platno(W, H);
  const rnd = slucajni(seed);
  x.fillStyle = "#" + krema;
  x.fillRect(0, 0, W, H);
  const omot = 0.75 * cm, sirina = W - omot - 0.7 * cm;
  const kora = Math.max(3, Math.round(h / 3.1)), slojeva = kora * 2 - 1;
  const uk = H - omot * 0.85;
  const jed = uk / (kora * 1.25 + (kora - 1));
  let y = H;
  for (let i = 0; i < slojeva; i++) {
    const jeKora = i % 2 === 0;
    const d = jed * (jeKora ? 1.25 : 1);
    const boja = "#" + (jeKora ? p.kora : p.filovi[((i - 1) / 2) % p.filovi.length]);
    // Talasasta ivica sloja
    const f = rnd() * 9;
    x.fillStyle = boja;
    x.beginPath();
    x.moveTo(0, y + 2);
    for (let q = 0; q <= sirina; q += 8) x.lineTo(q, y - d + Math.sin(q / (cm * 1.3) + f) * 0.05 * cm + (rnd() - 0.5) * 0.03 * cm);
    x.lineTo(sirina, y + 2);
    x.fill();
    if (jeKora) {
      // Pore i mrvice biskvita
      const n = (sirina * d) / 26;
      for (let q = 0; q < n; q++) {
        const px = rnd() * sirina, py = y - rnd() * d, pr = (0.02 + rnd() * rnd() * 0.075) * cm;
        x.fillStyle = rnd() < 0.62 ? `rgba(40,18,6,${0.1 + rnd() * 0.22})` : `rgba(255,240,205,${0.1 + rnd() * 0.22})`;
        x.beginPath();
        x.ellipse(px, py, pr * (1 + rnd()), pr, rnd() * 3, 0, 7);
        x.fill();
      }
    } else {
      const g = x.createLinearGradient(0, y - d, 0, y);
      g.addColorStop(0, "rgba(0,0,0,0.13)");
      g.addColorStop(0.25, "rgba(255,255,255,0.1)");
      g.addColorStop(1, "rgba(0,0,0,0.12)");
      x.fillStyle = g;
      x.fillRect(0, y - d, sirina, d);
      if (p.komadi)
        for (let q = 0; q < sirina / (0.75 * cm); q++) {
          const pr = (0.13 + rnd() * 0.17) * cm;
          x.fillStyle = "#" + p.komadi[Math.floor(rnd() * p.komadi.length)];
          x.beginPath();
          x.ellipse(rnd() * sirina, y - d * (0.25 + rnd() * 0.5), pr * 1.35, pr, rnd() * 3, 0, 7);
          x.fill();
          x.strokeStyle = "rgba(30,10,0,0.2)";
          x.stroke();
        }
    }
    y -= d;
  }
  return kao(c);
}

export type Tekst = { tekstura: THREE.CanvasTexture; odnos: number };
/** Tekst kao maska (belo na providnom), prelomljen u najviše `maxRedova`. */
export function slikaTeksta(tekst: string, font: string, maxRedova: number, zeljeniOdnos: number): Tekst {
  const [c, x] = platno(8, 8);
  const vel = 200;
  const f = `${vel}px ${font}`;
  x.font = f;
  const sirina = (s: string) => x.measureText(s).width;
  const reci = tekst.trim().split(/\s+/);
  let najbolji: string[] = [reci.join("  ")], ocena = Infinity;
  // Isprobaj sve prelome po rečima (natpisi su kratki)
  const n = Math.min(reci.length - 1, 10);
  for (let m = 0; m < 1 << n; m++) {
    const redovi: string[] = [reci[0]];
    for (let i = 1; i < reci.length; i++) {
      if (i <= n && m & (1 << (i - 1))) redovi.push(reci[i]);
      else redovi[redovi.length - 1] += "  " + reci[i];
    }
    if (redovi.length > maxRedova) continue;
    const w = Math.max(...redovi.map(sirina)), o = w / (redovi.length * vel);
    const razl = Math.abs(Math.log(o / zeljeniOdnos)) + redovi.reduce((s, r) => s + (1 - sirina(r) / w) * 0.12, 0);
    if (razl < ocena) [ocena, najbolji] = [razl, redovi];
  }
  const razmak = vel * 1.02, rub = vel * 0.28;
  c.width = Math.ceil(Math.max(...najbolji.map(sirina)) + rub * 2);
  c.height = Math.ceil(razmak * najbolji.length + rub * 2);
  x.font = f;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillStyle = x.strokeStyle = "#fff";
  x.lineWidth = vel * 0.05;
  x.lineJoin = "round";
  najbolji.forEach((r, i) => {
    x.strokeText(r, c.width / 2, rub + razmak * (i + 0.52));
    x.fillText(r, c.width / 2, rub + razmak * (i + 0.52));
  });
  // Najviše 1024 px zbog telefona
  const s = Math.min(1, 1024 / Math.max(c.width, c.height));
  const [m, y] = platno(Math.round(c.width * s), Math.round(c.height * s));
  y.drawImage(c, 0, 0, m.width, m.height);
  return { tekstura: kao(m), odnos: c.width / c.height };
}

export function slikaLeptira(boja: string) {
  const [c, x] = platno(256, 320);
  const b = new THREE.Color("#" + boja), sv = b.clone().lerp(new THREE.Color("#ffffff"), 0.55);
  const krilo = () => {
    x.beginPath();
    x.moveTo(8, 170);
    x.bezierCurveTo(30, 60, 130, -10, 225, 18);
    x.bezierCurveTo(262, 60, 225, 140, 150, 165);
    x.bezierCurveTo(215, 175, 225, 235, 180, 285);
    x.bezierCurveTo(130, 325, 60, 260, 8, 170);
  };
  krilo();
  const g = x.createRadialGradient(10, 170, 10, 60, 150, 230);
  g.addColorStop(0, "#" + sv.getHexString());
  g.addColorStop(0.55, "#" + b.getHexString());
  g.addColorStop(1, "#" + sv.getHexString());
  x.fillStyle = g;
  x.fill();
  x.strokeStyle = "#a9772c";
  x.lineWidth = 11;
  x.stroke();
  x.lineWidth = 4;
  for (const [a, d] of [[210, 40], [215, 90], [150, 40], [140, 160], [190, 220], [170, 275], [110, 285]]) {
    x.beginPath();
    x.moveTo(8, 170);
    x.quadraticCurveTo(a * 0.5, d * 0.5 + 75, a, d);
    x.stroke();
  }
  return kao(c);
}

export function slikaPodloga() {
  const [c, x] = platno(512, 512);
  const g = x.createRadialGradient(256, 235, 20, 256, 256, 400);
  g.addColorStop(0, "#5a4433");
  g.addColorStop(0.5, "#33261e");
  g.addColorStop(1, "#1c1411");
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 512);
  return kao(c);
}

/** Jestiva slika na vrhu; bez fotografije stoji oznaka gde slika ide. */
export function slikaJestiva(img: HTMLImageElement | null, font: string) {
  const [c, x] = platno(768, 768);
  if (img) {
    const m = Math.min(img.naturalWidth, img.naturalHeight);
    x.drawImage(img, (img.naturalWidth - m) / 2, (img.naturalHeight - m) / 2, m, m, 0, 0, 768, 768);
  } else {
    const g = x.createLinearGradient(0, 0, 0, 768);
    g.addColorStop(0, "#cfe0ea");
    g.addColorStop(1, "#f7ead8");
    x.fillStyle = g;
    x.fillRect(0, 0, 768, 768);
    x.fillStyle = "#e9c777";
    x.beginPath();
    x.arc(540, 230, 62, 0, 7);
    x.fill();
    x.fillStyle = "#a9bfa0";
    x.beginPath();
    x.moveTo(0, 560); x.lineTo(250, 300); x.lineTo(430, 480); x.lineTo(560, 370); x.lineTo(768, 560); x.lineTo(768, 768); x.lineTo(0, 768);
    x.fill();
    x.fillStyle = "#4a3426";
    x.font = `92px ${font}`;
    x.textAlign = "center";
    x.fillText("Vaša slika", 384, 660);
  }
  return kao(c);
}
