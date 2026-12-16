// Filtros por campo de los listados (16/12/2026, pedido de Estudio FS Abogados: «los órdenes que tiene, ¿podrían ser
// filtros también?»). Cada campo admite varios valores a la vez (OR dentro del campo, AND entre campos), igual que las
// etiquetas de Mis Carpetas. Las opciones salen de los propios datos, con su cantidad.

export const SIN_DATO = "__sin_dato__";
export const SIN_DATO_LABEL = "(Sin dato)";

export interface CampoFiltro<T> {
	id: string;
	label: string;
	/** Valores del registro para este campo (un rol puede tener varios). Vacío = «Sin dato». */
	valores: (fila: T) => string[];
	/** Orden de las opciones: alfabético (por defecto), de más a menos usadas, o una lista fija (los que no estén, al final). */
	orden?: "alfabetico" | "cantidad" | string[];
	/** Equivalencias propias del campo sobre la clave ya normalizada (género, sinónimos). */
	equivalencia?: (clave: string) => string;
}

export type SeleccionFiltros = Record<string, string[]>;

export interface OpcionFiltro {
	valor: string;
	label: string;
	cantidad: number;
}

const limpiar = (v: unknown): string => (v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim());

/**
 * Clave de agrupación: «ACTOR», «Actor» y « actor » son la misma opción; también sin acentos, sin puntuación en los
 * bordes («Actor.») y sin palabras repetidas seguidas («LETRADO LETRADO APODERADO», un error de carga real).
 */
export const claveFiltro = (v: string): string =>
	v
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLocaleLowerCase("es")
		.replace(/^[\s.,;:\-]+|[\s.,;:\-]+$/g, "")
		.split(" ")
		.filter((w, i, ws) => w !== ws[i - 1])
		.join(" ");

/** «argentino» y «argentina», «casado» y «casada»: la misma opción (para nacionalidad y estado civil). */
export const sinGenero = (clave: string): string =>
	clave
		.split(" ")
		.map((w) => (w.length > 3 && /[oa]$/.test(w) ? w.slice(0, -1) : w))
		.join(" ");

/** Tipo de persona: «Persona Física» es «Humana» desde el Código Civil y Comercial; «Persona Jurídica», «Jurídica». */
export const tipoPersona = (clave: string): string => {
	if (/\b(fisica|humana)\b/.test(clave)) return "humana";
	if (/\bjuridica\b/.test(clave)) return "juridica";
	return clave;
};

const claveDe = <T>(campo: CampoFiltro<T>, v: string): string => {
	const k = claveFiltro(v);
	return campo.equivalencia ? campo.equivalencia(k) : k;
};

/** Claves de un registro (sin vacíos; «Sin dato» si no tiene ninguna). */
export function valoresDe<T>(campo: CampoFiltro<T>, fila: T): string[] {
	const vals = campo
		.valores(fila)
		.map(limpiar)
		.filter(Boolean)
		.map((v) => claveDe(campo, v));
	return vals.length ? Array.from(new Set(vals)) : [SIN_DATO];
}

/** Opciones del campo con cuántos registros tiene cada una. */
export function opcionesDe<T>(campo: CampoFiltro<T>, filas: T[]): OpcionFiltro[] {
	const conteo = new Map<string, number>();
	// Para mostrar, la escritura más usada de cada clave («ACTOR» si es la mayoría); en empate, la más corta.
	const escrituras = new Map<string, Map<string, number>>();
	for (const f of filas) {
		const vals = campo.valores(f).map(limpiar).filter(Boolean);
		const claves = new Set<string>();
		for (const v of vals) {
			const k = claveDe(campo, v);
			if (!k) continue;
			claves.add(k);
			const e = escrituras.get(k) || new Map<string, number>();
			e.set(v, (e.get(v) || 0) + 1);
			escrituras.set(k, e);
		}
		if (!claves.size) claves.add(SIN_DATO);
		for (const k of claves) conteo.set(k, (conteo.get(k) || 0) + 1);
	}
	const etiqueta = (k: string) => {
		if (k === SIN_DATO) return SIN_DATO_LABEL;
		const e = escrituras.get(k);
		return e ? [...e].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0] : k;
	};
	const opciones = Array.from(conteo, ([valor, cantidad]) => ({ valor, cantidad, label: etiqueta(valor) }));
	opciones.sort((a, b) => {
		if (a.valor === SIN_DATO) return 1;
		if (b.valor === SIN_DATO) return -1;
		if (Array.isArray(campo.orden)) {
			const orden = campo.orden.map((v) => claveDe(campo, v));
			const ia = orden.indexOf(a.valor);
			const ib = orden.indexOf(b.valor);
			if (ia !== ib) return (ia < 0 ? Infinity : ia) - (ib < 0 ? Infinity : ib);
		}
		if (campo.orden === "cantidad" && a.cantidad !== b.cantidad) return b.cantidad - a.cantidad;
		return a.label.localeCompare(b.label, "es", { sensitivity: "base", numeric: true });
	});
	return opciones;
}

/** Aplica la selección: un registro pasa si, en cada campo con algo elegido, tiene al menos uno de los valores. */
export function aplicarFiltros<T>(filas: T[], campos: CampoFiltro<T>[], seleccion: SeleccionFiltros): T[] {
	const activos = campos.filter((c) => (seleccion[c.id] || []).length > 0);
	if (!activos.length) return filas;
	return filas.filter((f) =>
		activos.every((c) => {
			const elegidos = seleccion[c.id];
			return valoresDe(c, f).some((v) => elegidos.includes(v));
		}),
	);
}

export const cantidadFiltrosActivos = (seleccion: SeleccionFiltros): number =>
	Object.values(seleccion).reduce((n, vals) => n + (vals?.length ? 1 : 0), 0);
