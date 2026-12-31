import { describe, expect, it } from "vitest";
import type { EtapaFila } from "api/anses";
import {
	aExportable,
	describirFiltros,
	etiquetasDisponibles,
	expedientesTexto,
	fechaCorta,
	filtrar,
	FILTROS_INICIALES,
	hayFiltros,
	organismosDisponibles,
	origenTexto,
	periodoCorto,
	recibosTexto,
	seguimientoTexto,
	senalSeguimiento,
	ultimaActividad,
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
	describe("etiquetas, último movimiento y orden", () => {
		const J = { id: "j", nombre: "Judicial", color: "#1565c0" };
		const C = { id: "c", nombre: "clave activa", color: "#c2185b" };
		const hoy = new Date(2026, 11, 30);
		const conDatos = [
			fila({
				folderId: "a",
				carpeta: "Álvarez",
				etiquetas: [J, C],
				ultimoMovimiento: "2026-12-01",
				ultimaNovedad: "2026-12-28T15:00:00.000Z",
			}),
			fila({ folderId: "b", carpeta: "Benítez", etiquetas: [C], ultimoMovimiento: "2026-12-29", ultimaNovedad: null }),
			fila({ folderId: "c", carpeta: "Castro", ultimoMovimiento: "2026-10-15", ultimaNovedad: null }),
			fila({ folderId: "d", carpeta: "Díaz", etiquetas: [], ultimoMovimiento: null, ultimaNovedad: null }),
		];
		const con = (f: Partial<typeof FILTROS_INICIALES>) => filtrar(conDatos, { ...FILTROS_INICIALES, ...f }, hoy).map((x) => x.folderId);

		it("por etiqueta: pasa la carpeta que tenga cualquiera de las elegidas", () => {
			expect(con({ etiquetas: ["j"] })).toEqual(["a"]);
			expect(con({ etiquetas: ["c"] })).toEqual(["a", "b"]);
			expect(con({ etiquetas: ["j", "c"] })).toEqual(["a", "b"]);
			expect(con({ etiquetas: ["otra"] })).toEqual([]);
		});
		it("el último movimiento es el del expediente o la novedad detectada, lo más reciente", () => {
			expect(ultimaActividad(conDatos[0])).toBe("2026-12-28");
			expect(ultimaActividad(conDatos[1])).toBe("2026-12-29");
			expect(ultimaActividad(conDatos[3])).toBe("");
			expect(aExportable(conDatos[0]).ultimoMovimiento).toBe("28/12/2026");
		});
		it("por período: deja afuera lo anterior y lo que nunca se movió", () => {
			expect(con({ movimiento: "7" })).toEqual(["a", "b"]);
			expect(con({ movimiento: "30" })).toEqual(["a", "b"]);
			expect(con({ movimiento: "90" })).toEqual(["a", "b", "c"]);
			expect(con({ movimiento: "7", etiquetas: ["j"] })).toEqual(["a"]);
		});
		it("ordenado por movimiento: lo más reciente arriba y sin movimiento al final", () => {
			expect(con({ orden: "movimiento", desc: true })).toEqual(["b", "a", "c", "d"]);
			// Ascendente: lo más antiguo arriba; sin movimiento, igual al final.
			expect(con({ orden: "movimiento", desc: false })).toEqual(["c", "a", "b", "d"]);
			expect(con({ orden: "nombre", desc: true })).toEqual(["d", "c", "b", "a"]);
			expect(con({})).toEqual(["a", "b", "c", "d"]);
		});
		it("por organismo, cuando haya más de uno", () => {
			const mixtas = [...conDatos, fila({ folderId: "e", carpeta: "Otro", organismo: "arca" })];
			expect(organismosDisponibles(mixtas)).toEqual(["anses", "arca"]);
			expect(filtrar(mixtas, { ...FILTROS_INICIALES, organismo: "arca" }, hoy).map((x) => x.folderId)).toEqual(["e"]);
			expect(organismosDisponibles(conDatos)).toEqual(["anses"]);
		});
		it("etiquetas disponibles: sin repetir, por nombre y con su cantidad", () => {
			expect(etiquetasDisponibles(conDatos)).toEqual([
				{ ...C, carpetas: 2 },
				{ ...J, carpetas: 1 },
			]);
		});
		it("el filtro se describe y se exporta con las etiquetas", () => {
			expect(hayFiltros({ ...FILTROS_INICIALES, orden: "movimiento" })).toBe(false);
			expect(hayFiltros({ ...FILTROS_INICIALES, etiquetas: ["j"] })).toBe(true);
			expect(hayFiltros({ ...FILTROS_INICIALES, movimiento: "30" })).toBe(true);
			expect(describirFiltros({ ...FILTROS_INICIALES, etiquetas: ["j", "c"], movimiento: "30" }, [J, C])).toBe(
				"Filtro: etiquetas «Judicial» o «clave activa», con movimiento en los últimos 30 días",
			);
			expect(aExportable(conDatos[0]).etiquetas).toBe("Judicial, clave activa");
			expect(aExportable(conDatos[3]).etiquetas).toBe("");
		});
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

describe("recibos: reajuste y retroactivo de sentencia", () => {
	const base = { ...FILTROS_INICIALES };
	const conReajuste = fila({ folderId: "r1", recibos: { reajuste: "2026-01", retroactivo: null } });
	const conRetro = fila({ folderId: "r2", recibos: { reajuste: "2022-03", retroactivo: "2022-03" } });
	const sinNada = fila({ folderId: "r3", recibos: { reajuste: null, retroactivo: null } });
	const viejas = fila({ folderId: "r4", recibos: undefined });
	const todas = [conReajuste, conRetro, sinNada, viejas];

	it("filtra por haber reajustado y por pago de retroactivo", () => {
		expect(
			filtrar(todas, { ...base, recibos: "reajuste" })
				.map((f) => f.folderId)
				.sort(),
		).toEqual(["r1", "r2"]);
		expect(filtrar(todas, { ...base, recibos: "retroactivo" }).map((f) => f.folderId)).toEqual(["r2"]);
		const conCambio = fila({ folderId: "r4", recibos: { reajuste: null, retroactivo: null, variacion: "2026-11" } });
		expect(filtrar([...todas, conCambio], { ...base, recibos: "variacion" }).map((f) => f.folderId)).toEqual(["r4"]);
		expect(recibosTexto(conCambio)).toBe("Cambio del haber fuera de la movilidad en 11/2026");
		expect(filtrar(todas, base)).toHaveLength(4);
		expect(hayFiltros({ ...base, recibos: "reajuste" })).toBe(true);
	});

	it("texto para exportar y descripción del filtro", () => {
		expect(recibosTexto(conRetro)).toBe("Haber reajustado desde 03/2022 · Retroactivo cobrado en 03/2022");
		expect(recibosTexto(sinNada)).toBe("");
		expect(recibosTexto(viejas)).toBe("");
		expect(aExportable(conReajuste).recibos).toBe("Haber reajustado desde 01/2026");
		expect(describirFiltros({ ...base, recibos: "retroactivo" })).toContain("con pago de retroactivo de sentencia");
		expect(periodoCorto("2026-01")).toBe("01/2026");
		expect(periodoCorto(null)).toBe("");
	});
});

describe("señal del seguimiento sobre el ícono del organismo", () => {
	const con = (seguimiento: EtapaFila["seguimiento"]) => senalSeguimiento(fila({ seguimiento }));
	const seg = (estado: string, motivo: string | null = null) =>
		({ estado, motivo, ultimaLectura: "2026-12-28T10:00:00.000Z" } as EtapaFila["seguimiento"]);

	it("tilde cuando se sigue; sin señal en la carga manual o desvinculada", () => {
		expect(con(seg("al_dia", "ok")).senal).toBe("ok");
		expect(con(seg("al_dia", "ok")).titulo).toBe("ANSES: seguimiento al día");
		expect(con(seg("al_dia", "ok")).detalle).toContain("Última lectura: 28/12/2026");
		expect(con(seg("leyendo")).senal).toBe("ok");
		expect(con(null).senal).toBe("ninguna");
		expect(con(seg("desvinculado")).senal).toBe("ninguna");
	});

	it("cruz cuando el estudio o el titular tienen que hacer algo, con qué hacer", () => {
		for (const m of ["clave_rechazada", "segundo_factor", "validar_contacto"]) expect(con(seg("atencion", m)).senal).toBe("error");
		expect(con(seg("atencion", "clave_rechazada")).detalle).toContain("Actualizá la Clave");
	});

	it("alerta en pausa o si la última lectura no se completó; reloj antes de la primera lectura", () => {
		for (const m of ["carpeta_archivada", "carpeta_en_papelera", "sin_carpeta", "sin_pack"])
			expect(con(seg("pausado", m)).senal).toBe("aviso");
		expect(con(seg("al_dia", "excede_pack")).senal).toBe("aviso");
		expect(con(seg("al_dia", "captcha_rechazado")).senal).toBe("aviso");
		expect(con(seg("al_dia", "captcha_rechazado")).detalle).toContain("Se reintenta sola");
		expect(con(seg("pendiente")).senal).toBe("esperando");
	});
});
