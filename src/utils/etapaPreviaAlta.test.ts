import { describe, expect, it } from "vitest";
import { avisoCuil, errorMiAnsesAlta, formatearCuil, payloadMediacion } from "./etapaPreviaAlta";

describe("etapa previa en el alta", () => {
	it("la mediación va sin campos vacíos y con el monto como número", () => {
		expect(payloadMediacion({ memberPreFolder: "  ", amountPreFolder: "" })).toBeNull();
		expect(payloadMediacion({ memberPreFolder: "Dr. Pérez", amountPreFolder: "1.500.000,50", initialDatePreFolder: "2026-11-02" })).toEqual(
			{
				memberPreFolder: "Dr. Pérez",
				amountPreFolder: 1500000.5,
				initialDatePreFolder: "2026-11-02",
			},
		);
	});

	it("Mi ANSES pide CUIL válido, clave y autorización", () => {
		expect(errorMiAnsesAlta({})?.campo).toBe("miAnsesAlta.cuil");
		expect(errorMiAnsesAlta({ cuil: "20-12345678-0" })?.mensaje).toMatch(/no es válido/);
		expect(errorMiAnsesAlta({ cuil: "20-12345678-6" })?.campo).toBe("miAnsesAlta.clave");
		expect(errorMiAnsesAlta({ cuil: "20123456786", clave: "x" })?.campo).toBe("miAnsesAlta.consentimiento");
		expect(errorMiAnsesAlta({ cuil: "20123456786", clave: "x", consentimiento: true })).toBeNull();
	});
	it("el CUIL se escribe solo con números y con los guiones puestos", () => {
		expect(formatearCuil("hola")).toBe("");
		expect(formatearCuil("20a")).toBe("20");
		expect(formatearCuil("2012345")).toBe("20-12345");
		expect(formatearCuil("20-12345678-6")).toBe("20-12345678-6");
		expect(formatearCuil("201234567869999")).toBe("20-12345678-6");
	});

	it("avisa el CUIL mal escrito mientras se carga", () => {
		expect(avisoCuil("")).toBeUndefined();
		expect(avisoCuil("20-1234")).toBeUndefined();
		expect(avisoCuil("20-1234", true)).toMatch(/Faltan números/);
		expect(avisoCuil("20-12345678-0")).toMatch(/no es válido/);
		expect(avisoCuil("20-12345678-6", true)).toBeUndefined();
	});
	it("un CUIL ya vinculado en otra carpeta no deja avanzar; al cambiarlo, sí", () => {
		const alta = { cuil: "20-12345678-6", clave: "x", consentimiento: true };
		expect(errorMiAnsesAlta(alta)).toBeNull();
		const repetido = {
			...alta,
			yaVinculado: { cuil: "20123456786", mensaje: "Ese CUIL ya está vinculado a Mi ANSES en la carpeta «Uno»." },
		};
		expect(errorMiAnsesAlta(repetido)).toEqual({
			campo: "miAnsesAlta.cuil",
			mensaje: "Ese CUIL ya está vinculado a Mi ANSES en la carpeta «Uno».",
		});
		expect(errorMiAnsesAlta({ ...repetido, cuil: "27-12345678-0" })?.mensaje ?? "").not.toMatch(/ya está vinculado/);
	});
});
