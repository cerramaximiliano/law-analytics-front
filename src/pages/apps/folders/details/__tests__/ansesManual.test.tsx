import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { AnsesManualDatos } from "api/anses";

import { AnsesManual, fechaCorta } from "../components/AnsesManual";

const crearAnsesManual = vi.fn();
const editarAnsesManual = vi.fn();
const borrarAnsesManual = vi.fn();
const subirArchivoAnsesManual = vi.fn();
const borrarArchivoAnsesManual = vi.fn();
const guardarDatosCaso = vi.fn();
vi.mock("api/anses", () => ({
	guardarDatosCaso: (...a: unknown[]) => guardarDatosCaso(...a),
	crearAnsesManual: (...a: unknown[]) => crearAnsesManual(...a),
	editarAnsesManual: (...a: unknown[]) => editarAnsesManual(...a),
	borrarAnsesManual: (...a: unknown[]) => borrarAnsesManual(...a),
	subirArchivoAnsesManual: (...a: unknown[]) => subirArchivoAnsesManual(...a),
	borrarArchivoAnsesManual: (...a: unknown[]) => borrarArchivoAnsesManual(...a),
}));
vi.mock("api/folderAttachments", () => ({
	attachmentProblem: (f: File) => (f.name.endsWith(".exe") ? "subí un PDF, JPG o PNG" : null),
	getAttachmentUrl: vi.fn(async () => "https://s3.test/x"),
}));
const dispatch = vi.fn();
vi.mock("store", () => ({ dispatch: (...a: unknown[]) => dispatch(...a) }));
vi.mock("store/reducers/snackbar", () => ({ openSnackbar: (p: unknown) => p }));

const VACIO: AnsesManualDatos = { expedientes: [], beneficios: [] };
const DATOS: AnsesManualDatos = {
	beneficios: [
		{
			_id: "b1",
			clase: "beneficio",
			nroBenef: "15-0-1234567-0",
			tipo: "Jubilación",
			titular: "Persona de Prueba",
			apoderado: "",
			notas: "",
			archivos: [],
		},
	],
	expedientes: [
		{
			_id: "e1",
			clase: "expediente",
			numero: "024-27-1",
			tramite: "Jubilaciones",
			estadoTexto: "Resuelto",
			oficina: "UDAI Prueba",
			fechaAlta: "2021-03-04",
			fechaEstado: null,
			fechaResolucion: "2021-05-06",
			situacion: "favorable",
			nroBenef: "",
			notas: "",
			archivos: [{ _id: "a1", fileName: "resolucion.pdf", contentType: "application/pdf", size: 204800 }],
		},
	],
};
const ultimoAviso = () => dispatch.mock.calls[dispatch.mock.calls.length - 1]?.[0] as { message: string; alert: { color: string } };

beforeEach(() => {
	vi.clearAllMocks();
});

describe("ANSES cargado a mano", () => {
	it("fechaCorta pasa de aaaa-mm-dd a dd/mm/aaaa", () => {
		expect(fechaCorta("2021-05-06")).toBe("06/05/2021");
		expect(fechaCorta(null)).toBe("");
		expect(fechaCorta("06/05/2021")).toBe("");
	});

	it("datos del caso: se muestran, se editan y se guardan; con error del servidor lo dice", async () => {
		const onCambio = vi.fn();
		const data = { ...VACIO, caso: { proceso: "Reajuste de haberes", ley: "Ley 24.241 (SIPA)", cuil: "20123456786", dni: "12345678" } };
		render(<AnsesManual folderId="f1" data={data} onCambio={onCambio} />);
		expect(screen.getByTestId("datos-caso")).toHaveTextContent("Ley 24.241 (SIPA)");
		expect(screen.getByTestId("datos-caso")).toHaveTextContent("20-12345678-6");

		fireEvent.click(screen.getByTestId("datos-caso-editar"));
		fireEvent.change(screen.getByLabelText("Referente"), { target: { value: "Dra. López" } });
		guardarDatosCaso.mockRejectedValueOnce({ response: { data: { message: "El CUIL no es válido: revisá los 11 números" } } });
		fireEvent.click(screen.getByTestId("datos-caso-guardar"));
		expect(await screen.findByTestId("datos-caso-error")).toHaveTextContent("El CUIL no es válido");
		expect(onCambio).not.toHaveBeenCalled();

		guardarDatosCaso.mockResolvedValueOnce({});
		fireEvent.click(screen.getByTestId("datos-caso-guardar"));
		await waitFor(() => expect(onCambio).toHaveBeenCalled());
		expect(guardarDatosCaso).toHaveBeenLastCalledWith(
			"f1",
			expect.objectContaining({ referente: "Dra. López", ley: "Ley 24.241 (SIPA)", cuil: "20-12345678-6" }),
		);
	});

	it("datos del caso en solo lectura: sin datos no se muestra el recuadro", () => {
		render(<AnsesManual folderId="f1" data={VACIO} onCambio={() => undefined} soloLectura />);
		expect(screen.queryByTestId("datos-caso")).toBeNull();
	});

	it("vacío: invita a cargar; recién agregado abre el formulario de expediente", () => {
		const { unmount } = render(<AnsesManual folderId="f1" data={VACIO} onCambio={() => undefined} />);
		expect(screen.getByText(/Todavía no hay expedientes ni beneficios cargados/)).toBeInTheDocument();
		expect(screen.queryByRole("dialog")).toBeNull();
		unmount();
		render(<AnsesManual folderId="f1" data={VACIO} onCambio={() => undefined} abrirAlMontar />);
		expect(screen.getByRole("dialog")).toHaveTextContent("Agregar expediente de ANSES");
	});

	it("alta de expediente: exige número o trámite y manda los campos al hub", async () => {
		crearAnsesManual.mockResolvedValue({});
		const onCambio = vi.fn();
		render(<AnsesManual folderId="f1" data={VACIO} onCambio={onCambio} />);
		fireEvent.click(screen.getByRole("button", { name: "Expediente" }));
		const guardar = screen.getByRole("button", { name: "Guardar" });
		expect(guardar).toBeDisabled();
		fireEvent.change(screen.getByLabelText("N° de expediente"), { target: { value: "024-27-1" } });
		fireEvent.change(screen.getByLabelText("Inicio"), { target: { value: "2021-03-04" } });
		fireEvent.click(guardar);
		await waitFor(() => expect(onCambio).toHaveBeenCalled());
		expect(crearAnsesManual).toHaveBeenCalledWith(
			"f1",
			expect.objectContaining({ clase: "expediente", numero: "024-27-1", fechaAlta: "2021-03-04", situacion: "en_curso" }),
		);
		expect(ultimoAviso().message).toBe("Expediente agregado");
	});

	it("alta de beneficio y aviso del motivo si el hub rechaza", async () => {
		crearAnsesManual.mockRejectedValue({ response: { data: { message: "Una carpeta admite hasta 60 trámites cargados a mano" } } });
		render(<AnsesManual folderId="f1" data={VACIO} onCambio={() => undefined} />);
		fireEvent.click(screen.getByRole("button", { name: "Beneficio" }));
		fireEvent.change(screen.getByLabelText("Tipo de beneficio"), { target: { value: "Pensión" } });
		fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
		await waitFor(() => expect(ultimoAviso()?.alert.color).toBe("error"));
		expect(crearAnsesManual).toHaveBeenCalledWith("f1", expect.objectContaining({ clase: "beneficio", tipo: "Pensión" }));
		expect(ultimoAviso().message).toMatch(/hasta 60/);
	});

	it("muestra beneficios y expedientes; al abrir una fila, el detalle y sus documentos", () => {
		render(<AnsesManual folderId="f1" data={DATOS} onCambio={() => undefined} />);
		expect(screen.getByText("Beneficios (1)")).toBeInTheDocument();
		expect(screen.getByText("Expedientes (1)")).toBeInTheDocument();
		expect(screen.getByText("Favorable")).toBeInTheDocument();
		expect(screen.queryByText("resolucion.pdf")).toBeNull();
		fireEvent.click(screen.getByText("Jubilaciones"));
		expect(screen.getByText("resolucion.pdf")).toBeInTheDocument();
		expect(screen.getByText("200 KB")).toBeInTheDocument();
		expect(screen.getByText("04/03/2021")).toBeInTheDocument();
		expect(screen.getByText("UDAI Prueba")).toBeInTheDocument();
	});

	it("subir documento: rechaza en el navegador lo que no corresponde y sube lo válido", async () => {
		subirArchivoAnsesManual.mockResolvedValue({});
		const onCambio = vi.fn();
		render(<AnsesManual folderId="f1" data={DATOS} onCambio={onCambio} />);
		fireEvent.click(screen.getByText("Jubilaciones"));
		const entrada = screen.getByTestId("anses-manual-archivo");
		fireEvent.change(entrada, { target: { files: [new File(["x"], "virus.exe")] } });
		expect(subirArchivoAnsesManual).not.toHaveBeenCalled();
		expect(ultimoAviso().alert.color).toBe("error");
		const pdf = new File(["%PDF"], "dni.pdf", { type: "application/pdf" });
		fireEvent.change(entrada, { target: { files: [pdf] } });
		await waitFor(() => expect(onCambio).toHaveBeenCalled());
		expect(subirArchivoAnsesManual).toHaveBeenCalledWith("f1", "e1", pdf);
	});

	it("eliminar pide confirmación y avisa que se van los documentos", async () => {
		borrarAnsesManual.mockResolvedValue(undefined);
		const onCambio = vi.fn();
		render(<AnsesManual folderId="f1" data={DATOS} onCambio={onCambio} />);
		fireEvent.click(screen.getByText("Jubilaciones"));
		fireEvent.click(screen.getByRole("button", { name: "Eliminar" }));
		expect(borrarAnsesManual).not.toHaveBeenCalled();
		const dialogo = screen.getByRole("dialog");
		expect(dialogo).toHaveTextContent("y su documento");
		const botones = screen.getAllByRole("button", { name: "Eliminar" });
		fireEvent.click(botones[botones.length - 1]);
		await waitFor(() => expect(onCambio).toHaveBeenCalled());
		expect(borrarAnsesManual).toHaveBeenCalledWith("f1", "e1");
	});
});

describe("AnsesManual: cerrar sin guardar", () => {
	it("Cancelar en el formulario abierto desde Etapa previa avisa para deshacer el agregado", () => {
		const alCerrarSinGuardar = vi.fn();
		render(<AnsesManual folderId="f1" data={VACIO} onCambio={vi.fn()} abrirAlMontar alCerrarSinGuardar={alCerrarSinGuardar} />);
		fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
		expect(alCerrarSinGuardar).toHaveBeenCalledTimes(1);
	});
});
