/**
 * 403 del hub por falta del Pack Previsional (`addon: "previsional_pack"`): se ofrece el pack, no los planes.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const navigate = vi.fn();
const mockPlans = vi.fn();

vi.mock("react-redux", () => ({ useDispatch: () => vi.fn() }));
vi.mock("react-router-dom", () => ({ useNavigate: () => navigate }));
vi.mock("contexts/TeamContext", () => ({ useTeam: () => ({ isTeamMode: false, isOwner: false }) }));
vi.mock("store/reducers/ApiService", () => ({
	default: { getExtraFolders: vi.fn(), setExtraFolders: vi.fn(), getPublicPlans: (...a: any[]) => mockPlans(...a) },
}));
vi.mock("store/reducers/auth", () => ({ fetchCurrentSubscription: vi.fn(() => ({ type: "refresh" })) }));
vi.mock("store/reducers/snackbar", () => ({ openSnackbar: vi.fn((p) => ({ type: "snackbar", payload: p })) }));
const mockPack = vi.fn();
const mockCompra = vi.fn();
vi.mock("api/anses", () => ({ getPrevisionalPack: (...a: any[]) => mockPack(...a), getPackCompra: (...a: any[]) => mockCompra(...a) }));
vi.mock("components/cards/PlanCard", () => ({ default: ({ plan }: any) => <div data-testid="plan-card">{plan.planId}</div> }));

// eslint-disable-next-line import/first
import { LimitErrorModal } from "./LimitErrorModal";
// eslint-disable-next-line import/first
import { esFaltaDePack, RUTA_PACK } from "utils/previsionalPack";

beforeEach(() => {
	vi.clearAllMocks();
	mockPlans.mockResolvedValue({ success: true, data: [{ planId: "standard" }] });
	mockPack.mockResolvedValue({ activo: false, enVenta: true });
	mockCompra.mockResolvedValue({ purchaseBypass: null });
});

const aviso = () =>
	render(
		<LimitErrorModal
			open
			onClose={vi.fn()}
			message="Esta función es parte del Pack Previsional"
			addon="previsional_pack"
			upgradeRequired
		/>,
	);

describe("aviso del Pack Previsional", () => {
	it("ofrece el pack y lleva a la suscripción, sin listar planes", async () => {
		const onClose = vi.fn();
		render(
			<LimitErrorModal
				open
				onClose={onClose}
				message="Esta función es parte del Pack Previsional"
				addon="previsional_pack"
				upgradeRequired
			/>,
		);
		expect(screen.getByText("Pack Previsional")).toBeTruthy();
		expect(screen.queryByTestId("plan-card")).toBeNull();
		expect(mockPlans).not.toHaveBeenCalled();
		fireEvent.click(await screen.findByText("Ver el Pack Previsional"));
		expect(onClose).toHaveBeenCalled();
		expect(navigate).toHaveBeenCalledWith(RUTA_PACK);
	});

	it("con la venta cerrada: estará disponible pronto, con el contacto de soporte y sin el botón", async () => {
		mockPack.mockResolvedValue({ activo: false, enVenta: false });
		aviso();
		expect(await screen.findByText(/estará disponible pronto/)).toBeTruthy();
		expect(screen.getByText("soporte@lawanalytics.app").closest("a")?.getAttribute("href")).toBe(
			"mailto:soporte@lawanalytics.app?subject=Pack%20Previsional",
		);
		expect(screen.queryByText("Ver el Pack Previsional")).toBeNull();
	});

	it("con la venta cerrada, un administrador o una cuenta de prueba sí puede contratarlo", async () => {
		mockPack.mockResolvedValue({ activo: false, enVenta: false });
		mockCompra.mockResolvedValue({ purchaseBypass: { reason: "admin" } });
		aviso();
		expect(await screen.findByText("Ver el Pack Previsional")).toBeTruthy();
		expect(screen.queryByText(/estará disponible pronto/)).toBeNull();
	});

	it("si no se puede consultar el estado, muestra el botón como antes", async () => {
		mockPack.mockRejectedValue(new Error("red"));
		mockCompra.mockRejectedValue(new Error("red"));
		aviso();
		expect(await screen.findByText("Ver el Pack Previsional")).toBeTruthy();
	});

	it("sin addon sigue mostrando los planes", async () => {
		render(<LimitErrorModal open onClose={vi.fn()} message="Necesitás un plan" upgradeRequired />);
		await waitFor(() => expect(mockPlans).toHaveBeenCalled());
		expect(screen.queryByText("Ver el Pack Previsional")).toBeNull();
		expect(screen.getByText("Actualizá tu plan para continuar")).toBeTruthy();
	});

	it("reconoce el 403 del pack en el cuerpo y en el error de axios", () => {
		const cuerpo = { success: false, upgradeRequired: true, addon: "previsional_pack", message: "x" };
		expect(esFaltaDePack(cuerpo)).toBe(true);
		expect(esFaltaDePack({ response: { status: 403, data: cuerpo } })).toBe(true);
		expect(esFaltaDePack({ response: { status: 403, data: { upgradeRequired: true } } })).toBe(false);
		expect(esFaltaDePack(null)).toBe(false);
	});

	it("con la venta de casos abierta, el aviso ofrece comprar casos sueltos", async () => {
		mockPack.mockResolvedValue({
			activo: false,
			enVenta: true,
			creditos: {
				saldo: 0,
				venceEl: null,
				diasVariantes: 7,
				vender: true,
				ref: "u1",
				paquetes: [{ casos: 5, precioUsd: 35, url: "https://buy.stripe.com/cinco" }],
			},
		});
		render(<LimitErrorModal open onClose={vi.fn()} message="Esta función es parte del Pack Previsional" addon="previsional_pack" />);
		expect(await screen.findByTestId("aviso-pack-casos")).toHaveTextContent(/Liquidás pocos casos/);
		expect(screen.getByRole("link", { name: /5 casos · USD 35/ })).toHaveAttribute(
			"href",
			"https://buy.stripe.com/cinco?client_reference_id=u1",
		);
	});

	it("con la venta de casos cerrada no los ofrece", async () => {
		mockPack.mockResolvedValue({
			activo: false,
			enVenta: true,
			creditos: { saldo: 0, venceEl: null, diasVariantes: 7, vender: false, paquetes: [] },
		});
		render(<LimitErrorModal open onClose={vi.fn()} message="x" addon="previsional_pack" />);
		await waitFor(() => expect(mockPack).toHaveBeenCalled());
		expect(screen.queryByTestId("aviso-pack-casos")).toBeNull();
	});
});
