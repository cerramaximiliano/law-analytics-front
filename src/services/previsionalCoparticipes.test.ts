// Cambios en los copartícipes de la pensión en la entrada del retroactivo directo.
import { describe, expect, it, vi } from "vitest";

import { armarInputRetroactivo, coparticipesDe } from "services/previsionalService";
import { valoresDesdeInput } from "sections/forms/wizard/calc-previsional/retroactivo/formModel/valoresDesdeGuardado";

vi.mock("utils/axios", () => ({ default: { post: vi.fn() } }));

const base = {
	prestacion: "pension_directa",
	fechaDesdeReclamado: "01/07/2013",
	fechaCierre: "30/04/2024",
	haberPagadoAnses: 7894.46,
	haberPagadoAl: "07/03/2013",
	haberReclamado: 7955.35,
	coparticipesInicial: 100,
	coparticipesCambios: [
		{ desde: "01/02/2014", porcentaje: 90 },
		{ desde: "15/09/2018", porcentaje: "70" },
		{ desde: "", porcentaje: "" },
	],
};

describe("copartícipes de la pensión en la entrada del retroactivo", () => {
	it("porcentaje inicial y cambios por mes; los renglones vacíos no van", () => {
		expect(armarInputRetroactivo(base).coparticipes).toEqual({
			porcentajeInicial: 100,
			cambios: [
				{ desde: "2014-02", porcentaje: 90 },
				{ desde: "2018-09", porcentaje: 70 },
			],
		});
	});

	it("sin cambios cargados, o si no es una pensión, no se envía", () => {
		expect(armarInputRetroactivo({ ...base, coparticipesCambios: [] }).coparticipes).toBeUndefined();
		expect(coparticipesDe({ ...base, prestacion: "jubilacion_ordinaria" })).toBeUndefined();
		expect(coparticipesDe({ ...base, prestacion: "pension_derivada" })?.cambios).toHaveLength(2);
	});

	it("un guardado vuelve al formulario con los mismos cambios", () => {
		const v = valoresDesdeInput(armarInputRetroactivo(base));
		expect(v.coparticipesInicial).toBe(100);
		expect(v.coparticipesCambios).toEqual([
			{ desde: "01/02/2014", porcentaje: 90 },
			{ desde: "01/09/2018", porcentaje: 70 },
		]);
	});
});
