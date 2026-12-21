// Al volver a «Mis carpetas» en un equipo, el listado que ya está en el store queda visible y la recarga va por
// detrás. Hasta el 21/12/2026 cada entrada encendía el loader y vaciaba la tabla hasta recibir todo el listado
// (aviso de un estudio con 440 carpetas: «me está tardando en abrir mis carpetas»).
import { beforeEach, describe, expect, it, vi } from "vitest";

import folderReducer, { getFoldersByGroupId, tieneListadoDeEquipo } from "./folder";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("axios", () => {
	class AxiosError extends Error {}
	return {
		default: { get, post: vi.fn(), put: vi.fn(), delete: vi.fn(), isAxiosError: () => false },
		AxiosError,
		isAxiosError: () => false,
	};
});
vi.mock("./userStats", () => ({ incrementUserStat: vi.fn(), updateUserStorage: vi.fn(), fetchUserStats: vi.fn() }));

const tipos = (dispatch: ReturnType<typeof vi.fn>) => dispatch.mock.calls.map((c) => c[0].type);

describe("listado de carpetas del equipo: no se vacía al volver", () => {
	beforeEach(() => {
		get.mockReset();
		get.mockResolvedValue({ data: { success: true, folders: [{ _id: "f1" }] } });
	});

	it("primera carga: enciende el loader", async () => {
		const dispatch = vi.fn();
		await getFoldersByGroupId("g1")(dispatch as any, () => ({ folder: { folders: [], lastFetchedGroupId: undefined } }));
		expect(tipos(dispatch)).toEqual(["SET_FOLDER_LOADING", "GET_FOLDERS_BY_GROUP"]);
	});

	it("con el listado de ese equipo en memoria: recarga sin loader y guarda de qué equipo es", async () => {
		const dispatch = vi.fn();
		await getFoldersByGroupId("g1")(dispatch as any, () => ({ folder: { folders: [{ _id: "f0" }], lastFetchedGroupId: "g1" } }));
		expect(get).toHaveBeenCalledTimes(1);
		expect(tipos(dispatch)).toEqual(["GET_FOLDERS_BY_GROUP"]);
		expect(dispatch.mock.calls[0][0].groupId).toBe("g1");
	});

	it("con el listado de OTRO equipo en memoria: enciende el loader", async () => {
		const dispatch = vi.fn();
		await getFoldersByGroupId("g2")(dispatch as any, () => ({ folder: { folders: [{ _id: "f0" }], lastFetchedGroupId: "g1" } }));
		expect(tipos(dispatch)[0]).toBe("SET_FOLDER_LOADING");
	});

	it("el botón «Actualizar» fuerza el loader aunque haya listado", async () => {
		const dispatch = vi.fn();
		await getFoldersByGroupId("g1", { conLoader: true })(dispatch as any, () => ({
			folder: { folders: [{ _id: "f0" }], lastFetchedGroupId: "g1" },
		}));
		expect(tipos(dispatch)[0]).toBe("SET_FOLDER_LOADING");
	});

	it("el reducer recuerda el equipo, y lo olvida al cargar el listado personal o al cerrar sesión", () => {
		const base = folderReducer(undefined, { type: "@@init" });
		const deEquipo = folderReducer(base, { type: "GET_FOLDERS_BY_GROUP", payload: [{ _id: "f1" }], groupId: "g1" });
		expect(deEquipo.lastFetchedGroupId).toBe("g1");
		expect(tieneListadoDeEquipo(deEquipo, "g1")).toBe(true);
		expect(tieneListadoDeEquipo(deEquipo, "g2")).toBe(false);
		const personal = folderReducer(deEquipo, { type: "GET_FOLDERS_BY_USER", payload: [{ _id: "p1" }], userId: "u1" });
		expect(tieneListadoDeEquipo(personal, "g1")).toBe(false);
		expect(tieneListadoDeEquipo(folderReducer(deEquipo, { type: "RESET_FOLDERS_STATE" }), "g1")).toBe(false);
	});

	it("un equipo sin carpetas no cuenta como listado en memoria", () => {
		expect(tieneListadoDeEquipo({ folders: [], lastFetchedGroupId: "g1" }, "g1")).toBe(false);
		expect(tieneListadoDeEquipo(undefined, "g1")).toBe(false);
	});
});
