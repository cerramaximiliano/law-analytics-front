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
} from "@mui/material";
import { Setting2 } from "iconsax-react";
import { useFormikContext } from "formik";
import DateInputField from "components/UI/DateInputField";
import {
	alTildar,
	armarTramos,
	criteriosOfrecidos,
	motivoNoElegible,
	periodoDeFecha,
	periodoDelCriterio,
	resumenDeTramos,
	seleccionDeTramos,
} from "./formModel/criteriosPorPeriodo";
import NumberField from "components/UI/NumberField";
import { nombreIndiceMovilidad } from "services/previsionalService";
import { detectarPatron, PATRONES, patronesDelCatalogo, patronesOfrecidos } from "./formModel/patronesMovilidad";
import { useCatalogoMovilidad } from "./formModel/catalogoMovilidad";

// Los patrones son datos: viven en formModel/patronesMovilidad.ts (copia de fábrica) y los sirve el hub.
export { PATRONES };

interface MovilidadCriterio {
	indiceMovilidad: string;
	fechaDesde: string;
}

interface ThirdFormProps {
	formField: any;
}

export default function ThirdForm({ formField }: ThirdFormProps) {
	const { criteriosMovilidad } = formField;

	const theme = useTheme();
	const { values, setFieldValue, errors } = useFormikContext<any>();

	// el catálogo llega del hub; hasta entonces (o si no responde) rige la copia de fábrica
	useCatalogoMovilidad();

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
			const patronDef = patronesDelCatalogo().find((p) => p.value === "aumentos_generales");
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
		const patronDef = patronesDelCatalogo().find((p) => p.value === nuevoPatron);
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
				{patronesOfrecidos(detectado).map((p) => {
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
					{heredado && (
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
							criteriosOfrecidos(seleccion).map((c) => {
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
