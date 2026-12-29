// Pestaña del detalle de carpeta ↔ ?tab= de la URL.
// Sin param = Información General (0). Los índices son los de tabItems en details.tsx.
export const TAB_PARAM_BY_INDEX: Record<number, string> = {
	1: "activity",
	2: "gestion",
	3: "recursos",
	4: "historial",
	5: "relaciones",
	6: "chat",
	7: "seguimiento",
};

const INDEX_BY_TAB_PARAM: Record<string, number> = Object.fromEntries(
	Object.entries(TAB_PARAM_BY_INDEX).map(([index, param]) => [param, Number(index)]),
);

/** Índice de pestaña para un ?tab=, o null si no hay/no es válido. Chat IA solo con acceso. */
export const tabIndexFromParam = (param: string | null, chatAllowed: boolean): number | null => {
	if (!param) return null;
	const index = INDEX_BY_TAB_PARAM[param];
	if (index === undefined) return null;
	if (index === 6 && !chatAllowed) return null;
	return index;
};

/** Sufijo de query para ir a otra carpeta conservando la pestaña (vacío en Información General). */
export const tabQuery = (tabParam?: string | null): string => (tabParam ? `?tab=${encodeURIComponent(tabParam)}` : "");

/**
 * Sección de «Información General» que abre un enlace (?seccion=): hoy solo «etapa-previa», que usa la lista de
 * Etapa administrativa para caer directo en los trámites de la carpeta. Devuelve el índice de la sección (0 = datos básicos).
 */
export const SECCION_ETAPA_PREVIA = "etapa-previa";
export const seccionInicial = (search: string): number => (new URLSearchParams(search).get("seccion") === SECCION_ETAPA_PREVIA ? 1 : 0);

/** Enlace a la carpeta abierta en «Etapa previa». */
export const enlaceEtapaPrevia = (folderId: string): string => `/apps/folders/details/${folderId}?seccion=${SECCION_ETAPA_PREVIA}`;
