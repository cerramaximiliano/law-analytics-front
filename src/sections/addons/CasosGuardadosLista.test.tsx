// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import CasosGuardadosLista from "./CasosGuardadosLista";
const { get, del, navigate } = vi.hoisted(() => ({ get: vi.fn(), del: vi.fn(), navigate: vi.fn() }));
vi.mock("utils/axios", () => ({ default: { get, delete: del, post: vi.fn(), patch: vi.fn() } }));
vi.mock("react-router-dom", () => ({ useNavigate: () => navigate }));
vi.mock("notistack", () => ({ enqueueSnackbar: vi.fn() }));

const caso = (extra: object) => ({
	id: "a1",
	tipo: "haber",
	titular: "Ana Pérez",
	folderId: null,
	folderName: "",
	prestacion: "jubilacion",
	fad: "2019-02-28",
	via: "credito",
	pagadoEl: "2026-12-27T12:00:00.000Z",
	gratisHasta: "2027-01-03T12:00:00.000Z",
	vigente: true,
	tieneHR: true,
	tieneR: false,
	...extra,
});

beforeEach(() => {
	get.mockResolvedValue({
		data: {
			casos: [
				caso({}),
				caso({ id: "b2", titular: "Beto Gómez", tieneR: true, vigente: false }),
				caso({ id: "c3", tipo: "retroactivo", titular: "Dora Ruiz", tieneHR: false, tieneR: true }),
			],
		},
	});
	del.mockResolvedValue({ data: { success: true } });
});
afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

describe("casos calculados (guardados solos)", () => {
	it("en el haber de caja lista los casos de haber, con su plazo, y los abre por su id", async () => {
		render(<CasosGuardadosLista vista="haber" ruta="/apps/calc/previsional/haber-caja" />);
		expect(await screen.findByText("Ana Pérez")).toBeInTheDocument();
		expect(screen.getByText("Beto Gómez")).toBeInTheDocument();
		expect(screen.queryByText("Dora Ruiz")).toBeNull();
		expect(screen.getAllByText("Haber de caja").length).toBeGreaterThan(0);
		expect(screen.getAllByText("Reajustado").length).toBeGreaterThan(0);
		// las copias guardadas a mano van aparte, con su título
		expect(screen.getByText("Copias guardadas")).toBeInTheDocument();
		expect(screen.getByText(/^hasta el 03\/01\/2027$/)).toBeInTheDocument();
		expect(screen.getByText(/^terminó el 03\/01\/2027$/)).toBeInTheDocument();
		fireEvent.click(screen.getAllByRole("button", { name: "Abrir" })[0]);
		expect(navigate).toHaveBeenCalledWith("/apps/calc/previsional/haber-caja?caso=a1");
	});

	it("en el retroactivo lista los que tienen un retroactivo calculado", async () => {
		render(<CasosGuardadosLista vista="retroactivo" ruta="/apps/calc/previsional" />);
		expect(await screen.findByText("Dora Ruiz")).toBeInTheDocument();
		expect(screen.getByText("Beto Gómez")).toBeInTheDocument();
		expect(screen.queryByText("Ana Pérez")).toBeNull();
	});

	it("borrar pide confirmación y avisa que el caso usado no se recupera", async () => {
		render(<CasosGuardadosLista vista="haber" ruta="/x" />);
		await screen.findByText("Ana Pérez");
		fireEvent.click(screen.getAllByRole("button", { name: /^Borrar el caso de / })[0]);
		expect(await screen.findByText(/El caso ya usado no se recupera/)).toBeInTheDocument();
		fireEvent.click(screen.getByTestId("confirmar-caso-aceptar"));
		await waitFor(() => expect(del).toHaveBeenCalledWith("/api/previsional/casos-guardados/a1"));
		await waitFor(() => expect(screen.queryByText("Ana Pérez")).toBeNull());
	});

	it("sin casos no muestra nada", async () => {
		get.mockResolvedValue({ data: { casos: [] } });
		const { container } = render(<CasosGuardadosLista vista="haber" ruta="/x" />);
		await waitFor(() => expect(get).toHaveBeenCalled());
		await waitFor(() => expect(container.querySelector('[data-testid="casos-guardados"]')).toBeNull());
		expect(screen.queryByText("Casos calculados")).toBeNull();
	});
	it("en pantallas angostas muestra un renglón por caso, sin tabla, con abrir y borrar", async () => {
		const original = window.matchMedia;
		window.matchMedia = ((q: string) => ({
			matches: true,
			media: q,
			addListener: () => {},
			removeListener: () => {},
			addEventListener: () => {},
			removeEventListener: () => {},
			onchange: null,
			dispatchEvent: () => false,
		})) as unknown as typeof window.matchMedia;
		try {
			render(<CasosGuardadosLista vista="haber" ruta="/apps/calc/previsional/haber-caja" />);
			await waitFor(() => expect(screen.getByTestId("casos-guardados-angosto")).toBeTruthy());
			expect(screen.queryByRole("table")).toBeNull();
			expect(screen.getByText("Ana Pérez")).toBeTruthy();
			fireEvent.click(screen.getAllByText("Abrir")[0]);
			expect(navigate).toHaveBeenCalledWith("/apps/calc/previsional/haber-caja?caso=a1");
			expect(screen.getByLabelText("Borrar el caso de Ana Pérez")).toBeTruthy();
		} finally {
			window.matchMedia = original;
		}
	});
});
