/**
 * Ventana de 60 meses del art. 97 contada de fecha a fecha: el texto que muestran el resultado y el PDF. Datos del caso
 * contrastado con BlueCorp (28–31/12/2004 con 3 días, 1/2005 a 11/2009 y 1–27/12/2009 con 27 días).
 */
import { describe, expect, it } from "vitest";
import { ventanaFechaAFecha } from "./haberCajaVentana";

const base = { conAportes: 61, computadas: 61, desde: "2004-12", hasta: "2009-12", dependencia: 61, autonomos: 0 };

describe("ventana de fecha a fecha del art. 97", () => {
	it("sin meses incompletos (el motor no manda el criterio) no hay nada que mostrar", () => {
		expect(ventanaFechaAFecha(base)).toBeNull();
		expect(ventanaFechaAFecha(null)).toBeNull();
		expect(ventanaFechaAFecha(undefined)).toBeNull();
	});

	it("dos puntas incompletas que suman un mes: 61 meses calendario, 60 de tiempo, sin prorrateo", () => {
		const v = ventanaFechaAFecha({
			...base,
			criterio: "fechaAFecha",
			tiempo: 60,
			parciales: [
				{ periodo: "2004-12", dias: 3 },
				{ periodo: "2009-12", dias: 27 },
			],
			prorrateo: null,
		})!;
		expect(v.titulo).toBe("Ventana de 60 meses contada de fecha a fecha");
		expect(Object.fromEntries(v.lineas)).toEqual({
			"Meses calendario que entran": "61 meses con aportes, de 12/2004 a 12/2009",
			"Tiempo total": "60 meses de tiempo con aportes",
			"Meses incompletos": "2: 12/2004 (3 días) y 12/2009 (27 días). Cada uno cuenta por sus días sobre 30.",
			Prorrateo: "no hubo: el importe de cada mes entra entero, también el de los incompletos.",
		});
	});

	it("con prorrateo, más meses cargados que los que entran y un solo mes incompleto", () => {
		const v = ventanaFechaAFecha({
			...base,
			conAportes: 70,
			computadas: 61,
			desde: "2004-12",
			criterio: "fechaAFecha",
			tiempo: 60,
			parciales: [{ periodo: "2009-12", dias: 1 }],
			prorrateo: { periodo: "2004-12", dias: 29, de: 30 },
		})!;
		const l = Object.fromEntries(v.lineas);
		expect(l["Meses calendario que entran"]).toBe("61 meses con aportes, de 12/2004 a 12/2009 (se cargaron 70; entran los más nuevos)");
		expect(l["Meses incompletos"]).toBe("1: 12/2009 (1 día). Cuenta por sus días sobre 30.");
		expect(l.Prorrateo).toBe(
			"12/2004 entra por 29 de sus 30 días, lo que faltaba para completar los 60 meses; su importe entra en esa proporción.",
		);
	});

	it("menos de 60 meses de tiempo: lo dice, con decimales a la española", () => {
		const v = ventanaFechaAFecha({
			...base,
			conAportes: 2,
			computadas: 2,
			criterio: "fechaAFecha",
			tiempo: 1.9,
			parciales: [{ periodo: "2009-12", dias: 27 }],
			prorrateo: null,
		})!;
		expect(Object.fromEntries(v.lineas)["Tiempo total"]).toBe(
			"1,9 meses de tiempo con aportes (no llega a los 60; el promedio se divide igual por 60)",
		);
	});
});
