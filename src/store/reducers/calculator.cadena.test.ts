// El retroactivo encadenado a un haber de caja se reabre desde el listado del store. Si el listado no pide
// `cadenaPrevisional`, la pantalla cree que el haber de caja de origen se borró, muestra el retroactivo como desvinculado y
// al guardar los cambios le quita el vínculo (prueba local del 28/11/2026). Esta prueba fija que todos los listados lo pidan.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getCalculatorsByUserId } from "./calculator";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("axios", () => {
	class AxiosError extends Error {}
	return { default: { get, post: vi.fn(), put: vi.fn(), delete: vi.fn() }, AxiosError };
});
vi.mock("./userStats", () => ({ incrementUserStat: vi.fn(), updateUserStorage: vi.fn() }));

describe("listado de cálculos: trae el vínculo de la cadena previsional", () => {
	beforeEach(() => get.mockReset());

	it("el listado del usuario pide `cadenaPrevisional` y lo deja en el store", async () => {
		const guardado = {
			_id: "r1",
			classType: "previsional",
			cadenaPrevisional: { etapa: "retroactivo", origenRef: "h1", origenEtapa: "haberCaja" },
		};
		get.mockResolvedValue({ data: { calculators: [guardado] } });
		const dispatch = vi.fn();
		const estado = () => ({ calculator: { isInitialized: false, lastFetchedUserId: null, calculators: [] } });
		const res: any = await getCalculatorsByUserId("u1")(dispatch as any, estado);
		expect(get).toHaveBeenCalledTimes(1);
		expect(get.mock.calls[0][1].params.fields.split(",")).toContain("cadenaPrevisional");
		expect(res.calculators[0].cadenaPrevisional.origenRef).toBe("h1");
	});

	it("ningún listado de cálculos quedó sin pedirlo", async () => {
		const fs = await import("fs");
		const path = await import("path");
		const fuente = fs.readFileSync(path.resolve(__dirname, "calculator.ts"), "utf8");
		const listas = fuente.match(/"_id,date,folderId[^"]*"/g) || [];
		expect(listas.length).toBeGreaterThanOrEqual(6);
		for (const l of listas) expect(l).toContain("cadenaPrevisional");
	});
});
