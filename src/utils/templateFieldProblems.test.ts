import { describe, expect, it } from "vitest";
import { problemsByField, problemsSummary, templateHasLimits } from "./templateFieldProblems";

describe("problemsByField", () => {
	it("deja un mensaje por campo (el primero)", () => {
		expect(
			problemsByField([
				{ field: "observaciones", code: "FIELD_DOES_NOT_FIT", message: "No entra en el formulario." },
				{ field: "observaciones", code: "FIELD_TOO_LONG", message: "Otro" },
				{ field: "fecha_anio", code: "FIELD_PATTERN", message: "Año en 2 o 4 cifras (26 o 2026)." },
			]),
		).toEqual({ observaciones: "No entra en el formulario.", fecha_anio: "Año en 2 o 4 cifras (26 o 2026)." });
	});

	it("tolera respuestas vacías", () => {
		expect(problemsByField(undefined)).toEqual({});
		expect(problemsByField([])).toEqual({});
	});
});

describe("problemsSummary", () => {
	const label = (n: string) => ({ observaciones: "Observaciones especiales", fecha_dia: "Día" }[n] || n);

	it("singular y plural con el nombre visible del campo", () => {
		expect(problemsSummary({ observaciones: "x" }, label)).toBe("Revisá el campo: Observaciones especiales");
		expect(problemsSummary({ observaciones: "x", fecha_dia: "y" }, label)).toBe("Revisá los campos: Observaciones especiales, Día");
	});

	it("sin problemas no hay aviso", () => {
		expect(problemsSummary({}, label)).toBe("");
	});
});

describe("templateHasLimits", () => {
	it("detecta modelos con límites", () => {
		expect(templateHasLimits([{ name: "a" }, { name: "b", maxLines: 2 }])).toBe(true);
		expect(templateHasLimits([{ name: "a", pattern: "^\\d+$" }])).toBe(true);
		expect(templateHasLimits([{ name: "f", noOverflow: true }])).toBe(true);
	});

	it("los modelos sin límites no consultan al hub", () => {
		expect(templateHasLimits([{ name: "a", maxWidth: 300 }])).toBe(false);
		expect(templateHasLimits(null)).toBe(false);
	});
});
