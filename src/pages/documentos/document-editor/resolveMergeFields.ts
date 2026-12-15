type JsonNode = Record<string, unknown>;
type Mark = { type: string; attrs?: Record<string, unknown> };

/** Variables que se escriben en negrita al resolverse: es como se citan en un escrito. */
export const BOLD_MERGE_FIELDS = new Set(["expediente.caratula", "expediente.numero"]);

const marksOf = (node: JsonNode | undefined): Mark[] => (Array.isArray(node?.marks) ? (node?.marks as Mark[]) : []);

/**
 * Marcas del texto que reemplaza a una variable: las de la variable y, si no trae tipo de letra,
 * el del texto vecino (si no, el valor quedaba en la letra por defecto en medio de un párrafo en otra).
 */
function marksForResolved(node: JsonNode, key: string, siblings: JsonNode[], index: number): Mark[] {
	const marks = [...marksOf(node)];
	if (!marks.some((m) => m.type === "textStyle")) {
		const vecinos = [...siblings.slice(0, index).reverse(), ...siblings.slice(index + 1)];
		const conLetra = vecinos.find((s) => s.type === "text" && marksOf(s).some((m) => m.type === "textStyle"));
		const letra = marksOf(conLetra).find((m) => m.type === "textStyle");
		if (letra) marks.push(letra);
	}
	if (BOLD_MERGE_FIELDS.has(key) && !marks.some((m) => m.type === "bold")) marks.push({ type: "bold" });
	return marks;
}

const textNode = (text: string, marks: Mark[]): JsonNode => (marks.length ? { type: "text", text, marks } : { type: "text", text });

/** Reemplaza nodos mergeField con texto resuelto. Si la clave no está en el mapa, conserva el nodo mergeField intacto. */
export function resolveMergeFieldsInJson(
	node: JsonNode,
	resolved: Record<string, string>,
	siblings: JsonNode[] = [],
	index = 0,
): JsonNode | JsonNode[] {
	if (node.type === "mergeField") {
		const key = (node.attrs as Record<string, string>)?.key ?? "";
		if (resolved[key] !== undefined) {
			const text = resolved[key];
			const marks = marksForResolved(node, key, siblings, index);
			// Si el texto tiene saltos de línea, generar nodos text + hardBreak
			if (text.includes("\n")) {
				const nodes: JsonNode[] = [];
				text.split("\n").forEach((line, i, arr) => {
					if (line) nodes.push(textNode(line, marks));
					if (i < arr.length - 1) nodes.push({ type: "hardBreak" });
				});
				return nodes;
			}
			return textNode(text, marks);
		}
		return node; // mantiene el nodo mergeField para que countPendingFields lo detecte
	}
	if (Array.isArray(node.content)) {
		const children = node.content as JsonNode[];
		return {
			...node,
			content: children.flatMap((child, i) => {
				const result = resolveMergeFieldsInJson(child, resolved, children, i);
				return Array.isArray(result) ? result : [result];
			}),
		};
	}
	return node;
}
