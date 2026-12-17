import { describe, expect, it } from "vitest";
import { buildClientErrorPayload, debeReportar } from "./reportClientError";

describe("buildClientErrorPayload", () => {
	it("manda la ruta sin query string, el host y la versión", () => {
		const err = new Error("Maximum update depth exceeded");
		const p = buildClientErrorPayload(
			err,
			"\n    at Tabla",
			{ pathname: "/apps/folders/list", hostname: "lawanalytics.app" },
			{ version: "1", git_commit: "abc" },
		);
		expect(p.message).toBe("Maximum update depth exceeded");
		expect(p.path).toBe("/apps/folders/list");
		expect(p.host).toBe("lawanalytics.app");
		expect(p.commit).toBe("abc");
		expect(p.componentStack).toContain("Tabla");
		expect(p.stack.length).toBeGreaterThan(0);
	});

	it("recorta textos largos y tolera errores que no son Error", () => {
		const p = buildClientErrorPayload({ message: "x".repeat(900), stack: "y".repeat(9000) }, null, { pathname: "/", hostname: "h" }, null);
		expect(p.message).toHaveLength(300);
		expect(p.stack).toHaveLength(2500);
		expect(p.commit).toBeNull();
		expect(buildClientErrorPayload("texto suelto", undefined, { pathname: "/", hostname: "h" }, null).message).toBe("texto suelto");
	});
});

describe("debeReportar", () => {
	it("avisa una vez por error y corta al llegar al tope", () => {
		const s = new Set<string>();
		expect(debeReportar("a", s, 2)).toBe(true);
		expect(debeReportar("a", s, 2)).toBe(false);
		expect(debeReportar("b", s, 2)).toBe(true);
		expect(debeReportar("c", s, 2)).toBe(false);
	});
});
