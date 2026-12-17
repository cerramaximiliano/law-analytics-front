import { describe, it, expect, vi } from "vitest";

import { computeRowsFromApiPlan } from "./Planes";
import { PLANES_RESPALDO } from "data/planesRespaldo";

// vitest sube el mock antes de los imports.
vi.mock("hooks/usePublicIntegrations", () => ({ usePublicIntegrations: () => ({ integrations: [] }) }));

const plan = (features: object[]) =>
	({
		...PLANES_RESPALDO.find((p) => p.planId === "standard")!,
		features,
	} as any);

describe("filas de los planes en el inicio", () => {
	it("saltea una función oculta desde el panel (no viene en el API) en lugar de caer al respaldo", () => {
		const base = PLANES_RESPALDO.find((p) => p.planId === "standard")!;
		const sinRetroactivo = base.features.filter((f) => f.name !== "calculoPrevisional");
		const filas = computeRowsFromApiPlan(plan(sinRetroactivo), "production")!;
		expect(filas).not.toBeNull();
		expect(filas.map((f) => f.label).join(" ")).not.toMatch(/Retroactivo/);
		expect(filas.map((f) => f.label)).toContain("Sistema de reservas online");
	});

	it("una función con visibility none no se muestra aunque venga en el API", () => {
		const base = PLANES_RESPALDO.find((p) => p.planId === "standard")!;
		const conRetroactivoVisible = base.features.map((f) => (f.name === "calculoPrevisional" ? { ...f, visibility: "all" } : f));
		expect(computeRowsFromApiPlan(plan(conRetroactivoVisible), "production")!.map((f) => f.label)).toContain(
			"Retroactivo previsional (reajustes)",
		);
		const oculto = base.features.map((f) => (f.name === "calculoPrevisional" ? { ...f, visibility: "none" } : f));
		expect(computeRowsFromApiPlan(plan(oculto), "production")!.map((f) => f.label)).not.toContain("Retroactivo previsional (reajustes)");
	});

	it("el respaldo copia planconfigs: el retroactivo está oculto", () => {
		for (const p of PLANES_RESPALDO) {
			expect(p.features.find((f) => f.name === "calculoPrevisional")?.visibility).toBe("none");
		}
	});

	it("un plan sin ninguna fila devuelve null para usar el respaldo", () => {
		expect(computeRowsFromApiPlan({ planId: "x", resourceLimits: [], features: [] } as any, "production")).toBeNull();
	});
});
