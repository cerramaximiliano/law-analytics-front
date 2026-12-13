/**
 * Mi ANSES en la carpeta: los expedientes administrativos (dentro de «Expedientes relacionados») abren sus archivos
 * con un enlace temporal; el resumen (subsección de Información General) muestra estado, prestaciones e historia laboral.
 * Datos inventados.
 */
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import { AnsesExpedientes, AnsesResumen, AnsesVincular, cuilValido } from "../components/MiAnses";
import type { AnsesCarpeta, AnsesPack } from "api/anses";

const getAnsesArchivoUrl = vi.fn();
const vincularAnses = vi.fn();
const actualizarAnses = vi.fn();
const actualizarClaveAnses = vi.fn();
const pedirLecturaAnses = vi.fn();
vi.mock("api/anses", () => ({
	getAnsesArchivoUrl: (...a: any[]) => getAnsesArchivoUrl(...a),
	vincularAnses: (...a: any[]) => vincularAnses(...a),
	actualizarAnses: (...a: any[]) => actualizarAnses(...a),
	actualizarClaveAnses: (...a: any[]) => actualizarClaveAnses(...a),
	pedirLecturaAnses: (...a: any[]) => pedirLecturaAnses(...a),
}));
vi.mock("store", () => ({ dispatch: vi.fn() }));
vi.mock("store/reducers/snackbar", () => ({ openSnackbar: (x: any) => x }));

const base: AnsesCarpeta = {
	estado: {
		etiqueta: "Pérez",
		cuilMasked: "20-•••••678-6",
		enabled: true,
		syncStatus: "completed",
		statusReason: "ok",
		seguimientoAuto: true,
		frecuenciaDias: 7,
		lastSync: "2026-12-13T12:00:00Z",
		proxima: { tipo: "seguimiento", cuando: "2026-12-20T12:00:00Z" },
	},
	leidoEl: "2026-12-13T12:00:00Z",
	expedientes: [
		{
			numero: "024-20-00000000-0-001-1",
			solapa: "cerrados",
			tramite: "Jubilaciones",
			estadoTexto: "Resuelto",
			oficina: "UDAI Inventada",
			fechaAlta: "2020-03-01",
			fechaEstado: "2020-09-15",
			fechaResolucion: "2020-09-10",
			favorable: true,
			archivos: [
				{ nombre: "resolucion.pdf", idPortal: "id1", disponible: true, bytes: 2097152 },
				{ nombre: "anexo.pdf", idPortal: "id2", disponible: false, bytes: null },
			],
		},
		{
			numero: "024-20-00000000-0-002-1",
			solapa: "encurso",
			tramite: "Reajustes Varios",
			estadoTexto: null,
			oficina: null,
			fechaAlta: "2026-11-01",
			fechaEstado: "2026-12-01",
			fechaResolucion: null,
			favorable: null,
			archivos: [],
		},
	],
	historiaLaboral: {
		periodos: [{ razonSocial: "ACME SA", cuit: "30-00000000-0", desde: "2001-01", hasta: "2005-12" }],
		total: { anios: 5, meses: 0 },
		leidaEl: "2026-12-13T12:00:00Z",
	},
	prestaciones: [{ nroBenef: "111", tipo: "Jubilación" }],
	novedades: [],
};

describe("Mi ANSES en la carpeta", () => {
	beforeEach(() => getAnsesArchivoUrl.mockReset());

	it("expedientes: tarjetas con estado, fechas y archivos", () => {
		render(<AnsesExpedientes folderId="f1" data={base} />);
		expect(screen.getByText("Expedientes administrativos de ANSES")).toBeInTheDocument();
		expect(screen.getByText("1 en curso · 1 cerrados")).toBeInTheDocument();
		expect(screen.getByText("Favorable")).toBeInTheDocument();
		expect(screen.getByText("En curso")).toBeInTheDocument();
		expect(screen.getByText(/Inicio: 01\/03\/2020/)).toBeInTheDocument();
	});

	it("abre el archivo disponible con el enlace temporal y deja deshabilitado el pendiente", async () => {
		getAnsesArchivoUrl.mockResolvedValue("https://ejemplo.invalid/archivo");
		const abrir = vi.spyOn(window, "open").mockImplementation(() => null);
		render(<AnsesExpedientes folderId="f1" data={base} />);
		expect(screen.getByRole("button", { name: /anexo\.pdf · pendiente/ })).toBeDisabled();
		fireEvent.click(screen.getByRole("button", { name: /resolucion\.pdf · 2,0 MB/ }));
		await waitFor(() => expect(abrir).toHaveBeenCalledWith("https://ejemplo.invalid/archivo", "_blank", "noopener,noreferrer"));
		expect(getAnsesArchivoUrl).toHaveBeenCalledWith("f1", "id1");
		abrir.mockRestore();
	});

	it("expedientes: sin lectura todavía, y novedades de la última lectura", () => {
		const { unmount } = render(<AnsesExpedientes folderId="f1" data={{ ...base, leidoEl: null, expedientes: [] }} />);
		expect(screen.getByTestId("mi-anses-sin-lectura")).toBeInTheDocument();
		unmount();
		render(
			<AnsesExpedientes
				folderId="f1"
				data={{ ...base, novedades: [{ tipo: "expediente_resuelto", numero: "E-1", antes: "x", despues: "Resuelto", detectadaEl: null }] }}
			/>,
		);
		expect(screen.getByText(/Expediente resuelto E-1: Resuelto/)).toBeInTheDocument();
	});

	it("resumen: estado, prestaciones, historia laboral y acceso a los expedientes", () => {
		const ver = vi.fn();
		render(<AnsesResumen data={base} onVerExpedientes={ver} />);
		expect(screen.getByText("Al día")).toBeInTheDocument();
		expect(screen.getByText(/CUIL 20-•••••678-6/)).toBeInTheDocument();
		expect(screen.getByText("ACME SA")).toBeInTheDocument();
		expect(screen.getByText("01/2001")).toBeInTheDocument();
		expect(screen.getByText(/Total SIPA: 5 años 0 meses/)).toBeInTheDocument();
		expect(screen.getByText("Jubilación · N° 111")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: /Ver los 2 expedientes administrativos/ }));
		expect(ver).toHaveBeenCalled();
	});

	it("resumen: clave rechazada", () => {
		render(
			<AnsesResumen
				data={{
					...base,
					estado: {
						...base.estado,
						syncStatus: "error",
						statusReason: "clave_rechazada",
						lastSync: null,
						proxima: { motivo: "clave_rechazada" },
					},
				}}
			/>,
		);
		expect(screen.getAllByText(/ANSES rechazó la clave/).length).toBeGreaterThan(0);
	});

	describe("acciones sobre la clave vinculada", () => {
		beforeEach(() => [actualizarAnses, actualizarClaveAnses, pedirLecturaAnses].forEach((f) => f.mockReset()));

		it("sin folderId no hay acciones (vista de solo lectura)", () => {
			render(<AnsesResumen data={base} />);
			expect(screen.queryByRole("button", { name: "Actualizar clave" })).not.toBeInTheDocument();
		});

		it("pausa el seguimiento y pide una lectura completa", async () => {
			const cambio = vi.fn();
			actualizarAnses.mockResolvedValue({ ...base, estado: { ...base.estado, enabled: false } });
			pedirLecturaAnses.mockResolvedValue(base);
			render(<AnsesResumen data={base} folderId="f1" onCambio={cambio} />);
			fireEvent.click(screen.getByRole("button", { name: "Pausar seguimiento" }));
			await waitFor(() => expect(actualizarAnses).toHaveBeenCalledWith("f1", { enabled: false }));
			await waitFor(() => expect(cambio).toHaveBeenCalled());
			fireEvent.click(screen.getByRole("button", { name: "Pedir lectura completa" }));
			await waitFor(() => expect(pedirLecturaAnses).toHaveBeenCalledWith("f1"));
		});

		it("con la clave rechazada ofrece actualizarla y no pedir lectura", async () => {
			actualizarClaveAnses.mockResolvedValue(base);
			const rechazada = { ...base, estado: { ...base.estado, syncStatus: "error" as const, statusReason: "clave_rechazada" } };
			render(<AnsesResumen data={rechazada} folderId="f1" onCambio={vi.fn()} />);
			expect(screen.queryByRole("button", { name: "Pedir lectura completa" })).not.toBeInTheDocument();
			fireEvent.click(screen.getByRole("button", { name: "Actualizar clave" }));
			fireEvent.change(screen.getByLabelText("Clave de la Seguridad Social"), { target: { value: "nueva-clave" } });
			fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
			await waitFor(() => expect(actualizarClaveAnses).toHaveBeenCalledWith("f1", "nueva-clave"));
		});
	});
});

describe("Vincular Mi ANSES desde la carpeta", () => {
	const CUIL = "20-12345678-6"; // inventado, con dígito verificador correcto
	const pack = (o: Partial<AnsesPack> = {}): AnsesPack => ({
		activo: true,
		maxClientes: 10,
		usados: 3,
		disponibles: 7,
		clientesPorBloque: 10,
		enVenta: false,
		...o,
	});
	beforeEach(() => vincularAnses.mockReset());

	it("valida el dígito verificador del CUIL", () => {
		expect(cuilValido(CUIL)).toBe(true);
		expect(cuilValido("20123456780")).toBe(false);
		expect(cuilValido("123")).toBe(false);
	});

	it("sin pack y sin venta no muestra nada", () => {
		const { container } = render(<AnsesVincular folderId="f1" pack={pack({ activo: false, enVenta: false })} onVinculado={vi.fn()} />);
		expect(container).toBeEmptyDOMElement();
		const sinDatos = render(<AnsesVincular folderId="f1" pack={null} onVinculado={vi.fn()} />);
		expect(sinDatos.container).toBeEmptyDOMElement();
	});

	it("sin pack pero en venta: lo presenta sin el botón de vincular", () => {
		render(
			<AnsesVincular folderId="f1" pack={pack({ activo: false, enVenta: true, maxClientes: 0, disponibles: 0 })} onVinculado={vi.fn()} />,
		);
		expect(screen.getByText(/Es parte del Pack Previsional/)).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Vincular Mi ANSES" })).not.toBeInTheDocument();
	});

	it("cupo agotado: avisa y no deja vincular", () => {
		render(<AnsesVincular folderId="f1" pack={pack({ usados: 10, disponibles: 0 })} onVinculado={vi.fn()} />);
		expect(screen.getByText(/Ya vinculaste los 10 clientes/)).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Vincular Mi ANSES" })).not.toBeInTheDocument();
	});

	it("con el pack: exige CUIL válido, clave y autorización, y manda el CUIL sin guiones", async () => {
		const vinculado = vi.fn();
		vincularAnses.mockResolvedValue(base);
		render(<AnsesVincular folderId="f1" pack={pack()} onVinculado={vinculado} />);
		expect(screen.getByText(/Te quedan 7 de 10 clientes/)).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Vincular Mi ANSES" }));
		const enviar = screen.getByRole("button", { name: "Vincular" });
		expect(enviar).toBeDisabled();
		fireEvent.change(screen.getByLabelText("CUIL del cliente"), { target: { value: "20-12345678-0" } });
		expect(screen.getByText("El CUIL no es válido")).toBeInTheDocument();
		fireEvent.change(screen.getByLabelText("CUIL del cliente"), { target: { value: CUIL } });
		fireEvent.change(screen.getByLabelText("Clave de la Seguridad Social"), { target: { value: "abc123" } });
		expect(enviar).toBeDisabled();
		fireEvent.click(screen.getByRole("checkbox"));
		expect(enviar).toBeEnabled();
		fireEvent.click(enviar);
		await waitFor(() =>
			expect(vincularAnses).toHaveBeenCalledWith("f1", {
				cuil: "20123456786",
				clave: "abc123",
				etiqueta: undefined,
				frecuenciaDias: 7,
				consentimiento: true,
			}),
		);
		await waitFor(() => expect(vinculado).toHaveBeenCalledWith(base));
	});
});
