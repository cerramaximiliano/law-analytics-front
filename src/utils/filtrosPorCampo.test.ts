import { describe, expect, it } from "vitest";
import {
	CampoFiltro,
	SIN_DATO,
	aplicarFiltros,
	cantidadFiltrosActivos,
	claveFiltro,
	opcionesDe,
	sinGenero,
	tipoPersona,
} from "./filtrosPorCampo";

type C = { prov?: string; rol?: string[] | string };
const campos: CampoFiltro<C>[] = [
	{ id: "prov", label: "Provincia", valores: (c) => (c.prov ? [c.prov] : []) },
	{ id: "rol", label: "Rol", valores: (c) => (Array.isArray(c.rol) ? c.rol : c.rol ? [c.rol] : []), orden: "cantidad" },
];
const datos: C[] = [
	{ prov: "Salta", rol: ["Cliente", "Actor"] },
	{ prov: "CABA", rol: "Cliente" },
	{ prov: " CABA ", rol: "Demandado" },
	{ rol: [] },
];

describe("filtrosPorCampo", () => {
	it("opciones con cantidades, sin dato al final", () => {
		expect(opcionesDe(campos[0], datos)).toEqual([
			{ valor: "caba", label: "CABA", cantidad: 2 },
			{ valor: "salta", label: "Salta", cantidad: 1 },
			{ valor: SIN_DATO, label: "(Sin dato)", cantidad: 1 },
		]);
		expect(opcionesDe(campos[1], datos).map((o) => o.label)).toEqual(["Cliente", "Actor", "Demandado", "(Sin dato)"]);
	});

	it("orden fijo", () => {
		const c: CampoFiltro<C> = { id: "p", label: "P", valores: (x) => (x.prov ? [x.prov.trim()] : []), orden: ["Salta", "CABA"] };
		expect(opcionesDe(c, datos).map((o) => o.label)).toEqual(["Salta", "CABA", "(Sin dato)"]);
	});

	it("varios valores en un campo suman; campos distintos se combinan", () => {
		expect(aplicarFiltros(datos, campos, {})).toHaveLength(4);
		expect(aplicarFiltros(datos, campos, { prov: ["caba", "salta"] })).toHaveLength(3);
		expect(aplicarFiltros(datos, campos, { prov: ["caba"], rol: ["cliente"] })).toEqual([datos[1]]);
		expect(aplicarFiltros(datos, campos, { prov: [SIN_DATO] })).toEqual([datos[3]]);
		expect(aplicarFiltros(datos, campos, { rol: ["actor"] })).toEqual([datos[0]]);
	});

	it("agrupa mayúsculas, acentos y espacios y muestra la escritura más usada", () => {
		const c: CampoFiltro<{ r: string }> = { id: "r", label: "R", valores: (x) => [x.r] };
		const filas = [{ r: "ACTOR" }, { r: "ACTOR" }, { r: " Actor " }, { r: "Revisión" }, { r: "REVISION" }];
		expect(opcionesDe(c, filas)).toEqual([
			{ valor: "actor", label: "ACTOR", cantidad: 3 },
			{ valor: "revision", label: "Revisión", cantidad: 2 },
		]);
		expect(aplicarFiltros(filas, [c], { r: ["actor"] })).toHaveLength(3);
	});

	it("cuenta campos activos", () => {
		expect(cantidadFiltrosActivos({ prov: ["CABA"], rol: [] })).toBe(1);
	});

	it("palabras repetidas y puntuación en los bordes no crean opciones nuevas", () => {
		expect(claveFiltro("LETRADO LETRADO APODERADO")).toBe(claveFiltro("Letrado apoderado"));
		expect(claveFiltro("Actor.")).toBe("actor");
		expect(claveFiltro("Mandatario (AGIP)")).toBe("mandatario (agip)");
	});

	it("equivalencias de género y de tipo de persona (datos reales de un estudio)", () => {
		const nac: CampoFiltro<{ n: string }> = { id: "n", label: "N", valores: (x) => [x.n], equivalencia: sinGenero };
		const ops = opcionesDe(nac, [{ n: "ARGENTINA" }, { n: "argentina" }, { n: "argentino" }, { n: "Uruguaya" }]);
		expect(ops.map((o) => `${o.label}:${o.cantidad}`)).toEqual(["ARGENTINA:3", "Uruguaya:1"]);
		expect(sinGenero("casado")).toBe(sinGenero("casada"));
		expect(sinGenero("viudo")).toBe(sinGenero("viuda"));
		const tipo: CampoFiltro<{ t: string }> = { id: "t", label: "T", valores: (x) => [x.t], equivalencia: tipoPersona };
		const tipos = opcionesDe(tipo, [
			{ t: "Humana" },
			{ t: "Humana" },
			{ t: "Persona Física" },
			{ t: "Persona Jurídica" },
			{ t: "Jurídica" },
		]);
		expect(tipos.map((o) => `${o.label}:${o.cantidad}`)).toEqual(["Humana:3", "Jurídica:2"]);
		expect(aplicarFiltros([{ t: "Persona Física" }, { t: "Humana" }], [tipo], { t: ["humana"] })).toHaveLength(2);
	});
});
