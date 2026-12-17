import React, { useMemo } from "react";
import { Autocomplete, Box, Chip, DialogContent, Grid, InputLabel, Stack, TextField, Typography } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import { getIn, useFormikContext } from "formik";
import { BRAND_BLUE } from "themes/dashboardTokens";
import { LEYES_PREVISIONALES, PROCESOS_PREVISIONALES } from "utils/datosCaso";
import { useTeam } from "contexts/TeamContext";
import { getTeamAssignees, TeamAssignee } from "utils/teamAssignees";

/**
 * Paso «Etapa previa» del alta manual de una carpeta (17/12/2026). Junta en una sola pantalla lo que antes se
 * cargaba después en la carpeta: datos del caso, expediente administrativo, beneficio y responsable. Todo es opcional.
 * Los valores viven en `previsional.*` y `responsablesAlta` del formulario; AddFolder los manda al crear la carpeta.
 */
const PrevisionalStep = () => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const { values, setFieldValue, setFieldError, errors, touched } = useFormikContext<any>();
	// Al corregir un campo, su error se va enseguida (la validación completa corre al tocar «Crear»).
	const cambiar = (campo: string, v: string) => {
		setFieldValue(campo, v, false);
		if (getIn(errors, campo)) setFieldError(campo, undefined);
	};
	const { isTeamMode, activeTeam, canEditResponsables } = useTeam();
	const miembros = useMemo<TeamAssignee[]>(
		() => (isTeamMode && canEditResponsables ? getTeamAssignees(activeTeam, { includeInvitations: true }) : []),
		[isTeamMode, canEditResponsables, activeTeam],
	);

	const fieldSx = {
		"& .MuiInputBase-input": { fontSize: 13 },
		"& .MuiOutlinedInput-notchedOutline": { borderColor: alpha(BRAND_BLUE, isDark ? 0.26 : 0.16) },
		"& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: alpha(BRAND_BLUE, 0.55), borderWidth: 1 },
	};
	const labelSx = { fontSize: "0.78rem", fontWeight: 600, letterSpacing: "-0.005em", color: "text.primary" };
	const grupoSx = {
		fontSize: "0.68rem",
		fontWeight: 600,
		letterSpacing: "0.12em",
		textTransform: "uppercase" as const,
		color: "text.secondary",
	};

	const valor = (campo: string): string => getIn(values, campo) ?? "";
	const error = (campo: string): string | undefined => (getIn(touched, campo) || getIn(errors, campo) ? getIn(errors, campo) : undefined);

	const texto = (campo: string, label: string, props: Record<string, any> = {}) => (
		<Stack spacing={0.75}>
			<InputLabel htmlFor={campo} sx={labelSx}>
				{label}
			</InputLabel>
			<TextField
				id={campo}
				size="small"
				fullWidth
				value={valor(campo)}
				onChange={(e) => cambiar(campo, e.target.value)}
				error={Boolean(error(campo))}
				helperText={error(campo)}
				sx={fieldSx}
				inputProps={{ "data-testid": `alta-${campo}` }}
				{...props}
			/>
		</Stack>
	);

	const sugerido = (campo: string, label: string, opciones: string[]) => (
		<Stack spacing={0.75}>
			<InputLabel htmlFor={campo} sx={labelSx}>
				{label}
			</InputLabel>
			<Autocomplete
				freeSolo
				options={opciones}
				value={valor(campo)}
				inputValue={valor(campo)}
				onInputChange={(_, v) => cambiar(campo, v)}
				renderInput={(params) => <TextField {...params} id={campo} size="small" placeholder="Elegí de la lista o escribí" sx={fieldSx} />}
			/>
		</Stack>
	);

	const responsablesSel: string[] = Array.isArray(values.responsablesAlta) ? values.responsablesAlta : [];

	return (
		<DialogContent sx={{ p: { xs: 1, sm: 2 } }} data-testid="alta-previsional">
			<Stack spacing={2.25}>
				<Stack spacing={0.5}>
					<Box
						sx={{
							display: "inline-flex",
							alignSelf: "flex-start",
							px: 1,
							py: 0.3,
							borderRadius: 0.75,
							bgcolor: alpha(BRAND_BLUE, isDark ? 0.16 : 0.08),
							border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.32 : 0.2)}`,
						}}
					>
						<Typography
							sx={{
								fontSize: "0.62rem",
								fontWeight: 600,
								letterSpacing: "0.14em",
								textTransform: "uppercase",
								color: BRAND_BLUE,
								lineHeight: 1,
							}}
						>
							Etapa previa
						</Typography>
					</Box>
					<Typography sx={{ fontSize: "1rem", fontWeight: 600, letterSpacing: "-0.015em", color: "text.primary" }}>
						ANSES · carga manual
					</Typography>
					<Typography sx={{ fontSize: "0.82rem", color: "text.secondary", lineHeight: 1.5, textWrap: "pretty" }}>
						Datos del caso, beneficio y expediente administrativo. Todo es opcional: queda en la carpeta, en Etapa previa → «ANSES carga
						manual».
					</Typography>
				</Stack>

				<Stack spacing={1.25}>
					<Typography sx={grupoSx}>Datos del caso</Typography>
					<Grid container spacing={1.5}>
						<Grid item xs={12} sm={6}>
							{sugerido("previsional.caso.proceso", "Tipo de proceso", PROCESOS_PREVISIONALES)}
						</Grid>
						<Grid item xs={12} sm={6}>
							{sugerido("previsional.caso.ley", "Ley aplicable", LEYES_PREVISIONALES)}
						</Grid>
						<Grid item xs={12} sm={4}>
							{texto("previsional.caso.referente", "Referente")}
						</Grid>
						<Grid item xs={12} sm={4}>
							{texto("previsional.caso.dni", "DNI", { inputMode: "numeric", placeholder: "Solo números" })}
						</Grid>
						<Grid item xs={12} sm={4}>
							{texto("previsional.caso.cuil", "CUIL", { inputMode: "numeric", placeholder: "20-12345678-6" })}
						</Grid>
					</Grid>
				</Stack>

				<Stack spacing={1.25}>
					<Typography sx={grupoSx}>Beneficio</Typography>
					<Grid container spacing={1.5}>
						<Grid item xs={12} sm={6}>
							{texto("previsional.beneficio.nroBenef", "Número de beneficio")}
						</Grid>
						<Grid item xs={12} sm={6}>
							{texto("previsional.beneficio.tipo", "Tipo", { placeholder: "Jubilación, pensión, PUAM…" })}
						</Grid>
					</Grid>
				</Stack>

				<Stack spacing={1.25}>
					<Typography sx={grupoSx}>Expediente administrativo</Typography>
					<Grid container spacing={1.5}>
						<Grid item xs={12} sm={6}>
							{texto("previsional.expediente.numero", "Número de expediente")}
						</Grid>
						<Grid item xs={12} sm={6}>
							{texto("previsional.expediente.tramite", "Tipo de trámite", { placeholder: "Reclamo administrativo, reajuste…" })}
						</Grid>
						<Grid item xs={12} sm={6}>
							{texto("previsional.expediente.estadoTexto", "Estado")}
						</Grid>
						<Grid item xs={12} sm={6}>
							{texto("previsional.expediente.fechaAlta", "Fecha de inicio", { type: "date", InputLabelProps: { shrink: true } })}
						</Grid>
					</Grid>
				</Stack>

				{miembros.length > 0 && (
					<Stack spacing={1.25}>
						<Typography sx={grupoSx}>Responsable</Typography>
						<Autocomplete
							multiple
							options={miembros}
							getOptionLabel={(m) => m.name}
							isOptionEqualToValue={(a, b) => a.id === b.id}
							value={miembros.filter((m) => responsablesSel.includes(m.id))}
							onChange={(_, sel) =>
								setFieldValue(
									"responsablesAlta",
									sel.map((m) => m.id),
									false,
								)
							}
							renderTags={(sel, getTagProps) =>
								sel.map((m, i) => <Chip size="small" label={m.name} {...getTagProps({ index: i })} key={m.id} />)
							}
							renderInput={(params) => (
								<TextField
									{...params}
									size="small"
									placeholder={responsablesSel.length ? "" : "Si no elegís, queda quien crea la carpeta"}
									sx={fieldSx}
								/>
							)}
							data-testid="alta-responsables"
						/>
					</Stack>
				)}
			</Stack>
		</DialogContent>
	);
};

export default PrevisionalStep;
