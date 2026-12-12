/**
 * Lectura de un archivo de contactos (Excel o texto delimitado) para importarlo (12/12/2026, pedido de Estudio FS
 * Abogados). Todo corre en el navegador: el archivo no se sube, se mandan al servidor las filas ya emparejadas.
 * Funciones puras, testeadas en contactImport.test.ts.
 */

export type CampoContacto =
	| "name"
	| "lastName"
	| "cuit"
	| "document"
	| "email"
	| "phone"
	| "address"
	| "city"
	| "state"
	| "zipCode"
	| "nationality"
	| "company"
	| "activity"
	| "role"
	| "type";

export const CAMPOS: { campo: CampoContacto; label: string; ayuda?: string }[] = [
	{ campo: "name", label: "Nombre", ayuda: "Obligatorio. Si el archivo trae «Apellido, Nombre» en una sola columna, elegila acá." },
	{ campo: "lastName", label: "Apellido" },
	{ campo: "cuit", label: "CUIT / CUIL" },
	{ campo: "document", label: "DNI" },
	{ campo: "email", label: "Email" },
	{ campo: "phone", label: "Teléfono" },
	{ campo: "address", label: "Domicilio" },
	{ campo: "city", label: "Localidad" },
	{ campo: "state", label: "Provincia" },
	{ campo: "zipCode", label: "Código postal" },
	{ campo: "nationality", label: "Nacionalidad" },
	{ campo: "company", label: "Empresa" },
	{ campo: "activity", label: "Actividad" },
	{ campo: "role", label: "Rol", ayuda: "Si no elegís columna, entran como «Cliente»." },
	{ campo: "type", label: "Tipo de persona", ayuda: "Humana o Jurídica. Si falta, se deduce del CUIT." },
];

/** Encabezados que reconoce cada campo, ya plegados (sin acentos, en minúscula, solo letras y números). */
const SINONIMOS: Record<CampoContacto, string[]> = {
	name: [
		"nombre",
		"nombres",
		"nombreyapellido",
		"apellidoynombre",
		"apellidoynombres",
		"nombrecompleto",
		"denominacion",
		"razonsocial",
		"cliente",
		"contacto",
		"titular",
	],
	lastName: ["apellido", "apellidos"],
	cuit: ["cuit", "cuil", "cuitcuil", "cuilcuit", "nrocuit", "nrocuil", "numerocuit", "numerocuil", "cuitl"],
	document: ["dni", "documento", "nrodocumento", "numerodocumento", "nrodoc", "doc", "nrodni", "numerodni", "le", "lc"],
	email: ["email", "mail", "correo", "correoelectronico", "emails"],
	phone: ["telefono", "telefonos", "tel", "celular", "cel", "movil", "telefonocelular", "whatsapp", "telefono1"],
	address: ["direccion", "domicilio", "domicilioreal", "calle", "domiciliolegal"],
	city: ["ciudad", "localidad", "partido"],
	state: ["provincia", "pcia", "prov"],
	zipCode: ["codigopostal", "cp", "codpostal", "cpostal"],
	nationality: ["nacionalidad"],
	company: ["empresa", "compania", "organizacion", "empleador"],
	activity: ["actividad", "profesion", "ocupacion"],
	role: ["rol", "caracter", "categoria"],
	type: ["tipo", "tipopersona", "tipodepersona", "persona"],
};

export const plegar = (s: unknown): string =>
	String(s ?? "")
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]/g, "");

/** Texto del archivo: UTF-8 si es válido (con o sin BOM); si no, Windows-1252, que es como exportan los programas viejos. */
export function decodificar(buffer: ArrayBuffer): string {
	try {
		return new TextDecoder("utf-8", { fatal: true }).decode(buffer).replace(/^﻿/, "");
	} catch {
		return new TextDecoder("windows-1252").decode(buffer);
	}
}

/** Separador más probable mirando la primera línea con contenido: tabulación, punto y coma, coma o barra. */
export function detectarSeparador(texto: string): string {
	const linea = texto.split(/\r?\n/).find((l) => l.trim()) || "";
	let mejor = ",";
	let max = 0;
	for (const sep of ["\t", ";", ",", "|"]) {
		let n = 0;
		let entreComillas = false;
		for (const ch of linea) {
			if (ch === '"') entreComillas = !entreComillas;
			else if (ch === sep && !entreComillas) n++;
		}
		if (n > max) {
			max = n;
			mejor = sep;
		}
	}
	return mejor;
}

/** Texto delimitado → matriz. Respeta comillas, comillas dobles escapadas y saltos de línea dentro de una celda. */
export function leerDelimitado(texto: string, separador = detectarSeparador(texto)): string[][] {
	const filas: string[][] = [];
	let fila: string[] = [];
	let celda = "";
	let entreComillas = false;
	for (let i = 0; i < texto.length; i++) {
		const ch = texto[i];
		if (entreComillas) {
			if (ch === '"' && texto[i + 1] === '"') {
				celda += '"';
				i++;
			} else if (ch === '"') entreComillas = false;
			else celda += ch;
		} else if (ch === '"' && celda === "") entreComillas = true;
		else if (ch === separador) {
			fila.push(celda);
			celda = "";
		} else if (ch === "\n" || ch === "\r") {
			if (ch === "\r" && texto[i + 1] === "\n") i++;
			fila.push(celda);
			filas.push(fila);
			fila = [];
			celda = "";
		} else celda += ch;
	}
	if (celda !== "" || fila.length) {
		fila.push(celda);
		filas.push(fila);
	}
	return limpiarMatriz(filas);
}

/** Celdas a texto sin espacios de más; se descartan las filas completamente vacías. */
export function limpiarMatriz(filas: unknown[][]): string[][] {
	return filas
		.map((f) =>
			(f || []).map((c) => (c == null ? "" : c instanceof Date ? c.toISOString().slice(0, 10) : String(c)).replace(/\s+/g, " ").trim()),
		)
		.filter((f) => f.some((c) => c !== ""));
}

/** ¿La primera fila son títulos de columna? Sí, si alguna celda coincide con un encabezado conocido. */
export function tieneEncabezado(filas: string[][]): boolean {
	const conocidos = new Set(Object.values(SINONIMOS).flat());
	return (filas[0] || []).some((c) => conocidos.has(plegar(c)));
}

export type Emparejado = Partial<Record<CampoContacto, number>>;

/** Propone qué columna del archivo va a cada campo, por el título de la columna. Cada columna se usa una sola vez. */
export function emparejar(encabezados: string[]): Emparejado {
	const plegados = encabezados.map(plegar);
	const usadas = new Set<number>();
	const out: Emparejado = {};
	// Primero las coincidencias exactas, después las que empiezan igual («telefono particular» → teléfono).
	for (const exacto of [true, false]) {
		for (const { campo } of CAMPOS) {
			if (out[campo] !== undefined) continue;
			const i = plegados.findIndex(
				(h, idx) => !usadas.has(idx) && h !== "" && SINONIMOS[campo].some((s) => (exacto ? h === s : s.length >= 4 && h.startsWith(s))),
			);
			if (i >= 0) {
				out[campo] = i;
				usadas.add(i);
			}
		}
	}
	return out;
}

/** Filas del archivo → objetos con los campos del contacto, según el emparejado. */
export function armarFilas(datos: string[][], emparejado: Emparejado): Record<string, string>[] {
	const pares = Object.entries(emparejado).filter(([, col]) => typeof col === "number" && col >= 0) as [CampoContacto, number][];
	return datos.map((f) => {
		const o: Record<string, string> = {};
		for (const [campo, col] of pares) if (f[col]) o[campo] = f[col];
		return o;
	});
}

/** Nombres de columna para mostrar: el título, o «Columna N» si el archivo no trae títulos. */
export function nombresDeColumnas(filas: string[][], conEncabezado: boolean): string[] {
	const ancho = Math.max(0, ...filas.slice(0, 50).map((f) => f.length));
	return Array.from({ length: ancho }, (_, i) => (conEncabezado && filas[0]?.[i] ? filas[0][i] : `Columna ${i + 1}`));
}

export const PLANTILLA_CSV =
	"﻿Nombre;Apellido;CUIT;DNI;Email;Teléfono;Domicilio;Localidad;Provincia;Código postal;Rol\r\n" +
	"María;Gómez;27-23456789-1;23456789;maria@ejemplo.com;11 5555-5555;Av. Siempre Viva 123;CABA;CABA;1425;Cliente\r\n";
