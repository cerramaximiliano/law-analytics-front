// Fallos de movilidad del catálogo del hub (los de BlueCorp): cada uno es una cadena de criterios con el mes en que
// termina cada tramo. Se traducen a los tramos `{ indiceMovilidad, fechaDesde }` del formulario igual que lo hace el hub
// (haberReajustadoService.criteriosDeMovilidad): los tramos que terminan antes del haber inicial no rigen y cada uno
// empieza el mes siguiente al fin del anterior.
import type { CriterioMovilidad, FalloMovilidad, TramoFalloMovilidad } from "services/previsionalService";
import { periodoDeFecha } from "./criteriosPorPeriodo";

const siguiente = (p: string): string => {
	const a = Number(p.slice(0, 4));
	const m = Number(p.slice(5, 7));
	return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
};

const fechaDe = (p: string): string => `01/${p.slice(5, 7)}/${p.slice(0, 4)}`;

/** Tramos del formulario para una cadena de criterios con su `hasta`, desde el haber inicial (dd/mm/aaaa). */
export function tramosACriterios(tramos: TramoFalloMovilidad[], fechaInicial: string): CriterioMovilidad[] {
	const desde = periodoDeFecha(fechaInicial);
	if (!desde || !tramos.length) return [];
	const out: CriterioMovilidad[] = [];
	let inicio = desde;
	for (const t of tramos) {
		const hasta = t.hasta ? t.hasta.slice(0, 7) : null;
		if (!hasta || hasta >= desde)
			out.push({
				indiceMovilidad: t.indiceMovilidad,
				fechaDesde: inicio === desde ? fechaInicial : fechaDe(inicio),
				...(t.porcentaje !== undefined ? { porcentaje: t.porcentaje } : {}),
			});
		if (hasta && siguiente(hasta) > inicio) inicio = siguiente(hasta);
	}
	return out;
}

const clave = (c: CriterioMovilidad[]) =>
	c.map((x) => `${x.indiceMovilidad}|${periodoDeFecha(x.fechaDesde)}|${x.porcentaje ?? ""}`).join(">");

/** Fallo del catálogo que arma exactamente estos tramos desde el haber inicial (null si ninguno). */
export function falloDeCriterios(fallos: FalloMovilidad[], criterios: CriterioMovilidad[], fechaInicial: string): FalloMovilidad | null {
	if (!criterios.length) return null;
	const k = clave(criterios);
	return fallos.find((f) => f.soportado && clave(tramosACriterios(f.tramos, fechaInicial)) === k) || null;
}
