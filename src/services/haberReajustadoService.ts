// Cliente del haber reajustado del hub (POST /api/previsional/haber-reajustado/calcular,
// law-analytics-server/controllers/haberReajustadoController.js): el haber de caja con los parámetros de la sentencia.
import axios from "utils/axios";
import type { HaberCajaInput, HaberCajaResultado, RangoSerie, SerieMensualHaberCaja } from "services/haberCajaService";
import type { RetroactivoInput } from "services/previsionalService";

/** Tramo de un índice: rige hasta `hasta` (AAAA-MM); el último va abierto. */
export interface TramoIndice {
	indice: string;
	hasta?: string;
	porcentaje?: number;
}

export type CriterioPbu = "siempre" | "quirogaSinReajustar" | "quirogaReajustado" | "soule" | "vargas" | "marinati" | "quintana";
export type PisoReajuste = "minimo" | "minimo82" | "sinGarantia";

/** Bloque `reajuste` de la entrada (ver `calcularHaberReajustado` en el hub). */
export interface ReajusteInput {
	falloRemuneraciones?: string;
	indiceRemuneraciones?: TramoIndice[];
	pbu?: { tramos: TramoIndice[]; criterio: CriterioPbu };
	pbu364?: boolean;
	/** false = tope eliminado; "si15" = el tope corre solo si la quita no supera el 15 % («Actis Caporale», arts. 9, 14 y 26). */
	topes?: { art9?: boolean | "si15"; art14?: boolean | "si15"; art24?: boolean; art26?: boolean | "si15"; haberMaximo?: boolean };
	promedio?: { ventana: "todas" | "ultimos120" };
	papPct?: number;
	betancur?: boolean;
	ampoFechaCaja?: boolean;
	desagregaMismoIndice?: boolean;
	movilidad?: {
		fallo?: string;
		tramos?: TramoIndice[];
		piso?: PisoReajuste;
		refuerzos?: "reclamado" | "percibido" | "ambos";
		/** Base del primer aumento del índice de salarios (Badaro): el diciembre anterior o el mes inicial del haber. */
		baseISAL?: "mesInicial";
		/** Jubilación que pasa a pensión derivada: desde el mes de `fecha` el haber sigue al `porcentaje`. */
		pension?: { fecha: string; porcentaje: number };
		/** Aumento de la PAP de 7/2007: por defecto sigue la movilidad del fallo; "general" lo suma con los aumentos generales. */
		pap2007?: "general";
	};
	/** Autónomos por Volonté: el hub toma los períodos de autónomos cargados en el haber de caja. */
	autonomos?: { volonte: true; anios?: AniosAutonomos; metodo?: "ripte" };
}

export type AniosAutonomos = "total" | "ultimos180" | "necesarios";

export interface HaberReajustadoResultado extends HaberCajaResultado {
	reajuste?: {
		pbu?: { criterio: string; sinReajustar: number; reajustada: number; mopreReajustado: number; aplicada: boolean } | null;
		betancur?: { aplicado: boolean; factor?: number; objetivo?: number };
	};
}

export interface HaberReajustadoRespuesta {
	success: boolean;
	datosVersion: string;
	seriesVersion: string;
	programa: string;
	entrada: HaberCajaInput;
	reajuste: ReajusteInput;
	caja: HaberCajaResultado;
	reajustado: HaberReajustadoResultado;
	/** Entrada del retroactivo que sale de los dos haberes: el reclamado con su movilidad, saltos y refuerzos. */
	entradaRetroactivo: Partial<RetroactivoInput> & { reclamado: RetroactivoInput["reclamado"] };
}

export async function calcularHaberReajustado(input: HaberCajaInput, reajuste: ReajusteInput): Promise<HaberReajustadoRespuesta> {
	const { data } = await axios.post("/api/previsional/haber-reajustado/calcular", { ...input, reajuste });
	return data;
}

/**
 * «Movilidad del haber mensual» del haber reajustado (POST /api/previsional/haber-reajustado/serie-mensual): los componentes
 * reajustados mes a mes, con obra social y aguinaldo. Disponible con la movilidad por los aumentos generales de ANSES.
 */
export async function serieMensualHaberReajustado(
	input: HaberCajaInput,
	reajuste: ReajusteInput,
	rango: RangoSerie = {},
): Promise<SerieMensualHaberCaja> {
	const { data } = await axios.post("/api/previsional/haber-reajustado/serie-mensual", { ...input, reajuste, serie: rango });
	if (!data?.success || !Array.isArray(data?.serie?.filas))
		throw new Error("El servidor no devolvió la serie mensual del haber reajustado");
	return { ...data.serie, datosVersion: data.datosVersion, generadaEn: new Date().toISOString(), rango };
}

export interface FalloCatalogo {
	id: string;
	nombre: string;
	tribunal: string | null;
	soportado: boolean;
}

export interface CatalogoReajuste {
	pbu: { id: string; nombre: string; criterio: string }[];
	confiscatoriedad: { id: string; nombre: string }[];
	fallosRemuneraciones: FalloCatalogo[];
	/** Índices con que se puede armar a mano la cadena de actualización de las remuneraciones. */
	indicesRemuneraciones: { value: string; label: string }[];
}

let catalogoCache: Promise<CatalogoReajuste> | null = null;

/** Listas de la pantalla del reajuste (GET /api/previsional/haber-reajustado/catalogo); se piden una vez por sesión. */
export function obtenerCatalogoReajuste(): Promise<CatalogoReajuste> {
	if (!catalogoCache)
		catalogoCache = Promise.resolve()
			.then(() => axios.get("/api/previsional/haber-reajustado/catalogo"))
			.then(({ data }) => ({
				pbu: data.pbu || [],
				confiscatoriedad: data.confiscatoriedad || [],
				fallosRemuneraciones: data.fallosRemuneraciones || [],
				indicesRemuneraciones: data.indicesRemuneraciones || [],
			}))
			.catch((e) => {
				catalogoCache = null;
				throw e;
			});
	return catalogoCache;
}

/** Índices con que se actualiza el MOPRE de la PBU: los dos que imprimen casi todas las liquidaciones. */
export const INDICES_PBU: { value: string; label: string; tramos: TramoIndice[] }[] = [
	{ value: "isbic", label: "ISBIC (salario básico de la industria y la construcción)", tramos: [{ indice: "isbic" }] },
	// Pauta de las tres Salas de la CSS (Sadofschi / Berardi): el MOPRE de $ 80 por el índice de salarios del INDEC de 1/2002
	// a 12/2006 y después los aumentos generales (ley 26.198, decretos 1346/07 y 279/08, ley 26.417) hasta la adquisición.
	// Reemplaza a «salarios», que dejaba el índice abierto después de 2006 (y sin datos desde 2016 daba error).
	{
		value: "badaro",
		label: "Badaro (Sadofschi / Berardi): índice de salarios de 2002 a 2006 y después los aumentos generales",
		tramos: [{ indice: "sinVariacion", hasta: "2001-12" }, { indice: "salariosIndecAnual", hasta: "2006-12" }, { indice: "aumentosAnses" }],
	},
];

/** El índice de la PBU elegido; «salarios» (cálculos guardados antes del 8/12/2026) se lee como Badaro. */
export const indicePbuDe = (valor: string) =>
	INDICES_PBU.find((i) => i.value === (valor === "salarios" ? "badaro" : valor)) || INDICES_PBU[0];

/** Opciones de la pantalla del reajuste, con los valores por defecto de BlueCorp. */
export interface OpcionesReajuste {
	falloRemuneraciones: string;
	/** Cadena de índices armada a mano (manda sobre el fallo): cada tramo rige hasta su mes (MM/AAAA); el último, abierto. */
	cadenaRemuneraciones: { indice: string; hasta: string }[];
	/** Aportes autónomos anteriores a 7/1994 por Volonté. */
	volonte: boolean;
	aniosAutonomos: AniosAutonomos;
	/** Retiro por invalidez y pensión directa: cómo se reajustan las rentas de autónomos del ingreso base. */
	metodoRentas?: "volonte" | "ripte";
	pbu: "no" | CriterioPbu;
	pbuIndice: string;
	pbu364: boolean;
	sinTopeArt9: boolean;
	sinTopeArt14: boolean;
	sinTopeArt24: boolean;
	sinTopeArt26: boolean;
	/** «Actis Caporale»: el tope corre solo si la quita no supera el 15 % (si el tope no se quita). */
	actisArt9: boolean;
	actisArt14: boolean;
	actisArt26: boolean;
	todasLasRemuneraciones: boolean;
	pap15: boolean;
	betancur: boolean;
	ampoFechaCaja: boolean;
	desagregaMismoIndice: boolean;
	falloMovilidad: string;
	piso: PisoReajuste;
	refuerzos: "no" | "reclamado" | "percibido" | "ambos";
	/** Índice de salarios (Badaro): base del primer aumento. BlueCorp: «se tomó al valor del mes inicial y no al de diciembre inmediato anterior». */
	baseISAL: "diciembreAnterior" | "mesInicial";
	/** Fecha de fallecimiento (AAAA-MM-DD) si la jubilación pasa a pensión derivada dentro del período; vacío si no. */
	pensionFecha: string;
	pensionPct: number;
	/** BlueCorp: «¿Aumento de PAP del 7/2007 en la parte proporcional de la movilidad?» (Sí = "proporcional"). */
	pap2007: "proporcional" | "general";
	confiscatoriedad: string;
	/**
	 * Tope del haber máximo (art. 9 inc. 3 Ley 24.463), como en la pantalla del reajuste de BlueCorp. No cambia el haber
	 * reajustado: se aplica en el retroactivo, que lo recibe ya elegido. Fechas AAAA-MM-DD; `topeMes` AAAA-MM.
	 */
	topeTipo: string;
	topeEvaluacion: string;
	topePorcentaje: string;
	topeMes: string;
	/** Hasta tres períodos de aplicación. */
	topePeriodos: { desde: string; hasta: string }[];
	topeMaximoBadaro: boolean;
	topeMaximoBadaroDesde: string;
	topeZonaDesdeInicio: boolean;
}

export const OPCIONES_REAJUSTE_INICIALES: OpcionesReajuste = {
	falloRemuneraciones: "",
	cadenaRemuneraciones: [],
	volonte: false,
	aniosAutonomos: "total",
	pbu: "no",
	pbuIndice: "isbic",
	pbu364: false,
	sinTopeArt9: false,
	sinTopeArt14: false,
	sinTopeArt24: false,
	sinTopeArt26: false,
	actisArt9: false,
	actisArt14: false,
	actisArt26: false,
	todasLasRemuneraciones: false,
	pap15: false,
	betancur: false,
	ampoFechaCaja: false,
	desagregaMismoIndice: false,
	falloMovilidad: "",
	piso: "minimo",
	refuerzos: "no",
	baseISAL: "diciembreAnterior",
	pensionFecha: "",
	pensionPct: 70,
	pap2007: "proporcional",
	confiscatoriedad: "",
	topeTipo: "no",
	topeEvaluacion: "cadaPeriodo",
	topePorcentaje: "",
	topeMes: "",
	topePeriodos: [{ desde: "", hasta: "" }],
	topeMaximoBadaro: false,
	topeMaximoBadaroDesde: "2002-01-01",
	topeZonaDesdeInicio: false,
};

/** AAAA-MM-DD (o AAAA-MM) → DD/MM/AAAA, el formato de las fechas del formulario del retroactivo. */
const aFormulario = (iso: string) => {
	const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(String(iso || "").trim());
	return m ? `${m[3] || "01"}/${m[2]}/${m[1]}` : "";
};

/**
 * Valores del paso 4 del retroactivo (tope del haber máximo) a partir de lo elegido en el haber reajustado. Sin tope
 * elegido no se precarga nada: el retroactivo queda como uno independiente.
 */
export function topeParaRetroactivo(o: Partial<OpcionesReajuste>): Record<string, unknown> {
	if (!o.topeTipo || o.topeTipo === "no") return {};
	const periodos = (o.topePeriodos || []).filter((p) => p && (p.desde || p.hasta)).slice(0, 3);
	const [primero, ...extra] = periodos;
	const fija = o.topeEvaluacion === "haberActual" || o.topeEvaluacion === "haberInicial" || o.topeEvaluacion === "mes";
	return {
		tipoTope: o.topeTipo,
		topeEvaluacion: o.topeEvaluacion || "cadaPeriodo",
		topeDesde: aFormulario(primero?.desde || ""),
		topeHasta: aFormulario(primero?.hasta || ""),
		topePeriodosExtra: extra.map((p) => ({ desde: aFormulario(p.desde), hasta: aFormulario(p.hasta) })),
		topeMes: o.topeEvaluacion === "mes" ? aFormulario(o.topeMes || "") : "",
		topePorcentaje: fija && o.topePorcentaje !== undefined ? o.topePorcentaje : "",
		topeMaximoBadaro: !!o.topeMaximoBadaro,
		...(o.topeMaximoBadaro ? { topeMaximoBadaroDesde: aFormulario(o.topeMaximoBadaroDesde || "") || "01/01/2002" } : {}),
		topeZonaDesdeInicio: !!o.topeZonaDesdeInicio,
	};
}

/**
 * Retiro por invalidez y pensión directa (art. 97): haber único sobre el ingreso base de 60 meses. Las opciones que solo
 * existen en la jubilación (PBU, Volonté, Betancur, promedio de 120, PAP, AMPO, topes de la PC) quedan apagadas.
 */
export function opcionesArt97(o: OpcionesReajuste): OpcionesReajuste {
	return {
		...o,
		// Volonté sí rige, mes a mes sobre las rentas de los 60 meses del ingreso base: sin elección de años
		aniosAutonomos: "total",
		pbu: "no",
		pbu364: false,
		sinTopeArt24: false,
		sinTopeArt26: false,
		actisArt9: false,
		actisArt14: false,
		actisArt26: false,
		todasLasRemuneraciones: false,
		pap15: false,
		betancur: false,
		ampoFechaCaja: false,
		pap2007: "proporcional",
	};
}

/** Bloque `reajuste` de la entrada a partir de las opciones de la pantalla (solo lo que se aparta del haber de caja). */
export function armarReajuste(o: OpcionesReajuste): ReajusteInput {
	const topes = {
		...(o.sinTopeArt9 ? { art9: false } : o.actisArt9 ? { art9: "si15" as const } : {}),
		...(o.sinTopeArt14 ? { art14: false } : o.actisArt14 ? { art14: "si15" as const } : {}),
		...(o.sinTopeArt24 ? { art24: false } : {}),
		...(o.sinTopeArt26 ? { art26: false } : o.actisArt26 ? { art26: "si15" as const } : {}),
	};
	const indicePbu = indicePbuDe(o.pbuIndice);
	// «MM/AAAA» → «AAAA-MM»; el último tramo va abierto aunque traiga fecha
	const cadena = (o.cadenaRemuneraciones || [])
		.filter((t) => t && t.indice)
		.map((t, i, l) => {
			const m = /^(\d{2})\/(\d{4})$/.exec(String(t.hasta || "").trim());
			return { indice: t.indice, ...(m && i < l.length - 1 ? { hasta: `${m[2]}-${m[1]}` } : {}) };
		});
	return {
		...(cadena.length ? { indiceRemuneraciones: cadena } : o.falloRemuneraciones ? { falloRemuneraciones: o.falloRemuneraciones } : {}),
		...(o.volonte
			? {
					autonomos: {
						volonte: true as const,
						...(o.aniosAutonomos !== "total" ? { anios: o.aniosAutonomos } : {}),
						...(o.metodoRentas === "ripte" ? { metodo: "ripte" as const } : {}),
					},
			  }
			: {}),
		...(o.pbu !== "no" ? { pbu: { tramos: indicePbu.tramos, criterio: o.pbu }, pbu364: o.pbu364 } : {}),
		...(Object.keys(topes).length ? { topes } : {}),
		...(o.todasLasRemuneraciones ? { promedio: { ventana: "todas" as const } } : {}),
		...(o.pap15 ? { papPct: 1.5 } : {}),
		...(o.betancur ? { betancur: true } : {}),
		...(o.ampoFechaCaja ? { ampoFechaCaja: true } : {}),
		...(o.desagregaMismoIndice ? { desagregaMismoIndice: true } : {}),
		movilidad: {
			...(o.falloMovilidad ? { fallo: o.falloMovilidad } : {}),
			piso: o.piso,
			...(o.refuerzos !== "no" ? { refuerzos: o.refuerzos } : {}),
			...(o.baseISAL === "mesInicial" ? { baseISAL: "mesInicial" as const } : {}),
			...(o.pap2007 === "general" ? { pap2007: "general" as const } : {}),
			...(/^\d{4}-\d{2}-\d{2}$/.test(o.pensionFecha || "") && o.pensionPct > 0 && o.pensionPct <= 100
				? { pension: { fecha: o.pensionFecha, porcentaje: o.pensionPct } }
				: {}),
		},
	};
}

/** Los parámetros del reajuste en palabras, para la planilla (solo lo que se aparta del haber de caja). */
export function parametrosDelReajuste(
	o: OpcionesReajuste,
	nombres: {
		falloRemuneraciones?: string | null;
		falloMovilidad?: string | null;
		confiscatoriedad?: string | null;
		cadenaRemuneraciones?: string[] | null;
		/** Retiro por invalidez o pensión directa (art. 97): Volonté va mes a mes sobre las rentas del ingreso base. */
		art97?: boolean;
	} = {},
): { k: string; v: string }[] {
	const PBU: Record<string, string> = {
		siempre: "Sí",
		quirogaSinReajustar: "Si la diferencia supera el 15 % (Quiroga)",
		quirogaReajustado: "Si la diferencia supera el 15 % del haber reajustado (Quiroga)",
		soule: "Fallo Soule (descuenta el 15 %)",
		vargas: "Fallo Vargas, Aníbal",
		marinati: "Fallo Marinati, Nilda Ana",
		quintana: "Fallo Quintana (15 % o más)",
	};
	const topes = [
		o.sinTopeArt9 && "art. 9",
		o.sinTopeArt14 && "art. 14 Res. SSS 6/09",
		o.sinTopeArt24 && "art. 24",
		o.sinTopeArt26 && "art. 26",
	].filter(Boolean);
	const actis = [
		!o.sinTopeArt9 && o.actisArt9 && "art. 9",
		!o.sinTopeArt14 && o.actisArt14 && "art. 14 Res. SSS 6/09",
		!o.sinTopeArt26 && o.actisArt26 && "art. 26",
	].filter(Boolean);
	const otras = [
		o.todasLasRemuneraciones && "promedio con todas las remuneraciones",
		o.pap15 && "PAP al 1,5 % desde el inicio",
		o.betancur && "fallo Betancur (70 % del promedio)",
		o.ampoFechaCaja && "AMPO a la misma fecha que el haber de caja",
		o.desagregaMismoIndice && "remuneraciones anuales desagregadas con el mismo índice",
	].filter(Boolean);
	const indicePbu = indicePbuDe(o.pbuIndice);
	const refuerzos = { no: "No", reclamado: "En el haber reclamado", percibido: "En el haber percibido", ambos: "En los dos haberes" }[
		o.refuerzos
	];
	const piso = { minimo: "Sí", minimo82: "Sí, con el 82 % del salario mínimo", sinGarantia: "No" }[o.piso];
	return [
		{
			k: "Actualización de las remuneraciones",
			v: (o.cadenaRemuneraciones || []).some((t) => t.indice)
				? (nombres.cadenaRemuneraciones || o.cadenaRemuneraciones.map((t) => t.indice)).join(" y después ") // sin flecha: la fuente del PDF no tiene ese signo y lo imprimía como apóstrofo
				: nombres.falloRemuneraciones || (o.falloRemuneraciones ? o.falloRemuneraciones : "Como ANSES (sin reajustar)"),
		},
		...(o.volonte
			? [
					{
						k: "Aportes autónomos",
						v: nombres.art97
							? o.metodoRentas === "ripte"
								? "Monto de la categoría de cada mes por RIPTE hasta 6/2008 y después los aumentos generales (hasta 6/1994, relación con el haber mínimo actualizada con el mismo índice)"
								: "Volonté: cada renta del ingreso base, por la relación entre el monto de la categoría y el haber mínimo de ese mes"
							: `Volonté (anteriores a 7/1994)${
									o.aniosAutonomos === "ultimos180" ? ", últimos 180 meses" : o.aniosAutonomos === "necesarios" ? ", años necesarios" : ""
							  }`,
					},
			  ]
			: []),
		{
			k: "Reajuste de la PBU",
			v: o.pbu === "no" ? "No" : `${PBU[o.pbu]} · ${indicePbu.label}${o.pbu364 ? " · PBU de tabla desde 3/2009" : ""}`,
		},
		{ k: "Topes que se quitan", v: topes.length ? topes.join(", ") : "Ninguno" },
		...(actis.length ? [{ k: "Topes solo si la quita no supera el 15 % (Actis Caporale)", v: actis.join(", ") }] : []),
		...(otras.length ? [{ k: "Otras decisiones", v: otras.join("; ") }] : []),
		{ k: "Movilidad", v: nombres.falloMovilidad || (o.falloMovilidad ? o.falloMovilidad : "Aumentos generales de ANSES") },
		{ k: "Haber mínimo garantizado", v: piso },
		{ k: "Refuerzos previsionales", v: refuerzos },
		...(o.baseISAL === "mesInicial" ? [{ k: "Índice de salarios", v: "Primer aumento desde el valor del mes inicial" }] : []),
		...(o.pap2007 === "general"
			? [{ k: "Aumento de la PAP de 7/2007", v: "Con los aumentos generales, fuera de la movilidad del fallo" }]
			: []),
		...(/^\d{4}-\d{2}-\d{2}$/.test(o.pensionFecha || "")
			? [{ k: "Pensión derivada", v: `${o.pensionPct} % desde el ${o.pensionFecha.split("-").reverse().join("/")}` }]
			: []),
		{ k: "Confiscatoriedad admitida", v: nombres.confiscatoriedad || (o.confiscatoriedad ? o.confiscatoriedad : "Sin confiscatoriedad") },
	];
}
