"use client";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { createPortal } from "react-dom";
import { Great_Vibes } from "next/font/google";
import type { Torta } from "@/lib/torta3d/model";
import { Scena } from "./scena";

// Rukopis za natpis i toper na samoj torti (ne koristi se u tekstu sajta).
const rukopis = Great_Vibes({ weight: "400", subsets: ["latin", "latin-ext"], preload: false });

export type Torta3DRef = { fotografija: Scena["fotografija"] };
type Snimak = { stanje: "snima"; p: number } | { stanje: "gotov"; url: string; fajl: File } | { stanje: "greska" };

export default function Torta3D({ torta, opis, slika, className = "", ref }: {
  torta: Torta;
  opis?: React.ReactNode;
  slika?: string;
  className?: string;
  ref?: Ref<Torta3DRef>;
}) {
  const platno = useRef<HTMLCanvasElement>(null);
  const okvir = useRef<HTMLDivElement>(null);
  const scena = useRef<Scena | null>(null);
  const [spremna, setSpremna] = useState(false);
  const [nemaWebgl, setNemaWebgl] = useState(false);
  const [presek, setPresek] = useState(false);
  const [ceo, setCeo] = useState(false);
  const [snimak, setSnimak] = useState<Snimak | null>(null);
  const [mozeVideo] = useState(() => Scena.mozeVideo());

  useImperativeHandle(ref, () => ({ fotografija: (o) => scena.current?.fotografija(o) ?? "" }), []);

  useEffect(() => {
    const c = platno.current!, o = okvir.current!;
    const mirno = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let s: Scena;
    try {
      s = new Scena(c, { okretanje: !mirno });
    } catch {
      // Uređaj ne podržava WebGL: konfigurator radi i bez 3D prikaza.
      queueMicrotask(() => setNemaWebgl(true));
      return;
    }
    scena.current = s;
    let ziv = true;
    const font = rukopis.style.fontFamily;
    const spremi = () => {
      if (!ziv) return;
      s.postaviFont(font);
      setSpremna(true);
    };
    document.fonts.load(`40px ${font}`, "Srećan čćžšđ 18").then(spremi, spremi);
    const ro = new ResizeObserver(() => s.velicina(c.clientWidth, c.clientHeight));
    ro.observe(o);
    const io = new IntersectionObserver(([e]) => s.postaviVidljivo(e.isIntersecting));
    io.observe(o);

    // Okretanje prstom ili mišem. Vodoravno okreće tortu; na telefonu uspravan pokret i dalje skroluje stranicu.
    const prsti = new Map<number, PointerEvent>();
    const dole = (e: PointerEvent) => {
      prsti.set(e.pointerId, e);
      c.setPointerCapture(e.pointerId);
      s.okrecese = false;
    };
    const pomeri = (e: PointerEvent) => {
      const pre = prsti.get(e.pointerId);
      if (!pre) return;
      if (prsti.size === 2) {
        const drugi = [...prsti.values()].find((p) => p.pointerId !== e.pointerId)!;
        const d0 = Math.hypot(pre.clientX - drugi.clientX, pre.clientY - drugi.clientY);
        const d1 = Math.hypot(e.clientX - drugi.clientX, e.clientY - drugi.clientY);
        if (d0 && d1) s.zumiraj(d0 / d1);
      } else s.okreni(((e.clientX - pre.clientX) / c.clientWidth) * 4, ((e.clientY - pre.clientY) / c.clientHeight) * 2);
      prsti.set(e.pointerId, e);
    };
    const gore = (e: PointerEvent) => prsti.delete(e.pointerId);
    const tocak = (e: WheelEvent) => {
      if (!e.ctrlKey && !o.dataset.ceo) return; // običan točkić skroluje stranicu
      e.preventDefault();
      s.zumiraj(Math.exp(e.deltaY * 0.0012));
    };
    c.addEventListener("pointerdown", dole);
    c.addEventListener("pointermove", pomeri);
    c.addEventListener("pointerup", gore);
    c.addEventListener("pointercancel", gore);
    c.addEventListener("wheel", tocak, { passive: false });
    return () => {
      ziv = false;
      ro.disconnect();
      io.disconnect();
      c.removeEventListener("pointerdown", dole);
      c.removeEventListener("pointermove", pomeri);
      c.removeEventListener("pointerup", gore);
      c.removeEventListener("pointercancel", gore);
      c.removeEventListener("wheel", tocak);
      s.unisti();
      scena.current = null;
    };
  }, []);

  // Klizači šalju mnogo izmena; tortu pravimo najviše jednom u 60 ms.
  const kljuc = JSON.stringify(torta);
  useEffect(() => {
    if (!spremna) return;
    const t = setTimeout(() => scena.current?.postavi(JSON.parse(kljuc)), 60);
    return () => clearTimeout(t);
  }, [kljuc, spremna]);

  useEffect(() => {
    if (spremna) scena.current?.postaviPresek(presek);
  }, [presek, spremna]);

  useEffect(() => {
    if (!slika) {
      scena.current?.postaviSliku(null);
      return;
    }
    const i = new Image();
    i.onload = () => scena.current?.postaviSliku(i);
    i.src = slika;
    return () => { i.onload = null; };
  }, [slika]);

  useEffect(() => {
    if (!ceo) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setCeo(false);
    // Popover podiže prikaz iznad zaglavlja i donje trake, bez premeštanja platna.
    const o = okvir.current;
    if (o && "showPopover" in o) {
      o.setAttribute("popover", "manual");
      o.showPopover();
    }
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", esc);
    return () => {
      o?.removeAttribute("popover");
      document.body.style.overflow = "";
      window.removeEventListener("keydown", esc);
    };
  }, [ceo]);

  const gotovUrl = snimak?.stanje === "gotov" ? snimak.url : null;
  useEffect(() => () => { if (gotovUrl) URL.revokeObjectURL(gotovUrl); }, [gotovUrl]);

  async function snimi() {
    const s = scena.current;
    if (!s) return;
    setSnimak({ stanje: "snima", p: 0 });
    setPresek(false);
    try {
      const b = await s.video((p) => setSnimak({ stanje: "snima", p }));
      const fajl = new File([b], `royal-cake-torta.${b.type.includes("mp4") ? "mp4" : "webm"}`, { type: b.type });
      setCeo(false);
      setSnimak({ stanje: "gotov", url: URL.createObjectURL(b), fajl });
    } catch {
      setSnimak({ stanje: "greska" });
    }
  }

  if (nemaWebgl) return null;
  const snima = snimak?.stanje === "snima";
  const mozeDeliti = snimak?.stanje === "gotov" && !!navigator.canShare?.({ files: [snimak.fajl] });

  return (
    <div
      ref={okvir}
      data-ceo={ceo || undefined}
      className={ceo ? "fixed inset-0 z-50 m-0 h-full w-full max-w-none border-0 bg-night p-0" : `relative overflow-hidden rounded-2xl border border-line bg-ivory ${className}`}
    >
      <canvas
        ref={platno}
        role="img"
        aria-label="3D prikaz torte"
        className={`absolute inset-0 h-full w-full cursor-grab transition-opacity duration-500 active:cursor-grabbing ${spremna ? "" : "opacity-0"}`}
        style={{ touchAction: ceo ? "none" : "pan-y" }}
      />
      {opis && !snimak && (
        <p className="pointer-events-none absolute left-3 top-3 whitespace-nowrap rounded-full bg-night/70 px-3 py-1 text-[11px] text-cocoa-soft">{opis}</p>
      )}
      <div className="absolute right-3 top-3">
        <Dugme onClick={() => setCeo(!ceo)} disabled={snima}>{ceo ? "Zatvori" : "Ceo ekran"}</Dugme>
      </div>
      <div className={`absolute inset-x-3 pointer-events-none flex items-center ${snima ? "justify-center" : "justify-between"} *:pointer-events-auto ${ceo ? "bottom-8" : "bottom-3"}`}>
        {snima ? (
          <p role="status" className="rounded-full bg-night/80 px-4 py-2 text-xs text-gold-light">Snimam video… {Math.round(snimak.p * 100)}%</p>
        ) : (
          <>
            <Dugme onClick={() => setPresek(!presek)} active={presek}>{presek ? "Cela torta" : "Presek"}</Dugme>
            {mozeVideo && <Dugme onClick={snimi}>Video</Dugme>}
          </>
        )}
      </div>
      {(snimak?.stanje === "gotov" || snimak?.stanje === "greska") && createPortal(
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-night/90 p-4" role="dialog" aria-label="Video torte">
          <div className="w-full max-w-sm rounded-2xl border border-line bg-ivory p-4 text-center">
            {snimak.stanje === "gotov" ? (
              <>
                <video src={snimak.url} autoPlay loop muted playsInline controls className="mx-auto max-h-[60svh] rounded-xl" />
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  {mozeDeliti && (
                    <button onClick={() => navigator.share({ files: [snimak.fajl] }).catch(() => {})} className="btn-gold rounded-full px-6 py-3 text-sm font-medium">Podeli</button>
                  )}
                  <a href={snimak.url} download={snimak.fajl.name} className="rounded-full border border-gold px-6 py-3 text-sm text-gold-light">Sačuvaj</a>
                </div>
              </>
            ) : (
              <p className="py-4 text-sm text-cocoa-soft">Snimanje nije uspelo na ovom uređaju. Možete da snimite ekran dok se torta okreće.</p>
            )}
            <button onClick={() => setSnimak(null)} className="mt-3 text-sm text-cocoa-soft underline">Zatvori</button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

function Dugme({ onClick, active, disabled, children }: { onClick: () => void; active?: boolean; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={`rounded-full border px-4 py-2 text-xs ${active ? "btn-gold border-transparent" : "border-gold-light/30 bg-night/70 text-gold-light hover:border-gold-light/60"} disabled:opacity-40`}
    >
      {children}
    </button>
  );
}
