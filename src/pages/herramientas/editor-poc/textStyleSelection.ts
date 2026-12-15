// Valores de un atributo de formato (tipo o tamaño de letra) dentro de una selección.
//
// `editor.getAttributes("textStyle")` devuelve un solo valor aunque la selección mezcle varios.
// Con eso el selector mostraba «Arial» sobre un texto mitad Arial y mitad sin fuente, y volver a
// elegir «Arial» no hacía nada: un Select no avisa cuando se elige el valor que ya muestra.

export const MIXED_VALUE = "__varios__";

interface MarkLike {
	type: { name: string };
	attrs?: Record<string, unknown>;
}

interface NodeLike {
	isText?: boolean;
	marks?: readonly MarkLike[];
}

interface DocLike {
	nodesBetween: (from: number, to: number, fn: (node: NodeLike) => boolean | void) => void;
}

/** Valores distintos del atributo en el rango; el texto sin marca cuenta como `fallback`. */
export function textStyleValuesInRange(doc: DocLike, from: number, to: number, attr: string, fallback: string): string[] {
	const values = new Set<string>();
	doc.nodesBetween(from, to, (node) => {
		if (!node.isText) return;
		const mark = (node.marks || []).find((m) => m.type.name === "textStyle");
		const value = mark?.attrs?.[attr];
		values.add(typeof value === "string" && value ? value : fallback);
	});
	return [...values];
}

/** Lo que debe mostrar el selector: el valor único, o `MIXED_VALUE` si la selección mezcla varios. */
export function selectorValue(values: string[], current: string): string {
	if (values.length > 1) return MIXED_VALUE;
	return values.length === 1 ? values[0] : current;
}
