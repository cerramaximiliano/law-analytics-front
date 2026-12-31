import React, { useEffect, useMemo, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
	Alert,
	Box,
	Button,
	Checkbox,
	Chip,
	CircularProgress,
	Collapse,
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
	TableSortLabel,
	TextField,
	Tooltip,
	Typography,
	useMediaQuery,
	useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import {
	Add,
	Bank,
	CloseCircle,
	DocumentDownload,
	ArrowDown2,
	ArrowUp2,
	Filter,
	ReceiptText,
	Refresh,
	SearchNormal1,
	SearchStatus1,
} from "iconsax-react";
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
	ORDEN,
	ordenDescInicial,
	ORGANISMO,
	organismosDisponibles,
	periodoCorto,
	senalSeguimiento,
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

// Logos de los organismos. Un organismo nuevo se suma acá; sin logo se muestra el ícono genérico.
const LOGOS_ORGANISMO: Record<string, string> = { anses: iconoAnses };

// Trazo blanco de cada señal, para ir sobre el disco de color (11 px, como la tilde de Mis Carpetas).
const GLIFO: Record<string, string> = {
	ok: "M2.5 6l2.3 2.3L9.5 3.6",
	error: "M3 3l6 6M9 3l-6 6",
	aviso: "M6 2.6v4M6 9v.4",
	esperando: "M6 3.2V6l1.9 1.2",
};

// El organismo como en Mis Carpetas se muestra el poder judicial: el logo en un círculo de 28 px y, en la esquina, un
// disco de 18 px con la señal del seguimiento. Verde con tilde: se sigue. Rojo con cruz: el estudio o el titular tienen
// que hacer algo. Ámbar: en pausa o la última lectura no se completó. Gris con reloj: espera la primera lectura.
// Sin disco: no hay seguimiento automático.
const OrganismoIcono = ({ f }: { f: EtapaFila }) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const src = LOGOS_ORGANISMO[f.organismo];
	const { senal, titulo, detalle } = senalSeguimiento(f);
	const color =
		senal === "ok"
			? LIVE_GREEN
			: senal === "error"
			? theme.palette.error.main
			: senal === "aviso"
			? STALE_AMBER
			: theme.palette.text.secondary;
	return (
		<Tooltip
			title={
				<Box>
					<Typography variant="caption" sx={{ fontWeight: 600, display: "block" }}>
						{titulo}
					</Typography>
					{detalle && (
						<Typography variant="caption" sx={{ display: "block" }}>
							{detalle}
						</Typography>
					)}
				</Box>
			}
		>
			<Box
				sx={{ position: "relative", width: 28, height: 28, flexShrink: 0 }}
				role="img"
				aria-label={[titulo, detalle].filter(Boolean).join(". ")}
				data-testid="etapa-organismo"
				data-senal={senal}
			>
				<Box
					sx={{
						width: 28,
						height: 28,
						borderRadius: "50%",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						overflow: "hidden",
						bgcolor: "common.white",
						border: `1px solid ${alpha(BRAND_BLUE, 0.25)}`,
					}}
				>
					{src ? (
						<Box component="img" src={src} alt="" sx={{ width: 19, height: 19, objectFit: "contain" }} />
					) : (
						<Bank size={16} color={BRAND_BLUE} />
					)}
				</Box>
				{senal !== "ninguna" && (
					<Box
						sx={{
							position: "absolute",
							bottom: -3,
							right: -4,
							width: 18,
							height: 18,
							borderRadius: "50%",
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							bgcolor: color,
							border: `2px solid ${isDark ? theme.palette.background.paper : theme.palette.common.white}`,
						}}
					>
						<svg
							width="11"
							height="11"
							viewBox="0 0 12 12"
							fill="none"
							stroke="#fff"
							strokeWidth="1.8"
							strokeLinecap="round"
							strokeLinejoin="round"
						>
							<path d={GLIFO[senal]} />
						</svg>
					</Box>
				)}
			</Box>
		</Tooltip>
	);
};

const ResumenExpedientes = ({ f }: { f: EtapaFila }) => {
	const theme = useTheme();
	const e = f.expedientes;
	const partes = [
		{ n: e.enCurso, texto: "en curso", color: theme.palette.info.main },
		{ n: e.favorables, texto: e.favorables === 1 ? "favorable" : "favorables", color: theme.palette.success.main },
		{ n: e.desfavorables, texto: e.desfavorables === 1 ? "desfavorable" : "desfavorables", color: theme.palette.error.main },
		{ n: e.cerrados, texto: e.cerrados === 1 ? "cerrado" : "cerrados", color: theme.palette.text.disabled },
	].filter((p) => p.n > 0);
	const recibos = [
		f.recibos?.reajuste
			? {
					texto: `Haber reajustado desde ${periodoCorto(f.recibos.reajuste)}`,
					ayuda: "Primer recibo con el haber reajustado por sentencia",
			  }
			: null,
		f.recibos?.retroactivo
			? { texto: `Retroactivo cobrado en ${periodoCorto(f.recibos.retroactivo)}`, ayuda: "Recibo con pago de retroactivo de sentencia" }
			: null,
		f.recibos?.variacion
			? {
					texto: `Cambio fuera de la movilidad en ${periodoCorto(f.recibos.variacion)}`,
					ayuda: "La PBU, la PC o la PAP cambiaron ese mes distinto que la movilidad general",
			  }
			: null,
	].filter(Boolean) as { texto: string; ayuda: string }[];
	return (
		<Box>
			{partes.length ? (
				<Stack direction="row" columnGap={1.5} rowGap={0.25} useFlexGap flexWrap="wrap" alignItems="center" data-testid="etapa-expedientes">
					{partes.map((p) => (
						<Stack key={p.texto} direction="row" spacing={0.625} alignItems="center" sx={{ whiteSpace: "nowrap" }}>
							<Box sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: p.color, flexShrink: 0 }} />
							<Typography variant="body2">
								<Box component="span" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
									{p.n}
								</Box>{" "}
								{p.texto}
							</Typography>
						</Stack>
					))}
				</Stack>
			) : (
				<Typography variant="caption" color="text.disabled">
					Sin expedientes
				</Typography>
			)}
			{recibos.length > 0 && (
				<Stack direction="row" columnGap={1.25} rowGap={0} useFlexGap flexWrap="wrap" sx={{ mt: 0.375 }} data-testid="etapa-recibos">
					{recibos.map((r) => (
						<Stack
							key={r.texto}
							direction="row"
							spacing={0.5}
							alignItems="center"
							title={r.ayuda}
							sx={{ whiteSpace: "nowrap", color: BRAND_BLUE }}
						>
							<ReceiptText size={13} variant="Bold" />
							<Typography variant="caption" sx={{ fontWeight: 600, color: "inherit" }}>
								{r.texto}
							</Typography>
						</Stack>
					))}
				</Stack>
			)}
		</Box>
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

	const [mostrarFiltros, setMostrarFiltros] = useState(false);
	// Mismo lenguaje de bordes que la barra de Mis Carpetas.
	const brandInputs = {
		"& .MuiOutlinedInput-notchedOutline": { borderColor: alpha(BRAND_BLUE, isDark ? 0.26 : 0.16), transition: "border-color 0.15s ease" },
		"& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline": { borderColor: alpha(BRAND_BLUE, isDark ? 0.46 : 0.32) },
		"& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: alpha(BRAND_BLUE, 0.55), borderWidth: 1 },
		"& .MuiIconButton-root": { borderColor: alpha(BRAND_BLUE, isDark ? 0.26 : 0.16) },
	};
	// Elegir el criterio que ya está activo invierte la dirección; uno nuevo arranca en su dirección natural.
	const ordenarPor = (o: OrdenEtapa) => cambiar(o === filtros.orden ? { desc: !filtros.desc } : { orden: o, desc: ordenDescInicial(o) });
	const quitarFiltros = () => cambiar({ ...FILTROS_INICIALES, orden: filtros.orden, desc: filtros.desc });

	const cambiar = (patch: Partial<FiltrosEtapa>) => {
		setFiltros((f) => ({ ...f, ...patch }));
		setPage(0);
	};

	const filas = useMemo(() => filtrar(data?.filas || [], filtros), [data, filtros]);
	const etiquetas = useMemo(() => etiquetasDisponibles(data?.filas || []), [data]);
	const organismos = useMemo(() => organismosDisponibles(data?.filas || []), [data]);
	const hayRecibos = useMemo(
		() => (data?.filas || []).some((f) => f.recibos?.reajuste || f.recibos?.retroactivo || f.recibos?.variacion),
		[data],
	);
	const activos = useMemo(
		() =>
			(Object.keys(FILTROS_INICIALES) as Array<keyof FiltrosEtapa>).filter(
				(k) => !["q", "orden", "desc"].includes(k) && JSON.stringify(filtros[k]) !== JSON.stringify(FILTROS_INICIALES[k]),
			).length,
		[filtros],
	);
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
					<Stack direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ md: "center" }} sx={brandInputs}>
						<Stack direction="row" spacing={1} alignItems="center">
							<Button
								variant={mostrarFiltros || activos > 0 ? "contained" : "outlined"}
								color={activos > 0 ? "primary" : "secondary"}
								size="small"
								startIcon={<Filter size={18} />}
								endIcon={mostrarFiltros ? <ArrowUp2 size={14} /> : <ArrowDown2 size={14} />}
								onClick={() => setMostrarFiltros((v) => !v)}
								aria-expanded={mostrarFiltros}
								sx={{ textTransform: "none", height: "30.75px", minWidth: 100 }}
								data-testid="etapa-filtros-boton"
							>
								{activos > 0 ? `Filtros (${activos})` : "Filtros"}
							</Button>
							<TextField
								select
								size="small"
								value={filtros.orden}
								onChange={(e) => ordenarPor(e.target.value as OrdenEtapa)}
								sx={{ minWidth: 230, "& .MuiOutlinedInput-root": { maxHeight: "30.75px" } }}
								SelectProps={{
									renderValue: (v) => <Typography variant="subtitle2">Ordenar por ({ORDEN[v as OrdenEtapa]})</Typography>,
								}}
								inputProps={{ "aria-label": "Ordenar por", "data-testid": "etapa-orden" }}
							>
								{(Object.keys(ORDEN) as OrdenEtapa[]).map((o) => (
									<MenuItem key={o} value={o}>
										{ORDEN[o]}
									</MenuItem>
								))}
							</TextField>
							<Tooltip
								title={filtros.desc ? "Orden descendente (Z-A, más reciente primero)" : "Orden ascendente (A-Z, más antiguo primero)"}
							>
								<IconButton
									size="small"
									color="primary"
									onClick={() => cambiar({ desc: !filtros.desc })}
									aria-label="Cambiar la dirección del orden"
									data-testid="etapa-orden-direccion"
									sx={{ border: 1, borderRadius: 1, width: "30.75px", height: "30.75px" }}
								>
									{filtros.desc ? <ArrowDown2 size={18} /> : <ArrowUp2 size={18} />}
								</IconButton>
							</Tooltip>
						</Stack>
						<Box sx={{ flex: 1 }} />
						<TextField
							size="small"
							sx={{ width: { xs: "100%", md: 260 }, "& .MuiOutlinedInput-root": { maxHeight: "30.75px" } }}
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
					<Collapse in={mostrarFiltros} unmountOnExit>
						<Stack
							direction="row"
							spacing={1.5}
							useFlexGap
							flexWrap="wrap"
							alignItems="center"
							sx={{ pt: 0.5, ...brandInputs }}
							data-testid="etapa-filtros"
						>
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
									<MenuItem value="variacion">Con cambio fuera de la movilidad</MenuItem>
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
							{hayArchivadas && (
								<FormControlLabel
									sx={{ ml: 0, flexShrink: 0 }}
									control={<Switch size="small" checked={filtros.archivadas} onChange={(e) => cambiar({ archivadas: e.target.checked })} />}
									label={<Typography variant="caption">Archivadas</Typography>}
								/>
							)}
							{activos > 0 && (
								<Button size="small" onClick={quitarFiltros} sx={{ textTransform: "none" }} data-testid="etapa-quitar-filtros">
									Quitar filtros
								</Button>
							)}
						</Stack>
					</Collapse>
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
						<Button size="small" onClick={quitarFiltros}>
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
										{(
											[
												["seguimiento", "Organismo"],
												["nombre", "Carpeta"],
												["expedientes", "Expedientes"],
												[null, "Beneficios"],
												["movimiento", "Último movimiento"],
											] as Array<[OrdenEtapa | null, string]>
										).map(([o, titulo]) => (
											<TableCell
												key={titulo}
												sx={o === "seguimiento" ? { pr: 0 } : undefined}
												sortDirection={o && filtros.orden === o ? (filtros.desc ? "desc" : "asc") : false}
											>
												{o ? (
													<TableSortLabel
														active={filtros.orden === o}
														direction={filtros.orden === o && filtros.desc ? "desc" : "asc"}
														onClick={() => ordenarPor(o)}
													>
														{titulo}
													</TableSortLabel>
												) : (
													titulo
												)}
											</TableCell>
										))}
									</TableRow>
								</TableHead>
								<TableBody>
									{visibles.map((f) => {
										return (
											<TableRow key={`${f.folderId}-${f.organismo}`} hover data-testid="etapa-fila">
												<TableCell sx={{ width: 72, pr: 0 }}>
													<OrganismoIcono f={f} />
												</TableCell>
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
												<TableCell>
													<ResumenExpedientes f={f} />
												</TableCell>
												<TableCell sx={{ whiteSpace: "nowrap" }} data-testid="etapa-beneficios">
													{(f.beneficiosNumeros || []).map((n) => (
														<Typography key={n} variant="body2" sx={{ fontVariantNumeric: "tabular-nums", lineHeight: 1.5 }}>
															{n}
														</Typography>
													))}
													{f.beneficios - (f.beneficiosNumeros || []).length > 0 && (
														<Typography variant="caption" color="text.secondary">
															{f.beneficios - (f.beneficiosNumeros || []).length} sin número
														</Typography>
													)}
													{!f.beneficios && "-"}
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
