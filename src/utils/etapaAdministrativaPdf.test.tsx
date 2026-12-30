/** Listado de la etapa administrativa en PDF: armado real del documento con muchas filas. Datos inventados. */
import React from "react";
import { describe, expect, it } from "vitest";
import { pdf } from "@react-pdf/renderer";
import { EtapaAdministrativaPDF } from "./etapaAdministrativaPdf";
import type { FilaExportable } from "./etapaAdministrativa";

const fila = (i: number): FilaExportable => ({
	carpeta: `Apellido ${i}, Nombre Largo De Prueba c/ ANSES s/ Reajustes varios`,
	etiquetas: i % 4 ? "" : "Judicial, Clave activa",
	organismo: "ANSES",
	origen: i % 3 ? "Seguimiento automático" : "Carga manual",
	seguimiento: i % 5 ? "Al día" : "Clave rechazada: hay que actualizarla",
	ultimaLectura: "24/12/2026",
	resultado: "En curso",
	expedientes: "1 en curso · 2 favorables · 1 desfavorable",
	beneficios: "15-0-1234567-0",
	recibos: i % 6 ? "" : "Haber reajustado desde 01/2026",
	ultimoMovimiento: "1/12/2026",
});

describe("PDF de la etapa administrativa", () => {
	it("se arma con cientos de filas y con ninguna", async () => {
		const meta = { filtro: "Todas las carpetas", equipo: "Estudio de prueba", emitido: "29/12/2026 10:00" };
		const grande = await pdf(<EtapaAdministrativaPDF filas={Array.from({ length: 400 }, (_, i) => fila(i))} meta={meta} />).toBlob();
		expect(grande.size).toBeGreaterThan(20000);
		const vacio = await pdf(<EtapaAdministrativaPDF filas={[]} meta={{ ...meta, equipo: null }} />).toBlob();
		expect(vacio.size).toBeGreaterThan(500);
	}, 60000);
});
