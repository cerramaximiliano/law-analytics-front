import { describe, expect, it } from "vitest";
import {
	ETIQUETA_SIN,
	etiquetasVigentesDelFiltro,
	normalizarEtiquetaFilter,
	pasaFiltroEtiquetas,
	textoFiltroEtiquetas,
} from "./etiquetaFilter";

describe("normalizarEtiquetaFilter", () => {
	it("convierte el valor único que se guardaba antes", () => {
		expect(normalizarEtiquetaFilter("all")).toEqual([]);
		expect(normalizarEtiquetaFilter(undefined)).toEqual([]);
		expect(normalizarEtiquetaFilter("abc")).toEqual(["abc"]);
		expect(normalizarEtiquetaFilter(ETIQUETA_SIN)).toEqual([ETIQUETA_SIN]);
	});
	it("limpia la lista: sin repetidos, sin «all», sin valores que no sean texto", () => {
		expect(normalizarEtiquetaFilter(["a", "a", "all", 3, null, "b"])).toEqual(["a", "b"]);
	});
});

describe("pasaFiltroEtiquetas", () => {
	it("sin filtro pasan todas", () => {
		expect(pasaFiltroEtiquetas([], [])).toBe(true);
		expect(pasaFiltroEtiquetas(["a"], [])).toBe(true);
	});
	it("con varias elegidas alcanza con tener una", () => {
		expect(pasaFiltroEtiquetas(["a"], ["a", "b"])).toBe(true);
		expect(pasaFiltroEtiquetas(["b", "c"], ["a", "b"])).toBe(true);
		expect(pasaFiltroEtiquetas(["c"], ["a", "b"])).toBe(false);
		expect(pasaFiltroEtiquetas([], ["a", "b"])).toBe(false);
	});
	it("«Sin etiquetas» sola o combinada", () => {
		expect(pasaFiltroEtiquetas([], [ETIQUETA_SIN])).toBe(true);
		expect(pasaFiltroEtiquetas(["a"], [ETIQUETA_SIN])).toBe(false);
		expect(pasaFiltroEtiquetas([], ["a", ETIQUETA_SIN])).toBe(true);
		expect(pasaFiltroEtiquetas(["a"], ["a", ETIQUETA_SIN])).toBe(true);
		expect(pasaFiltroEtiquetas(["b"], ["a", ETIQUETA_SIN])).toBe(false);
	});
});

describe("etiquetasVigentesDelFiltro", () => {
	it("descarta las etiquetas que el estudio borró y conserva «Sin etiquetas»", () => {
		expect(etiquetasVigentesDelFiltro(["a", "borrada", ETIQUETA_SIN], new Set(["a", "b"]))).toEqual(["a", ETIQUETA_SIN]);
	});
});

describe("textoFiltroEtiquetas", () => {
	const opciones = [
		{ value: "a", label: "Urgente" },
		{ value: ETIQUETA_SIN, label: "Sin etiquetas" },
	];
	it("nombra la única elegida y cuenta cuando son varias", () => {
		expect(textoFiltroEtiquetas([], opciones)).toBe("Etiqueta: Todas");
		expect(textoFiltroEtiquetas(["a"], opciones)).toBe("Etiqueta: Urgente");
		expect(textoFiltroEtiquetas(["a", ETIQUETA_SIN], opciones)).toBe("Etiquetas: 2 elegidas");
	});
});
