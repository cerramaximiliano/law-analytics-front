import { describe, expect, it } from "vitest";
import { cleanContactPhone, formatContactMobile, formatContactPhone, normalizeArgentinePhone } from "./contactPhone";

describe("teléfonos de contactos", () => {
	it("011 y 11 dan el mismo número de Buenos Aires", () => {
		expect(formatContactPhone("01143215555")).toBe("(11) 4321-5555");
		expect(formatContactPhone("1143215555")).toBe("(11) 4321-5555");
		expect(formatContactPhone("011 4321-5555")).toBe("(11) 4321-5555");
	});

	it("no corta un número que tiene 15 en el medio", () => {
		expect(cleanContactPhone("011 4315-5555")).toBe("1143155555");
		expect(cleanContactPhone("11 1555 1234")).toBe("1115551234");
	});

	it("quita el 15 solo cuando sobra", () => {
		expect(normalizeArgentinePhone("011 15 5555-4444")).toBe("1155554444");
		expect(normalizeArgentinePhone("0351 15 422-3344")).toBe("3514223344");
		expect(normalizeArgentinePhone("+54 9 11 5555-4444")).toBe("1155554444");
	});

	it("códigos de área de 3 y 4 dígitos", () => {
		expect(formatContactPhone("03514223344")).toBe("(351) 422-3344");
		expect(formatContactPhone("02323 421234")).toBe("(2323) 42-1234");
	});

	it("sin código de área no inventa uno", () => {
		expect(formatContactPhone("4321-5555")).toBe("4321-5555");
		expect(formatContactPhone("43215555")).toBe("4321-5555");
	});

	it("respeta el texto libre (varios números, internos)", () => {
		expect(formatContactPhone("4231-0000 // 4231-1111")).toBe("4231-0000 // 4231-1111");
		expect(cleanContactPhone("4231-0000 // 4231-1111")).toBe("4231-0000 // 4231-1111");
		expect(cleanContactPhone("4321-5555 int. 12")).toBe("4321-5555 int. 12");
	});

	it("vacío queda vacío", () => {
		expect(cleanContactPhone("")).toBe("");
		expect(formatContactPhone(undefined)).toBe("");
	});

	it("arma el celular con sus dos campos", () => {
		expect(formatContactMobile("11", "55554444")).toBe("(11) 5555-4444");
		expect(formatContactMobile("", "55554444")).toBe("5555-4444");
		expect(formatContactMobile("11", "")).toBe("");
	});
});
