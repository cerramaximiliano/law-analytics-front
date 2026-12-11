// Opciones del tope art. 9 inc. 3 Ley 24.463 en la entrada del motor (retroactivo).
import { describe, expect, it, vi } from "vitest";

import { armarInputRetroactivo } from "services/previsionalService";
import { valoresDesdeInput } from "sections/forms/wizard/calc-previsional/retroactivo/formModel/valoresDesdeGuardado";

vi.mock("utils/axios", () => ({ default: { post: vi.fn() } }));

const base = {
	fechaDesdeReclamado: "01/01/2020",
	fechaCierre: "31/12/2020",
	haberPagadoAnses: 800,
	haberPagadoAl: "01/12/2019",
	haberReclamado: 1200,
	tipoTope: "actis_caporale_menor_15",
	topeDesde: "01/01/2020",
	topeHasta: "31/03/2020",
	topeEvaluacion: "mes",
	topeMes: "15/02/2020",
	topePeriodosExtra: [{ desde: "01/06/2020", hasta: "31/07/2020" }],
};

describe("tope art. 9 en la entrada del retroactivo", () => {
	it("mes de evaluación y períodos", () => {
		const i = armarInputRetroactivo(base);
		expect(i.tope).toMatchObject({
			tipo: "actis_caporale_menor_15",
			evaluacion: "mes",
			mes: "2020-02",
			periodos: [
				{ desde: "2020-01-01", hasta: "2020-03-31" },
				{ desde: "2020-06-01", hasta: "2020-07-31" },
			],
		});
	});

	it("sin períodos extra no se mandan", () => {
		const i = armarInputRetroactivo({ ...base, topeEvaluacion: "cadaPeriodo", topePeriodosExtra: [] });
		expect(i.tope?.periodos).toBeUndefined();
		expect(i.tope?.mes).toBeUndefined();
	});

	it("un guardado vuelve al formulario con las mismas opciones", () => {
		const v = valoresDesdeInput(armarInputRetroactivo(base)) as any;
		expect(v).toMatchObject({
			topeDesde: "01/01/2020",
			topeHasta: "31/03/2020",
			topeMes: "01/02/2020",
			topePeriodosExtra: [{ desde: "01/06/2020", hasta: "31/07/2020" }],
		});
	});
});
