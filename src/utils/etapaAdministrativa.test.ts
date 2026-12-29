import { describe, expect, it } from "vitest";
import type { EtapaFila } from "api/anses";
import {
	FILTROS_INICIALES,
	aExportable,
	describirFiltros,
	expedientesTexto,
	fechaCorta,
	filtrar,
	hayFiltros,
	origenTexto,
	seguimientoTexto,
} from "./etapaAdministrativa";

const fila = (p: Partial<EtapaFila> = {}): EtapaFila => ({
	folderId: "f1",
	carpeta: "Pérez, Juan Carlos",
	archivada: false,
	organismo: "anses",
	origen: "automatico",
	seguimiento: { estado: "al_dia", motivo: null, ultimaLectura: "2026-12-20T13:00:00.000Z" },
	expedientes: { enCurso: 0, favorables: 0, desfavorables: 0, cerrados: 0 },
	resultado: "sin_expedientes",
	beneficios: 0,
	ultimoMovimiento: null,
	ultimaNovedad: null,
	...p,
});

describe("etapa administrativa: textos", () => {
	it("la fecha sin hora no corre el día", () => {
		expect(fechaCorta("2026-12-01")).toBe("1/12/2026");
		expect(fechaCorta(null)).toBe("");
		expect(fechaCorta("no es fecha")).toBe("");
	});
	it("origen y seguimiento", () => {
		expect(origenTexto(fila())).toBe("Seguimiento automático");
		expect(origenTexto(fila({ origen: "manual" }))).toBe("Carga manual");
		expect(seguimientoTexto(fila({ seguimiento: null }))).toBe("Sin seguimiento automático");
		expect(seguimientoTexto(fila({ seguimiento: { estado: "atencion", motivo: "clave_rechazada", ultimaLectura: null } }))).toMatch(
			/Clave rechazada/,
		);
		expect(seguimientoTexto(fila({ seguimiento: { estado: "desvinculado", motivo: null, ultimaLectura: null } }))).toMatch(/Desvinculado/);
		expect(seguimientoTexto(fila({ seguimiento: { estado: "pendiente", motivo: null, ultimaLectura: null } }))).toBe(
			"Esperando la primera lectura",
		);
	});
	it("expedientes en una línea, con singular y plural", () => {
		expect(expedientesTexto(fila({ expedientes: { enCurso: 1, favorables: 2, desfavorables: 1, cerrados: 0 } }))).toBe(
			"1 en curso · 2 favorables · 1 desfavorable",
		);
		expect(expedientesTexto(fila())).toBe("");
	});
});

describe("etapa administrativa: filtros", () => {
	const filas = [
		fila({
			folderId: "a",
			carpeta: "Pérez, Juan Carlos",
			expedientes: { enCurso: 1, favorables: 1, desfavorables: 0, cerrados: 0 },
			resultado: "en_curso",
		}),
		fila({
			folderId: "b",
			carpeta: "GÓMEZ MARÍA",
			origen: "manual",
			seguimiento: null,
			expedientes: { enCurso: 0, favorables: 0, desfavorables: 1, cerrados: 0 },
			resultado: "desfavorable",
		}),
		fila({ folderId: "c", carpeta: "Archivo viejo", archivada: true }),
		fila({
			folderId: "d",
			carpeta: "Ruiz",
			origen: "ambos",
			seguimiento: { estado: "atencion", motivo: "segundo_factor", ultimaLectura: null },
		}),
	];
	const ids = (f: Partial<typeof FILTROS_INICIALES>) => filtrar(filas, { ...FILTROS_INICIALES, ...f }).map((x) => x.folderId);

	it("por defecto oculta las archivadas", () => {
		expect(ids({})).toEqual(["a", "b", "d"]);
		expect(ids({ archivadas: true })).toEqual(["a", "b", "c", "d"]);
	});
	it("busca por nombre sin acentos, sin mayúsculas y por palabras sueltas", () => {
		expect(ids({ q: "perez juan" })).toEqual(["a"]);
		expect(ids({ q: "  MARIA gomez " })).toEqual(["b"]);
		expect(ids({ q: "nadie" })).toEqual([]);
	});
	it("por resultado mira los expedientes de la carpeta, no solo el resumen", () => {
		expect(ids({ resultado: "favorable" })).toEqual(["a"]);
		expect(ids({ resultado: "en_curso" })).toEqual(["a"]);
		expect(ids({ resultado: "desfavorable" })).toEqual(["b"]);
	});
	it("por seguimiento", () => {
		expect(ids({ seguimiento: "automatico" })).toEqual(["a", "d"]);
		expect(ids({ seguimiento: "manual" })).toEqual(["b", "d"]);
		expect(ids({ seguimiento: "revisar" })).toEqual(["d"]);
	});
	it("hayFiltros y su descripción", () => {
		expect(hayFiltros(FILTROS_INICIALES)).toBe(false);
		expect(hayFiltros({ ...FILTROS_INICIALES, q: " x " })).toBe(true);
		expect(describirFiltros(FILTROS_INICIALES)).toBe("Todas las carpetas");
		expect(describirFiltros({ ...FILTROS_INICIALES, q: "perez", resultado: "favorable" })).toBe(
			"Filtro: nombre «perez», con expedientes favorables",
		);
		expect(describirFiltros({ ...FILTROS_INICIALES, resultado: "en_curso" })).toBe("Filtro: con expedientes en curso");
	});
	it("fila para exportar", () => {
		expect(aExportable(filas[2]).carpeta).toBe("Archivo viejo (archivada)");
		expect(aExportable(filas[0])).toMatchObject({
			organismo: "ANSES",
			origen: "Seguimiento automático",
			resultado: "En curso",
			expedientes: "1 en curso · 1 favorable",
		});
	});
});

describe("etapa administrativa: enlace a la carpeta", () => {
	it("abre la carpeta en «Etapa previa»", async () => {
		const { enlaceEtapaPrevia, seccionInicial } = await import("pages/apps/folders/details/tabParams");
		expect(enlaceEtapaPrevia("abc")).toBe("/apps/folders/details/abc?seccion=etapa-previa");
		expect(seccionInicial("?seccion=etapa-previa&tab=actividad")).toBe(1);
		expect(seccionInicial("?tab=actividad")).toBe(0);
		expect(seccionInicial("")).toBe(0);
	});
	it("puede dejar abierto el formulario a cargar", async () => {
		const { agregarInicial, enlaceEtapaPrevia } = await import("pages/apps/folders/details/tabParams");
		expect(enlaceEtapaPrevia("abc", "manual")).toBe("/apps/folders/details/abc?seccion=etapa-previa&agregar=manual");
		expect(agregarInicial("?seccion=etapa-previa&agregar=manual")).toEqual({ mediacion: false, anses: false, manual: true });
		expect(agregarInicial("?seccion=etapa-previa&agregar=anses")).toEqual({ mediacion: false, anses: true, manual: false });
		// Sin la sección, o con un valor desconocido, no abre nada.
		expect(agregarInicial("?agregar=manual")).toEqual({ mediacion: false, anses: false, manual: false });
		expect(agregarInicial("?seccion=etapa-previa&agregar=otro")).toEqual({ mediacion: false, anses: false, manual: false });
	});
});
