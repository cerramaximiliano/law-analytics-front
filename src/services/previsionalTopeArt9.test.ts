// Opciones del tope art. 9 Ley 24.463 en la entrada del motor (retroactivo) y del Actis Caporale en el haber reajustado.
import { describe, expect, it, vi } from "vitest";

import { armarInputRetroactivo } from "services/previsionalService";
import { armarReajuste, OPCIONES_REAJUSTE_INICIALES } from "services/haberReajustadoService";
import { valoresDesdeInput } from "sections/forms/wizard/calc-previsional/retroactivo/formModel/valoresDesdeGuardado";

vi.mock("utils/axios", () => ({ default: { post: vi.fn() } }));

const base = {
	fechaDesdeReclamado: "01/01/2020",
	fechaCierre: "31/12/2020",
	haberPagadoAnses: 800,
	haberPagadoAl: "01/12/2019",
	haberReclamado: 1200,
	tipoTope: "menor_15_sino_inc2",
	topeDesde: "01/01/2020",
	topeHasta: "31/03/2020",
	topeEvaluacion: "mes",
	topeMes: "15/02/2020",
	topePeriodosExtra: [{ desde: "01/06/2020", hasta: "31/07/2020" }],
	deduccionInc2: "comparar",
	deduccionInc2Desde: "01/03/2020",
};

describe("tope art. 9 y deducción del inc. 2 en la entrada del retroactivo", () => {
	it("variante inc. 2, mes de evaluación, períodos y deducción", () => {
		const i = armarInputRetroactivo(base);
		expect(i.tope).toMatchObject({
			tipo: "menor_15_sino_inc2",
			evaluacion: "mes",
			mes: "2020-02",
			periodos: [
				{ desde: "2020-01-01", hasta: "2020-03-31" },
				{ desde: "2020-06-01", hasta: "2020-07-31" },
			],
		});
		expect(i.deduccionInc2).toEqual({ tipo: "comparar", desde: "2020-03-01" });
	});

	it("sin períodos extra ni deducción no se mandan", () => {
		const i = armarInputRetroactivo({ ...base, topeEvaluacion: "cadaPeriodo", topePeriodosExtra: [], deduccionInc2: "no" });
		expect(i.tope?.periodos).toBeUndefined();
		expect(i.tope?.mes).toBeUndefined();
		expect(i.deduccionInc2).toBeUndefined();
	});

	it("un guardado vuelve al formulario con las mismas opciones", () => {
		const v = valoresDesdeInput(armarInputRetroactivo(base)) as any;
		expect(v).toMatchObject({
			topeDesde: "01/01/2020",
			topeHasta: "31/03/2020",
			topeMes: "01/02/2020",
			topePeriodosExtra: [{ desde: "01/06/2020", hasta: "31/07/2020" }],
			deduccionInc2: "comparar",
			deduccionInc2Desde: "01/03/2020",
		});
	});
});

describe("haber reajustado: Actis Caporale en los topes", () => {
	it("'si15' si el tope no se quita; quitar el tope manda", () => {
		const o = { ...OPCIONES_REAJUSTE_INICIALES, actisArt9: true, actisArt14: true, sinTopeArt26: true, actisArt26: true };
		expect(armarReajuste(o).topes).toEqual({ art9: "si15", art14: "si15", art26: false });
	});
});
