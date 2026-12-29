import { describe, expect, it } from "vitest";
import { correosInvalidos, normalizarCorreos, separarCorreos } from "./contactEmail";

describe("separarCorreos", () => {
	it("devuelve vacío sin valor", () => {
		expect(separarCorreos("")).toEqual([]);
		expect(separarCorreos(undefined)).toEqual([]);
		expect(separarCorreos("   ")).toEqual([]);
	});

	it("separa por barra, coma, punto y coma y espacio", () => {
		expect(separarCorreos("a@x.com/b@y.com")).toEqual(["a@x.com", "b@y.com"]);
		expect(separarCorreos("a@x.com / b@y.com")).toEqual(["a@x.com", "b@y.com"]);
		expect(separarCorreos("a@x.com, b@y.com; c@z.com")).toEqual(["a@x.com", "b@y.com", "c@z.com"]);
		expect(separarCorreos("a@x.com b@y.com")).toEqual(["a@x.com", "b@y.com"]);
		expect(separarCorreos("a@x.com // b@y.com")).toEqual(["a@x.com", "b@y.com"]);
	});
});

describe("correosInvalidos", () => {
	it("acepta uno o varios correos bien escritos", () => {
		expect(correosInvalidos("a@x.com")).toEqual([]);
		expect(correosInvalidos("a@x.com / b@y.com.ar")).toEqual([]);
		expect(correosInvalidos("")).toEqual([]);
	});

	it("señala solo la parte mal escrita", () => {
		expect(correosInvalidos("a@x.com / b@y")).toEqual(["b@y"]);
		expect(correosInvalidos("sin-arroba")).toEqual(["sin-arroba"]);
		expect(correosInvalidos("a@x.com, otro")).toEqual(["otro"]);
	});
});

describe("normalizarCorreos", () => {
	it("deja un solo correo como está", () => {
		expect(normalizarCorreos(" a@x.com ")).toBe("a@x.com");
	});

	it("une varios con barra", () => {
		expect(normalizarCorreos("a@x.com,b@y.com;c@z.com")).toBe("a@x.com / b@y.com / c@z.com");
	});
});
