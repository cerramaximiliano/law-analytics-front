import { describe, expect, it } from "vitest";
import type { HojaPrpa } from "services/prpaLectorService";
import { valoresDesdePrpa } from "./valoresDesdePrpa";

const hoja = (extra: Partial<HojaPrpa> = {}): HojaPrpa => ({
	estado: "revisar",
	prestacion: "jubilacion",
	tipoPrestacionImpreso: "PBU/PC/PAP",
	moratoria: false,
	fechas: { fad: "2016-01-14", cese: null, solicitud: "2016-01-14", alta: "2016-07", acuerdo: "2016-05-12", fechaInicialPago: null },
	periodoPromedio: { desde: "2006-01", hasta: "2015-12" },
	remuneraciones: [
		{ periodo: "1987-01", importe: 15460.852, moneda: "australes", hasta: "1987-12", meses: 12 },
		{ periodo: "2015-11", importe: 20000.5, moneda: "auto" },
		{ periodo: "2015-12", importe: null, moneda: "pesos", revisar: true },
	],
	autonomos: [
		{ desde: "1968-12", hasta: "1969-12", categoria: "A", meses: 13, renta: 1943.87 },
		{ desde: "1973-01", hasta: null, categoria: null, meses: 3, renta: null, revisar: true },
	],
	servicios: {
		n: { antes: { a: 21, m: 9, d: 0 }, despues: { a: 2, m: 6, d: 28 } },
		m: { antes: { a: 3, m: 10, d: 0 }, despues: { a: 0, m: 5, d: 0 } },
		p: { antes: { a: 0, m: 0, d: 0 }, despues: { a: 0, m: 0, d: 0 } },
	},
	impresos: {},
	controles: [],
	filas: { leidas: 3, esperadas: 120, cubiertas: 14, aRevisar: 1, mesesSinLeer: ["2006-01", "2006-02"] },
	faltantes: ["sumaDep"],
	...extra,
});

describe("valoresDesdePrpa", () => {
	it("pasa fechas, período del promedio, tiempos, remuneraciones y autónomos al formato del formulario", () => {
		const { valores, filasARevisar, mesesSinLeer, aCompletar } = valoresDesdePrpa(hoja());
		expect(valores.fad).toBe("2016-01-14");
		expect(valores.alta).toBe("2016-07-01");
		expect(valores.acuerdo).toBe("2016-05-12");
		expect(valores).not.toHaveProperty("cese");
		expect(valores.promedioDesde).toBe("01/2006");
		expect(valores.promedioHasta).toBe("12/2015");
		expect(valores.servicios?.n.despues).toEqual({ a: "2", m: "6", d: "28" });
		expect(valores.servicios?.p.antes).toEqual({ a: "", m: "", d: "" });
		expect(valores.remuneraciones?.map((f) => [f.periodo, f.hasta, f.importe, f.moneda])).toEqual([
			["01/1987", "12/1987", "15460,852", "australes"],
			["11/2015", "", "20000,5", ""],
			["12/2015", "", "", "pesos"],
		]);
		expect(valores.autonomos?.map((f) => [f.desde, f.hasta, f.categoria])).toEqual([
			["12/1968", "12/1969", "A"],
			["01/1973", "", ""],
		]);
		expect(filasARevisar).toEqual(["12/2015"]);
		expect(mesesSinLeer).toEqual(["01/2006", "02/2006"]);
		expect(aCompletar).toEqual(["la fecha de cese", "la categoría de autónomos de 01/1973"]);
	});

	it("la anticipada se elige sola; las demás prestaciones no se tocan", () => {
		expect(valoresDesdePrpa(hoja({ prestacion: "anticipada" })).valores.prestacion).toBe("anticipada");
		expect(valoresDesdePrpa(hoja({ prestacion: "jubilacion" })).valores.prestacion).toBeUndefined();
		expect(valoresDesdePrpa(hoja({ prestacion: "pension" })).valores.prestacion).toBeUndefined();
	});

	it("con el alcance «remuneraciones» solo se vuelca la grilla de remuneraciones", () => {
		const c = valoresDesdePrpa(hoja({ prestacion: "anticipada" }), "remuneraciones");
		expect(c.alcance).toBe("remuneraciones");
		expect(Object.keys(c.valores)).toEqual(["remuneraciones"]);
		expect(c.valores.remuneraciones?.length).toBe(hoja().remuneraciones.length);
		expect(c.aCompletar).toEqual([]);
		expect(c.filasARevisar).toEqual(valoresDesdePrpa(hoja()).filasARevisar);
		expect(valoresDesdePrpa(hoja()).alcance).toBe("todo");
	});

	it("lo que no se leyó no pisa lo que ya está cargado", () => {
		const { valores } = valoresDesdePrpa(
			hoja({
				fechas: { fad: null, cese: null, solicitud: null, alta: null, acuerdo: null, fechaInicialPago: null },
				periodoPromedio: null,
				servicios: null,
				remuneraciones: [],
				autonomos: [],
			}),
		);
		expect(valores).toEqual({});
	});
});
