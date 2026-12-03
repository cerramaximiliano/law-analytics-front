// Cliente del haber reajustado del hub (POST /api/previsional/haber-reajustado/calcular,
// law-analytics-server/controllers/haberReajustadoController.js): el haber de caja con los parámetros de la sentencia.
import axios from "utils/axios";
import type { HaberCajaInput, HaberCajaResultado } from "services/haberCajaService";
import type { RetroactivoInput } from "services/previsionalService";

/** Tramo de un índice: rige hasta `hasta` (AAAA-MM); el último va abierto. */
export interface TramoIndice {
	indice: string;
	hasta?: string;
	porcentaje?: number;
}

export type CriterioPbu = "siempre" | "quirogaSinReajustar" | "quirogaReajustado" | "soule" | "vargas" | "marinati";
export type PisoReajuste = "minimo" | "minimo82" | "sinGarantia";

/** Bloque `reajuste` de la entrada (ver `calcularHaberReajustado` en el hub). */
export interface ReajusteInput {
	falloRemuneraciones?: string;
	indiceRemuneraciones?: TramoIndice[];
	pbu?: { tramos: TramoIndice[]; criterio: CriterioPbu };
	pbu364?: boolean;
	topes?: { art9?: boolean; art14?: boolean; art24?: boolean; art26?: boolean; haberMaximo?: boolean };
	promedio?: { ventana: "todas" | "ultimos120" };
	papPct?: number;
	betancur?: boolean;
	ampoFechaCaja?: boolean;
	desagregaMismoIndice?: boolean;
	movilidad?: { fallo?: string; tramos?: TramoIndice[]; piso?: PisoReajuste; refuerzos?: "reclamado" | "percibido" | "ambos" };
}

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
	{
		value: "salarios",
		label: "Sin variación hasta 12/2001 y después el índice de salarios del INDEC",
		tramos: [{ indice: "sinVariacion", hasta: "2001-12" }, { indice: "salariosIndecAnual" }],
	},
];

/** Opciones de la pantalla del reajuste, con los valores por defecto de BlueCorp. */
export interface OpcionesReajuste {
	falloRemuneraciones: string;
	pbu: "no" | CriterioPbu;
	pbuIndice: string;
	pbu364: boolean;
	sinTopeArt9: boolean;
	sinTopeArt14: boolean;
	sinTopeArt24: boolean;
	sinTopeArt26: boolean;
	todasLasRemuneraciones: boolean;
	pap15: boolean;
	betancur: boolean;
	ampoFechaCaja: boolean;
	desagregaMismoIndice: boolean;
	falloMovilidad: string;
	piso: PisoReajuste;
	refuerzos: "no" | "reclamado" | "percibido" | "ambos";
	confiscatoriedad: string;
}

export const OPCIONES_REAJUSTE_INICIALES: OpcionesReajuste = {
	falloRemuneraciones: "",
	pbu: "no",
	pbuIndice: "isbic",
	pbu364: false,
	sinTopeArt9: false,
	sinTopeArt14: false,
	sinTopeArt24: false,
	sinTopeArt26: false,
	todasLasRemuneraciones: false,
	pap15: false,
	betancur: false,
	ampoFechaCaja: false,
	desagregaMismoIndice: false,
	falloMovilidad: "",
	piso: "minimo",
	refuerzos: "no",
	confiscatoriedad: "",
};

/** Bloque `reajuste` de la entrada a partir de las opciones de la pantalla (solo lo que se aparta del haber de caja). */
export function armarReajuste(o: OpcionesReajuste): ReajusteInput {
	const topes = {
		...(o.sinTopeArt9 ? { art9: false } : {}),
		...(o.sinTopeArt14 ? { art14: false } : {}),
		...(o.sinTopeArt24 ? { art24: false } : {}),
		...(o.sinTopeArt26 ? { art26: false } : {}),
	};
	const indicePbu = INDICES_PBU.find((i) => i.value === o.pbuIndice) || INDICES_PBU[0];
	return {
		...(o.falloRemuneraciones ? { falloRemuneraciones: o.falloRemuneraciones } : {}),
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
		},
	};
}
