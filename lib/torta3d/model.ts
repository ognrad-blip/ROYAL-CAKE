import cfg3 from "@/config/torta3d.json";
import cfg from "@/config/torte.json";
import ponuda from "@/content/ponuda.json";

// Opis torte koji 3D prikaz crta. Isti opis koriste konfigurator, alat za Dušanku i link u upitu.
export type Oblik = "okrugla" | "cetvrtasta" | "srce";
export type Obrada = "glatka" | "rusticna" | "cesljana" | "talasi" | "polugola" | "akvarel";
export type Sprat = { precnik: number; visina: number; boja: string; obrada: Obrada; ukus?: string };
export type Torta = {
  oblik: Oblik;
  spratovi: Sprat[]; // od donjeg ka gornjem
  boja2: string; // boja ukrasa
  preliv?: string;
  ukrasi: string[];
  natpis: string;
  topper: string;
};

export const MAX_SPRATOVA = 5;
export const GRANICE = { precnik: [8, 70], visina: [4, 25] } as const;
export const UKUSI = ponuda.stavke.filter((s) => s.grupa === cfg.ukusiIzPonude);
export const OBLICI = cfg3.oblici as { id: Oblik; naziv: string }[];
export const OBRADE = cfg3.obrade as { id: Obrada; naziv: string }[];
export const BOJE = cfg3.boje as Record<string, string>;

type Preset = { boja: string; boja2: string; obrada: string; preliv?: string; oblik?: string; ukrasi: string[] };
export const STILOVI = cfg3.stilovi as Record<string, Preset>;
type Presek = { kora: string; filovi: string[]; komadi?: string[] };
const PRESECI = cfg3.presek as Record<string, Presek>;
export const presekUkusa = (id?: string): Presek => PRESECI[id ?? ""] ?? { kora: "e6c288", filovi: ["fbf3e0"] };

/** Poluprečnik oblika širine 1 u pravcu ugla t (0 = ka gledaocu). */
const TABELA: Partial<Record<Oblik, Float32Array>> = {};
const N = 720;
function tabela(o: Oblik) {
  const gotova = TABELA[o];
  if (gotova) return gotova;
  let r = new Float32Array(N);
  if (o === "cetvrtasta") {
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const n = 9;
      r[i] = 0.5 / Math.pow(Math.pow(Math.abs(Math.cos(a)), n) + Math.pow(Math.abs(Math.sin(a)), n), 1 / n);
    }
  } else if (o === "srce") {
    // Klasična kriva srca, vrh okrenut ka gledaocu.
    const tacke: [number, number][] = [];
    for (let i = 0; i < 4000; i++) {
      const t = (i / 4000) * Math.PI * 2;
      const x = 16 * Math.sin(t) ** 3;
      const z = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) - 1;
      let a = Math.atan2(x, z);
      if (a < 0) a += Math.PI * 2;
      tacke.push([a, Math.hypot(x, z) / 32]);
    }
    tacke.sort((p, q) => p[0] - q[0]);
    let j = 0;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      while (j < tacke.length - 1 && tacke[j + 1][0] < a) j++;
      r[i] = tacke[j][1];
    }
    for (let k = 0; k < 40; k++) {
      const s = r.slice();
      for (let i = 0; i < N; i++) s[i] = (r[(i + N - 1) % N] + 2 * r[i] + r[(i + 1) % N]) / 4;
      r = s;
    }
  } else r.fill(0.5);
  TABELA[o] = r;
  return r;
}
export function poluprecnik(o: Oblik, ugao: number) {
  const t = tabela(o);
  const f = (((ugao / (Math.PI * 2)) % 1) + 1) % 1 * N;
  const i = Math.floor(f) % N;
  return t[i] + (t[(i + 1) % N] - t[i]) * (f - Math.floor(f));
}
/** Površina oblika širine 1. */
const povrsina = (o: Oblik) => tabela(o).reduce((s, r) => s + 0.5 * r * r * ((Math.PI * 2) / N), 0);

const gustina = cfg3.mere.gustinaKgPoLitru;
export const kgSprata = (o: Oblik, s: Pick<Sprat, "precnik" | "visina">) =>
  (povrsina(o) * s.precnik ** 2 * s.visina * gustina) / 1000;
export const kgTorte = (t: Torta) => t.spratovi.reduce((a, s) => a + kgSprata(t.oblik, s), 0);
export function precnikZaKg(o: Oblik, kg: number, visina: number) {
  return Math.sqrt((kg * 1000) / (povrsina(o) * visina * gustina));
}

export type IzborZaPrikaz = {
  prilika?: string;
  kg: number;
  udeli: number[];
  ukusi: (string | undefined)[];
  oblik?: string;
  stil?: string;
  boje: string[];
  detalji: string[];
  natpis: string;
  topper: string;
};

/** Izbor iz konfiguratora -> torta za 3D prikaz. */
export function tortaIzIzbora(z: IzborZaPrikaz): Torta {
  const p: Preset = (z.stil && STILOVI[z.stil]) || (cfg3.podrazumevano as Preset);
  const oblik = (z.oblik ?? p.oblik ?? "okrugla") as Oblik;
  const boja = BOJE[z.boje[0]] ?? p.boja;
  const boja2 = BOJE[z.boje[1]] ?? (cfg3.bojeUkrasa as Record<string, string>)[z.boje[0]] ?? p.boja2;
  const ukrasi = new Set(p.ukrasi);
  if (z.detalji.length && !z.stil) ukrasi.delete("rozete");
  if (z.detalji.includes("cvece")) ukrasi.add("cvece");
  if (z.detalji.includes("zlatni-detalji")) ukrasi.add("perle");
  if (z.detalji.includes("jestiva-slika")) ukrasi.add("slika");
  if (z.detalji.includes("figurice")) ukrasi.add(z.prilika === "vencanje" ? "mladenci" : "meda");
  const tekst = (cfg3.tekstTopera as Record<string, string>)[z.prilika ?? ""] ?? "Srećno";
  return {
    oblik,
    boja2: boja2 === "duga" ? "f2b8c4" : boja2,
    preliv: p.preliv,
    ukrasi: [...ukrasi],
    natpis: z.detalji.includes("natpis") ? z.natpis.trim() || "Vaš natpis" : "",
    topper: z.detalji.includes("topper") ? z.topper.trim() || tekst : "",
    spratovi: z.udeli.map((u, i) => {
      const visina = cfg3.mere.visinaSprataCm[i];
      return {
        visina,
        precnik: Math.round(precnikZaKg(oblik, z.kg * u, visina)),
        boja,
        obrada: p.obrada as Obrada,
        ukus: z.ukusi[i] ?? z.ukusi[0],
      };
    }),
  };
}

/* ---- Torta u linku. Bez * _ ~ jer ih WhatsApp i Viber tumače kao podebljano/kurziv. ---- */
export function uKod(t: Torta) {
  const s = t.spratovi.map((x) => [Math.round(x.precnik), Math.round(x.visina), x.boja, x.obrada, x.ukus ?? ""].join(".")).join(" ");
  const p = new URLSearchParams({ o: t.oblik, s, b: t.boja2 });
  if (t.preliv) p.set("p", t.preliv);
  if (t.ukrasi.length) p.set("u", t.ukrasi.join(" "));
  if (t.natpis) p.set("n", t.natpis);
  if (t.topper) p.set("t", t.topper);
  return p.toString().replace(/\+/g, "%20"); // server i pregledač različito čitaju "+"
}
const hex = (v: string | null | undefined, inace: string) => (v && /^([0-9a-f]{6}|duga)$/i.test(v) ? v : inace);
const uGranicama = (v: string, [a, b]: readonly [number, number], inace: number) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : inace;
};
/** Čita tortu iz linka; sve nepoznato zamenjuje podrazumevanim vrednostima. */
export function izKoda(p: URLSearchParams): Torta | null {
  const s = p.get("s");
  if (!s) return null;
  const d = cfg3.podrazumevano;
  return {
    oblik: OBLICI.find((o) => o.id === p.get("o"))?.id ?? "okrugla",
    boja2: hex(p.get("b"), d.boja2).replace("duga", d.boja2),
    preliv: p.get("p") ? hex(p.get("p"), "3a1d10").replace("duga", "3a1d10") : undefined,
    ukrasi: (p.get("u") ?? "").split(" ").filter((u) => cfg3.ukrasi.some((x) => x.id === u)),
    natpis: (p.get("n") ?? "").slice(0, 80),
    topper: (p.get("t") ?? "").slice(0, 40),
    spratovi: s
      .split(" ")
      .slice(0, MAX_SPRATOVA)
      .map((x) => {
        const [pr, v, b, ob, uk] = x.split(".");
        return {
          precnik: uGranicama(pr, GRANICE.precnik, 24),
          visina: uGranicama(v, GRANICE.visina, 10),
          boja: hex(b, d.boja),
          obrada: OBRADE.find((o) => o.id === ob)?.id ?? "glatka",
          ukus: UKUSI.find((u) => u.id === uk)?.id,
        };
      }),
  };
}
