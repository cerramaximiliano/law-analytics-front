import React, { useEffect, useMemo, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
	Alert,
	Box,
	Button,
	Checkbox,
	Chip,
	CircularProgress,
	Dialog,
	FormControlLabel,
	IconButton,
	InputAdornment,
	Link,
	ListItemText,
	MenuItem,
	Skeleton,
	Stack,
	Switch,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	TextField,
	Tooltip,
	Typography,
	useMediaQuery,
	useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { Add, Bank, CloseCircle, DocumentDownload, InfoCircle, Refresh, SearchNormal1, SearchStatus1, TickCircle } from "iconsax-react";
import { enqueueSnackbar } from "notistack";

import iconoAnses from "assets/images/logos/logo_anses_icono.svg";
import MainCard from "components/MainCard";
import { TablePagination } from "components/third-party/ReactTable";
import { useTeam } from "contexts/TeamContext";
import { BRAND_BLUE, LIVE_GREEN, STALE_AMBER } from "themes/dashboardTokens";
import dayjs from "utils/dayjs-config";
import { readListPrefs, writeListPrefs } from "utils/listPrefs";
import { exportarExcel } from "utils/exportarExcel";
import { getEtapaAdministrativa, getPrevisionalPack } from "api/anses";
import { enlaceEtapaPrevia } from "pages/apps/folders/details/tabParams";
import type { AnsesPack, EtapaAdministrativa, EtapaFila } from "api/anses";
import { EtiquetaChip } from "sections/apps/folders/EtiquetasExpediente";
import AddFolder from "sections/apps/folders/AddFolder";
import AgregarTramiteDialog from "sections/apps/etapa-administrativa/AgregarTramiteDialog";
import EtapaVacia from "sections/apps/etapa-administrativa/EtapaVacia";
import {
	aExportable,
	describirFiltros,
	etiquetasDisponibles,
	fechaCorta,
	filtrar,
	FILTROS_INICIALES,
	hayFiltros,
	MOVIMIENTO,
	ORGANISMO,
	organismosDisponibles,
	origenTexto,
	periodoCorto,
	seguimientoTexto,
	ultimaActividad,
} from "utils/etapaAdministrativa";
import type {
	FiltroMovimiento,
	FiltroRecibos,
	FiltroResultado,
	FiltroSeguimiento,
	FiltrosEtapa,
	OrdenEtapa,
} from "utils/etapaAdministrativa";

// Etapa administrativa (29/12/2026, pedido de Estudio FS Abogados): todas las carpetas con trámites ante un organismo,
// juntas. Hoy el organismo es ANSES (seguimiento de Mi ANSES del Pack Previsional y carga manual); la columna
// «Organismo» queda para sumar otros. La lista la arma el hub con las carpetas que ve quien consulta (propias y del
// equipo); acá se filtra, se pagina y se exporta en el navegador.

const PAGE_SIZE_DEFAULT = 10;
const PREFS_KEY = "la.etapaAdministrativa.list.v1";

// La tilde junto al organismo, como la de PJN o MEV en Mis Carpetas: verde con el seguimiento automático al día,
// ámbar si espera la primera lectura o necesita atención. Sin seguimiento automático no hay tilde.
const TildeSeguimiento = ({ f }: { f: EtapaFila }) => {
	const e = f.seguimiento?.estado;
	if (!e || e === "desvinculado") return null;
	const alDia = e === "al_dia" || e === "leyendo";
	const lectura = fechaCorta(f.seguimiento?.ultimaLectura);
	const titulo = `Seguimiento automático: ${seguimientoTexto(f).toLowerCase()}${lectura ? ` · última lectura ${lectura}` : ""}`;
	return (
		<Tooltip title={titulo}>
			<Box component="span" sx={{ display: "inline-flex", lineHeight: 0 }} data-testid={alDia ? "etapa-tilde-ok" : "etapa-tilde-atencion"}>
				{alDia ? <TickCircle size={14} variant="Bold" color={LIVE_GREEN} /> : <InfoCircle size={14} variant="Bold" color={STALE_AMBER} />}
			</Box>
		</Tooltip>
	);
};

// Logo del organismo, en el mismo recuadro que usan los poderes judiciales en Mis Carpetas. Un organismo nuevo se
// suma acá; sin logo se muestra el ícono genérico.
const LOGOS_ORGANISMO: Record<string, string> = { anses: iconoAnses };
const LogoOrganismo = ({ organismo }: { organismo: string }) => {
	const src = LOGOS_ORGANISMO[organismo];
	return (
		<Box
			sx={{
				width: 28,
				height: 28,
				borderRadius: 1,
				flexShrink: 0,
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				bgcolor: "common.white",
				border: "1px solid",
				borderColor: "divider",
				overflow: "hidden",
			}}
			data-testid="etapa-logo-organismo"
		>
			{src ? <Box component="img" src={src} alt="" sx={{ width: 20, height: 20, objectFit: "contain" }} /> : <Bank size={16} />}
		</Box>
	);
};

/** Segunda línea de la columna Organismo: cómo se sigue la carpeta y, si no está al día, por qué. */
const detalleSeguimiento = (f: EtapaFila): string => {
	const e = f.seguimiento?.estado;
	if (!e) return origenTexto(f);
	if (e === "al_dia") {
		const lectura = fechaCorta(f.seguimiento?.ultimaLectura);
		return lectura ? `Seguimiento automático · ${lectura}` : "Seguimiento automático";
	}
	return seguimientoTexto(f);
};

const ChipExpedientes = ({ f }: { f: EtapaFila }) => {
	const e = f.expedientes;
	if (!e.enCurso && !e.favorables && !e.desfavorables && !e.cerrados) {
		return (
			<Typography variant="caption" color="text.disabled">
				Sin expedientes
			</Typography>
		);
	}
	return (
		<Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
			{e.enCurso > 0 && <Chip size="small" variant="outlined" color="info" label={`${e.enCurso} en curso`} />}
			{e.favorables > 0 && (
				<Chip
					size="small"
					variant="outlined"
					color="success"
					label={`${e.favorables} ${e.favorables === 1 ? "favorable" : "favorables"}`}
				/>
			)}
			{e.desfavorables > 0 && (
				<Chip
					size="small"
					variant="outlined"
					color="error"
					label={`${e.desfavorables} ${e.desfavorables === 1 ? "desfavorable" : "desfavorables"}`}
				/>
			)}
			{e.cerrados > 0 && <Chip size="small" variant="outlined" label={`${e.cerrados} ${e.cerrados === 1 ? "cerrado" : "cerrados"}`} />}
		</Stack>
	);
};

const EtapaAdministrativaPage = () => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const { activeTeam, seesOnlyOwn } = useTeam();

	const [data, setData] = useState<EtapaAdministrativa | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [reloadKey, setReloadKey] = useState(0);
	const [filtros, setFiltros] = useState<FiltrosEtapa>(FILTROS_INICIALES);
	const [page, setPage] = useState(0);
	const [pageSize, setPageSize] = useState<number>(
		() => Number(readListPrefs<{ pageSize: number }>(PREFS_KEY).pageSize) || PAGE_SIZE_DEFAULT,
	);
	const [exportando, setExportando] = useState<"pdf" | "excel" | null>(null);
	// Alta desde la lista: el diálogo elige tipo y carpeta; una carpeta nueva se crea con el alta de siempre, acá mismo.
	const [pack, setPack] = useState<AnsesPack | null>(null);
	const [agregar, setAgregar] = useState<"manual" | "anses" | null>(null);
	const [carpetaNueva, setCarpetaNueva] = useState(false);
	const isPhone = useMediaQuery(theme.breakpoints.down("sm"));

	useEffect(() => {
		let vigente = true;
		getPrevisionalPack()
			.then((p) => vigente && setPack(p))
			.catch(() => vigente && setPack(null));
		return () => {
			vigente = false;
		};
	}, [activeTeam?._id]);

	useEffect(() => {
		let vigente = true;
		setLoading(true);
		setError(null);
		getEtapaAdministrativa()
			.then((d) => vigente && setData(d))
			.catch(() => vigente && setError("No pudimos cargar la etapa administrativa. Probá de nuevo en un momento."))
			.finally(() => vigente && setLoading(false));
		return () => {
			vigente = false;
		};
	}, [reloadKey, activeTeam?._id]);

	const cambiar = (patch: Partial<FiltrosEtapa>) => {
		setFiltros((f) => ({ ...f, ...patch }));
		setPage(0);
	};

	const filas = useMemo(() => filtrar(data?.filas || [], filtros), [data, filtros]);
	const etiquetas = useMemo(() => etiquetasDisponibles(data?.filas || []), [data]);
	const organismos = useMemo(() => organismosDisponibles(data?.filas || []), [data]);
	const hayRecibos = useMemo(() => (data?.filas || []).some((f) => f.recibos?.reajuste || f.recibos?.retroactivo), [data]);
	const hayArchivadas = useMemo(() => (data?.filas || []).some((f) => f.archivada), [data]);
	const conSeguimiento = useMemo(
		() => new Set((data?.filas || []).filter((f) => f.seguimiento && f.seguimiento.estado !== "desvinculado").map((f) => f.folderId)),
		[data],
	);
	const cerrarCarpetaNueva = () => {
		setCarpetaNueva(false);
		setReloadKey((k) => k + 1);
	};
	const paginas = Math.max(Math.ceil(filas.length / pageSize), 1);
	const pagina = Math.min(page, paginas - 1);
	const visibles = filas.slice(pagina * pageSize, pagina * pageSize + pageSize);
	const paginationRows = useMemo(() => new Array(filas.length) as any[], [filas.length]);

	const alcance = activeTeam
		? seesOnlyOwn
			? "Las carpetas a tu cargo."
			: `Todas las carpetas del equipo «${activeTeam.name}».`
		: "Tus carpetas.";

	const nombreArchivo = `etapa-administrativa-${dayjs().format("YYYY-MM-DD")}`;

	const exportarPdf = async () => {
		setExportando("pdf");
		try {
			const { descargarPdfEtapa } = await import("utils/etapaAdministrativaPdf");
			await descargarPdfEtapa(
				filas.map(aExportable),
				{ filtro: describirFiltros(filtros, etiquetas), equipo: activeTeam?.name || null, emitido: dayjs().format("DD/MM/YYYY HH:mm") },
				nombreArchivo,
			);
		} catch {
			enqueueSnackbar("No pudimos generar el PDF. Probá de nuevo.", { variant: "error" });
		} finally {
			setExportando(null);
		}
	};

	const exportarXlsx = () => {
		setExportando("excel");
		try {
			exportarExcel(
				filas.map(aExportable),
				[
					{ titulo: "Carpeta", valor: (f) => f.carpeta },
					{ titulo: "Etiquetas", valor: (f) => f.etiquetas },
					{ titulo: "Organismo", valor: (f) => f.organismo },
					{ titulo: "Origen", valor: (f) => f.origen },
					{ titulo: "Seguimiento", valor: (f) => f.seguimiento },
					{ titulo: "Última lectura", valor: (f) => f.ultimaLectura },
					{ titulo: "Resultado", valor: (f) => f.resultado },
					{ titulo: "Expedientes", valor: (f) => f.expedientes },
					{ titulo: "Beneficios", valor: (f) => f.beneficios },
					{ titulo: "Recibos", valor: (f) => f.recibos },
					{ titulo: "Último movimiento", valor: (f) => f.ultimoMovimiento },
				],
				nombreArchivo,
				"Etapa administrativa",
			);
		} finally {
			setExportando(null);
		}
	};

	const borderColor = alpha(BRAND_BLUE, isDark ? 0.18 : 0.1);
	const total = data?.filas.length || 0;
	const r = data?.resumen;

	return (
		<MainCard content={false} sx={{ borderRadius: 2, border: `1px solid ${borderColor}` }} data-testid="etapa-administrativa">
			<Box sx={{ px: 2.5, py: 2, borderBottom: `1px solid ${borderColor}`, bgcolor: alpha(BRAND_BLUE, isDark ? 0.06 : 0.03) }}>
				<Stack direction="row" spacing={1.25} alignItems="center">
					<Box
						sx={{
							width: 36,
							height: 36,
							borderRadius: 1,
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							bgcolor: alpha(BRAND_BLUE, isDark ? 0.18 : 0.1),
							border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.28 : 0.18)}`,
							color: BRAND_BLUE,
							flexShrink: 0,
						}}
					>
						<Bank size={20} variant="Bulk" />
					</Box>
					<Typography component="h1" sx={{ fontSize: "1.05rem", fontWeight: 600, letterSpacing: "-0.015em", flex: 1, minWidth: 0 }}>
						Etapa administrativa
					</Typography>
					{data && !error && (
						<Button
							size="small"
							variant="contained"
							disableElevation
							startIcon={<Add size={16} />}
							onClick={() => setAgregar("manual")}
							data-testid="etapa-agregar"
							sx={{ flexShrink: 0 }}
						>
							Agregar trámite
						</Button>
					)}
					<Tooltip title="Actualizar">
						<IconButton size="small" onClick={() => setReloadKey((k) => k + 1)} aria-label="Actualizar">
							<Refresh size={18} />
						</IconButton>
					</Tooltip>
				</Stack>
				<Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }} sx={{ mt: 0.75 }}>
					<Typography variant="caption" color="text.secondary" sx={{ flex: 1, minWidth: 0 }}>
						Trámites ante organismos, por carpeta · {alcance}
					</Typography>
					{r && !loading && total > 0 && (
						<Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" data-testid="etapa-resumen">
							<Chip
								size="small"
								variant="outlined"
								sx={{ fontWeight: 600 }}
								label={`${r.carpetas} ${r.carpetas === 1 ? "carpeta" : "carpetas"}`}
							/>
							{r.conSeguimiento > 0 && <Chip size="small" variant="outlined" label={`${r.conSeguimiento} con seguimiento`} />}
							{r.paraRevisar > 0 && (
								<Chip
									size="small"
									color="warning"
									variant="outlined"
									label={`${r.paraRevisar} para revisar`}
									onClick={() => cambiar({ seguimiento: "revisar" })}
								/>
							)}
						</Stack>
					)}
				</Stack>
			</Box>

			{total > 0 && (
				<Stack spacing={1.5} sx={{ px: 2.5, py: 1.5, borderBottom: `1px solid ${borderColor}` }}>
					<Stack direction={{ xs: "column", md: "row" }} spacing={1.5} alignItems={{ md: "center" }}>
						<TextField
							size="small"
							fullWidth
							placeholder="Buscar por nombre de la carpeta"
							value={filtros.q}
							onChange={(e) => cambiar({ q: e.target.value })}
							inputProps={{ "aria-label": "Buscar por nombre de la carpeta", "data-testid": "etapa-buscar" }}
							InputProps={{
								startAdornment: (
									<InputAdornment position="start">
										<SearchNormal1 size={16} />
									</InputAdornment>
								),
								endAdornment: filtros.q ? (
									<InputAdornment position="end">
										<IconButton size="small" aria-label="Limpiar búsqueda" onClick={() => cambiar({ q: "" })} sx={{ mr: -0.5 }}>
											<CloseCircle size={16} />
										</IconButton>
									</InputAdornment>
								) : null,
							}}
						/>
						<Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
							<Button
								size="small"
								variant="outlined"
								startIcon={exportando === "pdf" ? <CircularProgress size={14} /> : <DocumentDownload size={16} />}
								disabled={!filas.length || exportando !== null}
								onClick={exportarPdf}
								data-testid="etapa-pdf"
							>
								PDF
							</Button>
							<Button
								size="small"
								variant="outlined"
								disabled={!filas.length || exportando !== null}
								onClick={exportarXlsx}
								data-testid="etapa-excel"
							>
								Excel
							</Button>
						</Stack>
					</Stack>
					<Stack direction="row" spacing={1.5} useFlexGap flexWrap="wrap" alignItems="center" data-testid="etapa-filtros">
						<TextField
							select
							size="small"
							label="Expedientes"
							value={filtros.resultado}
							onChange={(e) => cambiar({ resultado: e.target.value as FiltroResultado })}
							sx={{ minWidth: 170 }}
						>
							<MenuItem value="todos">Todos</MenuItem>
							<MenuItem value="en_curso">En curso</MenuItem>
							<MenuItem value="favorable">Favorables</MenuItem>
							<MenuItem value="desfavorable">Desfavorables</MenuItem>
						</TextField>
						<TextField
							select
							size="small"
							label="Seguimiento"
							value={filtros.seguimiento}
							onChange={(e) => cambiar({ seguimiento: e.target.value as FiltroSeguimiento })}
							sx={{ minWidth: 190 }}
						>
							<MenuItem value="todos">Todos</MenuItem>
							<MenuItem value="automatico">Automático</MenuItem>
							<MenuItem value="manual">Carga manual</MenuItem>
							<MenuItem value="revisar">Para revisar</MenuItem>
						</TextField>
						<TextField
							select
							size="small"
							label="Último movimiento"
							value={filtros.movimiento}
							onChange={(e) => cambiar({ movimiento: e.target.value as FiltroMovimiento })}
							sx={{ minWidth: 180 }}
							inputProps={{ "data-testid": "etapa-filtro-movimiento" }}
						>
							<MenuItem value="todos">Cualquier fecha</MenuItem>
							{(Object.keys(MOVIMIENTO) as Array<keyof typeof MOVIMIENTO>).map((k) => (
								<MenuItem key={k} value={k}>
									{MOVIMIENTO[k]}
								</MenuItem>
							))}
						</TextField>
						{hayRecibos && (
							<TextField
								select
								size="small"
								label="Recibos"
								value={filtros.recibos}
								onChange={(e) => cambiar({ recibos: e.target.value as FiltroRecibos })}
								sx={{ minWidth: 210 }}
								inputProps={{ "data-testid": "etapa-filtro-recibos" }}
							>
								<MenuItem value="todos">Todos</MenuItem>
								<MenuItem value="reajuste">Con haber reajustado</MenuItem>
								<MenuItem value="retroactivo">Con pago de retroactivo</MenuItem>
							</TextField>
						)}
						{etiquetas.length > 0 && (
							<TextField
								select
								size="small"
								label="Etiqueta"
								value={filtros.etiquetas}
								onChange={(e) => cambiar({ etiquetas: e.target.value as unknown as string[] })}
								sx={{ minWidth: 190, maxWidth: 320 }}
								inputProps={{ "data-testid": "etapa-filtro-etiqueta" }}
								SelectProps={{
									multiple: true,
									displayEmpty: true,
									renderValue: (v) => {
										const ids = v as string[];
										if (!ids.length) return "Todas";
										const nombres = ids.map((id) => etiquetas.find((e) => e.id === id)?.nombre).filter(Boolean);
										return nombres.length > 2 ? `${nombres.length} etiquetas` : nombres.join(", ");
									},
								}}
								InputLabelProps={{ shrink: true }}
							>
								{etiquetas.map((e) => (
									<MenuItem key={e.id} value={e.id} dense>
										<Checkbox size="small" checked={filtros.etiquetas.includes(e.id)} sx={{ p: 0.5, mr: 1 }} />
										<Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: e.color, mr: 1, flexShrink: 0 }} />
										<ListItemText primary={e.nombre} primaryTypographyProps={{ variant: "body2", noWrap: true }} />
										<Typography variant="caption" color="text.secondary" sx={{ ml: 2, fontVariantNumeric: "tabular-nums" }}>
											{e.carpetas}
										</Typography>
									</MenuItem>
								))}
							</TextField>
						)}
						{organismos.length > 1 && (
							<TextField
								select
								size="small"
								label="Organismo"
								value={filtros.organismo}
								onChange={(e) => cambiar({ organismo: e.target.value })}
								sx={{ minWidth: 150 }}
							>
								<MenuItem value="todos">Todos</MenuItem>
								{organismos.map((o) => (
									<MenuItem key={o} value={o}>
										{ORGANISMO[o] || o}
									</MenuItem>
								))}
							</TextField>
						)}
						<TextField
							select
							size="small"
							label="Ordenar por"
							value={filtros.orden}
							onChange={(e) => cambiar({ orden: e.target.value as OrdenEtapa })}
							sx={{ minWidth: 180 }}
							inputProps={{ "data-testid": "etapa-orden" }}
						>
							<MenuItem value="nombre">Nombre</MenuItem>
							<MenuItem value="movimiento">Último movimiento</MenuItem>
						</TextField>
						{hayArchivadas && (
							<FormControlLabel
								sx={{ ml: 0, flexShrink: 0 }}
								control={<Switch size="small" checked={filtros.archivadas} onChange={(e) => cambiar({ archivadas: e.target.checked })} />}
								label={<Typography variant="caption">Archivadas</Typography>}
							/>
						)}
					</Stack>
				</Stack>
			)}

			{error && (
				<Alert
					severity="error"
					sx={{ m: 2.5 }}
					action={
						<Button color="inherit" size="small" onClick={() => setReloadKey((k) => k + 1)}>
							Reintentar
						</Button>
					}
				>
					{error}
				</Alert>
			)}

			{loading && !data ? (
				<Box sx={{ p: 2.5 }}>
					<Skeleton variant="rounded" height={48} sx={{ mb: 1 }} />
					<Skeleton variant="rounded" height={48} sx={{ mb: 1 }} />
					<Skeleton variant="rounded" height={48} />
				</Box>
			) : !error && total === 0 ? (
				<EtapaVacia pack={pack} onAgregar={setAgregar} />
			) : !error && filas.length === 0 ? (
				<Stack spacing={1.5} alignItems="center" sx={{ py: 5, px: 2, textAlign: "center" }} data-testid="etapa-sin-resultados">
					<Box sx={{ color: "text.disabled" }}>
						<SearchStatus1 size={40} variant="Bulk" />
					</Box>
					<Typography sx={{ fontWeight: 600 }}>Ninguna carpeta coincide con el filtro</Typography>
					<Typography variant="body2" color="text.secondary" sx={{ maxWidth: 460 }}>
						Probá con otro nombre, otra etiqueta o un período más largo, o quitá los filtros.
					</Typography>
					{(hayFiltros(filtros) || filtros.archivadas) && (
						<Button size="small" onClick={() => cambiar({ ...FILTROS_INICIALES, orden: filtros.orden })}>
							Quitar filtros
						</Button>
					)}
				</Stack>
			) : (
				!error && (
					<>
						<TableContainer sx={{ opacity: loading ? 0.6 : 1 }}>
							<Table size="small" sx={{ minWidth: 760 }}>
								<TableHead>
									<TableRow>
										<TableCell>Carpeta</TableCell>
										<TableCell>Organismo</TableCell>
										<TableCell>Expedientes</TableCell>
										<TableCell align="right">Beneficios</TableCell>
										<TableCell>Último movimiento</TableCell>
									</TableRow>
								</TableHead>
								<TableBody>
									{visibles.map((f) => {
										return (
											<TableRow key={`${f.folderId}-${f.organismo}`} hover data-testid="etapa-fila">
												<TableCell sx={{ maxWidth: 320 }}>
													<Link
														component={RouterLink}
														to={enlaceEtapaPrevia(f.folderId)}
														underline="hover"
														color="text.primary"
														sx={{ fontWeight: 500, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
														title={f.carpeta || undefined}
													>
														{f.carpeta || "Carpeta sin nombre"}
													</Link>
													{f.archivada && (
														<Typography variant="caption" color="text.secondary">
															Archivada
														</Typography>
													)}
													{!!f.etiquetas?.length && (
														<Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" sx={{ mt: 0.5 }} data-testid="etapa-etiquetas">
															{f.etiquetas.map((e) => (
																<EtiquetaChip key={e.id} etiqueta={e} />
															))}
														</Stack>
													)}
												</TableCell>
												<TableCell sx={{ whiteSpace: "nowrap" }} data-testid="etapa-organismo">
													<Stack direction="row" spacing={1} alignItems="center">
														<LogoOrganismo organismo={f.organismo} />
														<Box>
															<Stack direction="row" spacing={0.5} alignItems="center">
																<Typography variant="body2">{ORGANISMO[f.organismo] || f.organismo}</Typography>
																<TildeSeguimiento f={f} />
															</Stack>
															<Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
																{detalleSeguimiento(f)}
															</Typography>
														</Box>
													</Stack>
												</TableCell>
												<TableCell>
													<ChipExpedientes f={f} />
													{(f.recibos?.reajuste || f.recibos?.retroactivo) && (
														<Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" sx={{ mt: 0.5 }} data-testid="etapa-recibos">
															{f.recibos.reajuste && (
																<Chip
																	size="small"
																	color="secondary"
																	variant="outlined"
																	label={`Haber reajustado · ${periodoCorto(f.recibos.reajuste)}`}
																	title="Primer recibo con el haber reajustado por sentencia"
																/>
															)}
															{f.recibos.retroactivo && (
																<Chip
																	size="small"
																	color="secondary"
																	variant="outlined"
																	label={`Retroactivo · ${periodoCorto(f.recibos.retroactivo)}`}
																	title="Recibo con pago de retroactivo de sentencia"
																/>
															)}
														</Stack>
													)}
												</TableCell>
												<TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>
													{f.beneficios || "-"}
												</TableCell>
												<TableCell sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
													{fechaCorta(ultimaActividad(f)) || "-"}
												</TableCell>
											</TableRow>
										);
									})}
								</TableBody>
							</Table>
						</TableContainer>
						{filas.length > Math.min(pageSize, 5) && (
							<Box sx={{ p: 2, py: 3 }}>
								<TablePagination
									gotoPage={(p) => setPage(Math.min(Math.max(p, 0), paginas - 1))}
									rows={paginationRows}
									setPageSize={(size) => {
										setPageSize(size);
										setPage(0);
										writeListPrefs(PREFS_KEY, { pageSize: size });
									}}
									pageSize={pageSize}
									pageIndex={pagina}
								/>
							</Box>
						)}
					</>
				)
			)}
			<AgregarTramiteDialog
				open={agregar !== null}
				onClose={() => setAgregar(null)}
				tipoInicial={agregar || "manual"}
				conPack={!!pack?.activo}
				conSeguimiento={conSeguimiento}
				onCarpetaNueva={() => setCarpetaNueva(true)}
			/>
			{carpetaNueva && (
				<Dialog
					maxWidth="sm"
					fullWidth
					fullScreen={isPhone}
					open
					onClose={cerrarCarpetaNueva}
					sx={{
						"& .MuiDialog-paper": {
							p: 0,
							height: { xs: "100dvh", sm: "85vh", md: "80vh" },
							maxHeight: { xs: "100dvh", sm: "85vh", md: "80vh" },
							display: "flex",
							flexDirection: "column",
							overflow: "hidden",
						},
					}}
				>
					{/* Alta manual directo en los datos básicos; su último paso es «Etapa previa» (carga manual y Mi ANSES). */}
					<AddFolder
						open
						mode="add"
						onCancel={cerrarCarpetaNueva}
						onAddFolder={cerrarCarpetaNueva}
						initialStep={1}
						initialFormValues={{ entryMethod: "manual" }}
					/>
				</Dialog>
			)}
		</MainCard>
	);
};

export default EtapaAdministrativaPage;
