import dayjs from "utils/dayjs-config";
import { RetroactivoInput, pisoNormalizado } from "services/previsionalService";
import formInitialValues from "./formInitialValues";

// Reconstruye los valores del wizard a partir de un cálculo guardado para poder reabrirlo y editarlo.
// Los guardados desde el motor traen `variables.formulario` (todos los values de Formik); si falta,
// se arma lo que se pueda desde `variables.input` (lo que recibió el motor).

/** YYYY-MM-DD → DD/MM/YYYY (formato de los DateInputField del wizard). */
const aDDMMYYYY = (iso?: string | null) => {
	if (!iso) return "";
	const d = dayjs(iso.slice(0, 10), "YYYY-MM-DD", true);
	return d.isValid() ? d.format("DD/MM/YYYY") : "";
};

const oVacio = (v: unknown) => (v === null || v === undefined ? "" : v);

/** ¿El guardado tiene datos suficientes para reabrirse en el wizard? */
export function sePuedeReabrir(calc: any): boolean {
	const v = calc?.variables;
	return !!(v && (v.formulario || v.input));
}

/** Valores del wizard desde `variables.input` (guardados sin `formulario`). */
export function valoresDesdeInput(input: RetroactivoInput, datosExpediente?: any): Record<string, any> {
	const reajustes: { fecha: string; importe: number; descuentoPct?: number }[] = input.percibido?.reajustes?.length
		? input.percibido.reajustes
		: input.percibido?.reajuste
		? [input.percibido.reajuste]
		: [];
	const [primerReajuste, ...otrosReajustes] = reajustes;
	const bono = input.bono && input.bono !== "no" ? input.bono : null;

	return {
		...formInitialValues,
		reclamante: oVacio(datosExpediente?.reclamante),
		expedienteAdmin: oVacio(datosExpediente?.expedienteAdmin),
		prestacion: oVacio(datosExpediente?.prestacion),
		fechaAdquisicion: oVacio(datosExpediente?.fechaAdquisicion),
		fechaAlta: oVacio(datosExpediente?.fechaAlta),
		obraSocial: input.obraSocialPct ? "inssjyp_pami" : "",
		haberPagadoAnses: oVacio(input.percibido?.importe),
		haberPagadoAl: aDDMMYYYY(input.percibido?.fecha),
		pisoPercibido: pisoNormalizado(input.percibido?.piso),
		pisoReclamado: pisoNormalizado(input.reclamado?.piso),
		percibidoManual: input.percibido?.modo === "manual",
		percibidosMensuales:
			input.percibido?.modo === "manual" ? (input.percibido.manual || []).map((x) => ({ periodo: x.periodo, importe: x.importe })) : [],
		tieneReajuste: reajustes.length > 0,
		fechaAltaReajuste: aDDMMYYYY(primerReajuste?.fecha),
		importeReajuste: oVacio(primerReajuste?.importe),
		descuentoReajuste: oVacio(primerReajuste?.descuentoPct),
		reajustesAdicionales: otrosReajustes.map((r) => ({
			fecha: aDDMMYYYY(r.fecha),
			importe: oVacio(r.importe),
			descuentoPct: oVacio(r.descuentoPct),
		})),
		haberReclamado: oVacio(input.reclamado?.importe),
		haberReclamadoAl: aDDMMYYYY(input.reclamado?.fecha),
		criteriosMovilidad: input.reclamado?.criterios?.length
			? input.reclamado.criterios.map((c) => ({
					indiceMovilidad: c.indiceMovilidad,
					fechaDesde: aDDMMYYYY(c.fechaDesde),
					...(c.porcentaje !== undefined && c.porcentaje !== null ? { porcentaje: c.porcentaje } : {}),
			  }))
			: formInitialValues.criteriosMovilidad,
		...(input.reclamado?.pasos?.length ? { reclamadoPasos: input.reclamado.pasos } : {}),
		...(input.confiscatoriedad?.criterio ? { confiscatoriedad: input.confiscatoriedad.criterio } : {}),
		pensionFecha: aDDMMYYYY(input.reclamado?.pension?.fecha),
		pensionPorcentaje: oVacio(input.reclamado?.pension?.porcentaje),
		coparticipesInicial: oVacio(input.coparticipes?.porcentajeInicial),
		coparticipesCambios: (input.coparticipes?.cambios || []).map((x) => ({
			desde: aDDMMYYYY(`${x.desde}-01`),
			porcentaje: oVacio(x.porcentaje),
		})),
		fechaDesdeReclamado: aDDMMYYYY(input.desde),
		fechaHastaReclamado: aDDMMYYYY(input.hasta),
		fechaCierre: aDDMMYYYY(input.consolidacion),
		zonaAustral: !!input.zonaAustral,
		tipoTope: input.tope?.tipo || "no",
		topeEvaluacion: input.tope?.evaluacion || "cadaPeriodo",
		topePorcentaje: oVacio(input.tope?.porcentaje),
		topeDesde: aDDMMYYYY(input.tope?.periodos?.[0]?.desde ?? input.tope?.desde),
		topeHasta: aDDMMYYYY(input.tope?.periodos?.[0]?.hasta ?? input.tope?.hasta),
		topeMes: input.tope?.mes ? aDDMMYYYY(`${input.tope.mes}-01`) : "",
		topePeriodosExtra: (input.tope?.periodos || []).slice(1).map((x) => ({ desde: aDDMMYYYY(x.desde), hasta: aDDMMYYYY(x.hasta) })),
		topeMaximoBadaro: !!input.tope?.maximoBadaro,
		topeMaximoBadaroDesde: aDDMMYYYY(input.tope?.maximoBadaro?.desde) || "01/01/2002",
		topeZonaDesdeInicio: !!input.tope?.zonaDesdeInicio,
		monedaHaberPagado: input.percibido?.moneda || "ARS",
		monedaReclamado: input.reclamado?.moneda || "ARS",
		sac: input.sac !== false,
		tasaInteresSentencia: input.tasa || "",
		pagosACuenta: (input.pagos || []).map((p) => ({ fecha: aDDMMYYYY(p.fecha), importe: p.importe, tipo: p.tipo || "administrativo" })),
		bono: bono ? (bono.percibido && bono.reclamado ? "ambos" : bono.reclamado ? "reclamado" : "percibido") : "no",
		bonoTratamiento: bono?.tratamiento || "decreto",
		bonoSubsidios2019y2021: bono?.incluirSubsidios2019y2021 !== false,
		capitalizarInteresImpago: input.capitalizarInteresImpago !== false,
		noInferiorAlPercibido: input.noInferiorAlPercibido === true,
		villanustre: !!input.villanustre?.salarios?.length,
		villanustrePorcentaje: input.villanustre?.porcentaje ?? 70,
		villanustrePauta: !!input.villanustre?.pautaSalarial,
		villanustreSalarios: (input.villanustre?.salarios || []).map((x) => ({ fecha: aDDMMYYYY(x.fecha), importe: x.importe })),
	};
}

/**
 * Valores iniciales del wizard para editar un cálculo guardado. Devuelve `null` si el guardado
 * es anterior al motor y no tiene ni `formulario` ni `input`.
 */
export function valoresDesdeCalculadora(calc: any): Record<string, any> | null {
	const v = calc?.variables;
	if (!v) return null;
	const base = v.formulario ? { ...formInitialValues, ...v.formulario } : v.input ? valoresDesdeInput(v.input, v.datosExpediente) : null;
	if (!base) return null;
	// La carpeta vinculada manda la del documento (puede haberse vinculado después desde Guardados)
	const folderId = calc.folderId || base.folderId || "";
	const folderName = calc.folderName || base.folderName || "";
	// Cadena previsional: manda el vínculo del documento. Si el haber de caja de origen se borró (el hub suelta el vínculo)
	// o el retroactivo se desvinculó, el origen guardado en el formulario queda sin cálculo y no se vuelve a mandar.
	const origenDelDocumento = calc.cadenaPrevisional?.origenRef ? String(calc.cadenaPrevisional.origenRef) : null;
	const cadenaOrigen =
		base.cadenaOrigen && base.cadenaOrigen.calculatorId && base.cadenaOrigen.calculatorId !== origenDelDocumento
			? { ...base.cadenaOrigen, calculatorId: origenDelDocumento, origenBorrado: !origenDelDocumento }
			: base.cadenaOrigen ||
			  // guardado sin el formulario: el vínculo del documento se conserva al volver a guardar
			  (origenDelDocumento ? { etapa: calc.cadenaPrevisional.origenEtapa || "haberCaja", calculatorId: origenDelDocumento } : null);
	return {
		...base,
		...(cadenaOrigen ? { cadenaOrigen } : {}),
		folderId,
		folderName,
		// Si el guardado apuntaba a una carpeta que ya no existe, el marcador interno no debe
		// aparecer como titular: cae al reclamante del expediente o al nombre de la carpeta.
		reclamante:
			folderId && !base.reclamante
				? `__CAUSA_VINCULADA__${folderId}`
				: !folderId && typeof base.reclamante === "string" && base.reclamante.startsWith("__CAUSA_VINCULADA__")
				? calc.variables?.datosExpediente?.reclamante || folderName || ""
				: base.reclamante,
	};
}
