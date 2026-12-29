// Correos de contactos: el campo admite varios, separados por barra, coma, punto y coma o espacio
// («uno@estudio.com / otro@estudio.com»). Se guarda como un solo texto, igual que el teléfono.

const SEPARADORES = /[\s/,;|]+/;
const FORMATO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Las direcciones escritas en el campo, en el orden en que están. */
export function separarCorreos(valor?: string | null): string[] {
	if (!valor) return [];
	return valor
		.split(SEPARADORES)
		.map((parte) => parte.trim())
		.filter(Boolean);
}

/** Las partes del campo que no tienen forma de correo. Vacío si todas sirven. */
export function correosInvalidos(valor?: string | null): string[] {
	return separarCorreos(valor).filter((parte) => !FORMATO.test(parte));
}

/** El texto que se guarda: las direcciones separadas por « / ». */
export function normalizarCorreos(valor?: string | null): string {
	return separarCorreos(valor).join(" / ");
}
