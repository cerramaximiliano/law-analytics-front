// Teléfonos de contactos: limpieza al guardar y formato al mostrar (numeración argentina).
//
// Un número nacional tiene 10 dígitos: código de área (2, 3 o 4) + número local (8, 7 o 6).
// El campo también guarda texto libre que viene de importaciones («4231-0000 // 4231-1111»,
// «int. 12»): eso no se toca ni al guardar ni al mostrar.

// Códigos de área de 3 dígitos. 11 es el único de 2; el resto son de 4.
const AREA_3 = new Set([
	"220",
	"221",
	"223",
	"230",
	"236",
	"237",
	"249",
	"260",
	"261",
	"263",
	"264",
	"266",
	"280",
	"291",
	"294",
	"297",
	"298",
	"299",
	"336",
	"341",
	"342",
	"343",
	"345",
	"348",
	"351",
	"353",
	"358",
	"362",
	"364",
	"370",
	"376",
	"379",
	"380",
	"381",
	"383",
	"385",
	"387",
	"388",
]);

const soloDigitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");

/** Largo del código de área de un número nacional (sin 0 inicial). */
export const areaCodeLength = (digits: string): number => {
	if (digits.startsWith("11")) return 2;
	if (AREA_3.has(digits.slice(0, 3))) return 3;
	return 4;
};

/** Texto libre (varios números, internos, aclaraciones): se respeta tal cual. */
export const isFreeTextPhone = (raw: unknown): boolean => {
	const texto = String(raw ?? "").trim();
	if (!texto) return false;
	const digitos = soloDigitos(texto);
	return /[a-záéíóúñ/,;]/i.test(texto) || digitos.length > 13 || digitos.length < 6;
};

/** Dígitos del número nacional: sin +54, sin el 9 de celular, sin 0 de área y sin el 15. */
export const normalizeArgentinePhone = (raw: unknown): string => {
	let d = soloDigitos(raw);
	if (d.length >= 12 && d.startsWith("54")) d = d.slice(2);
	if (d.length === 11 && d.startsWith("9")) d = d.slice(1);
	if (d.startsWith("0")) d = d.slice(1);
	// El 15 solo se quita cuando sobra: área + 15 + número local = 12 dígitos.
	// (Antes se quitaba cualquier «15» cercano al inicio y cortaba números como 011 4315-xxxx.)
	if (d.length === 12) {
		const area = areaCodeLength(d);
		if (d.slice(area, area + 2) === "15") d = d.slice(0, area) + d.slice(area + 2);
	}
	return d;
};

/** Lo que se guarda: dígitos normalizados, o el texto libre sin tocar. */
export const cleanContactPhone = (raw: unknown): string => {
	const texto = String(raw ?? "").trim();
	if (!texto) return "";
	return isFreeTextPhone(texto) ? texto : normalizeArgentinePhone(texto);
};

const formatLocal = (local: string): string => (local.length > 4 ? `${local.slice(0, -4)}-${local.slice(-4)}` : local);

/** Lo que se muestra: «(11) 4315-5555», «(351) 422-3344», «4315-5555». */
export const formatContactPhone = (raw: unknown): string => {
	const texto = String(raw ?? "").trim();
	if (!texto || isFreeTextPhone(texto)) return texto;
	const d = normalizeArgentinePhone(texto);
	if (d.length === 10) {
		const area = areaCodeLength(d);
		return `(${d.slice(0, area)}) ${formatLocal(d.slice(area))}`;
	}
	if (d.length >= 6 && d.length <= 8) return formatLocal(d);
	return texto;
};

/** Celular armado con sus dos campos (código de área + número sin 15). */
export const formatContactMobile = (codArea: unknown, celular: unknown): string => {
	const area = soloDigitos(codArea).replace(/^0+/, "");
	const numero = soloDigitos(celular);
	if (!numero) return "";
	return area ? `(${area}) ${formatLocal(numero)}` : formatLocal(numero);
};
