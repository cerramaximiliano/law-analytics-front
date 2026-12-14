import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

import PrevisionalPackSection from "./PrevisionalPackSection";

const getPrevisionalPack = vi.fn();
vi.mock("utils/mcpBannerCopy", () => ({ formatMonthlyPrice: (m: number, c: string) => `${c.toUpperCase()} ${m}/mes` }));
vi.mock("api/anses", () => ({ getPrevisionalPack: (...a: any[]) => getPrevisionalPack(...a) }));
vi.mock("hooks/usePublicAddons", () => ({
	usePublicAddons: () => ({ addons: [{ key: "previsional_pack", priceMonthly: 19, currency: "usd" }], loading: false }),
}));

const base = { activo: false, maxClientes: 0, usados: 0, disponibles: 0, clientesPorBloque: 10, enVenta: false };

describe("Pack Previsional en suscripción y planes", () => {
	// Con llaves: si el hook devuelve el mock, vitest lo toma como función de limpieza y lo llama al terminar el test.
	beforeEach(() => {
		getPrevisionalPack.mockReset();
	});

	it("sin pack y sin venta no muestra nada", async () => {
		getPrevisionalPack.mockResolvedValue(base);
		const { container } = render(<PrevisionalPackSection />);
		await waitFor(() => expect(getPrevisionalPack).toHaveBeenCalled());
		expect(container).toBeEmptyDOMElement();
	});

	it("activo por habilitación manual: bloques, origen y clientes usados", async () => {
		getPrevisionalPack.mockResolvedValue({
			...base,
			activo: true,
			maxClientes: 10,
			usados: 1,
			disponibles: 9,
			bloques: { comprados: 0, otorgados: 1, total: 1 },
		});
		render(<PrevisionalPackSection />);
		const s = await screen.findByTestId("previsional-pack");
		expect(s).toHaveTextContent("Activo · 1 bloque");
		expect(s).toHaveTextContent("1 de 10");
		expect(s).toHaveTextContent("Otorgado por Law Analytics, sin cargo.");
	});

	it("a la venta y sin pack: precio por bloque y cómo sumarlo", async () => {
		getPrevisionalPack.mockResolvedValue({ ...base, enVenta: true });
		render(<PrevisionalPackSection />);
		const s = await screen.findByTestId("previsional-pack");
		expect(s).toHaveTextContent("USD 19/mes");
		expect(s).toHaveTextContent("soporte@lawanalytics.app");
		expect(s).toHaveTextContent("Recibos de haberes mes a mes");
	});

	it("si el hub falla, no muestra nada", async () => {
		getPrevisionalPack.mockRejectedValue(new Error("red"));
		const { container } = render(<PrevisionalPackSection />);
		await waitFor(() => expect(getPrevisionalPack).toHaveBeenCalledTimes(1));
		expect(container).toBeEmptyDOMElement();
	});
});
