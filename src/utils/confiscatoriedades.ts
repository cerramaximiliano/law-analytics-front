// Párrafos del «Análisis de confiscatoriedades» del haber reajustado (fuera del PDF para no cargar @react-pdf en la pantalla).
import type { ReajusteMotorPdf } from "components/calculator/HaberCajaPDF";

/** Párrafos del «Análisis de confiscatoriedades» en el orden de la hoja de resultados de BlueCorp: la PBU (comparación y
 * confiscatoriedad), el haber inicial, el haber a la fecha y el aviso del haber máximo. */
export const parrafosConfiscatoriedades = (rj: ReajusteMotorPdf | null | undefined): string[] => {
	const c = rj?.confiscatoriedades;
	const a = rj?.pbu?.analisis;
	if (!c) return [];
	return [a?.textoComparacion, a?.texto, c.haberInicial?.texto, c.haberALaFecha?.texto, c.haberMaximo?.texto].filter(
		(x): x is string => !!x && !!x.trim(),
	);
};
