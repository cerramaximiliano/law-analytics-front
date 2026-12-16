import { describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { readSheet } from "read-excel-file/node";
import { aDia, aFecha, construirXlsx, letraColumna, serieExcel } from "./exportarExcel";

type Fila = { nombre: string; fecha: Date | null; monto: number | null; nota?: string };

const columnas = [
	{ titulo: "Nombre", valor: (f: Fila) => f.nombre },
	{ titulo: "Fecha", valor: (f: Fila) => f.fecha },
	{ titulo: "Monto", valor: (f: Fila) => f.monto },
	{ titulo: "Nota", valor: (f: Fila) => f.nota },
];

describe("exportarExcel", () => {
	it("letras de columna", () => {
		expect([0, 25, 26, 27, 51, 52, 701, 702].map(letraColumna)).toEqual(["A", "Z", "AA", "AB", "AZ", "BA", "ZZ", "AAA"]);
	});

	it("serie de Excel de una fecha local", () => {
		expect(serieExcel(new Date(2026, 11, 16))).toBe(46372);
		expect(serieExcel(new Date(2026, 11, 16, 12, 0))).toBe(46372.5);
	});

	it("se lee de vuelta con el mismo lector que la importación", async () => {
		const bytes = construirXlsx<Fila>(
			[
				{ nombre: 'Pérez, Ana <&> "Ñ"', fecha: new Date(2026, 11, 16), monto: 1234.5, nota: "línea 1\nlínea 2" },
				{ nombre: "Sin datos", fecha: null, monto: null },
			],
			columnas,
			"Contactos",
		);
		const filas = await readSheet(Buffer.from(bytes));
		expect(filas[0]).toEqual(["Nombre", "Fecha", "Monto", "Nota"]);
		expect(filas[1][0]).toBe('Pérez, Ana <&> "Ñ"');
		expect(filas[1][1]).toBeInstanceOf(Date);
		expect(filas[1][2]).toBe(1234.5);
		expect(filas[1][3]).toBe("línea 1\nlínea 2");
		expect(filas[2][0]).toBe("Sin datos");
		expect(filas[2][1]).toBeNull();
	});

	it("títulos en negrita, fila fija, autofiltro y nombre de hoja saneado", () => {
		const zip = unzipSync(construirXlsx<Fila>([{ nombre: "a", fecha: null, monto: 1 }], columnas, "Tareas: 2026/12 [x]"));
		const hoja = strFromU8(zip["xl/worksheets/sheet1.xml"]);
		expect(hoja).toContain('<c r="A1" s="1" t="inlineStr">');
		expect(hoja).toContain('state="frozen"');
		expect(hoja).toContain('<autoFilter ref="A1:D2"/>');
		expect(strFromU8(zip["xl/workbook.xml"])).toContain('name="Tareas  2026 12  x "');
	});

	it("sin filas igual arma un archivo válido con los títulos", async () => {
		const filas = await readSheet(Buffer.from(construirXlsx<Fila>([], columnas)));
		expect(filas).toEqual([["Nombre", "Fecha", "Monto", "Nota"]]);
	});

	it("aFecha entiende dd/mm/aaaa, ISO y fechas inválidas", () => {
		expect(aFecha("16/12/2026")?.getDate()).toBe(16);
		expect(aFecha("2026-12-16")?.getDate()).toBe(16);
		expect(aFecha("2026-12-16T15:00:00.000Z")).toBeInstanceOf(Date);
		expect(aFecha("cualquier cosa")).toBeNull();
		expect(aFecha(null)).toBeNull();
		const dia = aDia(new Date(2026, 9, 31, 10, 0));
		expect([dia?.getDate(), dia?.getHours()]).toEqual([31, 0]);
	});
});
