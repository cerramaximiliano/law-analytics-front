import { afterEach, describe, expect, it } from "vitest";
import {
	alTildar,
	armarTramos,
	criteriosDelCatalogo,
	criteriosOfrecidos,
	CRITERIOS_POR_PERIODO,
	motivoNoElegible,
	seleccionDeTramos,
	usarCatalogoDeCriterios,
} from "./criteriosPorPeriodo";
import { detectarPatron, PATRONES, patronesDelCatalogo, patronesOfrecidos, usarCatalogoDePatrones } from "./patronesMovilidad";
import { reiniciarCatalogoMovilidad } from "./catalogoMovilidad";
import hub from "./catalogo-hub.fixture.json";

afterEach(() => reiniciarCatalogoMovilidad());

const FECHAS = ["15/03/1990", "10/06/1998", "20/05/2004", "01/08/2012", "01/12/2019", "15/06/2021", "01/05/2026"];

describe("catálogo del hub y copia de fábrica", () => {
	it("el catálogo de fábrica del hub ofrece lo mismo que la copia local", () => {
		usarCatalogoDeCriterios(hub.criterios);
		usarCatalogoDePatrones(hub.patrones);
		const limpio = (c: any) => ({ id: c.id, label: c.label, fallo: c.fallo, segmentos: c.segmentos, requiere: c.requiere || [] });
		expect(criteriosOfrecidos().map(limpio)).toEqual(CRITERIOS_POR_PERIODO.map(limpio));
		expect(patronesOfrecidos().map((p) => [p.value, p.label, p.descripcion, !!p.noInferiorAlPercibido])).toEqual(
			PATRONES.map((p) => [p.value, p.label, p.descripcion, !!p.noInferiorAlPercibido]),
		);
		for (const fecha of FECHAS)
			for (const p of PATRONES)
				expect([
					p.value,
					fecha,
					patronesDelCatalogo()
						.find((x) => x.value === p.value)!
						.generaTramos(fecha),
				]).toEqual([p.value, fecha, p.generaTramos(fecha)]);
	});

	it("los dos índices sin precedente vienen apagados y la pantalla no los ofrece", () => {
		usarCatalogoDeCriterios(hub.criterios);
		const apagados = criteriosDelCatalogo()
			.filter((c) => c.habilitado === false)
			.map((c) => c.id);
		expect(apagados).toEqual(["ley27426_tres_meses", "ipc_dos_meses"]);
		expect(criteriosOfrecidos().some((c) => apagados.includes(c.id))).toBe(false);
		expect(motivoNoElegible("ipc_dos_meses", [], "2019-12")).toBe("Ya no se ofrece");
	});

	it("una lista inservible del hub deja la copia de fábrica", () => {
		usarCatalogoDeCriterios([{ id: "roto" }]);
		usarCatalogoDePatrones("no es una lista");
		expect(criteriosDelCatalogo()).toBe(CRITERIOS_POR_PERIODO);
		expect(patronesDelCatalogo()).toBe(PATRONES);
	});
});

describe("patrones como datos", () => {
	it("cada patrón de fábrica se reconoce en los tramos que genera", () => {
		for (const fecha of FECHAS)
			for (const p of PATRONES) {
				const detectado = detectarPatron(p.generaTramos(fecha));
				// los dos históricos comparten estructura cuando la fecha inicial recorta sus tramos
				if (p.value === "sanchez_badaro" && fecha.slice(6) >= "1995") expect(["badaro", "sanchez_badaro"]).toContain(detectado);
				else expect([p.value, fecha, detectado]).toEqual([p.value, fecha, p.value]);
			}
	});

	it("la estructura de la continuidad con la ley 27.426 desde 2021 no es la continuidad", () => {
		const G = "aumentos_generales_anses";
		const L = "ley_27426_diferido_6_meses";
		expect(
			detectarPatron([
				{ indiceMovilidad: G, fechaDesde: "01/12/2019" },
				{ indiceMovilidad: L, fechaDesde: "01/02/2020" },
				{ indiceMovilidad: G, fechaDesde: "01/02/2021" },
			]),
		).toBe("continuidad");
		expect(
			detectarPatron([
				{ indiceMovilidad: G, fechaDesde: "01/12/2019" },
				{ indiceMovilidad: L, fechaDesde: "01/02/2021" },
				{ indiceMovilidad: G, fechaDesde: "01/07/2024" },
			]),
		).toBe("personalizado");
		expect(detectarPatron([])).toBe("personalizado");
	});

	it("un patrón apagado en el panel no se ofrece, salvo en un cálculo que ya lo usa", () => {
		usarCatalogoDePatrones(hub.patrones.map((p) => (p.id === "aguirre" ? { ...p, habilitado: false } : p)));
		expect(patronesOfrecidos().some((p) => p.value === "aguirre")).toBe(false);
		const tramos = PATRONES.find((p) => p.value === "aguirre")!.generaTramos("01/12/2019");
		expect(detectarPatron(tramos)).toBe("aguirre");
		expect(patronesOfrecidos("aguirre").some((p) => p.value === "aguirre")).toBe(true);
	});

	it("un patrón creado en el panel arma sus tramos y se reconoce", () => {
		const nuevo = {
			id: "prueba_panel",
			label: "Patrón de prueba",
			descripcion: "d",
			habilitado: true,
			tramos: [
				{ indice: "aumentos_generales_anses", desde: null },
				{ indice: "sin_movilidad", desde: "2022-05" },
				{ indice: "aumentos_generales_anses", desde: "2023-01" },
			],
		};
		usarCatalogoDePatrones([...hub.patrones, nuevo]);
		const p = patronesOfrecidos().find((x) => x.value === "prueba_panel")!;
		const tramos = p.generaTramos("10/03/2018");
		expect(tramos).toEqual([
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "10/03/2018" },
			{ indiceMovilidad: "sin_movilidad", fechaDesde: "01/05/2022" },
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/01/2023" },
		]);
		expect(detectarPatron(tramos)).toBe("prueba_panel");
	});
});

describe("criterios apagados desde el panel", () => {
	const conApagado = (id: string) => hub.criterios.map((c) => (c.id === id ? { ...c, habilitado: false } : c));

	it("un criterio apagado no se ofrece, pero un cálculo guardado que lo usa lo sigue reconociendo", () => {
		const tramos = armarTramos(["aguirre"], "01/12/2019");
		usarCatalogoDeCriterios(conApagado("aguirre"));
		expect(criteriosOfrecidos().some((c) => c.id === "aguirre")).toBe(false);
		const { seleccion, heredado } = seleccionDeTramos(tramos, "01/12/2019");
		expect(seleccion).toEqual(["aguirre"]);
		expect(heredado).toBe(false);
		expect(criteriosOfrecidos(seleccion).some((c) => c.id === "aguirre")).toBe(true);
	});

	it("al tildar un criterio que va sobre otro, acompaña con uno que la pantalla todavía ofrece", () => {
		// galletta_art4 va sobre la ley 27.426 o sobre el piso trimestral
		expect(alTildar("galletta_art4", [])).toEqual(["ley27426_2021_2024", "galletta_art4"]);
		usarCatalogoDeCriterios(conApagado("ley27426_2021_2024"));
		expect(alTildar("galletta_art4", [])).toEqual(["galletta_piso", "galletta_art4"]);
	});

	it("un criterio habilitado en el panel con su período se puede elegir y arma sus tramos", () => {
		usarCatalogoDeCriterios(
			hub.criterios.map((c) => (c.id === "ipc_dos_meses" ? { ...c, habilitado: true, fallo: "Fallo de prueba" } : c)),
		);
		expect(motivoNoElegible("ipc_dos_meses", [], "2017-06")).toBeNull();
		expect(armarTramos(["ipc_dos_meses"], "10/06/2017")).toEqual([
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "10/06/2017" },
			{ indiceMovilidad: "ipc_mensual_retrasado_2m", fechaDesde: "01/01/2018" },
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/04/2024" },
		]);
	});
});
