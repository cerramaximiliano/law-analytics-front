// Cambios en los copartícipes de la pensión en la entrada del retroactivo directo.
import { describe, expect, it, vi } from "vitest";

import { armarInputRetroactivo, coparticipesDe, erroresCoparticipes, textoCoparticipes } from "services/previsionalService";
import validationSchema from "sections/forms/wizard/calc-previsional/retroactivo/formModel/validationSchema";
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

	it("renglón de la planilla", () => {
		expect(textoCoparticipes(armarInputRetroactivo(base).coparticipes)).toBe("100 %; 90 % desde 02/2014; 70 % desde 09/2018");
		expect(textoCoparticipes(undefined)).toBeNull();
	});

	it("validación de la carga, campo por campo", () => {
		expect(erroresCoparticipes(base)).toEqual({});
		expect(erroresCoparticipes({ ...base, coparticipesInicial: "" })).toEqual({
			coparticipesInicial: expect.stringMatching(/porcentaje de los haberes cargados/),
		});
		const e = erroresCoparticipes({
			...base,
			coparticipesCambios: [
				{ desde: "01/02/2014", porcentaje: 190 },
				{ desde: "20/02/2014", porcentaje: 70 },
				{ desde: "", porcentaje: 50 },
			],
		});
		expect(e["coparticipesCambios[0].porcentaje"]).toMatch(/entre 0 y 100/);
		expect(e["coparticipesCambios[1].desde"]).toMatch(/ese mes/);
		expect(e["coparticipesCambios[2].desde"]).toMatch(/primer mes/);
		expect(erroresCoparticipes({ ...base, prestacion: "jubilacion_ordinaria", coparticipesInicial: "" })).toEqual({});
	});

	it("el paso de la movilidad no avanza con un cambio mal cargado y marca el campo", async () => {
		const paso = validationSchema[2];
		const criteriosMovilidad = [{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "07/03/2013" }];
		await expect(paso.validate({ ...base, criteriosMovilidad }, { abortEarly: false })).resolves.toBeTruthy();
		const error = await paso.validate({ ...base, criteriosMovilidad, coparticipesInicial: "" }, { abortEarly: false }).catch((x: any) => x);
		expect(error.inner.map((x: any) => x.path)).toContain("coparticipesInicial");
	});
});
