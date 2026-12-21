// Cliente del haber reajustado del hub (POST /api/previsional/haber-reajustado/calcular,
// law-analytics-server/controllers/haberReajustadoController.js): el haber de caja con los parámetros de la sentencia.
import type { ReajusteMotorPdf } from "components/calculator/HaberCajaPDF";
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
	/** `excedente: false`: la PBU reajustada sin el excedente de 30 años del art. 20 inc. b (por defecto lo lleva). */
	pbu?: { tramos: TramoIndice[]; criterio: CriterioPbu; excedente?: false };
	pbu364?: boolean;
	/**
	 * false = tope eliminado; "si15" = el tope corre solo si la quita no supera el 15 %; "descuenta15" = si la supera se
	 * descuenta el 15 %; "menos15dif" = se descuenta el 15 % de lo que excede el tope; `simultaneos: true` lo aplica.
	 */
	topes?: {
		art9?: boolean | "si15" | "descuenta15";
		art14?: boolean | "si15";
		/** Tope del excedente de 45 años de aportes en la PBU (art. 20). */
		art20?: boolean;
		art24?: boolean;
		art26?: boolean | "si15" | "descuenta15" | "menos15dif";
		simultaneos?: boolean | "si15";
		/** El máximo del art. 9 sigue desde 12/2001 la movilidad del haber máximo por Badaro. */
		maximoImponibleBadaro?: boolean;
		haberMaximo?: boolean;
	};
	promedio?: { ventana: "todas" | "ultimos120" };
	/**
	 * Informa la deuda de aportes por remuneraciones superiores al tope del art. 9 (11 % de la diferencia). Con el objeto:
	 * la diferencia actualizada por el índice de las remuneraciones y/o con intereses hasta la fecha de cierre.
	 */
	deudaAportes?: boolean | { ajustaPorIndice?: true; intereses?: { cierre: string } };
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
	autonomos?: {
		volonte: true;
		anios?: AniosAutonomos;
		metodo?: "ripte";
		/** Aportes desde 7/1994: "volonte" = Volonté en todo el período; "isbic" = rentas por ISBIC hasta 2/2009 y aumentos. */
		posteriores?: "volonte" | "isbic" | "isbicSolo" | "ripte" | "anses";
		/** Actis Caporale sobre las rentas actualizadas (fallo «Lichtenstein»): solo con los posteriores por un índice. */
		lichtenstein?: true;
		/** Aportes con moratoria: por defecto el método de ANSES. */
		moratoria?: "junio1994" | "volonte";
		/** Haber mínimo de junio de 1994 por este índice en lugar del haber mínimo de la adquisición. */
		base?: "isbic" | "isbicAumentos" | "badaro" | "ripte";
		/** false = la relación de Volonté menor a 1 se deja como sale (por defecto se iguala a 1). */
		pisoMinimo?: false;
		/** Aportes anteriores a 1969: el menor haber mínimo de las tres cajas en lugar del de la caja del aporte. */
		minimoAnterior1969?: "menor";
	};
}

/** Estado de un tope en el haber reajustado (`reajuste.topesEstado` del hub). */
export interface TopeEstado {
	clave: "art9" | "art14" | "simultaneos" | "art20" | "art24" | "art26";
	opcion: "aplica" | "elimina" | "si15" | "descuenta15" | "menos15dif";
	alcanza: number;
	aplicado: number;
	/** Meses (o 1 en la PC) que recibieron el descuento del 15 % en lugar del tope. */
	descontado?: number;
	estado: "aplicado" | "eliminado" | "descontado" | "parcial" | "noSupera";
}

export type AniosAutonomos = "total" | "ultimos180" | "mejores180" | "necesarios";
/** `volonte1994` es el nombre anterior de `junio1994` (cálculos guardados): se lee igual. */
export type ModoMoratoria = "anses" | "junio1994" | "volonte" | "volonte1994";
export type AutonomosPosteriores = "rentas" | "volonte" | "isbic" | "isbicSolo" | "ripte" | "anses";
/** Haber mínimo que multiplica la relación de Volonté: el de la adquisición o el de junio de 1994 por un índice. */
export type BaseVolonte = "fad" | "isbic" | "isbicAumentos" | "badaro" | "ripte";

export type AutonomosReajustados = NonNullable<ReajusteMotorPdf["autonomos"]>;
export type AnalisisPbu = NonNullable<NonNullable<ReajusteMotorPdf["pbu"]>["analisis"]>;

export interface HaberReajustadoResultado extends HaberCajaResultado {
	reajuste?: {
		topesEstado?: TopeEstado[] | null;
		deudaAportes?: DeudaAportes | null;
		pbu?: {
			criterio: string;
			sinReajustar: number;
			reajustada: number;
			mopreReajustado: number;
			aplicada: boolean;
			/** Demostración del 15 % como la imprime BlueCorp (cuadro «Reajuste del MOPRE para la PBU» y párrafos). */
			analisis?: AnalisisPbu | null;
		} | null;
		/** Detalle del reajuste de los autónomos: Volonté por período, posteriores a 6/1994, moratoria y el promedio ponderado. */
		autonomos?: AutonomosReajustados | null;
		/** «Análisis de confiscatoriedades»: haber inicial y a la fecha contra la caja, y el aviso del haber máximo. */
		confiscatoriedades?: ReajusteMotorPdf["confiscatoriedades"];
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
	/** Aportes autónomos desde 7/1994: como rentas (fórmula por defecto), por Volonté en todo el período o por ISBIC y aumentos. */
	autonomosPosteriores: AutonomosPosteriores;
	baseVolonte?: BaseVolonte;
	/** Volonté: la relación de un mes menor a 1 se iguala a 1 (como BlueCorp); false la deja como sale. */
	pisoVolonte: boolean;
	/** Retiro por invalidez y pensión directa: cómo se reajustan las rentas de autónomos del ingreso base. */
	metodoRentas?: "volonte" | "ripte";
	pbu: "no" | CriterioPbu;
	pbuIndice: string;
	pbu364: boolean;
	/**
	 * BlueCorp «Se calculó la PBU sin el porcentaje excedente de 30 años»: la PBU reajustada sin el 1 % por año sobre 30
	 * (art. 20 inc. b). Por defecto lo lleva, como la PBU de la caja; algunos juzgados lo sacan si la sentencia no lo ordena.
	 */
	pbuSinExcedente?: boolean;
	sinTopeArt9: boolean;
	sinTopeArt14: boolean;
	sinTopeArt24: boolean;
	sinTopeArt26: boolean;
	/** Tope del art. 20: no más de 15 años de excedente sobre los 30 en la PBU (45 años de aportes). */
	sinTopeArt20?: boolean;
	/** Volonté, aportes anteriores a 1969: haber mínimo de la caja del aporte (por defecto) o el menor de las tres cajas. */
	minimo1969?: "caja" | "menor";
	/** Aportes pagados con moratoria (períodos marcados en el haber de caja): cómo entran al promedio de rentas. */
	moratoria?: ModoMoratoria;
	/** BlueCorp «¿Actualiza la remuneración máxima sujeta a aportes (Arts. 9 y 25) por Badaro?». */
	maximoImponibleBadaro?: boolean;
	/** BlueCorp «¿Calcula deuda por aportes por remuneración superior al tope?». */
	deudaAportes?: boolean;
	/** BlueCorp «¿Ajusta las diferencias de aportes por el índice de ajuste de las remuneraciones?». */
	deudaAjustaPorIndice?: boolean;
	/** Fecha de cierre (AAAA-MM-DD) de los intereses de la deuda de aportes, a tasa pasiva BCRA; vacío = sin intereses. */
	deudaInteresesCierre?: string;
	/** BlueCorp «¿Aplica el Actis Caporale sobre las rentas actualizadas? (fallo Lichtenstein)». */
	lichtenstein?: boolean;
	/** Tope conjunto por servicios simultáneos (Dec. 679/95): eliminado por defecto, como el haber reajustado de BlueCorp. */
	sinTopeSimultaneos: boolean;
	/**
	 * BlueCorp «¿Aplica el tope por aportes simultáneos entre Remuneraciones y Rentas?» (Sí por defecto): con los aportes
	 * desde 7/1994 «según tablas de ANSES», la renta de los meses que con la remuneración superan el máximo entra reducida.
	 */
	sinTopeSimultaneosRentas?: boolean;
	/** «Actis Caporale»: el tope corre solo si la quita no supera el 15 % (si el tope no se quita). */
	actisArt9: boolean;
	actisArt14: boolean;
	actisArt26: boolean;
	actisSimultaneos: boolean;
	/** Opciones intermedias de BlueCorp: «Desc. al 15%» (arts. 9 y 26) y «-15% de la Dif» (art. 26). Mandan sobre `actis…`. */
	modoArt9?: "" | "descuenta15";
	modoArt26?: "" | "descuenta15" | "menos15dif";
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
	autonomosPosteriores: "rentas",
	baseVolonte: "fad",
	pisoVolonte: true,
	pbu: "no",
	pbuIndice: "isbic",
	pbu364: false,
	pbuSinExcedente: false,
	sinTopeArt9: false,
	sinTopeArt14: false,
	sinTopeArt24: false,
	sinTopeArt26: false,
	sinTopeArt20: false,
	maximoImponibleBadaro: false,
	deudaAportes: false,
	minimo1969: "caja",
	moratoria: "anses",
	sinTopeSimultaneos: true,
	actisArt9: false,
	actisArt14: false,
	actisArt26: false,
	actisSimultaneos: false,
	modoArt9: "",
	modoArt26: "",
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
		autonomosPosteriores: "rentas",
		baseVolonte: "fad",
		pbu: "no",
		pbu364: false,
		pbuSinExcedente: false,
		sinTopeArt20: false,
		sinTopeArt24: false,
		sinTopeArt26: false,
		actisArt9: false,
		actisArt14: false,
		actisArt26: false,
		actisSimultaneos: false,
		modoArt9: "",
		modoArt26: "",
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
		...(o.sinTopeArt9 ? { art9: false } : o.modoArt9 ? { art9: o.modoArt9 } : o.actisArt9 ? { art9: "si15" as const } : {}),
		...(o.sinTopeArt14 ? { art14: false } : o.actisArt14 ? { art14: "si15" as const } : {}),
		...(o.sinTopeArt20 ? { art20: false } : {}),
		...(o.sinTopeArt24 ? { art24: false } : {}),
		...(o.sinTopeArt26 ? { art26: false } : o.modoArt26 ? { art26: o.modoArt26 } : o.actisArt26 ? { art26: "si15" as const } : {}),
		// siempre explícito: el hub, sin el dato, sigue al programa (BlueCorp no lo aplica, ANSES sí)
		simultaneos: o.sinTopeSimultaneos !== false ? false : o.actisSimultaneos ? ("si15" as const) : true,
		// BlueCorp «¿Aplica el tope por aportes simultáneos entre Remuneraciones y Rentas?»: Sí por defecto
		...(o.sinTopeSimultaneosRentas ? { simultaneosRentas: false as const } : {}),
		...(o.maximoImponibleBadaro ? { maximoImponibleBadaro: true } : {}),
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
						...(o.autonomosPosteriores && o.autonomosPosteriores !== "rentas" ? { posteriores: o.autonomosPosteriores } : {}),
						...(o.baseVolonte && o.baseVolonte !== "fad" ? { base: o.baseVolonte } : {}),
						...(o.pisoVolonte === false ? { pisoMinimo: false as const } : {}),
						...(o.minimo1969 === "menor" ? { minimoAnterior1969: "menor" as const } : {}),
						...(o.moratoria && o.moratoria !== "anses"
							? { moratoria: o.moratoria === "volonte1994" ? ("junio1994" as const) : o.moratoria }
							: {}),
						...(o.lichtenstein && rentasPorIndice(o) ? { lichtenstein: true as const } : {}),
					},
			  }
			: {}),
		...(o.pbu !== "no"
			? {
					pbu: { tramos: indicePbu.tramos, criterio: o.pbu, ...(o.pbuSinExcedente ? { excedente: false as const } : {}) },
					pbu364: o.pbu364,
			  }
			: {}),
		topes,
		...(o.deudaAportes ? { deudaAportes: deudaAportesDe(o) } : {}),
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

/** Los topes del haber inicial, en el orden y con el nombre con que los imprime BlueCorp. */
const TOPES_REAJUSTE: { clave: TopeEstado["clave"]; k: string; porMes: boolean; soloJubilacion?: boolean }[] = [
	{ clave: "art9", k: "Tope de la remuneración sujeta a aportes (arts. 9 y 25)", porMes: true },
	{ clave: "art14", k: "Tope de la remuneración actualizada (art. 14 Res. SSS 6/09)", porMes: true },
	{ clave: "simultaneos", k: "Tope de las remuneraciones simultáneas (Dec. 679/95)", porMes: true, soloJubilacion: true },
	{ clave: "art20", k: "Tope del excedente de 45 años de aportes en la PBU (art. 20)", porMes: false, soloJubilacion: true },
	{ clave: "art24", k: "Tope de 35 años de la PC (art. 24)", porMes: false, soloJubilacion: true },
	{ clave: "art26", k: "Tope de la PC máxima (art. 26)", porMes: false, soloJubilacion: true },
];

/** Opción elegida para cada tope en la pantalla. */
export function opcionDeTope(o: OpcionesReajuste, clave: TopeEstado["clave"]): TopeEstado["opcion"] {
	const [sin, actis, modo] = (
		{
			art9: [o.sinTopeArt9, o.actisArt9, o.modoArt9],
			art14: [o.sinTopeArt14, o.actisArt14],
			simultaneos: [o.sinTopeSimultaneos !== false, o.actisSimultaneos],
			art20: [!!o.sinTopeArt20, false],
			art24: [o.sinTopeArt24, false],
			art26: [o.sinTopeArt26, o.actisArt26, o.modoArt26],
		} as Record<string, [boolean, boolean, (TopeEstado["opcion"] | "")?]>
	)[clave];
	return sin ? "elimina" : modo || (actis ? "si15" : "aplica");
}

/**
 * Una línea por tope con la opción elegida y, si viene el cálculo, lo que pasó («Se aplicó / Se eliminó / No supera el
 * tope», como la carátula de BlueCorp). En el art. 97 solo corren los topes de las remuneraciones.
 */
function lineasDeTopes(o: OpcionesReajuste, estados: TopeEstado[] | null | undefined, art97: boolean): { k: string; v: string }[] {
	const meses = (n: number) => (n === 1 ? "1 mes" : `${n} meses`);
	return TOPES_REAJUSTE.filter((t) => !(art97 && t.soloJubilacion)).map((t) => {
		const opcion = opcionDeTope(o, t.clave);
		const e = (estados || []).find((x) => x.clave === t.clave && x.opcion === opcion);
		const elegido = {
			aplica: "Se aplica",
			elimina: "Se elimina siempre",
			si15: "Se elimina solo si la quita supera el 15 %",
			descuenta15: "Se aplica si la quita no supera el 15 %; si la supera, se descuenta el 15 %",
			menos15dif: "Se descuenta el 15 % de lo que excede el tope",
		}[opcion];
		if (!e) return { k: t.k, v: elegido };
		const alcance = t.porMes ? ` (${meses(e.alcanza)})` : "";
		const descontado = e.descontado || 0;
		if (e.estado === "noSupera")
			return { k: t.k, v: `No supera el tope. Opción elegida: ${elegido.charAt(0).toLowerCase()}${elegido.slice(1)}` };
		if (opcion === "aplica") return { k: t.k, v: `Se aplicó${alcance}` };
		if (opcion === "elimina") return { k: t.k, v: `Se eliminó siempre${t.porMes ? ` (alcanzaba ${meses(e.alcanza)})` : ""}` };
		if (opcion === "menos15dif") return { k: t.k, v: "Se descontó el 15 % de lo que excede el tope" };
		if (opcion === "descuenta15") {
			if (!descontado) return { k: t.k, v: `Se aplicó: la quita no supera el 15 %${alcance}` };
			if (!e.aplicado)
				return { k: t.k, v: `Se descontó el 15 %: la quita del tope supera el 15 %${t.porMes ? ` (${meses(descontado)})` : ""}` };
			return {
				k: t.k,
				v: `Se aplicó en ${meses(e.aplicado)} y se descontó el 15 % en ${meses(descontado)}, donde la quita supera el 15 %`,
			};
		}
		if (e.estado === "eliminado") return { k: t.k, v: `Se eliminó: la quita supera el 15 %${alcance}` };
		if (e.estado === "aplicado") return { k: t.k, v: `Se aplicó: la quita no supera el 15 %${alcance}` };
		return {
			k: t.k,
			v: `Se eliminó en ${meses(e.alcanza - e.aplicado)}, donde la quita supera el 15 %, y se aplicó en ${meses(e.aplicado)}`,
		};
	});
}

/** Deuda de aportes por remuneraciones sobre el tope del art. 9, como la devuelve el servidor. */
export interface DeudaAportes {
	alicuota: number;
	meses: number;
	total: number;
	ajustaPorIndice?: boolean;
	intereses?: { cierre: string; tasa: string | null; total: number };
	totalConIntereses?: number;
}

/** Los aportes desde 7/1994 van por un índice (ni por las tablas de ANSES ni todo el período por Volonté). */
export const rentasPorIndice = (o: Pick<OpcionesReajuste, "volonte" | "autonomosPosteriores">): boolean =>
	!!o.volonte && o.autonomosPosteriores !== "anses" && o.autonomosPosteriores !== "volonte";

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

function deudaAportesDe(o: OpcionesReajuste): true | { ajustaPorIndice?: true; intereses?: { cierre: string } } {
	const cierre = (o.deudaInteresesCierre || "").trim();
	const conIntereses = FECHA_ISO.test(cierre);
	if (!o.deudaAjustaPorIndice && !conIntereses) return true;
	return { ...(o.deudaAjustaPorIndice ? { ajustaPorIndice: true as const } : {}), ...(conIntereses ? { intereses: { cierre } } : {}) };
}

const fechaAR = (iso: string): string => iso.split("-").reverse().join("/");
const pesosAR = (n: number): string => `$ ${n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Cómo se valúa la deuda de aportes: histórica o por el índice, y los intereses si se pidieron. */
export function detalleDeuda(
	o: Pick<OpcionesReajuste, "deudaAjustaPorIndice" | "deudaInteresesCierre">,
	deuda?: Pick<DeudaAportes, "intereses" | "totalConIntereses"> | null,
): string {
	const base = o.deudaAjustaPorIndice ? "actualizada por el índice de las remuneraciones" : "a valores históricos";
	if (deuda?.intereses) {
		return `${base}; intereses a tasa pasiva BCRA hasta el ${fechaAR(deuda.intereses.cierre)}: ${pesosAR(deuda.intereses.total)}${
			deuda.totalConIntereses !== undefined ? `; total ${pesosAR(deuda.totalConIntereses)}` : ""
		}`;
	}
	const cierre = (o.deudaInteresesCierre || "").trim();
	return FECHA_ISO.test(cierre) ? `${base}, con intereses a tasa pasiva BCRA hasta el ${fechaAR(cierre)}` : `${base}, sin intereses`;
}

/** Aportes autónomos: siempre lo que se eligió para los anteriores y los posteriores a 7/1994, los años y la relación menor a 1. */
function lineasDeAutonomos(
	o: OpcionesReajuste,
	art97: boolean,
	tieneAutonomos: boolean,
	tieneMoratoria = false,
): { k: string; v: string }[] {
	if (!o.volonte) return tieneAutonomos ? [{ k: "Aportes autónomos", v: "Sin reajustar (rentas del haber de caja)" }] : [];
	const piso = {
		k: "Relación de Volonté menor a 1",
		v: o.pisoVolonte === false ? "Se deja el porcentaje que resulta" : "Se iguala a 1 (el mes vale al menos un haber mínimo)",
	};
	if (art97)
		return o.metodoRentas === "ripte"
			? [
					{
						k: "Aportes autónomos",
						v: "Monto de la categoría de cada mes por RIPTE hasta 6/2008 y después los aumentos generales (hasta 6/1994, relación con el haber mínimo actualizada con el mismo índice)",
					},
			  ]
			: [
					{
						k: "Aportes autónomos",
						v: "Volonté: cada renta del ingreso base, por la relación entre el monto de la categoría y el haber mínimo de ese mes",
					},
			  ];
	const INDICE: Record<string, string> = {
		isbic: "ISBIC",
		isbicSolo: "ISBIC",
		isbicAumentos: "ISBIC hasta 2/2009 y después los aumentos generales",
		badaro: "sin variación hasta 12/2001, índice de salarios hasta 12/2006 y después los aumentos generales",
		ripte: "RIPTE hasta 6/2008 y después los aumentos generales",
	};
	const base = o.baseVolonte && o.baseVolonte !== "fad" ? o.baseVolonte : null;
	const volonte = `relación entre el monto de la categoría y el haber mínimo de cada mes (Volonté), por ${
		base
			? `el haber mínimo de junio de 1994 actualizado a la adquisición del derecho: ${INDICE[base]}`
			: "el haber mínimo a la adquisición del derecho"
	}`;
	const posteriores = o.autonomosPosteriores || "rentas";
	const metodo =
		posteriores === "volonte"
			? `Todo el período: ${volonte}`
			: `Hasta 6/1994: ${volonte}. Desde 7/1994: ${
					posteriores === "anses"
						? "renta de la categoría según las tablas de ANSES, sin reajustar"
						: `renta de la categoría de cada mes, ${
								INDICE[posteriores === "isbic" ? "isbicAumentos" : posteriores === "rentas" ? "badaro" : posteriores]
						  }`
			  }`;
	const anios = {
		total: "Todos los años aportados (Makler)",
		ultimos180: "Los últimos 180 meses (Rodríguez)",
		mejores180: "Los mejores 180 meses",
		necesarios: "Los años necesarios (Makler)",
	}[o.aniosAutonomos];
	return [
		{ k: "Aportes autónomos", v: metodo },
		{ k: "Años de autónomos", v: anios },
		piso,
		...(o.minimo1969 === "menor" ? [{ k: "Aportes anteriores a 1969", v: "Con el menor haber mínimo de las tres cajas" }] : []),
		...(tieneMoratoria
			? [
					{
						k: "Aportes pagados con moratoria",
						v: {
							anses: "Promedio de rentas conforme el método de ANSES",
							junio1994: "A valor histórico (hasta 6/1994, el valor de la categoría a junio de 1994)",
							volonte: "Reajustados por Volonté, como el resto",
							volonte1994: "A valor histórico (hasta 6/1994, el valor de la categoría a junio de 1994)",
						}[o.moratoria || "anses"],
					},
			  ]
			: []),
	];
}

/** Haber máximo (art. 9 inc. 3 Ley 24.463): lo elegido en la pantalla, que se aplica en el retroactivo. */
function lineaHaberMaximo(o: OpcionesReajuste): { k: string; v: string }[] {
	const tipo = {
		no: "No se aplica",
		si: "Se aplica",
		actis_caporale_menor_15: "Se aplica solo si la diferencia con el haber reclamado es menor al 15 % (Actis Caporale)",
		actis_caporale_menor_15_sino_descuenta:
			"Se aplica si la diferencia es menor al 15 %; si es mayor, se descuenta el 15 % (Actis Caporale)",
	}[o.topeTipo || "no"];
	if (!tipo) return [];
	const evaluacion =
		o.topeTipo && o.topeTipo !== "no"
			? {
					cadaPeriodo: ", mes a mes",
					haberActual: ", medido en el haber actual",
					haberInicial: ", medido en el haber inicial",
					mes: ", medido en un mes elegido",
			  }[o.topeEvaluacion || "cadaPeriodo"] || ""
			: "";
	return [{ k: "Haber máximo (art. 9 inc. 3 Ley 24.463)", v: `${tipo}${evaluacion}` }];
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
		/** Estado de cada tope según el cálculo (`reajuste.topesEstado`): sin él se imprime solo la opción elegida. */
		topesEstado?: TopeEstado[] | null;
		/** El haber de caja tiene aportes autónomos: el parámetro de autónomos se imprime aunque no se reajusten. */
		tieneAutonomos?: boolean;
		/** Hay períodos de autónomos marcados como moratoria. */
		tieneMoratoria?: boolean;
		/** Deuda de aportes calculada (`reajuste.deudaAportes`). */
		deudaAportes?: Pick<DeudaAportes, "meses" | "total" | "ajustaPorIndice" | "intereses" | "totalConIntereses"> | null;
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
	const topes = lineasDeTopes(o, nombres.topesEstado, !!nombres.art97);
	const otras = [
		o.todasLasRemuneraciones && "promedio con todas las remuneraciones",
		o.pap15 && "PAP al 1,5 % desde el inicio",
		o.betancur && "fallo Betancur (70 % del promedio)",
		o.ampoFechaCaja && "AMPO a la misma fecha que el haber de caja",
		o.desagregaMismoIndice && "remuneraciones anuales desagregadas con el mismo índice",
		o.volonte &&
			o.autonomosPosteriores === "anses" &&
			o.sinTopeSimultaneosRentas &&
			"sin el tope por aportes simultáneos entre remuneraciones y rentas",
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
		...lineasDeAutonomos(o, !!nombres.art97, !!nombres.tieneAutonomos, !!nombres.tieneMoratoria),
		{
			k: "Reajuste de la PBU",
			v:
				o.pbu === "no"
					? "No"
					: `${PBU[o.pbu]} · ${indicePbu.label} · ${o.pbuSinExcedente ? "sin" : "con"} el excedente de 30 años (art. 20 inc. b)${
							o.pbu364 ? " · PBU de tabla desde 3/2009" : ""
					  }`,
		},
		...topes,
		...(o.maximoImponibleBadaro
			? [
					{
						k: "Remuneración máxima sujeta a aportes (arts. 9 y 25)",
						v: "Actualizada desde 12/2001 con la movilidad del haber máximo por Badaro",
					},
			  ]
			: []),
		...(o.deudaAportes
			? [
					{
						k: "Deuda de aportes por remuneraciones superiores al tope del art. 9",
						v: nombres.deudaAportes
							? `$ ${nombres.deudaAportes.total.toLocaleString("es-AR", {
									minimumFractionDigits: 2,
									maximumFractionDigits: 2,
							  })} (11 % de la diferencia en ${nombres.deudaAportes.meses} ${
									nombres.deudaAportes.meses === 1 ? "mes" : "meses"
							  }, ${detalleDeuda(o, nombres.deudaAportes)})`
							: `Se calcula (11 % de la diferencia, ${detalleDeuda(o)})`,
					},
			  ]
			: []),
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
		...lineaHaberMaximo(o),
	];
}
