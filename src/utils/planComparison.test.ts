import { describe, expect, it } from "vitest";
import type { Plan } from "store/reducers/ApiService";
import { comparisonRows } from "./planComparison";

const plan = (planId: string, resourceLimits: object[], features: object[]) => ({ planId, resourceLimits, features } as unknown as Plan);
const res = (name: string, limit: number, extra: object = {}) => ({
	name,
	limit,
	displayName: name,
	description: "",
	visibility: "all",
	...extra,
});

describe("comparisonRows", () => {
	it("cupos: miles con punto, negativo = Ilimitadas, 0 o ausente = no incluido", () => {
		const plans = [
			plan("free", [res("contacts", 10), res("team", 0)], []),
			plan("premium", [res("contacts", 10000), res("team", 10), res("juris", -1)], []),
		];
		const cells = Object.fromEntries(comparisonRows(plans).resources.map((r) => [r.name, r.cells]));
		expect(cells).toEqual({ contacts: ["10", "10.000"], team: [false, "10"], juris: [false, "Ilimitadas"] });
	});

	it("ordena por `order`, toma el texto del plan más completo y omite lo oculto", () => {
		const plans = [
			plan("free", [res("storage", 50, { displayName: "Almacenamiento", order: 2 }), res("folders", 5, { order: 1 })], []),
			plan(
				"premium",
				[res("storage", 200, { displayName: "MB de Almacenamiento", order: 2 }), res("folders", 500, { order: 1 })],
				[{ name: "oculta", enabled: true, description: "", visibility: "none" }],
			),
		];
		const { resources, features } = comparisonRows(plans);
		expect(resources.map((r) => r.label)).toEqual(["folders", "MB de Almacenamiento"]);
		expect(features).toEqual([]);
	});
});
