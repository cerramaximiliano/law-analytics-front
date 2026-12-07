import { describe, expect, it } from "vitest";
import { celdaSeguimiento, columnasSeguimiento, pesosSeguimiento, valoresSeguimiento } from "./seguimientoListado";

const tipos = [
	{ _id: "p", nombre: "Procesal", letra: "P" },
	{ _id: "e", nombre: "Extraprocesal", letra: "E" },
	{ _id: "n", nombre: "Pendiente", letra: "N" },
];

describe("columnas de seguimiento en los listados (4/12/2026)", () => {
	it("una columna por categoría del estudio, en su orden", () => {
		expect(columnasSeguimiento(tipos)).toEqual([
			{ id: "seg:p", label: "Último Procesal" },
			{ id: "seg:e", label: "Último Extraprocesal" },
			{ id: "seg:n", label: "Último Pendiente" },
		]);
		expect(columnasSeguimiento([])).toEqual([]);
		expect(Object.keys(pesosSeguimiento(tipos))).toEqual(["seg:p", "seg:e", "seg:n"]);
	});

	it("celda: fecha y texto en una línea; vacía sin anotación", () => {
		expect(celdaSeguimiento({ fecha: "2026-12-03T18:35:00.000Z", texto: "SUBI ESCRITO -\n CONTESTA" })).toBe(
			"03/12/2026 — SUBI ESCRITO - CONTESTA",
		);
		expect(celdaSeguimiento(undefined)).toBe("");
		expect(celdaSeguimiento({ fecha: null, texto: "sin fecha" })).toBe("sin fecha");
	});

	it("en el PDF el texto largo se recorta", () => {
		const largo = celdaSeguimiento({ fecha: "2026-12-03T18:35:00.000Z", texto: "x".repeat(500) }, 50);
		expect(largo.length).toBe("03/12/2026 — ".length + 50);
		expect(largo.endsWith("…")).toBe(true);
	});

	it("valores por carpeta: solo las categorías vigentes; la que no tiene queda vacía", () => {
		const v = valoresSeguimiento(tipos, {
			p: { fecha: "2026-12-03T18:35:00.000Z", texto: "a" },
			sin: { fecha: null, texto: "sin categoría" },
		});
		expect(v).toEqual({ "seg:p": "03/12/2026 — a", "seg:e": "", "seg:n": "" });
		expect(valoresSeguimiento(tipos, undefined)).toEqual({ "seg:p": "", "seg:e": "", "seg:n": "" });
	});
});
