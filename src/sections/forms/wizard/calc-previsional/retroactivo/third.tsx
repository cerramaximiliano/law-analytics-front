import React, { useEffect, useState } from "react";
import {
	Grid,
	InputLabel,
	Typography,
	Box,
	alpha,
	useTheme,
	FormHelperText,
	Button,
	Stack,
	Alert,
	Paper,
	Radio,
	Collapse,
	Checkbox,
	FormControlLabel,
	Divider,
	Autocomplete,
	TextField,
	IconButton,
} from "@mui/material";
import { Add, Setting2, Trash } from "iconsax-react";
import { useFormikContext } from "formik";
import DateInputField from "components/UI/DateInputField";
import {
	alTildar,
	armarTramos,
	CRITERIOS_POR_PERIODO,
	motivoNoElegible,
	periodoDeFecha,
	periodoDelCriterio,
	resumenDeTramos,
	seleccionDeTramos,
} from "./formModel/criteriosPorPeriodo";
import NumberField from "components/UI/NumberField";
import { nombreIndiceMovilidad, obtenerCatalogoMovilidad } from "services/previsionalService";
import type { CatalogoMovilidad } from "services/previsionalService";
import { falloDeCriterios, tramosACriterios } from "./formModel/fallosMovilidad";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";

dayjs.extend(customParseFormat);

interface PatronMovilidad {
	value: string;
	label: string;
	descripcion: string;
	generaTramos: (fechaInicial: string) => MovilidadCriterio[];
	// El precedente dice que el reajuste no puede dejar un haber menor que el cobrado: al elegir el patrón se enciende
	// la opción "el haber reclamado no puede ser inferior al percibido" (el usuario la puede apagar).
	noInferiorAlPercibido?: boolean;
}

export const PATRONES: PatronMovilidad[] = [
	{
		value: "aumentos_generales",
		label: "Solo aumentos generales ANSES",
		descripcion: "Aplica los aumentos generales ANSES en todo el período, sin doctrinas adicionales.",
		generaTramos: (fechaInicial) => [{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: fechaInicial }],
	},
	{
		value: "badaro",
		label: "Badaro — índice de salarios INDEC hasta 12/2006",
		descripcion:
			"Sin movilidad hasta 12/2001 → índice de salarios INDEC (nivel general, anual) hasta 12/2006 → aumentos generales desde 1/2007.",
		generaTramos: (fechaInicial) => {
			const fi = dayjs(fechaInicial, "DD/MM/YYYY");
			const tramos: MovilidadCriterio[] = [];
			if (fi.isValid() && fi.isBefore(dayjs("2002-01-01"))) {
				tramos.push({ indiceMovilidad: "sin_movilidad", fechaDesde: fechaInicial });
				tramos.push({ indiceMovilidad: "badaro_isal", fechaDesde: "01/01/2002" });
			} else tramos.push({ indiceMovilidad: "badaro_isal", fechaDesde: fechaInicial });
			tramos.push({ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/01/2007" });
			return tramos;
		},
	},
	{
		value: "sanchez_badaro",
		label: "Sánchez y Badaro — remuneraciones hasta 03/1995 e índice de salarios hasta 12/2006",
		descripcion:
			"Nivel general de las remuneraciones (extendido) hasta 03/1995 → sin movilidad hasta 12/2001 → índice de salarios INDEC (anual) hasta 12/2006 → aumentos generales desde 1/2007.",
		generaTramos: (fechaInicial) => {
			const fi = dayjs(fechaInicial, "DD/MM/YYYY");
			const tramos: MovilidadCriterio[] = [];
			if (fi.isValid() && fi.isBefore(dayjs("1995-04-01"))) {
				tramos.push({ indiceMovilidad: "ngr_extendido", fechaDesde: fechaInicial });
				tramos.push({ indiceMovilidad: "sin_movilidad", fechaDesde: "01/04/1995" });
			} else if (fi.isValid() && fi.isBefore(dayjs("2002-01-01")))
				tramos.push({ indiceMovilidad: "sin_movilidad", fechaDesde: fechaInicial });
			tramos.push({
				indiceMovilidad: "badaro_isal",
				fechaDesde: fi.isValid() && fi.isAfter(dayjs("2002-01-01")) ? fechaInicial : "01/01/2002",
			});
			tramos.push({ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/01/2007" });
			return tramos;
		},
	},
	{
		value: "torelli",
		label: "Recomposición Ley 27.426 — Torelli",
		descripcion: "Aumentos generales hasta 12/2020 → recomposición Torelli en 1/2021 (salto único) → aumentos generales desde 2/2021.",
		generaTramos: (fechaInicial) => [
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: fechaInicial },
			{ indiceMovilidad: "recomposicion_ley_27426", fechaDesde: "01/01/2021" },
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/02/2021" },
		],
	},
	{
		value: "continuidad",
		label: "Continuidad Ley 27.426",
		descripcion: "Aumentos generales hasta 1/2020 → Ley 27.426 mes a mes (2/2020 - 1/2021) → aumentos generales desde 2/2021.",
		generaTramos: (fechaInicial) => [
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: fechaInicial },
			{ indiceMovilidad: "ley_27426_diferido_6_meses", fechaDesde: "01/02/2020" },
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/02/2021" },
		],
	},
	{
		value: "cortes",
		label: "Precedente Cortes, Leonardo Evaristo",
		descripcion:
			"Aumentos generales hasta 12/2020 → recomposición Torelli en 1/2021 → aumento Marzo 2021 (segundo semestre 2020) → IPC trimestral retrasado 3 meses (4/2021 - 3/2024) → aumentos generales desde 4/2024.",
		generaTramos: (fechaInicial) => [
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: fechaInicial },
			{ indiceMovilidad: "recomposicion_ley_27426", fechaDesde: "01/01/2021" },
			{ indiceMovilidad: "aumento_mar_2021_sem2_2020", fechaDesde: "01/02/2021" },
			{ indiceMovilidad: "ipc_trimestral_retrasado_3m", fechaDesde: "01/04/2021" },
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/04/2024" },
		],
	},
	// ── Movilidad 2021-2024: "Galletta" (CFSS Sala II, 13/11/2026) y "Aguirre" (Sala III, 5/11/2026) ──────────────
	// Galletta ordena la ley 27.426 "de manera continua desde enero de 2021 hasta junio de 2024 inclusive, para empalmar
	// a partir de allí con el régimen actual (decreto 274/2024)". Queda un solo patrón, el del fallo tal como fue dictado
	// (da lo mismo que BlueCorp mes a mes, validado el 23/11/2026, ver law-analytics-server/docs/PREVISIONAL_RETROACTIVO.md).
	// Las demás lecturas del empalme (sin recomposición, art. 4 del DNU, empalme 70/30 de julio, piso trimestral) se arman
	// criterio por criterio; el empalme de abril-junio lo resolvió después la misma Sala en "Amayo".
	// `noInferiorAlPercibido`: cons. V de Galletta, la pauta "en modo alguno puede resultar en un haber inferior al que
	// hubiera correspondido por la aplicación de las disposiciones vigentes" (BlueCorp no tiene esa opción: para
	// comparar con una planilla de BlueCorp hay que destildarla).
	{
		value: "galletta",
		label: "Precedente Galletta — Ley 27.426 hasta 6/2024",
		descripcion:
			"Aumentos generales hasta 12/2020 → recomposición Torelli en 1/2021 → Ley 27.426 (IPC+RIPTE) hasta 6/2024, en lugar de la ley 27.609 → aumentos generales (decreto 274/24) desde 7/2024. En abril y mayo de 2024 el haber no aumenta y en junio sube 45,88 %. Es el fallo tal como fue dictado. Las variantes (sin recomposición, art. 4 del DNU 274/24, empalme de julio, piso trimestral) se arman criterio por criterio. En BlueCorp: «Galletta, Sala II (27426 desde 01/2021, con recomposición 2020 a enero 2021)».",
		generaTramos: (fechaInicial) => [
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: fechaInicial },
			{ indiceMovilidad: "recomposicion_ley_27426", fechaDesde: "01/01/2021" },
			{ indiceMovilidad: "ley_27426_diferido_6_meses", fechaDesde: "01/02/2021" },
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/07/2024" },
		],
		noInferiorAlPercibido: true, // 4 y 5/2024 quedan por debajo de lo cobrado
	},
	{
		// CFSS Sala III, "Aguirre" (5/11/2026); la mayoría de "Pena" (Sala I, 17/11/2026) sigue la misma pauta.
		value: "aguirre",
		label: "Precedente Aguirre — IPC trimestral en marzo y junio de 2024",
		descripcion:
			"Aumentos generales hasta 2/2024; en marzo de 2024 el IPC de octubre-diciembre de 2023 (53,29 %) en lugar del aumento de la ley 27.609, abril y mayo sin aumento, y en junio el IPC de enero-marzo de 2024 (51,62 %) → aumentos generales desde 7/2024. Es también la pauta de la mayoría en Pena. En BlueCorp: «Aguirre, Jorge Alberto (trimestral)».",
		generaTramos: (fechaInicial) => [
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: fechaInicial },
			{ indiceMovilidad: "aguirre_ipc_trimestral", fechaDesde: "01/03/2024" },
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/07/2024" },
		],
		noInferiorAlPercibido: true, // 4 y 5/2024 quedan por debajo de lo cobrado
	},
	{
		// CFSS Sala II, "Amayo" (27/11/2026, CSS 52680/2025), punto 5° del resolutorio: el empalme del art. 4 del DNU con
		// la ley 27.426 en junio (apartado III) más la diferencia de enero-marzo de 2024 sobre el haber de marzo (IV).
		value: "amayo",
		label: "Precedente Amayo — empalme de junio de 2024 con la diferencia de enero-marzo",
		descripcion:
			"Recomposición de enero de 2021 y Ley 27.426 hasta 3/2024; en abril, mayo y junio de 2024 los aumentos del art. 4 del DNU 274/24; en junio, además, el 45,88 % de la Ley 27.426 y la diferencia de enero-marzo de 2024 (49,86 % de la Ley 27.426 contra lo que dio el decreto en abril y mayo), calculada sobre el haber de marzo → aumentos generales desde 7/2024. Toma el haber recompuesto de enero de 2021 como base. Sin contraste con BlueCorp ni con planillas: todavía no hay liquidaciones con esta pauta.",
		generaTramos: (fechaInicial) => [
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: fechaInicial },
			{ indiceMovilidad: "recomposicion_ley_27426", fechaDesde: "01/01/2021" },
			{ indiceMovilidad: "ley_27426_diferido_6_meses", fechaDesde: "01/02/2021" },
			{ indiceMovilidad: "amayo_art4_dnu_27426_junio_y_diferencia", fechaDesde: "01/04/2024" },
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/07/2024" },
		],
		noInferiorAlPercibido: true, // en haberes bajos, 6 a 11/2022 quedan apenas por debajo de lo cobrado
	},
	{
		// La misma pauta sin incorporar la recomposición de enero y febrero de 2021 al haber: la Ley 27.426 arranca en
		// 3/2021 sobre el haber oficial. El fallo no define cuál de las dos bases corresponde.
		value: "amayo_sin_recomposicion",
		label: "Precedente Amayo — sin incorporar la recomposición de 2021",
		descripcion:
			"Aumentos generales hasta 2/2021 y Ley 27.426 de 3/2021 a 3/2024; en abril, mayo y junio de 2024 los aumentos del art. 4 del DNU 274/24; en junio, además, el 45,88 % de la Ley 27.426 y la diferencia de enero-marzo de 2024 sobre el haber de marzo → aumentos generales desde 7/2024. Hasta 5/2024 el haber queda por debajo de lo cobrado: la diferencia aparece en junio de 2024.",
		generaTramos: (fechaInicial) => [
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: fechaInicial },
			{ indiceMovilidad: "ley_27426_diferido_6_meses", fechaDesde: "01/03/2021" },
			{ indiceMovilidad: "amayo_art4_dnu_27426_junio_y_diferencia", fechaDesde: "01/04/2024" },
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/07/2024" },
		],
		noInferiorAlPercibido: true, // de 3/2021 a 5/2024 queda por debajo de lo cobrado
	},
];

// Detecta el patrón a partir de los criterios actuales (solo por estructura de índices, ignorando fechas).
// Devuelve "personalizado" si la combinación no matchea ningún patrón conocido.
const detectarPatron = (criterios: MovilidadCriterio[]): string => {
	if (!Array.isArray(criterios) || criterios.length === 0) return "personalizado";
	const indices = criterios.map((c) => c?.indiceMovilidad);
	if (indices.length === 1 && indices[0] === "aumentos_generales_anses") return "aumentos_generales";
	if (indices[0] === "ngr_extendido" && indices.slice(-2).join() === "badaro_isal,aumentos_generales_anses" && indices.length <= 4)
		return "sanchez_badaro";
	if (indices[indices.length - 1] === "aumentos_generales_anses" && indices[indices.length - 2] === "badaro_isal" && indices.length <= 3)
		return "badaro";
	if (
		indices.length === 3 &&
		indices[0] === "aumentos_generales_anses" &&
		indices[1] === "recomposicion_ley_27426" &&
		indices[2] === "aumentos_generales_anses"
	)
		return "torelli";
	if (
		indices.length === 3 &&
		indices[0] === "aumentos_generales_anses" &&
		indices[1] === "ley_27426_diferido_6_meses" &&
		indices[2] === "aumentos_generales_anses"
	)
		// la misma estructura con la ley 27.426 desde 2021 es Galletta sin recomposición: se arma criterio por criterio
		return String(criterios[1]?.fechaDesde || "").endsWith("/2021") ? "personalizado" : "continuidad";
	if (
		indices.length === 5 &&
		indices[0] === "aumentos_generales_anses" &&
		indices[1] === "recomposicion_ley_27426" &&
		indices[2] === "aumento_mar_2021_sem2_2020" &&
		indices[3] === "ipc_trimestral_retrasado_3m" &&
		indices[4] === "aumentos_generales_anses"
	)
		return "cortes";
	if (indices.join() === "aumentos_generales_anses,recomposicion_ley_27426,ley_27426_diferido_6_meses,aumentos_generales_anses")
		return "galletta";
	const G = "aumentos_generales_anses";
	const R = "recomposicion_ley_27426";
	const L = "ley_27426_diferido_6_meses";
	const porEstructura: Record<string, string> = {
		[[G, "aguirre_ipc_trimestral", G].join()]: "aguirre",
		[[G, R, L, "amayo_art4_dnu_27426_junio_y_diferencia", G].join()]: "amayo",
		[[G, L, "amayo_art4_dnu_27426_junio_y_diferencia", G].join()]: "amayo_sin_recomposicion",
	};
	if (porEstructura[indices.join()]) return porEstructura[indices.join()];
	return "personalizado";
};

interface MovilidadCriterio {
	indiceMovilidad: string;
	fechaDesde: string;
	porcentaje?: number;
}

interface ThirdFormProps {
	formField: any;
}

export default function ThirdForm({ formField }: ThirdFormProps) {
	const { criteriosMovilidad } = formField;

	const theme = useTheme();
	const { values, setFieldValue, errors } = useFormikContext<any>();

	const criterios: MovilidadCriterio[] = values[criteriosMovilidad.name] || [];
	const detectado = detectarPatron(criterios);
	const isPersonalizado = detectado === "personalizado";

	const [avanzado, setAvanzado] = useState(isPersonalizado);

	// Auto-inicialización del primer renderizado: si los criterios están vacíos (placeholder)
	// y haberPagadoAl está disponible, populamos con el patrón "aumentos_generales" por default.
	useEffect(() => {
		const sinDatos = criterios.length === 0 || (criterios.length === 1 && !criterios[0]?.indiceMovilidad && !criterios[0]?.fechaDesde);
		const fechaInicial = values.haberReclamadoAl || values.haberPagadoAl;
		if (sinDatos && fechaInicial) {
			const patronDef = PATRONES.find((p) => p.value === "aumentos_generales");
			if (patronDef) {
				setFieldValue(criteriosMovilidad.name, patronDef.generaTramos(fechaInicial));
			}
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// Si el detectado es "personalizado", abrir avanzado automáticamente.
	useEffect(() => {
		if (isPersonalizado) setAvanzado(true);
	}, [isPersonalizado]);

	const handlePatronChange = (nuevoPatron: string) => {
		const patronDef = PATRONES.find((p) => p.value === nuevoPatron);
		if (!patronDef) return;
		const fechaInicial = values.haberReclamadoAl || values.haberPagadoAl || criterios[0]?.fechaDesde || "";
		setFieldValue(criteriosMovilidad.name, patronDef.generaTramos(fechaInicial));
		// cada patrón deja la opción como le corresponde: tildada si el criterio queda por debajo de lo cobrado en algún mes
		setFieldValue("noInferiorAlPercibido", !!patronDef.noInferiorAlPercibido);
	};

	// Selección de criterios que corresponde a los tramos actuales; `heredado` = tramos de antes que no se pueden expresar así
	const fechaInicialTramos = values.haberReclamadoAl || values.haberPagadoAl || criterios[0]?.fechaDesde || "";
	const inicio = periodoDeFecha(fechaInicialTramos);
	const { seleccion, heredado } = seleccionDeTramos(criterios, fechaInicialTramos);

	const handleToggleCriterio = (id: string) => {
		const nueva = seleccion.includes(id) ? seleccion.filter((x) => x !== id) : alTildar(id, seleccion);
		setFieldValue(criteriosMovilidad.name, armarTramos(nueva, fechaInicialTramos));
	};

	const rootError = typeof errors[criteriosMovilidad.name] === "string" ? errors[criteriosMovilidad.name] : null;

	// Catálogo de movilidad del hub: los fallos de BlueCorp y todos los criterios del motor (los mismos que usa el haber
	// reajustado). Si no carga, la pantalla sigue con los patrones y los criterios por período.
	const [catalogo, setCatalogo] = useState<CatalogoMovilidad | null>(null);
	useEffect(() => {
		let vivo = true;
		obtenerCatalogoMovilidad()
			.then((c) => vivo && setCatalogo(c))
			.catch(() => undefined);
		return () => {
			vivo = false;
		};
	}, []);
	const fallosElegibles = (catalogo?.fallos || []).filter((f) => f.soportado);
	const falloActual = catalogo && fechaInicialTramos ? falloDeCriterios(catalogo.fallos, criterios, fechaInicialTramos) : null;
	const [cadena, setCadena] = useState(false);

	const handleFallo = (id: string | null) => {
		const f = fallosElegibles.find((x) => x.id === id);
		if (!f || !fechaInicialTramos) return;
		setFieldValue(criteriosMovilidad.name, tramosACriterios(f.tramos, fechaInicialTramos));
		setFieldValue("noInferiorAlPercibido", false);
		setAvanzado(true);
	};
	const setTramo = (i: number, cambio: Partial<MovilidadCriterio>) =>
		setFieldValue(
			criteriosMovilidad.name,
			criterios.map((c, j) => (j === i ? { ...c, ...cambio } : c)),
		);
	const agregarTramo = () =>
		setFieldValue(criteriosMovilidad.name, [...criterios, { indiceMovilidad: "aumentos_generales_anses", fechaDesde: "" }]);
	const quitarTramo = (i: number) =>
		setFieldValue(
			criteriosMovilidad.name,
			criterios.filter((_, j) => j !== i),
		);

	return (
		<>
			<Typography variant="h5" gutterBottom sx={{ mb: 0.5 }}>
				Criterios Aplicables a la Movilidad
			</Typography>
			<Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
				Elegí el patrón legal que aplica al reclamo. Si tu caso combina criterios de otra manera, armá la combinación criterio por criterio:
				cada uno rige en su período y el resto queda con los aumentos generales de ANSES.
			</Typography>

			{/* Selector visual de patrones */}
			<Stack spacing={1} sx={{ mb: 2 }}>
				{PATRONES.map((p) => {
					const isSelected = detectado === p.value;
					return (
						<Paper
							key={p.value}
							elevation={0}
							onClick={() => handlePatronChange(p.value)}
							sx={{
								p: 2,
								cursor: "pointer",
								border: `1px solid ${isSelected ? theme.palette.primary.main : theme.palette.divider}`,
								bgcolor: isSelected ? alpha(theme.palette.primary.main, 0.04) : "background.paper",
								borderRadius: 1,
								transition: "border-color 0.2s, background-color 0.2s",
								"&:hover": {
									borderColor: theme.palette.primary.main,
								},
							}}
						>
							<Stack direction="row" alignItems="flex-start" spacing={1.5}>
								<Radio checked={isSelected} size="small" sx={{ p: 0, mt: 0.4 }} />
								<Box flex={1}>
									<Typography variant="subtitle2" fontWeight={isSelected ? 600 : 500}>
										{p.label}
									</Typography>
									<Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.25 }}>
										{p.descripcion}
									</Typography>
								</Box>
							</Stack>
						</Paper>
					);
				})}
			</Stack>

			{/* Criterios judiciales con período fijo: la base son los aumentos generales y los períodos no se pueden pisar */}
			<Box sx={{ mb: 2 }}>
				<Button
					variant="text"
					size="small"
					startIcon={<Setting2 size={16} />}
					onClick={() => setAvanzado(!avanzado)}
					disabled={isPersonalizado}
				>
					{avanzado ? "Ocultar" : "Armar"} la combinación criterio por criterio
				</Button>
			</Box>

			<Collapse in={avanzado || isPersonalizado}>
				<Box>
					{rootError && (
						<Alert severity="error" sx={{ mb: 2 }}>
							{rootError as string}
						</Alert>
					)}
					{falloActual && (
						<Alert severity="info" sx={{ mb: 2 }}>
							Movilidad del fallo «{falloActual.nombre}»{falloActual.tribunal ? ` (${falloActual.tribunal})` : ""}, del catálogo.
						</Alert>
					)}
					{heredado && !falloActual && !cadena && (
						<Alert severity="warning" sx={{ mb: 2 }}>
							Este cálculo trae tramos cargados con fechas a mano o con índices que ya no se ofrecen. Se conservan tal cual; si elegís un
							patrón o tildás un criterio, se rearman con los períodos fijos.
						</Alert>
					)}
					<Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
						La base son los aumentos generales de ANSES. Cada criterio rige completo en su período; los meses que ninguno cubre quedan con
						los aumentos generales. Dos criterios cuyos períodos se pisan no se pueden elegir juntos. Los que resuelven el empalme de 2024
						(art. 4 del DNU, con o sin la diferencia de Amayo, y empalme de julio) traen tildada la ley 27.426, porque van sobre ella.
					</Typography>
					{!inicio && (
						<Alert severity="info" sx={{ mb: 2 }}>
							Cargá primero la fecha del haber reclamado para ver qué criterios aplican.
						</Alert>
					)}
					<Stack spacing={0.5}>
						{inicio &&
							CRITERIOS_POR_PERIODO.map((c) => {
								const elegido = seleccion.includes(c.id);
								const motivo = elegido ? null : motivoNoElegible(c.id, seleccion, inicio);
								const periodo = periodoDelCriterio(c, inicio);
								return (
									<Paper
										key={c.id}
										elevation={0}
										sx={{
											px: 1.5,
											py: 0.75,
											border: `1px solid ${elegido ? theme.palette.primary.main : theme.palette.divider}`,
											bgcolor: elegido ? alpha(theme.palette.primary.main, 0.04) : "background.paper",
											borderRadius: 1,
											opacity: motivo ? 0.6 : 1,
										}}
									>
										<FormControlLabel
											sx={{ alignItems: "flex-start", m: 0, width: "100%" }}
											control={
												<Checkbox
													size="small"
													sx={{ p: 0.5, mr: 1 }}
													checked={elegido}
													disabled={!!motivo}
													onChange={() => handleToggleCriterio(c.id)}
													inputProps={{ "aria-label": c.label }}
												/>
											}
											label={
												<Box>
													<Typography variant="subtitle2" fontWeight={elegido ? 600 : 500}>
														{periodo ? `${periodo} · ` : ""}
														{c.label}
													</Typography>
													<Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
														{c.fallo}
														{motivo ? ` — ${motivo}` : ""}
													</Typography>
												</Box>
											}
										/>
									</Paper>
								);
							})}
					</Stack>

					<Typography variant="subtitle2" sx={{ mt: 2, mb: 0.5 }}>
						Cómo queda la movilidad del haber reclamado
					</Typography>
					{resumenDeTramos(criterios).map((t, i) => (
						<Typography key={i} variant="body2" color="text.secondary">
							{t.rango}: {nombreIndiceMovilidad(t.indice)}
						</Typography>
					))}
				</Box>
			</Collapse>

			{catalogo && (
				<Box sx={{ mt: 2 }}>
					<Typography variant="subtitle1" sx={{ mb: 0.5 }}>
						Otros fallos de movilidad
					</Typography>
					<Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
						Los fallos del catálogo (los mismos que ofrece el haber reajustado) arman la cadena de índices completa desde el haber inicial.
						Si la sentencia combina los índices de otra manera, armá la cadena tramo por tramo.
					</Typography>
					<Autocomplete
						size="small"
						options={fallosElegibles}
						getOptionLabel={(f) => (f.tribunal ? `${f.nombre} — ${f.tribunal}` : f.nombre)}
						value={falloActual && fallosElegibles.includes(falloActual) ? falloActual : null}
						onChange={(_, f) => handleFallo(f ? f.id : null)}
						disabled={!fechaInicialTramos}
						renderInput={(params) => <TextField {...params} placeholder="Buscar un fallo (Trosarelli, Gimenez, Alcaraz…)" />}
						isOptionEqualToValue={(a, b) => a.id === b.id}
						noOptionsText="Sin fallos con ese nombre"
					/>
					<Button variant="text" size="small" startIcon={<Setting2 size={16} />} sx={{ mt: 1 }} onClick={() => setCadena(!cadena)}>
						{cadena ? "Ocultar" : "Armar"} la cadena de índices tramo por tramo
					</Button>
					<Collapse in={cadena}>
						<Stack spacing={1} sx={{ mt: 1 }}>
							{criterios.map((c, i) => (
								<Stack key={i} direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
									<Box sx={{ width: { xs: "100%", sm: 160 } }}>
										<DateInputField name={`${criteriosMovilidad.name}[${i}].fechaDesde`} />
									</Box>
									<Autocomplete
										size="small"
										sx={{ flex: 1 }}
										options={catalogo.criterios}
										getOptionLabel={(o) => o.label}
										value={catalogo.criterios.find((o) => o.value === c.indiceMovilidad) || null}
										onChange={(_, o) => o && setTramo(i, { indiceMovilidad: o.value })}
										isOptionEqualToValue={(a, b) => a.value === b.value}
										renderInput={(params) => <TextField {...params} placeholder="Índice desde esa fecha" />}
									/>
									<IconButton aria-label="Quitar el tramo" size="small" onClick={() => quitarTramo(i)} disabled={criterios.length <= 1}>
										<Trash size={16} />
									</IconButton>
								</Stack>
							))}
							<Box>
								<Button size="small" startIcon={<Add size={16} />} onClick={agregarTramo}>
									Agregar un tramo
								</Button>
							</Box>
							<Typography variant="caption" color="text.secondary">
								Cada tramo rige desde su fecha hasta el día anterior al siguiente; el último sigue hasta el final del cálculo.
							</Typography>
						</Stack>
					</Collapse>
				</Box>
			)}

			<Divider sx={{ my: 3 }} />

			<Typography variant="h6" gutterBottom>
				Particularidades del haber reclamado
			</Typography>
			<FormControlLabel
				control={<Checkbox checked={!!values.zonaAustral} onChange={(e) => setFieldValue("zonaAustral", e.target.checked)} />}
				label="Bonificación por zona austral (las sumas fijas y el haber máximo se multiplican por 1,4)"
			/>
			<FormControlLabel
				sx={{ display: "flex", mt: 0.5 }}
				control={
					<Checkbox checked={!!values.noInferiorAlPercibido} onChange={(e) => setFieldValue("noInferiorAlPercibido", e.target.checked)} />
				}
				label="El haber reclamado no puede ser inferior al percibido"
			/>
			<Typography variant="caption" color="text.secondary" sx={{ display: "block", ml: 4, mb: 1 }}>
				Si en algún mes el criterio elegido da un haber menor que el que se cobró, se toma el haber percibido: ese mes queda sin diferencia
				en lugar de restar del total. Usalo cuando la sentencia dice que el reajuste no puede disminuir el haber (por ejemplo, Galletta). Si
				lo dejás destildado, los meses en que el reclamado es menor se descuentan del capital. El resultado te avisa en qué meses pasó.
			</Typography>
			{values.prestacion === "pension_derivada" && (
				<Grid container spacing={2.5} sx={{ mt: 0.5 }}>
					<Grid item xs={12} md={6}>
						<InputLabel>Fecha de fallecimiento del causante</InputLabel>
						<DateInputField name="pensionFecha" />
						<FormHelperText>Desde ese mes el haber reclamado se multiplica por el porcentaje de la pensión.</FormHelperText>
					</Grid>
					<Grid item xs={12} md={6}>
						<InputLabel>Porcentaje de la pensión</InputLabel>
						<NumberField
							allowNegative={false}
							decimalScale={2}
							fullWidth
							placeholder="70"
							name="pensionPorcentaje"
							InputProps={{ endAdornment: "%" }}
						/>
						<FormHelperText>Dejalo vacío si el haber reclamado ya es el de la pensión.</FormHelperText>
					</Grid>
				</Grid>
			)}
		</>
	);
}
