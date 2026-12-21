// Cupo de casos del Pack Previsional (21/12/2026): el retroactivo que sale de un haber de caja o reajustado manda el
// caso de ese haber (y el haber guardado) para que el hub lo cuente como el mismo caso.
import { describe, expect, it } from "vitest";
import { armarInputRetroactivo } from "services/previsionalService";

const valores = (cadenaOrigen?: any) => ({
	fechaDesdeReclamado: "01/01/2020",
	fechaCierre: "30/11/2026",
	haberPagadoAnses: 1000,
	haberPagadoAl: "01/09/2019",
	haberReclamado: 1200,
	...(cadenaOrigen ? { cadenaOrigen } : {}),
});
const CASO = { prestacion: "jubilacion", fechas: { fad: "2019-08-31", solicitud: "2019-09-02", cese: "2019-08-31" } };

describe("retroactivo encadenado: caso de origen", () => {
	it("manda el caso y el haber guardado de origen", () => {
		const i = armarInputRetroactivo(valores({ etapa: "haberCaja", calculatorId: "c1", caso: CASO }));
		expect(i.casoOrigen).toEqual(CASO);
		expect(i.origenRef).toBe("c1");
	});
	it("sin origen no manda nada (es un retroactivo independiente)", () => {
		const i = armarInputRetroactivo(valores());
		expect(i.casoOrigen).toBeUndefined();
		expect(i.origenRef).toBeUndefined();
	});
	it("con el haber de origen borrado no manda la referencia", () => {
		const i = armarInputRetroactivo(valores({ etapa: "haberCaja", calculatorId: null, origenBorrado: true, caso: CASO }));
		expect(i.casoOrigen).toBeUndefined();
		expect(i.origenRef).toBeUndefined();
	});
});
