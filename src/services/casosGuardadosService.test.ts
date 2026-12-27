import { describe, expect, it, vi } from "vitest";

import {
	calculadoraDesdeCaso,
	conMeta,
	conPlazo,
	esCasoCerrado,
	esPlazoVencido,
	esSinCasos,
	fechaCorta,
	idDeCaso,
	marcarCaso,
	pideConfirmarCaso,
	sinSaldoParaCasoNuevo,
} from "./casosGuardadosService";
vi.mock("utils/axios", () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));

const error = (status: number, data: object) => Object.assign(new Error(String(status)), { response: { status, data } });

describe("casos guardados: marca de la entrada", () => {
	it("la entrada marcada lleva el id del caso y los datos extra solo si ya tiene caso", () => {
		const e = marcarCaso({ prestacion: "jubilacion" }, "abc");
		expect(idDeCaso(e)).toBe("abc");
		expect(conMeta(e, { renovar: true })).toEqual({ prestacion: "jubilacion", _caso: { id: "abc", renovar: true } });
		const sin = { prestacion: "jubilacion" };
		expect(marcarCaso(sin, null)).toBe(sin);
		expect(conMeta(sin, { renovar: true })).toBe(sin);
		expect(idDeCaso(sin)).toBeNull();
	});
	it("reconoce las respuestas del hub", () => {
		expect(pideConfirmarCaso(error(409, { confirmarCaso: true }))).toBe(true);
		expect(esPlazoVencido(error(409, { plazoVencido: true }))).toBe(true);
		expect(esCasoCerrado(error(409, { hcCerrado: true }))).toBe(true);
		expect(esCasoCerrado(error(409, { riCerrado: true }))).toBe(true);
		expect(esSinCasos(error(403, { sinCreditos: true }))).toBe(true);
		expect(esSinCasos(error(429, { cupoCasos: true }))).toBe(true);
		expect(esPlazoVencido(error(403, { plazoVencido: true }))).toBe(false);
	});
});

describe("casos guardados: fechas", () => {
	it("una fecha sin hora se muestra como ese día; una con hora, en hora de Argentina", () => {
		expect(fechaCorta("2019-02-28")).toBe("28/02/2019");
		expect(fechaCorta("2027-01-03T02:00:00.000Z")).toBe("02/01/2027");
		expect(fechaCorta("")).toBe("");
		expect(fechaCorta("x")).toBe("");
	});
});

describe("casos guardados: plazo vencido", () => {
	it("pregunta y repite aceptando el cobro; sin aceptar devuelve null; otros errores pasan", async () => {
		const llamar = vi.fn(async (renovar: boolean) => {
			if (!renovar) throw error(409, { plazoVencido: true, mensaje: "terminó" });
			return "ok";
		});
		const si = vi.fn(async () => true);
		expect(await conPlazo(llamar, si)).toBe("ok");
		expect(si).toHaveBeenCalledWith("terminó");
		expect(llamar.mock.calls.map((c) => c[0])).toEqual([false, true]);
		expect(await conPlazo(llamar, async () => false)).toBeNull();
		await expect(conPlazo(async () => Promise.reject(error(500, {})), si)).rejects.toMatchObject({ response: { status: 500 } });
	});
});

describe("casos guardados: reabrir como haber de caja", () => {
	const base: any = {
		id: "abc",
		tipo: "haber",
		titular: "Ana Pérez",
		folderId: "f1",
		folderName: "Carpeta",
		pagadoEl: "2026-12-27T00:00:00Z",
		formulario: { reclamante: "Nombre viejo", fad: "2019-02-28" },
		hc: {
			input: { prestacion: "jubilacion" },
			entrada: { prestacion: "jubilacion", programa: "x" },
			resultado: { haber: 10 },
			datosVersion: "v1",
			programa: "x",
		},
		hr: null,
		r: null,
	};
	it("arma el guardado con la entrada marcada y el titular vigente del caso", () => {
		const c = calculadoraDesdeCaso(base);
		expect(c).toMatchObject({ _id: "abc", classType: "previsional", subClassType: "haberCaja", user: "Ana Pérez", folderId: "f1" });
		expect(c.variables.input).toEqual({ prestacion: "jubilacion", programa: "x", _caso: { id: "abc" } });
		expect(c.variables.formulario.reclamante).toBe("Ana Pérez");
		expect(c.variables.reajuste).toBeUndefined();
	});
	it("con reajustado guardado lo trae con sus opciones de pantalla", () => {
		const c = calculadoraDesdeCaso({
			...base,
			hr: {
				reajuste: { a: 1 },
				opciones: { betancur: true },
				respuesta: { reajuste: { a: 1 }, reajustado: { haberPuro: 5 }, entradaRetroactivo: { reclamado: {} } },
			},
		});
		expect(c.variables.reajuste).toMatchObject({ opciones: { betancur: true }, resultado: { haberPuro: 5 }, entrada: { a: 1 } });
	});
	it("un retroactivo independiente o un caso sin cálculo no se reabre como haber", () => {
		expect(calculadoraDesdeCaso({ ...base, tipo: "retroactivo" })).toBeNull();
		expect(calculadoraDesdeCaso({ ...base, hc: null })).toBeNull();
		expect(calculadoraDesdeCaso(null)).toBeNull();
	});
	it("sin saldo para un caso nuevo: solo cuando la cuenta paga caso por caso y no le queda ninguno", () => {
		const base = { cargado: true, packActivo: false, casos: { saldo: 0 } };
		expect(sinSaldoParaCasoNuevo(base, false)).toBe(true);
		expect(sinSaldoParaCasoNuevo({ ...base, casos: { saldo: 2 } }, false)).toBe(false);
		expect(sinSaldoParaCasoNuevo({ ...base, packActivo: true }, false)).toBe(false);
		expect(sinSaldoParaCasoNuevo(base, true)).toBe(false);
		expect(sinSaldoParaCasoNuevo({ ...base, cargado: false }, false)).toBe(false);
		expect(sinSaldoParaCasoNuevo({ ...base, casos: null }, false)).toBe(false);
	});
});
