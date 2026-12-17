import { createElement, ComponentProps, ReactElement } from "react";
import { pdf, Document } from "@react-pdf/renderer";
import { enqueueSnackbar } from "notistack";
import dayjs from "dayjs";
import QRCode from "qrcode";
import HaberCajaPDF, {
	DatosPdfHaberCaja,
	HaberCajaEntrada,
	HaberCajaResultado,
	ReajustePdf,
	SeriePdfHaberCaja,
} from "components/calculator/HaberCajaPDF";
import type { ValidacionPdf } from "components/calculator/PrevisionalRetroactivoPDF";
import { AVISO_VALIDACION_FALLO, AVISO_VALIDACION_RECALCULAR, slug } from "utils/previsionalPdf";
import { emitirValidacionHaberCaja, totalesHaberCaja } from "services/validacionService";

// Descarga de la planilla del haber de caja en PDF, desde el resultado del cálculo (mismo mecanismo que el retroactivo).

export interface DescargarPdfHaberCajaParams {
	/** Entrada con la que corrió el motor (la que devuelve el hub, con la moneda de cada fila). */
	entrada: HaberCajaEntrada;
	resultado: HaberCajaResultado;
	datos: Omit<DatosPdfHaberCaja, "emitido">;
	/** Serie mensual del haber, si el usuario la generó: va como anexo «Movilidad del haber mensual». */
	serie?: SeriePdfHaberCaja | null;
	nombreArchivo?: string;
	/**
	 * Pide el código de validación al hub (mismo mecanismo que el retroactivo). `calculatorId`: el cálculo guardado del que
	 * sale el PDF; `prestacion`: el nombre legible que muestra la página pública. Sin esta opción, el PDF sale sin código.
	 */
	validar?: { calculatorId?: string | null; prestacion?: string | null; expedienteAdmin?: string | null } | null;
	/** Planilla del haber reajustado (`resultado` es el reajustado): parámetros de la sentencia y haber de caja. Sin código de validación. */
	reajuste?: ReajustePdf | null;
}

/**
 * Registra los importes en el hub y arma el bloque de validación (código + QR). Nunca lanza: si algo falla devuelve null y
 * avisa con un snackbar, porque la descarga del PDF no depende de la validación.
 */
async function prepararValidacion(
	entrada: HaberCajaEntrada,
	resultado: HaberCajaResultado,
	datos: { titular: string | null; expedienteAdmin: string | null; prestacion: string | null },
	calculatorId?: string | null,
): Promise<ValidacionPdf | null> {
	try {
		const v = await emitirValidacionHaberCaja({
			input: entrada,
			totales: totalesHaberCaja(resultado),
			calculatorId: calculatorId || null,
			datos,
		});
		const qr = await QRCode.toDataURL(v.url, { margin: 1, width: 240, errorCorrectionLevel: "M" });
		const emitido = dayjs(v.emitidoEn);
		return { codigo: v.codigo, url: v.url, qr, emitidoEn: (emitido.isValid() ? emitido : dayjs()).format("DD/MM/YYYY HH:mm") };
	} catch (e: any) {
		const status = e?.response?.status;
		console.warn("No se pudo emitir el código de validación del PDF del haber de caja", status || e);
		enqueueSnackbar(status === 409 ? AVISO_VALIDACION_RECALCULAR : AVISO_VALIDACION_FALLO, { variant: "warning" });
		return null;
	}
}

export const nombreArchivoHaberCaja = (titular: string | null | undefined, fad: string | undefined) => {
	const t = slug(titular);
	const f = fad && /^\d{4}-\d{2}-\d{2}/.test(fad) ? fad.slice(0, 10) : dayjs().format("YYYY-MM-DD");
	return `haber-de-caja${t ? `-${t}` : ""}-${f}.pdf`;
};

/** Renderiza el PDF y dispara la descarga. Devuelve true si se descargó; muestra un snackbar si falla. */
export async function descargarPdfHaberCaja({
	entrada,
	resultado,
	datos,
	serie,
	nombreArchivo,
	validar,
	reajuste,
}: DescargarPdfHaberCajaParams): Promise<boolean> {
	if (!resultado || !entrada?.fechas?.fad) {
		enqueueSnackbar("Este cálculo no tiene el detalle necesario para generar el PDF", { variant: "warning" });
		return false;
	}
	const validacion = validar
		? await prepararValidacion(
				entrada,
				resultado,
				{
					titular: datos.titular || null,
					expedienteAdmin: validar.expedienteAdmin || datos.expedienteAdmin || null,
					prestacion: validar.prestacion || null,
				},
				validar.calculatorId,
		  )
		: null;
	try {
		const blob = await pdf(
			createElement(HaberCajaPDF, {
				entrada,
				resultado,
				serie: serie?.filas?.length ? serie : null,
				datos: { ...datos, emitido: dayjs().format("DD/MM/YYYY") },
				validacion,
				reajuste: reajuste || null,
			}) as unknown as ReactElement<ComponentProps<typeof Document>>,
		).toBlob();
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		const nombre = nombreArchivoHaberCaja(datos.titular, entrada.fechas.fad);
		a.download = nombreArchivo || (reajuste ? nombre.replace(/^haber-de-caja/, "haber-reajustado") : nombre);
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		return true;
	} catch (e) {
		console.error("No se pudo generar el PDF del haber de caja", e);
		enqueueSnackbar("No se pudo generar el PDF. Probá de nuevo en unos segundos.", { variant: "error" });
		return false;
	}
}
