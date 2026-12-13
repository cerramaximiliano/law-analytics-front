/**
 * Mi ANSES en la carpeta: los expedientes administrativos (dentro de «Expedientes relacionados») abren sus archivos
 * con un enlace temporal; el resumen (subsección de Información General) muestra estado, prestaciones e historia laboral.
 * Datos inventados.
 */
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import { AnsesExpedientes, AnsesResumen } from "../components/MiAnses";
import type { AnsesCarpeta } from "api/anses";

const getAnsesArchivoUrl = vi.fn();
vi.mock("api/anses", () => ({ getAnsesArchivoUrl: (...a: any[]) => getAnsesArchivoUrl(...a) }));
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
});
