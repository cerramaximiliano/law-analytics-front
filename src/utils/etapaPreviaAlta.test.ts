import { describe, expect, it } from "vitest";
import { errorMiAnsesAlta, payloadMediacion } from "./etapaPreviaAlta";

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
});
