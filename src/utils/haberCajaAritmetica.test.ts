import { describe, expect, it } from "vitest";
import { aritmeticaComponentes, serviciosComputados, valorDeRegla } from "./haberCajaAritmetica";

const base: any = {
	programa: "ansesPrpa",
	regimen: { codigo: "res140", descripcion: "" },
	ancla: "2005-03",
	mesParametros: "2005-03",
	mesValuacion: "2005-03",
	W: 2000,
	R: 0,
	PBU: 200,
	pbuDetalle: "2,5 × 80 × (1 + 0/100)",
	PC: 600,
	PAP: 170,
	porcentajes: { pc: 1.5, pap: 0.85 },
	anios: { pbu: 30, N1: 20, N1computados: 20, N2: 10 },
	meses: { antes: { n: 240, m: 0, p: 0 }, despues: { n: 120, m: 0, p: 0 } },
	promedios: { antes: 2000, despues: 2000 },
	topePC: 1600,
	topeAplicado: false,
	factorMovilidad: 1,
	prorrataReciprocidad: 100,
	haberPuro: 970,
	haber: 970,
	avisos: [],
};

describe("aritmeticaComponentes", () => {
	it("arma la cuenta de la PC y la PAP y cierra contra el motor", () => {
		const [pbu, pc, pap] = aritmeticaComponentes(base);
		expect(pbu.pasos[0]).toBe("2,5 × 80 × (1 + 0/100)");
		expect(pc.cierra).toBe(true);
		expect(pc.pasos.join(" | ")).toContain("1,5 % × 20 años = 30 % × 2.000,00 = 600,00");
		expect(pc.pasos.join(" | ")).toContain("No supera el tope del art. 26 (1.600,00)");
		expect(pap.cierra).toBe(true);
		expect(pap.pasos.join(" | ")).toContain("0,85 % × 10 años = 8,5 % × 2.000,00 = 170,00");
		expect(pc.nota).toBeUndefined();
	});

	it("muestra el promedio ponderado cuando hay autónomos y simultáneos", () => {
		// ((60 + 12) × 500 + (168 + 12) × 2000) ÷ 240 = 1650
		const r = {
			...base,
			R: 500,
			meses: { ...base.meses, antes: { n: 168, m: 60, p: 12 } },
			promedios: { antes: 1650, despues: 2000 },
			PC: 495,
		};
		const pc = aritmeticaComponentes(r)[1];
		expect(pc.pasos[0]).toBe(
			"Promedio ponderado por los meses de cada clase: ((60 + 12) × 500,00 + (168 + 12) × 2.000,00) ÷ 240 = 1.650,00",
		);
		expect(pc.cierra).toBe(true);
	});

	it("con el tope del art. 26 eliminado (haber reajustado) dice que lo supera y no se aplica", () => {
		const [, pc] = aritmeticaComponentes({ ...base, topePC: 500, topeAplicado: false });
		expect(pc.pasos.join(" | ")).toContain("Supera el tope del art. 26 (500,00): no se aplica (tope eliminado)");
		expect(pc.pasos.join(" | ")).not.toContain("No supera");
	});

	it("aplica el tope del art. 26 y la movilidad hasta el mes de la valuación", () => {
		const r = { ...base, topePC: 500, topeAplicado: true, factorMovilidad: 1.1, mesValuacion: "2005-09", PC: 550, PAP: 187 };
		const [pbu, pc, pap] = aritmeticaComponentes(r);
		expect(pbu.pasos).toContain("Valuada en 09/2005");
		expect(pc.pasos.join(" | ")).toContain("Supera el tope del art. 26 (500,00): se toma el tope");
		expect(pc.pasos.join(" | ")).toContain("× 1,1 de movilidad acumulada de 03/2005 a 09/2005");
		expect(pc.cierra).toBe(true);
		expect(pap.cierra).toBe(true);
	});

	it("reconoce el recálculo de la PAP al 1,5 % desde 7/2007", () => {
		const r = { ...base, mesValuacion: "2007-08", PAP: 300 };
		const pap = aritmeticaComponentes(r)[2];
		expect(pap.pasos.join(" | ")).toContain("× 1,5 ÷ 0,85");
		expect(pap.cierra).toBe(true);
	});

	it("avisa cuando el importe del motor lleva ajustes que la cuenta no muestra", () => {
		const pc = aritmeticaComponentes({ ...base, PC: 731.2 })[1];
		expect(pc.cierra).toBe(false);
		expect(pc.nota).toMatch(/ajustes posteriores/);
	});

	it("no arma cuentas sin PBU, PC ni PAP ni con resultados sin los ingredientes", () => {
		expect(aritmeticaComponentes({ ...base, retiroInvalidez: { norma: "" } })).toEqual([]);
		expect(aritmeticaComponentes({ ...base, promedios: undefined })).toEqual([]);
	});

	it("sin años posteriores a 7/1994 la PAP no lleva cuenta", () => {
		const pap = aritmeticaComponentes({ ...base, anios: { ...base.anios, N2: 0 }, PAP: 0 })[2];
		expect(pap.pasos).toEqual(["Sin años de servicios posteriores a 7/1994"]);
		expect(pap.cierra).toBe(true);
	});
});

describe("serviciosComputados y valorDeRegla", () => {
	it("lista solo las clases con meses", () => {
		expect(serviciosComputados(base)).toEqual([{ clase: "Relación de dependencia (n)", antes: 240, despues: 120 }]);
		expect(serviciosComputados({ ...base, meses: undefined })).toEqual([]);
	});
	it("traduce los valores de las reglas", () => {
		expect(valorDeRegla(true)).toBe("Sí");
		expect(valorDeRegla("cesacion")).toBe("Mes de la cesación");
		expect(valorDeRegla("otra")).toBe("otra");
		// una regla que no rige en el caso (zona austral sin zona) no imprime «null»
		expect(valorDeRegla(null)).toBe("No corresponde");
		expect(valorDeRegla(undefined)).toBe("No corresponde");
	});
});
