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
	criteriosOfrecidos,
	motivoNoElegible,
	periodoDeFecha,
	periodoDelCriterio,
	resumenDeTramos,
	seleccionDeTramos,
} from "./formModel/criteriosPorPeriodo";
import NumberField from "components/UI/NumberField";
import { AYUDA_ZONA_AUSTRAL, nombreIndiceMovilidad, obtenerCatalogoMovilidad } from "services/previsionalService";
import type { CatalogoMovilidad } from "services/previsionalService";
import { falloDeCriterios, tramosACriterios } from "./formModel/fallosMovilidad";
import { detectarPatron, PATRONES, patronesDelCatalogo, patronesOfrecidos } from "./formModel/patronesMovilidad";
import { useCatalogoMovilidad } from "./formModel/catalogoMovilidad";

// Los patrones son datos: viven en formModel/patronesMovilidad.ts (copia de fábrica) y los sirve el hub.
export { PATRONES };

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
	// los patrones del asistente ya están arriba como tarjetas: acá van los demás fallos que el panel tiene habilitados
	const fallosElegibles = (catalogo?.fallos || []).filter((f) => f.soportado && !f.destacado);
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

			{catalogo && (
				<Box sx={{ mt: 2 }}>
					<Typography variant="subtitle1" sx={{ mb: 0.5 }}>
						Otros fallos de movilidad
					</Typography>
					<Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
						Los fallos del catálogo (los mismos que ofrece el haber reajustado) arman la cadena de índices completa desde el haber inicial.
						Si la sentencia combina los índices de otra manera, armá la cadena tramo por tramo con los índices habilitados.
					</Typography>
					{fallosElegibles.length > 0 && (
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
					)}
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
				label={AYUDA_ZONA_AUSTRAL}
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
			{(values.prestacion === "pension_directa" || values.prestacion === "pension_derivada") && <CambiosCoparticipes />}
		</>
	);
}

/** Bajas de copartícipes de la pensión (art. 98): porcentaje del haber cargado y porcentaje nuevo desde cada mes. */
function CambiosCoparticipes() {
	const { values, setFieldValue } = useFormikContext<any>();
	const cambios: { desde: string; porcentaje: string | number }[] = values.coparticipesCambios || [];
	return (
		<Box sx={{ mt: 2.5 }}>
			<Typography variant="subtitle1" gutterBottom>
				Cambios en los copartícipes
			</Typography>
			<Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
				Si cargaste la pensión entera (cónyuge e hijos) y en el período algún hijo dejó de cobrar, indicá el porcentaje con que están
				calculados los haberes cargados y el porcentaje nuevo desde cada cambio (por ejemplo, 90 % y 70 % desde 09/2018). El haber percibido
				y el reclamado pasan al porcentaje nuevo desde ese mes. Si cargás los percibidos mes a mes, solo cambia el reclamado.
			</Typography>
			{cambios.length > 0 && (
				<Grid container spacing={2.5} sx={{ mb: 1 }}>
					<Grid item xs={12} md={5}>
						<InputLabel>Porcentaje de los haberes cargados</InputLabel>
						<NumberField
							allowNegative={false}
							decimalScale={2}
							fullWidth
							placeholder="90"
							name="coparticipesInicial"
							InputProps={{ endAdornment: "%" }}
						/>
					</Grid>
				</Grid>
			)}
			{cambios.map((_, i) => (
				<Grid container spacing={2.5} key={i} sx={{ mb: 1 }} alignItems="flex-end">
					<Grid item xs={12} md={5}>
						<InputLabel>Primer mes con el porcentaje nuevo</InputLabel>
						<DateInputField name={`coparticipesCambios[${i}].desde`} />
						<FormHelperText>Se toma el mes de la fecha.</FormHelperText>
					</Grid>
					<Grid item xs={12} md={5}>
						<InputLabel>Porcentaje nuevo</InputLabel>
						<NumberField
							allowNegative={false}
							decimalScale={2}
							fullWidth
							placeholder="70"
							name={`coparticipesCambios[${i}].porcentaje`}
							InputProps={{ endAdornment: "%" }}
						/>
						<FormHelperText>&nbsp;</FormHelperText>
					</Grid>
					<Grid item xs={12} md={2}>
						<IconButton
							aria-label="Quitar cambio"
							onClick={() =>
								setFieldValue(
									"coparticipesCambios",
									cambios.filter((__, j) => j !== i),
								)
							}
						>
							<Trash size={18} />
						</IconButton>
						<FormHelperText>&nbsp;</FormHelperText>
					</Grid>
				</Grid>
			))}
			<Button
				size="small"
				startIcon={<Add size={16} />}
				onClick={() => setFieldValue("coparticipesCambios", [...cambios, { desde: "", porcentaje: "" }])}
			>
				Agregar un cambio de porcentaje
			</Button>
		</Box>
	);
}
