import { describe, expect, it } from "vitest";
import { addDaysStr, agruparTramos, DiaInhabil, formatDia } from "./calendarioJudicial";
import { eventoDeVencimiento, textoGracia, textoVencimiento } from "sections/apps/calendar/judicial/CalculadoraPlazoDialog";

const dia = (fecha: string, descripcion: string, origen: "plantilla" | "propio" = "plantilla"): DiaInhabil => ({
	fecha,
	descripcion,
	origen,
	tipo: "feria_julio",
	etiqueta: "Feria judicial",
	verificado: true,
});

describe("fechas", () => {
	it("suma días cruzando meses y años", () => {
		expect(addDaysStr("2026-12-31", 1)).toBe("2027-01-01");
		expect(addDaysStr("2026-03-01", -1)).toBe("2026-02-28");
	});
	it("formatea con y sin día de la semana", () => {
		expect(formatDia("2026-12-14")).toBe("lunes 14/12/2026");
		expect(formatDia("2026-12-14", { conDia: false })).toBe("14/12/2026");
	});
});

describe("agruparTramos", () => {
	it("une la feria aunque los fines de semana no estén cargados", () => {
		const t = agruparTramos([dia("2026-07-24", "Feria"), dia("2026-07-27", "Feria"), dia("2026-07-28", "Feria")]);
		expect(t).toHaveLength(1);
		expect(t[0]).toMatchObject({ fecha: "2026-07-24", hasta: "2026-07-28" });
	});
	it("no une días con un hábil en el medio, ni de distinto origen", () => {
		expect(agruparTramos([dia("2026-12-07", "Feria"), dia("2026-12-09", "Feria")])).toHaveLength(2);
		expect(agruparTramos([dia("2026-12-07", "Cierre"), dia("2026-12-08", "Cierre", "propio")])).toHaveLength(2);
	});
});

describe("textoVencimiento", () => {
	it("deja la base del cálculo en la anotación", () => {
		const t = textoVencimiento(
			{
				fechaNotificacion: "2026-12-04",
				perfeccionamiento: "2026-12-04",
				inicioPlazo: "2026-12-07",
				vencimiento: "2026-12-14",
				prorrogado: false,
				dias: 5,
				tipo: "habiles",
				salteados: [{ ...dia("2026-12-08", "Inmaculada Concepción de María"), tipo: "feriado_nacional", etiqueta: "Feriado nacional" }],
				plantillaActiva: true,
				fueraDeCobertura: false,
				coberturaHasta: "2027-12-31",
				sinVerificar: [],
			},
			"Contestar ANSES",
		);
		expect(t.titulo).toBe("Contestar ANSES");
		expect(t.anotacion).toBe(
			"Vence el lunes 14/12/2026: Contestar ANSES — 5 días hábiles desde la notificación del 04/12/2026. Inhábiles: 08/12/2026 (Inmaculada Concepción de María).",
		);
	});
});

describe("plazo de gracia", () => {
	const base = {
		fechaNotificacion: "2026-12-04",
		perfeccionamiento: "2026-12-04",
		inicioPlazo: "2026-12-07",
		vencimiento: "2026-12-14",
		prorrogado: false,
		dias: 5,
		tipo: "habiles" as const,
		salteados: [],
		plantillaActiva: true,
		fueraDeCobertura: false,
		coberturaHasta: "2027-12-31",
		sinVerificar: [],
	};

	it("sin gracia el vencimiento va a la agenda como día entero y el texto no cambia", () => {
		expect(textoGracia(base)).toBe("");
		const e = eventoDeVencimiento(base);
		expect(e.allDay).toBe(true);
		expect([e.start.getFullYear(), e.start.getMonth(), e.start.getDate()]).toEqual([2026, 11, 14]);
	});

	it("con gracia va al día hábil siguiente, en la franja de las primeras horas", () => {
		const r = { ...base, vencimientoConGracia: "2026-12-15", gracia: { horas: 2, hasta: "09:30" } };
		expect(textoGracia(r)).toBe("con las dos primeras horas, hasta el martes 15/12/2026 a las 9:30");
		const e = eventoDeVencimiento(r);
		expect(e.allDay).toBe(false);
		expect([e.start.getDate(), e.start.getHours(), e.start.getMinutes()]).toEqual([15, 7, 30]);
		expect([e.end.getDate(), e.end.getHours(), e.end.getMinutes()]).toEqual([15, 9, 30]);
		const t = textoVencimiento(r, "Traslado de la demandada");
		expect(t.anotacion).toContain(
			"Vence el lunes 14/12/2026 (con las dos primeras horas, hasta el martes 15/12/2026 a las 9:30): Traslado",
		);
		expect(t.detalle).toContain("Vence el 14/12/2026; con las dos primeras horas, hasta el martes 15/12/2026 a las 9:30.");
	});

	it("sin plantilla no inventa la hora: día de gracia entero", () => {
		const r = { ...base, vencimientoConGracia: "2026-12-15", gracia: null };
		expect(textoGracia(r)).toBe("con el plazo de gracia, hasta el martes 15/12/2026 (primeras horas de despacho)");
		const e = eventoDeVencimiento(r);
		expect(e.allDay).toBe(true);
		expect(e.start.getDate()).toBe(15);
	});

	it("provincia de Buenos Aires: cuatro primeras horas", () => {
		expect(textoGracia({ ...base, vencimientoConGracia: "2026-12-15", gracia: { horas: 4, hasta: "12:00" } })).toContain(
			"las cuatro primeras horas, hasta el martes 15/12/2026 a las 12:00",
		);
	});
});
