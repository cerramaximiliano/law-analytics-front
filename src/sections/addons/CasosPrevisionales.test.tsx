// Casos de liquidación previsional sueltos: oferta de compra, aviso de saldo y tarjeta de Suscripción.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import CasosPrevisionalesSection, { CasosOferta, CasosPrevisionalesAviso, olvidarVuelta, porCaso } from "./CasosPrevisionales";

const getPrevisionalPack = vi.fn();
const comprarCasos = vi.fn();
const confirmarCompraCasos = vi.fn();
const irAlPago = vi.fn();
vi.mock("api/anses", () => ({
	getPrevisionalPack: (...a: unknown[]) => getPrevisionalPack(...a),
	comprarCasos: (...a: unknown[]) => comprarCasos(...a),
	confirmarCompraCasos: (...a: unknown[]) => confirmarCompraCasos(...a),
	irAlPago: (...a: unknown[]) => irAlPago(...a),
}));

const paquetes = [
	{ casos: 1, precioUsd: 9 },
	{ casos: 5, precioUsd: 35 },
];
const casos = (extra = {}) => ({ saldo: 0, venceEl: null, diasVariantes: 7, acceso: false, vender: true, paquetes, ...extra });

// Con llaves: si la función devuelve el mock, vitest lo toma como limpieza y lo llama al terminar el test.
beforeEach(() => {
	getPrevisionalPack.mockReset();
	comprarCasos.mockReset();
	confirmarCompraCasos.mockReset();
	irAlPago.mockReset();
	olvidarVuelta();
	window.history.replaceState(null, "", "/");
});

describe("oferta de compra", () => {
	it("compacta: un botón por paquete; al tocarlo pide la página de pago al hub y lleva a ella", async () => {
		comprarCasos.mockResolvedValue("https://checkout.stripe.com/c/pay/x");
		render(<CasosOferta casos={casos()} compacto />);
		expect(screen.getByRole("button", { name: /5 casos · USD 35/ })).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: /1 caso · USD 9/ }));
		await waitFor(() => expect(irAlPago).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/x"));
		expect(comprarCasos).toHaveBeenCalledWith(1);
	});
	it("en la tarjeta: una opción por paquete con el precio por caso y el mejor precio marcado", async () => {
		comprarCasos.mockResolvedValue("https://checkout.stripe.com/c/pay/y");
		render(<CasosOferta casos={casos()} />);
		const opciones = screen.getAllByTestId("casos-paquete");
		expect(opciones).toHaveLength(casos().paquetes!.length);
		expect(opciones[0]).toHaveTextContent("1 caso");
		expect(opciones[0]).toHaveTextContent("USD 9");
		expect(opciones[1]).toHaveTextContent("USD 7 por caso");
		expect(opciones[opciones.length - 1]).toHaveTextContent("mejor precio");
		expect(opciones[0]).not.toHaveTextContent("mejor precio");
		fireEvent.click(opciones[1]);
		await waitFor(() => expect(irAlPago).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/y"));
		expect(comprarCasos).toHaveBeenCalledWith(5);
	});
	it("si el hub no puede abrir el pago, muestra su mensaje y deja volver a intentar", async () => {
		comprarCasos.mockRejectedValue({ response: { data: { message: "Ese paquete de casos ya no se ofrece" } } });
		render(<CasosOferta casos={casos()} />);
		fireEvent.click(screen.getAllByTestId("casos-paquete")[0]);
		expect(await screen.findByTestId("casos-compra-error")).toHaveTextContent("ya no se ofrece");
		expect(irAlPago).not.toHaveBeenCalled();
		expect(screen.getAllByTestId("casos-paquete")[0]).not.toBeDisabled();
	});
	it("precio por caso", () => {
		expect(porCaso({ casos: 10, precioUsd: 59 })).toBe(5.9);
		expect(porCaso({ casos: 5, precioUsd: 35 })).toBe(7);
	});
	it("con la venta cerrada no muestra nada", () => {
		const { container } = render(<CasosOferta casos={casos({ vender: false })} />);
		expect(container).toBeEmptyDOMElement();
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

describe("vuelta de la página de pago", () => {
	it("con ?casos=ok confirma la compra, avisa cuántos casos se acreditaron y limpia la dirección", async () => {
		window.history.replaceState(null, "", "/apps/profiles/account/subscription?casos=ok&session_id=cs_test_1");
		getPrevisionalPack.mockResolvedValue({ activo: false, creditos: casos({ saldo: 5, acceso: true }) });
		confirmarCompraCasos.mockResolvedValue({ estado: "acreditada", casos: 5, acreditada: true, saldo: 5 });
		render(<CasosPrevisionalesSection />);
		expect(await screen.findByTestId("casos-vuelta")).toHaveTextContent("se acreditaron 5 casos");
		expect(confirmarCompraCasos).toHaveBeenCalledWith("cs_test_1");
		expect(window.location.search).toBe("");
	});
	it("si el pago todavía no figura, lo dice sin dar los casos por acreditados", async () => {
		window.history.replaceState(null, "", "/apps/profiles/account/subscription?casos=ok&session_id=cs_test_2");
		getPrevisionalPack.mockResolvedValue({ activo: false, creditos: casos() });
		confirmarCompraCasos.mockResolvedValue({ estado: "pendiente", casos: 1, acreditada: false, saldo: 0 });
		render(<CasosPrevisionalesSection />);
		expect(await screen.findByTestId("casos-vuelta")).toHaveTextContent("Todavía no vemos el pago");
	});
	it("el aviso no se pierde si la página vuelve a montar la tarjeta mientras se confirma", async () => {
		window.history.replaceState(null, "", "/apps/profiles/account/subscription?casos=ok&session_id=cs_test_3");
		getPrevisionalPack.mockResolvedValue({ activo: false, creditos: casos({ saldo: 1, acceso: true }) });
		let resolver: (v: unknown) => void = () => undefined;
		confirmarCompraCasos.mockReturnValue(new Promise((r) => (resolver = r)));
		const primera = render(<CasosPrevisionalesSection />);
		await waitFor(() => expect(confirmarCompraCasos).toHaveBeenCalledTimes(1));
		primera.unmount();
		render(<CasosPrevisionalesSection />);
		resolver({ estado: "acreditada", casos: 1, acreditada: true, saldo: 1 });
		expect(await screen.findByTestId("casos-vuelta")).toHaveTextContent("se acreditó 1 caso");
		expect(confirmarCompraCasos).toHaveBeenCalledTimes(1);
	});
	it("si canceló el pago no confirma nada", async () => {
		window.history.replaceState(null, "", "/apps/profiles/account/subscription?casos=cancelado");
		getPrevisionalPack.mockResolvedValue({ activo: false, creditos: casos() });
		render(<CasosPrevisionalesSection />);
		await screen.findByTestId("casos-previsionales-section");
		expect(confirmarCompraCasos).not.toHaveBeenCalled();
		expect(window.location.search).toBe("");
	});
});
