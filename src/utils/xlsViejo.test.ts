import { describe, expect, it } from "vitest";
import { esXlsViejo, leerXlsViejo } from "./xlsViejo";
import { ENCABEZADO_FICHA_LEX, emparejar, esFichaLex, fichasLexATabla, tieneEncabezado } from "./contactImport";

const u16 = (n: number) => [n & 255, n >> 8];
const reg = (id: number, datos: number[]) => [...u16(id), ...u16(datos.length), ...datos];
const texto = (s: string) => [...s].map((c) => (c === "ñ" ? 0xf1 : c.charCodeAt(0)));
const label2 = (fila: number, s: string) => reg(0x0004, [...u16(fila), 0, 0, 0, 0, 0, s.length, ...texto(s)]);
const hoja = (regs: number[][]) =>
	new Uint8Array([...reg(0x0409, [0, 0, 0x10, 0, 0, 0]), ...reg(0x0042, u16(1252)), ...regs.flat(), ...reg(0x000a, [])]).buffer;

const ficha = (base: number, datos: Record<number, string>) => Array.from({ length: 21 }, (_, i) => label2(base + i, datos[i] || ""));

describe("leerXlsViejo", () => {
	it("lee textos (con ñ) y números, y deja las filas vacías en su lugar", () => {
		const doble = Array.from(new Uint8Array(new Float64Array([12.5]).buffer));
		const m = leerXlsViejo(hoja([label2(0, "Muñoz"), label2(2, "x"), reg(0x0203, [...u16(3), ...u16(1), 0, 0, ...doble])]));
		expect(m).toEqual([["Muñoz"], [], ["x"], ["", "12.5"]]);
	});

	it("no confunde otros archivos con una hoja vieja", () => {
		expect(esXlsViejo(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]).buffer)).toBe(false);
		expect(() => leerXlsViejo(new Uint8Array([1, 2, 3, 4]).buffer)).toThrow();
	});
});

describe("fichas de Lex", () => {
	const crudo = leerXlsViejo(
		hoja([
			...ficha(0, {
				0: "PEREZ, JUAN CARLOS",
				4: "casado",
				5: "01/02/1950",
				6: "12.345.678",
				7: "ARGENTINA",
				10: "Calle Falsa 123",
				11: "Moreno - Buenos Aires",
				12: "1744",
				14: "11-5555-5555",
				15: "4444-4444",
				16: "juan@ejemplo.com",
				17: "CONYUGE: MARIA",
			}),
			...ficha(21, { 0: "GOMEZ, ANA", 6: "9876543", 10: "Otra 9", 11: "Tigre", 13: "Buenos Aires" }),
		]),
	);

	it("las reconoce y arma una fila por contacto con títulos", () => {
		expect(esFichaLex(crudo)).toBe(true);
		const tabla = fichasLexATabla(crudo);
		expect(tabla[0]).toEqual(ENCABEZADO_FICHA_LEX);
		expect(tabla[1]).toEqual([
			"PEREZ, JUAN CARLOS",
			"12345678",
			"casado",
			"ARGENTINA",
			"Calle Falsa 123",
			"Moreno",
			"Buenos Aires",
			"1744",
			"11-5555-5555 / 4444-4444",
			"juan@ejemplo.com",
			"01/02/1950",
			"CONYUGE: MARIA",
		]);
		expect(tabla[2].slice(0, 7)).toEqual(["GOMEZ, ANA", "9876543", "", "", "Otra 9", "Tigre", "Buenos Aires"]);
	});

	it("los títulos generados se emparejan solos con los campos del contacto", () => {
		const tabla = fichasLexATabla(crudo);
		expect(tieneEncabezado(tabla)).toBe(true);
		expect(emparejar(tabla[0])).toMatchObject({
			name: 0,
			document: 1,
			status: 2,
			nationality: 3,
			address: 4,
			city: 5,
			state: 6,
			zipCode: 7,
			phone: 8,
			email: 9,
			birthDate: 10,
			notes: 11,
		});
	});

	it("una tabla común de una sola columna no es una ficha", () => {
		expect(esFichaLex([["Nombre"], ["Ana"], ["Juan"]])).toBe(false);
		expect(esFichaLex([["a", "b"]])).toBe(false);
	});
});
