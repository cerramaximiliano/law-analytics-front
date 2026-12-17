import { describe, expect, it } from "vitest";
import { codigoCompleto, esHaberCajaValidado, normalizarCodigo, totalesHaberCaja } from "./validacionService";

describe("normalizarCodigo", () => {
	it("pasa a mayúsculas y agrega los guiones", () => {
		expect(normalizarCodigo("7k4m2qxt9zd3")).toBe("7K4M-2QXT-9ZD3");
	});

	it("tolera espacios, guiones y otros separadores mezclados", () => {
		expect(normalizarCodigo(" 7k4m - 2QXT 9zd3 ")).toBe("7K4M-2QXT-9ZD3");
		expect(normalizarCodigo("7K4M--2qxt_9ZD3")).toBe("7K4M-2QXT-9ZD3");
		expect(normalizarCodigo("7K4M-2QXT-9ZD3")).toBe("7K4M-2QXT-9ZD3");
	});

	it("formatea mientras se escribe y corta en 12 caracteres", () => {
		expect(normalizarCodigo("7k4m2")).toBe("7K4M-2");
		expect(normalizarCodigo("7k4m")).toBe("7K4M");
		expect(normalizarCodigo("7k4m2qxt9zd3XYZ")).toBe("7K4M-2QXT-9ZD3");
		expect(normalizarCodigo("")).toBe("");
	});

	it("codigoCompleto solo acepta los tres grupos de cuatro", () => {
		expect(codigoCompleto("7K4M-2QXT-9ZD3")).toBe(true);
		expect(codigoCompleto("7K4M-2QXT-9ZD")).toBe(false);
	});
});

describe("validación del haber de caja", () => {
	it("los importes que se certifican van redondeados al centavo, con cero en lo que no aplica", () => {
		expect(totalesHaberCaja({ W: 41000.504, R: 0, PBU: 4500.25, PC: 5125.059999, PAP: 15170.19, haber: 33873.32680947495 })).toEqual({
			W: 41000.5,
			R: 0,
			PBU: 4500.25,
			PC: 5125.06,
			PAP: 15170.19,
			haber: 33873.33,
		});
		expect(totalesHaberCaja(null)).toEqual({ W: 0, R: 0, PBU: 0, PC: 0, PAP: 0, haber: 0 });
	});

	it("distingue el documento del haber de caja del retroactivo por su tipo", () => {
		expect(esHaberCajaValidado({ tipo: "previsional_haber_caja" })).toBe(true);
		expect(esHaberCajaValidado({ tipo: "previsional_retroactivo" })).toBe(false);
		expect(esHaberCajaValidado(null)).toBe(false);
	});
});
