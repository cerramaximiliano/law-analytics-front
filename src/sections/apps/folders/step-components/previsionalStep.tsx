import React, { useEffect, useMemo, useState } from "react";
import {
	Autocomplete,
	Box,
	Button,
	Checkbox,
	Chip,
	DialogContent,
	FormControlLabel,
	FormHelperText,
	Grid,
	InputLabel,
	Link,
	MenuItem,
	Stack,
	TextField,
	Typography,
} from "@mui/material";
import { Add, TickCircle } from "iconsax-react";
import { alpha, useTheme } from "@mui/material/styles";
import { getIn, useFormikContext } from "formik";
import { BRAND_BLUE } from "themes/dashboardTokens";
import { LEYES_PREVISIONALES, PROCESOS_PREVISIONALES } from "utils/datosCaso";
import { useTeam } from "contexts/TeamContext";
import { getTeamAssignees, TeamAssignee } from "utils/teamAssignees";
import { getPrevisionalPack, consultarCuilAnses, AnsesPack } from "api/anses";
import { RUTA_PACK } from "utils/previsionalPack";
import { avisoCuil, cuilValido, formatearCuil, soloDigitos } from "utils/etapaPreviaAlta";
import { enlaceEtapaPrevia } from "pages/apps/folders/details/tabParams";
import iconoAnses from "assets/images/logos/logo_anses_icono.svg";

/**
 * Paso «Etapa previa» del alta manual de una carpeta (17/12/2026). Ofrece lo mismo que la sección «Etapa previa» de
 * Información General: mediación y etapa administrativa (seguimiento de Mi ANSES o ANSES carga manual). Cada opción
 * abre sus campos. Todo es opcional. Valores: `etapa` (qué se eligió), `preFolder` (mediación), `miAnsesAlta`,
 * `previsional.*` (ANSES carga manual) y `responsablesAlta`; AddFolder los manda al crear la carpeta.
 * `sugerirAnses`: la cuenta trabaja previsional → «ANSES carga manual» viene elegida.
 */
const PrevisionalStep = ({ sugerirAnses = false }: { sugerirAnses?: boolean }) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const { values, setFieldValue, setFieldError, errors, touched } = useFormikContext<any>();
	// Al corregir un campo, su error se va enseguida (la validación completa corre al tocar «Crear»).
	const cambiar = (campo: string, v: string) => {
		setFieldValue(campo, v, false);
		if (getIn(errors, campo)) setFieldError(campo, undefined);
	};
	const { isTeamMode, activeTeam, canEditResponsables } = useTeam();
	const [pack, setPack] = useState<AnsesPack | null>(null);
	useEffect(() => {
		let vivo = true;
		getPrevisionalPack()
			.then((p) => vivo && setPack(p))
			.catch(() => vivo && setPack(null));
		return () => {
			vivo = false;
		};
	}, []);
	// La primera vez que se entra al paso: en una cuenta previsional, «ANSES carga manual» ya viene elegida.
	useEffect(() => {
		if (!values.etapa) setFieldValue("etapa", { mediacion: false, miAnses: false, manual: sugerirAnses }, false);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);
	const etapa = values.etapa || {};
	const alternar = (k: "mediacion" | "miAnses" | "manual") => setFieldValue("etapa", { ...etapa, [k]: !etapa[k] }, false);
	const ofreceMiAnses = !!pack && (pack.activo || pack.enVenta);
	const miAnsesListo = !!pack && pack.activo && pack.disponibles > 0;
	// Sin lugar en el pack (o sin pack) los campos de la clave no se muestran: el asistente no los valida ni los envía.
	// Sin esto, elegir Mi ANSES dejaba el alta trabada en un error de un campo que no se ve.
	useEffect(() => {
		if (getIn(values, "miAnsesAlta.habilitado") !== miAnsesListo) setFieldValue("miAnsesAlta.habilitado", miAnsesListo, false);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [miAnsesListo]);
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

	const seccionSx = { p: 1.75, border: `1px solid ${theme.palette.divider}`, borderRadius: 1.5 };
	const opcion = (k: "mediacion" | "miAnses" | "manual", label: string, anses = false) => {
		const on = !!etapa[k];
		return (
			<Button
				size="small"
				variant={on ? "contained" : "outlined"}
				startIcon={on ? <TickCircle size={16} /> : <Add size={16} />}
				onClick={() => alternar(k)}
				aria-pressed={on}
				data-testid={`alta-etapa-${k}`}
				sx={{ textTransform: "none", boxShadow: "none" }}
			>
				<Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
					{anses && <img src={iconoAnses} alt="" style={{ width: 16, height: 16 }} />}
					{label}
				</Box>
			</Button>
		);
	};

	const valor = (campo: string): string => getIn(values, campo) ?? "";
	// CUIL de Mi ANSES: avisa apenas están los 11 números y, al salir del campo, también si quedó incompleto.
	const [cuilVisitado, setCuilVisitado] = useState(false);
	const avisoCuilAlta = avisoCuil(getIn(values, "miAnsesAlta.cuil"), cuilVisitado);
	// Apenas el CUIL está completo se pregunta si ya está vinculado en otra carpeta: un CUIL va en una sola, y avisarlo
	// acá evita crear una carpeta que después no se puede vincular. Si la consulta falla, el alta sigue y avisa el hub.
	const cuilAlta = soloDigitos(getIn(values, "miAnsesAlta.cuil"));
	const yaVinculado = getIn(values, "miAnsesAlta.yaVinculado") as
		| { cuil: string; mensaje: string; folderId?: string | null }
		| null
		| undefined;
	const cuilRepetido = yaVinculado && yaVinculado.cuil === cuilAlta ? yaVinculado : null;
	useEffect(() => {
		if (!etapa.miAnses || !miAnsesListo || !cuilValido(cuilAlta)) return;
		if (yaVinculado && yaVinculado.cuil === cuilAlta) return;
		let vigente = true;
		consultarCuilAnses(cuilAlta)
			.then((r) => {
				if (!vigente) return;
				setFieldValue(
					"miAnsesAlta.yaVinculado",
					r.vinculado
						? {
								cuil: cuilAlta,
								mensaje: r.message || "Ese CUIL ya está vinculado a Mi ANSES en otra carpeta.",
								folderId: r.carpeta?.folderId || null,
						  }
						: null,
					true,
				);
			})
			.catch(() => undefined);
		return () => {
			vigente = false;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [cuilAlta, etapa.miAnses, miAnsesListo]);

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
						¿Qué hubo antes del juicio?
					</Typography>
					<Typography sx={{ fontSize: "0.82rem", color: "text.secondary", lineHeight: 1.5, textWrap: "pretty" }}>
						Sumá lo que el caso haya tenido antes del juicio. Todo es opcional: queda en la carpeta, en Información general → Etapa previa,
						y lo podés completar después.
					</Typography>
				</Stack>

				<Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems="stretch" data-testid="alta-etapa-opciones">
					<Box sx={{ flex: 1, p: 1.75, border: `1px solid ${theme.palette.divider}`, borderRadius: 1.5 }}>
						<Typography sx={grupoSx}>Mediación</Typography>
						<Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1.25 }}>
							Mediación prejudicial o conciliación previa.
						</Typography>
						{opcion("mediacion", "Agregar mediación")}
					</Box>
					<Box sx={{ flex: 1, p: 1.75, border: `1px solid ${theme.palette.divider}`, borderRadius: 1.5 }}>
						<Typography sx={grupoSx}>Etapa administrativa</Typography>
						<Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1.25 }}>
							{ofreceMiAnses
								? "Trámites ante organismos: con seguimiento automático o cargados a mano."
								: "Trámites ante organismos, cargados a mano."}
						</Typography>
						<Stack direction="row" flexWrap="wrap" gap={1}>
							{ofreceMiAnses && opcion("miAnses", "Seguimiento de Mi ANSES", true)}
							{opcion("manual", "ANSES carga manual", true)}
						</Stack>
					</Box>
				</Stack>

				{etapa.mediacion && (
					<Stack spacing={1.25} sx={seccionSx} data-testid="alta-mediacion">
						<Typography sx={grupoSx}>Mediación</Typography>
						<Grid container spacing={1.5}>
							<Grid item xs={12} sm={6}>
								{texto("preFolder.memberPreFolder", "Mediador", { placeholder: "Nombre" })}
							</Grid>
							<Grid item xs={12} sm={6}>
								{texto("preFolder.numberPreFolder", "Expediente", { placeholder: "Número" })}
							</Grid>
							<Grid item xs={12} sm={4}>
								{texto("preFolder.initialDatePreFolder", "Inicio", { type: "date", InputLabelProps: { shrink: true } })}
							</Grid>
							<Grid item xs={12} sm={4}>
								{texto("preFolder.finalDatePreFolder", "Cierre", { type: "date", InputLabelProps: { shrink: true } })}
							</Grid>
							<Grid item xs={12} sm={4}>
								{texto("preFolder.amountPreFolder", "Monto de reclamo", { inputMode: "decimal", placeholder: "$" })}
							</Grid>
							<Grid item xs={12}>
								{texto("preFolder.descriptionPreFolder", "Observaciones", { multiline: true, minRows: 2 })}
							</Grid>
						</Grid>
					</Stack>
				)}

				{etapa.miAnses && ofreceMiAnses && (
					<Stack spacing={1.25} sx={seccionSx} data-testid="alta-mi-anses">
						<Typography sx={grupoSx}>Mi ANSES · seguimiento automático</Typography>
						{miAnsesListo ? (
							<>
								<Typography variant="body2" color="text.secondary">
									Con el CUIL y la Clave de la Seguridad Social del cliente, la carpeta trae sola los expedientes, beneficios, historia
									laboral y recibos. Te quedan {pack!.disponibles} de {pack!.maxClientes} clientes del Pack Previsional.
								</Typography>
								<Grid container spacing={1.5}>
									<Grid item xs={12} sm={6}>
										{texto("miAnsesAlta.cuil", "CUIL del cliente", {
											placeholder: "20-12345678-6",
											inputProps: { "data-testid": "alta-miAnsesAlta.cuil", inputMode: "numeric", maxLength: 13 },
											onChange: (e: React.ChangeEvent<HTMLInputElement>) => cambiar("miAnsesAlta.cuil", formatearCuil(e.target.value)),
											onBlur: () => setCuilVisitado(true),
											error: Boolean(avisoCuilAlta || cuilRepetido || error("miAnsesAlta.cuil")),
											helperText:
												avisoCuilAlta || cuilRepetido?.mensaje || error("miAnsesAlta.cuil") || "Solo números: los guiones se ponen solos",
										})}
										{cuilRepetido?.folderId && (
											<Link
												href={enlaceEtapaPrevia(cuilRepetido.folderId)}
												target="_blank"
												rel="noopener"
												variant="caption"
												data-testid="alta-cuil-repetido-carpeta"
												sx={{ display: "inline-block", mt: 0.5 }}
											>
												Abrir esa carpeta
											</Link>
										)}
									</Grid>
									<Grid item xs={12} sm={6}>
										{texto("miAnsesAlta.clave", "Clave de la Seguridad Social", {
											type: "password",
											autoComplete: "new-password",
											placeholder: "Se guarda cifrada",
										})}
									</Grid>
									<Grid item xs={12} sm={6}>
										{texto("miAnsesAlta.frecuenciaDias", "Revisar expedientes", {
											select: true,
											value: getIn(values, "miAnsesAlta.frecuenciaDias") || 7,
											children: [
												<MenuItem key={7} value={7}>
													Cada 7 días
												</MenuItem>,
												<MenuItem key={15} value={15}>
													Cada 15 días
												</MenuItem>,
											],
										})}
									</Grid>
								</Grid>
								<Box>
									<FormControlLabel
										control={
											<Checkbox
												checked={!!getIn(values, "miAnsesAlta.consentimiento")}
												onChange={(e) => cambiar("miAnsesAlta.consentimiento", e.target.checked as any)}
												inputProps={{ "data-testid": "alta-miAnsesAlta.consentimiento" } as any}
											/>
										}
										label={<Typography variant="body2">El titular me autorizó a usar su clave para consultar Mi ANSES.</Typography>}
									/>
									{error("miAnsesAlta.consentimiento") && <FormHelperText error>{error("miAnsesAlta.consentimiento")}</FormHelperText>}
								</Box>
							</>
						) : (
							<Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }} justifyContent="space-between">
								<Typography variant="body2" color="text.secondary">
									{pack?.activo
										? `Ya vinculaste los ${pack.maxClientes} clientes de tu Pack Previsional. Sumá un bloque para vincular más.`
										: "Seguí los expedientes, la historia laboral y las prestaciones de tu cliente. Es parte del Pack Previsional."}
								</Typography>
								<Button variant="outlined" size="small" href={RUTA_PACK} target="_blank" sx={{ textTransform: "none", flexShrink: 0 }}>
									{pack?.activo ? "Sumar un bloque" : "Ver el Pack Previsional"}
								</Button>
							</Stack>
						)}
					</Stack>
				)}

				{etapa.manual && (
					<Stack spacing={2.25} sx={seccionSx} data-testid="alta-anses-manual">
						<Typography sx={grupoSx}>ANSES · carga manual</Typography>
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
					</Stack>
				)}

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
