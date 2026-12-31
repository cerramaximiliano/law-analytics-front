import { describe, expect, it } from "vitest";
import { etiquetaVariacion, textoNovedad } from "./MiAnses";

describe("recibo con cambio fuera de la movilidad", () => {
	it("la etiqueta dice qué componente cambió y hacia dónde", () => {
		expect(etiquetaVariacion({ codigos: ["001/002", "001/003"], bajan: [] })).toBe("Subieron la PC y la PAP fuera de la movilidad");
		expect(etiquetaVariacion({ codigos: ["001/003"], bajan: ["001/003"] })).toBe("Bajó la PAP fuera de la movilidad");
		expect(etiquetaVariacion({ codigos: ["001/001", "001/003"], bajan: ["001/003"] })).toBe(
			"Subió la PBU; bajó la PAP fuera de la movilidad",
		);
	});
	it("sin detalle (lecturas viejas) queda la etiqueta general", () => {
		expect(etiquetaVariacion(undefined)).toBe("Cambio fuera de la movilidad");
	});
	it("la novedad de la carpeta incluye el detalle", () => {
		const n = { tipo: "recibo_variacion", numero: "15", antes: null, despues: "2026-12", detalle: "subió la PC", detectadaEl: null };
		expect(textoNovedad(n)).toContain("(subió la PC)");
	});
});
