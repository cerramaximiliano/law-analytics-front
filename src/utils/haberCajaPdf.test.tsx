/**
 * Planilla del haber de caja en PDF: nombre del archivo y armado real del documento (jubilación con la serie mensual,
 * retiro por invalidez y pensión derivada). Datos inventados.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { pdf } from "@react-pdf/renderer";
import HaberCajaPDF, { INDICE_REAJUSTE, indiceDeLaNota } from "components/calculator/HaberCajaPDF";
import { analisisMarinati, autonomos } from "pages/calculator/previsional/components/HaberReajustadoDetalle.fixtures";
import { descargarPdfHaberCaja, nombreArchivoHaberCaja } from "./haberCajaPdf";
import { enqueueSnackbar } from "notistack";
import { OPCIONES_REAJUSTE_INICIALES, parametrosDelReajuste } from "services/haberReajustadoService";

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("utils/axios", () => ({ default: { post, get: vi.fn() } }));
vi.mock("notistack", () => ({ enqueueSnackbar: vi.fn() }));
// el logo es un PNG del proyecto: para el armado alcanza con una imagen mínima
vi.mock("assets/images/large_logo_transparent.png", () => ({
	default: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
}));

const entrada = {
	prestacion: "jubilacion",
	fechas: { fad: "2019-02-28", cese: "2019-02-28", solicitud: "2019-03-11", alta: "2019-06-01" },
	servicios: { n: { antes: { a: 8, m: 4, d: 0 }, despues: { a: 24, m: 0, d: 0 } } },
	remuneraciones: [
		{ periodo: "2019-01", importe: 40000, moneda: "pesos" },
		{ periodo: "1975-03", importe: 120000, moneda: "pesosLey" },
	],
};
const resultado: any = {
	regimen: { codigo: "ley27260", descripcion: "Ley 27.260" },
	ancla: "2019-02",
	mesParametros: "2019-02",
	W: 41000.5,
	R: 0,
	PBU: 4500.25,
	PC: 5125.06,
	PAP: 15170.19,
	haberPuro: 24795.5,
	haber: 24795.5,
	anios: { pbu: 33, N1: 8, N2: 24 },
	remuneraciones: {
		filas: [{ periodo: "2019-01", importe: 40000, topeArt9: null, actualizada: 41000, topeArt14: null, topeSimultaneo: null }],
		suma: 41000,
		divisor: 1,
		meses: 1,
	},
	avisos: [],
};
const serie = {
	desde: "2019-02",
	hasta: "2021-03",
	minimo82: true,
	filas: Array.from({ length: 26 }, (_, i) => ({
		mes: `${2019 + Math.floor((i + 1) / 12)}-${String(((i + 1) % 12) + 1).padStart(2, "0")}`,
		PBU: 4500.25 + i,
		PC: 5125.06 + i,
		PAP: 15170.19 + i,
		suplemento: 0,
		sumaFija: i > 12 && i < 25 ? 1500 : 0,
		haberPuro: 24795.5 + 3 * i,
		descuentoMaximo: 0,
		complementoMinimo: i === 0 ? 100 : 0,
		haberAlPago: 24795.5 + 3 * i,
		pensionDerivada: i > 20,
	})),
};
const datos = { titular: "Caso de prueba", emitido: "28/11/2026" };
const renderToBuffer = (el: React.ReactElement) => pdf(el as any).toString();
const esPdf = (b: string) => b.startsWith("%PDF-");

describe("PDF del haber de caja", { timeout: 60000 }, () => {
	it("nombre del archivo: titular y FAD", () => {
		expect(nombreArchivoHaberCaja("Pérez, Juan José", "2019-02-28")).toBe("haber-de-caja-perez-juan-jose-2019-02-28.pdf");
		expect(nombreArchivoHaberCaja(null, "2019-02-28")).toBe("haber-de-caja-2019-02-28.pdf");
	});

	it("arma la planilla sola y con el anexo de la serie mensual (una página más)", async () => {
		const sin = await renderToBuffer(<HaberCajaPDF entrada={entrada} resultado={resultado} datos={datos} />);
		const con = await renderToBuffer(<HaberCajaPDF entrada={entrada} resultado={resultado} datos={datos} serie={serie} />);
		expect(esPdf(sin)).toBe(true);
		expect(esPdf(con)).toBe(true);
		const paginas = (b: string) => (b.match(/\/Type\s*\/Page[^s]/g) || []).length;
		expect(paginas(con)).toBe(paginas(sin) + 1);
	});

	it("arma la planilla del haber reajustado: parámetros de la sentencia y comparación con el haber de caja", async () => {
		const reajuste = {
			parametros: parametrosDelReajuste(
				{ ...OPCIONES_REAJUSTE_INICIALES, pbu: "siempre", sinTopeArt9: true, betancur: true },
				{ falloMovilidad: "Badaro — CSJN" },
			),
			caja: { W: 30000, PBU: 4500.25, PC: 4000, PAP: 11000, haberPuro: 19500.25 },
		};
		expect(reajuste.parametros).toEqual([
			{ k: "Actualización de las remuneraciones", v: "Como ANSES (sin reajustar)" },
			{
				k: "Reajuste de la PBU",
				v: "Sí · ISBIC (salario básico de la industria y la construcción) · con el excedente de 30 años (art. 20 inc. b)",
			},
			{ k: "Tope de la remuneración sujeta a aportes (arts. 9 y 25)", v: "Se elimina siempre" },
			{ k: "Tope de la remuneración actualizada (art. 14 Res. SSS 6/09)", v: "Se aplica" },
			{ k: "Tope de las remuneraciones simultáneas (Dec. 679/95)", v: "Se elimina siempre" },
			{ k: "Tope del excedente de 45 años de aportes en la PBU (art. 20)", v: "Se aplica" },
			{ k: "Tope de 35 años de la PC (art. 24)", v: "Se aplica" },
			{ k: "Tope de la PC máxima (art. 26)", v: "Se aplica" },
			{ k: "Otras decisiones", v: "fallo Betancur (70 % del promedio)" },
			{ k: "Movilidad", v: "Badaro — CSJN" },
			{ k: "Haber mínimo garantizado", v: "Sí" },
			{ k: "Refuerzos previsionales", v: "No" },
			{ k: "Confiscatoriedad admitida", v: "Sin confiscatoriedad" },
			{ k: "Haber máximo (art. 9 inc. 3 Ley 24.463)", v: "No se aplica" },
		]);
		const sin = await renderToBuffer(<HaberCajaPDF entrada={entrada} resultado={resultado} datos={datos} />);
		const con = await renderToBuffer(<HaberCajaPDF entrada={entrada} resultado={resultado} datos={datos} reajuste={reajuste} />);
		expect(esPdf(con)).toBe(true);
		expect(con).toContain("Haber reajustado - Caso de prueba");
		expect(sin).toContain("Haber de caja - Caso de prueba");
		expect(con.length).toBeGreaterThan(sin.length);
	});

	it("la nota del detalle de remuneraciones nombra el índice del reajuste, no el de ANSES", () => {
		const con = (v: string) => ({ parametros: [{ k: INDICE_REAJUSTE, v }] });
		expect(indiceDeLaNota("Dec. 807/16", con("Blanco, Lucio"))).toBe("Blanco, Lucio");
		expect(indiceDeLaNota("Dec. 807/16", { parametros: parametrosDelReajuste(OPCIONES_REAJUSTE_INICIALES) })).toBe("Dec. 807/16");
		expect(indiceDeLaNota("Dec. 807/16")).toBe("Dec. 807/16");
	});

	it("haber reajustado: suma la página del análisis de la PBU y del detalle de los autónomos reajustados", async () => {
		const reajuste = { parametros: [{ k: "PBU", v: "Marinati" }], caja: { W: 1, PBU: 1, PC: 1, PAP: 1, haberPuro: 3 } };
		const sin = await renderToBuffer(<HaberCajaPDF entrada={entrada} resultado={resultado} datos={datos} reajuste={reajuste} />);
		const con = await renderToBuffer(
			<HaberCajaPDF
				entrada={entrada}
				resultado={{ ...resultado, reajuste: { autonomos, pbu: { analisis: analisisMarinati } } }}
				datos={datos}
				reajuste={reajuste}
			/>,
		);
		expect(esPdf(con)).toBe(true);
		expect((con.match(/\/Type \/Page\b/g) || []).length).toBe((sin.match(/\/Type \/Page\b/g) || []).length + 1);
	});

	it("parámetros del reajuste: cada tope con su estado, como la carátula de BlueCorp", () => {
		const o = {
			...OPCIONES_REAJUSTE_INICIALES,
			sinTopeArt14: true,
			actisArt26: true,
			sinTopeSimultaneos: false,
			actisSimultaneos: true,
			topeTipo: "actis_caporale_menor_15",
		};
		const topesEstado = [
			{ clave: "art9" as const, opcion: "aplica" as const, alcanza: 0, aplicado: 0, estado: "noSupera" as const },
			{ clave: "art14" as const, opcion: "elimina" as const, alcanza: 34, aplicado: 0, estado: "eliminado" as const },
			{ clave: "simultaneos" as const, opcion: "si15" as const, alcanza: 30, aplicado: 12, estado: "parcial" as const },
			{ clave: "art24" as const, opcion: "aplica" as const, alcanza: 1, aplicado: 1, estado: "aplicado" as const },
			{ clave: "art26" as const, opcion: "si15" as const, alcanza: 1, aplicado: 0, estado: "eliminado" as const },
		];
		const v = Object.fromEntries(parametrosDelReajuste(o, { topesEstado }).map((x) => [x.k, x.v]));
		expect(v["Tope de la remuneración sujeta a aportes (arts. 9 y 25)"]).toBe("No supera el tope. Opción elegida: se aplica");
		expect(v["Tope de la remuneración actualizada (art. 14 Res. SSS 6/09)"]).toBe("Se eliminó siempre (alcanzaba 34 meses)");
		expect(v["Tope de las remuneraciones simultáneas (Dec. 679/95)"]).toBe(
			"Se eliminó en 18 meses, donde la quita supera el 15 %, y se aplicó en 12 meses",
		);
		expect(v["Tope de 35 años de la PC (art. 24)"]).toBe("Se aplicó");
		expect(v["Tope de la PC máxima (art. 26)"]).toBe("Se eliminó: la quita supera el 15 %");
		expect(v["Haber máximo (art. 9 inc. 3 Ley 24.463)"]).toBe(
			"Se aplica solo si la diferencia con el haber reclamado es menor al 15 % (Actis Caporale), mes a mes",
		);
		const de = (extra: object, estado: object) =>
			parametrosDelReajuste({ ...OPCIONES_REAJUSTE_INICIALES, ...extra }, { topesEstado: [estado as any] }).find(
				(x) => /art\. 26|arts\. 9/.test(x.k) && /descont|aplicó/i.test(x.v),
			)?.v;
		expect(
			de(
				{ modoArt26: "menos15dif" },
				{ clave: "art26", opcion: "menos15dif", alcanza: 1, aplicado: 0, descontado: 1, estado: "descontado" },
			),
		).toBe("Se descontó el 15 % de lo que excede el tope");
		expect(
			de({ modoArt9: "descuenta15" }, { clave: "art9", opcion: "descuenta15", alcanza: 10, aplicado: 4, descontado: 6, estado: "parcial" }),
		).toBe("Se aplicó en 4 meses y se descontó el 15 % en 6 meses, donde la quita supera el 15 %");
		// un estado calculado con otra opción no se usa: queda lo elegido
		const viejo = parametrosDelReajuste({ ...o, sinTopeArt14: false }, { topesEstado }).find((x) => /art\. 14/.test(x.k));
		expect(viejo?.v).toBe("Se aplica");
		const deuda = Object.fromEntries(
			parametrosDelReajuste({ ...o, deudaAportes: true, maximoImponibleBadaro: true }, { deudaAportes: { meses: 3, total: 368.54 } }).map(
				(x) => [x.k, x.v],
			),
		);
		expect(deuda["Deuda de aportes por remuneraciones superiores al tope del art. 9"]).toBe(
			"$ 368,54 (11 % de la diferencia en 3 meses, a valores históricos, sin intereses)",
		);
		expect(deuda["Remuneración máxima sujeta a aportes (arts. 9 y 25)"]).toMatch(/Badaro/);
		const mor = (moratoria?: "junio1994" | "volonte1994") =>
			Object.fromEntries(
				parametrosDelReajuste({ ...o, volonte: true, moratoria }, { tieneAutonomos: true, tieneMoratoria: true }).map((x) => [x.k, x.v]),
			);
		expect(mor()["Aportes pagados con moratoria"]).toBe("Promedio de rentas conforme el método de ANSES");
		expect(mor("junio1994")["Aportes pagados con moratoria"]).toBe(
			"A valor histórico (hasta 6/1994, el valor de la categoría a junio de 1994)",
		);
		// nombre anterior de «junio1994» en cálculos guardados
		expect(mor("volonte1994")["Aportes pagados con moratoria"]).toBe(
			"A valor histórico (hasta 6/1994, el valor de la categoría a junio de 1994)",
		);
		// art. 97: solo los topes de las remuneraciones
		expect(parametrosDelReajuste(o, { art97: true }).filter((x) => /^Tope de/.test(x.k))).toHaveLength(2);
	});

	it("parámetros del reajuste: autónomos según lo elegido", () => {
		const de = (extra: object, nombres: object = {}) =>
			Object.fromEntries(parametrosDelReajuste({ ...OPCIONES_REAJUSTE_INICIALES, ...extra }, nombres).map((x) => [x.k, x.v]));
		expect(de({})["Aportes autónomos"]).toBeUndefined();
		expect(de({}, { tieneAutonomos: true })["Aportes autónomos"]).toBe("Sin reajustar (rentas del haber de caja)");
		const defecto = de({ volonte: true });
		expect(defecto["Aportes autónomos"]).toMatch(
			/^Hasta 6\/1994: relación .*\(Volonté\), por el haber mínimo a la adquisición del derecho\. Desde 7\/1994: .*índice de salarios hasta 12\/2006/,
		);
		expect(defecto["Años de autónomos"]).toBe("Todos los años aportados (Makler)");
		expect(defecto["Relación de Volonté menor a 1"]).toBe("Se iguala a 1 (el mes vale al menos un haber mínimo)");
		const makler = de({ volonte: true, autonomosPosteriores: "volonte", pisoVolonte: false, aniosAutonomos: "necesarios" });
		expect(makler["Aportes autónomos"]).toMatch(/^Todo el período: relación/);
		expect(makler["Años de autónomos"]).toBe("Los años necesarios (Makler)");
		expect(makler["Relación de Volonté menor a 1"]).toBe("Se deja el porcentaje que resulta");
		expect(de({ volonte: true, autonomosPosteriores: "isbic" })["Aportes autónomos"]).toMatch(/ISBIC hasta 2\/2009/);
		const ripte = de({ volonte: true, autonomosPosteriores: "anses", baseVolonte: "ripte", minimo1969: "menor" });
		expect(ripte["Aportes autónomos"]).toMatch(
			/haber mínimo de junio de 1994 actualizado a la adquisición del derecho: RIPTE hasta 6\/2008/,
		);
		expect(ripte["Aportes autónomos"]).toMatch(/Desde 7\/1994: renta de la categoría según las tablas de ANSES, sin reajustar$/);
		expect(ripte["Aportes anteriores a 1969"]).toBe("Con el menor haber mínimo de las tres cajas");
	});

	it("arma el detalle del cálculo: cuenta de los componentes, coeficiente, obra social y neto", async () => {
		const detallado = {
			...resultado,
			mesValuacion: "2019-02",
			porcentajes: { pc: 1.5, pap: 1.5 },
			promedios: { antes: 42708.83, despues: 42139.42 },
			meses: { antes: { n: 100, m: 0, p: 0 }, despues: { n: 288, m: 0, p: 0 } },
			topePC: 80000,
			factorMovilidad: 1,
			descuentoObraSocial: 1110,
			haberNeto: 23685.5,
			aguinaldo: { mes: "2019-06", importe: 4132.58, dias: 60 },
			remuneraciones: {
				...resultado.remuneraciones,
				filas: [{ ...resultado.remuneraciones.filas[0], coeficiente: 1.025 }],
			},
		};
		const serieDetallada = {
			...serie,
			filas: serie.filas.map((x: any, i: number) => ({
				...x,
				zonaAustral: 100,
				descuentoObraSocial: 900,
				haberNeto: x.haberAlPago - 900,
				...(i % 6 === 5 ? { aguinaldo: x.haberAlPago / 2 } : {}),
				...(i % 3 === 0 ? { cambio: "movilidad 11,83 %" } : {}),
			})),
		};
		const simple = await renderToBuffer(<HaberCajaPDF entrada={entrada} resultado={resultado} datos={datos} serie={serie} />);
		const completo = await renderToBuffer(<HaberCajaPDF entrada={entrada} resultado={detallado} datos={datos} serie={serieDetallada} />);
		expect(esPdf(completo)).toBe(true);
		// el detalle agrega contenido al mismo documento
		expect(completo.length).toBeGreaterThan(simple.length);
	});

	it("arma el retiro por invalidez (sin PBU, PC ni PAP ni años) y la pensión derivada", async () => {
		const invalidez = {
			...resultado,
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
		};
		const serieUnica = {
			...serie,
			filas: serie.filas.map((f) => ({ ...f, PBU: 0, PC: 0, PAP: 0, haberBase: f.haberPuro, pensionDerivada: false })),
		};
		expect(
			esPdf(
				await renderToBuffer(
					<HaberCajaPDF entrada={{ ...entrada, prestacion: "retiroInvalidez" }} resultado={invalidez} datos={datos} serie={serieUnica} />,
				),
			),
		).toBe(true);
		// con meses incompletos: la planilla suma el bloque de la ventana contada de fecha a fecha y los días del renglón
		const conVentana = {
			...invalidez,
			mensualidades: {
				conAportes: 2,
				computadas: 2,
				desde: "1975-03",
				hasta: "2019-01",
				criterio: "fechaAFecha",
				tiempo: 1.9,
				parciales: [{ periodo: "2019-01", dias: 27 }],
				prorrateo: { periodo: "1975-03", dias: 29, de: 30 },
			},
		};
		const entradaDias = {
			...entrada,
			prestacion: "retiroInvalidez",
			remuneraciones: [{ periodo: "2019-01", importe: 40000, moneda: "pesos", dias: 27 }, entrada.remuneraciones[1]],
		};
		const sinVentana = await renderToBuffer(<HaberCajaPDF entrada={entradaDias} resultado={invalidez} datos={datos} />);
		const pdfVentana = await renderToBuffer(<HaberCajaPDF entrada={entradaDias} resultado={conVentana} datos={datos} />);
		expect(esPdf(pdfVentana)).toBe(true);
		expect(pdfVentana.length).toBeGreaterThan(sinVentana.length);
		const derivada = {
			...resultado,
			pensionDerivada: {
				norma: "Ley 24.241 art. 98",
				mes: "2020-10",
				porcentaje: 70,
				PBU: 3150.18,
				PC: 3587.54,
				PAP: 10619.13,
				haber: 17356.85,
				haberConMinimo: 18128.85,
			},
		};
		expect(
			esPdf(
				await renderToBuffer(
					<HaberCajaPDF
						entrada={{ ...entrada, pensionDerivada: { fallecimiento: "2020-10-05", porcentaje: 70 } }}
						resultado={derivada}
						datos={datos}
						serie={serie}
					/>,
				),
			),
		).toBe(true);
	});

	it("arma la pensión directa (sin servicios) con el bloque de validación: QR, código y pie", async () => {
		const pension = {
			...resultado,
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
			haber: 20090.25,
		};
		const validacion = {
			codigo: "7K4M-2QXT-9ZD3",
			url: "https://lawanalytics.app/validar/7K4M-2QXT-9ZD3",
			qr: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
			emitidoEn: "28/11/2026 16:00",
		};
		const sin = await renderToBuffer(
			<HaberCajaPDF entrada={{ ...entrada, prestacion: "pension", servicios: undefined }} resultado={pension} datos={datos} />,
		);
		const con = await renderToBuffer(
			<HaberCajaPDF
				entrada={{ ...entrada, prestacion: "pension", servicios: undefined }}
				resultado={pension}
				datos={datos}
				validacion={validacion}
			/>,
		);
		expect(esPdf(sin)).toBe(true);
		expect(esPdf(con)).toBe(true);
		// el bloque de validación agrega contenido a la primera página y el código al pie de cada una
		expect(con.length).toBeGreaterThan(sin.length);
	});
});

describe("descarga del PDF del haber de caja con código de validación", { timeout: 60000 }, () => {
	beforeEach(() => {
		post.mockReset();
		vi.mocked(enqueueSnackbar).mockClear();
		(URL as any).createObjectURL = vi.fn(() => "blob:prueba");
		(URL as any).revokeObjectURL = vi.fn();
		vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
	});

	it("pide el código al hub con la entrada, los importes y el cálculo guardado, y descarga el PDF", async () => {
		post.mockResolvedValue({
			data: {
				success: true,
				codigo: "7K4M-2QXT-9ZD3",
				url: "https://lawanalytics.app/validar/7K4M-2QXT-9ZD3",
				huella: "h",
				emitidoEn: "2026-11-28T19:00:00.000Z",
			},
		});
		const ok = await descargarPdfHaberCaja({
			entrada,
			resultado,
			datos: { titular: "Caso de prueba", carpeta: null },
			validar: { calculatorId: "6ad38ae66adc7a3b4f35260d", prestacion: "Jubilación ordinaria (PBU, PC y PAP)" },
		});
		expect(ok).toBe(true);
		expect(post).toHaveBeenCalledWith(
			"/api/previsional/haber-caja/validaciones",
			{
				input: entrada,
				totales: { W: 41000.5, R: 0, PBU: 4500.25, PC: 5125.06, PAP: 15170.19, haber: 24795.5 },
				calculatorId: "6ad38ae66adc7a3b4f35260d",
				datos: { titular: "Caso de prueba", expedienteAdmin: null, prestacion: "Jubilación ordinaria (PBU, PC y PAP)" },
			},
			{ timeout: 10000 },
		);
		expect(enqueueSnackbar).not.toHaveBeenCalled();
	});

	it("si el hub no emite el código, el PDF se descarga igual y se avisa: recalcular (409) o falla", async () => {
		post.mockRejectedValueOnce(Object.assign(new Error("409"), { response: { status: 409 } }));
		expect(await descargarPdfHaberCaja({ entrada, resultado, datos: { titular: null }, validar: {} })).toBe(true);
		expect(enqueueSnackbar).toHaveBeenLastCalledWith(expect.stringMatching(/recalculalo para obtener un código de validación/), {
			variant: "warning",
		});
		post.mockRejectedValueOnce(new Error("sin red"));
		expect(await descargarPdfHaberCaja({ entrada, resultado, datos: { titular: null }, validar: {} })).toBe(true);
		expect(enqueueSnackbar).toHaveBeenLastCalledWith(expect.stringMatching(/el PDF se descargó sin él/), { variant: "warning" });
	});

	it("sin `validar` no llama al hub", async () => {
		expect(await descargarPdfHaberCaja({ entrada, resultado, datos: { titular: null } })).toBe(true);
		expect(post).not.toHaveBeenCalled();
	});
});
