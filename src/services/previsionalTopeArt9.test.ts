// Opciones del tope art. 9 Ley 24.463 en la entrada del motor (retroactivo) y del Actis Caporale en el haber reajustado.
import { describe, expect, it, vi } from "vitest";

import { armarInputRetroactivo } from "services/previsionalService";
import {
	armarReajuste,
	detalleDeuda,
	OPCIONES_REAJUSTE_INICIALES,
	rentasPorIndice,
	topeParaRetroactivo,
} from "services/haberReajustadoService";
import { precargaConReajustado } from "sections/forms/wizard/calc-previsional/haber-caja/formModel/valoresDesdeGuardado";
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

describe("haber reajustado: Actis Caporale en los topes", () => {
	it("'si15' si el tope no se quita; quitar el tope manda", () => {
		const o = { ...OPCIONES_REAJUSTE_INICIALES, actisArt9: true, actisArt14: true, sinTopeArt26: true, actisArt26: true };
		expect(armarReajuste(o).topes).toEqual({ art9: "si15", art14: "si15", art26: false, simultaneos: false });
	});
	it("simultáneos admite el 15 % y se puede aplicar; el art. 24 solo sí o no, como BlueCorp", () => {
		const base = { ...OPCIONES_REAJUSTE_INICIALES, sinTopeSimultaneos: false };
		expect(armarReajuste({ ...base, actisSimultaneos: true }).topes).toEqual({ simultaneos: "si15" });
		expect(armarReajuste(base).topes).toEqual({ simultaneos: true });
		expect(armarReajuste({ ...base, sinTopeArt24: true }).topes).toEqual({ art24: false, simultaneos: true });
	});
	it("opciones intermedias de BlueCorp: «Desc. al 15%» (arts. 9 y 26) y «-15% de la Dif» (art. 26)", () => {
		const o = { ...OPCIONES_REAJUSTE_INICIALES, modoArt9: "descuenta15" as const, actisArt9: true, modoArt26: "menos15dif" as const };
		expect(armarReajuste(o).topes).toEqual({ art9: "descuenta15", art26: "menos15dif", simultaneos: false });
		// quitar el tope manda
		expect(armarReajuste({ ...o, sinTopeArt26: true }).topes).toEqual({ art9: "descuenta15", art26: false, simultaneos: false });
	});
	it("autónomos: método posterior a 7/1994 y relación de Volonté menor a 1", () => {
		const o = { ...OPCIONES_REAJUSTE_INICIALES, volonte: true };
		expect(armarReajuste(o).autonomos).toEqual({ volonte: true });
		expect(armarReajuste({ ...o, autonomosPosteriores: "volonte" as const, pisoVolonte: false }).autonomos).toEqual({
			volonte: true,
			posteriores: "volonte",
			pisoMinimo: false,
		});
		expect(armarReajuste({ ...o, autonomosPosteriores: "isbic" as const }).autonomos).toEqual({ volonte: true, posteriores: "isbic" });
		expect(
			armarReajuste({ ...o, autonomosPosteriores: "anses" as const, baseVolonte: "ripte" as const, minimo1969: "menor" as const })
				.autonomos,
		).toEqual({
			volonte: true,
			posteriores: "anses",
			base: "ripte",
			minimoAnterior1969: "menor",
		});
		expect(armarReajuste({ ...o, sinTopeArt20: true }).topes).toEqual({ art20: false, simultaneos: false });
		const badaro = armarReajuste({ ...o, maximoImponibleBadaro: true, deudaAportes: true });
		expect(badaro.topes).toEqual({ simultaneos: false, maximoImponibleBadaro: true });
		expect(badaro.deudaAportes).toBe(true);
	});
});

describe("haber reajustado: deuda de aportes y Lichtenstein (BlueCorp, 16/12/2026)", () => {
	const o = { ...OPCIONES_REAJUSTE_INICIALES, volonte: true, deudaAportes: true };
	it("la deuda viaja como `true`, o como objeto si se actualiza por el índice o lleva intereses", () => {
		expect(armarReajuste(o).deudaAportes).toBe(true);
		expect(armarReajuste({ ...o, deudaAjustaPorIndice: true }).deudaAportes).toEqual({ ajustaPorIndice: true });
		expect(armarReajuste({ ...o, deudaInteresesCierre: "2026-11-30" }).deudaAportes).toEqual({ intereses: { cierre: "2026-11-30" } });
		expect(armarReajuste({ ...o, deudaAjustaPorIndice: true, deudaInteresesCierre: "2026-11-30" }).deudaAportes).toEqual({
			ajustaPorIndice: true,
			intereses: { cierre: "2026-11-30" },
		});
		// una fecha a medio escribir no pide intereses; sin la casilla principal no viaja nada
		expect(armarReajuste({ ...o, deudaInteresesCierre: "2026-11" }).deudaAportes).toBe(true);
		expect(armarReajuste({ ...o, deudaAportes: false, deudaAjustaPorIndice: true }).deudaAportes).toBeUndefined();
	});
	it("Lichtenstein solo viaja si los aportes desde 7/1994 van por un índice", () => {
		expect(rentasPorIndice(o)).toBe(true);
		expect(armarReajuste({ ...o, lichtenstein: true }).autonomos?.lichtenstein).toBe(true);
		expect(armarReajuste({ ...o, lichtenstein: true, autonomosPosteriores: "isbic" }).autonomos?.lichtenstein).toBe(true);
		expect(armarReajuste({ ...o, lichtenstein: true, autonomosPosteriores: "anses" }).autonomos?.lichtenstein).toBeUndefined();
		expect(armarReajuste({ ...o, lichtenstein: true, autonomosPosteriores: "volonte" }).autonomos?.lichtenstein).toBeUndefined();
		expect(armarReajuste(o).autonomos?.lichtenstein).toBeUndefined();
	});
	it("el tope entre remuneraciones y rentas es independiente del de las remuneraciones simultáneas", () => {
		// por defecto, como BlueCorp: el conjunto del Dec. 679/95 apagado y el de las rentas aplicado (no viaja)
		expect(armarReajuste(o).topes).toMatchObject({ simultaneos: false });
		expect(armarReajuste(o).topes).not.toHaveProperty("simultaneosRentas");
		expect(armarReajuste({ ...o, sinTopeSimultaneosRentas: true }).topes).toMatchObject({ simultaneos: false, simultaneosRentas: false });
		expect(armarReajuste({ ...o, sinTopeSimultaneos: false }).topes).toMatchObject({ simultaneos: true });
	});
	it("el detalle de la deuda dice cómo se valuó y los intereses", () => {
		expect(detalleDeuda({})).toBe("a valores históricos, sin intereses");
		expect(detalleDeuda({ deudaAjustaPorIndice: true, deudaInteresesCierre: "2026-11-30" })).toBe(
			"actualizada por el índice de las remuneraciones, con intereses a tasa pasiva BCRA hasta el 30/11/2026",
		);
		expect(
			detalleDeuda({}, { intereses: { cierre: "2026-11-30", tasa: "Tasa pasiva BCRA", total: 28292.71 }, totalConIntereses: 28437.91 }),
		).toBe("a valores históricos; intereses a tasa pasiva BCRA hasta el 30/11/2026: $ 28.292,71; total $ 28.437,91");
	});
});

describe("haber reajustado → retroactivo: el tope llega ya elegido al paso 4", () => {
	it("sin tope elegido no precarga nada", () => {
		expect(topeParaRetroactivo(OPCIONES_REAJUSTE_INICIALES)).toEqual({});
	});

	it("tipo, evaluación en un mes, porcentaje, períodos y Badaro en los campos del formulario", () => {
		const t = topeParaRetroactivo({
			...OPCIONES_REAJUSTE_INICIALES,
			topeTipo: "actis_caporale_menor_15",
			topeEvaluacion: "mes",
			topeMes: "2019-12",
			topePorcentaje: "12.5",
			topePeriodos: [
				{ desde: "2019-01-14", hasta: "2020-12-31" },
				{ desde: "2022-01-01", hasta: "2026-08-31" },
				{ desde: "", hasta: "" },
			],
			topeMaximoBadaro: true,
		});
		expect(t).toEqual({
			tipoTope: "actis_caporale_menor_15",
			topeEvaluacion: "mes",
			topeDesde: "14/01/2019",
			topeHasta: "31/12/2020",
			topePeriodosExtra: [{ desde: "01/01/2022", hasta: "31/08/2026" }],
			topeMes: "01/12/2019",
			topePorcentaje: "12.5",
			topeMaximoBadaro: true,
			topeMaximoBadaroDesde: "01/01/2002",
			topeZonaDesdeInicio: false,
		});
		// y el retroactivo lo manda al motor igual que si se hubiera cargado a mano
		const i = armarInputRetroactivo({ ...base, ...t });
		expect(i.tope).toMatchObject({
			tipo: "actis_caporale_menor_15",
			evaluacion: "mes",
			mes: "2019-12",
			periodos: [
				{ desde: "2019-01-14", hasta: "2020-12-31" },
				{ desde: "2022-01-01", hasta: "2026-08-31" },
			],
		});
	});

	it("precargaConReajustado lo suma a los valores del retroactivo", () => {
		const p = precargaConReajustado(
			{ origen: { etapa: "haberCaja" } as any, valores: { haberPagadoAnses: 800 } },
			{
				entradaRetroactivo: { reclamado: { importe: 1000, fecha: "2019-01-01", criterios: [] } },
				tope: { tipoTope: "si", topeEvaluacion: "cadaPeriodo", topeDesde: "14/01/2019", topeHasta: "31/08/2026" },
			},
		);
		expect(p.valores).toMatchObject({ haberPagadoAnses: 800, haberReclamado: 1000, tipoTope: "si", topeDesde: "14/01/2019" });
	});
});
