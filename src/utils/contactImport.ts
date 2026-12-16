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
	| "status"
	| "birthDate"
	| "notes"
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
	{ campo: "status", label: "Estado civil" },
	{ campo: "birthDate", label: "Fecha de nacimiento", ayuda: "Día/mes/año." },
	{ campo: "company", label: "Empresa" },
	{ campo: "activity", label: "Actividad" },
	{ campo: "role", label: "Rol", ayuda: "Si no elegís columna, entran como «Cliente»." },
	{ campo: "type", label: "Tipo de persona", ayuda: "Humana o Jurídica. Si falta, se deduce del CUIT." },
	{ campo: "notes", label: "Observaciones" },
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
	status: ["estadocivil", "ecivil"],
	birthDate: ["fechadenacimiento", "fechanacimiento", "nacimiento", "fecnac", "fnacimiento", "fechanac"],
	notes: ["observaciones", "observacion", "notas", "nota", "comentarios", "comentario", "obs"],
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

/**
 * Exportación de contactos de Lex Doctor: una sola columna, sin títulos, con una ficha de 21 renglones por contacto
 * (renglón 1 «APELLIDO, NOMBRE»; los vacíos se respetan). Se reconoce por esa forma.
 */
export const RENGLONES_FICHA_LEX = 21;
const FICHA_LEX = {
	nombre: 0,
	estadoCivil: 4,
	nacimiento: 5,
	dni: 6,
	nacionalidad: 7,
	domicilio: 10,
	localidad: 11,
	cp: 12,
	provincia: 13,
};
const FICHA_LEX_TELEFONOS = [14, 15];
const FICHA_LEX_EMAIL = 16;
const FICHA_LEX_NOTAS = [17, 18, 19, 20, 1, 2, 3, 8, 9];

export const ENCABEZADO_FICHA_LEX = [
	"Apellido y nombre",
	"DNI",
	"Estado civil",
	"Nacionalidad",
	"Domicilio",
	"Localidad",
	"Provincia",
	"Código postal",
	"Teléfono",
	"Email",
	"Fecha de nacimiento",
	"Observaciones",
];

const celda = (v: unknown): string =>
	String(v ?? "")
		.replace(/\s+/g, " ")
		.trim();

export function esFichaLex(crudo: unknown[][]): boolean {
	if (!crudo.length || crudo.some((f) => (f || []).slice(1).some((c) => celda(c) !== ""))) return false;
	const col = crudo.map((f) => celda((f || [])[0]));
	// La hoja puede terminar antes del último renglón vacío de la última ficha.
	const fichas = Math.ceil(col.length / RENGLONES_FICHA_LEX);
	if (col.length < RENGLONES_FICHA_LEX - 6 || fichas * RENGLONES_FICHA_LEX - col.length > 6) return false;
	for (let b = 0; b < fichas; b++) {
		const base = b * RENGLONES_FICHA_LEX;
		if (!col[base] || /@|^\d[\d./-]*$/.test(col[base])) return false;
		const nac = col[base + FICHA_LEX.nacimiento] || "";
		if (nac && !/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(nac)) return false;
	}
	return true;
}

/** Fichas de Lex → tabla con títulos, lista para emparejar como cualquier otro archivo. */
export function fichasLexATabla(crudo: unknown[][]): string[][] {
	const col = crudo.map((f) => celda((f || [])[0]));
	const tabla: string[][] = [ENCABEZADO_FICHA_LEX];
	for (let base = 0; base < col.length; base += RENGLONES_FICHA_LEX) {
		const en = (i: number) => col[base + i] || "";
		let localidad = en(FICHA_LEX.localidad);
		let provincia = en(FICHA_LEX.provincia);
		// «Moreno - Buenos Aires» en el renglón de la localidad, con el de provincia vacío.
		const partes = localidad.split(/\s+-\s+/);
		if (!provincia && partes.length === 2 && partes[0] && partes[1]) [localidad, provincia] = partes;
		const dni = en(FICHA_LEX.dni).replace(/\D/g, "");
		tabla.push([
			en(FICHA_LEX.nombre),
			dni.length >= 6 && dni.length <= 9 ? dni : en(FICHA_LEX.dni),
			en(FICHA_LEX.estadoCivil),
			en(FICHA_LEX.nacionalidad),
			en(FICHA_LEX.domicilio),
			localidad,
			provincia,
			en(FICHA_LEX.cp),
			FICHA_LEX_TELEFONOS.map(en).filter(Boolean).join(" / "),
			en(FICHA_LEX_EMAIL),
			en(FICHA_LEX.nacimiento),
			FICHA_LEX_NOTAS.map(en)
				.filter((n) => /[a-z0-9]/i.test(n))
				.join(" · "),
		]);
	}
	return tabla;
}

export type OrigenImportacion = "lex-doctor" | "excel" | "csv";
const ORIGENES: Record<OrigenImportacion, string> = { "lex-doctor": "Lex Doctor", excel: "Excel", csv: "CSV" };

/**
 * De dónde salió un contacto, para filtrar el listado:
 * - `manual`: lo cargó una persona con el formulario.
 * - `expediente`: lo trajo la app de un expediente vinculado (PJN, EJE o los portales de Salta, Catamarca y Mendoza).
 * - `archivo`: entró por «Importar contactos» (Lex Doctor, Excel o CSV).
 */
export type CategoriaOrigen = "manual" | "expediente" | "archivo";
export const CATEGORIAS_ORIGEN: { id: CategoriaOrigen; label: string; ayuda: string }[] = [
	{ id: "manual", label: "Cargados a mano", ayuda: "Los que cargaste con el formulario" },
	{ id: "expediente", label: "Del expediente", ayuda: "Partes y letrados que la app trajo de tus causas" },
	{ id: "archivo", label: "Importados de un archivo", ayuda: "Lex Doctor, Excel o CSV" },
];
export function categoriaOrigen(c: { importSource?: string } | null | undefined): CategoriaOrigen {
	if (c?.importSource === "interviniente") return "expediente";
	if (c?.importSource === "archivo") return "archivo";
	return "manual";
}
export function contarPorOrigen(lista: { importSource?: string }[]): Record<CategoriaOrigen, number> {
	const n = { manual: 0, expediente: 0, archivo: 0 };
	for (const c of lista || []) n[categoriaOrigen(c)] += 1;
	return n;
}

/** «Importado de Lex Doctor el 16/12/2026», «Tomado del expediente», o null si se cargó a mano. */
export function origenDeContacto(c: { importSource?: string; importInfo?: { origen?: string; fecha?: string } } | null | undefined) {
	if (c?.importSource === "interviniente") return "Tomado del expediente";
	if (!c || c.importSource !== "archivo") return null;
	const de = ORIGENES[c.importInfo?.origen as OrigenImportacion] || "un archivo";
	const d = c.importInfo?.fecha ? new Date(c.importInfo.fecha) : null;
	const fecha = d && !isNaN(d.getTime()) ? d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";
	return `Importado de ${de}${fecha ? ` el ${fecha}` : ""}`;
}

export const PLANTILLA_CSV =
	"﻿Nombre;Apellido;CUIT;DNI;Email;Teléfono;Domicilio;Localidad;Provincia;Código postal;Rol\r\n" +
	"María;Gómez;27-23456789-1;23456789;maria@ejemplo.com;11 5555-5555;Av. Siempre Viva 123;CABA;CABA;1425;Cliente\r\n";

/**
 * Nombre para el listado: «Apellido, Nombre». Los contactos tomados del expediente traen todo en `name`
 * (ya en formato APELLIDO NOMBRE) y un guion en `lastName`: esos se muestran tal cual. Así el listado
 * queda ordenado por apellido venga de donde venga el contacto.
 */
export const nombreParaLista = (c: { name?: string | null; lastName?: string | null }): string => {
	const nombre = (c?.name || "").trim();
	const apellido = (c?.lastName || "").trim();
	if (!apellido || /^[-–—.]+$/.test(apellido)) return nombre;
	return nombre ? `${apellido}, ${nombre}` : apellido;
};
