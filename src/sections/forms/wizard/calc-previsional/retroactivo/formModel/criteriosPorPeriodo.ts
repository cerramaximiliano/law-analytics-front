// Criterios judiciales de movilidad con su período fijo. La base del haber reclamado son siempre los aumentos generales
// de ANSES; sobre ella se eligen criterios (fallos o índices) que rigen en un período determinado y van completos.
// Dos criterios cuyos períodos se pisan no se pueden elegir juntos. Todo mes que ningún criterio cubre queda con los
// aumentos generales. De la selección salen los tramos `{ indiceMovilidad, fechaDesde }` que recibe el motor del hub.

export interface TramoMovilidad {
	indiceMovilidad: string;
	fechaDesde: string;
}

interface Segmento {
	indice: string;
	/** Período "AAAA-MM"; null = desde el haber inicial. */
	desde: string | null;
	hasta: string;
	/** Tramo de acompañamiento (sin movilidad antes de Badaro): cede ante cualquier otro criterio y no genera conflicto. */
	relleno?: boolean;
}

export interface CriterioPeriodo {
	id: string;
	label: string;
	fallo: string;
	segmentos: Segmento[];
	/**
	 * Solo se puede elegir si está tildado alguno de estos. Evita trasladar dos veces la misma inflación: sin la ley
	 * 27.426 hasta 3/2024, el aumento general de marzo de 2024 ya trasladó octubre-diciembre de 2023 (lo que el 45,88 %
	 * vuelve a dar en junio); sin la ley 27.426 hasta junio, los aumentos de abril a junio ya trasladaron enero-abril
	 * de 2024 (lo que el empalme vuelve a dar en julio).
	 */
	requiere?: string[];
	/** `false` = el panel de administración lo sacó de la pantalla; sigue valiendo para reconocer un cálculo guardado. */
	habilitado?: boolean;
}

const G = "aumentos_generales_anses";
const L = "ley_27426_diferido_6_meses";

// Copia de fábrica: vale hasta que llega el catálogo del hub (GET /api/previsional/catalogo-ui, administrado desde el
// panel), o si el hub no responde. Tiene que coincidir con la semilla del hub (services/previsionalCatalogoUI.js).
export const CRITERIOS_POR_PERIODO: CriterioPeriodo[] = [
	{
		id: "sanchez",
		label: "Nivel general de las remuneraciones",
		fallo: "Sánchez (CSJN, 17/5/2005)",
		segmentos: [
			{ indice: "ngr_extendido", desde: null, hasta: "1995-03" },
			{ indice: "sin_movilidad", desde: "1995-04", hasta: "2001-12", relleno: true },
		],
	},
	{
		id: "badaro",
		label: "Índice de salarios del INDEC, anual",
		fallo: "Badaro (CSJN, 26/11/2007)",
		segmentos: [
			{ indice: "sin_movilidad", desde: null, hasta: "2001-12", relleno: true },
			{ indice: "badaro_isal", desde: "2002-01", hasta: "2006-12" },
		],
	},
	{
		id: "ley27426_2020",
		label: "Ley 27.426 durante la suspensión de 2020",
		fallo: "Continuidad de la ley 27.426",
		segmentos: [{ indice: L, desde: "2020-02", hasta: "2020-12" }],
	},
	{
		id: "torelli",
		label: "Recomposición por la movilidad suspendida en 2020",
		fallo: "Torelli y Rojas (CFSS Sala II, 18/9/2023)",
		segmentos: [{ indice: "recomposicion_ley_27426", desde: "2021-01", hasta: "2021-01" }],
	},
	{
		id: "ley27426_2021_2024",
		label: "Ley 27.426 (70 % IPC y 30 % RIPTE, trimestral)",
		fallo: "Galletta (CFSS Sala II, 13/11/2026)",
		segmentos: [{ indice: L, desde: "2021-02", hasta: "2024-03" }],
	},
	{
		id: "galletta_piso",
		label: "El mayor entre la ley 27.426 y el aumento general, por trimestre",
		fallo: "Galletta con piso trimestral",
		segmentos: [{ indice: "mayor_27426_o_general", desde: "2021-02", hasta: "2024-03" }],
	},
	{
		id: "cortes_marzo_2021",
		label: "Aumento de marzo de 2021 por el segundo semestre de 2020",
		fallo: "Cortés (Cámara Federal de Mendoza, Sala A, 4/11/2024)",
		segmentos: [{ indice: "aumento_mar_2021_sem2_2020", desde: "2021-02", hasta: "2021-03" }],
	},
	{
		id: "cortes_trimestral",
		label: "IPC trimestral con tres meses de atraso",
		fallo: "Cortés (Cámara Federal de Mendoza, Sala A, 4/11/2024)",
		segmentos: [{ indice: "ipc_trimestral_retrasado_3m", desde: "2021-04", hasta: "2024-03" }],
	},
	{
		id: "aguirre",
		label: "IPC de octubre-diciembre de 2023 en marzo de 2024 y de enero-marzo de 2024 en junio",
		fallo: "Aguirre (CFSS Sala III, 5/11/2026) y mayoría de la Sala I en Pena (17/11/2026)",
		segmentos: [{ indice: "aguirre_ipc_trimestral", desde: "2024-03", hasta: "2024-06" }],
	},
	{
		id: "ley27426_junio_2024",
		label: "Ley 27.426 hasta junio de 2024: sin aumento en abril y mayo, 45,88 % en junio",
		fallo: "Galletta, texto literal",
		segmentos: [{ indice: L, desde: "2024-04", hasta: "2024-06" }],
		requiere: ["ley27426_2021_2024"],
	},
	{
		id: "galletta_art4",
		label: "Aumentos del art. 4 del DNU 274/24 y, en junio, además el 45,88 % de la ley 27.426",
		fallo: "Amayo, punto 5°, apartado III (CFSS Sala II, 27/11/2026), sin la diferencia de enero-marzo de 2024",
		segmentos: [{ indice: "art4_dnu_274_24_con_27426_junio", desde: "2024-04", hasta: "2024-06" }],
		requiere: ["ley27426_2021_2024", "galletta_piso"],
	},
	{
		id: "amayo",
		label: "Aumentos del art. 4 del DNU 274/24 y, en junio, además el 45,88 % y la diferencia de enero-marzo de 2024 de la ley 27.426",
		fallo: "Amayo (CFSS Sala II, 27/11/2026)",
		segmentos: [{ indice: "amayo_art4_dnu_27426_junio_y_diferencia", desde: "2024-04", hasta: "2024-06" }],
		// el fallo resuelve el empalme de la ley 27.426, que ordena aplicar hasta 3/2024 (punto 5° II): no va suelto
		requiere: ["ley27426_2021_2024"],
	},
	{
		id: "empalme_julio_2024",
		label: "Empalme en julio de 2024: 70 % IPC y 30 % RIPTE de enero-abril de 2024",
		fallo: "Galletta con empalme de julio",
		segmentos: [{ indice: "empalme_27426_dnu_70_30_julio_2024", desde: "2024-07", hasta: "2024-07" }],
		requiere: ["ley27426_junio_2024"],
	},
];

let CATALOGO: CriterioPeriodo[] = CRITERIOS_POR_PERIODO;
let POR_ID = new Map(CATALOGO.map((c) => [c.id, c]));

const RE_PERIODO = /^\d{4}-\d{2}$/;
const valido = (c: any): c is CriterioPeriodo =>
	!!c &&
	typeof c.id === "string" &&
	typeof c.label === "string" &&
	Array.isArray(c.segmentos) &&
	c.segmentos.length > 0 &&
	c.segmentos.every(
		(s: any) =>
			s && typeof s.indice === "string" && RE_PERIODO.test(String(s.hasta)) && (s.desde === null || RE_PERIODO.test(String(s.desde))),
	);

/** Reemplaza el catálogo por el que sirve el hub; `null` (o una lista inservible) vuelve al de fábrica. */
export function usarCatalogoDeCriterios(lista: unknown): void {
	const ok = Array.isArray(lista) && lista.length > 0 && lista.every(valido);
	CATALOGO = ok
		? (lista as CriterioPeriodo[]).map((c) => ({
				...c,
				fallo: c.fallo || "",
				requiere: c.requiere && c.requiere.length ? c.requiere : undefined,
		  }))
		: CRITERIOS_POR_PERIODO;
	POR_ID = new Map(CATALOGO.map((c) => [c.id, c]));
}

/** Todos los criterios del catálogo vigente, también los apagados. */
export const criteriosDelCatalogo = (): CriterioPeriodo[] => CATALOGO;

/** Los que ofrece la pantalla: los habilitados y los que el cálculo abierto ya tiene elegidos. */
export const criteriosOfrecidos = (seleccion: string[] = []): CriterioPeriodo[] =>
	CATALOGO.filter((c) => c.habilitado !== false || seleccion.includes(c.id));

/** "DD/MM/AAAA" → "AAAA-MM"; null si no es una fecha. */
export const periodoDeFecha = (f?: string | null): string | null => {
	const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(f || "").trim());
	return m ? `${m[3]}-${m[2]}` : null;
};

const siguiente = (p: string): string => {
	const a = Number(p.slice(0, 4));
	const m = Number(p.slice(5, 7));
	return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
};

export const periodoCorto = (p: string) => `${Number(p.slice(5, 7))}/${p.slice(0, 4)}`;

/** Segmentos del criterio recortados al haber inicial; los que terminan antes no existen para este cálculo. */
function segmentosDesde(c: CriterioPeriodo, inicio: string): (Segmento & { desde: string })[] {
	return c.segmentos.map((s) => ({ ...s, desde: s.desde && s.desde > inicio ? s.desde : inicio })).filter((s) => s.desde <= s.hasta);
}

const principales = (c: CriterioPeriodo, inicio: string) => segmentosDesde(c, inicio).filter((s) => !s.relleno);

/** Período en que rige el criterio en este cálculo ("3/2024 a 6/2024"); null si es todo anterior al haber inicial. */
export function periodoDelCriterio(c: CriterioPeriodo, inicio: string): string | null {
	const p = principales(c, inicio);
	if (!p.length) return null;
	const desde = p[0].desde;
	const hasta = p[p.length - 1].hasta;
	return desde === hasta ? periodoCorto(desde) : `${periodoCorto(desde)} a ${periodoCorto(hasta)}`;
}

/** El criterio que acompaña a `c` cuando hace falta: el primero de los que requiere que la pantalla todavía ofrece. */
const baseDe = (c: CriterioPeriodo): string => (c.requiere || []).find((r) => POR_ID.get(r)?.habilitado !== false) || (c.requiere || [])[0];

const sePisan = (a: CriterioPeriodo, b: CriterioPeriodo, inicio: string) =>
	principales(a, inicio).some((x) => principales(b, inicio).some((y) => x.desde <= y.hasta && y.desde <= x.hasta));

/**
 * Por qué no se puede elegir un criterio con la selección actual; null si se puede.
 * Un criterio ya elegido siempre se puede destildar: esta función no se consulta para él.
 */
export function motivoNoElegible(id: string, seleccion: string[], inicio: string): string | null {
	const c = POR_ID.get(id);
	if (!c) return "Criterio desconocido";
	if (c.habilitado === false) return "Ya no se ofrece";
	if (!principales(c, inicio).length) return "Su período es anterior al haber inicial";
	for (const otroId of seleccion) {
		const otro = POR_ID.get(otroId);
		if (otro && otroId !== id && sePisan(c, otro, inicio)) return `Se pisa con «${otro.label}» (${periodoDelCriterio(otro, inicio)})`;
	}
	// lo que el criterio necesita se tilda con él (ver `alTildar`); solo se bloquea si eso tampoco se puede elegir
	if (c.requiere && !c.requiere.some((r) => seleccion.includes(r))) {
		const base = baseDe(c);
		const motivoBase = motivoNoElegible(base, seleccion, inicio);
		if (motivoBase)
			return `Va junto con «${POR_ID.get(base)?.label}», que no se puede elegir: ${motivoBase.charAt(0).toLowerCase()}${motivoBase.slice(
				1,
			)}`;
	}
	return null;
}

/**
 * Selección al tildar un criterio: suma lo que necesita para no quedar suelto (Amayo y Galletta con art. 4 traen la ley
 * 27.426 hasta 3/2024; el empalme de julio, la ley 27.426 hasta junio). Solo llamar si `motivoNoElegible` dio null.
 */
export function alTildar(id: string, seleccion: string[]): string[] {
	const c = POR_ID.get(id);
	if (!c || seleccion.includes(id)) return seleccion;
	const conBase = c.requiere && !c.requiere.some((r) => seleccion.includes(r)) ? alTildar(baseDe(c), seleccion) : seleccion;
	return [...conBase, id];
}

/** Quita de la selección lo que quedó sin sustento (criterios que requerían a uno que se destildó). */
export function seleccionCoherente(seleccion: string[]): string[] {
	const validos = seleccion.filter((id) => POR_ID.has(id));
	const sostenidos = validos.filter((id) => {
		const r = POR_ID.get(id)?.requiere;
		return !r || r.some((x) => validos.includes(x));
	});
	return sostenidos.length === validos.length ? sostenidos : seleccionCoherente(sostenidos);
}

/** Índice de cada mes según la selección, desde el haber inicial; los meses sin criterio no figuran. */
function mapaDeSeleccion(seleccion: string[], inicio: string): Map<string, string> {
	const mapa = new Map<string, string>();
	const elegidos = seleccion.map((id) => POR_ID.get(id)).filter(Boolean) as CriterioPeriodo[];
	for (const relleno of [true, false])
		for (const c of elegidos)
			for (const s of segmentosDesde(c, inicio))
				if (!!s.relleno === relleno) for (let p = s.desde; p <= s.hasta; p = siguiente(p)) mapa.set(p, s.indice);
	return mapa;
}

/** Tramos para el motor: los criterios elegidos en su período y aumentos generales en todo lo demás. */
export function armarTramos(seleccion: string[], fechaInicial: string): TramoMovilidad[] {
	const inicio = periodoDeFecha(fechaInicial);
	if (!inicio) return [{ indiceMovilidad: G, fechaDesde: fechaInicial }];
	const mapa = mapaDeSeleccion(seleccionCoherente(seleccion), inicio);
	const fin = [...mapa.keys()].sort().pop();
	const tramos: TramoMovilidad[] = [];
	let actual: string | null = null;
	for (let p = inicio; ; p = siguiente(p)) {
		const indice = mapa.get(p) || G;
		if (indice !== actual) {
			tramos.push({ indiceMovilidad: indice, fechaDesde: p === inicio ? fechaInicial : `01/${p.slice(5, 7)}/${p.slice(0, 4)}` });
			actual = indice;
		}
		if (!fin || p > fin) break;
	}
	return tramos;
}

/** Índice de cada mes según unos tramos ya armados, del haber inicial hasta `hasta`. */
function mapaDeTramos(tramos: TramoMovilidad[], inicio: string, hasta: string): Map<string, string> {
	const cortes = tramos
		.map((t) => ({ indice: t.indiceMovilidad, desde: periodoDeFecha(t.fechaDesde) }))
		.filter((t) => t.indice && t.desde) as { indice: string; desde: string }[];
	const mapa = new Map<string, string>();
	for (let p = inicio; p <= hasta; p = siguiente(p)) {
		const vigente = cortes.filter((c) => c.desde <= p).pop() || cortes[0];
		if (vigente) mapa.set(p, vigente.indice);
	}
	return mapa;
}

// En enero y febrero de 2021 no hubo aumento ni por la ley 27.426 (trimestral) ni general: da lo mismo cuál de los dos rija.
const NEUTROS = new Set(["2021-01", "2021-02"]);
const equivalen = (p: string, a: string, b: string) => a === b || (NEUTROS.has(p) && [a, b].every((x) => x === G || x === L));

const ultimo = () =>
	CATALOGO.flatMap((c) => c.segmentos.map((s) => s.hasta))
		.sort()
		.pop() as string;

/**
 * Selección que corresponde a unos tramos (los de un patrón o los de un cálculo guardado) y si la reproduce:
 * `heredado` = los tramos traen algo que la selección no puede expresar (fechas a mano del editor anterior, índices
 * que ya no se ofrecen). Esos tramos se conservan tal cual hasta que el usuario elija un patrón o un criterio.
 */
export function seleccionDeTramos(tramos: TramoMovilidad[], fechaInicial: string): { seleccion: string[]; heredado: boolean } {
	const inicio = periodoDeFecha(fechaInicial) || periodoDeFecha(tramos[0]?.fechaDesde);
	if (!inicio || !tramos.length) return { seleccion: [], heredado: false };
	const ULTIMO = ultimo();
	const hasta = siguiente(ULTIMO > inicio ? ULTIMO : inicio);
	const real = mapaDeTramos(tramos, inicio, hasta);
	const cubre = (indice: string, desde: string, fin: string) => {
		for (let m = desde; m <= fin; m = siguiente(m)) if (!equivalen(m, real.get(m) || G, indice)) return false;
		return true;
	};
	const seleccion = CATALOGO.filter((c) => {
		const p = principales(c, inicio);
		return p.length > 0 && p.every((s) => cubre(s.indice, s.desde, s.hasta));
	}).map((c) => c.id);
	const limpia = seleccionCoherente(seleccion);
	const armado = mapaDeSeleccion(limpia, inicio);
	let heredado = false;
	for (let p = inicio; p <= hasta; p = siguiente(p)) if (!equivalen(p, real.get(p) || G, armado.get(p) || G)) heredado = true;
	return { seleccion: limpia, heredado };
}

/** Los tramos mes a mes, para mostrarlos: "12/2019 a 12/2020 · índice". */
export function resumenDeTramos(tramos: TramoMovilidad[]): { rango: string; indice: string }[] {
	const cortes = tramos
		.map((t) => ({ indice: t.indiceMovilidad, desde: periodoDeFecha(t.fechaDesde) }))
		.filter((t) => t.indice && t.desde) as { indice: string; desde: string }[];
	return cortes.map((c, i) => {
		const prox = cortes[i + 1];
		if (!prox) return { indice: c.indice, rango: `desde ${periodoCorto(c.desde)}` };
		let fin = c.desde;
		while (siguiente(fin) < prox.desde) fin = siguiente(fin);
		return { indice: c.indice, rango: fin === c.desde ? periodoCorto(c.desde) : `${periodoCorto(c.desde)} a ${periodoCorto(fin)}` };
	});
}
