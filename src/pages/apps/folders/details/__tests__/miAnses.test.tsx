/**
 * Mi ANSES en la carpeta: los expedientes administrativos (dentro de «Expedientes relacionados») abren sus archivos
 * con un enlace temporal; el resumen (subsección de Información General) muestra estado, prestaciones e historia laboral.
 * Datos inventados.
 */
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import { AnsesExpedientes, AnsesResumen, AnsesVincular, nombreTramite, cuilValido, formatearCuil } from "../components/MiAnses";
import type { AnsesCarpeta, AnsesPack } from "api/anses";

const getAnsesArchivoUrl = vi.fn();
const vincularAnses = vi.fn();
const actualizarAnses = vi.fn();
const actualizarClaveAnses = vi.fn();
const pedirLecturaAnses = vi.fn();
const getAnsesRecibo = vi.fn();
const getAnsesDesvincularPrevia = vi.fn();
const desvincularAnses = vi.fn();
vi.mock("api/anses", async (original) => ({
	...(await original<typeof import("api/anses")>()),
	getAnsesRecibo: (...a: any[]) => getAnsesRecibo(...a),
	getAnsesDesvincularPrevia: (...a: any[]) => getAnsesDesvincularPrevia(...a),
	desvincularAnses: (...a: any[]) => desvincularAnses(...a),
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

	it("expedientes: filas con su estado; el cerrado arranca plegado y se abre para ver el detalle", () => {
		render(<AnsesExpedientes folderId="f1" data={base} />);
		expect(screen.getByText("Expedientes administrativos")).toBeInTheDocument();
		expect(screen.getByRole("tab", { name: "Expedientes (2)" })).toHaveAttribute("aria-selected", "true");
		expect(screen.getByText("1 en curso · 1 cerrados")).toBeInTheDocument();
		expect(screen.getByText("Favorable")).toBeInTheDocument();
		expect(screen.getByText("En curso")).toBeInTheDocument();
		expect(screen.queryByText(/Inicio: 01\/03\/2020/)).toBeNull();
		fireEvent.click(screen.getByText("Jubilaciones"));
		expect(screen.getByText(/Inicio: 01\/03\/2020/)).toBeInTheDocument();
	});

	it("expediente que ANSES publica sin descripción ni archivos: se nombra por su código y se muestra el aviso de ANSES", () => {
		expect(nombreTramite({ tramite: null, tipoTramite: "364" })).toBe("Trámite sin descripción (código 364)");
		expect(nombreTramite({ tramite: "Jubilaciones", tipoTramite: "364" })).toBe("Jubilaciones");
		expect(nombreTramite({ tramite: null })).toBe("Trámite");
		const e = {
			...base.expedientes[0],
			tramite: null,
			tipoTramite: "364",
			archivos: [],
			documentosNota: "Su expediente se encuentra en una oficina inventada de archivo.",
		};
		render(<AnsesExpedientes folderId="f1" data={{ ...base, expedientes: [e] }} />);
		fireEvent.click(screen.getByText("Trámite sin descripción (código 364)"));
		expect(screen.getByTestId("anses-documentos-nota")).toHaveTextContent(
			"Su expediente se encuentra en una oficina inventada de archivo.",
		);
	});

	it("archivos que Mi ANSES nombra con el número del expediente se numeran", () => {
		const e = {
			...base.expedientes[0],
			numero: "024-20-1",
			archivos: ["a", "b"].map((id) => ({ nombre: "024201", idPortal: id, disponible: true, bytes: null })),
		};
		render(<AnsesExpedientes folderId="f1" data={{ ...base, expedientes: [e] }} />);
		fireEvent.click(screen.getByText("Jubilaciones"));
		expect(screen.getByRole("button", { name: "Archivo digital 1" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Archivo digital 2" })).toBeInTheDocument();
	});

	it("historia laboral: en su pestaña, con el total SIPA", () => {
		render(<AnsesExpedientes folderId="f1" data={base} />);
		expect(screen.queryByText("ACME SA")).toBeNull();
		fireEvent.click(screen.getByRole("tab", { name: /Historia laboral/ }));
		expect(screen.getByText("ACME SA")).toBeInTheDocument();
		expect(screen.getByText("01/2001")).toBeInTheDocument();
		expect(screen.getByText(/Total SIPA: 5 años 0 meses/)).toBeInTheDocument();
	});

	it("abre el archivo disponible con el enlace temporal y deja deshabilitado el pendiente", async () => {
		getAnsesArchivoUrl.mockResolvedValue("https://ejemplo.invalid/archivo");
		const abrir = vi.spyOn(window, "open").mockImplementation(() => null);
		render(<AnsesExpedientes folderId="f1" data={base} />);
		fireEvent.click(screen.getByText("Jubilaciones"));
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

	it("resumen: estado, cifras de la lectura, beneficios y acceso al detalle; sin la tabla de historia laboral", () => {
		const ver = vi.fn();
		render(<AnsesResumen data={base} onVerExpedientes={ver} />);
		expect(screen.getByText("Mi ANSES")).toBeInTheDocument();
		expect(screen.getByText("Al día")).toBeInTheDocument();
		expect(screen.getByText(/CUIL 20-•••••678-6/)).toBeInTheDocument();
		expect(screen.queryByText("ACME SA")).toBeNull();
		const cifras = screen.getByTestId("anses-cifras");
		expect(cifras).toHaveTextContent("Expedientes21 en curso");
		expect(cifras).toHaveTextContent("Historia laboral5 a 0 m");
		expect(screen.getByTestId("anses-beneficios")).toHaveTextContent("Jubilación111");
		fireEvent.click(screen.getByRole("button", { name: "Ver expedientes, recibos e historia laboral" }));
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

		it("si ANSES pide validar los datos de contacto, lo explica y deja reintentar cuando el titular lo hizo", async () => {
			pedirLecturaAnses.mockResolvedValue(base);
			const pendiente = { ...base, estado: { ...base.estado, syncStatus: "error" as const, statusReason: "validar_contacto" } };
			const onCambio = vi.fn();
			render(<AnsesResumen data={pendiente} folderId="f1" onCambio={onCambio} />);
			expect(screen.getByTestId("anses-validar-contacto")).toHaveTextContent("valide sus datos de contacto");
			expect(screen.getByText("Acción del titular pendiente")).toBeInTheDocument();
			expect(screen.queryByRole("button", { name: "Pedir lectura completa" })).not.toBeInTheDocument();
			fireEvent.click(screen.getByRole("button", { name: "Ya los validó: reintentar" }));
			await waitFor(() => expect(pedirLecturaAnses).toHaveBeenCalledWith("f1"));
			await waitFor(() => expect(onCambio).toHaveBeenCalled());
		});
	});
});

describe("Espera mientras se lee Mi ANSES", () => {
	const sinLeer: AnsesCarpeta = { ...base, leidoEl: null, expedientes: [], novedades: [] };
	const estado = (e: Partial<AnsesCarpeta["estado"]>) => ({ ...base.estado, statusReason: null, lastSync: null, ...e });

	it("clave recién vinculada: en cola, con el aviso y sin secciones vacías", () => {
		render(<AnsesResumen data={{ ...sinLeer, estado: estado({ syncStatus: "idle", proxima: { tipo: "alta", cuando: "ahora" } }) }} />);
		expect(screen.getByText("Primera lectura en cola")).toBeInTheDocument();
		expect(screen.getByTestId("anses-espera")).toHaveTextContent("La primera lectura empieza en unos minutos");
		expect(screen.getByTestId("anses-espera")).toHaveTextContent("se actualiza sola");
		expect(screen.queryByText("Beneficios")).not.toBeInTheDocument();
		expect(screen.queryByText("Historia laboral")).not.toBeInTheDocument();
	});

	it("mientras el worker lee: «Estamos leyendo Mi ANSES»", () => {
		render(<AnsesResumen data={{ ...sinLeer, estado: estado({ syncStatus: "syncing", proxima: { tipo: "alta", cuando: "ahora" } }) }} />);
		expect(screen.getByText("Leyendo Mi ANSES…")).toBeInTheDocument();
		expect(screen.getByTestId("anses-espera")).toHaveTextContent("Estamos leyendo Mi ANSES");
	});

	it("lectura completa pedida: el aviso convive con los datos de la lectura anterior", () => {
		render(<AnsesResumen data={{ ...base, estado: { ...base.estado, proxima: { tipo: "reconsulta", cuando: "ahora" } } }} />);
		expect(screen.getByTestId("anses-espera")).toHaveTextContent("lectura anterior");
		expect(screen.getByText("Historia laboral")).toBeInTheDocument();
	});

	it("la primera lectura falló: sin aviso de espera, con la fecha del reintento", () => {
		const data = {
			...sinLeer,
			estado: estado({
				syncStatus: "error",
				statusReason: "portal",
				// Fecha relativa a hoy: con una fija, el test deja de valer cuando esa fecha pasa.
				proxima: { tipo: "alta", cuando: new Date(Date.now() + 2 * 86400000).toISOString(), reintento: true },
			}),
		};
		render(<AnsesResumen data={data as AnsesCarpeta} />);
		expect(screen.queryByTestId("anses-espera")).not.toBeInTheDocument();
		expect(screen.getByText(/Se reintenta el/)).toBeInTheDocument();
	});

	it("al día: sin aviso de espera", () => {
		render(<AnsesResumen data={base} />);
		expect(screen.queryByTestId("anses-espera")).not.toBeInTheDocument();
	});
});

describe("Carpeta archivada", () => {
	it("avisa que Mi ANSES está en pausa por la carpeta y no ofrece pedir una lectura", () => {
		const data = { ...base, estado: { ...base.estado, proxima: { motivo: "carpeta_archivada" } } };
		render(<AnsesResumen data={data} folderId="f1" onCambio={vi.fn()} />);
		expect(screen.getByText("En pausa: carpeta archivada")).toBeInTheDocument();
		expect(screen.getByText(/Se retoma al desarchivarla/)).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Pedir lectura completa" })).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Desvincular" })).toBeInTheDocument();
	});
});

describe("Desvincular Mi ANSES", () => {
	const MB = 1048576;
	beforeEach(() => {
		getAnsesDesvincularPrevia.mockReset();
		desvincularAnses.mockReset();
	});

	it("ofrece conservar (con lo que ocupa y el uso del plan) o borrar, y manda la opción elegida", async () => {
		getAnsesDesvincularPrevia.mockResolvedValue({ bytes: 15 * MB, archivos: 65, usadoBytes: 20 * MB, limiteBytes: 100 * MB, entra: true });
		const conservada = { ...base, estado: { ...base.estado, enabled: false, desvinculada: true, conservadoBytes: 15 * MB } };
		desvincularAnses.mockResolvedValue(conservada);
		const onCambio = vi.fn();
		render(<AnsesResumen data={base} folderId="f1" onCambio={onCambio} />);
		fireEvent.click(screen.getByRole("button", { name: "Desvincular" }));
		const dialogo = await screen.findByTestId("anses-desvincular");
		await waitFor(() => expect(dialogo).toHaveTextContent("15,0 MB"));
		expect(dialogo).toHaveTextContent("usás 20,0 MB de 100,0 MB");
		expect(screen.getByRole("button", { name: "Desvincular", hidden: false })).toBeInTheDocument();
		fireEvent.click(screen.getByLabelText(/Conservar lo leído/));
		const confirmar = screen.getAllByRole("button", { name: "Desvincular" }).pop()!;
		fireEvent.click(confirmar);
		await waitFor(() => expect(desvincularAnses).toHaveBeenCalledWith("f1", true));
		await waitFor(() => expect(onCambio).toHaveBeenCalledWith(conservada));
	});

	it("si no entra en el plan no deja conservar; borrar avisa a la carpeta con null", async () => {
		getAnsesDesvincularPrevia.mockResolvedValue({ bytes: 15 * MB, archivos: 65, usadoBytes: 95 * MB, limiteBytes: 100 * MB, entra: false });
		desvincularAnses.mockResolvedValue(null);
		const onCambio = vi.fn();
		render(<AnsesResumen data={base} folderId="f1" onCambio={onCambio} />);
		fireEvent.click(screen.getByRole("button", { name: "Desvincular" }));
		const dialogo = await screen.findByTestId("anses-desvincular");
		await waitFor(() => expect(dialogo).toHaveTextContent("No entra en el almacenamiento de tu plan"));
		expect(screen.getByLabelText(/Conservar lo leído/)).toBeDisabled();
		fireEvent.click(screen.getByLabelText(/Borrar lo leído/));
		fireEvent.click(screen.getByRole("button", { name: "Desvincular y borrar" }));
		await waitFor(() => expect(desvincularAnses).toHaveBeenCalledWith("f1", false));
		await waitFor(() => expect(onCambio).toHaveBeenCalledWith(null));
	});

	it("desvinculado: muestra lo conservado, sin acciones de seguimiento, y permite borrarlo", async () => {
		desvincularAnses.mockResolvedValue(null);
		const onCambio = vi.fn();
		const data = {
			...base,
			estado: {
				...base.estado,
				enabled: false,
				desvinculada: true,
				desvinculadaEl: "2026-12-14T12:00:00Z",
				conservadoBytes: 15 * MB,
				proxima: { motivo: "desvinculada" },
			},
		};
		render(<AnsesResumen data={data} folderId="f1" onCambio={onCambio} />);
		expect(screen.getByText("Desvinculado · datos conservados")).toBeInTheDocument();
		expect(screen.getByTestId("anses-desvinculada")).toHaveTextContent("15,0 MB");
		expect(screen.queryByRole("button", { name: "Actualizar clave" })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Pedir lectura completa" })).not.toBeInTheDocument();
		expect(screen.getByText("Historia laboral")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Borrar lo conservado" }));
		fireEvent.click(await screen.findByRole("button", { name: "Borrar" }));
		await waitFor(() => expect(desvincularAnses).toHaveBeenCalledWith("f1", false));
		await waitFor(() => expect(onCambio).toHaveBeenCalledWith(null));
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

describe("Beneficios, trámites y recibos de Mi ANSES", () => {
	const J = "15011111110";
	const P = "15522222220";
	const conBeneficios: AnsesCarpeta = {
		...base,
		expedientes: [
			{ ...base.expedientes[0], nroBenef: J, beneficioOrigen: "deducido" },
			{ ...base.expedientes[1], nroBenef: null, beneficioOrigen: null },
		],
		beneficios: [
			{
				nroBenef: J,
				tipo: "JUBILACIÓN",
				titular: "PEREZ JUANA",
				cuilMasked: "27-•••••111-4",
				apoderado: null,
				expedientes: [base.expedientes[0].numero as string],
				recibos: { cantidad: 3, desde: "2025-12", hasta: "2026-12", completos: false },
			},
			{
				nroBenef: P,
				tipo: "PENSIÓN",
				titular: "PEREZ JUANA",
				cuilMasked: "27-•••••111-4",
				apoderado: "GOMEZ LUIS",
				expedientes: [],
				recibos: { cantidad: 0, desde: null, hasta: null, completos: false },
			},
		],
		recibos: [
			{ nroBenef: J, periodo: "2026-12", haberes: 1000, deducciones: 100, neto: 900, disponible: true },
			{ nroBenef: J, periodo: "2026-11", haberes: 990, deducciones: 100, neto: 890, disponible: false },
			{ nroBenef: J, periodo: "2025-12", haberes: 500, deducciones: 50, neto: 450, disponible: true },
		],
	};
	beforeEach(() => vi.clearAllMocks());

	it("resumen: cada beneficio con su número, titular, apoderado y sus trámites; lo no asignado aparte", () => {
		render(<AnsesResumen data={conBeneficios} />);
		const bloque = screen.getByTestId("anses-beneficios");
		expect(bloque).toHaveTextContent(`JUBILACIÓN${J}PEREZ JUANA`);
		expect(bloque).toHaveTextContent("Persona apoderada: GOMEZ LUIS");
		expect(bloque).toHaveTextContent("Jubilaciones · favorable");
		expect(bloque).toHaveTextContent("3 (12/2025 a 12/2026)");
		expect(screen.getByTestId("anses-sin-beneficio")).toHaveTextContent(
			"Además hay 1 trámite(s) que Mi ANSES no relaciona con un beneficio",
		);
	});

	it("relacionados: expedientes agrupados por beneficio; lo que no se puede relacionar va aparte y no se asigna a mano", () => {
		render(<AnsesExpedientes folderId="f1" data={conBeneficios} />);
		const grupos = screen.getAllByTestId("anses-grupo-beneficio");
		expect(grupos).toHaveLength(2);
		expect(grupos[0]).toHaveTextContent(`JUBILACIÓN · N° ${J}`);
		expect(grupos[1]).toHaveTextContent("Otros trámites");
		fireEvent.click(screen.getByText("Reajustes Varios"));
		expect(screen.queryByTestId("anses-asignar-beneficio")).toBeNull();
	});

	it("recibos: los del último año, con el PDF del disponible y el pendiente deshabilitado", async () => {
		getAnsesRecibo.mockResolvedValue({ conceptos: [], haberes: 1000, deducciones: 100, neto: 900, url: "https://ejemplo.test/recibo.pdf" });
		const abrir = vi.spyOn(window, "open").mockImplementation(() => null);
		render(<AnsesExpedientes folderId="f1" data={conBeneficios} />);
		expect(screen.queryByTestId("anses-recibos")).toBeNull(); // están en su pestaña
		fireEvent.click(screen.getByRole("tab", { name: "Recibos de haberes (3)" }));
		const seccion = screen.getByTestId("anses-recibos").parentElement as HTMLElement;
		expect(seccion).toHaveTextContent("3 recibos · 12/2025 a 12/2026 · se siguen descargando los anteriores");
		expect(seccion).toHaveTextContent("12/2026");
		expect(seccion).toHaveTextContent("11/2026");
		expect(seccion).not.toHaveTextContent("12/2025 $"); // el año anterior no se lista hasta elegirlo
		expect(screen.getByRole("button", { name: "Pendiente" })).toBeDisabled();
		fireEvent.click(screen.getByRole("button", { name: "PDF" }));
		await waitFor(() => expect(getAnsesRecibo).toHaveBeenCalledWith("f1", J, "2026-12"));
		await waitFor(() => expect(abrir).toHaveBeenCalledWith("https://ejemplo.test/recibo.pdf", "_blank", "noopener,noreferrer"));
		abrir.mockRestore();
	});

	it("con un hub anterior (sin beneficios ni recibos) muestra las prestaciones y no la sección de recibos", () => {
		render(<AnsesExpedientes folderId="f1" data={base} />);
		expect(screen.queryByRole("tab", { name: /Recibos de haberes/ })).toBeNull();
		render(<AnsesResumen data={base} />);
		expect(screen.getByTestId("anses-beneficios")).toBeInTheDocument();
	});
});

describe("Expediente de cumplimiento de sentencia", () => {
	it("el resumen lo nombra cuando el hub lo marca, y no aparece si no hay", () => {
		const conMarca = { ...base, expedientes: base.expedientes.map((e, i) => (i === 0 ? { ...e, cumplimientoSentencia: true } : e)) };
		const { unmount } = render(<AnsesResumen data={conMarca} folderId="f1" onCambio={() => undefined} />);
		expect(screen.getByTestId("anses-cumplimiento")).toHaveTextContent(base.expedientes[0].numero || "sin número");
		unmount();
		render(<AnsesResumen data={base} folderId="f1" onCambio={() => undefined} />);
		expect(screen.queryByTestId("anses-cumplimiento")).toBeNull();
	});
});

describe("Integrante del equipo que no administra", () => {
	it("con rol de solo lectura (sin onCambio) no hay ninguna acción sobre la clave ni el seguimiento", () => {
		render(<AnsesResumen data={base} folderId="f1" />);
		for (const name of ["Actualizar clave", "Desvincular", "Pausar seguimiento", "Pedir lectura completa"])
			expect(screen.queryByRole("button", { name })).toBeNull();
	});

	it("no ve «Actualizar clave» ni «Desvincular»; sí pausar y pedir lectura", () => {
		render(<AnsesResumen data={{ ...base, permisos: { administrar: false } }} folderId="f1" onCambio={() => undefined} />);
		expect(screen.queryByRole("button", { name: "Actualizar clave" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Desvincular" })).toBeNull();
		expect(screen.getByRole("button", { name: "Pausar seguimiento" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Pedir lectura completa" })).toBeInTheDocument();
	});

	it("sin el dato de permisos (hub viejo) se muestran como siempre", () => {
		render(<AnsesResumen data={base} folderId="f1" onCambio={() => undefined} />);
		expect(screen.getByRole("button", { name: "Actualizar clave" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Desvincular" })).toBeInTheDocument();
	});
});

describe("Mi ANSES sin Pack Previsional", () => {
	const sinPack = { activo: false, maxClientes: 0, usados: 1, disponibles: 0, clientesPorBloque: 10, enVenta: true };

	it("carpeta vinculada: avisa, lleva a Suscripción y no ofrece pedir lecturas ni actualizar la clave", () => {
		render(<AnsesResumen data={base} folderId="f1" pack={sinPack} onCambio={() => undefined} />);
		const aviso = screen.getByTestId("anses-sin-pack");
		expect(aviso).toHaveTextContent("Tu cuenta no tiene el Pack Previsional");
		expect(screen.getByRole("link", { name: "Ver el pack" })).toHaveAttribute("href", "/apps/profiles/account/subscription");
		expect(screen.getByRole("button", { name: "Actualizar clave" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Pedir lectura completa" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Pausar seguimiento" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Desvincular" })).toBeEnabled();
	});

	it("con pack no hay aviso", () => {
		render(
			<AnsesResumen
				data={base}
				folderId="f1"
				pack={{ ...sinPack, activo: true, maxClientes: 10, disponibles: 9 }}
				onCambio={() => undefined}
			/>,
		);
		expect(screen.queryByTestId("anses-sin-pack")).toBeNull();
		expect(screen.getByRole("button", { name: "Pedir lectura completa" })).toBeEnabled();
	});

	it("bloque de vincular: sin pack lleva a verlo; sin lugar, a sumar un bloque", () => {
		const { unmount } = render(<AnsesVincular folderId="f1" pack={sinPack} onVinculado={() => undefined} />);
		expect(screen.getByTestId("anses-ir-al-pack")).toHaveTextContent("Ver el Pack Previsional");
		expect(screen.getByTestId("anses-ir-al-pack")).toHaveAttribute("href", "/apps/profiles/account/subscription");
		expect(screen.queryByRole("button", { name: "Vincular Mi ANSES" })).toBeNull();
		unmount();
		render(
			<AnsesVincular
				folderId="f1"
				pack={{ ...sinPack, activo: true, maxClientes: 10, usados: 10, disponibles: 0 }}
				onVinculado={() => undefined}
			/>,
		);
		expect(screen.getByTestId("anses-ir-al-pack")).toHaveTextContent("Sumar un bloque");
	});
});

describe("Campo CUIL", () => {
	it("solo admite números y arma XX-XXXXXXXX-X mientras se escribe", () => {
		expect(formatearCuil("2")).toBe("2");
		expect(formatearCuil("20")).toBe("20");
		expect(formatearCuil("201")).toBe("20-1");
		expect(formatearCuil("2012345678")).toBe("20-12345678");
		expect(formatearCuil("20123456786")).toBe("20-12345678-6");
		expect(formatearCuil("20-12345678-6")).toBe("20-12345678-6");
		expect(formatearCuil("20.123 abc 456786999")).toBe("20-12345678-6");
		expect(formatearCuil("abc")).toBe("");
	});
});
