/**
 * Pantalla del haber de caja: validación con Formik y Yup, armado de la entrada del motor, moneda por período, autónomos
 * con las categorías del catálogo, pegado desde planilla, guardado y encadenado con el retroactivo.
 * El hub se simula; los importes, las fechas y los nombres son inventados.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import HaberCajaCalculadora from "./HaberCajaCalculadora";
import { CATALOGO_PRUEBA } from "sections/forms/wizard/calc-previsional/haber-caja/formModel/catalogoPrueba";

const { post, get, navigate, addCalculator, updateCalculator, descargarPdfHaberCaja, plan } = vi.hoisted(() => ({
	// suscripción del usuario: null = todavía no cargó (decide el hub); con `tiene: false`, el plan no trae la feature
	plan: { subscription: null as null | { plan: string }, tiene: true },
	post: vi.fn(),
	get: vi.fn(),
	navigate: vi.fn(),
	addCalculator: vi.fn(),
	updateCalculator: vi.fn(),
	descargarPdfHaberCaja: vi.fn(),
}));
// el PDF se arma con @react-pdf: acá solo importa con qué se lo llama
vi.mock("utils/haberCajaPdf", () => ({ descargarPdfHaberCaja }));
vi.mock("utils/axios", () => ({ default: { post, get } }));
vi.mock("hooks/useSubscription", () => ({ default: () => ({ subscription: plan.subscription, hasFeatureLocal: () => plan.tiene }) }));
vi.mock("sections/auth/LimitErrorModal", () => ({
	LimitErrorModal: ({ open, message }: { open: boolean; message: string }) => (open ? <div role="dialog">{message}</div> : null),
}));
// el selector de carpeta trae el listado del usuario desde el store: acá no interviene
vi.mock("sections/forms/wizard/calc-previsional/retroactivo/components/LinkCauseSelector", () => ({ default: () => null }));
vi.mock("react-router-dom", () => ({ useNavigate: () => navigate }));
vi.mock("notistack", () => ({ enqueueSnackbar: vi.fn() }));
vi.mock("contexts/TeamContext", () => ({ useTeam: () => ({ getRequestHeaders: () => ({}) }) }));
vi.mock("store", () => ({
	dispatch: (accion: any) => accion,
	useSelector: (f: any) => f({ auth: { user: { _id: "u1", name: "Usuario de prueba" } } }),
}));
vi.mock("store/reducers/calculator", () => ({ addCalculator, updateCalculator }));

const RESPUESTA = {
	success: true,
	datosVersion: "abc123def456",
	programa: "ansesPrpa",
	resultado: {
		programa: "ansesPrpa",
		regimen: { codigo: "ley27260", descripcion: "Ley 27.260" },
		ancla: "2019-02",
		mesValuacion: "2019-03",
		W: 41000.5,
		R: 0,
		PBU: 4500.25,
		PC: 5125.06,
		PAP: 15170.19,
		haberPuro: 24795.5,
		haber: 24795.5,
		anios: { pbu: 33, N1: 8.33, N2: 24.67 },
		remuneraciones: {
			filas: [
				{ periodo: "2019-01", importe: 40000, topeArt9: null, actualizada: 41000, topeArt14: null, topeSimultaneo: null },
				{ periodo: "2019-02", importe: 41001, topeArt9: null, actualizada: 41001, topeArt14: null, topeSimultaneo: null },
			],
			suma: 82001,
			divisor: 2,
			meses: 2,
		},
		avisos: ["Aviso de prueba del motor"],
	},
};

// Error como los de axios: un Error con la respuesta del hub colgada
const errorHub = (status: number, data: object) =>
	Object.assign(new Error(`Request failed with status code ${status}`), { response: { status, data } });

// Las celdas de las grillas llevan aria-label: se buscan directo (las consultas por etiqueta y por rol recorren todo el
// árbol y en esta pantalla, que es grande, tardan cerca de un segundo cada una)
const celda = <T extends HTMLElement = HTMLInputElement>(etiqueta: string) =>
	document.querySelector(`[aria-label="${etiqueta}"]`) as unknown as T;
const campo = (etiqueta: string | RegExp) => (typeof etiqueta === "string" && celda(etiqueta)) || screen.getByLabelText(etiqueta);
const escribir = (etiqueta: string | RegExp, valor: string) => fireEvent.change(campo(etiqueta), { target: { value: valor } });
const boton = (texto: string) => Array.from(document.querySelectorAll("button")).find((b) => b.textContent === texto) as HTMLButtonElement;
// Calcular un caso nuevo pide aceptarlo antes («Vas a usar 1 caso»): se acepta. Con errores de validación no aparece.
const aceptarCaso = async () => {
	const aceptar = await waitFor(() => screen.getByTestId("confirmar-caso-aceptar"), { timeout: 400 }).catch(() => null);
	if (aceptar)
		await act(async () => {
			fireEvent.click(aceptar);
		});
};
const calcular = async () => {
	await act(async () => {
		fireEvent.click(boton("Calcular"));
	});
	await aceptarCaso();
};
// espera al catálogo: las monedas de la grilla dejan de estar deshabilitadas
const montar = async (props: object = {}) => {
	render(<HaberCajaCalculadora {...props} />);
	await waitFor(() => expect(celda("Moneda de la fila 1")).not.toBeDisabled());
};
function cargarFormulario() {
	escribir("Titular", "Caso de prueba");
	escribir(/Adquisición del derecho/, "2019-02-28");
	escribir(/^Cese/, "2019-02-28");
	escribir(/^Solicitud/, "2019-03-11");
	escribir(/^Alta/, "2019-06-01");
	escribir("Años de relación de dependencia hasta 6/1994", "8");
	escribir("Meses de relación de dependencia hasta 6/1994", "4");
	escribir("Años de relación de dependencia desde 7/1994", "24");
	escribir("Período de la fila 1", "02/2019");
	escribir("Importe de la fila 1", "41.001,00");
	escribir("Período de la fila 2", "2019-01");
	escribir("Importe de la fila 2", "40000");
}

/** Las llamadas al cálculo (la serie mensual se pide sola después de cada una). */
const calculos = () => post.mock.calls.filter((c: any[]) => String(c[0]).endsWith("/calcular"));

describe("HaberCajaCalculadora", { timeout: 180000 }, () => {
	// con llaves: vitest toma lo que devuelve beforeEach como función de limpieza y mockReset devuelve el mock
	beforeEach(() => {
		post.mockReset();
		get.mockReset();
		navigate.mockReset();
		addCalculator.mockReset();
		updateCalculator.mockReset();
		descargarPdfHaberCaja.mockReset();
		plan.subscription = null;
		plan.tiene = true;
		get.mockResolvedValue({ data: { success: true, ...CATALOGO_PRUEBA } });
	});

	it("no llama al hub con el formulario vacío y marca lo que falta", async () => {
		await montar();
		await calcular();
		expect(post).not.toHaveBeenCalled();
		const resumen = within(screen.getByRole("alert"));
		expect(resumen.getByText("Ingrese un nombre o seleccione una carpeta")).toBeInTheDocument();
		expect(resumen.getByText("Ingrese la fecha de adquisición del derecho")).toBeInTheDocument();
		expect(resumen.getByText("Cargue los años de servicios")).toBeInTheDocument();
		expect(resumen.getByText("Cargue al menos una remuneración o un período de autónomos")).toBeInTheDocument();
	});

	it("arma la entrada del motor con la moneda del período y muestra el resultado, los avisos y las remuneraciones", async () => {
		post.mockResolvedValue({ data: RESPUESTA });
		await montar();
		cargarFormulario();
		await calcular();

		expect(post).toHaveBeenCalledWith("/api/previsional/haber-caja/calcular", {
			programa: "ansesPrpa",
			prestacion: "jubilacion",
			fechas: { fad: "2019-02-28", cese: "2019-02-28", solicitud: "2019-03-11", alta: "2019-06-01" },
			servicios: { n: { antes: { a: 8, m: 4, d: 0 }, despues: { a: 24, m: 0, d: 0 } } },
			// cada fila lleva la marca de que su moneda quedó en automática (al reabrir el guardado sigue en automática)
			remuneraciones: [
				{ periodo: "2019-01", importe: 40000, moneda: "pesos", monedaAutomatica: true },
				{ periodo: "2019-02", importe: 41001, moneda: "pesos", monedaAutomatica: true },
			],
			// «¿Considera el haber mínimo garantizado?»: sí por defecto
			aplicarMinimo: true,
			// el caso nuevo, aceptado en el aviso previo: titular, carpeta y el formulario para reabrirlo (no llegan al motor)
			_caso: expect.objectContaining({ nuevo: true, titular: "Caso de prueba", folderId: null, formulario: expect.any(Object) }),
		});
		await waitFor(() => expect(screen.getByText("Resultado")).toBeInTheDocument());
		expect(screen.getByText(/41\.000,50/)).toBeInTheDocument(); // W
		expect(screen.getByText(/4\.500,25/)).toBeInTheDocument(); // PBU
		expect(screen.getByText(/5\.125,06/)).toBeInTheDocument(); // PC
		expect(screen.getByText(/15\.170,19/)).toBeInTheDocument(); // PAP
		expect(screen.getByText(/24\.795,50/)).toBeInTheDocument(); // haber
		expect(screen.getByText(/Haber valuado en 03\/2019/)).toBeInTheDocument();
		expect(screen.getByText("Aviso de prueba del motor")).toBeInTheDocument();
		expect(screen.getByText("Remuneraciones actualizadas")).toBeInTheDocument();
		expect(screen.getByText("41.000,00")).toBeInTheDocument();
		expect(screen.getByText(/abc123def456/)).toBeInTheDocument();
	});

	it("la moneda de la fila sale sola del período y se puede corregir", async () => {
		post.mockResolvedValue({ data: RESPUESTA });
		await montar();
		cargarFormulario();
		escribir("Período de la fila 3", "06/1988");
		escribir("Importe de la fila 3", "4500");
		const moneda = celda<HTMLSelectElement>("Moneda de la fila 3");
		expect(moneda.value).toBe("");
		expect(moneda.options[0].textContent).toBe("Australes (automática)");
		fireEvent.click(boton("Agregar fila"));
		escribir("Período de la fila 4", "01/1975");
		escribir("Hasta de la fila 4", "12/1975");
		escribir("Importe de la fila 4", "60000");
		// la constancia ya la trae convertida: se corrige a pesos
		fireEvent.change(celda("Moneda de la fila 4"), { target: { value: "pesos" } });
		await calcular();
		expect(calculos()[0][1].remuneraciones).toEqual([
			{ periodo: "1975-01", importe: 60000, moneda: "pesos", hasta: "1975-12" },
			{ periodo: "1988-06", importe: 4500, moneda: "australes", monedaAutomatica: true },
			{ periodo: "2019-01", importe: 40000, moneda: "pesos", monedaAutomatica: true },
			{ periodo: "2019-02", importe: 41001, moneda: "pesos", monedaAutomatica: true },
		]);
	});

	it("autónomos: ofrece las categorías de la época, exige la categoría y manda los períodos al motor", async () => {
		post.mockResolvedValue({ data: RESPUESTA });
		await montar();
		cargarFormulario();
		escribir("Años de autónomos hasta 6/1994", "6");
		fireEvent.click(boton("Agregar período"));
		escribir("Desde del período de autónomos 1", "01/1975");
		escribir("Hasta del período de autónomos 1", "06/1980");
		const categoria = celda<HTMLSelectElement>("Categoría del período de autónomos 1");
		const delPeriodo = within(categoria.querySelector('optgroup[label="Categorías del período"]') as HTMLElement);
		expect(delPeriodo.getAllByRole("option").map((o) => (o as HTMLOptionElement).value)).toEqual([
			"A",
			"B",
			"C",
			"D",
			"E",
			"F",
			"G",
			"H",
			"I",
			"J",
			"M",
		]);
		// la moratoria no cambia el haber de caja: se puede marcar y viaja con el período para el haber reajustado
		expect(celda("Moratoria del período de autónomos 1")).toBeEnabled();
		expect(celda("Moratoria del período de autónomos 1")).not.toBeChecked();

		// sin categoría no calcula
		await calcular();
		expect(post).not.toHaveBeenCalled();
		expect(screen.getAllByText(/Elegí la categoría del período 1\/1975 a 6\/1980/).length).toBeGreaterThan(0);

		// una categoría que no existía en esa época no se deja cargar (la IND vale hasta 12/1968)
		fireEvent.change(categoria, { target: { value: "IND" } });
		await calcular();
		expect(post).not.toHaveBeenCalled();
		expect(screen.getAllByText(/valen hasta 12\/1968/).length).toBeGreaterThan(0);

		// se pide la categoría histórica y se muestra la conversión
		fireEvent.change(categoria, { target: { value: "C" } });
		expect(screen.getByText("Se computa C → A por el Dec. 1361/80.")).toBeInTheDocument();
		fireEvent.click(screen.getByLabelText(/Computar la categoría efectivamente aportada/));
		expect(screen.queryByText("Se computa C → A por el Dec. 1361/80.")).not.toBeInTheDocument();
		await calcular();
		expect(calculos()[0][1]).toMatchObject({
			servicios: { m: { antes: { a: 6, m: 0, d: 0 } } },
			autonomo: { equivalencia: false, periodos: [{ desde: "1975-01", hasta: "1980-06", categoria: "C" }] },
		});
	});

	it("la fecha inicial de pago está visible y habilitada, y sin catálogo avisa y deja la moneda al servidor", async () => {
		get.mockRejectedValue(new Error("sin red"));
		post.mockResolvedValue({ data: RESPUESTA });
		render(<HaberCajaCalculadora />);
		await waitFor(() => expect(screen.getByText(/No se pudo cargar el catálogo/)).toBeInTheDocument());
		// desde el 6/12/2026 interviene: primer mes parcial de la movilidad y días del primer aguinaldo
		expect(screen.getByLabelText(/Inicial de pago/)).toBeEnabled();
		expect(celda("Moneda de la fila 1")).toBeDisabled();
		cargarFormulario();
		await calcular();
		expect(calculos()[0][1].remuneraciones).toEqual([
			{ periodo: "2019-01", importe: 40000 },
			{ periodo: "2019-02", importe: 41001 },
		]);
	});

	it("muestra el mensaje del hub cuando el cálculo falla", async () => {
		post.mockRejectedValue(errorHub(400, { success: false, mensaje: "Sin datos previsionales para 2019-02" }));
		await montar();
		cargarFormulario();
		await calcular();
		await waitFor(() => expect(screen.getByText("Sin datos previsionales para 2019-02")).toBeInTheDocument());
		expect(screen.queryByText("Resultado")).not.toBeInTheDocument();
	});

	it("abre el aviso de plan con el 403 del hub", async () => {
		post.mockRejectedValue(errorHub(403, { upgradeRequired: true }));
		await montar();
		cargarFormulario();
		await calcular();
		await waitFor(() => expect(screen.getByRole("dialog")).toHaveTextContent("necesitás un plan Estándar, Pro o Premium"));
	});

	it("el período se escribe sin la barra y Enter pasa al casillero siguiente; en el último agrega una fila", async () => {
		await montar();
		const filas = () => screen.getAllByLabelText(/^Período de la fila \d+$/).length;
		const inicial = filas();
		const periodo = celda("Período de la fila 1");
		periodo.focus();
		fireEvent.change(periodo, { target: { value: "102025" } });
		fireEvent.keyDown(periodo, { key: "Enter" });
		expect(celda("Hasta de la fila 1")).toHaveFocus();
		fireEvent.blur(periodo);
		expect(celda("Período de la fila 1")).toHaveValue("2025-10");
		fireEvent.keyDown(celda("Hasta de la fila 1"), { key: "Enter" });
		// la moneda (desplegable) se saltea: del importe se va al período de la fila siguiente
		expect(celda("Importe de la fila 1")).toHaveFocus();
		fireEvent.keyDown(celda("Importe de la fila 1"), { key: "Enter" });
		expect(celda("Período de la fila 2")).toHaveFocus();
		// Enter no dispara el cálculo
		expect(post).not.toHaveBeenCalled();
		// en el último casillero se agrega una fila y el foco queda en su período
		const ultimo = celda(`Importe de la fila ${inicial}`);
		ultimo.focus();
		fireEvent.keyDown(ultimo, { key: "Enter" });
		await waitFor(() => expect(filas()).toBe(inicial + 1));
		await waitFor(() => expect(celda(`Período de la fila ${inicial + 1}`)).toHaveFocus());
	});

	it("pega dos columnas de una planilla como filas de la grilla", async () => {
		await montar();
		fireEvent.paste(celda("Período de la fila 1"), {
			clipboardData: { getData: () => "01/2018\t30.000,00\n02/2018\t31.500,50\nencabezado suelto\n" },
		});
		expect(celda("Período de la fila 1")).toHaveValue("2018-01");
		expect(celda("Importe de la fila 2")).toHaveValue("31500,5");
		expect(screen.getByText(/Se pegaron 2 filas \(1 línea descartada/)).toBeInTheDocument();
		expect(screen.getByText("2 remuneraciones cargadas")).toBeInTheDocument();
	});

	it("guarda el haber de caja como cálculo previsional y lo encadena con el retroactivo", async () => {
		const entradaDelHub = { ...RESPUESTA, entrada: { prestacion: "jubilacion", fechas: { fad: "2019-02-28" }, remuneraciones: [] } };
		post.mockResolvedValue({ data: entradaDelHub });
		addCalculator.mockReturnValue(Promise.resolve({ success: true, calculator: { _id: "hc1" } }));
		await montar();
		cargarFormulario();
		await calcular();
		await waitFor(() => expect(screen.getByText("Resultado")).toBeInTheDocument());

		// sin guardar: el retroactivo se precarga pero no queda vinculado (el hub simulado no devuelve la serie mensual:
		// pasa solo el haber, como haber pagado)
		await act(async () => {
			fireEvent.click(boton("Usar en el retroactivo"));
		});
		expect(navigate).toHaveBeenLastCalledWith("/apps/calc/previsional", {
			state: {
				desdeHaberCaja: expect.objectContaining({
					origen: expect.objectContaining({ etapa: "haberCaja", calculatorId: null, haber: 24795.5 }),
				}),
			},
		});

		await act(async () => {
			fireEvent.click(boton("Guardar"));
		});
		const [guardado] = addCalculator.mock.calls[0];
		expect(guardado).toMatchObject({
			userId: "u1",
			type: "Calculado",
			classType: "previsional",
			subClassType: "haberCaja",
			cadenaPrevisional: {},
			amount: 24795.5,
			user: "Caso de prueba",
			variables: {
				input: entradaDelHub.entrada,
				resultado: { haber: 24795.5 },
				datosVersion: "abc123def456",
				formulario: { fad: "2019-02-28" },
			},
		});
		expect(guardado).not.toHaveProperty("folderId");
		expect(boton("Guardado")).toBeDisabled();

		// ya guardado: el retroactivo lleva el id para dejar registrado el vínculo
		await act(async () => {
			fireEvent.click(boton("Usar en el retroactivo"));
		});
		const { desdeHaberCaja } = navigate.mock.calls[1][1].state;
		expect(desdeHaberCaja.origen).toMatchObject({
			calculatorId: "hc1",
			mes: "2019-03",
			componentes: { PBU: 4500.25, PC: 5125.06, PAP: 15170.19 },
		});
		expect(desdeHaberCaja.valores).toMatchObject({
			haberPagadoAnses: 24795.5,
			haberPagadoAl: "01/03/2019",
			fechaAdquisicion: "28/02/2019",
			prestacion: "jubilacion_ordinaria",
		});
	});

	it("reabre un guardado, recalcula y guarda los cambios sobre el mismo cálculo", async () => {
		post.mockResolvedValue({ data: RESPUESTA });
		updateCalculator.mockReturnValue(Promise.resolve({ success: true, calculator: { _id: "hc1" } }));
		const onGuardado = vi.fn();
		const guardado = {
			_id: "hc1",
			date: "2026-11-20",
			classType: "previsional",
			subClassType: "haberCaja",
			user: "Caso de prueba",
			variables: {
				input: {
					programa: "bluecorp",
					prestacion: "jubilacion",
					fechas: { fad: "2019-02-28", cese: "2019-02-28", solicitud: "2019-03-11", alta: "2019-06-01" },
					servicios: { n: { antes: { a: 8, m: 4, d: 0 }, despues: { a: 24, m: 0, d: 0 } } },
					remuneraciones: [{ periodo: "2019-01", importe: 40000, moneda: "pesos", monedaAutomatica: true }],
				},
				resultado: RESPUESTA.resultado,
				datosExpediente: { reclamante: "Caso de prueba" },
			},
		};
		await montar({ calculadoraEnEdicion: guardado, onGuardado });
		expect(screen.getByText(/Estás editando el haber de caja guardado/)).toBeInTheDocument();
		expect(screen.getByLabelText("Titular")).toHaveValue("Caso de prueba");
		// el guardado no repite las remuneraciones en el formulario: se rearman desde la entrada del motor
		expect(celda("Período de la fila 1")).toHaveValue("01/2019");
		expect(celda("Importe de la fila 1")).toHaveValue("40000");
		expect(celda<HTMLSelectElement>("Moneda de la fila 1").value).toBe("");
		// y se muestra lo guardado sin recalcular
		expect(screen.getByText(/Este es el resultado guardado/)).toBeInTheDocument();
		expect(post).not.toHaveBeenCalled();
		await calcular();
		expect(screen.queryByText(/Este es el resultado guardado/)).not.toBeInTheDocument();
		expect(calculos()[0][1]).toMatchObject({
			programa: "bluecorp",
			remuneraciones: [{ periodo: "2019-01", importe: 40000, moneda: "pesos" }],
		});
		await act(async () => {
			fireEvent.click(boton("Guardar cambios"));
		});
		expect(updateCalculator).toHaveBeenCalledWith(
			"hc1",
			expect.objectContaining({
				amount: 24795.5,
				folderId: null,
				variables: expect.objectContaining({ resultado: expect.objectContaining({ haber: 24795.5 }) }),
			}),
		);
		// el formulario se guarda sin las remuneraciones (están en `input`)
		expect(updateCalculator.mock.calls[0][1].variables.formulario).not.toHaveProperty("remuneraciones");
		expect(updateCalculator.mock.calls[0][1].variables.formulario).toMatchObject({ fad: "2019-02-28", programa: "bluecorp" });
		expect(onGuardado).toHaveBeenCalledWith("actualizado");
	});

	it("servicios excedentes: muestra los años sobre 30 que salen de los servicios y manda la corrección a mano", async () => {
		post.mockResolvedValue({ data: RESPUESTA });
		await montar();
		cargarFormulario();
		// 8 años y 4 meses + 24 años = 32 años y 4 meses → 32 años, 2 excedentes de 30
		expect(screen.getByText("De los servicios cargados salen 32 años: 2 excedentes de 30. Podés corregirlos.")).toBeInTheDocument();
		escribir("Meses de relación de dependencia hasta 6/1994", "7");
		expect(screen.getByText("De los servicios cargados salen 33 años: 3 excedentes de 30. Podés corregirlos.")).toBeInTheDocument();
		// sin tocar el campo no viaja: los calcula el motor
		await calcular();
		expect(calculos()[0][1]).not.toHaveProperty("aniosPBU");
		escribir("Servicios excedentes de 30 años", "8");
		expect(screen.getByText(/Corregido a mano: 8 sobre 30 \(de los servicios salen 3\)/)).toBeInTheDocument();
		await calcular();
		expect(calculos()[1][1]).toMatchObject({ aniosPBU: 38 });
		// la opción de los 35 años de la PC ya no está entre los servicios: quedó en las opciones de cálculo, con su rótulo
		expect(screen.queryByText("Servicios excedentes de 35 años (PC)")).not.toBeInTheDocument();
		expect(screen.getAllByText("Meses anteriores a 7/1994 que pasan de 35 años (PC)").length).toBeGreaterThan(0);
	});

	it("importes anteriores al peso: por defecto como BlueCorp; el control cambia la moneda de todas esas filas de una vez", async () => {
		const selector = () => celda<HTMLSelectElement>("Moneda de los importes anteriores al peso");
		post.mockResolvedValue({ data: RESPUESTA });
		await montar();
		cargarFormulario();
		expect(selector()).toBeNull();
		escribir("Período de la fila 3", "03/1975");
		escribir("Importe de la fila 3", "120000");
		expect(screen.getByText(/Hay 1 remuneración anterior a 1992: revisá en qué moneda está/)).toBeInTheDocument();
		// por defecto, la convención de BlueCorp (automática): en 1975 son pesos argentinos, no los pesos ley que regían
		expect(selector().value).toBe("bluecorp");
		expect(Array.from(selector().options).map((o) => o.textContent)).toEqual([
			"Como los carga BlueCorp: en pesos argentinos y en australes",
			"Ya convertidos a pesos (como la constancia de ANSES)",
			"En la moneda que regía en cada período",
		]);
		expect(celda<HTMLSelectElement>("Moneda de la fila 3").value).toBe("");
		expect(celda<HTMLSelectElement>("Moneda de la fila 3").options[0].textContent).toBe("Pesos argentinos (automática)");
		await calcular();
		expect(calculos()[0][1].remuneraciones[0]).toMatchObject({ periodo: "1975-03", moneda: "pesosArgentinos" });

		fireEvent.change(selector(), { target: { value: "pesos" } });
		expect(celda<HTMLSelectElement>("Moneda de la fila 3").value).toBe("pesos");
		// las filas desde 1992 no se tocan
		expect(celda<HTMLSelectElement>("Moneda de la fila 1").value).toBe("");
		// la moneda de la época es la de curso legal del período, que también sale del catálogo
		fireEvent.change(selector(), { target: { value: "epoca" } });
		expect(celda<HTMLSelectElement>("Moneda de la fila 3").value).toBe("pesosLey");
		await calcular();
		expect(calculos()[1][1].remuneraciones[0]).toMatchObject({ periodo: "1975-03", moneda: "pesosLey" });
		fireEvent.change(selector(), { target: { value: "bluecorp" } });
		expect(celda<HTMLSelectElement>("Moneda de la fila 3").value).toBe("");
		// y cada fila se sigue pudiendo corregir a mano
		fireEvent.change(celda("Moneda de la fila 3"), { target: { value: "australes" } });
		await calcular();
		expect(calculos()[2][1].remuneraciones[0]).toMatchObject({ periodo: "1975-03", moneda: "australes" });
	});

	it("serie mensual: se genera con el rango, se guarda con el cálculo, sale en el PDF y va al retroactivo como percibidos", async () => {
		const fila = (mes: string, haberAlPago: number) => ({
			descuentoObraSocial: 1110,
			haberNeto: haberAlPago - 1110,
			...(mes === "2020-02" ? { aguinaldo: 18500.05, aguinaldoDias: 60 } : {}),
			mes,
			PBU: 4500.25,
			PC: 5125.06,
			PAP: 15170.19,
			suplemento: 0,
			sumaFija: 0,
			haberPuro: haberAlPago,
			descuentoMaximo: 0,
			complementoMinimo: 0,
			haberAlPago,
		});
		const serieDe = (meses: [string, number][]) => ({
			desde: meses[0][0],
			hasta: meses[meses.length - 1][0],
			mesParametros: "2019-03",
			minimo82: true,
			filas: meses.map(([m, h]) => fila(m, h)),
			avisos: [],
		});
		const entrada = { prestacion: "jubilacion", fechas: { fad: "2019-02-28" }, remuneraciones: [] };
		post.mockImplementation((url: string, body: any) =>
			Promise.resolve({
				data: url.endsWith("/serie-mensual")
					? {
							success: true,
							serie: body.serie?.desde
								? serieDe([
										["2020-01", 37000.1],
										["2020-02", 37000.1],
								  ])
								: serieDe([
										["2019-03", 24795.5],
										["2019-04", 24795.5],
										["2019-05", 24795.5],
								  ]),
					  }
					: { ...RESPUESTA, entrada },
			}),
		);
		addCalculator.mockReturnValue(Promise.resolve({ success: true, calculator: { _id: "hc1" } }));
		await montar();
		cargarFormulario();
		await calcular();
		await waitFor(() => expect(screen.getByText("Serie mensual del haber")).toBeInTheDocument());

		// la serie sale sola con el resultado, del primer haber al último mes con datos
		// y el primer mes proporcional a los días (la que va al retroactivo, no: lo prorratea él)
		await waitFor(() =>
			expect(post).toHaveBeenLastCalledWith("/api/previsional/haber-caja/serie-mensual", {
				...entrada,
				serie: { primerMesParcial: true },
			}),
		);
		await waitFor(() => expect(screen.getByText(/3 meses, de 03\/2019 a 05\/2019/)).toBeInTheDocument());

		// mes mal escrito: no llama al hub
		escribir("Serie mensual desde", "enero");
		await act(async () => {
			fireEvent.click(boton("Volver a generar"));
		});
		expect(screen.getByText("Escribí los meses como MM/AAAA")).toBeInTheDocument();
		expect(post).toHaveBeenCalledTimes(2);

		escribir("Serie mensual desde", "01/2020");
		escribir("Serie mensual hasta", "02/2020");
		await act(async () => {
			fireEvent.click(boton("Volver a generar"));
		});
		expect(post).toHaveBeenLastCalledWith("/api/previsional/haber-caja/serie-mensual", {
			...entrada,
			serie: { desde: "2020-01", hasta: "2020-02", primerMesParcial: true },
		});
		const tabla = within(screen.getByRole("table", { name: "Serie mensual del haber" }));
		expect(tabla.getByText("01/2020")).toBeInTheDocument();
		expect(tabla.getAllByText("37.000,10")).toHaveLength(4);
		// el descuento de obra social y el neto de cada mes
		expect(tabla.getByText("Obra social")).toBeInTheDocument();
		expect(tabla.getAllByText("-1.110,00")).toHaveLength(2);
		expect(tabla.getAllByText("35.890,10")).toHaveLength(2);
		// y el aguinaldo, en su columna
		expect(tabla.getByText("Aguinaldo")).toBeInTheDocument();
		expect(tabla.getByText("18.500,05")).toBeInTheDocument();
		expect(screen.getByText(/2 meses, de 01\/2020 a 02\/2020/)).toBeInTheDocument();

		// la serie generada se guarda con el cálculo y sale en el PDF
		await act(async () => {
			fireEvent.click(boton("Guardar"));
		});
		expect(addCalculator.mock.calls[0][0].variables.serieMensual).toMatchObject({ desde: "2020-01", hasta: "2020-02" });
		await act(async () => {
			fireEvent.click(boton("Descargar PDF"));
		});
		expect(descargarPdfHaberCaja).toHaveBeenCalledWith(
			expect.objectContaining({
				entrada,
				resultado: expect.objectContaining({ haber: 24795.5 }),
				serie: expect.objectContaining({ desde: "2020-01" }),
				datos: { titular: "Caso de prueba", carpeta: null },
				// con el código de validación, vinculado al cálculo recién guardado
				validar: { calculatorId: "hc1", prestacion: "Jubilación ordinaria (PBU, PC y PAP)" },
			}),
		);

		// al retroactivo va la serie completa (sin rango): el desde y el hasta del reclamo se eligen allá
		await act(async () => {
			fireEvent.click(boton("Usar en el retroactivo"));
		});
		expect(post).toHaveBeenLastCalledWith("/api/previsional/haber-caja/serie-mensual", { ...entrada, serie: {} });
		const { desdeHaberCaja } = navigate.mock.calls[0][1].state;
		expect(desdeHaberCaja.origen).toMatchObject({
			calculatorId: "hc1",
			serie: { desde: "2019-03", hasta: "2019-05" },
			prestacion: "jubilacion",
		});
		expect(desdeHaberCaja.valores).toMatchObject({
			percibidoManual: true,
			percibidosMensuales: [
				{ periodo: "2019-03", importe: 24795.5 },
				{ periodo: "2019-04", importe: 24795.5 },
				{ periodo: "2019-05", importe: 24795.5 },
			],
			haberPagadoAnses: 24795.5,
		});
	});

	it("prestaciones: la lista de BlueCorp, con las que el motor no calcula deshabilitadas; retiro por invalidez y pensión derivada", async () => {
		post.mockResolvedValue({
			data: {
				...RESPUESTA,
				resultado: {
					...RESPUESTA.resultado,
					PBU: 0,
					PC: 0,
					PAP: 0,
					anios: undefined,
					retiroInvalidez: {
						norma: "Ley 24.241 arts. 27, 95 y 97",
						ingresoBase: 41000.5,
						pctReferencia: 70,
						prestacionReferencia: 28700.35,
						participacionEstatal: 100,
						haberRetiro: 28700.35,
					},
					haber: 28700.35,
				},
			},
		});
		await montar({
			calculadoraEnEdicion: {
				_id: "hc2",
				classType: "previsional",
				subClassType: "haberCaja",
				variables: {
					input: {
						prestacion: "retiroInvalidez",
						tipoAfiliado: "irregular",
						fechas: { fad: "2019-02-28", solicitud: "2019-03-11", alta: "2019-06-01" },
						servicios: {},
						remuneraciones: [{ periodo: "2019-01", importe: 40000, moneda: "pesos", monedaAutomatica: true }],
					},
					resultado: RESPUESTA.resultado,
					datosExpediente: { reclamante: "Caso de prueba" },
				},
			},
		});
		expect(screen.getByText("Retiro por invalidez")).toBeInTheDocument();
		expect(screen.getByText("Irregular con derecho (50 %)")).toBeInTheDocument();
		// el retiro por invalidez no lleva excedentes de 30; la pensión derivada sí se ofrece
		expect(celda("Servicios excedentes de 30 años")).toBeNull();
		expect(screen.getByRole("checkbox", { name: "¿Es pensión derivada?" })).not.toBeDisabled();
		// la lista del selector: las tres últimas, visibles y deshabilitadas con su leyenda
		fireEvent.mouseDown(screen.getByText("Retiro por invalidez"));
		const opciones = within(screen.getByRole("listbox")).getAllByRole("option");
		expect(opciones.map((o) => [o.textContent, o.getAttribute("aria-disabled") === "true"])).toEqual([
			["Jubilación ordinaria (PBU, PC y PAP)", false],
			["Pensión directa (art. 97: ingreso base)", false],
			["Pensión directa del afiliado con derecho a jubilación (PBU, PC y PAP)", false],
			["Retiro por invalidez", false],
			["Edad avanzada", false],
			["Prestación anticipada por desempleo", false],
			["Base jubilatoria — Todavía no disponible", true],
			["Renta vitalicia previsional — Régimen de capitalización: todavía no se calcula", true],
			["Retiro programado — Régimen de capitalización: todavía no se calcula", true],
		]);
		fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });

		// sin servicios ni cese, calcula y muestra el ingreso base y la prestación de referencia
		await calcular();
		expect(calculos()[0][1]).toMatchObject({ prestacion: "retiroInvalidez", tipoAfiliado: "irregular" });
		expect(calculos()[0][1]).not.toHaveProperty("servicios");
		await waitFor(() => expect(screen.getByText("Ingreso base")).toBeInTheDocument());
		expect(screen.getByText("Prestación de referencia")).toBeInTheDocument();
		expect(screen.queryByText("PAP")).not.toBeInTheDocument();
	});

	it("al reabrir un guardado con serie mensual la muestra con su versión de datos y su fecha, y al recalcular la regenera con el mismo rango", async () => {
		const filaSerie = (mes: string, haberAlPago: number) => ({
			mes,
			PBU: 4500.25,
			PC: 5125.06,
			PAP: 15170.19,
			suplemento: 0,
			sumaFija: 0,
			haberPuro: haberAlPago,
			descuentoMaximo: 0,
			complementoMinimo: 0,
			haberAlPago,
		});
		const serieGuardada = {
			desde: "2020-01",
			hasta: "2020-02",
			mesParametros: "2019-03",
			filas: [filaSerie("2020-01", 37000.1), filaSerie("2020-02", 37000.1)],
			avisos: [],
			datosVersion: "version-vieja-1",
			generadaEn: "2026-11-20T15:30:00.000Z",
			rango: { desde: "2020-01", hasta: "2020-02" },
		};
		const input = {
			programa: "ansesPrpa",
			prestacion: "jubilacion",
			fechas: { fad: "2019-02-28", cese: "2019-02-28", solicitud: "2019-03-11", alta: "2019-06-01" },
			servicios: { n: { antes: { a: 8, m: 4, d: 0 }, despues: { a: 24, m: 0, d: 0 } } },
			remuneraciones: [{ periodo: "2019-01", importe: 40000, moneda: "pesos", monedaAutomatica: true }],
		};
		post.mockImplementation((url: string) =>
			Promise.resolve({
				data: url.endsWith("/serie-mensual")
					? {
							success: true,
							datosVersion: "abc123def456",
							serie: { ...serieGuardada, filas: [filaSerie("2020-01", 39999.9), filaSerie("2020-02", 39999.9)] },
					  }
					: { ...RESPUESTA, entrada: input },
			}),
		);
		await montar({
			calculadoraEnEdicion: {
				_id: "hc3",
				date: "2026-11-20",
				updatedAt: "2026-11-20T15:31:00.000Z",
				classType: "previsional",
				subClassType: "haberCaja",
				user: "Caso de prueba",
				variables: {
					input,
					resultado: RESPUESTA.resultado,
					datosVersion: "version-vieja-1",
					programa: "ansesPrpa",
					serieMensual: serieGuardada,
					datosExpediente: { reclamante: "Caso de prueba" },
				},
			},
		});
		// la serie guardada está a la vista sin tocar ningún botón ni llamar al hub
		const tabla = () => within(screen.getByRole("table", { name: "Serie mensual del haber" }));
		expect(tabla().getAllByText("37.000,10")).toHaveLength(4);
		expect(post).not.toHaveBeenCalled();
		const origen = screen.getByTestId("serie-origen").textContent || "";
		expect(origen).toMatch(/Serie guardada con el cálculo: generada el \d{2}\/11\/2026 \d{2}:\d{2}/);
		expect(origen).toMatch(/datos previsionales versión version-vieja-1/);
		expect(screen.getByText(/Este es el resultado guardado/).textContent).toMatch(/versión version-vieja-1/);
		// el rango con que se generó queda cargado y el botón la vuelve a generar
		expect(celda("Serie mensual desde")).toHaveValue("01/2020");
		expect(celda("Serie mensual hasta")).toHaveValue("02/2020");
		await act(async () => {
			fireEvent.click(boton("Volver a generar"));
		});
		expect(post).toHaveBeenLastCalledWith("/api/previsional/haber-caja/serie-mensual", {
			...input,
			serie: { desde: "2020-01", hasta: "2020-02", primerMesParcial: true },
		});
		expect(tabla().getAllByText("39.999,90")).toHaveLength(4);
		expect(screen.getByTestId("serie-origen").textContent).toMatch(/versión abc123def456/);
		expect(screen.getByTestId("serie-origen").textContent).not.toMatch(/guardada con el cálculo/);

		// recalcular: el resultado deja de ser el guardado y la serie se genera sola con el mismo rango (no queda la vieja)
		post.mockClear();
		await calcular();
		await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
		expect(post.mock.calls[0][0]).toBe("/api/previsional/haber-caja/calcular");
		expect(post.mock.calls[1]).toEqual([
			"/api/previsional/haber-caja/serie-mensual",
			{ ...input, serie: { desde: "2020-01", hasta: "2020-02", primerMesParcial: true } },
		]);
		await waitFor(() => expect(tabla().getAllByText("39.999,90")).toHaveLength(4));
		expect(screen.queryByText(/Este es el resultado guardado/)).not.toBeInTheDocument();
	});

	it("guardar sin el plan muestra el aviso de plan, no un error genérico: por la suscripción cargada y por el 403 del hub", async () => {
		const { enqueueSnackbar } = await import("notistack");
		post.mockResolvedValue({ data: RESPUESTA });
		addCalculator.mockReturnValue(
			Promise.resolve({
				success: false,
				status: 403,
				upgradeRequired: true,
				error: 'La característica "calculoPrevisional" no está disponible en tu plan actual (free)',
			}),
		);
		await montar();
		cargarFormulario();
		await calcular();
		// el hub rechaza el guardado con 403 y upgradeRequired (el mismo de la ruta de cálculo): el aviso de plan lo abre el
		// interceptor global de la sesión (ServerContext); la pantalla no suma un segundo aviso ni un error genérico
		await act(async () => {
			fireEvent.click(boton("Guardar"));
		});
		expect(addCalculator).toHaveBeenCalledTimes(1);
		expect(screen.queryByText(/Para guardar el cálculo necesitás un plan Estándar, Pro o Premium/)).not.toBeInTheDocument();
		expect(screen.queryByText(/El cálculo no se guardó/)).not.toBeInTheDocument();
		expect(vi.mocked(enqueueSnackbar)).not.toHaveBeenCalledWith(
			expect.stringMatching(/característica|No se pudo guardar/),
			expect.anything(),
		);
		expect(boton("Guardar")).not.toBeDisabled();
	});

	it("quien bajó de plan reabre su guardado y lo ve, pero guardar cambios muestra el aviso de plan sin pedírselo al hub", async () => {
		plan.subscription = { plan: "free" };
		plan.tiene = false;
		await montar({
			calculadoraEnEdicion: {
				_id: "hc5",
				date: "2026-11-20",
				classType: "previsional",
				subClassType: "haberCaja",
				user: "Caso de prueba",
				variables: {
					input: {
						prestacion: "jubilacion",
						fechas: { fad: "2019-02-28", cese: "2019-02-28", solicitud: "2019-03-11", alta: "2019-06-01" },
						servicios: { n: { antes: { a: 8, m: 4, d: 0 }, despues: { a: 24, m: 0, d: 0 } } },
						remuneraciones: [{ periodo: "2019-01", importe: 40000, moneda: "pesos", monedaAutomatica: true }],
					},
					resultado: RESPUESTA.resultado,
					datosVersion: "abc123def456",
					datosExpediente: { reclamante: "Caso de prueba" },
				},
			},
		});
		// lo suyo sigue a la vista
		expect(screen.getByText(/Este es el resultado guardado/)).toBeInTheDocument();
		expect(screen.getByText(/4\.500,25/)).toBeInTheDocument();
		for (const texto of ["Guardar cambios", "Guardar como nuevo"]) {
			await act(async () => {
				fireEvent.click(boton(texto));
			});
			expect(screen.getByRole("dialog").textContent).toMatch(/Para guardar el cálculo necesitás un plan Estándar, Pro o Premium/);
		}
		expect(addCalculator).not.toHaveBeenCalled();
		expect(updateCalculator).not.toHaveBeenCalled();
	});

	it("un cálculo demasiado grande para guardar muestra el mensaje del hub", async () => {
		const { enqueueSnackbar } = await import("notistack");
		post.mockResolvedValue({ data: RESPUESTA });
		addCalculator.mockReturnValue(
			Promise.resolve({ success: false, status: 413, error: "El cálculo es demasiado grande para enviarlo (máximo 1 MB)" }),
		);
		await montar();
		cargarFormulario();
		await calcular();
		await act(async () => {
			fireEvent.click(boton("Guardar"));
		});
		expect(vi.mocked(enqueueSnackbar)).toHaveBeenCalledWith("El cálculo es demasiado grande para enviarlo (máximo 1 MB)", {
			variant: "error",
		});
	});

	it("pensión directa: sin servicios, con el tipo de afiliado; nacimiento y sexo deshabilitados y los derechohabientes habilitados", async () => {
		post.mockResolvedValue({
			data: {
				...RESPUESTA,
				resultado: {
					...RESPUESTA.resultado,
					PBU: 0,
					PC: 0,
					PAP: 0,
					anios: undefined,
					pensionDirecta: {
						norma: "Ley 24.241 arts. 97 y 98",
						ingresoBase: 41000.5,
						pctReferencia: 70,
						prestacionReferencia: 28700.35,
						participacionEstatal: 100,
						haberRetiro: 28700.35,
						porcentajePension: 70,
						haberPension: 20090.25,
					},
					haberPuro: 20090.25,
					haber: 20090.25,
				},
			},
		});
		await montar({
			calculadoraEnEdicion: {
				_id: "hc4",
				classType: "previsional",
				subClassType: "haberCaja",
				variables: {
					input: {
						prestacion: "pension",
						tipoAfiliado: "irregular",
						fechas: { fad: "2019-02-28", solicitud: "2019-03-11", alta: "2019-06-01" },
						remuneraciones: [{ periodo: "2019-01", importe: 40000, moneda: "pesos", monedaAutomatica: true }],
					},
					datosExpediente: { reclamante: "Caso de prueba" },
				},
			},
		});
		// como BlueCorp: la fecha es la del fallecimiento y no se piden servicios ni excedentes
		expect(screen.getByLabelText(/Fecha de fallecimiento \(FAD\)/)).toHaveValue("2019-02-28");
		expect(screen.queryByText("Servicios")).not.toBeInTheDocument();
		expect(celda("Años de relación de dependencia hasta 6/1994")).toBeNull();
		expect(celda("Servicios excedentes de 30 años")).toBeNull();
		expect(screen.getByText("Irregular: aportó al menos 18 de los últimos 36 meses (50 %)")).toBeInTheDocument();
		// el nacimiento y el sexo del causante no intervienen en el cálculo: visibles y deshabilitados; los derechohabientes se cargan
		expect(screen.getByLabelText(/Nacimiento del causante/)).toBeDisabled();
		for (const etiqueta of [/Cónyuges o convivientes con derecho/, /Hijos menores de 18/, /Hijos incapacitados/])
			expect(screen.getByLabelText(etiqueta)).not.toBeDisabled();
		expect(screen.getByText(/ANSES liquida un beneficio por\s+derechohabiente/)).toBeInTheDocument();
		expect(screen.getByRole("checkbox", { name: "¿Es pensión derivada?" })).toBeDisabled();

		await calcular();
		const enviado = calculos()[0][1];
		expect(enviado).toMatchObject({ prestacion: "pension", tipoAfiliado: "irregular", fechas: { fad: "2019-02-28" } });
		expect(enviado).not.toHaveProperty("servicios");
		expect(enviado).not.toHaveProperty("aniosPBU");
		// el porcentaje vacío lo pone el hub (70 %); sin derechohabientes cargados no viajan
		expect(enviado).not.toHaveProperty("porcentajePension");
		expect(enviado).not.toHaveProperty("derechohabientes");
		expect(enviado).not.toHaveProperty("viaPension");
		await waitFor(() => expect(screen.getByText("Ingreso base")).toBeInTheDocument());
		expect(screen.getByText("Prestación de referencia")).toBeInTheDocument();
		expect(screen.getByText("Pensión")).toBeInTheDocument();
		expect(screen.getByText(/70,00 % de la prestación de referencia \(art\. 98\)/)).toBeInTheDocument();
		expect(screen.queryByText("PAP")).not.toBeInTheDocument();
	});

	it("renglones parciales: «Días» solo en las prestaciones del art. 97; viajan como `dias`, vuelven al reabrir y el resultado dice cómo se contó la ventana", async () => {
		const aviso =
			"Ingreso base: ventana de 60 meses contada de fecha a fecha: 61 meses calendario con aportes (2004-12: 3 días; 2009-12: 27 días) suman 60 meses de tiempo.";
		post.mockResolvedValue({
			data: {
				...RESPUESTA,
				resultado: {
					...RESPUESTA.resultado,
					PBU: 0,
					PC: 0,
					PAP: 0,
					anios: undefined,
					mensualidades: {
						conAportes: 61,
						computadas: 61,
						desde: "2004-12",
						hasta: "2009-12",
						dependencia: 61,
						autonomos: 0,
						criterio: "fechaAFecha",
						tiempo: 60,
						parciales: [
							{ periodo: "2004-12", dias: 3 },
							{ periodo: "2009-12", dias: 27 },
						],
						prorrateo: null,
					},
					retiroInvalidez: {
						norma: "Ley 24.241 arts. 27, 95 y 97",
						ingresoBase: 6910.71,
						pctReferencia: 70,
						prestacionReferencia: 4837.5,
						participacionEstatal: 100,
						haberRetiro: 4837.5,
					},
					haberPuro: 4837.5,
					haber: 4837.5,
					avisos: [aviso],
				},
			},
		});
		// la jubilación no tiene la columna
		await montar();
		expect(celda("Días de la fila 1")).toBeNull();
		cleanup();

		await montar({
			calculadoraEnEdicion: {
				_id: "hc-dias",
				classType: "previsional",
				subClassType: "haberCaja",
				variables: {
					input: {
						prestacion: "retiroInvalidez",
						fechas: { fad: "2009-12-28", solicitud: "2010-01-11", alta: "2010-03-01" },
						remuneraciones: [
							{ periodo: "2004-12", importe: 100, moneda: "pesos", monedaAutomatica: true, dias: 3 },
							{ periodo: "2005-01", hasta: "2009-11", importe: 59000, moneda: "pesos", monedaAutomatica: true },
							{ periodo: "2009-12", importe: 1000, moneda: "pesos", monedaAutomatica: true },
						],
					},
					datosExpediente: { reclamante: "Caso de prueba" },
				},
			},
		});
		// al reabrir, los días guardados vuelven a la grilla; vacío es el mes entero
		expect(celda("Días de la fila 1")).toHaveValue("3");
		expect(celda("Días de la fila 2")).toHaveValue("");
		expect(celda("Días de la fila 3")).toHaveValue("");
		expect(screen.getByText(/cargá en «Días» cuántos fueron, de 1 a 30/)).toBeInTheDocument();

		// fuera de rango: no llama al hub y lo dice bajo la grilla
		escribir("Días de la fila 3", "31");
		await calcular();
		expect(post).not.toHaveBeenCalled();
		await waitFor(() =>
			expect(document.querySelector('[data-testid="estado-remuneraciones"]')).toHaveTextContent(
				"Días: un número entero de 1 a 30 (vacío = mes entero)",
			),
		);

		escribir("Días de la fila 3", "27");
		await calcular();
		const enviado = calculos()[0][1];
		expect(enviado.prestacion).toBe("retiroInvalidez");
		expect(enviado.remuneraciones.map((r: any) => [r.periodo, r.dias])).toEqual([
			["2004-12", 3],
			["2005-01", undefined],
			["2009-12", 27],
		]);

		// el resultado explica cómo se contó la ventana, y el aviso del motor sigue entre los avisos
		await waitFor(() => expect(document.querySelector('[data-testid="ventana-fecha-a-fecha"]')).not.toBeNull());
		const ventana = document.querySelector('[data-testid="ventana-fecha-a-fecha"]') as HTMLElement;
		expect(ventana).toHaveTextContent("Ventana de 60 meses contada de fecha a fecha");
		expect(ventana).toHaveTextContent("Meses calendario que entran: 61 meses con aportes, de 12/2004 a 12/2009");
		expect(ventana).toHaveTextContent("Tiempo total: 60 meses de tiempo con aportes");
		expect(ventana).toHaveTextContent("Meses incompletos: 2: 12/2004 (3 días) y 12/2009 (27 días)");
		expect(ventana).toHaveTextContent("Prorrateo: no hubo");
		expect(screen.getByText(aviso)).toBeInTheDocument();
	});

	it("pensión directa con cónyuge y dos hijos: tabla de las partes con el total, serie por parte y retroactivo de la parte elegida", async () => {
		const reparto = {
			norma: "Ley 24.241 art. 98",
			prestacionReferencia: 1286221.4,
			conyuges: 1,
			hijos: 2,
			prorrateado: false,
			filas: [
				{ tipo: "conyuge", derechohabiente: "Cónyuge o conviviente", porcentaje: 50, importe: 643110.7 },
				{ tipo: "hijo", derechohabiente: "Hijo 1", porcentaje: 20, importe: 257244.28 },
				{ tipo: "hijo", derechohabiente: "Hijo 2", porcentaje: 20, importe: 257244.28 },
			],
			porcentajeTotal: 90,
			total: 1157599.26,
		};
		const resultado = {
			...RESPUESTA.resultado,
			PBU: 0,
			PC: 0,
			PAP: 0,
			anios: undefined,
			mesValuacion: "2024-05",
			mesParametros: "2024-05",
			pensionDirecta: {
				norma: "Ley 24.241 arts. 97 y 98",
				ingresoBase: 1837459.15,
				pctReferencia: 70,
				prestacionReferencia: 1286221.4,
				participacionEstatal: 100,
				haberRetiro: 1286221.4,
				porcentajePension: 70,
				haberPension: 900354.98,
				derechohabientes: reparto,
			},
			haberPuro: 900354.98,
			haber: 900354.98,
		};
		const filaSerie = (mes: string, haber: number) => ({
			mes,
			PBU: 0,
			PC: 0,
			PAP: 0,
			haberBase: haber,
			suplemento: 0,
			sumaFija: 0,
			haberPuro: haber,
			descuentoMaximo: 0,
			complementoMinimo: 0,
			haberAlPago: haber,
		});
		const serieDe = (parte: any, haberes: number[]) => ({
			desde: "2024-05",
			hasta: "2024-06",
			mesParametros: "2024-05",
			porcentajePension: parte.porcentaje,
			parte,
			filas: [filaSerie("2024-05", haberes[0]), filaSerie("2024-06", haberes[1])],
			avisos: [],
		});
		post.mockImplementation(async (url: string, body: any) => {
			if (url.endsWith("/serie-mensual")) {
				const serie =
					body.parte === "hijo"
						? serieDe({ clave: "hijo", etiqueta: "Hijo", porcentaje: 20 }, [257244.28, 363949.21])
						: serieDe({ clave: "conyuge", etiqueta: "Cónyuge o conviviente", porcentaje: 50 }, [643110.7, 909873.02]);
				return { data: { success: true, datosVersion: "v1", programa: "bluecorp", serie } };
			}
			return { data: { ...RESPUESTA, resultado } };
		});
		await montar({
			calculadoraEnEdicion: {
				_id: "hc9",
				classType: "previsional",
				subClassType: "haberCaja",
				variables: {
					input: {
						prestacion: "pension",
						programa: "bluecorp",
						fechas: { fad: "2024-05-15", solicitud: "2024-05-15", alta: "2024-09-01" },
						remuneraciones: [{ periodo: "1998-07", importe: 180000, moneda: "pesos", monedaAutomatica: true }],
						derechohabientes: { conyuges: 1, hijosMenores: 2, hijosIncapacitados: 0, hijosHasta: ["2025-03"] },
					},
					datosExpediente: { reclamante: "Caso de prueba" },
				},
			},
		});
		// al reabrir, los derechohabientes guardados vuelven al formulario
		expect(screen.getByLabelText(/Cónyuges o convivientes con derecho/)).toHaveValue("1");
		expect(screen.getByLabelText(/Hijos menores de 18/)).toHaveValue("2");
		// con hijos menores aparece el último mes con derecho del que lo pierde, y vuelve como se escribe (MM/AAAA)
		expect(screen.getByLabelText(/Hijos menores: último mes con derecho/)).toHaveValue("03/2025");
		expect(screen.getByText(/El haber mínimo y el máximo se aplican una sola vez sobre la pensión entera/)).toBeInTheDocument();
		await calcular();
		expect(calculos()[0][1]).toMatchObject({
			prestacion: "pension",
			derechohabientes: { conyuges: 1, hijosMenores: 2, hijosIncapacitados: 0, hijosHasta: ["2025-03"] },
		});
		expect(calculos()[0][1]).not.toHaveProperty("parte");

		// el haber al 70 % y, aparte, la tabla de las partes con su total
		await waitFor(() => expect(screen.getByText("Derechohabientes")).toBeInTheDocument());
		const tabla = within(await screen.findByRole("table", { name: "Reparto entre los derechohabientes" }));
		expect(tabla.getByText("Cónyuge o conviviente")).toBeInTheDocument();
		expect(tabla.getByText(/643\.110,70/)).toBeInTheDocument();
		expect(tabla.getAllByText(/257\.244,28/)).toHaveLength(2);
		expect(tabla.getByText(/1\.157\.599,26/)).toBeInTheDocument();
		expect(tabla.getByText("90,00 %")).toBeInTheDocument();
		expect(screen.getAllByText(/900\.354,98/).length).toBeGreaterThan(0);

		// la serie mensual va por parte: sin elegirla no se genera
		await act(async () => {
			fireEvent.click(boton("Generar la serie mensual"));
		});
		expect(screen.getByText("Elegí de qué parte de la pensión querés la serie mensual")).toBeInTheDocument();
		expect(post.mock.calls.filter((c) => String(c[0]).endsWith("/serie-mensual"))).toHaveLength(0);
		fireEvent.change(celda("Parte de la pensión para la serie"), { target: { value: "hijo" } });
		await act(async () => {
			fireEvent.click(boton("Generar la serie mensual"));
		});
		const pedidos = () => post.mock.calls.filter((c) => String(c[0]).endsWith("/serie-mensual"));
		expect(pedidos()[0][1]).toMatchObject({ parte: "hijo" });
		await waitFor(() =>
			expect(
				screen.getByText(
					/Serie de la parte «Hijo» \(20,00 % al inicio\): el haber mínimo y el máximo se aplican una sola vez sobre la pensión entera/,
				),
			).toBeInTheDocument(),
		);

		// «Usar en el retroactivo» pide elegir la parte; no hay opción por defecto
		await act(async () => {
			fireEvent.click(boton("Usar en el retroactivo"));
		});
		expect(navigate).not.toHaveBeenCalled();
		const dialogo = within(screen.getByRole("dialog"));
		expect(dialogo.getByText("¿Qué parte de la pensión llevás al retroactivo?")).toBeInTheDocument();
		expect(dialogo.getAllByRole("radio")).toHaveLength(3);
		expect(dialogo.getByRole("button", { name: "Usar esta parte" })).toBeDisabled();
		fireEvent.click(dialogo.getByRole("radio", { name: /Cónyuge o conviviente — 50 %/ }));
		await act(async () => {
			fireEvent.click(dialogo.getByRole("button", { name: "Usar esta parte" }));
		});
		await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
		expect(pedidos()[1][1]).toMatchObject({ parte: "conyuge" });
		const { desdeHaberCaja } = navigate.mock.calls[0][1].state;
		// el retroactivo arranca con la serie y el haber de la parte del cónyuge, y el vínculo guarda cuál fue
		expect(desdeHaberCaja.origen).toMatchObject({
			etapa: "haberCaja",
			prestacion: "pension",
			haber: 643110.7,
			parte: { clave: "conyuge", etiqueta: "Cónyuge o conviviente", porcentaje: 50 },
		});
		expect(desdeHaberCaja.valores).toMatchObject({
			prestacion: "pension_directa",
			haberPagadoAnses: 643110.7,
			percibidoManual: true,
			percibidosMensuales: [
				{ periodo: "2024-05", importe: 643110.7 },
				{ periodo: "2024-06", importe: 909873.02 },
			],
		});
	});

	it("pensión directa del afiliado con derecho a jubilación: pide servicios, viaja como pensión por PBU y muestra PBU, PC y PAP", async () => {
		post.mockResolvedValue({
			data: {
				...RESPUESTA,
				resultado: {
					...RESPUESTA.resultado,
					prestacionCalculada: "pensionJubilacion",
					pensionPBU: { norma: "Ley 24.241 arts. 53 y 98", haberCausante: 50000, porcentajePension: 70, haberPension: 35000 },
					haber: 35000,
				},
			},
		});
		await montar({
			calculadoraEnEdicion: {
				_id: "hc10",
				classType: "previsional",
				subClassType: "haberCaja",
				variables: {
					input: {
						prestacion: "pension",
						viaPension: "pbu",
						fechas: { fad: "2019-02-28", cese: "2019-02-28", solicitud: "2019-03-11", alta: "2019-06-01" },
						servicios: { n: { antes: { a: 12, m: 0, d: 0 }, despues: { a: 20, m: 0, d: 0 } } },
						remuneraciones: [{ periodo: "2019-01", importe: 40000, moneda: "pesos", monedaAutomatica: true }],
					},
					datosExpediente: { reclamante: "Caso de prueba" },
				},
			},
		});
		// la entrada guardada vuelve al selector como la segunda pensión directa, con servicios y derechohabientes
		expect(screen.getByText("Pensión directa del afiliado con derecho a jubilación (PBU, PC y PAP)")).toBeInTheDocument();
		expect(screen.getByLabelText(/Fecha de fallecimiento \(FAD\)/)).toHaveValue("2019-02-28");
		expect(screen.getByText("Servicios")).toBeInTheDocument();
		expect(screen.getByLabelText(/Cónyuges o convivientes con derecho/)).not.toBeDisabled();
		expect(screen.queryByText(/Irregular: aportó al menos 18/)).not.toBeInTheDocument();
		await calcular();
		const enviado = calculos()[0][1];
		expect(enviado).toMatchObject({ prestacion: "pension", viaPension: "pbu", servicios: { n: { antes: { a: 12 }, despues: { a: 20 } } } });
		expect(enviado).not.toHaveProperty("tipoAfiliado");
		await waitFor(() => expect(screen.getByText("PAP")).toBeInTheDocument());
		expect(screen.getByText(/Pensión: 70,00 % del haber del causante/)).toBeInTheDocument();
	});

	it("módulo de la PBU: aparece con adquisición anterior a 11/2006 y cese anterior, y manda la opción contraria si se la elige", async () => {
		post.mockResolvedValue({ data: RESPUESTA });
		await montar();
		cargarFormulario();
		// con las fechas de 2019 no se ofrece
		expect(celda("Módulo de la PBU")).toBeNull();
		escribir(/Adquisición del derecho/, "2005-02-17");
		escribir(/^Cese/, "1996-09-02");
		escribir(/^Solicitud/, "2005-02-17");
		expect(celda<HTMLSelectElement>("Módulo de la PBU")).toHaveValue("cese");
		expect(
			screen.getByText(/ANSES liquidó la PBU de las prestaciones adquiridas hasta 2006 con el AMPO vigente al cese/),
		).toBeInTheDocument();
		fireEvent.change(celda("Módulo de la PBU"), { target: { value: "adquisicion" } });
		await calcular();
		expect(calculos()[0][1]).toMatchObject({ pbuAmpoAl: "adquisicion", fechas: { fad: "2005-02-17", cese: "1996-09-02" } });
		// si el cese deja de ser anterior, la opción desaparece y no viaja
		escribir(/^Cese/, "2005-02-10");
		expect(celda("Módulo de la PBU")).toBeNull();
		await calcular();
		expect(calculos()[1][1]).not.toHaveProperty("pbuAmpoAl");
	});

	it("las dos preguntas del mínimo: haber mínimo garantizado (sí por defecto) y 82 % del SMVyM, que la moratoria pone en «no»", async () => {
		post.mockResolvedValue({ data: RESPUESTA });
		await montar();
		cargarFormulario();
		await calcular();
		// por defecto: mínimo garantizado sí; el 82 % lo decide el cálculo (no viaja)
		expect(calculos()[0][1]).toMatchObject({ aplicarMinimo: true });
		expect(calculos()[0][1]).not.toHaveProperty("minimo82");
		expect(calculos()[0][1]).not.toHaveProperty("moratoria");
		expect(screen.getByText(/No si se accedió por moratoria \(Ley 24\.476, art\. 6 Ley 25\.994 o Ley 26\.970\)/)).toBeInTheDocument();

		// con moratoria la pregunta queda en «no»
		fireEvent.click(screen.getByRole("checkbox", { name: "El beneficio se obtuvo con moratoria" }));
		expect(celda<HTMLInputElement>("¿Aplica el mínimo del 82 % del SMVyM?")).toHaveValue("no");
		await calcular();
		expect(calculos()[1][1]).toMatchObject({ moratoria: true, minimo82: false });

		// el usuario puede responder «sí» igual, y «no» al mínimo garantizado
		fireEvent.change(celda("¿Aplica el mínimo del 82 % del SMVyM?"), { target: { value: "si" } });
		fireEvent.change(celda("¿Considera el haber mínimo garantizado?"), { target: { value: "no" } });
		await calcular();
		expect(calculos()[2][1]).toMatchObject({ moratoria: true, minimo82: true, aplicarMinimo: false });

		// al desmarcar la moratoria vuelve a decidir el cálculo
		fireEvent.click(screen.getByRole("checkbox", { name: "El beneficio se obtuvo con moratoria" }));
		await calcular();
		expect(calculos()[3][1]).not.toHaveProperty("minimo82");
		expect(calculos()[3][1]).not.toHaveProperty("moratoria");
	});

	it("grilla larga: se dibuja de a 100 filas con su paginador, y lo pegado limpia el error anterior de la grilla", async () => {
		post.mockResolvedValue({ data: RESPUESTA });
		await montar();
		cargarFormulario();
		// 250 filas pegadas de una planilla (más las 2 cargadas)
		const texto = Array.from(
			{ length: 250 },
			(_, i) => `${String((i % 12) + 1).padStart(2, "0")}/${1995 + Math.floor(i / 12)}\t${1000 + i}`,
		).join("\n");
		fireEvent.paste(celda("Período de la fila 1"), { clipboardData: { getData: () => texto } });
		await waitFor(() => expect(screen.getByText("252 remuneraciones cargadas")).toBeInTheDocument());
		expect(document.querySelectorAll('[aria-label^="Período de la fila "]')).toHaveLength(100);
		expect(screen.getByText("Filas 1 a 100 de 252")).toBeInTheDocument();
		expect(celda("Período de la fila 101")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Filas siguientes" }));
		expect(screen.getByText("Filas 101 a 200 de 252")).toBeInTheDocument();
		expect(celda("Período de la fila 101")).not.toBeNull();
		expect(celda("Período de la fila 1")).toBeNull();
		// una fila mal cargada en otro tramo: al calcular se va a ese tramo y se marca
		fireEvent.click(screen.getByRole("button", { name: "Filas siguientes" }));
		escribir("Período de la fila 250", "trece/2001");
		fireEvent.click(screen.getByRole("button", { name: "Filas anteriores" }));
		fireEvent.click(screen.getByRole("button", { name: "Filas anteriores" }));
		await calcular();
		expect(post).not.toHaveBeenCalled();
		await waitFor(() => expect(screen.getByText("Filas 201 a 252 de 252")).toBeInTheDocument());
		escribir("Período de la fila 250", "10/2015");
		await calcular();
		// se mandan todas, no solo las del tramo a la vista
		expect(calculos()[0][1].remuneraciones).toHaveLength(252);
	});

	// Reglas de casos: la-ads/docs/producto/casos-previsionales-reglas.md §3, §4 y §6
	describe("caso guardado", () => {
		const CASO = {
			id: "aaaaaaaaaaaaaaaaaaaaaaaa",
			tipo: "haber",
			titular: "Caso de prueba",
			folderId: null,
			folderName: "",
			prestacion: "jubilacion",
			fad: "2019-02-28",
			via: "credito",
			pagadoEl: "2026-12-27T12:00:00.000Z",
			gratisHasta: "2027-01-03T12:00:00.000Z",
			vigente: true,
			tieneHR: false,
			tieneR: false,
		};

		it("antes de calcular avisa que usa 1 caso: sin aceptar no llama al hub", async () => {
			await montar();
			cargarFormulario();
			await act(async () => {
				fireEvent.click(boton("Calcular"));
			});
			expect(await screen.findByText("Vas a usar 1 caso")).toBeInTheDocument();
			expect(screen.getByText(/queda fijo/)).toBeInTheDocument();
			await act(async () => {
				fireEvent.click(boton("Cancelar"));
			});
			expect(calculos()).toHaveLength(0);
		});

		it("con el resultado el haber de caja queda cerrado, avisa el caso y la serie viaja con él", async () => {
			const alCaso = vi.fn();
			post.mockImplementation(async (url: string) =>
				String(url).endsWith("/calcular") ? { data: { ...RESPUESTA, caso: { ...CASO, nuevo: true } } } : { data: { success: false } },
			);
			await montar({ onCaso: alCaso });
			cargarFormulario();
			await calcular();
			await waitFor(() => expect(screen.getByTestId("hc-cerrado")).toBeInTheDocument());
			expect(alCaso).toHaveBeenCalledWith(CASO.id);
			// no se puede volver a calcular: solo empezar un caso nuevo
			expect(boton("Calcular")).toBeUndefined();
			expect(screen.getByTestId("hc-nuevo-caso")).toBeInTheDocument();
			expect((screen.getByTestId("hc-datos") as HTMLFieldSetElement).disabled).toBe(true);
			// los datos del haber quedan plegados, con su resumen, y se despliegan para consultarlos
			expect(screen.getByTestId("hc-resumen")).toHaveTextContent(/FAD \d{2}\/\d{2}\/\d{4}/);
			const ver = screen.getByTestId("hc-ver-datos");
			expect(ver).toHaveAttribute("aria-expanded", "false");
			fireEvent.click(ver);
			expect(screen.getByTestId("hc-ver-datos")).toHaveAttribute("aria-expanded", "true");
			expect(screen.getByTestId("hc-ver-datos")).toHaveTextContent("Ocultar datos");
			// la serie mensual que se pide sola va con el caso (no usa otro)
			await waitFor(() => expect(post.mock.calls.some((c: any[]) => String(c[0]).endsWith("/serie-mensual"))).toBe(true));
			const serie = post.mock.calls.find((c: any[]) => String(c[0]).endsWith("/serie-mensual")) as any[];
			expect(serie[1]._caso).toEqual({ id: CASO.id });
			// «Nuevo caso» limpia y avisa hacia arriba
			await act(async () => {
				fireEvent.click(screen.getByTestId("hc-nuevo-caso"));
			});
			expect(alCaso).toHaveBeenLastCalledWith(null);
			expect(screen.queryByTestId("hc-cerrado")).toBeNull();
		});

		it("un caso reabierto muestra lo guardado sin calcular y sigue cerrado", async () => {
			post.mockResolvedValue({ data: { success: false } });
			// (el formulario arranca cerrado: no se espera a que se habiliten sus celdas)
			const montarCerrado = async (props: object) => {
				render(<HaberCajaCalculadora {...props} />);
				await waitFor(() => expect(screen.getByTestId("hc-cerrado")).toBeInTheDocument());
			};
			await montarCerrado({
				casoGuardado: {
					...CASO,
					formulario: null,
					hc: {
						input: {
							prestacion: "jubilacion",
							programa: "ansesPrpa",
							fechas: { fad: "2019-02-28", cese: "2019-02-28", solicitud: "2019-03-11", alta: "2019-06-01" },
							remuneraciones: [{ periodo: "2019-01", importe: 40000, moneda: "pesos", monedaAutomatica: true }],
						},
						entrada: null,
						resultado: RESPUESTA.resultado,
						datosVersion: "abc123def456",
						programa: "ansesPrpa",
					},
					hr: null,
					r: null,
				},
			});
			expect(screen.getByTestId("hc-cerrado")).toBeInTheDocument();
			expect(screen.getByText("Resultado")).toBeInTheDocument();
			expect(screen.getByText(/24\.795,50/)).toBeInTheDocument();
			expect(calculos()).toHaveLength(0);
			expect(boton("Calcular")).toBeUndefined();
			// no es la edición de un guardado a mano
			expect(screen.queryByText(/Estás editando/)).toBeNull();
		});
	});
});
