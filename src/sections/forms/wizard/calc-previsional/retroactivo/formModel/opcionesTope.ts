// Opciones del tope del haber máximo (art. 9 inc. 3 Ley 24.463): las comparten el paso 4 del retroactivo y la pantalla del
// haber reajustado, que las elige antes y las deja cargadas en el retroactivo.

export const TIPO_TOPE_OPCIONES = [
	{ value: "no", label: "No" },
	{ value: "si", label: "Sí" },
	{
		value: "actis_caporale_menor_15",
		label: '"Actis Caporale" — si el tope es menor al 15% del haber',
	},
	{
		value: "actis_caporale_menor_15_sino_descuenta",
		label: '"Actis Caporale" — si es menor al 15%, sino descuenta el 15%',
	},
	{
		value: "menor_15_sino_art9_inc2",
		label: "Si es menor al 15%; si es mayor, descuento del art. 9 inc. 2 (15% del excedente sobre el máximo)",
	},
];

export const EVALUACION_OPCIONES = [
	{ value: "cadaPeriodo", label: "En cada período: quita = haber reclamado − haber máximo del mes" },
	{ value: "haberActual", label: "En el haber actual: el porcentaje de quita a la fecha de cierre se aplica a todo el período" },
	{ value: "haberInicial", label: "En el haber inicial: el porcentaje de quita del primer mes se aplica a todo el período" },
	{ value: "mes", label: "En un mes elegido: el porcentaje de quita de ese mes se aplica a todo el período" },
];

export const EVALUACION_FIJA = ["haberActual", "haberInicial", "mes"];
