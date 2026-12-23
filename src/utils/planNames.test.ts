import { describe, expect, it } from "vitest";
import type { Plan } from "store/reducers/ApiService";
import { planNamesList } from "./planNames";

const plans = [{ planId: "standard", displayName: "Plan Inicial" }] as unknown as Plan[];

describe("planNamesList", () => {
	it("usa el nombre de la API y, si el plan no vino, el conocido", () => {
		expect(planNamesList(["standard", "pro", "premium"], plans)).toBe("Inicial, Pro o Premium");
		expect(planNamesList(["standard", "premium"], [], "y")).toBe("Estándar y Premium");
		expect(planNamesList(["premium"])).toBe("Premium");
		expect(planNamesList([])).toBe("");
	});
});
