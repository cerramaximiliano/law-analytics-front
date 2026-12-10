import { describe, expect, it } from "vitest";
import { tieneSinVer, vistoDesde } from "./folderVisto";

const NOW = new Date("2026-12-10T15:00:00Z").getTime();

describe("vistoDesde", () => {
	it("abierta después del último movimiento reciente: vista", () => {
		const d = vistoDesde({ lastMovementDate: "2026-12-09T00:00:00Z", lastViewedAt: "2026-12-10T12:00:00Z", unseenCount: 0 }, NOW);
		expect(d?.toISOString()).toBe("2026-12-10T12:00:00.000Z");
	});
	it("con movimientos sin ver no figura como vista", () => {
		expect(vistoDesde({ lastMovementDate: "2026-12-09T00:00:00Z", lastViewedAt: "2026-12-09T08:00:00Z", unseenCount: 2 }, NOW)).toBeNull();
		expect(
			vistoDesde({ lastMovementDate: "2026-12-09T00:00:00Z", lastViewedAt: "2026-12-09T08:00:00Z", unseenOcultos: 1 }, NOW),
		).toBeNull();
	});
	it("abierta antes del último movimiento: no vista", () => {
		expect(vistoDesde({ lastMovementDate: "2026-12-09T00:00:00Z", lastViewedAt: "2026-12-05T10:00:00Z" }, NOW)).toBeNull();
	});
	it("nunca abierta o sin movimientos: no vista", () => {
		expect(vistoDesde({ lastMovementDate: "2026-12-09T00:00:00Z" }, NOW)).toBeNull();
		expect(vistoDesde({ lastViewedAt: "2026-12-10T12:00:00Z" }, NOW)).toBeNull();
		expect(vistoDesde(null, NOW)).toBeNull();
	});
	it("movimiento de más de 7 días: sin marca", () => {
		expect(vistoDesde({ lastMovementDate: "2026-11-20T00:00:00Z", lastViewedAt: "2026-12-10T12:00:00Z" }, NOW)).toBeNull();
	});
});

describe("tieneSinVer", () => {
	it("cuenta visibles y ocultos", () => {
		expect(tieneSinVer({ unseenCount: 1 })).toBe(true);
		expect(tieneSinVer({ unseenOcultos: 3 })).toBe(true);
		expect(tieneSinVer({ unseenCount: 0 })).toBe(false);
		expect(tieneSinVer(undefined)).toBe(false);
	});
});
