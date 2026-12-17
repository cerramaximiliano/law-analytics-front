import { describe, expect, it } from "vitest";
import { nombreCortoTribunal } from "./index";

describe("nombreCortoTribunal", () => {
	it("pone adelante el número del juzgado o la sala", () => {
		expect(nombreCortoTribunal({ tipo: "juzgado", nombre: "JUZGADO FEDERAL DE LA SEGURIDAD SOCIAL 7" })).toBe(
			"Juzgado 7 · FEDERAL DE LA SEGURIDAD SOCIAL",
		);
		expect(nombreCortoTribunal({ tipo: "juzgado", nombre: "JUZGADO NACIONAL DE 1RA INSTANCIA DEL TRABAJO NRO. 45" })).toBe(
			"Juzgado 45 · NACIONAL DE 1RA INSTANCIA DEL TRABAJO",
		);
		expect(nombreCortoTribunal({ tipo: "sala", nombre: "CAMARA FEDERAL DE LA SEGURIDAD SOCIAL - SALA 3" })).toBe(
			"Sala 3 · CAMARA FEDERAL DE LA SEGURIDAD SOCIAL",
		);
		expect(nombreCortoTribunal({ tipo: "sala", nombre: "CAMARA CIVIL - SALA F" })).toBe("Sala F · CAMARA CIVIL");
	});
	it("la Corte y lo que no reconoce", () => {
		expect(nombreCortoTribunal({ tipo: "corte", nombre: "CORTE SUPREMA DE JUSTICIA DE LA NACIÓN" })).toBe("Corte Suprema");
		expect(nombreCortoTribunal({ tipo: "juzgado", nombre: "JUZGADO DE FERIA" })).toBe("JUZGADO DE FERIA");
		expect(nombreCortoTribunal({ tipo: "otro", nombre: "TRIBUNAL ORAL EN LO CRIMINAL FEDERAL 6" })).toBe(
			"TRIBUNAL ORAL EN LO CRIMINAL FEDERAL 6",
		);
	});
});
