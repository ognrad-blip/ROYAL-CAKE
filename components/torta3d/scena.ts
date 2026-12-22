import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { poluprecnik, presekUkusa, type Torta } from "@/lib/torta3d/model";
import {
  TAU, geoBorovnica, geoGipsofila, geoJagoda, geoKeks, geoKrema, geoList, geoMalina, geoMeda, geoMladenci, geoNatpis,
  geoPreliv, geoPresek, geoRozeta, geoRuza, geoStanglica, geoZlatniList, geoZvezda, hex, slucajni, sum, type OpisSprata, type Rez,
} from "./oblici";
import { slikaJestiva, slikaLeptira, slikaPodloga, slikaPreseka, slikaTeksta } from "./teksture";

const DUGA = ["f6b3bd", "fbd3a6", "fbf0b0", "bfe3bb", "b1d3f0", "d0b8ea"].map(hex);
const REZ: [number, number] = [0.72, 1.85]; // isečeno parče, desno od natpisa
const POGLED_REZ = -1.02;
const POGLED = -0.32;

type Mesto = { p: THREE.Vector3; n: THREE.Vector3; r: number; a: number };
type Stvar = "voce" | "cvece" | "lopte" | "slatkisi";

/** Scena sa jednom tortom. Crta samo kad ima promene, da ne troši bateriju. */
export class Scena {
  private r: THREE.WebGLRenderer;
  private s = new THREE.Scene();
  private k = new THREE.PerspectiveCamera(28, 1, 1, 600);
  private sto = new THREE.Group(); // okretni sto
  private cela: THREE.Group | null = null;
  private secena: THREE.Group | null = null;
  private torta: Torta | null = null;
  private g = new Map<string, THREE.BufferGeometry>();
  private m = new Map<string, THREE.Material>();
  private odbaci: { dispose(): void }[] = [];
  private env: THREE.Texture;
  private svetlo: THREE.DirectionalLight;
  private kadar = { visina: 12, polu: 16 };
  private cilj = { yaw: POGLED, pitch: 0.3, zum: 1 };
  private sad = { yaw: POGLED - 0.9, pitch: 0.3, zum: 1, visina: 12, polu: 16 };
  private brzina = 0;
  private raf = 0;
  private prljavo = true;
  private poslednje = 0;
  private vidljivo = true;
  private snima = false;
  private presek = false;
  private font = "cursive";
  private slika: HTMLImageElement | null = null;
  okrecese: boolean;

  constructor(private platno: HTMLCanvasElement, opcije: { okretanje: boolean }) {
    this.okrecese = opcije.okretanje;
    this.r = new THREE.WebGLRenderer({ canvas: platno, antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    this.r.toneMapping = THREE.NeutralToneMapping;
    this.r.toneMappingExposure = 1;
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.s.background = slikaPodloga();
    const pm = new THREE.PMREMGenerator(this.r);
    this.env = pm.fromScene(new RoomEnvironment(), 0.03).texture;
    pm.dispose();
    this.s.environment = this.env;
    this.s.environmentIntensity = 0.44;
    const l = (this.svetlo = new THREE.DirectionalLight("#fff0dc", 2.1));
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    l.shadow.radius = 5;
    l.shadow.bias = -0.0006;
    l.shadow.normalBias = 0.08;
    const kontra = new THREE.DirectionalLight("#ffd9a0", 0.9);
    kontra.position.set(-50, 30, -45);
    this.s.add(l, l.target, kontra, this.sto);
    this.petlja = this.petlja.bind(this);
  }

  postaviFont(f: string) {
    this.font = f;
  }

  postaviSliku(img: HTMLImageElement | null) {
    this.slika = img;
    if (this.torta) this.postavi(this.torta);
  }

  postavi(t: Torta) {
    this.torta = t;
    for (const x of this.odbaci) x.dispose();
    this.odbaci = [];
    this.sto.clear();
    this.cela = this.secena = null;
    this.prikaziGrupu();
    this.crtaj();
  }

  postaviPresek(da: boolean) {
    this.presek = da;
    this.cilj.yaw = this.najblizi(da ? POGLED_REZ : POGLED);
    this.brzina = 0;
    this.prikaziGrupu();
    this.crtaj();
  }

  private prikaziGrupu() {
    if (!this.torta) return;
    if (this.presek && !this.secena) this.sto.add((this.secena = this.napravi(this.torta, REZ)));
    if (!this.presek && !this.cela) this.sto.add((this.cela = this.napravi(this.torta, null)));
    if (this.cela) this.cela.visible = !this.presek;
    if (this.secena) this.secena.visible = this.presek;
  }

  private najblizi(yaw: number) {
    return yaw + Math.round((this.sad.yaw - yaw) / TAU) * TAU;
  }

  okreni(dx: number, dy: number) {
    this.cilj.yaw += dx;
    this.brzina = dx;
    this.cilj.pitch = Math.min(1.35, Math.max(-0.02, this.cilj.pitch + dy));
    this.crtaj();
  }
  zumiraj(f: number) {
    this.cilj.zum = Math.min(1.5, Math.max(0.35, this.cilj.zum * f));
    this.crtaj();
  }
  vrati() {
    this.cilj = { yaw: this.najblizi(this.presek ? POGLED_REZ : POGLED), pitch: 0.3, zum: 1 };
    this.crtaj();
  }
  postaviVidljivo(v: boolean) {
    this.vidljivo = v;
    if (v) this.crtaj();
  }

  velicina(w: number, h: number, odnosPiksela = Math.min(2, window.devicePixelRatio || 1)) {
    if (this.snima || !w || !h) return;
    this.primeniVelicinu(w, h, odnosPiksela);
    this.nacrtaj();
  }
  private primeniVelicinu(w: number, h: number, dpr: number) {
    this.r.setPixelRatio(dpr);
    this.r.setSize(w, h, false);
    this.k.aspect = w / h;
    this.k.updateProjectionMatrix();
  }

  crtaj() {
    this.prljavo = true;
    if (!this.raf && this.vidljivo && !this.snima) {
      this.poslednje = performance.now();
      this.raf = requestAnimationFrame(this.petlja);
    }
  }
  private petlja(t: number) {
    this.raf = 0;
    if (!this.vidljivo || this.snima) return;
    const dt = Math.min(0.05, (t - this.poslednje) / 1000);
    this.poslednje = t;
    const ide = this.korak(dt);
    this.nacrtaj();
    this.prljavo = false;
    if (ide) this.raf = requestAnimationFrame(this.petlja);
  }
  private korak(dt: number) {
    if (this.okrecese && !this.presek) this.cilj.yaw += dt * 0.35;
    if (Math.abs(this.brzina) > 0.0005) {
      this.brzina *= Math.exp(-dt * 5);
      this.cilj.yaw += this.brzina * dt * 14;
    } else this.brzina = 0;
    const e = 1 - Math.exp(-dt * 7);
    let razlika = 0;
    const ka = (k: "yaw" | "pitch" | "zum" | "visina" | "polu", v: number) => {
      const d = v - this.sad[k];
      this.sad[k] += d * e;
      razlika = Math.max(razlika, Math.abs(d));
    };
    ka("yaw", this.cilj.yaw);
    ka("pitch", this.cilj.pitch);
    ka("zum", this.cilj.zum);
    ka("visina", this.kadar.visina);
    ka("polu", this.kadar.polu);
    return (this.okrecese && !this.presek) || this.brzina !== 0 || razlika > 0.002;
  }
  /** Odmah dovodi kameru na krajnji položaj (za slike i kad je kretanje isključeno). */
  smiri() {
    Object.assign(this.sad, this.cilj, this.kadar);
    this.brzina = 0;
    this.nacrtaj();
  }

  private nacrtaj() {
    const { yaw, pitch, zum, visina, polu } = this.sad;
    this.sto.rotation.y = yaw;
    const v = Math.tan(((this.k.fov / 2) * Math.PI) / 180), sir = v * this.k.aspect;
    // Vidljiva visina raste sa nagibom jer se vidi i vrh torte.
    const poluV = (visina * Math.cos(pitch)) / 2 + polu * Math.sin(Math.abs(pitch));
    const d = Math.max((poluV * 1.2) / v + polu * 0.55, (polu * 1.1) / sir + polu * 0.4) * zum;
    const y = visina / 2 - 0.4;
    this.k.position.set(0, y + d * Math.sin(pitch), d * Math.cos(pitch));
    this.k.lookAt(0, y, 0);
    const R = Math.max(polu, visina) * 1.1;
    this.svetlo.position.set(R * 0.95, y + R * 1.7, R * 1.35);
    this.svetlo.target.position.set(0, y, 0);
    const c = this.svetlo.shadow.camera;
    if (Math.abs(c.right - R * 1.15) > 0.1) {
      c.left = c.bottom = -R * 1.15;
      c.right = c.top = R * 1.15;
      c.near = R * 0.3;
      c.far = R * 5;
      c.updateProjectionMatrix();
    }
    this.r.render(this.s, this.k);
  }

  /** PNG/JPEG slika torte, za radni list i čuvanje. */
  fotografija(o: { presek: boolean; w: number; h: number; pitch?: number }) {
    const pre = { presek: this.presek, cilj: { ...this.cilj }, sad: { ...this.sad }, w: this.platno.clientWidth, h: this.platno.clientHeight };
    this.presek = o.presek;
    this.prikaziGrupu();
    Object.assign(this.sad, this.kadar, { yaw: o.presek ? POGLED_REZ : POGLED, pitch: o.pitch ?? 0.3, zum: 1 });
    this.primeniVelicinu(o.w, o.h, 1);
    this.nacrtaj();
    const url = this.platno.toDataURL("image/jpeg", 0.92);
    this.presek = pre.presek;
    this.prikaziGrupu();
    this.cilj = pre.cilj;
    this.sad = pre.sad;
    this.primeniVelicinu(pre.w || o.w, pre.h || o.h, Math.min(2, window.devicePixelRatio || 1));
    this.nacrtaj();
    return url;
  }

  static mozeVideo() {
    return typeof MediaRecorder !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;
  }
  /** Snima ceo krug oko torte, pa presek. */
  async video(napredak: (p: number) => void): Promise<Blob> {
    const tip = ["video/mp4;codecs=avc1.4d002a", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((x) => MediaRecorder.isTypeSupported(x));
    const pre = { presek: this.presek, cilj: { ...this.cilj }, w: this.platno.clientWidth, h: this.platno.clientHeight };
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    // Oba prikaza se prave unapred da video ne zastane.
    this.presek = true;
    this.prikaziGrupu();
    this.presek = false;
    this.prikaziGrupu();
    this.snima = true;
    const KRUG = 7500, REZANJE = 4000;
    try {
      this.primeniVelicinu(1080, 1350, 1);
      Object.assign(this.sad, this.kadar, { yaw: POGLED, pitch: 0.3, zum: 1 });
      this.nacrtaj();
      const tok = this.platno.captureStream(30);
      const rec = new MediaRecorder(tok, { mimeType: tip, videoBitsPerSecond: 9_000_000 });
      const delovi: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && delovi.push(e.data);
      const kraj = new Promise<void>((ok, ne) => {
        rec.onstop = () => ok();
        rec.onerror = () => ne(new Error("snimanje"));
      });
      rec.start();
      const glatko = (x: number) => x * x * (3 - 2 * x);
      const t0 = performance.now();
      await new Promise<void>((ok) => {
        const kadar = () => {
          const t = performance.now() - t0;
          if (t < KRUG) {
            const x = t / KRUG;
            this.sad.yaw = POGLED + TAU * glatko(x);
            this.sad.pitch = 0.3 + 0.3 * Math.sin(Math.PI * x) ** 2;
          } else {
            const x = Math.min(1, (t - KRUG) / REZANJE);
            if (!this.presek) {
              this.presek = true;
              this.prikaziGrupu();
            }
            this.sad.yaw = POGLED + (POGLED_REZ - POGLED) * glatko(Math.min(1, x * 1.8));
            this.sad.zum = 1 - 0.18 * glatko(x);
          }
          this.nacrtaj();
          napredak(Math.min(1, t / (KRUG + REZANJE)));
          if (t < KRUG + REZANJE) requestAnimationFrame(kadar);
          else ok();
        };
        requestAnimationFrame(kadar);
      });
      rec.stop();
      await kraj;
      tok.getTracks().forEach((x) => x.stop());
      return new Blob(delovi, { type: (rec.mimeType || tip || "video/webm").split(";")[0] });
    } finally {
      this.snima = false;
      this.presek = pre.presek;
      this.cilj = pre.cilj;
      this.prikaziGrupu();
      this.primeniVelicinu(pre.w, pre.h, Math.min(2, window.devicePixelRatio || 1));
      this.crtaj();
    }
  }

  unisti() {
    cancelAnimationFrame(this.raf);
    this.vidljivo = false;
    for (const x of [...this.odbaci, ...this.g.values(), ...this.m.values(), this.env, this.s.background as THREE.Texture]) x.dispose();
    this.r.dispose();
  }

  /* ---------------- Pravljenje torte ---------------- */

  private geo(ime: string, f: () => THREE.BufferGeometry) {
    let g = this.g.get(ime);
    if (!g) this.g.set(ime, (g = f()));
    return g;
  }
  private mat(ime: string, f: () => THREE.Material) {
    let m = this.m.get(ime);
    if (!m) this.m.set(ime, (m = f()));
    return m;
  }
  private zlato() {
    return this.mat("zlato", () => new THREE.MeshStandardMaterial({ color: "#d9a441", metalness: 1, roughness: 0.27, envMapIntensity: 2.1 }));
  }
  private jednako(ime: string, o: THREE.MeshPhysicalMaterialParameters) {
    return this.mat(ime, () => new THREE.MeshPhysicalMaterial(o));
  }

  private napravi(t: Torta, rez: Rez) {
    const G = new THREE.Group();
    const rnd = slucajni(7);
    const Rn = (i: number) => (a: number) => poluprecnik(t.oblik, a) * t.spratovi[i].precnik;
    const broj = t.spratovi.length;
    const Y: number[] = [];
    let y = 0;
    for (const s of t.spratovi) {
      Y.push(y);
      y += s.visina;
    }
    const visina = y;
    const pr0 = t.spratovi[0].precnik;
    const dodaj = (g: THREE.BufferGeometry, m: THREE.Material, svoj = true, baca = true) => {
      const x = new THREE.Mesh(g, m);
      x.castShadow = baca;
      x.receiveShadow = true;
      if (svoj) this.odbaci.push(g);
      G.add(x);
      return x;
    };
    const uRezu = (a: number, sir = 0) => {
      if (!rez) return false;
      const b = ((a % TAU) + TAU) % TAU;
      return b > rez[0] - sir && b < rez[1] + sir;
    };

    // Podmetač
    const tamna = t.spratovi[0].boja === "1a1614";
    const Rp = Math.max(...Array.from({ length: 36 }, (_, i) => Rn(0)((i / 36) * TAU))) + 3;
    const ploca = dodaj(new THREE.CylinderGeometry(Rp, Rp, 0.7, 96), this.jednako(tamna ? "plocaT" : "ploca", { color: tamna ? "#16110f" : "#f4efe8", roughness: 0.35, clearcoat: 0.3 }));
    ploca.position.y = -0.36;
    const rub = dodaj(new THREE.TorusGeometry(Rp, 0.2, 10, 120), this.zlato());
    rub.rotation.x = Math.PI / 2;
    rub.position.y = -0.36;
    const sto = dodaj(new THREE.CylinderGeometry(Rp * 1.0, Rp * 0.94, 0.5, 96), this.jednako("sto", { color: "#241a16", roughness: 0.5 }), true, false);
    sto.position.y = -0.98;

    // Spratovi
    const opisi: OpisSprata[] = t.spratovi.map((s, i) => {
      const duga = s.boja === "duga";
      const osn = duga ? DUGA[0] : hex(s.boja), b2 = hex(t.boja2), kora = hex(presekUkusa(s.ukus).kora);
      const bela = osn.clone().lerp(new THREE.Color("#ffffff"), 0.6);
      const c = new THREE.Color();
      return {
        R: Rn(i),
        h: s.visina,
        obrada: s.obrada,
        boja: (a, yy, gore) => {
          const u = a / TAU;
          if (duga) {
            const v = Math.min(0.999, (Y[i] + yy) / visina + 0.05 * (sum(u * 10, yy * 0.6, 10) - 0.5)) * (DUGA.length - 1);
            const k = Math.max(0, Math.floor(v));
            c.copy(DUGA[k]).lerp(DUGA[Math.min(DUGA.length - 1, k + 1)], THREE.MathUtils.smoothstep(v - k, 0.25, 0.75));
          } else c.copy(osn);
          if (s.obrada === "akvarel" && !gore) {
            const m = THREE.MathUtils.smoothstep(sum(u * 7, yy * 0.75 + 2 * sum(u * 4, 9, 4), 7), 0.42, 0.75);
            c.lerp(b2, m * 0.8).lerp(bela, 0.35 * sum(u * 16, yy * 2.4, 16));
          }
          if (s.obrada === "polugola" && !gore) {
            const korak = s.visina / Math.max(3, Math.round(s.visina / 3.1));
            const f = Math.abs(((yy / korak + 0.35) % 1) - 0.5) * 2;
            const m = THREE.MathUtils.smoothstep(sum(u * 46, yy * 3, 46) * 0.55 + sum(u * 12, yy, 12) * 0.35 + (1 - f) * 0.5, 0.72, 0.98);
            c.lerp(kora, m * 0.85);
          }
          return c;
        },
      };
    });
    const krema = this.mat("krema", () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.58, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color("#ffffff"), side: THREE.DoubleSide }));
    opisi.forEach((o, i) => {
      dodaj(geoKrema(o, rez), krema).position.y = Y[i];
      const s = t.spratovi[i];
      if (rez) {
        const tx = slikaPreseka(presekUkusa(s.ukus), s.boja === "duga" ? "f6b3bd" : s.boja, o.R(rez[0]) + 0.7, s.visina, 3 + i);
        const mt = new THREE.MeshStandardMaterial({ map: tx, bumpMap: tx, bumpScale: 1.6, roughness: 0.82, side: THREE.DoubleSide });
        this.odbaci.push(tx, mt);
        dodaj(geoPresek(o, rez[0], false), mt).position.y = Y[i];
        dodaj(geoPresek(o, rez[1], true), mt).position.y = Y[i];
      }
      if (t.preliv) {
        const mp = new THREE.MeshPhysicalMaterial({ color: hex(t.preliv), roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2, side: THREE.DoubleSide });
        this.odbaci.push(mp);
        dodaj(geoPreliv(o, rez, 20 + i), mp).position.y = Y[i];
      }
    });

    // Skupljamo ponovljene ukrase pa ih crtamo jednim pozivom
    const umnozi = (ime: string, g: THREE.BufferGeometry, m: THREE.Material, niz: { m: THREE.Matrix4; c?: THREE.Color }[]) => {
      if (!niz.length) return;
      const x = new THREE.InstancedMesh(g, m, niz.length);
      niz.forEach((e, i) => {
        x.setMatrixAt(i, e.m);
        if (e.c) x.setColorAt(i, e.c);
      });
      x.name = ime;
      x.castShadow = x.receiveShadow = true;
      this.odbaci.push(x);
      G.add(x);
    };
    const gore = new THREE.Vector3(0, 1, 0);
    const matrica = (p: THREE.Vector3, n: THREE.Vector3, vel: number, obrt = rnd() * TAU, osa = gore) =>
      new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(osa, n).multiply(new THREE.Quaternion().setFromAxisAngle(osa, obrt)), new THREE.Vector3(vel, vel, vel));

    const ima = (u: string) => t.ukrasi.includes(u);
    const vrh = broj - 1;
    const natpisGore = !!t.natpis && t.oblik === "srce";
    const uNatpisu = (a: number, sir: number) => !!t.natpis && !natpisGore && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < sir;

    /** Zone gde stoje ukrasi: oko dna, na stepenicama i na vrhu. */
    type Zona = { od: number; do: number; r0: (a: number) => number; r1: (a: number) => number; y: number; nagib: number; spolja: boolean };
    const stepenice: Zona[] = t.spratovi.slice(0, -1).map((s, i) => ({
      od: 0, do: TAU, r0: opisi[i + 1].R, r1: opisi[i].R, y: Y[i] + s.visina, nagib: 0.55, spolja: false,
    }));
    const dno: Zona = { od: 0, do: TAU, r0: opisi[0].R, r1: (a) => opisi[0].R(a) + 2.6, y: 0, nagib: 0.7, spolja: true };
    const zauzeto: Mesto[] = [];
    const slobodno = (p: THREE.Vector3, r: number, stisni: number) => zauzeto.every((z) => z.p.distanceTo(p) > (z.r + r) * stisni);
    /** Ređa kugle zadatih veličina u zonu, u više slojeva. */
    const naredjaj = (z: Zona, velicine: () => number, broj_: number, stisni = 0.86, slojeva = 2): Mesto[] => {
      const out: Mesto[] = [];
      for (let k = 0; k < broj_ * 14 && out.length < broj_; k++) {
        const r = velicine();
        const a = z.od + (z.do - z.od) * rnd();
        if (uRezu(a, r / Math.max(4, z.r1(a)))) continue;
        const r0 = z.r0(a) + r * 0.95, r1 = Math.max(r0, z.r1(a) - (z.spolja ? 0 : r * 0.55));
        const rr = r0 + (r1 - r0) * rnd();
        for (let sl = 0; sl < slojeva; sl++) {
          const p = new THREE.Vector3(rr * Math.sin(a), z.y + r * (0.92 + sl * 1.25), rr * Math.cos(a));
          if (z.spolja && sl && rr > r0 + r * 0.9) break;
          if (sl && !zauzeto.some((q) => p.y - q.p.y > r * 0.4 && q.p.distanceTo(p) < (q.r + r) * 1.05 && Math.hypot(q.p.x - p.x, q.p.z - p.z) < Math.max(q.r, r))) break; // ne sme da lebdi
          if (!slobodno(p, r, stisni)) continue;
          const n = new THREE.Vector3(Math.sin(a) * Math.sin(z.nagib), Math.cos(z.nagib), Math.cos(a) * Math.sin(z.nagib)).normalize();
          const m = { p, n, r, a };
          out.push(m);
          zauzeto.push(m);
          break;
        }
      }
      return out;
    };

    /* Raspored: svaka vrsta ukrasa dobija svoj deo luka, a lukovi se spiralno penju uz tortu. */
    const vrste = (["cvece", "voce", "lopte", "slatkisi"] as Stvar[]).filter(ima);
    const Rv = opisi[vrh].R, yv = Y[vrh] + t.spratovi[vrh].visina + (t.preliv ? 0.2 : 0);
    const srednji = ima("slika") || natpisGore; // sredina vrha je zauzeta
    const figure = ima("meda") || ima("mladenci");
    const zone = (v: Stvar): { z: Zona; gde: "dno" | "step" | "vrh" }[] => {
      const j = vrste.indexOf(v), n = vrste.length;
      const out: { z: Zona; gde: "dno" | "step" | "vrh" }[] = [];
      const deo = (poc: number, sir: number) => ({ od: poc + (sir * j) / n, do: poc + (sir * (j + 0.94)) / n });
      const malo = pr0 < 17;
      out.push({ gde: "dno", z: { ...dno, ...(t.natpis && !natpisGore ? deo(1.15, 2.1) : deo(0.35, 1.9)) } });
      stepenice.forEach((s, i) => out.push({ gde: "step", z: { ...s, ...deo(-2.5 - i * 0.9, i % 2 ? 2.6 : 3.1) } }));
      const uv = srednji ? 0.74 : figure || t.topper ? 0.42 : malo ? 0.1 : 0.22;
      out.push({ gde: "vrh", z: { ...deo(-3.0, srednji ? TAU : 3.4), r0: (a) => Rv(a) * uv - 0.5, r1: (a) => Rv(a) * 0.98, y: yv, nagib: 0.35, spolja: false } });
      return out;
    };
    const obimZone = (z: Zona) => (z.do - z.od) * z.r1((z.od + z.do) / 2);

    const list = this.jednako("list", { color: "#ffffff", vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
    const zelene = ["6f8f4f", "587a41", "86a566"].map(hex);
    const listici: { m: THREE.Matrix4; c?: THREE.Color }[] = [];
    const dodajList = (o: Mesto, vel: number) => {
      const fi = rnd() * TAU;
      const smer = new THREE.Vector3(Math.sin(fi), 0.25, Math.cos(fi)).addScaledVector(new THREE.Vector3(Math.sin(o.a), 0, Math.cos(o.a)), 0.9).normalize();
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(smer, new THREE.Vector3(), gore));
      const p = o.p.clone().addScaledVector(o.n, -o.r * 0.35);
      listici.push({ m: new THREE.Matrix4().compose(p, q, new THREE.Vector3(vel, vel, vel)), c: zelene[Math.floor(rnd() * 3)] });
    };

    if (vrste.includes("cvece")) {
      const ruze: { m: THREE.Matrix4; c?: THREE.Color }[] = [], gips: { m: THREE.Matrix4 }[] = [];
      const b2 = hex(t.boja2), krem = hex("fdf3e2"), svetla = b2.clone().lerp(krem, 0.55);
      const vel = Math.min(2.5, Math.max(1.5, pr0 * 0.085));
      for (const { z, gde } of zone("cvece")) {
        const sirina = z.r1(z.od) - z.r0(z.od);
        const v = gde === "step" ? Math.min(vel, Math.max(1.15, sirina * 0.62)) : gde === "dno" ? vel * 0.8 : vel;
        for (const o of naredjaj(z, () => v * (0.68 + rnd() * 0.42), Math.ceil((obimZone(z) / v) * (gde === "vrh" ? 1.5 : 0.95)), 0.66, 2)) {
          const n = o.n.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5)).normalize();
          ruze.push({ m: matrica(o.p.clone().addScaledVector(o.n, -o.r * 0.7), n, o.r * 1.22), c: [b2, svetla, krem][Math.floor(rnd() * 3)] });
          dodajList(o, o.r * 0.95);
          if (rnd() < 0.7) dodajList(o, o.r * 0.8);
        }
        for (const o of naredjaj(z, () => 0.75, Math.ceil(obimZone(z) / 1.9), 0.5, 2)) gips.push({ m: matrica(o.p.clone().addScaledVector(o.n, -0.9), o.n, 1.15) });
      }
      umnozi("ruze", this.geo("ruza", geoRuza), this.jednako("ruza", { vertexColors: true, color: new THREE.Color(1.12, 1.12, 1.12), roughness: 0.7, envMapIntensity: 1.6, side: THREE.DoubleSide }), ruze);
      umnozi("gips", this.geo("gips", geoGipsofila), this.jednako("gips", { vertexColors: true, roughness: 0.8 }), gips);
    }

    const jagode: { m: THREE.Matrix4 }[] = [], maline: { m: THREE.Matrix4; c: THREE.Color }[] = [], borovnice: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const malinaB = ["d3203a", "bd1730", "dd3550"].map(hex), borB = ["2b3358", "20273f", "39456b"].map(hex);
    const vocka = (o: Mesto) => {
      const n = new THREE.Vector3(rnd() - 0.5, 0.8 + rnd(), rnd() - 0.5).normalize();
      if (o.r > 1.15) {
        const bok = new THREE.Vector3(Math.sin(o.a) * 0.75, rnd() * 0.5 - 0.15, Math.cos(o.a) * 0.75).add(new THREE.Vector3((rnd() - 0.5) * 0.9, 0, (rnd() - 0.5) * 0.9)).normalize();
        jagode.push({ m: matrica(o.p, bok, o.r * 1.05, rnd() * TAU, new THREE.Vector3(0, -1, 0)) });
      } else if (o.r > 0.78) maline.push({ m: matrica(o.p, n, o.r * 1.08), c: malinaB[Math.floor(rnd() * 3)] });
      else borovnice.push({ m: matrica(o.p, n, o.r * 1.05), c: borB[Math.floor(rnd() * 3)] });
    };
    if (vrste.includes("voce"))
      for (const { z, gde } of zone("voce")) {
        const v = () => { const q = rnd(); return q < (gde === "dno" ? 0.22 : 0.3) ? 1.35 + rnd() * 0.3 : q < 0.6 ? 0.85 + rnd() * 0.14 : 0.62 + rnd() * 0.12; };
        naredjaj(z, v, Math.ceil(obimZone(z) * (gde === "vrh" ? 1.9 : 1.35)), 0.82, 3).forEach((o) => {
          vocka(o);
          if (rnd() < 0.09) dodajList(o, 1.4);
        });
      }
    if (ima("vocni-vrh")) {
      // Gusto složeno voće preko celog vrha
      const kor = 1.42;
      const najvise = Rv(0) * 1.5;
      for (let i = -Math.ceil(najvise / kor); i <= najvise / kor; i++)
        for (let j = -Math.ceil(najvise / (kor * 0.87)); j <= najvise / (kor * 0.87); j++) {
          const x = (i + (j & 1) / 2) * kor + (rnd() - 0.5) * 0.3, zz = j * kor * 0.87 + (rnd() - 0.5) * 0.3;
          const a = Math.atan2(x, zz), d = Math.hypot(x, zz);
          if (d > Rv(a) - 1 || uRezu(a, 0.8 / Math.max(1, d)) || (rez && d < 0.9)) continue;
          if (srednji && d < Rv(a) * 0.74) continue;
          if ((t.topper || figure || ima("svecice")) && d < 1) continue;
          const r = rnd() < 0.52 ? 0.86 : 0.72;
          const o = { p: new THREE.Vector3(x, yv + r * 0.8, zz), n: gore, r, a };
          if (!slobodno(o.p, r, 0.7)) continue;
          zauzeto.push(o);
          vocka(o);
        }
    }
    umnozi("jagode", this.geo("jagoda", geoJagoda), this.jednako("jagoda", { vertexColors: true, roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.25, side: THREE.DoubleSide }), jagode);
    umnozi("maline", this.geo("malina", geoMalina), this.jednako("malina", { vertexColors: true, roughness: 0.42, clearcoat: 0.25 }), maline);
    umnozi("borovnice", this.geo("borovnica", geoBorovnica), this.jednako("borovnica", { vertexColors: true, roughness: 0.62, sheen: 0.7, sheenColor: new THREE.Color("#8ea2d8"), sheenRoughness: 0.5 }), borovnice);

    const kugla = this.geo("kugla", () => new THREE.SphereGeometry(1, 32, 24));
    const sjajna = this.jednako("sjajna", { roughness: 0.22, clearcoat: 0.6 });
    const zlatne: { m: THREE.Matrix4 }[] = [], bojene: { m: THREE.Matrix4; c: THREE.Color }[] = [], perlice: { m: THREE.Matrix4 }[] = [], zvezde: { m: THREE.Matrix4 }[] = [];
    if (vrste.includes("lopte")) {
      const zlatna = t.boja2 === "cfa04a";
      const osnovna = t.spratovi[0].boja === "duga" ? DUGA[4] : hex(t.spratovi[0].boja);
      const boje = zlatna ? [osnovna] : [hex(t.boja2), hex("fdf8f0"), osnovna.clone().lerp(hex(t.boja2), 0.5)];
      for (const { z, gde } of zone("lopte")) {
        const naj = gde === "step" ? Math.min(2.1, Math.max(1, (z.r1(z.od) - z.r0(z.od)) * 0.55)) : Math.min(2.6, pr0 * 0.1);
        naredjaj(z, () => naj * (0.36 + rnd() * 0.64), Math.ceil((obimZone(z) / naj) * (gde === "vrh" ? 1.5 : 1.15)), 0.93, 3).forEach((o) => {
          if (rnd() < (zlatna ? 0.5 : 0.12)) zlatne.push({ m: matrica(o.p, gore, o.r) });
          else bojene.push({ m: matrica(o.p, gore, o.r), c: boje[Math.floor(rnd() * boje.length)] });
          if (zlatna && o.r > naj * 0.6 && rnd() < 0.4) {
            const n = new THREE.Vector3(Math.sin(o.a), 0.35, Math.cos(o.a)).normalize();
            zvezde.push({ m: matrica(o.p.clone().addScaledVector(n, o.r * 1.02), n, o.r * 0.7, rnd(), new THREE.Vector3(0, 0, 1)) });
          }
        });
      }
    }
    if (ima("perle")) {
      const dl: { m: THREE.Matrix4 }[] = [];
      opisi.forEach((o, i) => {
        const n = Math.round((TAU * o.R(0) * o.h) / 34);
        for (let k = 0; k < n; k++) {
          const a = rnd() * TAU, yy = 0.8 + rnd() * (o.h - 1.8);
          const vr = rnd(), r = vr < 0.45 ? 0.2 + rnd() * 0.18 : 0.24 + rnd() * 0.16;
          if (uRezu(a, 0.08) || (i === 0 && uNatpisu(a, 0.95))) continue;
          if (t.preliv && yy > o.h * 0.4) continue;
          const nn = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
          const p = nn.clone().multiplyScalar(o.R(a) + 0.12).setY(Y[i] + yy);
          if (!slobodno(p, 0.3, 0.9)) continue;
          if (vr < 0.45) perlice.push({ m: matrica(p, gore, r) });
          else if (vr < 0.68) zlatne.push({ m: matrica(p, gore, r) });
          else dl.push({ m: matrica(p.addScaledVector(nn, 0.06), nn, 0.7 + rnd() * 0.8, rnd() * TAU, new THREE.Vector3(0, 0, 1)) });
        }
      });
      for (const o of naredjaj({ ...dno, od: t.natpis ? 0.9 : 0, do: t.natpis ? TAU - 0.9 : TAU }, () => 0.3 + rnd() * rnd() * 0.75, Math.round(pr0 * 0.9), 1, 1)) (rnd() < 0.55 ? zlatne : perlice).push({ m: matrica(o.p, gore, o.r) });
      const vz: Zona = { od: 0, do: TAU, r0: (a) => Rv(a) * (srednji ? 0.74 : 0.5), r1: (a) => Rv(a) - 0.6, y: yv, nagib: 0, spolja: false };
      for (const o of naredjaj(vz, () => 0.22 + rnd() * rnd() * 0.65, Math.round(Rv(0) * 1.6), 1, 1)) (rnd() < 0.55 ? zlatne : perlice).push({ m: matrica(o.p, gore, o.r) });
      umnozi("listici", this.geo("zlatniList", geoZlatniList), this.mat("zlatnaFolija", () => new THREE.MeshStandardMaterial({ color: "#dfa63c", metalness: 0.7, roughness: 0.3, emissive: "#5a3a08", emissiveIntensity: 0.5, side: THREE.DoubleSide, envMapIntensity: 2.4 })), dl);
    }
    umnozi("bojene", kugla, sjajna, bojene);
    umnozi("zlatne", kugla, this.zlato(), zlatne);
    umnozi("perlice", kugla, this.jednako("perla", { color: "#fbf6ee", roughness: 0.18, clearcoat: 1, iridescence: 0.5 }), perlice);
    umnozi("zvezde", this.geo("zvezda", geoZvezda), this.zlato(), zvezde);

    if (vrste.includes("slatkisi")) {
      const keks: { m: THREE.Matrix4 }[] = [], stang: { m: THREE.Matrix4; c: THREE.Color }[] = [], tart: { m: THREE.Matrix4; c: THREE.Color }[] = [];
      const mlecna = hex("7a4526"), crna = hex("3d2114");
      for (const { z, gde } of zone("slatkisi")) {
        const uz = gde === "step" ? Math.min(1.7, Math.max(0.9, (z.r1(z.od) - z.r0(z.od)) * 0.5)) : 1.75;
        naredjaj(z, () => uz * (0.62 + rnd() * 0.4), Math.ceil((obimZone(z) / uz) * (gde === "vrh" ? 1.05 : 0.65)), 0.8, 2).forEach((o) => {
          const spolja = new THREE.Vector3(Math.sin(o.a), 0.55 + rnd() * 0.5, Math.cos(o.a)).normalize();
          const q = rnd();
          if (q < 0.32) keks.push({ m: matrica(o.p, spolja, o.r * 1.05) });
          else if (q < 0.58 && gde === "vrh") {
            const nn = new THREE.Vector3(rnd() - 0.5, 1.5, rnd() - 0.5).normalize();
            stang.push({ m: matrica(o.p.clone().addScaledVector(nn, -o.r * 0.7), nn, 1.05, rnd() * TAU, new THREE.Vector3(0, 0, 1)), c: rnd() < 0.6 ? mlecna : crna });
          } else tart.push({ m: matrica(o.p, gore, o.r * 0.9), c: [mlecna, crna, hex("c99a62")][Math.floor(rnd() * 3)] });
        });
      }
      const cok = this.jednako("cokolada", { roughness: 0.36, clearcoat: 0.35, clearcoatRoughness: 0.35 });
      umnozi("keks", this.geo("keks", geoKeks), this.jednako("keks", { vertexColors: true, roughness: 0.8 }), keks);
      umnozi("stang", this.geo("stanglica", geoStanglica), cok, stang);
      umnozi("tartufi", kugla, cok, tart);
    }
    umnozi("lisce", this.geo("list", geoList), list, listici);

    if (ima("rozete")) {
      const b = t.spratovi[0].boja === "duga" ? hex("fff8ee") : hex(t.spratovi[vrh].boja).lerp(new THREE.Color("#ffffff"), ["1a1614", "b3141f"].includes(t.spratovi[vrh].boja) ? 0 : 0.18);
      const roz: { m: THREE.Matrix4; c: THREE.Color }[] = [];
      const venac = (R: (a: number) => number, yy: number, vel: number, uz: boolean) => {
        // Jednak razmak po obimu, radi i za srce i za četvrtastu tortu
        let L = 0;
        const S = 720, d = [0], P = (a: number) => new THREE.Vector2(R(a) * Math.sin(a), R(a) * Math.cos(a));
        for (let i = 1; i <= S; i++) d.push((L += P((i / S) * TAU).distanceTo(P(((i - 1) / S) * TAU))));
        const n = Math.round(L / (vel * 1.72));
        for (let k = 0, i = 0; k < n; k++) {
          while (d[i] < (k / n) * L) i++;
          const a = (i / S) * TAU, p = new THREE.Vector3(R(a) * Math.sin(a), yy, R(a) * Math.cos(a));
          if (uRezu(a, vel / R(a)) || !slobodno(p.clone().setY(yy + vel * 0.6), vel, 0.72)) continue;
          roz.push({ m: matrica(p, gore, vel * (uz ? 1 : 0.92)), c: b });
        }
      };
      const vel = Math.min(1.5, Math.max(0.95, Rv(0) * 0.125));
      venac((a) => Rv(a) - vel * 0.98, yv - 0.05, vel, true);
      venac((a) => opisi[0].R(a) + vel * 0.55, 0, vel, false);
      stepenice.forEach((z) => {
        if (z.r1(0) - z.r0(0) > 1.6) venac((a) => z.r0(a) + vel * 0.72, z.y, Math.min(vel, (z.r1(0) - z.r0(0)) * 0.42), false);
      });
      umnozi("rozete", this.geo("rozeta", geoRozeta), this.jednako("rozeta", { roughness: 0.55, sheen: 0.3, sheenRoughness: 0.5 }), roz);
    }

    if (ima("leptiri")) this.leptiri(G, t, opisi, Y, yv, uRezu, uNatpisu);
    if (ima("slika")) {
      const tx = slikaJestiva(this.slika, this.font);
      const N = 96, poz = [0, 0, 0], uv = [0.5, 0.5], idx: number[] = [];
      let naj = 0;
      for (let i = 0; i <= N; i++) naj = Math.max(naj, Rv((i / N) * TAU) * 0.7);
      for (let i = 0; i <= N; i++) {
        const a = (rez ? rez[1] : 0) + ((rez ? TAU - rez[1] + rez[0] : TAU) * i) / N, q = Rv(a) * 0.7, x = q * Math.sin(a), z = q * Math.cos(a);
        poz.push(x, 0, z);
        uv.push(0.5 + x / naj / 2, 0.5 - z / naj / 2);
        if (i) idx.push(0, i, i + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(poz, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const mt = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1 });
      this.odbaci.push(tx, mt);
      dodaj(g, mt, true, false).position.y = yv + 0.16;
    }

    // Figurice, svećice i toper dele vrh
    const naVrhu = (g: THREE.BufferGeometry, m: THREE.Material, x: number, z: number, vel: number, yaw = 0, yy = yv) => {
      const q = dodaj(g, m, false);
      q.position.set(x, yy, z);
      q.scale.setScalar(vel);
      q.rotation.y = yaw;
      return q;
    };
    const figura = this.jednako("figura", { vertexColors: true, roughness: 0.55, clearcoat: 0.15, side: THREE.DoubleSide });
    const Rf = Rv(0), nazad = srednji ? -Rv(Math.PI) * 0.8 : 0;
    if (ima("mladenci")) naVrhu(this.geo("mladenci", geoMladenci), figura, srednji ? 0 : -0.1 * Rf, nazad, Math.min(3, Rf * 0.32 + 0.6), 0.1);
    if (ima("meda")) {
      const g = this.geo("meda" + t.boja2, () => geoMeda(hex(t.boja2)));
      const v = Math.min(3.2, Rf * 0.34 + 0.5);
      naVrhu(g, figura, ima("mladenci") ? Rf * 0.5 : 0.05 * Rf, nazad + (srednji ? 0 : Rf * 0.18), v, 0.1);
      const a = t.natpis ? -1.15 : -0.5, r = opisi[0].R(a) + 2;
      naVrhu(g, figura, r * Math.sin(a), r * Math.cos(a), v * 0.78, a, 0);
    }
    if (ima("svecice")) {
      const plamen = this.mat("plamen", () => new THREE.MeshBasicMaterial({ color: "#ffcf73", toneMapped: false }));
      const st = this.geo("sveca", () => new THREE.CylinderGeometry(0.13, 0.17, 1, 12).translate(0, 0.5, 0));
      for (let i = 0; i < 5; i++) {
        const a = 2.15 + i * 0.32 + (rez ? 0.25 : 0), r = Rv(a) * (srednji ? 0.84 : 0.42 + (i % 2) * 0.12), h = 7.2 + (i % 3) * 0.9;
        const s = naVrhu(st, this.zlato(), r * Math.sin(a), r * Math.cos(a), 1);
        s.scale.set(1, h, 1);
        const p = naVrhu(kugla, plamen, r * Math.sin(a), r * Math.cos(a), 1, 0, yv + h + 0.5);
        p.scale.set(0.16, 0.46, 0.16);
        p.castShadow = false;
      }
    }
    if (t.topper) this.toper(G, t.topper, yv, -Rv(Math.PI) * (srednji ? 0.86 : figure ? 0.42 : 0.12), Rf, vrste.length ? Rf * 0.32 : 0);
    if (t.natpis) this.natpis(G, t, opisi, natpisGore, yv);

    // Kadar po stvarnim granicama
    if (!rez) {
      const b = new THREE.Box3().setFromObject(G);
      this.kadar = { visina: b.max.y + 1.2, polu: Rp + 0.4 };
    } else if (!this.cela) this.kadar = { visina: new THREE.Box3().setFromObject(G).max.y + 1.2, polu: Rp + 0.4 };
    return G;
  }

  private slova(tekst: string, redova: number, odnos: number) {
    const x = slikaTeksta(tekst, this.font, redova, odnos);
    // Slova se crtaju kao više tankih slojeva, pa imaju debljinu.
    const m = new THREE.MeshStandardMaterial({ map: x.tekstura, color: "#d99a2b", metalness: 0.6, roughness: 0.3, envMapIntensity: 2, emissive: "#5a3500", emissiveIntensity: 0.55, alphaTest: 0.5, side: THREE.DoubleSide });
    const s = new THREE.MeshStandardMaterial({ map: x.tekstura, color: "#b57a22", metalness: 0.6, roughness: 0.4, envMapIntensity: 1.4, alphaTest: 0.5, side: THREE.DoubleSide });
    this.odbaci.push(x.tekstura, m, s);
    return { ...x, prednji: m, bocni: s };
  }

  private natpis(G: THREE.Group, t: Torta, o: OpisSprata[], gore: boolean, yv: number) {
    if (gore) {
      const R = o[o.length - 1].R(Math.PI / 2);
      const s = this.slova(t.natpis, 3, 1.7);
      const w = Math.min(R * 1.45, R * 1.05 * s.odnos), g = new THREE.PlaneGeometry(w, w / s.odnos);
      this.odbaci.push(g);
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(g, i === 5 ? s.prednji : s.bocni);
        m.rotation.x = -Math.PI / 2;
        m.position.set(0, yv + 0.12 + i * 0.05, -R * 0.12);
        m.receiveShadow = true;
        G.add(m);
      }
      return;
    }
    const d = o[0], R0 = d.R(0);
    const maxS = t.oblik === "cetvrtasta" ? R0 * 1.6 : R0 * 1.5, maxV = d.h * (t.preliv ? 0.56 : 0.72);
    const s = this.slova(t.natpis, 3, maxS / maxV);
    const w = Math.min(maxS, maxV * s.odnos), h = w / s.odnos;
    const y = t.preliv ? d.h * 0.4 : d.h * 0.52;
    const reljef = d.obrada === "talasi" ? 0.62 : d.obrada === "rusticna" || d.obrada === "cesljana" ? 0.24 : 0.08;
    for (let i = 0; i < 6; i++) {
      const g = geoNatpis(d.R, 0, w, h, Math.max(h / 2, y), reljef + (t.preliv ? 0.3 : 0) + i * 0.05);
      this.odbaci.push(g);
      const m = new THREE.Mesh(g, i === 5 ? s.prednji : s.bocni);
      m.castShadow = i === 5;
      m.receiveShadow = true;
      G.add(m);
    }
  }

  private toper(G: THREE.Group, tekst: string, yv: number, z: number, R: number, x0: number) {
    const kratko = tekst.length <= 3;
    const s = this.slova(tekst, 3, kratko ? 1 : 1.35);
    const T = new THREE.Group();
    const vel = Math.min(5.2, Math.max(3, R * 0.52));
    const dodaj = (g: THREE.BufferGeometry, x = 0, y = 0) => {
      this.odbaci.push(g);
      const m = new THREE.Mesh(g, this.zlato());
      m.position.set(x, y, 0);
      m.castShadow = true;
      T.add(m);
    };
    const c = kratko ? 1.4 + vel : 3.3 + vel;
    if (!kratko) {
      dodaj(new THREE.TorusGeometry(vel, 0.14, 12, 90), 0, c);
      dodaj(new THREE.TorusGeometry(vel * 0.94, 0.06, 10, 90), 0, c);
    }
    for (const x of kratko && tekst.length > 1 ? [-vel * 0.4, vel * 0.4] : [0]) dodaj(new THREE.CylinderGeometry(0.11, 0.11, kratko ? vel + 1 : 3.8, 10), x, kratko ? vel / 2 : 1.5);
    // Tekst staje u krug: dijagonala okvira = prečnik
    const sir = kratko ? vel * 1.9 * Math.min(1.2, s.odnos) : (vel * 1.98 * s.odnos) / Math.hypot(1, s.odnos);
    const g = new THREE.PlaneGeometry(sir, sir / s.odnos);
    this.odbaci.push(g);
    const n = kratko ? 12 : 5;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(g, i === 0 || i === n - 1 ? s.prednji : s.bocni);
      m.position.set(0, c, (i - (n - 1) / 2) * 0.05);
      m.castShadow = i === 0;
      T.add(m);
    }
    T.position.set(x0, yv, z);
    G.add(T);
  }

  private leptiri(G: THREE.Group, t: Torta, o: OpisSprata[], Y: number[], yv: number, uRezu: (a: number, s?: number) => boolean, uNatpisu: (a: number, s: number) => boolean) {
    const tx = slikaLeptira(t.boja2);
    const m = new THREE.MeshPhysicalMaterial({ map: tx, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.35, iridescence: 0.6 });
    const g = new THREE.PlaneGeometry(1, 1.25).translate(0.5, 0, 0);
    const telo = new THREE.CapsuleGeometry(0.05, 0.7, 4, 8);
    this.odbaci.push(tx, m, g, telo);
    const leptir = (p: THREE.Vector3, n: THREE.Vector3, vel: number, obrt: number, sklop: number) => {
      const L = new THREE.Group();
      for (const s of [1, -1]) {
        const k = new THREE.Mesh(g, m);
        k.scale.x = s;
        k.rotation.y = -s * sklop;
        k.castShadow = true;
        L.add(k);
      }
      L.add(new THREE.Mesh(telo, this.zlato()));
      L.scale.setScalar(vel);
      L.position.copy(p);
      L.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), obrt));
      G.add(L);
    };
    const rnd = slucajni(31);
    o.forEach((s, i) => {
      const n = i === 0 ? 7 : 4;
      for (let k = 0; k < n; k++) {
        const a = -2.6 + (k / n) * TAU + i * 0.5 + rnd() * 0.3, yy = s.h * (0.25 + 0.5 * ((k * 0.618 + i * 0.3) % 1));
        const vel = 2.1 + rnd() * 0.9;
        if (uRezu(a, 0.25) || (i === 0 && uNatpisu(a, 1.05))) continue;
        const nn = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
        leptir(nn.clone().multiplyScalar(s.R(a) + 0.35).setY(Y[i] + yy), nn, vel, (rnd() - 0.5) * 1.3, 0.55);
      }
    });
    const R = o[o.length - 1].R(0);
    for (const [a, r] of [[-1.1, 0.75], [2.6, 0.6]]) {
      if (uRezu(a, 0.2)) continue;
      leptir(new THREE.Vector3(R * r * Math.sin(a), yv + 1.7, R * r * Math.cos(a)), new THREE.Vector3(Math.sin(a), 0.5, Math.cos(a)).normalize(), 2.4, 0.3, 0.7);
    }
  }
}
