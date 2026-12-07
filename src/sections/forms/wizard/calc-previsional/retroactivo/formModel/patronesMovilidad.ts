// Patrones del paso «Movilidad»: cadenas completas de tramos que responden a un fallo. Son DATOS: los sirve el hub
// (GET /api/previsional/catalogo-ui) y se administran desde el panel; la lista de acá es la copia de fábrica que se usa
// hasta que llega la del hub, o si el hub no responde. Tiene que coincidir con la semilla del hub
// (law-analytics-server, services/previsionalCatalogoUI.js): si cambia una, cambiá la otra.
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import type { TramoMovilidad } from "./criteriosPorPeriodo";

dayjs.extend(customParseFormat);

export interface PatronDatos {
	id: string;
	label: string;
	descripcion: string;
	/** `desde: null` = la fecha del haber inicial; los demás tramos empiezan el día 1 de su mes ("AAAA-MM"). */
	tramos: { indice: string; desde: string | null }[];
	/** Dos patrones históricos recortan sus tramos según la fecha inicial con una regla propia. */
	generador?: string | null;
	/** Solo se reconoce en un cálculo guardado si coinciden también los años de los tramos. */
	estricto?: boolean;
	// El precedente dice que el reajuste no puede dejar un haber menor que el cobrado: al elegir el patrón se enciende
	// la opción "el haber reclamado no puede ser inferior al percibido" (el usuario la puede apagar).
	noInferiorAlPercibido?: boolean;
	habilitado?: boolean;
}

export interface PatronMovilidad {
	value: string;
	label: string;
	descripcion: string;
	generaTramos: (fechaInicial: string) => TramoMovilidad[];
	noInferiorAlPercibido?: boolean;
	habilitado: boolean;
	datos: PatronDatos;
}

const G = "aumentos_generales_anses";

// Galletta (CFSS Sala II, 13/11/2026) ordena la ley 27.426 "de manera continua desde enero de 2021 hasta junio de 2024
// inclusive, para empalmar a partir de allí con el régimen actual (decreto 274/2024)". Queda un solo patrón, el del fallo
// tal como fue dictado; las demás lecturas del empalme se arman criterio por criterio. Amayo (27/11/2026) resolvió
// después el empalme de abril-junio. `noInferiorAlPercibido`: cons. V de Galletta (BlueCorp no tiene esa opción: para
// comparar con una planilla de BlueCorp hay que destildarla).
export const PATRONES_DE_FABRICA: PatronDatos[] = [
	{
		id: "aumentos_generales",
		label: "Solo aumentos generales ANSES",
		descripcion: "Aplica los aumentos generales ANSES en todo el período, sin doctrinas adicionales.",
		tramos: [{ indice: "aumentos_generales_anses", desde: null }],
	},
	{
		id: "badaro",
		label: "Badaro — índice de salarios INDEC hasta 12/2006",
		descripcion:
			"Sin movilidad hasta 12/2001 → índice de salarios INDEC (nivel general, anual) hasta 12/2006 → aumentos generales desde 1/2007.",
		tramos: [
			{ indice: "sin_movilidad", desde: null },
			{ indice: "badaro_isal", desde: "2002-01" },
			{ indice: "aumentos_generales_anses", desde: "2007-01" },
		],
		generador: "badaro",
	},
	{
		id: "sanchez_badaro",
		label: "Sánchez y Badaro — remuneraciones hasta 03/1995 e índice de salarios hasta 12/2006",
		descripcion:
			"Nivel general de las remuneraciones (extendido) hasta 03/1995 → sin movilidad hasta 12/2001 → índice de salarios INDEC (anual) hasta 12/2006 → aumentos generales desde 1/2007.",
		tramos: [
			{ indice: "ngr_extendido", desde: null },
			{ indice: "sin_movilidad", desde: "1995-04" },
			{ indice: "badaro_isal", desde: "2002-01" },
			{ indice: "aumentos_generales_anses", desde: "2007-01" },
		],
		generador: "sanchez_badaro",
	},
	{
		id: "torelli",
		label: "Recomposición Ley 27.426 — Torelli",
		descripcion: "Aumentos generales hasta 12/2020 → recomposición Torelli en 1/2021 (salto único) → aumentos generales desde 2/2021.",
		tramos: [
			{ indice: "aumentos_generales_anses", desde: null },
			{ indice: "recomposicion_ley_27426", desde: "2021-01" },
			{ indice: "aumentos_generales_anses", desde: "2021-02" },
		],
	},
	{
		id: "continuidad",
		label: "Continuidad Ley 27.426",
		descripcion: "Aumentos generales hasta 1/2020 → Ley 27.426 mes a mes (2/2020 - 1/2021) → aumentos generales desde 2/2021.",
		tramos: [
			{ indice: "aumentos_generales_anses", desde: null },
			{ indice: "ley_27426_diferido_6_meses", desde: "2020-02" },
			{ indice: "aumentos_generales_anses", desde: "2021-02" },
		],
		estricto: true,
	},
	{
		id: "cortes",
		label: "Precedente Cortes, Leonardo Evaristo",
		descripcion:
			"Aumentos generales hasta 12/2020 → recomposición Torelli en 1/2021 → aumento Marzo 2021 (segundo semestre 2020) → IPC trimestral retrasado 3 meses (4/2021 - 3/2024) → aumentos generales desde 4/2024.",
		tramos: [
			{ indice: "aumentos_generales_anses", desde: null },
			{ indice: "recomposicion_ley_27426", desde: "2021-01" },
			{ indice: "aumento_mar_2021_sem2_2020", desde: "2021-02" },
			{ indice: "ipc_trimestral_retrasado_3m", desde: "2021-04" },
			{ indice: "aumentos_generales_anses", desde: "2024-04" },
		],
	},
	{
		id: "galletta",
		label: "Precedente Galletta — Ley 27.426 hasta 6/2024",
		descripcion:
			"Aumentos generales hasta 12/2020 → recomposición Torelli en 1/2021 → Ley 27.426 (IPC+RIPTE) hasta 6/2024, en lugar de la ley 27.609 → aumentos generales (decreto 274/24) desde 7/2024. En abril y mayo de 2024 el haber no aumenta y en junio sube 45,88 %. Es el fallo tal como fue dictado. Las variantes (sin recomposición, art. 4 del DNU 274/24, empalme de julio, piso trimestral) se arman criterio por criterio. En BlueCorp: «Galletta, Sala II (27426 desde 01/2021, con recomposición 2020 a enero 2021)».",
		tramos: [
			{ indice: "aumentos_generales_anses", desde: null },
			{ indice: "recomposicion_ley_27426", desde: "2021-01" },
			{ indice: "ley_27426_diferido_6_meses", desde: "2021-02" },
			{ indice: "aumentos_generales_anses", desde: "2024-07" },
		],
		noInferiorAlPercibido: true,
	},
	{
		id: "aguirre",
		label: "Precedente Aguirre — IPC trimestral en marzo y junio de 2024",
		descripcion:
			"Aumentos generales hasta 2/2024; en marzo de 2024 el IPC de octubre-diciembre de 2023 (53,29 %) en lugar del aumento de la ley 27.609, abril y mayo sin aumento, y en junio el IPC de enero-marzo de 2024 (51,62 %) → aumentos generales desde 7/2024. Es también la pauta de la mayoría en Pena. En BlueCorp: «Aguirre, Jorge Alberto (trimestral)».",
		tramos: [
			{ indice: "aumentos_generales_anses", desde: null },
			{ indice: "aguirre_ipc_trimestral", desde: "2024-03" },
			{ indice: "aumentos_generales_anses", desde: "2024-07" },
		],
		noInferiorAlPercibido: true,
	},
	{
		id: "amayo",
		label: "Precedente Amayo — empalme de junio de 2024 con la diferencia de enero-marzo",
		descripcion:
			"Recomposición de enero de 2021 y Ley 27.426 hasta 3/2024; en abril, mayo y junio de 2024 los aumentos del art. 4 del DNU 274/24; en junio, además, el 45,88 % de la Ley 27.426 y la diferencia de enero-marzo de 2024 (49,86 % de la Ley 27.426 contra lo que dio el decreto en abril y mayo), calculada sobre el haber de marzo → aumentos generales desde 7/2024. Toma el haber recompuesto de enero de 2021 como base. Sin contraste con BlueCorp ni con planillas: todavía no hay liquidaciones con esta pauta.",
		tramos: [
			{ indice: "aumentos_generales_anses", desde: null },
			{ indice: "recomposicion_ley_27426", desde: "2021-01" },
			{ indice: "ley_27426_diferido_6_meses", desde: "2021-02" },
			{ indice: "amayo_art4_dnu_27426_junio_y_diferencia", desde: "2024-04" },
			{ indice: "aumentos_generales_anses", desde: "2024-07" },
		],
		noInferiorAlPercibido: true,
	},
	{
		id: "amayo_sin_recomposicion",
		label: "Precedente Amayo — sin incorporar la recomposición de 2021",
		descripcion:
			"Aumentos generales hasta 2/2021 y Ley 27.426 de 3/2021 a 3/2024; en abril, mayo y junio de 2024 los aumentos del art. 4 del DNU 274/24; en junio, además, el 45,88 % de la Ley 27.426 y la diferencia de enero-marzo de 2024 sobre el haber de marzo → aumentos generales desde 7/2024. Hasta 5/2024 el haber queda por debajo de lo cobrado: la diferencia aparece en junio de 2024.",
		tramos: [
			{ indice: "aumentos_generales_anses", desde: null },
			{ indice: "ley_27426_diferido_6_meses", desde: "2021-03" },
			{ indice: "amayo_art4_dnu_27426_junio_y_diferencia", desde: "2024-04" },
			{ indice: "aumentos_generales_anses", desde: "2024-07" },
		],
		noInferiorAlPercibido: true,
	},
];

/** Reglas propias de los dos patrones históricos, que recortan sus tramos según la fecha del haber inicial. */
const GENERADORES: Record<string, (fechaInicial: string) => TramoMovilidad[]> = {
	badaro: (fechaInicial) => {
		const fi = dayjs(fechaInicial, "DD/MM/YYYY");
		const tramos: TramoMovilidad[] = [];
		if (fi.isValid() && fi.isBefore(dayjs("2002-01-01"))) {
			tramos.push({ indiceMovilidad: "sin_movilidad", fechaDesde: fechaInicial });
			tramos.push({ indiceMovilidad: "badaro_isal", fechaDesde: "01/01/2002" });
		} else tramos.push({ indiceMovilidad: "badaro_isal", fechaDesde: fechaInicial });
		tramos.push({ indiceMovilidad: G, fechaDesde: "01/01/2007" });
		return tramos;
	},
	sanchez_badaro: (fechaInicial) => {
		const fi = dayjs(fechaInicial, "DD/MM/YYYY");
		const tramos: TramoMovilidad[] = [];
		if (fi.isValid() && fi.isBefore(dayjs("1995-04-01"))) {
			tramos.push({ indiceMovilidad: "ngr_extendido", fechaDesde: fechaInicial });
			tramos.push({ indiceMovilidad: "sin_movilidad", fechaDesde: "01/04/1995" });
		} else if (fi.isValid() && fi.isBefore(dayjs("2002-01-01")))
			tramos.push({ indiceMovilidad: "sin_movilidad", fechaDesde: fechaInicial });
		tramos.push({
			indiceMovilidad: "badaro_isal",
			fechaDesde: fi.isValid() && fi.isAfter(dayjs("2002-01-01")) ? fechaInicial : "01/01/2002",
		});
		tramos.push({ indiceMovilidad: G, fechaDesde: "01/01/2007" });
		return tramos;
	},
};

/** Cómo se reconoce cada uno de esos dos patrones en unos tramos ya armados (solo por los índices). */
const RECONOCE: Record<string, (indices: string[]) => boolean> = {
	sanchez_badaro: (i) => i[0] === "ngr_extendido" && i.slice(-2).join() === `badaro_isal,${G}` && i.length <= 4,
	badaro: (i) => i[i.length - 1] === G && i[i.length - 2] === "badaro_isal" && i.length <= 3,
};
// el orden importa: los tramos de Sánchez y Badaro también cumplen la regla de Badaro
const ORDEN_RECONOCE = ["sanchez_badaro", "badaro"];

const fechaDe = (periodo: string) => `01/${periodo.slice(5, 7)}/${periodo.slice(0, 4)}`;

function tramosDe(p: PatronDatos, fechaInicial: string): TramoMovilidad[] {
	const propio = p.generador ? GENERADORES[p.generador] : null;
	if (propio) return propio(fechaInicial);
	return p.tramos.map((t, i) => ({ indiceMovilidad: t.indice, fechaDesde: i === 0 || !t.desde ? fechaInicial : fechaDe(t.desde) }));
}

const armar = (p: PatronDatos): PatronMovilidad => ({
	value: p.id,
	label: p.label,
	descripcion: p.descripcion,
	generaTramos: (fechaInicial) => tramosDe(p, fechaInicial),
	noInferiorAlPercibido: !!p.noInferiorAlPercibido,
	habilitado: p.habilitado !== false,
	datos: p,
});

/** Patrones de fábrica, con el mismo contrato de siempre (`value`, `generaTramos`…). */
export const PATRONES: PatronMovilidad[] = PATRONES_DE_FABRICA.map(armar);

let CATALOGO: PatronMovilidad[] = PATRONES;

const valido = (p: any): p is PatronDatos =>
	!!p &&
	typeof p.id === "string" &&
	typeof p.label === "string" &&
	Array.isArray(p.tramos) &&
	p.tramos.length > 0 &&
	p.tramos.every((t: any) => t && typeof t.indice === "string" && (t.desde === null || /^\d{4}-\d{2}$/.test(String(t.desde)))) &&
	(!p.generador || !!GENERADORES[p.generador]);

/** Reemplaza el catálogo por el que sirve el hub; `null` (o una lista inservible) vuelve al de fábrica. */
export function usarCatalogoDePatrones(lista: unknown): void {
	const ok = Array.isArray(lista) && lista.length > 0 && lista.every(valido);
	CATALOGO = ok ? (lista as PatronDatos[]).map((p) => armar({ ...p, descripcion: p.descripcion || "" })) : PATRONES;
}

/** Todos los patrones del catálogo vigente, también los apagados. */
export const patronesDelCatalogo = (): PatronMovilidad[] => CATALOGO;

/** Los que ofrece la pantalla: los habilitados y, si el cálculo abierto usa uno apagado, también ese. */
export const patronesOfrecidos = (detectado?: string): PatronMovilidad[] => CATALOGO.filter((p) => p.habilitado || p.value === detectado);

/**
 * Patrón al que corresponden unos tramos, por la estructura de índices (las fechas no cuentan, salvo en los patrones
 * `estricto`, que exigen los mismos años: la misma estructura con la ley 27.426 desde 2021 es Galletta sin recomposición
 * y se arma criterio por criterio). "personalizado" si no es ninguno.
 */
export function detectarPatron(criterios: TramoMovilidad[]): string {
	if (!Array.isArray(criterios) || criterios.length === 0) return "personalizado";
	const indices = criterios.map((c) => c?.indiceMovilidad);
	for (const g of ORDEN_RECONOCE) {
		const p = CATALOGO.find((x) => x.datos.generador === g);
		if (p && RECONOCE[g](indices)) return p.value;
	}
	const clave = indices.join();
	for (const p of CATALOGO) {
		if (p.datos.generador || p.datos.tramos.map((t) => t.indice).join() !== clave) continue;
		if (!p.datos.estricto) return p.value;
		const mismosAnios = p.datos.tramos.every(
			(t, i) => !t.desde || String(criterios[i]?.fechaDesde || "").endsWith(`/${t.desde.slice(0, 4)}`),
		);
		return mismosAnios ? p.value : "personalizado";
	}
	return "personalizado";
}
