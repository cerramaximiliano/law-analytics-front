import { describe, expect, it } from "vitest";
import {
	armarFilas,
	decodificar,
	detectarSeparador,
	emparejar,
	leerDelimitado,
	limpiarMatriz,
	nombresDeColumnas,
	tieneEncabezado,
	origenDeContacto,
	categoriaOrigen,
	nombreParaLista,
	contarPorOrigen,
} from "./contactImport";

describe("leerDelimitado", () => {
	it("detecta el separador y respeta comillas, comillas escapadas y saltos dentro de la celda", () => {
		const texto = 'Nombre;Domicilio;Nota\r\n"Gómez, María";"Av. ""Siempre"" Viva 123";"línea 1\nlínea 2"\r\n\r\nLuis;;\r\n';
		expect(detectarSeparador(texto)).toBe(";");
		expect(leerDelimitado(texto)).toEqual([
			["Nombre", "Domicilio", "Nota"],
			["Gómez, María", 'Av. "Siempre" Viva 123', "línea 1 línea 2"],
			["Luis", "", ""],
		]);
	});
	it("coma y tabulación", () => {
		expect(leerDelimitado("a,b\n1,2")).toEqual([
			["a", "b"],
			["1", "2"],
		]);
		expect(detectarSeparador("Nombre\tApellido, segundo\tDNI")).toBe("\t");
	});
	it("una coma dentro de comillas no cuenta para elegir el separador", () => {
		expect(detectarSeparador('"Gómez, María, Elena";27;x')).toBe(";");
	});
});

describe("decodificar", () => {
	it("UTF-8 con BOM y Windows-1252", () => {
		const utf = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode("Gómez")]).buffer;
		expect(decodificar(utf)).toBe("Gómez");
		const latin = new Uint8Array([0x47, 0xf3, 0x6d, 0x65, 0x7a, 0x20, 0xd1]).buffer; // «Gómez Ñ» en 1252
		expect(decodificar(latin)).toBe("Gómez Ñ");
	});
});

describe("emparejar", () => {
	it("reconoce los títulos habituales, con o sin acentos y signos", () => {
		const m = emparejar([
			"Apellido y Nombre",
			"C.U.I.T.",
			"Nro. Documento",
			"E-mail",
			"Teléfono particular",
			"Domicilio",
			"Localidad",
			"Pcia.",
			"Observaciones",
		]);
		expect(m).toEqual({ name: 0, cuit: 1, document: 2, email: 3, phone: 4, address: 5, city: 6, state: 7, notes: 8 });
	});
	it("nombre y apellido en columnas separadas; cada columna se usa una vez", () => {
		expect(emparejar(["Apellido", "Nombre", "Celular", "Teléfono"])).toEqual({ lastName: 0, name: 1, phone: 2 });
	});
	it("sin títulos conocidos no propone nada", () => {
		expect(emparejar(["Columna 1", "Columna 2"])).toEqual({});
	});
});

describe("armarFilas y encabezado", () => {
	const filas = [
		["Nombre", "CUIT", "Mail"],
		["Ana Ruiz", "20-12345678-6", ""],
	];
	it("detecta la fila de títulos", () => {
		expect(tieneEncabezado(filas)).toBe(true);
		expect(tieneEncabezado([["Ana Ruiz", "20-12345678-6"]])).toBe(false);
	});
	it("arma los objetos y omite las celdas vacías", () => {
		expect(armarFilas(filas.slice(1), emparejar(filas[0]))).toEqual([{ name: "Ana Ruiz", cuit: "20-12345678-6" }]);
	});
	it("nombres de columna con y sin títulos", () => {
		expect(nombresDeColumnas(filas, true)).toEqual(["Nombre", "CUIT", "Mail"]);
		expect(nombresDeColumnas(filas.slice(1), false)).toEqual(["Columna 1", "Columna 2", "Columna 3"]);
	});
	it("limpiarMatriz pasa números y fechas a texto y saca filas vacías", () => {
		expect(
			limpiarMatriz([
				[20123456786, null, new Date("2026-01-05T00:00:00Z")],
				[null, "", undefined as unknown as string],
			]),
		).toEqual([["20123456786", "", "2026-01-05"]]);
	});
});

describe("origenDeContacto", () => {
	it("describe de dónde y cuándo se importó; nada si se cargó a mano", () => {
		expect(origenDeContacto({ importSource: "archivo", importInfo: { origen: "lex-doctor", fecha: "2026-12-16T15:00:00.000Z" } })).toBe(
			"Importado de Lex Doctor el 16/12/2026",
		);
		expect(origenDeContacto({ importSource: "archivo" })).toBe("Importado de un archivo");
		expect(origenDeContacto({ importSource: "manual" })).toBeNull();
		expect(origenDeContacto({ importSource: "interviniente" })).toBe("Tomado del expediente");
	});

	it("agrupa por origen: a mano, del expediente o de un archivo", () => {
		expect(categoriaOrigen({ importSource: "interviniente" })).toBe("expediente");
		expect(categoriaOrigen({ importSource: "archivo" })).toBe("archivo");
		expect(categoriaOrigen({ importSource: "manual" })).toBe("manual");
		expect(categoriaOrigen({})).toBe("manual");
		expect(contarPorOrigen([{ importSource: "interviniente" }, {}, { importSource: "archivo" }, { importSource: "manual" }])).toEqual({
			manual: 2,
			expediente: 1,
			archivo: 1,
		});
	});
});

describe("nombreParaLista", () => {
	it("pone el apellido primero", () => {
		expect(nombreParaLista({ name: "RAMON", lastName: "ABARCA" })).toBe("ABARCA, RAMON");
	});
	it("deja tal cual los contactos del expediente (guion en el apellido)", () => {
		expect(nombreParaLista({ name: "AGOSTO ONILDO LUIS", lastName: "-" })).toBe("AGOSTO ONILDO LUIS");
	});
	it("sin apellido o sin nombre", () => {
		expect(nombreParaLista({ name: "ACME SA", lastName: "" })).toBe("ACME SA");
		expect(nombreParaLista({ name: "", lastName: "PEREZ" })).toBe("PEREZ");
	});
});
