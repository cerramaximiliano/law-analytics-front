import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import Planes from "./Planes";
import ApiService from "store/reducers/ApiService";
import { PLANES_RESPALDO } from "data/planesRespaldo";

vi.mock("hooks/usePublicIntegrations", () => ({ usePublicIntegrations: () => ({ integrations: [] }) }));

// jsdom no lo trae y framer-motion lo usa para animar la entrada de las tarjetas.
class ObservadorFalso {
	observe() {}
	unobserve() {}
	disconnect() {}
}
(globalThis as any).IntersectionObserver = ObservadorFalso;

const conPrecio = (basePrice: number, currency: string, activeDiscounts: object[] = []) =>
	PLANES_RESPALDO.map((p) =>
		p.planId === "standard" ? { ...p, hasEnvironments: true, pricingInfo: { ...p.pricingInfo, basePrice, currency }, activeDiscounts } : p,
	) as any;

const montar = () =>
	render(
		<MemoryRouter>
			<Planes />
		</MemoryRouter>,
	);

const esPrecio = (texto: string) => (_: string, el: Element | null) => el?.tagName === "H2" && el.textContent === texto;

describe("precio de los planes en el inicio", () => {
	beforeEach(() => vi.restoreAllMocks());

	it("muestra la moneda y la coma decimal con los datos de la API", async () => {
		vi.spyOn(ApiService, "getPublicPlans").mockResolvedValue({ success: true, data: conPrecio(8.5, "USD") } as any);
		montar();
		expect(await screen.findByText(esPrecio("US$ 8,50"))).toBeTruthy();
	});

	it("usa la moneda que informa la API", async () => {
		vi.spyOn(ApiService, "getPublicPlans").mockResolvedValue({ success: true, data: conPrecio(5000, "ARS") } as any);
		montar();
		expect(await screen.findByText(esPrecio("$ 5.000"))).toBeTruthy();
	});

	it("con descuento, el precio tachado y el final llevan el mismo formato", async () => {
		const descuento = { originalPrice: 8.5, finalPrice: 6.25 };
		vi.spyOn(ApiService, "getPublicPlans").mockResolvedValue({ success: true, data: conPrecio(8.5, "USD", [descuento]) } as any);
		montar();
		expect(await screen.findByText(esPrecio("US$ 6,25"))).toBeTruthy();
		expect(screen.getByText("US$ 8,50")).toBeTruthy();
	});

	it("si la API falla, el respaldo usa el mismo formato", async () => {
		vi.spyOn(ApiService, "getPublicPlans").mockRejectedValue(new Error("sin red"));
		montar();
		expect(await screen.findByText(esPrecio("US$ 7,99"))).toBeTruthy();
	});
});
