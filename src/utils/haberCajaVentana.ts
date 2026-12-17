// Ventana de 60 meses del ingreso base (Ley 24.241 art. 97: retiro por invalidez y pensión directa) cuando el motor la
// contó de fecha a fecha: hay meses incompletos y cada uno vale sus días / 30 (mes comercial de 30 días). Arma, en texto,
// cómo se contó; lo usan el resultado en pantalla y la planilla en PDF. Los datos son los de `mensualidades` de
// `calcularPensionAfiliado` (law-analytics-server/services/haberCajaService.js).

export interface MensualidadesArt97 {
	conAportes: number;
	computadas: number;
	desde: string | null;
	hasta: string | null;
	criterio?: string;
	tiempo?: number;
	parciales?: { periodo: string; dias: number }[];
	prorrateo?: { periodo: string; dias: number; de: number } | null;
}

export interface VentanaFechaAFecha {
	titulo: string;
	/** Una línea por dato: [rótulo, texto]. */
	lineas: [string, string][];
}

const MESES_VENTANA = 60;
const mes = (p?: string | null) => (p && /^\d{4}-\d{2}/.test(p) ? `${p.slice(5, 7)}/${p.slice(0, 4)}` : p || "-");
const numero = (n: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n);
const cuantos = (n: number, uno: string, varios: string) => `${numero(n)} ${n === 1 ? uno : varios}`;
const enumerar = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}` : l[0] || "");

/** Cómo contó el motor la ventana de 60 meses; null si no la contó de fecha a fecha (sin meses incompletos). */
export function ventanaFechaAFecha(m?: MensualidadesArt97 | null): VentanaFechaAFecha | null {
	if (!m || m.criterio !== "fechaAFecha") return null;
	const parciales = m.parciales || [];
	const lineas: [string, string][] = [
		[
			"Meses calendario que entran",
			`${cuantos(m.computadas, "mes", "meses")} con aportes, de ${mes(m.desde)} a ${mes(m.hasta)}` +
				(m.conAportes > m.computadas ? ` (se cargaron ${numero(m.conAportes)}; entran los más nuevos)` : ""),
		],
	];
	if (typeof m.tiempo === "number")
		lineas.push([
			"Tiempo total",
			`${cuantos(m.tiempo, "mes", "meses")} de tiempo con aportes` +
				(m.tiempo < MESES_VENTANA ? ` (no llega a los ${MESES_VENTANA}; el promedio se divide igual por ${MESES_VENTANA})` : ""),
		]);
	lineas.push([
		"Meses incompletos",
		parciales.length
			? `${numero(parciales.length)}: ${enumerar(parciales.map((x) => `${mes(x.periodo)} (${cuantos(x.dias, "día", "días")})`))}. ` +
			  `${parciales.length === 1 ? "Cuenta" : "Cada uno cuenta"} por sus días sobre 30.`
			: "ninguno",
	]);
	lineas.push([
		"Prorrateo",
		m.prorrateo
			? `${mes(m.prorrateo.periodo)} entra por ${numero(m.prorrateo.dias)} de sus ${cuantos(m.prorrateo.de, "día", "días")}, ` +
			  `lo que faltaba para completar los ${MESES_VENTANA} meses; su importe entra en esa proporción.`
			: "no hubo: el importe de cada mes entra entero, también el de los incompletos.",
	]);
	return { titulo: `Ventana de ${MESES_VENTANA} meses contada de fecha a fecha`, lineas };
}
