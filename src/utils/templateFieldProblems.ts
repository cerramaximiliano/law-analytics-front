// Problemas de los valores cargados frente a un modelo: el hub los calcula con las mismas medidas
// que usa para generar el PDF (POST /api/postal-documents/templates/:slug/validate).

export interface TemplateFieldProblem {
	field: string;
	code: string;
	message: string;
}

/** Un mensaje por campo, para mostrarlo debajo del input. */
export function problemsByField(problems: TemplateFieldProblem[] | null | undefined): Record<string, string> {
	const out: Record<string, string> = {};
	for (const p of problems || []) {
		if (p && p.field && p.message && !out[p.field]) out[p.field] = p.message;
	}
	return out;
}

/** Texto del aviso al intentar generar con campos marcados. */
export function problemsSummary(byField: Record<string, string>, labelOf: (name: string) => string): string {
	const names = Object.keys(byField);
	if (!names.length) return "";
	return `Revisá ${names.length === 1 ? "el campo" : "los campos"}: ${names.map(labelOf).join(", ")}`;
}

/** Solo se consulta al hub si el modelo declara algún límite. */
export function templateHasLimits(fields: Array<Record<string, any>> | null | undefined): boolean {
	return (fields || []).some((f) => f.maxLines || f.maxLength || f.pattern || f.noOverflow);
}
