// @vitest-environment jsdom
// Panel del haber reajustado: arma el bloque `reajuste` con las opciones de la pantalla, muestra la comparación con el
// haber de caja y lleva los dos haberes al retroactivo.
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import HaberReajustadoPanel from "./HaberReajustadoPanel";
import { armarReajuste, OPCIONES_REAJUSTE_INICIALES } from "services/haberReajustadoService";
import { precargaConReajustado, reajusteGuardado } from "sections/forms/wizard/calc-previsional/haber-caja/formModel/valoresDesdeGuardado";

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("utils/axios", () => ({
	default: {
		post,
		get: vi.fn(async (url: string) =>
			url.includes("movilidad")
				? { data: { criterios: [], fallos: [{ id: "badaro", nombre: "Badaro", tribunal: "CSJN", soportado: true, tramos: [] }] } }
				: {
						data: {
							pbu: [],
							confiscatoriedad: [
								{ id: "sin-confiscatoriedad", nombre: "sin confiscatoriedad" },
								{ id: "descontar-el-15-de-la-diferencia", nombre: "descontar el 15% de la diferencia" },
							],
							indicesRemuneraciones: [
								{ value: "isbic", label: "ISBIC" },
								{ value: "ripte", label: "RIPTE" },
							],
							fallosRemuneraciones: [
								{ id: "elliff", nombre: "Elliff", tribunal: "CSJN", soportado: true },
								{ id: "otro", nombre: "Sin soporte", tribunal: null, soportado: false },
							],
						},
				  },
		),
	},
}));

afterEach(cleanup);
beforeEach(() => {
	post.mockReset();
});

const caja: any = { W: 1000, PBU: 200, PC: 300, PAP: 50, haberPuro: 550, avisos: [] };
const respuesta = {
	success: true,
	caja,
	reajustado: { W: 2000, PBU: 400, PC: 600, PAP: 100, haberPuro: 1100, avisos: [], reajuste: { pbu: { aplicada: true } } },
	entradaRetroactivo: {
		zonaAustral: true,
		bono: { percibido: false, reclamado: true },
		reclamado: {
			importe: 1100,
			fecha: "2004-08-01",
			piso: "minimo82",
			pasos: [{ periodo: "2007-07", factor: 1.05 }],
			criterios: [
				{ indiceMovilidad: "badaro_isal", fechaDesde: "2004-08-01" },
				{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "2007-01-01" },
			],
		},
	},
};

describe("haber reajustado: opciones → bloque `reajuste`", () => {
	it("PBU con Quintana y el índice Badaro armado", () => {
		expect(armarReajuste({ ...OPCIONES_REAJUSTE_INICIALES, pbu: "quintana", pbuIndice: "badaro" }).pbu).toEqual({
			tramos: [
				{ indice: "sinVariacion", hasta: "2001-12" },
				{ indice: "salariosIndecAnual", hasta: "2006-12" },
				{ indice: "aumentosAnses" },
			],
			criterio: "quintana",
		});
	});

	it("PBU sin el excedente de 30 años: viaja `excedente: false`; por defecto no viaja", () => {
		const base = { ...OPCIONES_REAJUSTE_INICIALES, pbu: "marinati" as const, pbuIndice: "badaro" };
		expect(armarReajuste({ ...base, pbuSinExcedente: true }).pbu).toMatchObject({ criterio: "marinati", excedente: false });
		expect(armarReajuste(base).pbu).not.toHaveProperty("excedente");
	});

	it("por defecto la PBU reajustada lleva el excedente", () => {
		expect(OPCIONES_REAJUSTE_INICIALES.pbuSinExcedente).toBe(false);
	});

	it("por defecto solo viaja la movilidad con el mínimo garantizado; cada opción suma lo suyo", () => {
		// el tope de simultáneos viaja siempre: eliminado por defecto, como el haber reajustado de BlueCorp
		expect(armarReajuste(OPCIONES_REAJUSTE_INICIALES)).toEqual({ topes: { simultaneos: false }, movilidad: { piso: "minimo" } });
		expect(
			armarReajuste({
				...OPCIONES_REAJUSTE_INICIALES,
				falloRemuneraciones: "elliff",
				pbu: "vargas",
				pbuIndice: "salarios",
				pbu364: true,
				sinTopeArt9: true,
				sinTopeArt26: true,
				todasLasRemuneraciones: true,
				pap15: true,
				betancur: true,
				ampoFechaCaja: true,
				desagregaMismoIndice: true,
				falloMovilidad: "badaro",
				piso: "sinGarantia",
				refuerzos: "ambos",
			}),
		).toEqual({
			falloRemuneraciones: "elliff",
			// «salarios» (guardados anteriores) se lee como Badaro, cortado en 12/2006
			pbu: {
				tramos: [
					{ indice: "sinVariacion", hasta: "2001-12" },
					{ indice: "salariosIndecAnual", hasta: "2006-12" },
					{ indice: "aumentosAnses" },
				],
				criterio: "vargas",
			},
			pbu364: true,
			topes: { art9: false, art26: false, simultaneos: false },
			promedio: { ventana: "todas" },
			papPct: 1.5,
			betancur: true,
			ampoFechaCaja: true,
			desagregaMismoIndice: true,
			movilidad: { fallo: "badaro", piso: "sinGarantia", refuerzos: "ambos" },
		});
	});
});

describe("haber reajustado: cadena de índices a mano y Volonté", () => {
	it("la cadena manda sobre el fallo, pasa las fechas a AAAA-MM y deja abierto el último tramo; Volonté viaja como opción", () => {
		expect(
			armarReajuste({
				...OPCIONES_REAJUSTE_INICIALES,
				falloRemuneraciones: "elliff",
				cadenaRemuneraciones: [
					{ indice: "isbic", hasta: "02/2009" },
					{ indice: "", hasta: "" },
					{ indice: "ripte", hasta: "12/2015" },
				],
				volonte: true,
				aniosAutonomos: "ultimos180",
			}),
		).toEqual({
			indiceRemuneraciones: [{ indice: "isbic", hasta: "2009-02" }, { indice: "ripte" }],
			autonomos: { volonte: true, anios: "ultimos180" },
			topes: { simultaneos: false },
			movilidad: { piso: "minimo" },
		});
	});
});

describe("haber reajustado: precarga del retroactivo", () => {
	it("el reajustado entra como haber reclamado con su movilidad, piso, saltos, refuerzos y confiscatoriedad", () => {
		const base: any = {
			origen: { etapa: "haberCaja", calculatorId: null, mes: "2004-08", haber: 550, componentes: { PBU: 200, PC: 300, PAP: 50 } },
			valores: { haberPagadoAnses: 550, zonaAustral: false },
		};
		const p = precargaConReajustado(base, {
			entradaRetroactivo: respuesta.entradaRetroactivo,
			confiscatoriedad: "descontar-el-15-de-la-diferencia",
		});
		expect(p.origen.etapa).toBe("haberReajuste");
		expect(p.valores).toMatchObject({
			haberPagadoAnses: 550,
			haberReclamado: 1100,
			haberReclamadoAl: "01/08/2004",
			criteriosMovilidad: [
				{ indiceMovilidad: "badaro_isal", fechaDesde: "01/08/2004" },
				{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/01/2007" },
			],
			pisoReclamado: "minimo82",
			reclamadoPasos: [{ periodo: "2007-07", factor: 1.05 }],
			bono: "reclamado",
			bonoSubsidios2019y2021: false,
			zonaAustral: true,
			confiscatoriedad: "descontar-el-15-de-la-diferencia",
		});
	});
});

describe("haber reajustado: panel", { timeout: 60000 }, () => {
	it("calcula con la entrada del haber de caja, compara los dos haberes y los lleva al retroactivo", async () => {
		post.mockResolvedValue({ data: respuesta });
		const alRetro = vi.fn();
		render(<HaberReajustadoPanel entrada={{ prestacion: "jubilacion" } as any} caja={caja} onIrAlRetroactivo={alRetro} />);
		// el fallo sin soporte no se ofrece
		const rem = await screen.findByPlaceholderText(/Como ANSES/);
		fireEvent.mouseDown(rem);
		expect(screen.queryByText("Sin soporte")).toBeNull();
		fireEvent.click(await screen.findByText("Elliff — CSJN"));
		fireEvent.click(screen.getByRole("checkbox", { name: /Tope de la remuneración \(art. 9\)/ }));
		fireEvent.click(screen.getByRole("button", { name: /Calcular el haber reajustado/ }));
		await waitFor(() => expect(post).toHaveBeenCalled());
		expect(post.mock.calls[0][0]).toBe("/api/previsional/haber-reajustado/calcular");
		expect(post.mock.calls[0][1]).toMatchObject({
			prestacion: "jubilacion",
			reajuste: { falloRemuneraciones: "elliff", topes: { art9: false, simultaneos: false }, movilidad: { piso: "minimo" } },
		});
		expect((await screen.findAllByText("+100 %", { exact: false })).length).toBe(5);
		fireEvent.click(screen.getByRole("button", { name: /Llevar los dos haberes al retroactivo/ }));
		expect(alRetro.mock.calls[0][0].entradaRetroactivo.reclamado.importe).toBe(1100);
		// cambiar una opción deja viejo el resultado
		fireEvent.click(screen.getByRole("checkbox", { name: /Fallo Betancur/ }));
		expect(screen.queryByRole("button", { name: /Llevar los dos haberes/ })).toBeNull();
	});

	it("el tope del haber máximo se elige en el reajuste, no deja viejo el resultado y viaja al retroactivo", async () => {
		post.mockResolvedValue({ data: respuesta });
		const alRetro = vi.fn();
		render(<HaberReajustadoPanel entrada={{ prestacion: "jubilacion" } as any} caja={caja} onIrAlRetroactivo={alRetro} />);
		fireEvent.click(await screen.findByRole("button", { name: /Calcular el haber reajustado/ }));
		await waitFor(() => expect(post).toHaveBeenCalled());
		await screen.findByRole("button", { name: /Llevar los dos haberes al retroactivo/ });
		fireEvent.mouseDown(screen.getByLabelText("Tope del haber máximo").parentElement!.querySelector("[role]")!);
		fireEvent.click(await screen.findByRole("option", { name: /si el tope es menor al 15% del haber/ }));
		fireEvent.change(screen.getByLabelText("Período 1 del tope: desde"), { target: { value: "2019-01-14" } });
		fireEvent.change(screen.getByLabelText("Período 1 del tope: hasta"), { target: { value: "2026-08-31" } });
		// no toca el haber reajustado: el motor no se vuelve a llamar ni se pierde el resultado
		expect(post.mock.calls.length).toBe(1);
		fireEvent.click(screen.getByRole("button", { name: /Llevar los dos haberes al retroactivo/ }));
		expect(alRetro.mock.calls[0][1]).toMatchObject({
			topeTipo: "actis_caporale_menor_15",
			topePeriodos: [{ desde: "2019-01-14", hasta: "2026-08-31" }],
		});
	});

	it("genera la movilidad mensual del reajustado, la muestra y la manda como anexo del PDF", async () => {
		const serie = {
			desde: "2018-02",
			hasta: "2018-03",
			mesParametros: "2018-02",
			filas: [
				{
					mes: "2018-02",
					PBU: 400,
					PC: 600,
					PAP: 100,
					suplemento: 0,
					sumaFija: 0,
					haberPuro: 1100,
					descuentoMaximo: 0,
					complementoMinimo: 0,
					haberAlPago: 1100,
					haberNeto: 1067,
				},
				{
					mes: "2018-03",
					PBU: 456,
					PC: 684,
					PAP: 114,
					suplemento: 0,
					sumaFija: 0,
					haberPuro: 1254,
					descuentoMaximo: 0,
					complementoMinimo: 0,
					haberAlPago: 1254,
					haberNeto: 1216.38,
				},
			],
			avisos: ["Con esta movilidad el haber reajustado se mueve entero."],
		};
		post.mockImplementation(async (url: string) =>
			url.endsWith("/serie-mensual") ? { data: { success: true, datosVersion: "v1", serie } } : { data: respuesta },
		);
		const pdf = vi.fn();
		render(
			<HaberReajustadoPanel entrada={{ prestacion: "jubilacion" } as any} caja={caja} onIrAlRetroactivo={vi.fn()} onDescargarPdf={pdf} />,
		);
		fireEvent.click(await screen.findByRole("button", { name: /Calcular el haber reajustado/ }));
		fireEvent.click(await screen.findByRole("button", { name: /Generar la movilidad mensual/ }));
		expect(await screen.findByText("03/2018")).toBeInTheDocument();
		expect(screen.getByText(/se mueve entero/)).toBeInTheDocument();
		const llamada = post.mock.calls.find((c) => c[0] === "/api/previsional/haber-reajustado/serie-mensual");
		expect(llamada?.[1]).toMatchObject({ prestacion: "jubilacion", reajuste: { movilidad: { piso: "minimo" } }, serie: {} });
		fireEvent.click(screen.getByRole("button", { name: /Descargar PDF del reajustado/ }));
		await waitFor(() => expect(pdf).toHaveBeenCalled());
		expect(pdf.mock.calls[0][2].filas).toHaveLength(2);
		// cambiar una opción descarta la serie junto con el resultado
		fireEvent.click(screen.getByRole("checkbox", { name: /Fallo Betancur/ }));
		expect(screen.queryByText("03/2018")).toBeNull();
	});

	it("un reajuste guardado se muestra sin recalcular y avisa hacia arriba lo que queda a la vista", async () => {
		const alCambiar = vi.fn();
		const g = reajusteGuardado({
			programa: "bluecorp",
			input: { prestacion: "jubilacion" },
			resultado: caja,
			reajuste: {
				opciones: { ...OPCIONES_REAJUSTE_INICIALES, betancur: true },
				entrada: { betancur: true },
				resultado: respuesta.reajustado,
				entradaRetroactivo: respuesta.entradaRetroactivo,
			},
		});
		expect(g?.respuesta.caja).toBe(caja);
		render(<HaberReajustadoPanel entrada={{} as any} caja={caja} onIrAlRetroactivo={vi.fn()} inicial={g as any} onCambio={alCambiar} />);
		expect((screen.getByRole("checkbox", { name: /Fallo Betancur/ }) as HTMLInputElement).checked).toBe(true);
		expect(screen.getByRole("button", { name: /Llevar los dos haberes al retroactivo/ })).toBeTruthy();
		expect(post).not.toHaveBeenCalled();
		expect(alCambiar.mock.calls[0][0].opciones.betancur).toBe(true);
		// al cambiar una opción el resultado deja de valer y ya no se guarda
		fireEvent.click(screen.getByRole("checkbox", { name: /Fallo Betancur/ }));
		await waitFor(() => expect(alCambiar).toHaveBeenLastCalledWith(null));
		expect(reajusteGuardado({ reajuste: { opciones: {} } })).toBeNull();
	});

	it("la movilidad mensual guardada vuelve al reabrir, sin pedirla al hub", async () => {
		const filas = [
			{ mes: "2004-08", PBU: 100, PC: 400, PAP: 100, haberPuro: 600, haberAlPago: 600, cambio: "primer mes: 16 de 30 días" },
			{ mes: "2004-09", PBU: 200, PC: 800, PAP: 200, haberPuro: 1200, haberAlPago: 1200 },
		];
		const g = reajusteGuardado({
			programa: "bluecorp",
			input: { prestacion: "jubilacion" },
			resultado: caja,
			reajuste: {
				opciones: OPCIONES_REAJUSTE_INICIALES,
				entrada: {},
				resultado: respuesta.reajustado,
				entradaRetroactivo: respuesta.entradaRetroactivo,
				serieMensual: { desde: "2004-08", hasta: "2004-09", filas },
			},
		});
		expect(g?.serie?.filas).toHaveLength(2);
		const alCambiar = vi.fn();
		render(<HaberReajustadoPanel entrada={{} as any} caja={caja} onIrAlRetroactivo={vi.fn()} inicial={g as any} onCambio={alCambiar} />);
		expect(screen.getByText("primer mes: 16 de 30 días")).toBeTruthy();
		expect(post).not.toHaveBeenCalled();
		expect(alCambiar.mock.calls[0][0].serie.filas).toHaveLength(2);
	});

	it("la cadena a mano reemplaza al buscador de fallos; Volonté solo se ofrece si el haber de caja tiene autónomos", async () => {
		const { rerender } = render(<HaberReajustadoPanel entrada={{} as any} caja={caja} onIrAlRetroactivo={vi.fn()} />);
		expect(screen.queryByRole("checkbox", { name: /por Volonté/ })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Armar la cadena de índices a mano/ }));
		expect(await screen.findByRole("button", { name: /Agregar un tramo/ })).toBeTruthy();
		expect((screen.getByPlaceholderText(/Como ANSES/) as HTMLInputElement).disabled).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: /Volver a elegir un fallo/ }));
		expect(screen.queryByRole("button", { name: /Agregar un tramo/ })).toBeNull();
		rerender(
			<HaberReajustadoPanel
				entrada={{ autonomo: { periodos: [{ desde: "1980-01", hasta: "1990-12", categoria: "A" }] } } as any}
				caja={caja}
				onIrAlRetroactivo={vi.fn()}
			/>,
		);
		expect(screen.getByRole("checkbox", { name: /por Volonté/ })).toBeTruthy();
	});

	it("retiro por invalidez (art. 97): sin las opciones de la jubilación; compara el ingreso base y el haber", async () => {
		const cajaRetiro: any = { W: 9587.3, PBU: 0, PC: 0, PAP: 0, haberPuro: 6711.11, retiroInvalidez: { ingresoBase: 9587.3 }, avisos: [] };
		post.mockResolvedValue({
			data: {
				...respuesta,
				caja: cajaRetiro,
				reajustado: { ...cajaRetiro, W: 9686.3, haberPuro: 6780.41, retiroInvalidez: { ingresoBase: 9686.3 }, reajuste: {} },
			},
		});
		render(
			<HaberReajustadoPanel
				entrada={{ prestacion: "retiroInvalidez", autonomo: { periodos: [{ desde: "1980-01", hasta: "1990-12", categoria: "A" }] } } as any}
				caja={cajaRetiro}
				onIrAlRetroactivo={vi.fn()}
				opcionesPrevias={{ ...OPCIONES_REAJUSTE_INICIALES, betancur: true, pbu: "siempre" }}
			/>,
		);
		for (const n of [
			/anteriores a 7\/1994 por Volonté/,
			/Fallo Betancur/,
			/Tope de 35 años/,
			/Tope de la PC máxima/,
			/PAP al 1,5/,
			/todas las remuneraciones/,
			/AMPO a la misma/,
		])
			expect(screen.queryByRole("checkbox", { name: n })).toBeNull();
		expect(screen.queryByLabelText(/Reajusta la PBU inicial/)).toBeNull();
		expect(screen.getByRole("checkbox", { name: /Tope de la remuneración \(art. 9\)/ })).toBeTruthy();
		// Volonté sí rige en el art. 97: mes a mes sobre las rentas del ingreso base
		expect(screen.getByRole("checkbox", { name: /Reajusta las rentas de autónomos/ })).toBeTruthy();
		fireEvent.mouseDown(await screen.findByPlaceholderText(/Como ANSES/));
		fireEvent.click(await screen.findByText("Elliff — CSJN"));
		fireEvent.click(screen.getByRole("button", { name: /Calcular el haber reajustado/ }));
		await waitFor(() => expect(post).toHaveBeenCalled());
		// las opciones de la jubilación que venían prendidas no viajan
		expect(post.mock.calls[0][1].reajuste).toEqual({
			falloRemuneraciones: "elliff",
			topes: { simultaneos: false },
			movilidad: { piso: "minimo" },
		});
		expect(await screen.findByText("Ingreso base (60 meses)")).toBeTruthy();
		expect(screen.getByText("Retiro por invalidez")).toBeTruthy();
		expect(screen.queryByText("PBU")).toBeNull();
	});

	it("un error del hub se muestra con su mensaje", async () => {
		post.mockRejectedValue(Object.assign(new Error("400"), { response: { status: 400, data: { mensaje: "Índice desconocido: x" } } }));
		render(<HaberReajustadoPanel entrada={{} as any} caja={caja} onIrAlRetroactivo={vi.fn()} />);
		fireEvent.click(screen.getByRole("button", { name: /Calcular el haber reajustado/ }));
		expect(await screen.findByText("Índice desconocido: x")).toBeTruthy();
	});

	it("sin el plan se avisa en lugar de calcular", () => {
		const sinAcceso = vi.fn();
		render(<HaberReajustadoPanel entrada={{} as any} caja={caja} onIrAlRetroactivo={vi.fn()} sinAcceso onSinAcceso={sinAcceso} />);
		fireEvent.click(screen.getByRole("button", { name: /Calcular el haber reajustado/ }));
		expect(sinAcceso).toHaveBeenCalled();
		expect(post).not.toHaveBeenCalled();
	});
});

describe("pensionDerivadaDeCaja", () => {
	it("toma la pensión derivada del haber de caja en ISO o DD/MM/AAAA", async () => {
		const { pensionDerivadaDeCaja } = await import("./HaberReajustadoPanel");
		expect(pensionDerivadaDeCaja({ fallecimiento: "2019-05-20T00:00:00.000Z", porcentaje: 70 })).toEqual({
			fecha: "2019-05-20",
			porcentaje: 70,
		});
		expect(pensionDerivadaDeCaja({ fallecimiento: "20/5/2019", porcentaje: "75" })).toEqual({ fecha: "2019-05-20", porcentaje: 75 });
		expect(pensionDerivadaDeCaja({ fallecimiento: "2019-05-20", porcentaje: 0 })).toBeNull();
		expect(pensionDerivadaDeCaja(undefined)).toBeNull();
	});
});

describe("rentas de autónomos del art. 97", () => {
	it("Volonté por defecto; con «ripte» viaja el método", () => {
		expect(armarReajuste({ ...OPCIONES_REAJUSTE_INICIALES, volonte: true }).autonomos).toEqual({ volonte: true });
		expect(armarReajuste({ ...OPCIONES_REAJUSTE_INICIALES, volonte: true, metodoRentas: "ripte" }).autonomos).toEqual({
			volonte: true,
			metodo: "ripte",
		});
	});

	test("la casilla del art. 20 solo aparece cuando puede cambiar algo: adquisición anterior a 3/2009 o PBU reajustada", () => {
		const etiqueta = /Tope del excedente de 45 años de aportes en la PBU/;
		const { unmount } = render(
			<HaberReajustadoPanel
				entrada={{ prestacion: "jubilacion", fechas: { fad: "2005-06-10" } } as any}
				caja={caja}
				onIrAlRetroactivo={vi.fn()}
			/>,
		);
		expect(screen.getByLabelText(etiqueta)).toBeInTheDocument();
		unmount();
		render(
			<HaberReajustadoPanel
				entrada={{ prestacion: "jubilacion", fechas: { fad: "2015-11-06" } } as any}
				caja={caja}
				onIrAlRetroactivo={vi.fn()}
			/>,
		);
		expect(screen.queryByLabelText(etiqueta)).toBeNull();
	});
});

// Reglas de casos: la-ads/docs/producto/casos-previsionales-reglas.md §5 y §7
describe("haber reajustado de un caso guardado", { timeout: 60000 }, () => {
	const ENTRADA: any = { prestacion: "jubilacion", _caso: { id: "aaaaaaaaaaaaaaaaaaaaaaaa" } };
	const guardado = () =>
		reajusteGuardado({
			programa: "bluecorp",
			input: ENTRADA,
			resultado: caja,
			reajuste: {
				opciones: { ...OPCIONES_REAJUSTE_INICIALES },
				entrada: {},
				resultado: respuesta.reajustado,
				entradaRetroactivo: respuesta.entradaRetroactivo,
			},
		});
	const calcular = () => fireEvent.click(screen.getByRole("button", { name: /Calcular el haber reajustado/ }));

	it("manda el caso con las opciones de la pantalla; el primer cálculo no pide confirmación", async () => {
		post.mockResolvedValue({ data: respuesta });
		render(<HaberReajustadoPanel entrada={ENTRADA} caja={caja} onIrAlRetroactivo={vi.fn()} />);
		await screen.findByPlaceholderText(/Como ANSES/);
		calcular();
		await waitFor(() => expect(post).toHaveBeenCalled());
		expect(post.mock.calls[0][1]._caso).toMatchObject({ id: "aaaaaaaaaaaaaaaaaaaaaaaa", opciones: expect.any(Object) });
		expect(post.mock.calls[0][1]._caso.renovar).toBeUndefined();
		expect(screen.queryByTestId("confirmar-caso-aceptar")).toBeNull();
	});

	it("con un reajustado ya guardado avisa que se reemplaza: sin aceptar no calcula", async () => {
		post.mockResolvedValue({ data: respuesta });
		render(<HaberReajustadoPanel entrada={ENTRADA} caja={caja} onIrAlRetroactivo={vi.fn()} inicial={guardado() as any} />);
		await screen.findByPlaceholderText(/Como ANSES/);
		calcular();
		expect(await screen.findByText(/Si continuás, se reemplaza por el nuevo/)).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(post).not.toHaveBeenCalled();
		calcular();
		fireEvent.click(await screen.findByTestId("confirmar-caso-aceptar"));
		await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
	});

	it("pasado el plazo sin costo pregunta antes de usar otro caso y repite aceptando el cobro", async () => {
		post
			.mockRejectedValueOnce(
				Object.assign(new Error("409"), {
					response: {
						status: 409,
						data: { plazoVencido: true, mensaje: "El plazo para variar este caso terminó el 01/01/2027. Recalcularlo usa 1 caso." },
					},
				}),
			)
		const renovado = { id: "aaaaaaaaaaaaaaaaaaaaaaaa", vigente: true, gratisHasta: "2027-01-10T00:00:00.000Z" };
		const alCaso = vi.fn();
			.mockResolvedValue({ data: { ...respuesta, caso: renovado } });
		render(<HaberReajustadoPanel entrada={ENTRADA} caja={caja} onIrAlRetroactivo={vi.fn()} onCaso={alCaso} />);
		await screen.findByPlaceholderText(/Como ANSES/);
		calcular();
		expect(await screen.findByText(/Recalcularlo usa 1 caso/)).toBeInTheDocument();
		fireEvent.click(screen.getByTestId("confirmar-caso-aceptar"));
		await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
		expect(post.mock.calls[1][1]._caso).toMatchObject({ id: "aaaaaaaaaaaaaaaaaaaaaaaa", renovar: true });
		// el caso renovado (con su plazo nuevo) sube a la pantalla
		await waitFor(() => expect(alCaso).toHaveBeenCalledWith(renovado));
	});

	it("sin caso (cálculo anterior a los casos guardados) no agrega nada ni pregunta", async () => {
		post.mockResolvedValue({ data: respuesta });
		render(
			<HaberReajustadoPanel
				entrada={{ prestacion: "jubilacion" } as any}
				caja={caja}
				onIrAlRetroactivo={vi.fn()}
				inicial={guardado() as any}
			/>,
		);
		await screen.findByPlaceholderText(/Como ANSES/);
		calcular();
		await waitFor(() => expect(post).toHaveBeenCalled());
		expect(post.mock.calls[0][1]._caso).toBeUndefined();
	});
});
