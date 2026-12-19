import { describe, expect, it } from "vitest";
import { destinoCalculo, esRetroactivoPrevisional, etiquetaCalculo, rutaEditarRetroactivo } from "./calculatorLinks";

const ID = "6ad38ae66adc7a3b4f35260d";
const FOLDER = "6a1043f3704aa4e8bcebe813";

describe("destinoCalculo", () => {
	it("monto cargado a mano en la carpeta (sin classType): sin destino", () => {
		expect(destinoCalculo({ _id: ID, type: "Reclamado" })).toBeNull();
		expect(destinoCalculo({ _id: ID, type: "Ofertado" })).toBeNull();
		expect(destinoCalculo(null)).toBeNull();
	});

	it("retroactivo previsional: Guardados previsionales con ?saved", () => {
		const d = destinoCalculo({ _id: ID, type: "Calculado", classType: "previsional", subClassType: "retroactivo", folderId: FOLDER });
		expect(d).toEqual({ to: `/apps/calc/previsional?saved=${ID}`, label: "Abrir en Guardados previsionales", kind: "guardados" });
	});

	it("haber de caja: se reabre en su pantalla con la carpeta", () => {
		const d = destinoCalculo({ _id: ID, type: "Calculado", classType: "previsional", subClassType: "haberCaja", folderId: FOLDER });
		expect(d?.kind).toBe("reabrir");
		expect(d?.to).toBe(`/apps/calc/previsional/haber-caja?edit=${ID}&folder=${FOLDER}`);
	});

	it("laboral e intereses calculados: sus Guardados", () => {
		expect(destinoCalculo({ _id: ID, type: "Calculado", classType: "laboral", subClassType: "despido" })?.to).toBe(
			`/apps/calc/labor?saved=${ID}`,
		);
		expect(destinoCalculo({ _id: ID, type: "Calculado", classType: "intereses", subClassType: "tasaActivaBNA" })?.to).toBe(
			`/apps/calc/intereses?saved=${ID}`,
		);
	});

	it("lo que no está en una lista de Guardados va a Mis cálculos (civil, liquidación, ofrecimiento laboral)", () => {
		for (const calc of [
			{ _id: ID, type: "Calculado", classType: "civil" },
			{ _id: ID, type: "Calculado", classType: "liquidacion" },
			{ _id: ID, type: "Ofertado", classType: "laboral", subClassType: "despido" },
		]) {
			expect(destinoCalculo(calc)).toEqual({ to: `/apps/calc?saved=${ID}`, label: "Abrir en Mis cálculos", kind: "mis-calculos" });
		}
	});
});

describe("retroactivo previsional", () => {
	it("solo el retroactivo calculado (no el haber de caja) admite PDF/edición desde la carpeta", () => {
		expect(esRetroactivoPrevisional({ type: "Calculado", classType: "previsional", subClassType: "retroactivo" })).toBe(true);
		expect(esRetroactivoPrevisional({ type: "Calculado", classType: "previsional", subClassType: "haberCaja" })).toBe(false);
		expect(esRetroactivoPrevisional({ type: "Calculado", classType: "laboral" })).toBe(false);
	});

	it("la ruta de edición lleva la carpeta", () => {
		expect(rutaEditarRetroactivo({ _id: ID, folderId: FOLDER })).toBe(`/apps/calc/previsional?edit=${ID}&folder=${FOLDER}`);
		expect(rutaEditarRetroactivo({ _id: ID })).toBe(`/apps/calc/previsional?edit=${ID}`);
	});
});

describe("etiquetaCalculo", () => {
	it("calculadora y subtipo legibles; en intereses sin los códigos de tasa", () => {
		expect(etiquetaCalculo({ _id: ID, classType: "previsional", subClassType: "retroactivo" })).toBe("Previsional · Retroactivo");
		expect(etiquetaCalculo({ _id: ID, classType: "laboral", subClassType: "liquidación final" })).toBe("Laboral · Liquidación final");
		expect(etiquetaCalculo({ _id: ID, classType: "intereses", subClassType: "tasaPasivaBCRA,tasaActivaTnaBNA" })).toBe("Intereses");
		expect(etiquetaCalculo({ _id: ID, type: "Reclamado" })).toBeNull();
	});
});
