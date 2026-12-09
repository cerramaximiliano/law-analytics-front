import { describe, expect, it } from "vitest";
import { folderLimitWith, limitsWithLabel, storageLimitWith } from "./ExtraFoldersManager";

// Cada bloque suma causas y MB, también del segundo en adelante (9/12/2026: la pantalla solo mostraba las causas).
const status: any = {
	block: { folders: 250, storage: 100 },
	blocks: { purchased: 1, granted: 0, scheduled: null, counted: 1 },
	folders: { used: 400, plan: 500, extra: 250, limit: 750 },
	storage: { usedMB: 117.8, plan: 200, extra: 100, limit: 300 },
};

describe("límites con N bloques", () => {
	it("suma 100 MB por cada bloque, no solo el primero", () => {
		expect(storageLimitWith(status, 0)).toBe(200);
		expect(storageLimitWith(status, 1)).toBe(300);
		expect(storageLimitWith(status, 2)).toBe(400);
		expect(storageLimitWith(status, 5)).toBe(700);
		expect(folderLimitWith(status, 3)).toBe(1250);
	});
	it("cuenta los bloques regalados", () => {
		expect(storageLimitWith({ ...status, blocks: { ...status.blocks, granted: 2 } }, 1)).toBe(500);
	});
	it("etiqueta con causas y MB", () => {
		expect(limitsWithLabel(status, 2)).toBe(`${(1000).toLocaleString("es-AR")} causas · 400 MB`);
	});
});
