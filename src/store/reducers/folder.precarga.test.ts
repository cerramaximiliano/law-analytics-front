// Pedido temprano del listado de equipo: sale al arrancar la app y el thunk lo recoge en vez de pedir de nuevo.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CAMPOS_LISTADO_EQUIPO, getFoldersByGroupId, precargarListadoDeEquipo } from "./folder";
import { PRECARGA_VIGENCIA_MS, iniciarPrecargaListado, tomarPrecargaListado } from "./folderPrecarga";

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

const G1 = "a".repeat(24);
const G2 = "b".repeat(24);
const respuesta = (cuerpo: unknown, ok = true) => Promise.resolve({ ok, json: () => Promise.resolve(cuerpo) });
const guardado = (v: string | null) => vi.mocked(localStorage.getItem).mockImplementation((k) => (k === "activeTeamId" ? v : null));
const estadoVacio = () => ({ folder: { folders: [], lastFetchedGroupId: undefined } });

describe("precarga del listado de equipo", () => {
	const fetchMock = vi.fn();

	beforeEach(() => {
		get.mockReset();
		get.mockResolvedValue({ data: { success: true, folders: [{ _id: "deAxios" }] } });
		fetchMock.mockReset();
		vi.stubGlobal("fetch", fetchMock);
		tomarPrecargaListado("limpiar");
	});
	afterEach(() => vi.unstubAllGlobals());

	it("en «Mis carpetas» con equipo guardado: pide el listado con la sesión y los mismos campos", () => {
		fetchMock.mockReturnValue(respuesta({ success: true, folders: [] }));
		guardado(G1);
		expect(precargarListadoDeEquipo("/apps/folders/list")).toBe(true);
		const [url, opciones] = fetchMock.mock.calls[0];
		expect(url).toContain(`/api/folders/group/${G1}?fields=`);
		expect(decodeURIComponent(url.split("fields=")[1])).toBe(CAMPOS_LISTADO_EQUIPO);
		expect(opciones.credentials).toBe("include");
	});

	it("no pide nada en otra pantalla, sin equipo guardado o con un id que no es válido", () => {
		guardado(G1);
		expect(precargarListadoDeEquipo("/dashboard/default")).toBe(false);
		guardado(null);
		expect(precargarListadoDeEquipo("/apps/folders/list")).toBe(false);
		guardado("../otra-cosa");
		expect(precargarListadoDeEquipo("/apps/folders/list")).toBe(false);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("el thunk usa la precarga y no vuelve a pedir", async () => {
		fetchMock.mockReturnValue(respuesta({ success: true, folders: [{ _id: "dePrecarga" }] }));
		iniciarPrecargaListado(G1, "http://x/api");
		const dispatch = vi.fn();
		const r = await getFoldersByGroupId(G1)(dispatch as any, estadoVacio);
		expect(get).not.toHaveBeenCalled();
		expect(r.folders).toEqual([{ _id: "dePrecarga" }]);
		expect(dispatch.mock.calls.map((c) => c[0].type)).toEqual(["SET_FOLDER_LOADING", "GET_FOLDERS_BY_GROUP"]);
	});

	it("la precarga se usa una sola vez: la recarga siguiente pide al servidor", async () => {
		fetchMock.mockReturnValue(respuesta({ success: true, folders: [{ _id: "dePrecarga" }] }));
		iniciarPrecargaListado(G1, "http://x/api");
		await getFoldersByGroupId(G1)(vi.fn() as any, estadoVacio);
		const r = await getFoldersByGroupId(G1)(vi.fn() as any, estadoVacio);
		expect(get).toHaveBeenCalledTimes(1);
		expect(r.folders).toEqual([{ _id: "deAxios" }]);
	});

	it.each([
		["la sesión venció (401)", () => respuesta({ success: false }, false)],
		["falló la red", () => Promise.reject(new Error("red"))],
		["la respuesta no trae listado", () => respuesta({ success: true })],
	])("si %s, el thunk pide el listado como siempre", async (_caso, fallo) => {
		fetchMock.mockReturnValue(fallo());
		iniciarPrecargaListado(G1, "http://x/api");
		const r = await getFoldersByGroupId(G1)(vi.fn() as any, estadoVacio);
		expect(get).toHaveBeenCalledTimes(1);
		expect(r.folders).toEqual([{ _id: "deAxios" }]);
	});

	it("no se usa la precarga de otro equipo ni una vencida", async () => {
		fetchMock.mockReturnValue(respuesta({ success: true, folders: [{ _id: "dePrecarga" }] }));
		iniciarPrecargaListado(G1, "http://x/api");
		expect(tomarPrecargaListado(G2)).toBeNull();
		iniciarPrecargaListado(G1, "http://x/api", 1_000);
		expect(tomarPrecargaListado(G1, 1_000 + PRECARGA_VIGENCIA_MS + 1)).toBeNull();
		iniciarPrecargaListado(G1, "http://x/api", 1_000);
		expect(tomarPrecargaListado(G1, 1_000 + PRECARGA_VIGENCIA_MS)).not.toBeNull();
	});
});
