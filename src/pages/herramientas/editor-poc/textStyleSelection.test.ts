import { describe, expect, it } from "vitest";
import { MIXED_VALUE, selectorValue, textStyleValuesInRange } from "./textStyleSelection";

const ARIAL = "Arial, Helvetica, sans-serif";

const texto = (fontFamily?: string, extra: string[] = []) => ({
	isText: true,
	marks: [...extra.map((name) => ({ type: { name } })), ...(fontFamily ? [{ type: { name: "textStyle" }, attrs: { fontFamily } }] : [])],
});

const doc = (nodes: object[]) => ({
	nodesBetween: (_from: number, _to: number, fn: (node: object) => boolean | void) => {
		fn({ isText: false });
		nodes.forEach((n) => fn(n));
	},
});

describe("textStyleValuesInRange", () => {
	it("texto todo en Arial: un solo valor", () => {
		expect(textStyleValuesInRange(doc([texto(ARIAL), texto(ARIAL)]), 0, 10, "fontFamily", "")).toEqual([ARIAL]);
	});

	it("Arial más un tramo en negrita sin fuente: dos valores", () => {
		const valores = textStyleValuesInRange(doc([texto(ARIAL), texto(undefined, ["bold"])]), 0, 10, "fontFamily", "");
		expect(valores.sort()).toEqual(["", ARIAL]);
	});

	it("el tamaño ausente cuenta como el predeterminado", () => {
		expect(textStyleValuesInRange(doc([texto(ARIAL)]), 0, 10, "fontSize", "12")).toEqual(["12"]);
	});

	it("ignora los nodos que no son texto", () => {
		expect(textStyleValuesInRange(doc([]), 0, 10, "fontFamily", "")).toEqual([]);
	});
});

describe("selectorValue", () => {
	it("selección mezclada: el selector no muestra ninguna fuente como elegida", () => {
		expect(selectorValue(["", ARIAL], ARIAL)).toBe(MIXED_VALUE);
	});

	it("selección uniforme: muestra esa fuente", () => {
		expect(selectorValue([ARIAL], "")).toBe(ARIAL);
	});

	it("sin texto en el rango (cursor en un párrafo vacío): usa el valor del cursor", () => {
		expect(selectorValue([], ARIAL)).toBe(ARIAL);
	});
});
