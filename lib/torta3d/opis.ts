import type { Torta } from "./model";

const broj = (n: number) => n.toLocaleString("sr-RS", { maximumFractionDigits: 1 });
/** Npr. "Ø 26 / 19 cm, visina 22 cm" */
export function opisMera(t: Torta) {
  const sir = t.spratovi.map((s) => broj(s.precnik)).join(" / ");
  const vis = broj(t.spratovi.reduce((a, s) => a + s.visina, 0));
  return `${t.oblik === "okrugla" ? "Ø" : "širina"} ${sir} cm, visina ${vis} cm`;
}
