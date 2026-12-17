import { describe, expect, it } from "vitest";
import { claveFiltro, opcionesDe, aplicarFiltros } from "utils/filtrosPorCampo";
import { CAMPOS_FILTRO_CASO, claveLey, esCuentaPrevisional, formatoCuil } from "utils/datosCaso";

describe("datos del caso", () => {
	it("la misma ley escrita distinto es una sola opción", () => {
		const k = (v: string) => claveLey(claveFiltro(v));
		expect(k("Ley 24.241 (SIPA)")).toBe("ley 24241");
		expect(k("ley 24241")).toBe("ley 24241");
		expect(k("24.241")).toBe("ley 24241");
		expect(k("DNU 274/2024 (movilidad)")).toBe("decreto 274/2024");
		expect(k("Decreto 274/2024")).toBe("decreto 274/2024");
		expect(k("Convenio internacional")).toBe("convenio internacional");
	});

	it("formatea el CUIL", () => {
		expect(formatoCuil("20123456786")).toBe("20-12345678-6");
		expect(formatoCuil("123")).toBe("123");
		expect(formatoCuil(undefined)).toBe("");
	});

	it("filtra por ley y por tipo de proceso", () => {
		const folders = [
			{ _id: "a", datosCaso: { ley: "Ley 24.241 (SIPA)", proceso: "Reajuste de haberes" } },
			{ _id: "b", datosCaso: { ley: "ley 24241", proceso: "Pensión por fallecimiento" } },
			{ _id: "c", datosCaso: { ley: "Ley 18.037 (dependientes, régimen anterior)", proceso: "Reajuste de haberes" } },
			{ _id: "d" },
		];
		const ley = CAMPOS_FILTRO_CASO.find((c) => c.id === "ley")!;
		const opciones = opcionesDe(ley, folders);
		expect(opciones.map((o) => [o.label, o.cantidad])).toEqual([
			["Ley 18.037 (dependientes, régimen anterior)", 1],
			["Ley 24.241 (SIPA)", 2],
			["(Sin dato)", 1],
		]);
		expect(aplicarFiltros(folders, CAMPOS_FILTRO_CASO, { ley: ["ley 24241"], proceso: [] }).map((f) => f._id)).toEqual(["a", "b"]);
		expect(aplicarFiltros(folders, CAMPOS_FILTRO_CASO, { ley: ["ley 24241"], proceso: ["reajuste de haberes"] }).map((f) => f._id)).toEqual(
			["a"],
		);
	});

	it("solo las cuentas que trabajan previsional ven los filtros", () => {
		expect(esCuentaPrevisional([{ folderFuero: "Civil", materia: "Despido" }])).toBe(false);
		expect(esCuentaPrevisional([{ folderFuero: "Civil", materia: "Despido" }, { folderFuero: "Seguridad Social" }])).toBe(true);
		expect(esCuentaPrevisional([{ folderFuero: "CSS" }])).toBe(true);
		expect(esCuentaPrevisional([{ materia: "Reajuste de haberes" }])).toBe(true);
		expect(esCuentaPrevisional([{ materia: "Jubilación por invalidez" }])).toBe(true);
		expect(esCuentaPrevisional([{ datosCaso: { ley: "Ley 20.744" } }])).toBe(true);
		expect(esCuentaPrevisional([])).toBe(false);
	});
});
