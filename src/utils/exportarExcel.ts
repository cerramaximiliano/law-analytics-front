// Exportación a Excel (.xlsx) de los listados (16/12/2026, pedido de Estudio FS Abogados).
// El CSV con comas se abre en una sola columna en un Excel configurado en español (espera punto y coma); un .xlsx de
// verdad se abre bien en cualquier configuración. El archivo se arma en el navegador: un libro de una hoja, con la
// fila de títulos en negrita y fija, fechas como fechas (dd/mm/aaaa) y números como números. Sin dependencia nueva:
// el zip lo hace fflate, que ya viene con read-excel-file (el lector de la importación de contactos).
import { zipSync, strToU8 } from "fflate";

export type ValorCelda = string | number | Date | boolean | null | undefined;

export interface ColumnaExcel<T> {
	titulo: string;
	valor: (fila: T) => ValorCelda;
	/** Ancho en caracteres; si falta, se calcula del contenido (entre 8 y 60). */
	ancho?: number;
}

const escapar = (s: string) =>
	s
		// Caracteres de control que XML no admite (salvo tab, salto de línea y retorno).
		// eslint-disable-next-line no-control-regex
		.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");

/** «A», «B», …, «Z», «AA»… */
export const letraColumna = (i: number): string => {
	let s = "";
	let n = i + 1;
	while (n > 0) {
		const r = (n - 1) % 26;
		s = String.fromCharCode(65 + r) + s;
		n = Math.floor((n - 1) / 26);
	}
	return s;
};

/** Número de serie de Excel para una fecha, con la fecha y hora locales (no UTC). */
export const serieExcel = (d: Date): number => {
	const local = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
	return local / 86400000 + 25569;
};

const tieneHora = (d: Date) => d.getHours() !== 0 || d.getMinutes() !== 0 || d.getSeconds() !== 0;

// Estilos: 0 normal, 1 títulos en negrita, 2 fecha, 3 fecha y hora, 4 texto con ajuste de línea.
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy hh:mm"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF8"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="5">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

const celda = (ref: string, v: ValorCelda, esTitulo = false): string => {
	if (v === null || v === undefined || v === "") return "";
	if (v instanceof Date) {
		if (isNaN(v.getTime())) return "";
		return `<c r="${ref}" s="${tieneHora(v) ? 3 : 2}"><v>${serieExcel(v)}</v></c>`;
	}
	if (typeof v === "number") return Number.isFinite(v) ? `<c r="${ref}"><v>${v}</v></c>` : "";
	if (typeof v === "boolean") return `<c r="${ref}" t="inlineStr"><is><t>${v ? "Sí" : "No"}</t></is></c>`;
	const texto = String(v);
	const estilo = esTitulo ? ' s="1"' : texto.includes("\n") ? ' s="4"' : "";
	return `<c r="${ref}"${estilo} t="inlineStr"><is><t xml:space="preserve">${escapar(texto)}</t></is></c>`;
};

const largoVisible = (v: ValorCelda): number => {
	if (v === null || v === undefined) return 0;
	if (v instanceof Date) return tieneHora(v) ? 16 : 10;
	return Math.max(
		...String(v)
			.split("\n")
			.map((l) => l.length),
	);
};

/** Arma el .xlsx en memoria. Exportada para las pruebas. */
export function construirXlsx<T>(filas: T[], columnas: ColumnaExcel<T>[], nombreHoja = "Hoja1"): Uint8Array {
	const valores = filas.map((f) => columnas.map((c) => c.valor(f)));
	const anchos = columnas.map((c, i) => {
		if (c.ancho) return c.ancho;
		const muestra = valores.slice(0, 500).reduce((m, fila) => Math.max(m, largoVisible(fila[i])), c.titulo.length);
		return Math.min(60, Math.max(8, muestra + 2));
	});
	const ultima = letraColumna(Math.max(0, columnas.length - 1));
	const filasXml = [
		`<row r="1">${columnas.map((c, i) => celda(`${letraColumna(i)}1`, c.titulo, true)).join("")}</row>`,
		...valores.map((fila, r) => `<row r="${r + 2}">${fila.map((v, i) => celda(`${letraColumna(i)}${r + 2}`, v)).join("")}</row>`),
	].join("");
	const hoja = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<dimension ref="A1:${ultima}${valores.length + 1}"/>
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>
<sheetData>${filasXml}</sheetData>
${columnas.length ? `<autoFilter ref="A1:${ultima}${valores.length + 1}"/>` : ""}
</worksheet>`;
	// Excel limita el nombre de la hoja a 31 caracteres y prohíbe : \ / ? * [ ].
	const hojaNombre = escapar(nombreHoja.replace(/[:\\/?*[\]]/g, " ").slice(0, 31) || "Hoja1");
	const archivos: Record<string, Uint8Array> = {
		"[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`),
		"_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`),
		"xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${hojaNombre}" sheetId="1" r:id="rId1"/></sheets>
${
	columnas.length
		? `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${hojaNombre.replace(
				/'/g,
				"''",
		  )}'!$A$1:$${ultima}$${valores.length + 1}</definedName></definedNames>`
		: ""
}
</workbook>`),
		"xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`),
		"xl/styles.xml": strToU8(STYLES),
		"xl/worksheets/sheet1.xml": strToU8(hoja),
	};
	return zipSync(archivos, { level: 6 });
}

export const MIME_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Arma el .xlsx y lo descarga. `nombreArchivo` sin extensión o con «.xlsx». */
export function exportarExcel<T>(filas: T[], columnas: ColumnaExcel<T>[], nombreArchivo: string, nombreHoja?: string): void {
	const bytes = construirXlsx(filas, columnas, nombreHoja);
	const blob = new Blob([bytes], { type: MIME_XLSX });
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = nombreArchivo.endsWith(".xlsx") ? nombreArchivo : `${nombreArchivo}.xlsx`;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Texto de fecha «dd/mm/aaaa» o ISO a Date (para que Excel la trate como fecha). */
export const aFecha = (v: unknown): Date | null => {
	if (!v) return null;
	if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
	const s = String(v);
	const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s);
	if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
	// «2026-12-16» sin hora es fecha local, no medianoche UTC.
	const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
	if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
	const d = new Date(s);
	return isNaN(d.getTime()) ? null : d;
};

/** Solo el día (sin hora), en hora local: para vencimientos guardados como fecha y hora. */
export const aDia = (v: unknown): Date | null => {
	const d = aFecha(v);
	return d ? new Date(d.getFullYear(), d.getMonth(), d.getDate()) : null;
};
