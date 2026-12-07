import { describe, expect, it, vi } from "vitest";

import {
	alTildar,
	armarTramos,
	CRITERIOS_POR_PERIODO,
	motivoNoElegible,
	periodoDelCriterio,
	resumenDeTramos,
	seleccionDeTramos,
} from "sections/forms/wizard/calc-previsional/retroactivo/formModel/criteriosPorPeriodo";
import { PATRONES } from "sections/forms/wizard/calc-previsional/retroactivo/third";

vi.mock("utils/axios", () => ({ default: { post: vi.fn(), get: vi.fn() } }));

const G = "aumentos_generales_anses";
const L = "ley_27426_diferido_6_meses";
const indices = (t: { indiceMovilidad: string }[]) => t.map((x) => x.indiceMovilidad);

describe("criterios judiciales con período fijo", () => {
	it("sin criterios elegidos todo el período queda con aumentos generales", () => {
		expect(armarTramos([], "01/12/2019")).toEqual([{ indiceMovilidad: G, fechaDesde: "01/12/2019" }]);
	});

	it("cada criterio entra completo en su período y los huecos quedan con aumentos generales", () => {
		const t = armarTramos(["torelli", "aguirre"], "01/12/2019");
		expect(t).toEqual([
			{ indiceMovilidad: G, fechaDesde: "01/12/2019" },
			{ indiceMovilidad: "recomposicion_ley_27426", fechaDesde: "01/01/2021" },
			{ indiceMovilidad: G, fechaDesde: "01/02/2021" },
			{ indiceMovilidad: "aguirre_ipc_trimestral", fechaDesde: "01/03/2024" },
			{ indiceMovilidad: G, fechaDesde: "01/07/2024" },
		]);
		expect(resumenDeTramos(t).map((r) => r.rango)).toEqual([
			"12/2019 a 12/2020",
			"1/2021",
			"2/2021 a 2/2024",
			"3/2024 a 6/2024",
			"desde 7/2024",
		]);
	});

	it("dos tramos contiguos del mismo índice se funden: ley 27.426 de 2/2021 a 6/2024 (Galletta literal)", () => {
		const t = armarTramos(["torelli", "ley27426_2021_2024", "ley27426_junio_2024"], "01/12/2019");
		expect(indices(t)).toEqual([G, "recomposicion_ley_27426", L, G]);
		expect(t[3].fechaDesde).toBe("01/07/2024");
	});

	it("no se pueden elegir juntos dos criterios cuyos períodos se pisan", () => {
		expect(motivoNoElegible("aguirre", ["amayo"], "2019-12")).toMatch(/^Se pisa con/);
		expect(motivoNoElegible("amayo", ["galletta_art4"], "2019-12")).toMatch(/^Se pisa con/);
		expect(motivoNoElegible("cortes_trimestral", ["ley27426_2021_2024"], "2019-12")).toMatch(/^Se pisa con/);
		expect(motivoNoElegible("aguirre", ["ley27426_2021_2024"], "2019-12")).toMatch(/^Se pisa con/);
		// períodos distintos: se pueden combinar
		expect(motivoNoElegible("amayo", ["torelli", "ley27426_2021_2024"], "2019-12")).toBeNull();
		expect(motivoNoElegible("cortes_trimestral", ["torelli", "cortes_marzo_2021"], "2019-12")).toBeNull();
		expect(motivoNoElegible("badaro", ["sanchez"], "1993-01")).toBeNull();
	});

	it("un criterio anterior al haber inicial no se ofrece, y uno que empieza antes arranca en el haber inicial", () => {
		expect(motivoNoElegible("badaro", [], "2019-12")).toBe("Su período es anterior al haber inicial");
		expect(motivoNoElegible("sanchez", [], "1995-04")).toBe("Su período es anterior al haber inicial");
		const badaro = CRITERIOS_POR_PERIODO.find((c) => c.id === "badaro")!;
		expect(periodoDelCriterio(badaro, "2004-08")).toBe("8/2004 a 12/2006");
		expect(armarTramos(["badaro"], "01/08/2004")).toEqual([
			{ indiceMovilidad: "badaro_isal", fechaDesde: "01/08/2004" },
			{ indiceMovilidad: G, fechaDesde: "01/01/2007" },
		]);
	});

	it("no se ofrece lo que trasladaría dos veces la misma inflación", () => {
		// Amayo resuelve el empalme de la ley 27.426: al tildarlo trae la ley 27.426 hasta 3/2024
		expect(motivoNoElegible("amayo", [], "2019-12")).toBeNull();
		expect(alTildar("amayo", [])).toEqual(["ley27426_2021_2024", "amayo"]);
		expect(alTildar("amayo", ["torelli", "ley27426_2021_2024"])).toEqual(["torelli", "ley27426_2021_2024", "amayo"]);
		expect(alTildar("galletta_art4", ["galletta_piso"])).toEqual(["galletta_piso", "galletta_art4"]);
		// si la ley 27.426 no se puede elegir, tampoco lo que va sobre ella (Cortés ya ocupa 2021-2024; Amayo no va con el piso)
		expect(motivoNoElegible("amayo", ["cortes_trimestral"], "2019-12")).toMatch(/^Va junto con .*se pisa con/);
		expect(motivoNoElegible("amayo", ["galletta_piso"], "2019-12")).toMatch(/^Va junto con/);
		// el empalme de julio trae la ley 27.426 hasta junio, y no va con Amayo ni con Aguirre
		expect(alTildar("empalme_julio_2024", [])).toEqual(["ley27426_2021_2024", "ley27426_junio_2024", "empalme_julio_2024"]);
		expect(motivoNoElegible("empalme_julio_2024", ["ley27426_2021_2024", "amayo"], "2019-12")).toMatch(/^Va junto con/);
		expect(motivoNoElegible("empalme_julio_2024", ["aguirre"], "2019-12")).toMatch(/^Va junto con/);
		expect(motivoNoElegible("empalme_julio_2024", ["ley27426_2021_2024", "ley27426_junio_2024"], "2019-12")).toBeNull();
		// al destildar la base cae lo que dependía de ella
		expect(indices(armarTramos(["amayo"], "01/12/2019"))).toEqual([G]);
		expect(indices(armarTramos(["ley27426_junio_2024", "empalme_julio_2024"], "01/12/2019"))).toEqual([G]);
	});

	it("todos los patrones se expresan como una selección de criterios, para varias fechas de haber inicial", () => {
		for (const fecha of ["01/06/1993", "01/08/1998", "01/08/2004", "01/12/2019", "01/05/2021"])
			for (const p of PATRONES) {
				const tramos = p.generaTramos(fecha);
				const { seleccion, heredado } = seleccionDeTramos(tramos, fecha);
				expect(heredado, `${p.value} ${fecha}`).toBe(false);
				expect(seleccionDeTramos(armarTramos(seleccion, fecha), fecha), `${p.value} ${fecha}`).toEqual({ seleccion, heredado: false });
			}
	});

	it("la selección de cada patrón es la esperada", () => {
		const sel = (patron: string, fecha = "01/12/2019") =>
			seleccionDeTramos(PATRONES.find((p) => p.value === patron)!.generaTramos(fecha), fecha).seleccion;
		expect(sel("aumentos_generales")).toEqual([]);
		expect(sel("sanchez_badaro", "01/06/1993")).toEqual(["sanchez", "badaro"]);
		expect(sel("torelli")).toEqual(["torelli"]);
		expect(sel("galletta")).toEqual(["torelli", "ley27426_2021_2024", "ley27426_junio_2024"]);
		expect(sel("cortes")).toEqual(["torelli", "cortes_marzo_2021", "cortes_trimestral"]);
		expect(sel("aguirre")).toEqual(["aguirre"]);
		expect(sel("amayo")).toEqual(["torelli", "ley27426_2021_2024", "amayo"]);
		expect(sel("amayo_sin_recomposicion")).toEqual(["ley27426_2021_2024", "amayo"]);
	});

	it("las variantes de Galletta que ya no son patrón se arman tildando criterios", () => {
		const armar = (s: string[]) => indices(armarTramos(s, "01/12/2019"));
		const R = "recomposicion_ley_27426";
		expect(PATRONES.filter((p) => p.value.startsWith("galletta")).map((p) => p.value)).toEqual(["galletta"]);
		expect(armar(["ley27426_2021_2024", "ley27426_junio_2024"])).toEqual([G, L, G]);
		expect(armar(["torelli", "ley27426_2021_2024", "galletta_art4"])).toEqual([G, R, L, "art4_dnu_274_24_con_27426_junio", G]);
		expect(armar(["torelli", "ley27426_2021_2024", "ley27426_junio_2024", "empalme_julio_2024"])).toEqual([
			G,
			R,
			L,
			"empalme_27426_dnu_70_30_julio_2024",
			G,
		]);
		expect(armar(["torelli", "galletta_piso"])).toEqual([G, R, "mayor_27426_o_general", G]);
	});

	it("tramos con fechas a mano o índices que ya no se ofrecen quedan como heredados", () => {
		const aMano = [
			{ indiceMovilidad: G, fechaDesde: "01/12/2019" },
			{ indiceMovilidad: L, fechaDesde: "01/06/2022" },
			{ indiceMovilidad: G, fechaDesde: "01/01/2023" },
		];
		expect(seleccionDeTramos(aMano, "01/12/2019").heredado).toBe(true);
		expect(seleccionDeTramos([{ indiceMovilidad: "aumentos_porcentuales", fechaDesde: "01/12/2019" }], "01/12/2019").heredado).toBe(true);
	});
});
