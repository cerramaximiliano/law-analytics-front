import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import PrevisionalPackSection from "./PrevisionalPackSection";

const getPrevisionalPack = vi.fn();
vi.mock("utils/mcpBannerCopy", () => ({ formatMonthlyPrice: (m: number, c: string) => `${c.toUpperCase()} ${m}/mes` }));
const getPackCompra = vi.fn();
const setPackBloques = vi.fn();
vi.mock("api/anses", () => ({
	getPrevisionalPack: (...a: any[]) => getPrevisionalPack(...a),
	getPackCompra: (...a: any[]) => getPackCompra(...a),
	setPackBloques: (...a: any[]) => setPackBloques(...a),
}));
vi.mock("react-redux", () => ({ useDispatch: () => () => undefined }));
vi.mock("store/reducers/auth", () => ({ fetchCurrentSubscription: () => ({ type: "x" }) }));
vi.mock("store/reducers/snackbar", () => ({ openSnackbar: (p: any) => ({ type: "snack", p }) }));
vi.mock("hooks/usePublicAddons", () => ({
	usePublicAddons: () => ({ addons: [{ key: "previsional_pack", priceMonthly: 19, currency: "usd" }], loading: false }),
}));

const base = { activo: false, maxClientes: 0, usados: 0, disponibles: 0, clientesPorBloque: 10, enVenta: false };

describe("Pack Previsional en suscripción y planes", () => {
	// Con llaves: si el hook devuelve el mock, vitest lo toma como función de limpieza y lo llama al terminar el test.
	beforeEach(() => {
		getPrevisionalPack.mockReset();
		getPackCompra.mockReset();
		getPackCompra.mockRejectedValue(new Error("sin datos de compra"));
		setPackBloques.mockReset();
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

	it("integrante de un equipo: usa el pack del dueño y no se le ofrece comprar bloques", async () => {
		getPrevisionalPack.mockResolvedValue({
			...base,
			activo: true,
			deEquipo: true,
			maxClientes: 10,
			usados: 3,
			disponibles: 7,
			bloques: { comprados: 1, otorgados: 0, total: 1 },
		});
		getPackCompra.mockResolvedValue({ canIncrease: true, canDecrease: false, eligibilityReason: null, blocks: { current: 0, scheduled: null } });
		render(<PrevisionalPackSection />);
		const s = await screen.findByTestId("previsional-pack");
		expect(s).toHaveTextContent("Es el Pack Previsional del dueño de tu equipo");
		expect(s).not.toHaveTextContent("Incluido en tu suscripción.");
		expect(screen.queryByRole("button", { name: /Contratar|Sumar|bloque/i })).toBeNull();
	});

	it("casos del período contado desde la contratación y cupos que manda el hub", async () => {
		getPrevisionalPack.mockResolvedValue({
			...base,
			activo: true,
			maxClientes: 10,
			usados: 2,
			disponibles: 8,
			bloques: { comprados: 1, otorgados: 0, total: 1 },
			calculos: {
				desde: "2026-12-14T15:00:00Z",
				casos: { limite: 10, usados: 4, disponibles: 6, desde: "2026-12-14T03:00:00Z", renuevaEl: "2027-01-14T03:00:00Z" },
				guardadosExtra: 10,
				casosPorBloque: 10,
				guardadosPorBloque: 10,
			},
		});
		render(<PrevisionalPackSection />);
		const casos = await screen.findByTestId("pack-casos-mes");
		expect(casos).toHaveTextContent("Casos calculados desde el 14/12");
		expect(casos).toHaveTextContent("4 de 10");
		expect(casos).toHaveTextContent(/se renueva el 14\/0?1\./);
		expect(screen.getByTestId("previsional-pack-calculos")).toHaveTextContent("Cálculos: 10 casos por mes y 10 guardados más por bloque");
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

	const compra = (extra: any = {}) => ({
		key: "previsional_pack",
		block: { clientesAnses: 10 },
		maxBlocks: 20,
		price: { amount: 19, currency: "usd" },
		plan: "standard",
		blocks: { purchased: 0, scheduled: null, scheduledAt: null, granted: 0, counted: 0, minPurchased: 0 },
		clientes: { usados: 0, max: 0, disponibles: 0 },
		eligible: true,
		eligibilityReason: null,
		publicAvailable: true,
		maintenanceMessage: null,
		purchaseBypass: null,
		canIncrease: true,
		canDecrease: false,
		nextBillingDate: "2027-01-10T00:00:00.000Z",
		...extra,
	});

	it("en venta: ofrece contratar un bloque, confirma y paga", async () => {
		getPrevisionalPack.mockResolvedValue({ ...base, enVenta: true });
		getPackCompra.mockResolvedValue(compra());
		setPackBloques.mockResolvedValue({ success: true, result: "increased", blocks: 1 });
		render(<PrevisionalPackSection />);
		const m = await screen.findByTestId("previsional-pack-manager");
		expect(screen.getByTestId("previsional-pack-elegido")).toHaveTextContent("1 bloque");
		expect(screen.getByTestId("previsional-pack-cupo")).toHaveTextContent("10 clientes");
		expect(m).toHaveTextContent("USD 19/mes en total");
		expect(screen.getByTestId("previsional-pack")).not.toHaveTextContent("soporte@lawanalytics.app");
		fireEvent.click(screen.getByTestId("previsional-pack-aplicar"));
		expect(await screen.findByText("Contratar el Pack Previsional")).toBeInTheDocument();
		fireEvent.click(screen.getByTestId("previsional-pack-confirmar"));
		await waitFor(() => expect(setPackBloques).toHaveBeenCalledWith(1));
		await waitFor(() => expect(getPackCompra).toHaveBeenCalledTimes(2));
	});

	it("con clientes vinculados no deja elegir menos bloques que los necesarios: del mínimo salta a la baja", async () => {
		getPrevisionalPack.mockResolvedValue({
			...base,
			activo: true,
			maxClientes: 30,
			usados: 14,
			disponibles: 16,
			bloques: { comprados: 3, otorgados: 0, total: 3 },
		});
		getPackCompra.mockResolvedValue(
			compra({
				blocks: { purchased: 3, scheduled: null, scheduledAt: null, granted: 0, counted: 3, minPurchased: 2 },
				clientes: { usados: 14, max: 30, disponibles: 16 },
				canDecrease: true,
			}),
		);
		render(<PrevisionalPackSection />);
		await screen.findByTestId("previsional-pack-manager");
		expect(screen.getByTestId("previsional-pack-minimo")).toHaveTextContent("necesitás al menos 2 bloques");
		const menos = screen.getByLabelText("Quitar un bloque");
		fireEvent.click(menos);
		expect(screen.getByTestId("previsional-pack-elegido")).toHaveTextContent("2 bloques");
		fireEvent.click(menos);
		expect(screen.getByTestId("previsional-pack-elegido")).toHaveTextContent("Sin pack");
		expect(screen.getByTestId("previsional-pack-aplicar")).toHaveTextContent("Dar de baja");
	});

	it("si el hub rechaza el cambio, muestra su mensaje y no cierra", async () => {
		getPrevisionalPack.mockResolvedValue({ ...base, enVenta: true });
		getPackCompra.mockResolvedValue(compra());
		setPackBloques.mockResolvedValue({ success: false, code: "CARD_DECLINED", message: "Tu tarjeta fue rechazada." });
		render(<PrevisionalPackSection />);
		await screen.findByTestId("previsional-pack-manager");
		fireEvent.click(screen.getByTestId("previsional-pack-aplicar"));
		fireEvent.click(await screen.findByTestId("previsional-pack-confirmar"));
		expect(await screen.findByText("Tu tarjeta fue rechazada.")).toBeInTheDocument();
		expect(getPackCompra).toHaveBeenCalledTimes(1);
	});

	it("plan gratuito: explica que hace falta un plan pago y no ofrece el selector", async () => {
		getPrevisionalPack.mockResolvedValue({ ...base, enVenta: true });
		getPackCompra.mockResolvedValue(compra({ eligible: false, eligibilityReason: "paid_plan_required", canIncrease: false }));
		render(<PrevisionalPackSection />);
		const m = await screen.findByTestId("previsional-pack-manager");
		expect(m).toHaveTextContent("se suma a un plan Estándar, Pro o Premium");
		expect(screen.queryByTestId("previsional-pack-aplicar")).toBeNull();
	});

	it("prueba gratis: no se puede contratar y ofrece escribir a soporte", async () => {
		getPrevisionalPack.mockResolvedValue({ ...base, enVenta: true });
		getPackCompra.mockResolvedValue(compra({ eligible: false, eligibilityReason: "trial", canIncrease: false }));
		render(<PrevisionalPackSection />);
		const aviso = await screen.findByTestId("pack-sin-acceso");
		expect(aviso).toHaveTextContent("Durante la prueba gratis no se puede contratar el Pack Previsional");
		expect(screen.getByRole("link", { name: "soporte@lawanalytics.app" })).toHaveAttribute(
			"href",
			expect.stringContaining("mailto:soporte@lawanalytics.app"),
		);
		expect(screen.queryByTestId("previsional-pack-aplicar")).toBeNull();
	});
});
