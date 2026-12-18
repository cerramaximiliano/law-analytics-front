import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import PrevisionalPackPublicCard from "./PrevisionalPackPublicCard";

const navigate = vi.fn();
let addons: unknown[] = [];
let isLoggedIn = false;

vi.mock("react-router-dom", () => ({ useNavigate: () => navigate }));
vi.mock("hooks/useAuth", () => ({ default: () => ({ isLoggedIn }) }));
vi.mock("hooks/usePublicAddons", () => ({ usePublicAddons: () => ({ addons, loading: false }) }));

const pack = (extra: object = {}) => ({
	key: "previsional_pack",
	displayName: "Pack Previsional",
	description: "",
	priceMonthly: 20,
	currency: "usd",
	interval: "month",
	available: true,
	requiredPlans: ["standard", "pro", "premium"],
	requiresIntegrationsAny: [],
	block: { clientesAnses: 10 },
	...extra,
});

describe("Pack Previsional en la página pública de planes", () => {
	beforeEach(() => {
		navigate.mockReset();
		isLoggedIn = false;
		addons = [];
	});

	it("muestra los casos por mes y los cálculos guardados de cada bloque que manda el hub", () => {
		addons = [pack({ block: { clientesAnses: 10, casosPorMes: 30, calculosGuardados: 10 } })];
		render(<PrevisionalPackPublicCard />);
		expect(screen.getByTestId("previsional-pack-publico-calculos")).toHaveTextContent(
			"Cálculos: 30 casos por mes y 10 guardados más por bloque",
		);
	});

	it("si el hub todavía no manda los casos, no inventa la línea", () => {
		addons = [pack()];
		render(<PrevisionalPackPublicCard />);
		expect(screen.queryByTestId("previsional-pack-publico-calculos")).toBeNull();
	});

	it("con la venta cerrada no se muestra", () => {
		addons = [pack({ available: false })];
		const { container } = render(<PrevisionalPackPublicCard />);
		expect(container).toBeEmptyDOMElement();
	});

	it("sin precio o sin el adicional en la lista no se muestra", () => {
		addons = [pack({ priceMonthly: null })];
		expect(render(<PrevisionalPackPublicCard />).container).toBeEmptyDOMElement();
		addons = [];
		expect(render(<PrevisionalPackPublicCard />).container).toBeEmptyDOMElement();
	});

	it("a la venta: muestra precio, cupo por bloque y lleva al registro a quien no tiene sesión", () => {
		addons = [pack()];
		render(<PrevisionalPackPublicCard />);
		expect(screen.getByTestId("previsional-pack-publico")).toBeInTheDocument();
		expect(screen.getByText(/10 clientes por bloque/)).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
		expect(navigate).toHaveBeenCalledWith("/register?source=previsional_pack&plan=standard");
	});

	it("muestra el subtítulo y lo que incluye que manda el hub (editable desde el panel)", () => {
		addons = [pack({ subtitle: "Subtítulo editado", incluye: ["Renglón uno", "Renglón dos"] })];
		render(<PrevisionalPackPublicCard />);
		expect(screen.getByText("Subtítulo editado")).toBeInTheDocument();
		expect(screen.getByText("Renglón uno")).toBeInTheDocument();
		expect(screen.getByText("Renglón dos")).toBeInTheDocument();
		expect(screen.queryByText(/Historia laboral/)).not.toBeInTheDocument();
	});

	it("sin contenido del hub usa la lista de respaldo, que nombra el retroactivo", () => {
		addons = [pack()];
		render(<PrevisionalPackPublicCard />);
		expect(
			screen.getByText(
				"Cálculos de haber de caja, haber reajustado y retroactivo: 30 casos por mes y 10 cálculos guardados más por bloque",
			),
		).toBeInTheDocument();
	});

	it("con sesión lleva a Suscripción", () => {
		addons = [pack()];
		isLoggedIn = true;
		render(<PrevisionalPackPublicCard />);
		fireEvent.click(screen.getByRole("button", { name: "Ver el pack en mi suscripción" }));
		expect(navigate).toHaveBeenCalledWith("/apps/profiles/account/subscription");
	});
});
