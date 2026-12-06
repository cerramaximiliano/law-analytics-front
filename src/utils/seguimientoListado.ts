// Columnas de seguimiento en los listados de carpetas (4/12/2026, pedido de Estudio FS): la última anotación de cada
// categoría del estudio (Procesal, Extraprocesal, Pendiente…) en cada carpeta, en un solo listado. Las categorías las
// define cada cuenta: las columnas salen de ahí. Lo usan el diálogo «Exportar» de Mis Carpetas y Listados (Análisis).
import axios from "axios";
import dayjs from "utils/dayjs-config";

export interface TipoSeguimiento {
	_id: string;
	nombre: string;
	letra?: string;
	color?: string;
}

export interface UltimaAnotacion {
	fecha: string | null;
	texto: string;
	autor?: string;
}

/** Por carpeta: última anotación por id de categoría («sin» = anotaciones sin categoría). */
export type AnotacionesPorCarpeta = Record<string, Record<string, UltimaAnotacion>>;

const API = import.meta.env.VITE_BASE_URL;
const PREFIJO = "seg:";
// El cuerpo del pedido tiene tope en el hub: los ids van en tandas.
const TANDA = 2000;
/** En el PDF el texto se recorta para que una anotación larga no ocupe media hoja; en la planilla va completo. */
export const MAX_TEXTO_PDF = 220;
const PESO_PDF = 2.6;

export const columnasSeguimiento = (tipos: TipoSeguimiento[]): { id: string; label: string }[] =>
	tipos.map((t) => ({ id: `${PREFIJO}${t._id}`, label: `Último ${t.nombre}` }));

/** Anchos relativos de las columnas de seguimiento en el PDF (texto largo). */
export const pesosSeguimiento = (tipos: TipoSeguimiento[]): Record<string, number> =>
	Object.fromEntries(tipos.map((t) => [`${PREFIJO}${t._id}`, PESO_PDF]));

/** «03/12/2026 — Subí escrito». Vacío si la carpeta no tiene anotaciones de esa categoría. */
export const celdaSeguimiento = (a: UltimaAnotacion | undefined, max?: number): string => {
	if (!a) return "";
	const texto = String(a.texto || "")
		.replace(/\s+/g, " ")
		.trim();
	const corto = max && texto.length > max ? `${texto.slice(0, max - 1).trimEnd()}…` : texto;
	const d = a.fecha ? dayjs(a.fecha) : null;
	return [d && d.isValid() ? d.format("DD/MM/YYYY") : "", corto].filter(Boolean).join(" — ");
};

/** Valores de las columnas de seguimiento de una carpeta, por id de columna. */
export const valoresSeguimiento = (
	tipos: TipoSeguimiento[],
	deLaCarpeta: Record<string, UltimaAnotacion> | undefined,
	max?: number,
): Record<string, string> => Object.fromEntries(tipos.map((t) => [`${PREFIJO}${t._id}`, celdaSeguimiento(deLaCarpeta?.[t._id], max)]));

/** Categorías del seguimiento de la cuenta activa (vacío si no definió ninguna o no se pudo leer). */
export const fetchTiposSeguimiento = async (headers: Record<string, string> = {}): Promise<TipoSeguimiento[]> => {
	try {
		const res = await axios.get(`${API}/api/seguimiento/config`, { headers });
		return Array.isArray(res.data?.tipos) ? res.data.tipos : [];
	} catch {
		return [];
	}
};

/** Última anotación de cada categoría para las carpetas pedidas. Si falla, se propaga el error. */
export const fetchUltimasAnotaciones = async (
	folderIds: string[],
	headers: Record<string, string> = {},
): Promise<{ tipos: TipoSeguimiento[]; anotaciones: AnotacionesPorCarpeta }> => {
	const ids = Array.from(new Set(folderIds.filter(Boolean).map(String)));
	let tipos: TipoSeguimiento[] = [];
	const anotaciones: AnotacionesPorCarpeta = {};
	for (let i = 0; i < ids.length || i === 0; i += TANDA) {
		const res = await axios.post(`${API}/api/seguimiento/ultimas-anotaciones`, { folderIds: ids.slice(i, i + TANDA) }, { headers });
		tipos = res.data?.tipos || tipos;
		Object.assign(anotaciones, res.data?.anotaciones || {});
	}
	return { tipos, anotaciones };
};
