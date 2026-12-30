import { vi } from "vitest";
import axios from "axios";
import { configureStore } from "@reduxjs/toolkit";
import reducer, { getInterestRates } from "store/reducers/interestRates";

const get = vi.spyOn(axios, "get");

const tienda = () => configureStore({ reducer: { interestRates: reducer } });
const TASA = { label: "Tasa Pasiva BCRA", value: "tasaPasivaBCRA", fechaInicio: "2020-01-01", fechaUltima: "2026-12-29" };

describe("lista de tasas de interés", () => {
	beforeEach(() => {
		get.mockReset();
		vi.spyOn(console, "error").mockImplementation(() => undefined);
	});

	test("un fallo deja el error a la vista y no da la carga por hecha", async () => {
		get.mockRejectedValueOnce(new Error("Network Error"));
		const store = tienda();
		await store.dispatch(getInterestRates("u1") as any);
		const s = store.getState().interestRates;
		expect(s.rates).toEqual([]);
		expect(s.error).toBe("Network Error");
		expect(s.isInitialized).toBe(false);
		expect(s.isLoading).toBe(false);
	});

	test("después de un fallo, el pedido siguiente vuelve a ir al servidor y carga las tasas", async () => {
		get.mockRejectedValueOnce(new Error("Network Error"));
		get.mockResolvedValueOnce({ data: [TASA] });
		const store = tienda();
		await store.dispatch(getInterestRates("u1") as any);
		await store.dispatch(getInterestRates("u1") as any);
		const s = store.getState().interestRates;
		expect(get).toHaveBeenCalledTimes(2);
		expect(s.rates.map((r) => r.value)).toEqual(["tasaPasivaBCRA"]);
		expect(s.error).toBeNull();
		expect(s.isInitialized).toBe(true);
	});

	test("una respuesta sin tasas cuenta como fallo, no como lista vacía válida", async () => {
		get.mockResolvedValueOnce({ data: [] });
		const store = tienda();
		await store.dispatch(getInterestRates("u1") as any);
		const s = store.getState().interestRates;
		expect(s.isInitialized).toBe(false);
		expect(s.error).toBe("El servidor no devolvió tasas de interés");
	});

	test("con las tasas cargadas no se vuelve a pedir", async () => {
		get.mockResolvedValueOnce({ data: [TASA] });
		const store = tienda();
		await store.dispatch(getInterestRates("u1") as any);
		await store.dispatch(getInterestRates("u1") as any);
		expect(get).toHaveBeenCalledTimes(1);
	});
});
