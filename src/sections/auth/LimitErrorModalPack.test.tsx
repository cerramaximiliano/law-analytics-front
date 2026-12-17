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
vi.mock("components/cards/PlanCard", () => ({ default: ({ plan }: any) => <div data-testid="plan-card">{plan.planId}</div> }));

// eslint-disable-next-line import/first
import { LimitErrorModal } from "./LimitErrorModal";
// eslint-disable-next-line import/first
import { esFaltaDePack, RUTA_PACK } from "utils/previsionalPack";

beforeEach(() => {
	vi.clearAllMocks();
	mockPlans.mockResolvedValue({ success: true, data: [{ planId: "standard" }] });
});

describe("aviso del Pack Previsional", () => {
	it("ofrece el pack y lleva a la suscripción, sin listar planes", () => {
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
		fireEvent.click(screen.getByText("Ver el Pack Previsional"));
		expect(onClose).toHaveBeenCalled();
		expect(navigate).toHaveBeenCalledWith(RUTA_PACK);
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
});
