import { describe, expect, it, vi } from "vitest";

import { calcularConCaso, idCasoDe, titularDe } from "./casoRetroactivo";
vi.mock("utils/axios", () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));

const error = (data: object) => Object.assign(new Error("409"), { response: { status: 409, data } });
const INPUT = { desde: "2020-03-01" };
const pedido = (extra: object) => ({ input: INPUT, values: { reclamante: "Dora Ruiz" }, hayGuardado: false, dias: 7, ...extra } as any);

// Reglas: la-ads/docs/producto/casos-previsionales-reglas.md
describe("retroactivo y casos", () => {
	it("el caso es el propio o el del haber del que sale; desvinculado del haber, ninguno", () => {
		expect(idCasoDe({ casoId: "ri1" })).toBe("ri1");
		expect(idCasoDe({ cadenaOrigen: { casoId: "hc1" } })).toBe("hc1");
		expect(idCasoDe({ cadenaOrigen: { casoId: "hc1", origenBorrado: true } })).toBeNull();
		expect(idCasoDe({})).toBeNull();
		expect(titularDe({ reclamante: "__CAUSA_VINCULADA__f1", folderName: "Ruiz c/ ANSES" })).toBe("Ruiz c/ ANSES");
		expect(titularDe({ reclamante: "  Dora  " })).toBe("Dora");
	});

	it("desde un haber con caso: viaja con su id y no pregunta nada", async () => {
		const calcular = vi.fn(async () => ({ ok: true }));
		const confirmar: any = vi.fn(async () => true);
		const values = { reclamante: "Ana", cadenaOrigen: { casoId: "hc1" } };
		expect(await calcularConCaso(pedido({ values, calcular, confirmar }))).toEqual({ ok: true });
		expect(calcular).toHaveBeenCalledWith({ ...INPUT, _caso: { id: "hc1", formulario: values } });
		expect(confirmar).not.toHaveBeenCalled();
	});

	it("con un retroactivo ya guardado avisa que se reemplaza: sin aceptar no calcula", async () => {
		const calcular = vi.fn(async () => ({ ok: true }));
		const values = { casoId: "ri1" };
		const no: any = vi.fn(async () => false);
		expect(await calcularConCaso(pedido({ values, hayGuardado: true, calcular, confirmar: no }))).toBeNull();
		expect(no.mock.calls[0][0].texto).toMatch(/se reemplaza por el nuevo/);
		expect(calcular).not.toHaveBeenCalled();
		expect(await calcularConCaso(pedido({ values, hayGuardado: true, calcular, confirmar: async () => true }))).toEqual({ ok: true });
	});

	it("independiente: si el hub pide aceptar el caso, pregunta y lo manda como nuevo con el titular", async () => {
		const calcular = vi.fn(async (input: any) => {
			if (!input._caso.nuevo) throw error({ confirmarCaso: true });
			return { ok: true };
		});
		const confirmar: any = vi.fn(async () => true);
		expect(await calcularConCaso(pedido({ calcular, confirmar }))).toEqual({ ok: true });
		expect(confirmar.mock.calls[0][0]).toMatchObject({ titulo: "Vas a usar 1 caso" });
		expect(confirmar.mock.calls[0][0].texto).toMatch(/Dora Ruiz/);
		expect(confirmar.mock.calls[0][0].puntos.join(" ")).toMatch(/quedan fijos.*sin costo durante 7 días.*se guarda solo/);
		expect(calcular.mock.calls[1][0]._caso).toMatchObject({ nuevo: true, titular: "Dora Ruiz", folderId: null });
		// sin aceptar no se usa el caso
		calcular.mockClear();
		expect(await calcularConCaso(pedido({ calcular, confirmar: async () => false }))).toBeNull();
		expect(calcular).toHaveBeenCalledTimes(1);
	});

	it("independiente con el retroactivo conservado en el plan: el hub no pide nada y no se pregunta", async () => {
		const calcular = vi.fn(async () => ({ ok: true }));
		const confirmar = vi.fn();
		await calcularConCaso(pedido({ calcular, confirmar }));
		expect(calcular).toHaveBeenCalledTimes(1);
		expect(confirmar).not.toHaveBeenCalled();
	});

	it("pasado el plazo sin costo pregunta y repite aceptando el cobro", async () => {
		const calcular = vi.fn(async (input: any) => {
			if (!input._caso.renovar) throw error({ plazoVencido: true, mensaje: "El plazo terminó. Recalcularlo usa 1 caso." });
			return { ok: true };
		});
		const confirmar: any = vi.fn(async () => true);
		expect(await calcularConCaso(pedido({ values: { casoId: "ri1" }, calcular, confirmar }))).toEqual({ ok: true });
		expect(confirmar.mock.calls[0][0]).toMatchObject({
			titulo: "El plazo sin costo terminó",
			texto: "El plazo terminó. Recalcularlo usa 1 caso.",
		});
		expect(calcular.mock.calls[1][0]._caso).toMatchObject({ id: "ri1", renovar: true });
	});

	it("otros errores del hub pasan tal cual", async () => {
		const calcular = vi.fn(async () => Promise.reject(error({ riCerrado: true, mensaje: "no se pueden cambiar" })));
		await expect(calcularConCaso(pedido({ values: { casoId: "ri1" }, calcular, confirmar: vi.fn() }))).rejects.toMatchObject({
			response: { data: { riCerrado: true } },
		});
	});
});
