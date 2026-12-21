// Números del caso de prueba de BlueCorp (pruebas/pbu-analisis-2026-12-21), con Marinati
export const analisisMarinati: any = {
	criterio: "marinati",
	pbuSinReajustar: 6112.03,
	pbuReajustada: 10491.75,
	diferencia: 4379.72,
	proporcion: 0.263,
	resultado: "se reajusta",
	pbuAplicada: 10491.75,
	imprimeBlueCorp: true,
	textoCriterio:
		"Se realiza el reajuste de la PBU si la diferencia de la incidencia de la PBU supera el 15% según el fallo Marinati, Nilda Ana.",
	textoComparacion: "La PBU reajustada de 10.491,75 es 71,7 % mayor que la PBU sin reajustar de 6.112,03.",
	texto: "Análisis del reajuste de la PBU según fallo “Marinati Nilda Ana” : … confiscatoriedad por la quita de 26,3%.",
	lineas: [
		{ etiqueta: "Coeficiente", valor: 51.93934, tipo: "coeficiente" },
		{ etiqueta: "Haber de comparación", valor: 16629.92, tipo: "pesos" },
		{ etiqueta: "Diferencia porcentual de la PBU", valor: 0.263, tipo: "porcentaje" },
	],
};

export const autonomos: any = {
	R: 12496.46,
	volonte: {
		meses: 2,
		sumaCantidad: 3,
		coeficiente: 1.5,
		haberMinimo: 12937.22,
		R: 19405.83,
		filas: [
			{ periodo: "1993-10", categoria: "B", monto: 225, minimo: 150, relacion: 1.5, cantidad: 1.5, incluida: true },
			{ periodo: "1993-11", categoria: "B", monto: 225, minimo: 150, relacion: 1.5, cantidad: 1.5, incluida: false },
		],
	},
	posteriores: {
		meses: 2,
		R: 7845,
		suma: 15690,
		actisCaporale: true,
		topeadas: 1,
		filas: [
			{ periodo: "2008-05", categoria: "27", monto: 400, coeficiente: 20, actualizado: 8000, rentaCaja: 7500, computado: 7500 },
			{ periodo: "2008-06", categoria: "27", monto: 400, coeficiente: 20.475, actualizado: 8190, rentaCaja: 9000, computado: 8190 },
		],
	},
	moratoria: { metodo: "anses", tramos: [{ desde: "1990-01", hasta: "1990-12", categoria: "A", meses: 12, renta: 5000 }] },
	ponderado: {
		meses: 4,
		R: 12496.46,
		suma: 49985.84,
		tramos: [
			{ nombre: "volonte", meses: 2, R: 19405.83, producto: 38811.66 },
			{ nombre: "posteriores", meses: 2, R: 7845, producto: 15690 },
		],
	},
};
