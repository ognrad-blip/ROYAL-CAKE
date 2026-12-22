"use client";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useSearchParams } from "next/navigation";
import cfg from "@/config/torte.json";
import cfg3 from "@/config/torta3d.json";
import galerija from "@/content/galerija.json";
import { din } from "@/lib/format";
import type { Torta3DRef } from "@/components/torta3d/Torta3D";
import {
  BOJE, GRANICE, MAX_SPRATOVA, OBLICI, OBRADE, STILOVI, UKUSI, izKoda, kgSprata, kgTorte, tortaIzIzbora, uKod, type Obrada, type Sprat, type Torta,
} from "@/lib/torta3d/model";
import { opisMera } from "@/lib/torta3d/opis";

const Torta3D = dynamic(() => import("@/components/torta3d/Torta3D"), { ssr: false });

type Sacuvana = { ime: string; kod: string; napomena: string; kad: string };
const KLJUC = "royal-cake-torte";
const broj = (n: number, d = 1) => n.toLocaleString("sr-RS", { maximumFractionDigits: d });
const cenaUkusa = (id?: string) => UKUSI.find((u) => u.id === id)?.cena;
const nazivUkusa = (id?: string) => UKUSI.find((u) => u.id === id)?.naziv ?? "nije izabran";
const kanali = (h: string) => [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16));
/** Ime boje; za nijanse van palete najbliže ime, da radni list bude čitljiv. */
function nazivBoje(h: string) {
  if (h === "cfa04a") return "Zlatna";
  const tacna = Object.entries(BOJE).find(([, v]) => v === h);
  if (tacna) return tacna[0] === "Crna i zlatna" ? "Crna" : tacna[0];
  const a = kanali(h);
  const razlika = (v: string) => kanali(v).reduce((z, k, j) => z + (k - a[j]) ** 2, 0);
  const [ime] = Object.entries(BOJE).filter(([, v]) => v !== "duga").sort((p, q) => razlika(p[1]) - razlika(q[1]))[0];
  return `${ime === "Crna i zlatna" ? "Crna" : ime} (nijansa #${h})`;
}
const nazivSprata = (i: number, n: number) => (n === 1 ? "Torta" : i === 0 ? "1. sprat (donji)" : i === n - 1 ? `${i + 1}. sprat (gornji)` : `${i + 1}. sprat`);

const pocetna = () => tortaIzIzbora({ kg: 3, udeli: [1], ukusi: [], boje: [], detalji: [], natpis: "", topper: "" });

function ucitajSacuvane(): Sacuvana[] {
  try {
    const l = JSON.parse(localStorage.getItem(KLJUC) ?? "[]");
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
}

export function Projektant() {
  const params = useSearchParams();
  const [t, setT] = useState<Torta>(() => izKoda(new URLSearchParams(params.toString())) ?? pocetna());
  const [izabran, setIzabran] = useState(0);
  const [napomena, setNapomena] = useState("");
  const [ime, setIme] = useState("");
  const [slika, setSlika] = useState<string>();
  const [sacuvane, setSacuvane] = useState<Sacuvana[]>([]);
  const [poruka, setPoruka] = useState("");
  const [list, setList] = useState<{ cela: string; presek: string; odozgo: string } | null>(null);
  const prikaz = useRef<Torta3DRef>(null);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage postoji tek u pregledaču
  useEffect(() => setSacuvane(ucitajSacuvane()), []);
  useEffect(() => () => { if (slika) URL.revokeObjectURL(slika); }, [slika]);

  const n = t.spratovi.length, i = Math.min(izabran, n - 1), s = t.spratovi[i];
  const set = (p: Partial<Torta>) => setT((x) => ({ ...x, ...p }));
  const setSprat = (p: Partial<Sprat>) => setT((x) => ({ ...x, spratovi: x.spratovi.map((q, k) => (k === i ? { ...q, ...p } : q)) }));
  const naSve = (p: Partial<Sprat>) => setT((x) => ({ ...x, spratovi: x.spratovi.map((q) => ({ ...q, ...p })) }));
  const ukras = (id: string) => set({ ukrasi: t.ukrasi.includes(id) ? t.ukrasi.filter((u) => u !== id) : [...t.ukrasi, id] });

  function brojSpratova(k: number) {
    setT((x) => {
      const sp = x.spratovi.slice(0, k);
      while (sp.length < k) {
        const d = sp[sp.length - 1];
        sp.push({ ...d, precnik: Math.max(GRANICE.precnik[0], Math.round(d.precnik * 0.74)) });
      }
      return { ...x, spratovi: sp };
    });
    setIzabran((x) => Math.min(x, k - 1));
  }
  function stil(id: string) {
    const p = STILOVI[id];
    setT((x) => ({
      ...x,
      oblik: (p.oblik ?? "okrugla") as Torta["oblik"],
      boja2: p.boja2,
      preliv: p.preliv,
      ukrasi: p.ukrasi,
      spratovi: x.spratovi.map((q) => ({ ...q, boja: p.boja, obrada: p.obrada as Obrada })),
    }));
  }

  const kg = kgTorte(t);
  const osoba = Math.floor(kg / cfg.kgPoOsobi.vrednost);
  const cene = t.spratovi.map((q) => { const c = cenaUkusa(q.ukus); return c ? c * kgSprata(t.oblik, q) : null; });
  const cena = cene.every((c) => c !== null) ? cene.reduce<number>((a, c) => a + c!, 0) : null;
  const siri = t.spratovi.findIndex((q, k) => k > 0 && q.precnik > t.spratovi[k - 1].precnik - 2);

  const upisi = (l: Sacuvana[]) => {
    try {
      localStorage.setItem(KLJUC, JSON.stringify(l));
      setSacuvane(l);
      return true;
    } catch {
      return false;
    }
  };
  const javi = (p: string) => {
    setPoruka(p);
    setTimeout(() => setPoruka(""), 3500);
  };
  function sacuvaj() {
    const naziv = ime.trim() || `Torta ${new Date().toLocaleDateString("sr-RS")}`;
    const nova = { ime: naziv, kod: uKod(t), napomena, kad: new Date().toISOString() };
    javi(upisi([nova, ...sacuvane.filter((x) => x.ime !== naziv)]) ? `Sačuvano na ovom uređaju: ${naziv}` : "Čuvanje nije uspelo na ovom uređaju");
  }
  async function link() {
    const u = `${window.location.origin}/alat?${uKod(t)}`;
    try {
      await navigator.clipboard.writeText(u);
      javi("Link je kopiran");
    } catch {
      window.history.replaceState(null, "", u);
      javi("Link je u adresi pregledača, kopirajte ga odatle");
    }
  }
  async function stampaj() {
    const f = prikaz.current?.fotografija;
    if (!f) return;
    const slike = {
      cela: f({ presek: false, w: 900, h: 1000 }),
      presek: f({ presek: true, w: 900, h: 1000 }),
      odozgo: f({ presek: false, w: 900, h: 700, pitch: 1.3 }),
    };
    flushSync(() => setList(slike));
    await Promise.all([...document.querySelectorAll<HTMLImageElement>("#radni-list img")].map((x) => x.decode().catch(() => {})));
    window.print();
  }

  return (
    <>
      <div className="bez-stampe mx-auto max-w-2xl px-4 pb-20 pt-8 md:pt-12 lg:grid lg:max-w-6xl lg:grid-cols-[1fr_1.05fr] lg:gap-x-10">
        <div className="lg:col-span-2">
          <p className="text-[11px] uppercase tracking-[0.45em] text-gold-light">Alat za poslastičarnicu</p>
          <h1 className="mt-3 font-serif text-[2.6rem] font-medium leading-none md:text-5xl">Projektovanje <em className="gold-text font-semibold">torte</em></h1>
          <p className="mb-7 mt-3 max-w-xl text-sm text-cocoa-soft">Složite tortu, pogledajte je sa svih strana i u preseku, pa odštampajte radni list pre izrade.</p>
        </div>

        <div className="sticky top-[101px] z-20 mb-7 md:top-[76px] lg:top-24 lg:self-start">
          <Torta3D ref={prikaz} torta={t} slika={slika} opis={opisMera(t)} className="h-[34svh] min-h-56 shadow-xl shadow-night lg:h-[min(58svh,560px)]" />
          <div className="mt-3 hidden grid-cols-3 gap-3 lg:grid"><Zbir kg={kg} osoba={osoba} cena={cena} /></div>
        </div>

        <div className="min-w-0">
          <div className="mb-8 grid grid-cols-3 gap-3 lg:hidden"><Zbir kg={kg} osoba={osoba} cena={cena} /></div>

          <Deo naslov="Kreni od stila">
            <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:px-0">
              {Object.keys(STILOVI).map((id) => {
                const g = galerija.slike.find((x) => x.id === id)!;
                return (
                  <button key={id} onClick={() => stil(id)} title={g.naslov} className="relative h-28 w-20 shrink-0 overflow-hidden rounded-xl border border-line hover:border-gold">
                    <Image src={g.src} alt={g.naslov} fill sizes="80px" className="object-cover" />
                  </button>
                );
              })}
            </div>
          </Deo>

          <Deo naslov="Oblik i spratovi">
            <div className="flex flex-wrap gap-2">
              {OBLICI.map((o) => <Pill key={o.id} active={t.oblik === o.id} onClick={() => set({ oblik: o.id })}>{o.naziv}</Pill>)}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {Array.from({ length: MAX_SPRATOVA }, (_, k) => (
                <Pill key={k} active={n === k + 1} onClick={() => brojSpratova(k + 1)}>{k + 1} {k === 0 ? "sprat" : k < 4 ? "sprata" : "spratova"}</Pill>
              ))}
            </div>
          </Deo>

          <Deo naslov={n > 1 ? "Podešavanje sprata" : "Mere, ukus i krema"}>
            {n > 1 && (
              <div className="mb-4 flex flex-wrap gap-2">
                {t.spratovi.map((_, k) => <Pill key={k} active={i === k} onClick={() => setIzabran(k)}>{nazivSprata(k, n)}</Pill>)}
              </div>
            )}
            <div className="rounded-2xl border border-line bg-ivory p-5">
              <Klizac naziv={t.oblik === "okrugla" ? "Prečnik" : "Širina"} v={s.precnik} g={GRANICE.precnik} onChange={(precnik) => setSprat({ precnik })} />
              <Klizac naziv="Visina" v={s.visina} g={GRANICE.visina} onChange={(visina) => setSprat({ visina })} />
              <p className="mt-3 text-sm text-gold-light">Oko {broj(kgSprata(t.oblik, s))} kg, {Math.floor(kgSprata(t.oblik, s) / cfg.kgPoOsobi.vrednost)} parčadi</p>
              <label className="mt-4 block text-sm font-medium">
                Ukus
                <select value={s.ukus ?? ""} onChange={(e) => setSprat({ ukus: e.target.value || undefined })} className="mt-2 w-full rounded-xl border border-line bg-night px-4 py-3 font-normal">
                  <option value="">Nije izabran</option>
                  {UKUSI.map((u) => <option key={u.id} value={u.id}>{u.naziv} ({din(u.cena)}/kg)</option>)}
                </select>
              </label>
              <p className="mb-2 mt-5 text-sm font-medium">Boja kreme</p>
              <Boje v={s.boja} duga onChange={(boja) => setSprat({ boja })} />
              <p className="mb-2 mt-5 text-sm font-medium">Obrada kreme</p>
              <div className="flex flex-wrap gap-2">
                {OBRADE.map((o) => <Pill key={o.id} active={s.obrada === o.id} onClick={() => setSprat({ obrada: o.id })}>{o.naziv}</Pill>)}
              </div>
              {n > 1 && (
                <button onClick={() => naSve({ boja: s.boja, obrada: s.obrada, ukus: s.ukus })} className="mt-4 text-sm text-cocoa-soft underline">
                  Isti ukus, boja i obrada na svim spratovima
                </button>
              )}
            </div>
            {siri > 0 && (
              <p className="mt-3 rounded-xl bg-blush px-4 py-3 text-sm">
                {siri + 1}. sprat je skoro iste širine ili širi od sprata ispod. Ostavite bar 2 cm razlike.
              </p>
            )}
          </Deo>

          <Deo naslov="Ukrasi">
            <div className="flex flex-wrap gap-2">
              {cfg3.ukrasi.map((u) => <Pill key={u.id} active={t.ukrasi.includes(u.id)} onClick={() => ukras(u.id)}>{u.naziv}</Pill>)}
              <Pill active={!!t.preliv} onClick={() => set({ preliv: t.preliv ? undefined : "3a1d10" })}>Preliv</Pill>
            </div>
            {t.ukrasi.includes("slika") && (
              <label className="mt-4 flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-gold/60 bg-ivory px-4 py-3 text-sm">
                {slika ? "Promeni fotografiju za jestivu sliku" : "Dodaj fotografiju za jestivu sliku"}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setSlika(URL.createObjectURL(f)); e.target.value = ""; }} />
              </label>
            )}
            <p className="mb-2 mt-5 text-sm font-medium">Boja ukrasa (cveće, lopte, leptiri)</p>
            <Boje v={t.boja2} zlatna onChange={(boja2) => set({ boja2 })} />
            {t.preliv && (
              <>
                <p className="mb-2 mt-5 text-sm font-medium">Boja preliva</p>
                <Boje v={t.preliv} onChange={(preliv) => set({ preliv })} />
              </>
            )}
          </Deo>

          <Deo naslov="Natpisi">
            <div className="grid gap-3">
              <input aria-label="Natpis na torti" placeholder="Natpis na torti" maxLength={80} value={t.natpis} onChange={(e) => set({ natpis: e.target.value })} className="rounded-xl border border-line bg-ivory px-4 py-3" />
              <input aria-label="Tekst na toperu" placeholder="Tekst na toperu, npr. 18" maxLength={40} value={t.topper} onChange={(e) => set({ topper: e.target.value })} className="rounded-xl border border-line bg-ivory px-4 py-3" />
            </div>
          </Deo>

          <Deo naslov="Radni list">
            <div className="grid gap-3">
              <input aria-label="Naziv torte" placeholder="Naziv, npr. Svadba Petrović 14. mart" maxLength={60} value={ime} onChange={(e) => setIme(e.target.value)} className="rounded-xl border border-line bg-ivory px-4 py-3" />
              <textarea aria-label="Napomena za izradu" placeholder="Napomena za izradu" rows={3} value={napomena} onChange={(e) => setNapomena(e.target.value)} className="rounded-xl border border-line bg-ivory px-4 py-3" />
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              <button onClick={stampaj} className="btn-gold rounded-full px-7 py-3 text-sm font-medium">Odštampaj radni list</button>
              <button onClick={sacuvaj} className="rounded-full border border-gold px-6 py-3 text-sm text-gold-light">Sačuvaj</button>
              <button onClick={link} className="rounded-full border border-gold px-6 py-3 text-sm text-gold-light">Kopiraj link</button>
            </div>
            <p role="status" className="mt-3 min-h-5 text-sm text-gold-light">{poruka}</p>
            {sacuvane.length > 0 && (
              <ul className="mt-2 divide-y divide-line rounded-2xl border border-line bg-ivory">
                {sacuvane.map((x) => (
                  <li key={x.ime} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <button
                      onClick={() => {
                        const nova = izKoda(new URLSearchParams(x.kod));
                        if (nova) setT(nova);
                        setIme(x.ime);
                        setNapomena(x.napomena);
                        setIzabran(0);
                      }}
                      className="flex-1 text-left hover:text-gold-light"
                    >
                      {x.ime}
                    </button>
                    <button onClick={() => upisi(sacuvane.filter((q) => q !== x))} aria-label={`Obriši ${x.ime}`} className="text-xs text-cocoa-soft underline">Obriši</button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-xs text-cocoa-soft">Težina, broj osoba i cena su okvirni i računaju se iz mera sprata. Sačuvane torte ostaju samo na ovom uređaju.</p>
          </Deo>
        </div>
      </div>

      {list && (
        <div id="radni-list" className="hidden bg-white text-black print:block">
          <div className="flex items-baseline justify-between border-b border-black pb-2">
            <p className="font-serif text-3xl font-semibold">{ime.trim() || "Radni list"}</p>
            <p className="text-sm">Royal Cake, {new Date().toLocaleDateString("sr-RS")}</p>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {([["Cela torta", list.cela], ["Presek", list.presek], ["Odozgo", list.odozgo]] as const).map(([o, src]) => (
              <figure key={o}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={o} className="h-64 w-full rounded object-cover" />
                <figcaption className="mt-1 text-center text-xs">{o}</figcaption>
              </figure>
            ))}
          </div>
          <table className="mt-4 w-full border-collapse text-left text-sm [&_td]:border-b [&_td]:border-neutral-300 [&_td]:py-1.5 [&_td]:pr-2 [&_th]:border-b [&_th]:border-black [&_th]:pr-2">
            <thead><tr><th>Sprat</th><th>{t.oblik === "okrugla" ? "Prečnik" : "Širina"}</th><th>Visina</th><th>Težina</th><th>Ukus</th><th>Boja</th><th>Obrada</th></tr></thead>
            <tbody>
              {t.spratovi.map((q, k) => (
                <tr key={k}>
                  <td>{nazivSprata(k, n)}</td><td>{broj(q.precnik)} cm</td><td>{broj(q.visina)} cm</td><td>oko {broj(kgSprata(t.oblik, q))} kg</td>
                  <td>{nazivUkusa(q.ukus)}</td><td>{nazivBoje(q.boja)}</td><td>{OBRADE.find((o) => o.id === q.obrada)?.naziv}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="mt-4 grid grid-cols-[9rem_1fr] gap-y-1 text-sm [&_dt]:font-medium">
            <dt>Ukupno</dt><dd>oko {broj(kg)} kg, za oko {osoba} osoba{cena ? `, okvirno ${din(cena)} bez ukrasa` : ""}</dd>
            <dt>Oblik</dt><dd>{OBLICI.find((o) => o.id === t.oblik)?.naziv}</dd>
            <dt>Ukrasi</dt><dd>{t.ukrasi.map((u) => cfg3.ukrasi.find((x) => x.id === u)?.naziv).join(", ") || "bez ukrasa"}, boja ukrasa: {nazivBoje(t.boja2)}</dd>
            {t.preliv && <><dt>Preliv</dt><dd>{nazivBoje(t.preliv)}</dd></>}
            {t.natpis && <><dt>Natpis</dt><dd>„{t.natpis}“</dd></>}
            {t.topper && <><dt>Toper</dt><dd>„{t.topper}“</dd></>}
            {napomena && <><dt>Napomena</dt><dd className="whitespace-pre-wrap">{napomena}</dd></>}
          </dl>
        </div>
      )}
    </>
  );
}

function Zbir({ kg, osoba, cena }: { kg: number; osoba: number; cena: number | null }) {
  return [["Težina", `${broj(kg)} kg`], ["Osoba", `oko ${osoba}`], ["Bez ukrasa", cena ? din(cena) : "—"]].map(([a, b]) => (
    <div key={a} className="rounded-2xl border border-line bg-ivory px-3 py-3 text-center">
      <p className="text-[11px] uppercase tracking-wider text-cocoa-soft">{a}</p>
      <p className="whitespace-nowrap font-serif text-xl text-gold-light">{b}</p>
    </div>
  ));
}

function Deo({ naslov, children }: { naslov: string; children: React.ReactNode }) {
  return (
    <section className="mb-9">
      <h2 className="mb-3 font-serif text-3xl font-medium">{naslov}</h2>
      {children}
    </section>
  );
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={active} className={`rounded-full border px-4 py-2 text-sm ${active ? "btn-gold border-transparent" : "border-line bg-ivory text-cocoa-soft"}`}>
      {children}
    </button>
  );
}

function Klizac({ naziv, v, g, onChange }: { naziv: string; v: number; g: readonly [number, number]; onChange: (v: number) => void }) {
  return (
    <label className="mb-3 block text-sm font-medium">
      <span className="flex justify-between">{naziv}<span className="text-gold-light">{broj(v)} cm</span></span>
      <input type="range" min={g[0]} max={g[1]} step={1} value={v} onChange={(e) => onChange(+e.target.value)} className="mt-2 w-full accent-[var(--gold)]" />
    </label>
  );
}

function Boje({ v, onChange, duga, zlatna }: { v: string; onChange: (v: string) => void; duga?: boolean; zlatna?: boolean }) {
  const lista: [string, string][] = Object.entries(BOJE).filter(([, h]) => duga || h !== "duga");
  if (zlatna) lista.unshift(["Zlatna", "cfa04a"]);
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {lista.map(([ime, h]) => (
        <button
          key={h}
          onClick={() => onChange(h)}
          title={ime}
          aria-label={ime}
          aria-pressed={v === h}
          className={`h-9 w-9 rounded-full border border-line ring-offset-2 ring-offset-night ${v === h ? "ring-2 ring-gold" : ""}`}
          style={{ background: h === "duga" ? "linear-gradient(180deg,#d0b8ea,#b1d3f0,#bfe3bb,#fbf0b0,#f6b3bd)" : `#${h}` }}
        />
      ))}
      <label className="flex h-9 cursor-pointer items-center gap-2 rounded-full border border-line bg-night px-3 text-xs text-cocoa-soft">
        Druga
        <input type="color" value={v === "duga" ? "#ffffff" : `#${v}`} onChange={(e) => onChange(e.target.value.slice(1))} className="h-5 w-6 cursor-pointer bg-transparent" />
      </label>
    </div>
  );
}
