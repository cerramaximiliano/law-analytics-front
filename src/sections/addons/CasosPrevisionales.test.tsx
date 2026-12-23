// Casos de liquidación previsional sueltos: oferta de compra, aviso de saldo y tarjeta de Suscripción.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

import CasosPrevisionalesSection, { CasosOferta, CasosPrevisionalesAviso, urlDePago, porCaso } from "./CasosPrevisionales";

const getPrevisionalPack = vi.fn();
vi.mock("api/anses", () => ({ getPrevisionalPack: (...a: unknown[]) => getPrevisionalPack(...a) }));

const paquetes = [
	{ casos: 1, precioUsd: 9, url: "https://buy.stripe.com/uno" },
	{ casos: 5, precioUsd: 35, url: "https://buy.stripe.com/cinco" },
];
const casos = (extra = {}) => ({ saldo: 0, venceEl: null, diasVariantes: 7, acceso: false, vender: true, paquetes, ref: "u123", ...extra });

// Con llaves: si la función devuelve el mock, vitest lo toma como limpieza y lo llama al terminar el test.
beforeEach(() => {
	getPrevisionalPack.mockReset();
});

describe("oferta de compra", () => {
	it("compacta: un botón por paquete, con el enlace de pago y la referencia de la cuenta", () => {
		render(<CasosOferta casos={casos()} compacto />);
		const uno = screen.getByRole("link", { name: /1 caso · USD 9/ });
		expect(uno).toHaveAttribute("href", "https://buy.stripe.com/uno?client_reference_id=u123");
		expect(uno).toHaveAttribute("target", "_blank");
		expect(screen.getByRole("link", { name: /5 casos · USD 35/ })).toBeInTheDocument();
	});
	it("en la tarjeta: una opción por paquete con el precio por caso y el mejor precio marcado", () => {
		render(<CasosOferta casos={casos()} />);
		const opciones = screen.getAllByTestId("casos-paquete");
		expect(opciones).toHaveLength(casos().paquetes!.length);
		expect(opciones[0]).toHaveAttribute("href", "https://buy.stripe.com/uno?client_reference_id=u123");
		expect(opciones[0]).toHaveTextContent("1 caso");
		expect(opciones[0]).toHaveTextContent("USD 9");
		expect(opciones[1]).toHaveTextContent("USD 7 por caso");
		expect(opciones[opciones.length - 1]).toHaveTextContent("mejor precio");
		expect(opciones[0]).not.toHaveTextContent("mejor precio");
	});
	it("precio por caso", () => {
		expect(porCaso({ casos: 10, precioUsd: 59, url: "x" })).toBe(5.9);
		expect(porCaso({ casos: 5, precioUsd: 35, url: "x" })).toBe(7);
	});
	it("con la venta cerrada no muestra nada", () => {
		const { container } = render(<CasosOferta casos={casos({ vender: false })} />);
		expect(container).toBeEmptyDOMElement();
	});
	it("un enlace inválido queda como está", () => {
		expect(urlDePago({ casos: 1, precioUsd: 9, url: "no-es-url" }, "u1")).toBe("no-es-url");
	});
});

describe("aviso en las pantallas de cálculo", () => {
	it("con saldo y sin pack dice cuántos quedan y qué gasta", async () => {
		getPrevisionalPack.mockResolvedValue({ activo: false, creditos: casos({ saldo: 4, acceso: true }) });
		render(<CasosPrevisionalesAviso />);
		expect(await screen.findByTestId("casos-aviso")).toHaveTextContent(/Te quedan 4 casos.*usa 1.*7 días/);
	});
	it("sin saldo pero con un caso pagado, avisa que solo puede recalcular", async () => {
		getPrevisionalPack.mockResolvedValue({ activo: false, creditos: casos({ saldo: 0, acceso: true }) });
		render(<CasosPrevisionalesAviso />);
		expect(await screen.findByTestId("casos-aviso")).toHaveTextContent(/No te quedan casos/);
	});
	it("con el pack activo, o sin casos, no aparece", async () => {
		getPrevisionalPack.mockResolvedValue({ activo: true, creditos: casos({ saldo: 4, acceso: true }) });
		const { container, rerender } = render(<CasosPrevisionalesAviso />);
		await waitFor(() => expect(getPrevisionalPack).toHaveBeenCalled());
		expect(container).toBeEmptyDOMElement();
		getPrevisionalPack.mockResolvedValue({ activo: false, creditos: casos() });
		rerender(<CasosPrevisionalesAviso refresco={1} />);
		await waitFor(() => expect(getPrevisionalPack).toHaveBeenCalledTimes(2));
		expect(container).toBeEmptyDOMElement();
	});
	it("si la consulta falla no muestra nada", async () => {
		getPrevisionalPack.mockRejectedValue(new Error("x"));
		const { container } = render(<CasosPrevisionalesAviso />);
		await waitFor(() => expect(getPrevisionalPack).toHaveBeenCalled());
		expect(container).toBeEmptyDOMElement();
	});
});

describe("tarjeta de Suscripción", () => {
	it("muestra el saldo, el vencimiento y la compra", async () => {
		getPrevisionalPack.mockResolvedValue({ activo: false, creditos: casos({ saldo: 3, acceso: true, venceEl: "2027-12-23T12:00:00Z" }) });
		render(<CasosPrevisionalesSection />);
		expect(await screen.findByTestId("casos-saldo-numero")).toHaveTextContent("3");
		expect(screen.getByTestId("casos-saldo")).toHaveTextContent("casos disponibles");
		expect(screen.getByTestId("casos-reglas")).toHaveTextContent("sin costo durante 7 días");
		expect(screen.getByText(/23\/12\/2027/)).toBeInTheDocument();
		expect(screen.getByTestId("casos-oferta")).toBeInTheDocument();
	});
	it("sin saldo y con la venta cerrada no aparece", async () => {
		getPrevisionalPack.mockResolvedValue({ activo: false, creditos: casos({ vender: false }) });
		const { container } = render(<CasosPrevisionalesSection />);
		await waitFor(() => expect(getPrevisionalPack).toHaveBeenCalled());
		expect(container).toBeEmptyDOMElement();
	});
});
