const previsionalFormModel = {
	formId: "previsionalRetroactivoForm",
	formField: {
		// Identificación del caso
		reclamante: { name: "reclamante", label: "Titular / Reclamante" },
		folderId: { name: "folderId" },
		folderName: { name: "folderName" },
		// Datos del expediente
		expedienteAdmin: { name: "expedienteAdmin", label: "Nº Expediente Administrativo" },
		prestacion: { name: "prestacion", label: "Prestación" },
		obraSocial: { name: "obraSocial", label: "Descuento Obra Social" },
		fechaAdquisicion: { name: "fechaAdquisicion", label: "Fecha de Adquisición del Derecho" },
		fechaAlta: { name: "fechaAlta", label: "Fecha de Alta" },
		// Haber pagado
		haberPagadoAnses: { name: "haberPagadoAnses", label: "Haber Pagado ANSES" },
		haberPagadoAl: { name: "haberPagadoAl", label: "Pagado al" },
		monedaHaberPagado: { name: "monedaHaberPagado", label: "Moneda" },
		// Haber reajustado
		tieneReajuste: { name: "tieneReajuste", label: "¿Posee haber reajustado por ANSES?" },
		fechaAltaReajuste: { name: "fechaAltaReajuste", label: "Fecha de Alta del Haber Reajustado" },
		importeReajuste: { name: "importeReajuste", label: "Importe del Haber Reajustado" },
		monedaReajuste: { name: "monedaReajuste", label: "Moneda" },
		// Haber reclamado
		haberReclamado: { name: "haberReclamado", label: "Haber Reclamado" },
		monedaReclamado: { name: "monedaReclamado", label: "Moneda" },
		// Período reclamado
		fechaDesdeReclamado: { name: "fechaDesdeReclamado", label: "Fecha desde" },
		fechaHastaReclamado: { name: "fechaHastaReclamado", label: "Fecha hasta" },
		// Cierre de liquidación
		fechaCierre: { name: "fechaCierre", label: "Fecha de Cierre de la Liquidación" },
		// Criterios de movilidad
		criteriosMovilidad: { name: "criteriosMovilidad", label: "Criterios de Movilidad" },
		// Topes
		tipoTope: { name: "tipoTope", label: "Aplica tope Art. 9 Ley 24.463 inc. 3" },
		topeDesde: { name: "topeDesde", label: "Desde fecha" },
		topeHasta: { name: "topeHasta", label: "Hasta fecha" },
		// Tasa de interés de sentencia
		tasaInteresSentencia: { name: "tasaInteresSentencia", label: "Tasa de Interés de Sentencia" },
		haberReclamadoAl: { name: "haberReclamadoAl", label: "Haber reclamado al" },
		pisoPercibido: { name: "pisoPercibido", label: "Haber mínimo garantizado en el percibido" },
		pisoReclamado: { name: "pisoReclamado", label: "Haber mínimo garantizado para el reclamado" },
		// Percibidos cargados mes a mes: { periodo: YYYY-MM, importe }; sin actualización automática
		percibidoManual: { name: "percibidoManual", label: "Cargar los haberes percibidos mes a mes" },
		percibidosMensuales: { name: "percibidosMensuales", label: "Haberes percibidos por mes" },
		zonaAustral: {
			name: "zonaAustral",
			label: "Bonificación por zona austral (20 % hasta 9/2008 y 40 % desde 10/2008, sobre el haber llevado al mínimo)",
		},
		pensionFecha: { name: "pensionFecha", label: "Fecha de fallecimiento del causante" },
		pensionPorcentaje: { name: "pensionPorcentaje", label: "Porcentaje de la pensión" },
		topeEvaluacion: { name: "topeEvaluacion", label: "Cómo se evalúa el tope" },
		topePorcentaje: { name: "topePorcentaje", label: "Porcentaje de quita (opcional)" },
		sac: { name: "sac", label: "Incluir diferencias de SAC" },
		// cada ítem: { fecha: DD/MM/AAAA, importe, tipo: administrativo | embargo | deposito_judicial | otro }
		pagosACuenta: { name: "pagosACuenta", label: "Pagos a cuenta" },
		bono: { name: "bono", label: "Refuerzos previsionales (subsidios, refuerzos y bonos extraordinarios)" },
		bonoTratamiento: { name: "bonoTratamiento", label: "Cómo se liquida el bono" },
		bonoSubsidios2019y2021: { name: "bonoSubsidios2019y2021", label: "Contar los subsidios de 12/2019, 4/2021, 5/2021 y 8/2021" },
		capitalizarInteresImpago: { name: "capitalizarInteresImpago", label: "Capitalizar el interés impago" },
		noInferiorAlPercibido: { name: "noInferiorAlPercibido", label: "El haber reclamado no puede ser inferior al percibido" },
		// Tope con el salario del activo (CSJN "Villanustre"); cada salario: { fecha: DD/MM/AAAA, importe }
		topeMaximoBadaro: { name: "topeMaximoBadaro", label: "Mover el haber máximo con la movilidad del fallo Badaro" },
		topeMaximoBadaroDesde: { name: "topeMaximoBadaroDesde", label: "Desde" },
		topeZonaDesdeInicio: { name: "topeZonaDesdeInicio", label: "Tope de zona austral igual al tope por el coeficiente desde el inicio" },
		villanustre: { name: "villanustre", label: "Aplicar el tope con el salario del activo (Villanustre)" },
		villanustrePorcentaje: { name: "villanustrePorcentaje", label: "Porcentaje del salario" },
		villanustrePauta: { name: "villanustrePauta", label: "Pauta salarial objetiva en los meses sin salario cargado" },
		villanustreSalarios: { name: "villanustreSalarios", label: "Salarios de actividad" },
	},
};

export default previsionalFormModel;
