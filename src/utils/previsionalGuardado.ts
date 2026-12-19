/**
 * Cálculos previsionales guardados: lectura de `variables` y PDF del retroactivo.
 * Lo usan la pestaña «Guardados» del retroactivo y la tabla de cálculos de la carpeta (Gestión).
 * Módulo liviano a propósito: el generador del PDF (@react-pdf) se carga recién al descargar.
 */

type TasaRate = { value: string; label: string };

// Las tasas vienen dinámicamente del store; este mapa es sólo fallback para
// valores ya guardados antes de cargar el listado completo.
export const TASA_FALLBACK_LABELS: Record<string, string> = {
	tasaPasivaBNA: "Tasa Pasiva BNA",
	tasaPasivaBCRA: "Tasa Pasiva BCRA",
	tasaActivaBNA: "Tasa Activa BNA",
	tasaActivaTnaBNA: "Tasa Activa TNA BNA",
	cer: "CER",
	icl: "ICL BCRA",
	tasaActivaCNAT2601: "Tasa Activa BNA - Acta 2601",
	tasaActivaCNAT2658: "Tasa Activa BNA - Acta 2658",
	tasaActivaCNAT2764: "Tasa Activa BNA - Acta 2764",
	acta2601: "Acta 2601",
	acta2630: "Acta 2630",
};

/** El guardado trae el detalle por fila y el percibido: sin eso (guardados viejos) no se puede armar el PDF. */
export const tieneDetalleParaPdf = (variables: any) =>
	Array.isArray(variables?.resultado?.filas) && variables.resultado.filas.length > 0 && !!variables?.input?.percibido;

// Los cálculos guardados desde el motor (12/10/2026) traen el formulario en `variables.formulario` y el resultado en
// `variables.resultado`; los anteriores, los campos sueltos en `variables`.
export const variablesDe = (calc: any) => {
	const raw = calc?.variables || {};
	return {
		...raw,
		...(raw.formulario || {}),
		reclamante: raw.datosExpediente?.reclamante ?? raw.formulario?.reclamante ?? raw.reclamante,
		totales: raw.resultado?.totales || null,
		resultado: raw.resultado || null,
		// Versiones anteriores que arrastra el hub al actualizar un guardado (PUT /api/calculators/:id)
		historial: Array.isArray(raw.historial) ? raw.historial : [],
	};
};

// PDF de un cálculo guardado: titular/expediente/prestación salen de `datosExpediente` (o del formulario, en guardados
// sin ese bloque) y la tasa legible del store.
export const descargarPdfGuardado = async (calc: any, rates: TasaRate[]) => {
	const { descargarPdfRetroactivo } = await import("utils/previsionalPdf");
	const raw = calc?.variables || {};
	const datos = raw.datosExpediente || {};
	const form = raw.formulario || {};
	const tasa = raw.input?.tasa || form.tasaInteresSentencia || raw.tasaInteresSentencia;
	return descargarPdfRetroactivo({
		resultado: raw.resultado,
		input: raw.input,
		calculatorId: calc?._id || null,
		datos: {
			titular: datos.reclamante || variablesDe(calc).reclamante || calc.user,
			expedienteAdmin: datos.expedienteAdmin || form.expedienteAdmin || raw.expedienteAdmin,
			prestacion: datos.prestacion || form.prestacion || raw.prestacion,
			fechaAdquisicion: datos.fechaAdquisicion || form.fechaAdquisicion || null,
			percibidoDesdeHaberCaja: !!form.cadenaOrigen?.serie && raw.input?.percibido?.modo === "manual",
			carpeta: calc.folderName,
			tasaLabel: rates.find((r) => r.value === tasa)?.label || TASA_FALLBACK_LABELS[tasa],
		},
	});
};
