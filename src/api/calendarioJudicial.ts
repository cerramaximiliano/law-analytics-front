import axios from "axios";

// Calendario judicial de la cuenta y calculadora de plazos (9/12/2026, pedido de Estudio FS Abogados).
// Plantilla de fueros nacionales (opcional, la activa el titular o un administrador) + feriados propios.

const API = import.meta.env.VITE_BASE_URL;

export type TipoPlazo = "habiles" | "corridos";
export type TipoPropio = "feriado" | "asueto" | "sin_actividad" | "otro";

export interface DiaInhabil {
	fecha: string; // AAAA-MM-DD
	tipo: string;
	etiqueta: string;
	descripcion: string;
	fuente?: string;
	origen: "plantilla" | "propio";
	verificado: boolean;
	propioId?: string;
}

export interface FeriadoPropio {
	_id: string;
	desde: string;
	hasta: string;
	descripcion: string;
	tipo: TipoPropio;
}

/** Id de plantilla que significa «sin plantilla»: solo fines de semana y feriados del estudio. */
export const PLANTILLA_NINGUNA = "ninguna";

export interface PlantillaCalendario {
	id: string;
	nombre: string;
	descripcion: string;
	activa: boolean;
}

export interface CalendarioConfig {
	plantilla: { activa: boolean; ambito: "nacional"; nombre: string };
	/** Plantillas disponibles (10/12/2026). Un hub anterior no las manda. */
	plantillas?: PlantillaCalendario[];
	/** La primera activa de la cuenta, o null. */
	plantillaPorDefecto?: string | null;
	/** Con folderId: la de la jurisdicción de la carpeta o, si no hay, la de la cuenta. */
	plantillaSugerida?: string | null;
	porJurisdiccion?: boolean;
	propios: FeriadoPropio[];
	canManage: boolean;
	enEquipo: boolean;
}

export interface ResultadoPlazo {
	fechaNotificacion: string;
	perfeccionamiento: string;
	inicioPlazo: string;
	vencimiento: string;
	/** Con plazo de gracia pedido: día hábil siguiente al vencimiento. */
	vencimientoConGracia?: string | null;
	/** Horas de gracia y hora límite según la plantilla (null si no hay plantilla o no se pidió). */
	gracia?: { horas: number; hasta: string } | null;
	prorrogado: boolean;
	dias: number;
	tipo: TipoPlazo;
	salteados: DiaInhabil[];
	plantillaActiva: boolean;
	plantilla?: { id: string; nombre: string } | null;
	fueraDeCobertura: boolean;
	coberturaHasta: string | null;
	sinVerificar: string[];
}

export const TIPO_PROPIO_LABEL: Record<TipoPropio, string> = {
	feriado: "Feriado",
	asueto: "Asueto",
	sin_actividad: "Sin actividad en el estudio",
	otro: "Otro",
};

type Result<T> = { success: true; data: T } | { success: false; error: string };

const msg = (e: unknown, fallback: string) =>
	(axios.isAxiosError(e) && (e.response?.data as { message?: string } | undefined)?.message) || fallback;

export async function getCalendarioJudicial(
	desde: string,
	hasta: string,
	plantilla?: string,
): Promise<
	Result<{
		plantillaActiva: boolean;
		plantilla?: { id: string; nombre: string } | null;
		coberturaHasta: string | null;
		canManage: boolean;
		dias: DiaInhabil[];
	}>
> {
	try {
		const r = await axios.get(`${API}/api/calendario-judicial`, { params: { desde, hasta, ...(plantilla ? { plantilla } : {}) } });
		return { success: true, data: r.data };
	} catch (e) {
		return { success: false, error: msg(e, "No se pudo leer el calendario judicial") };
	}
}

export async function getCalendarioConfig(folderId?: string): Promise<Result<CalendarioConfig>> {
	try {
		const r = await axios.get(`${API}/api/calendario-judicial/config`, { params: folderId ? { folderId } : {} });
		return { success: true, data: r.data.config };
	} catch (e) {
		return { success: false, error: msg(e, "No se pudo leer la configuración del calendario") };
	}
}

export async function setPlantillaActiva(activa: boolean, id = "pjn"): Promise<Result<CalendarioConfig>> {
	try {
		const r = await axios.put(`${API}/api/calendario-judicial/config/plantilla`, { id, activa });
		return { success: true, data: r.data.config };
	} catch (e) {
		return { success: false, error: msg(e, "No se pudo cambiar la plantilla") };
	}
}

export async function addFeriadoPropio(body: Omit<FeriadoPropio, "_id">): Promise<Result<CalendarioConfig>> {
	try {
		const r = await axios.post(`${API}/api/calendario-judicial/config/propios`, body);
		return { success: true, data: r.data.config };
	} catch (e) {
		return { success: false, error: msg(e, "No se pudo agregar el feriado") };
	}
}

export async function updateFeriadoPropio(id: string, body: Partial<Omit<FeriadoPropio, "_id">>): Promise<Result<CalendarioConfig>> {
	try {
		const r = await axios.put(`${API}/api/calendario-judicial/config/propios/${id}`, body);
		return { success: true, data: r.data.config };
	} catch (e) {
		return { success: false, error: msg(e, "No se pudo guardar el feriado") };
	}
}

export async function deleteFeriadoPropio(id: string): Promise<Result<CalendarioConfig>> {
	try {
		const r = await axios.delete(`${API}/api/calendario-judicial/config/propios/${id}`);
		return { success: true, data: r.data.config };
	} catch (e) {
		return { success: false, error: msg(e, "No se pudo borrar el feriado") };
	}
}

export async function calcularPlazo(body: {
	fecha: string;
	dias: number;
	tipo: TipoPlazo;
	/** Id de plantilla o PLANTILLA_NINGUNA; sin esto, la activa de la cuenta. */
	plantilla?: string;
	/** Sumar el plazo de gracia (primeras horas del día hábil siguiente). */
	gracia?: boolean;
}): Promise<Result<ResultadoPlazo>> {
	try {
		const r = await axios.post(`${API}/api/calendario-judicial/calcular`, body);
		return { success: true, data: r.data.resultado };
	} catch (e) {
		return { success: false, error: msg(e, "No se pudo calcular el plazo") };
	}
}

// ── Fechas como día calendario (AAAA-MM-DD), sin pasar por zonas horarias ────────────────────────────

export const toDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const addDaysStr = (day: string, n: number) => {
	const [y, m, d] = day.split("-").map(Number);
	return toDay(new Date(y, m - 1, d + n));
};

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
/** «lunes 14/12/2026» */
export const formatDia = (day: string, { conDia = true } = {}) => {
	const [y, m, d] = day.split("-").map(Number);
	const f = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
	return conDia ? `${DIAS[new Date(y, m - 1, d).getDay()]} ${f}` : f;
};

const esFinde = (day: string) => {
	const [y, m, d] = day.split("-").map(Number);
	const w = new Date(y, m - 1, d).getDay();
	return w === 0 || w === 6;
};
/** true si `b` es el día siguiente a `a` o entre ambos solo hay sábados y domingos. */
function soloFinDeSemanaEntre(a: string, b: string) {
	for (let d = addDaysStr(a, 1); d < b; d = addDaysStr(d, 1)) if (!esFinde(d)) return false;
	return b > a;
}

/** Agrupa días consecutivos con la misma descripción (las ferias) en tramos [desde, hasta]. */
export function agruparTramos(dias: DiaInhabil[]): Array<DiaInhabil & { hasta: string }> {
	const out: Array<DiaInhabil & { hasta: string }> = [];
	for (const d of dias) {
		const prev = out[out.length - 1];
		if (prev && prev.descripcion === d.descripcion && prev.origen === d.origen && soloFinDeSemanaEntre(prev.hasta, d.fecha))
			prev.hasta = d.fecha;
		else out.push({ ...d, hasta: d.fecha });
	}
	return out;
}

/** Opciones del selector de calendario: las plantillas del hub más «sin plantilla». */
export function opcionesDePlantilla(config: CalendarioConfig | null): Array<{ id: string; nombre: string }> {
	const lista =
		config?.plantillas?.map((p) => ({ id: p.id, nombre: p.nombre })) ?? (config ? [{ id: "pjn", nombre: config.plantilla.nombre }] : []);
	return [...lista, { id: PLANTILLA_NINGUNA, nombre: "Sin plantilla (solo feriados del estudio)" }];
}

/** Plantilla que arranca seleccionada: la sugerida para la carpeta, la de la cuenta, o ninguna. */
export const plantillaInicial = (config: CalendarioConfig | null): string =>
	config?.plantillaSugerida ??
	config?.plantillaPorDefecto ??
	(config && config.plantillas === undefined && config.plantilla.activa ? "pjn" : PLANTILLA_NINGUNA);
