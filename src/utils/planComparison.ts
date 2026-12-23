import type { Plan } from "store/reducers/ApiService";

/** Texto del cupo, o si la funcionalidad está incluida. */
export type ComparisonCell = string | boolean;

export interface ComparisonRow {
	name: string;
	label: string;
	cells: ComparisonCell[];
}

type Item = { name: string; displayName?: string; description: string; visibility?: string; order?: number };

/** Cupos y funcionalidades con `visibility` del entorno (misma regla que PlanCard). */
export const isPlanItemVisible = (visibility?: string): boolean => {
	if (!visibility || visibility === "all") return true;
	return visibility === (import.meta.env.PROD ? "production" : "development");
};

const buildRows = <T extends Item>(plans: Plan[], itemsOf: (p: Plan) => T[], cellOf: (item: T) => ComparisonCell): ComparisonRow[] => {
	const byName = new Map<string, T>();
	// Los textos salen del plan más completo (el último): «MB de Almacenamiento» y no «Almacenamiento».
	[...plans].reverse().forEach((p) =>
		itemsOf(p)
			.filter((i) => isPlanItemVisible(i.visibility))
			.forEach((i) => !byName.has(i.name) && byName.set(i.name, i)),
	);
	return [...byName.values()]
		.sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
		.map((ref) => ({
			name: ref.name,
			label: ref.displayName || ref.description,
			cells: plans.map((p) => {
				const item = itemsOf(p).find((i) => i.name === ref.name && isPlanItemVisible(i.visibility));
				return item ? cellOf(item) : false;
			}),
		}));
};

/** Filas de la tabla comparativa: un cupo negativo es «Ilimitadas» y uno en 0 no está incluido. */
export const comparisonRows = (plans: Plan[]): { resources: ComparisonRow[]; features: ComparisonRow[] } => ({
	resources: buildRows(
		plans,
		(p) => p.resourceLimits,
		(r) => (r.limit === 0 ? false : r.limit < 0 ? "Ilimitadas" : r.limit.toLocaleString("es-AR")),
	),
	features: buildRows(
		plans,
		(p) => p.features,
		(f) => f.enabled,
	),
});
