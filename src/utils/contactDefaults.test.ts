import { describe, expect, it } from "vitest";
import { contactFolderIds, contactLastNameOrDefault, contactRoleOrDefault } from "./contactDefaults";

describe("carga libre de contactos", () => {
	it("sin categoría elegida guarda «Sin categoría»", () => {
		expect(contactRoleOrDefault("")).toBe("Sin categoría");
		expect(contactRoleOrDefault(undefined)).toBe("Sin categoría");
		expect(contactRoleOrDefault([])).toBe("Sin categoría");
		expect(contactRoleOrDefault(" Cliente ")).toBe("Cliente");
		expect(contactRoleOrDefault(["Actor", ""])).toEqual(["Actor"]);
	});

	it("sin apellido guarda el guion que el servidor acepta", () => {
		expect(contactLastNameOrDefault("", false)).toBe("-");
		expect(contactLastNameOrDefault(" Pérez ", false)).toBe("Pérez");
		expect(contactLastNameOrDefault("Pérez", true)).toBe("-");
	});

	it("une la carpeta de origen con las elegidas, sin repetir", () => {
		expect(contactFolderIds("a", ["b", "a"])).toEqual(["a", "b"]);
		expect(contactFolderIds(undefined, undefined)).toEqual([]);
		expect(contactFolderIds(undefined, ["c"])).toEqual(["c"]);
	});
});
