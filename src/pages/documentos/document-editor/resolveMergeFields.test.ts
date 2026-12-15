import { describe, expect, it } from "vitest";
import { resolveMergeFieldsInJson } from "./resolveMergeFields";

const campo = (key: string, marks?: unknown[]) => ({ type: "mergeField", attrs: { key }, ...(marks ? { marks } : {}) });
const arial = { type: "textStyle", attrs: { fontFamily: "Arial, Helvetica, sans-serif" } };
const parrafo = (...content: unknown[]) => ({ type: "paragraph", content });
const hijos = (n: unknown) => (n as { content: Record<string, unknown>[] }).content;

describe("resolveMergeFieldsInJson", () => {
	it("pone en negrita la carátula y el número de expediente", () => {
		const out = resolveMergeFieldsInJson(parrafo(campo("expediente.caratula"), campo("expediente.numero")), {
			"expediente.caratula": '"A c/ B"',
			"expediente.numero": "123/2025",
		});
		expect(hijos(out)).toEqual([
			{ type: "text", text: '"A c/ B"', marks: [{ type: "bold" }] },
			{ type: "text", text: "123/2025", marks: [{ type: "bold" }] },
		]);
	});

	it("no pone en negrita las demás variables", () => {
		const out = resolveMergeFieldsInJson(parrafo(campo("expediente.juzgado")), { "expediente.juzgado": "5" });
		expect(hijos(out)).toEqual([{ type: "text", text: "5" }]);
	});

	it("conserva las marcas de la variable y no duplica la negrita", () => {
		const out = resolveMergeFieldsInJson(parrafo(campo("expediente.caratula", [{ type: "bold" }, arial])), {
			"expediente.caratula": "X",
		});
		expect(hijos(out)[0].marks).toEqual([{ type: "bold" }, arial]);
	});

	it("toma el tipo de letra del texto vecino si la variable no trae uno", () => {
		const out = resolveMergeFieldsInJson(
			parrafo({ type: "text", text: "en autos ", marks: [arial] }, campo("expediente.caratula"), campo("expediente.juzgado")),
			{ "expediente.caratula": "X", "expediente.juzgado": "5" },
		);
		expect(hijos(out)[1].marks).toEqual([arial, { type: "bold" }]);
		expect(hijos(out)[2].marks).toEqual([arial]);
	});

	it("deja la variable sin resolver si no hay valor y parte los saltos de línea", () => {
		const out = resolveMergeFieldsInJson(parrafo(campo("expediente.caratula"), campo("usuario.firma")), { "usuario.firma": "A\nB" });
		expect(hijos(out).map((n) => n.type)).toEqual(["mergeField", "text", "hardBreak", "text"]);
	});
});
