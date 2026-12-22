import { describe, expect, it } from "vitest";

import folderData from "data/folder.json";
import { completarBasicosDeCarpeta, esMateriaPrevisional } from "./datosCaso";

describe("datos básicos del alta manual", () => {
	it("lo vacío se guarda con estado «Nueva» y parte y materia «Sin definir»", () => {
		expect(completarBasicosDeCarpeta({ folderName: "Pérez c/ ANSES", status: "", orderStatus: "  ", materia: null })).toEqual({
			folderName: "Pérez c/ ANSES",
			status: "Nueva",
			orderStatus: "Sin definir",
			materia: "Sin definir",
		});
	});

	it("lo que el usuario eligió no se toca", () => {
		const v = { folderName: "X", status: "En Proceso", orderStatus: "Actor", materia: "Reajustes Varios" };
		expect(completarBasicosDeCarpeta(v)).toEqual(v);
	});

	it("«Reajustes Varios» está en la lista de materias y cuenta como previsional", () => {
		expect(folderData.materia).toContain("Reajustes Varios");
		expect(esMateriaPrevisional("Reajustes Varios")).toBe(true);
	});
});
