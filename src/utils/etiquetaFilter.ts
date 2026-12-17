// Filtro por etiquetas de la lista de carpetas (14/12/2026, pedido de Estudio FS Abogados): se elige más de una a la
// vez y la carpeta pasa si tiene ALGUNA de las elegidas. «Sin etiquetas» es una opción más y se puede combinar.

/** Valor de la opción «Sin etiquetas». */
export const ETIQUETA_SIN = "__none";

/** Lo guardado en la pestaña: antes era un solo valor ("all" | id | "__none"), ahora una lista. Vacía = todas. */
export function normalizarEtiquetaFilter(guardado: unknown): string[] {
	if (Array.isArray(guardado)) return [...new Set(guardado.filter((v): v is string => typeof v === "string" && v !== "" && v !== "all"))];
	if (typeof guardado === "string" && guardado !== "" && guardado !== "all") return [guardado];
	return [];
}

/** Deja solo las etiquetas que siguen en el catálogo del estudio (más «Sin etiquetas»). */
export function etiquetasVigentesDelFiltro(filtro: string[], vigentes: Set<string>): string[] {
	return filtro.filter((v) => v === ETIQUETA_SIN || vigentes.has(v));
}

/** `propias`: etiquetas vigentes de la carpeta. Con el filtro vacío pasan todas. */
export function pasaFiltroEtiquetas(propias: string[], filtro: string[]): boolean {
	if (!filtro.length) return true;
	if (!propias.length) return filtro.includes(ETIQUETA_SIN);
	return propias.some((id) => filtro.includes(id));
}

/** Texto del selector cerrado. */
export function textoFiltroEtiquetas(filtro: string[], opciones: { value: string; label: string }[]): string {
	if (!filtro.length) return "Etiqueta: Todas";
	if (filtro.length === 1) return `Etiqueta: ${opciones.find((o) => o.value === filtro[0])?.label ?? "1 elegida"}`;
	return `Etiquetas: ${filtro.length} elegidas`;
}
