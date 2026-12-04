import React from "react";
import { useEffect, useRef, useState, useMemo, SyntheticEvent } from "react";

// material-ui
import {
	Box,
	Button,
	Checkbox,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	FormControl,
	IconButton,
	InputAdornment,
	ListSubheader,
	MenuItem,
	OutlinedInput,
	Pagination,
	Select,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	Tooltip,
	Typography,
	useMediaQuery,
} from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";

// project-imports
import TaskAssignees from "sections/apps/tasks/TaskAssignees";
import { PopupTransition } from "components/@extended/Transitions";
import EmptyResults from "./EmptyResults";
import { Archive, CloseCircle, CloseSquare, InfoCircle, Maximize3, Maximize4, SearchNormal1, Warning2, UserEdit } from "iconsax-react";
import { BRAND_BLUE, LIVE_GREEN } from "themes/dashboardTokens";
import { useNavigate } from "react-router-dom";
import useArchivedSummary from "hooks/useArchivedSummary";
import { planNameForCopy } from "services/archivedSummaryService";
import { trackUpgradeCtaClick } from "utils/gtm";
import { radicacionOrigen, radicacionSegunda, ubicacionInstancia, ubicacionTexto } from "utils/radicacion";

/**
 * Contexto del último archivado (hub models/Folder.js archivedReason):
 * 'user' = a mano, 'plan_limit' = creada archivada por tope del plan,
 * 'plan_downgrade' = automático al bajar de plan. Carpetas anteriores al
 * 2026-09-08 pueden no tener motivo.
 */
const ARCHIVED_REASON_LABEL: Record<string, string> = {
	user: "Por vos",
	plan_limit: "Límite del plan",
	plan_downgrade: "Cambio de plan",
	auto_archived_limit_exceeded: "Límite del plan",
	extra_folders_reduced: "Baja de bloques",
	"Plan downgrade - automatic archiving": "Cambio de plan",
};

function archivedContextLabel(item: any): string {
	const reason = item?.archivedReason ? ARCHIVED_REASON_LABEL[item.archivedReason] || "Automático" : null;
	const date = item?.archivedAt ? new Date(item.archivedAt) : null;
	const dateStr = date && !isNaN(date.getTime()) ? date.toLocaleDateString("es-AR") : null;
	if (reason && dateStr) return `${reason} · ${dateStr}`;
	return reason || dateStr || "—";
}

interface PaginationInfo {
	total: number;
	page: number;
	limit: number;
	totalPages: number;
}

interface ArchivedItemsModalProps {
	open: boolean;
	onClose: () => void;
	title: string;
	items: any[];
	onUnarchive: (selectedIds: string[]) => void;
	loading: boolean;
	itemType: "folders" | "contacts";
	pagination?: PaginationInfo;
	onPageChange?: (page: number) => void;
	onPageSizeChange?: (pageSize: number) => void;
	// Fetch en curso (cambio de página / búsqueda): muestra overlay sobre la tabla sin desarmarla
	fetching?: boolean;
	// Búsqueda server-side: el parent resetea a página 1 y refetchea con el término
	onSearchChange?: (term: string) => void;
	// Equipos (5/11/2026): columna Responsable y asignación masiva sobre la selección. Las
	// archivadas también se asignan; no cuentan para el cupo.
	showResponsables?: boolean;
	onAssignResponsables?: (selectedIds: string[]) => void;
	// Filtro por responsable (6/11/2026): "" = todos, "ninguno" = sin responsable, o el id de un
	// integrante / previsto / invitado. Lo resuelve el hub; el parent refetchea en página 1.
	responsableFilter?: string;
	responsableOptions?: { id: string; name: string }[];
	onResponsableFilterChange?: (value: string) => void;
	// Juzgado de origen (6/11/2026, pedido de Estudio FS Abogados): columna Radicación y filtro
	// «fuero|número» resuelto por el hub, con las opciones de todas las archivadas (facets).
	juzgadoFilter?: string;
	// Desde el 13/11/2026 es el filtro «Radicación»: juzgados y salas de Cámara por las que pasó la causa (`grupo`).
	juzgadoOptions?: { value: string; label: string; count: number; grupo?: "juzgado" | "sala" }[];
	onJuzgadoFilterChange?: (value: string) => void;
	// Instancia actual (11/11/2026, pedido de Silvia): Juzgado / Cámara · Sala / Corte, resuelto por el
	// hub (`?ubicacion=`) con las opciones de todas las archivadas (facets). Y el orden del listado.
	ubicacionFilter?: string;
	ubicacionOptions?: { value: string; label: string; count: number }[];
	onUbicacionFilterChange?: (value: string) => void;
	sortValue?: string;
	onSortChange?: (value: string) => void;
	// Eliminar archivadas (6/11/2026, pedido de Silvia): el parent abre su diálogo de confirmación.
	onDeleteSelected?: (selectedIds: string[]) => void;
	// Aviso de carpetas ocultas por falta de almacenamiento (24/11/2026): solo en el listado personal.
	showStorageHiddenNotice?: boolean;
}

const STORAGE_HIDDEN_PLANS_SOURCE = "archived_modal_storage";

// ==============================|| ARCHIVED ITEMS MODAL ||============================== //

const FULLSCREEN_STORAGE_KEY = "la.archivedModal.fullScreen.v1";

const ArchivedItemsModal = ({
	open,
	onClose,
	title,
	items,
	onUnarchive,
	loading,
	itemType,
	pagination,
	onPageChange,
	onPageSizeChange,
	fetching = false,
	onSearchChange,
	showResponsables = false,
	onAssignResponsables,
	responsableFilter = "",
	responsableOptions = [],
	onResponsableFilterChange,
	juzgadoFilter = "",
	juzgadoOptions = [],
	onJuzgadoFilterChange,
	ubicacionFilter = "",
	ubicacionOptions = [],
	onUbicacionFilterChange,
	sortValue = "",
	onSortChange,
	onDeleteSelected,
	showStorageHiddenNotice = false,
}: ArchivedItemsModalProps) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	// Pantalla completa (pedido de usuaria, 2026-12-03: en pantalla chica costaba ver y
	// seleccionar). Se recuerda por navegador; en celular siempre es pantalla completa.
	const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
	const [fullScreenPref, setFullScreenPref] = useState<boolean>(() => {
		try {
			return localStorage.getItem(FULLSCREEN_STORAGE_KEY) === "1";
		} catch {
			return false;
		}
	});
	const isFullScreen = fullScreenPref || isPhone;
	const toggleFullScreen = () => {
		const next = !fullScreenPref;
		setFullScreenPref(next);
		try {
			localStorage.setItem(FULLSCREEN_STORAGE_KEY, next ? "1" : "0");
		} catch {
			/* sin storage: queda solo para esta sesión */
		}
	};
	const navigate = useNavigate();
	// Ocultas por almacenamiento: el resumen se pide al abrir el modal (solo carpetas del listado personal)
	const { summary: storageSummary } = useArchivedSummary(open && itemType === "folders" && showStorageHiddenNotice);
	const hiddenByStorage = storageSummary?.hiddenByStorage || 0;
	const [selected, setSelected] = useState<string[]>([]);
	const [error, setError] = useState<string | null>(null);
	const [searchText, setSearchText] = useState("");
	const searchDebounceRef = useRef<ReturnType<typeof setTimeout>>();

	useEffect(() => {
		if (open) {
			setSelected([]);
			setError(null);
			setSearchText("");
		}
	}, [open]);

	useEffect(() => () => clearTimeout(searchDebounceRef.current), []);

	// Al bajar el total (se eliminaron o desarchivaron carpetas, 7/11/2026) la selección apuntaba a
	// carpetas que ya no están: «Eliminar (1)» y «Desarchivar (1)» seguían activos. Se limpia.
	const prevTotalRef = useRef<number | undefined>(pagination?.total);
	useEffect(() => {
		const total = pagination?.total;
		if (typeof total === "number" && typeof prevTotalRef.current === "number" && total < prevTotalRef.current) setSelected([]);
		prevTotalRef.current = total;
	}, [pagination?.total]);

	const handleSearchChange = (value: string) => {
		setSearchText(value);
		if (!onSearchChange) return;
		clearTimeout(searchDebounceRef.current);
		searchDebounceRef.current = setTimeout(() => onSearchChange(value.trim()), 400);
	};

	// Solo owner/admin reciben opciones (12/11/2026): editores y visualizadores no filtran por otros.
	const showResponsableFilter =
		showResponsables && itemType === "folders" && Boolean(onResponsableFilterChange) && responsableOptions.length > 0;
	const showJuzgadoFilter =
		itemType === "folders" && Boolean(onJuzgadoFilterChange) && (juzgadoOptions.length > 0 || Boolean(juzgadoFilter));
	const showUbicacionFilter =
		itemType === "folders" && Boolean(onUbicacionFilterChange) && (ubicacionOptions.length > 0 || Boolean(ubicacionFilter));
	const showSort = itemType === "folders" && Boolean(onSortChange);

	const columns = useMemo(() => {
		if (itemType === "contacts") {
			return [
				{ id: "name", label: "Nombre", minWidth: 170 },
				{ id: "email", label: "Email", minWidth: 170 },
				{ id: "phone", label: "Teléfono", minWidth: 100 },
			];
		}
		return [
			{ id: "folderName", label: "Carátula", minWidth: 170 },
			{ id: "materia", label: "Materia", minWidth: 100 },
			// Radicación (6/11/2026): juzgado de origen y, debajo, la Sala de la Cámara que intervino. Dónde está hoy,
			// en «Ubicación actual» (13/11/2026): instancia y dependencia.
			{ id: "radicacion", label: "Radicación", minWidth: 110 },
			{ id: "ubicacionActual", label: "Ubicación actual", minWidth: 140 },
			{ id: "status", label: "Estado", minWidth: 100 },
			{ id: "archivedContext", label: "Archivada", minWidth: 150 },
			// Último movimiento (5/11/2026): para decidir cuál reactivar sin abrirla.
			{ id: "lastMovementDate", label: "Último mov.", minWidth: 110 },
			...(showResponsables ? [{ id: "responsables", label: "Responsable", minWidth: 120 }] : []),
		];
	}, [itemType, showResponsables]);

	const handleClick = (id: string) => {
		const idx = selected.indexOf(id);
		setSelected(idx === -1 ? [...selected, id] : selected.filter((itemId) => itemId !== id));
	};

	const handleSelectAllClick = (event: SyntheticEvent) => {
		if ((event.target as HTMLInputElement).checked) {
			setSelected(items.map((item) => item._id));
			return;
		}
		setSelected([]);
	};

	const handleUnarchive = () => {
		if (selected.length === 0) {
			setError("Debés seleccionar al menos un elemento para desarchivar.");
			return;
		}
		setError(null);
		onUnarchive(selected);
	};

	const isSelected = (id: string) => selected.indexOf(id) !== -1;

	// ── Brand helpers ───────────────────────────────────────────────────────
	const dialogPaperSx = isFullScreen
		? { borderRadius: 0, overflow: "hidden", display: "flex", flexDirection: "column" as const }
		: {
				borderRadius: 2,
				border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.22 : 0.14)}`,
				boxShadow: `0 16px 40px ${alpha(BRAND_BLUE, isDark ? 0.32 : 0.18)}`,
				overflow: "hidden",
		  };
	const ghostBtnSx = {
		textTransform: "none" as const,
		fontWeight: 600,
		letterSpacing: "-0.005em",
		color: "text.secondary",
		borderRadius: 1.25,
		border: `1px solid ${alpha(theme.palette.text.primary, isDark ? 0.14 : 0.1)}`,
		px: 2,
		py: 0.75,
		transition: "color 0.15s ease, background-color 0.15s ease, border-color 0.15s ease",
		"&:hover": {
			color: BRAND_BLUE,
			bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.04),
			borderColor: alpha(BRAND_BLUE, 0.28),
		},
	};
	const brandPrimarySx = {
		minWidth: 130,
		textTransform: "none" as const,
		bgcolor: BRAND_BLUE,
		color: "#fff",
		fontWeight: 600,
		letterSpacing: "-0.005em",
		borderRadius: 1.25,
		boxShadow: "none",
		transition: "background-color 0.15s ease",
		"&:hover": { bgcolor: alpha(BRAND_BLUE, 0.88), boxShadow: "none" },
		"&.Mui-disabled": { bgcolor: alpha(BRAND_BLUE, isDark ? 0.24 : 0.4), color: alpha("#fff", 0.9) },
	};
	const selectSx = {
		borderRadius: 1.25,
		fontSize: "0.82rem",
		"& fieldset": { borderColor: alpha(BRAND_BLUE, isDark ? 0.2 : 0.14) },
		"&:hover fieldset": { borderColor: alpha(BRAND_BLUE, isDark ? 0.4 : 0.28) },
		"&.Mui-focused fieldset": { borderColor: BRAND_BLUE },
	};
	const checkboxSx = {
		color: alpha(BRAND_BLUE, isDark ? 0.4 : 0.32),
		"&.Mui-checked": { color: BRAND_BLUE },
		"&.MuiCheckbox-indeterminate": { color: BRAND_BLUE },
	};
	const paginationSx = {
		"& .MuiPaginationItem-root": {
			fontWeight: 600,
			color: "text.secondary",
			borderRadius: 1,
			"&:hover": { bgcolor: alpha(BRAND_BLUE, isDark ? 0.1 : 0.06), color: BRAND_BLUE },
		},
		"& .Mui-selected": {
			bgcolor: `${alpha(BRAND_BLUE, isDark ? 0.2 : 0.12)} !important`,
			color: BRAND_BLUE,
			border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.4 : 0.28)}`,
		},
	};
	// Tinte brand del header como capa sobre un fondo OPACO: las celdas son
	// sticky y con bgcolor semi-transparente las filas se ven a través al scrollear.
	const headTint = alpha(BRAND_BLUE, isDark ? 0.06 : 0.035);
	const tableSx = {
		"& .MuiTableHead-root .MuiTableCell-root": {
			bgcolor: theme.palette.background.paper,
			backgroundImage: `linear-gradient(${headTint}, ${headTint})`,
			color: "text.secondary",
			fontSize: "0.68rem",
			fontWeight: 600,
			letterSpacing: "0.06em",
			textTransform: "uppercase",
			borderBottom: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.18 : 0.12)}`,
			py: 1.25,
		},
		"& .MuiTableBody-root .MuiTableCell-root": {
			borderBottom: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.1 : 0.06)}`,
			fontSize: "0.82rem",
		},
		"& .MuiTableBody-root .MuiTableRow-root": { transition: "background-color 0.12s ease" },
		"& .MuiTableBody-root .MuiTableRow-root:hover": { bgcolor: alpha(BRAND_BLUE, isDark ? 0.06 : 0.035), cursor: "pointer" },
		"& .MuiTableBody-root .MuiTableRow-root.Mui-selected, & .MuiTableBody-root .MuiTableRow-root.Mui-selected:hover": {
			bgcolor: alpha(BRAND_BLUE, isDark ? 0.16 : 0.08),
		},
	};

	const StatusPill = ({ value }: { value: string }) => {
		const isActive = value === "Activo";
		const color = isActive ? LIVE_GREEN : theme.palette.text.secondary;
		return (
			<Box
				sx={{
					display: "inline-flex",
					alignItems: "center",
					gap: 0.625,
					px: 0.875,
					py: 0.25,
					borderRadius: 0.75,
					bgcolor: alpha(color, isDark ? 0.16 : 0.1),
					border: `1px solid ${alpha(color, isDark ? 0.32 : 0.22)}`,
				}}
			>
				<Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: color }} />
				<Typography
					sx={{ fontSize: "0.66rem", fontWeight: 600, color, letterSpacing: "0.04em", textTransform: "uppercase", lineHeight: 1 }}
				>
					{value}
				</Typography>
			</Box>
		);
	};

	const itemLabelPlural = itemType === "contacts" ? "contactos" : "causas";
	const itemLabelArticle = itemType === "contacts" ? "los contactos" : "las causas";
	const itemLabelArticleShort = itemType === "contacts" ? "los" : "las";

	return (
		<Dialog
			open={open}
			onClose={loading ? undefined : onClose}
			TransitionComponent={PopupTransition}
			keepMounted
			maxWidth="md"
			fullWidth
			fullScreen={isFullScreen}
			aria-labelledby="archived-items-modal-title"
			PaperProps={{ sx: dialogPaperSx }}
		>
			{/* Header brand atmosférico */}
			{/* clip (no hidden): el círculo decorativo sobresale 40 px a la derecha y, con hidden,
			    el foco en los botones desplazaba el encabezado y cortaba el ícono de la izquierda. */}
			<Box
				sx={{
					position: "relative",
					overflow: "clip",
					p: { xs: 2.25, sm: 2.5 },
					bgcolor: alpha(BRAND_BLUE, isDark ? 0.06 : 0.035),
					borderBottom: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.18 : 0.1)}`,
				}}
			>
				<Box
					sx={{
						position: "absolute",
						top: -60,
						right: -40,
						width: 220,
						height: 220,
						borderRadius: "50%",
						background: `radial-gradient(circle, ${alpha(BRAND_BLUE, isDark ? 0.22 : 0.12)} 0%, transparent 70%)`,
						pointerEvents: "none",
					}}
				/>
				<Stack direction="row" alignItems="center" spacing={1.5} sx={{ position: "relative" }}>
					<Box
						sx={{
							width: 40,
							height: 40,
							borderRadius: 1.5,
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							bgcolor: alpha(BRAND_BLUE, isDark ? 0.18 : 0.1),
							border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.28 : 0.18)}`,
							color: BRAND_BLUE,
							flexShrink: 0,
						}}
					>
						<Archive size={20} variant="Bulk" />
					</Box>
					<Stack spacing={0.125} sx={{ flex: 1, minWidth: 0 }}>
						<Stack direction="row" spacing={0.75} alignItems="center">
							<Box sx={{ width: 4, height: 4, borderRadius: "50%", bgcolor: BRAND_BLUE }} />
							<Typography
								sx={{
									fontSize: "0.6rem",
									fontWeight: 600,
									letterSpacing: "0.08em",
									textTransform: "uppercase",
									color: "text.secondary",
								}}
							>
								Archivo
							</Typography>
						</Stack>
						<Typography
							id="archived-items-modal-title"
							sx={{ fontSize: "1.05rem", fontWeight: 600, letterSpacing: "-0.015em", color: "text.primary" }}
						>
							{title}
						</Typography>
						<Typography sx={{ fontSize: "0.78rem", color: "text.secondary", letterSpacing: "-0.005em" }}>
							Seleccioná {itemLabelArticle} archivad{itemType === "contacts" ? "os" : "as"} para recuperar{itemLabelArticleShort}.
						</Typography>
					</Stack>
					{!isPhone && (
						<Tooltip title={isFullScreen ? "Salir de pantalla completa" : "Pantalla completa"}>
							<IconButton
								onClick={toggleFullScreen}
								sx={{
									color: "text.secondary",
									borderRadius: 1,
									"&:hover": { color: BRAND_BLUE, bgcolor: alpha(BRAND_BLUE, isDark ? 0.12 : 0.08) },
								}}
								aria-label={isFullScreen ? "salir de pantalla completa" : "pantalla completa"}
							>
								{isFullScreen ? <Maximize3 size={20} variant="Linear" /> : <Maximize4 size={20} variant="Linear" />}
							</IconButton>
						</Tooltip>
					)}
					<IconButton
						onClick={onClose}
						disabled={loading}
						sx={{
							color: "text.secondary",
							borderRadius: 1,
							"&:hover": { color: BRAND_BLUE, bgcolor: alpha(BRAND_BLUE, isDark ? 0.12 : 0.08) },
						}}
						aria-label="cerrar"
					>
						<CloseSquare size={20} variant="Linear" />
					</IconButton>
				</Stack>
			</Box>

			{/* Alto: en pantalla completa ocupa lo que quede; en modal, 600 px salvo que la ventana
			    sea más baja (antes quedaba un doble scroll en notebooks chicas). */}
			<DialogContent
				sx={{
					p: { xs: 2, sm: 2.5 },
					display: "flex",
					flexDirection: "column",
					...(isFullScreen ? { flex: 1, minHeight: 0 } : { height: "min(600px, calc(100vh - 260px))", minHeight: 360 }),
				}}
			>
				{/* Aviso info brand */}
				<Box
					sx={{
						p: 1.5,
						mb: 2,
						borderRadius: 1.25,
						bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.04),
						border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.2 : 0.14)}`,
						flexShrink: 0,
					}}
				>
					<Stack direction="row" spacing={1} alignItems="flex-start">
						<InfoCircle size={16} variant="Bulk" color={BRAND_BLUE} style={{ marginTop: 2, flexShrink: 0 }} />
						<Stack spacing={0.25}>
							<Typography sx={{ fontSize: "0.78rem", fontWeight: 600, color: "text.primary", letterSpacing: "-0.005em" }}>
								Selección de {itemLabelPlural}
							</Typography>
							<Typography sx={{ fontSize: "0.76rem", color: "text.primary", letterSpacing: "-0.005em" }}>
								Marcá las casillas de {itemLabelArticle} que querés desarchivar.
							</Typography>
						</Stack>
					</Stack>
				</Box>

				{hiddenByStorage > 0 && (
					<Box
						sx={{
							p: 1.5,
							mb: 2,
							borderRadius: 1.25,
							bgcolor: alpha(theme.palette.warning.main, isDark ? 0.1 : 0.06),
							border: `1px solid ${alpha(theme.palette.warning.main, isDark ? 0.32 : 0.24)}`,
							flexShrink: 0,
						}}
					>
						<Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ xs: "stretch", sm: "center" }}>
							<Stack direction="row" spacing={1} alignItems="flex-start" sx={{ flex: 1, minWidth: 0 }}>
								<Warning2 size={16} variant="Bulk" color={theme.palette.warning.main} style={{ marginTop: 2, flexShrink: 0 }} />
								<Stack spacing={0.25}>
									<Typography sx={{ fontSize: "0.78rem", fontWeight: 600, color: "text.primary", letterSpacing: "-0.005em" }}>
										No se muestran todas tus causas archivadas
									</Typography>
									<Typography sx={{ fontSize: "0.76rem", color: "text.primary", letterSpacing: "-0.005em", textWrap: "pretty" }}>
										{hiddenByStorage === 1 ? "Hay 1 causa más que no se muestra" : `Hay ${hiddenByStorage} causas más que no se muestran`}{" "}
										porque superaste el almacenamiento del plan {planNameForCopy(storageSummary?.planId)}. Al mejorar tu plan se muestran
										todas.
									</Typography>
								</Stack>
							</Stack>
							<Button
								variant="contained"
								size="small"
								onClick={() => {
									trackUpgradeCtaClick(STORAGE_HIDDEN_PLANS_SOURCE);
									navigate(`/suscripciones/tables?source=${STORAGE_HIDDEN_PLANS_SOURCE}`);
								}}
								sx={{
									flexShrink: 0,
									textTransform: "none",
									fontWeight: 600,
									borderRadius: 1.25,
									px: 1.75,
									bgcolor: BRAND_BLUE,
									boxShadow: "none",
									whiteSpace: "nowrap",
									"&:hover": { bgcolor: alpha(BRAND_BLUE, 0.88), boxShadow: "none" },
								}}
							>
								Ver planes
							</Button>
						</Stack>
					</Box>
				)}

				{error && (
					<Box
						sx={{
							p: 1.5,
							mb: 2,
							borderRadius: 1.25,
							bgcolor: alpha(theme.palette.error.main, isDark ? 0.08 : 0.04),
							border: `1px solid ${alpha(theme.palette.error.main, isDark ? 0.32 : 0.22)}`,
							flexShrink: 0,
						}}
					>
						<Stack direction="row" spacing={1} alignItems="center">
							<Warning2 size={16} variant="Bulk" color={theme.palette.error.main} />
							<Typography sx={{ fontSize: "0.82rem", color: "text.primary", letterSpacing: "-0.005em" }}>{error}</Typography>
						</Stack>
					</Box>
				)}

				{/* Buscador en su propia fila (13/11/2026): con Radicación, Ubicación actual, Orden y Responsable en la misma
				    fila quedaba de pocos caracteres. */}
				{(onSearchChange || showResponsableFilter || showJuzgadoFilter || showUbicacionFilter || showSort) && (
					<Stack spacing={1} sx={{ mb: 2, flexShrink: 0 }}>
						{onSearchChange && (
							<OutlinedInput
								size="small"
								fullWidth
								value={searchText}
								onChange={(e) => handleSearchChange(e.target.value)}
								placeholder={itemType === "contacts" ? "Buscar por nombre, apellido o email…" : "Buscar por carátula o materia…"}
								startAdornment={
									<InputAdornment position="start">
										<SearchNormal1 size={16} color={theme.palette.text.secondary} />
									</InputAdornment>
								}
								endAdornment={
									searchText ? (
										<InputAdornment position="end">
											<IconButton
												size="small"
												aria-label="Limpiar búsqueda"
												onClick={() => {
													// Limpia sin esperar el debounce (13/11/2026).
													clearTimeout(searchDebounceRef.current);
													setSearchText("");
													onSearchChange?.("");
												}}
												edge="end"
											>
												<CloseCircle size={16} />
											</IconButton>
										</InputAdornment>
									) : null
								}
								sx={selectSx}
							/>
						)}
						<Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
							{showJuzgadoFilter && (
								<FormControl size="small" sx={{ minWidth: { xs: "100%", sm: 190 } }}>
									<Select
										value={juzgadoFilter}
										onChange={(e) => onJuzgadoFilterChange?.(String(e.target.value))}
										displayEmpty
										inputProps={{ "aria-label": "Filtrar archivadas por radicación" }}
										data-testid="archived-juzgado-filter"
										sx={selectSx}
									>
										<MenuItem value="">Radicación: todas</MenuItem>
										{/* Juzgados y salas por las que pasó la causa (13/11/2026): una causa puede estar en las dos. Los títulos lo
										    dicen (4/12/2026): la suma de las salas no es lo que hoy está en Cámara. */}
										{juzgadoOptions.flatMap((o, i) => {
											const titulo =
												o.grupo && o.grupo !== juzgadoOptions[i - 1]?.grupo
													? o.grupo === "sala"
														? "Sala de radicación"
														: "Juzgado de origen"
													: null;
											const item = (
												<MenuItem key={o.value} value={o.value}>
													{o.label} ({o.count})
												</MenuItem>
											);
											return titulo ? [<ListSubheader key={`h-${o.grupo}`}>{titulo}</ListSubheader>, item] : [item];
										})}
									</Select>
								</FormControl>
							)}
							{showUbicacionFilter && (
								<FormControl size="small" sx={{ minWidth: { xs: "100%", sm: 190 } }}>
									<Select
										value={ubicacionFilter}
										onChange={(e) => onUbicacionFilterChange?.(String(e.target.value))}
										displayEmpty
										inputProps={{ "aria-label": "Filtrar archivadas por ubicación actual" }}
										data-testid="archived-ubicacion-filter"
										sx={selectSx}
									>
										<MenuItem value="">Ubicación actual: todas</MenuItem>
										{ubicacionOptions.map((o) => (
											<MenuItem key={o.value} value={o.value}>
												{o.label} ({o.count})
											</MenuItem>
										))}
									</Select>
								</FormControl>
							)}
							{showSort && (
								<FormControl size="small" sx={{ minWidth: { xs: "100%", sm: 200 } }}>
									<Select
										value={sortValue}
										onChange={(e) => onSortChange?.(String(e.target.value))}
										displayEmpty
										inputProps={{ "aria-label": "Ordenar archivadas" }}
										data-testid="archived-sort"
										sx={selectSx}
									>
										<MenuItem value="">Orden: último movimiento</MenuItem>
										<MenuItem value="ubicacion">Orden: ubicación actual (Cámara, Corte, Juzgado)</MenuItem>
										<MenuItem value="folderName">Orden: carátula</MenuItem>
										<MenuItem value="updatedAt">Orden: última actualización</MenuItem>
									</Select>
								</FormControl>
							)}
							{showResponsableFilter && (
								<FormControl size="small" sx={{ minWidth: { xs: "100%", sm: 220 } }}>
									<Select
										value={responsableFilter}
										onChange={(e) => onResponsableFilterChange?.(String(e.target.value))}
										displayEmpty
										inputProps={{ "aria-label": "Filtrar archivadas por responsable" }}
										data-testid="archived-responsable-filter"
										sx={selectSx}
									>
										<MenuItem value="">Todos los responsables</MenuItem>
										<MenuItem value="ninguno">Sin responsable</MenuItem>
										{responsableOptions.map((o) => (
											<MenuItem key={o.id} value={o.id}>
												{o.name}
											</MenuItem>
										))}
									</Select>
								</FormControl>
							)}
						</Stack>
						{/* Qué mide cada filtro y qué cuentan los números (4/12/2026, consulta de Silvia): las salas son por dónde pasó la
						    causa y suman más que las que hoy están en Cámara; cada número ya tiene en cuenta el otro filtro. */}
						{(showJuzgadoFilter || showUbicacionFilter) && (
							<Typography
								data-testid="archived-filtros-ayuda"
								sx={{ fontSize: "0.72rem", color: "text.secondary", letterSpacing: "-0.005em", lineHeight: 1.45 }}
							>
								{showJuzgadoFilter && (
									<>
										<Box component="span" sx={{ fontWeight: 600, color: "text.primary" }}>
											Radicación
										</Box>
										: juzgado de origen y Sala de radicación en Cámara, aunque la causa haya vuelto al juzgado.{" "}
									</>
								)}
								{showUbicacionFilter && (
									<>
										<Box component="span" sx={{ fontWeight: 600, color: "text.primary" }}>
											Ubicación actual
										</Box>
										: dónde está hoy el expediente.{" "}
									</>
								)}
								{showJuzgadoFilter &&
									showUbicacionFilter &&
									"El número de cada opción cuenta las carpetas que verás al elegirla, con el otro filtro aplicado."}
							</Typography>
						)}
					</Stack>
				)}

				{/* Piso de alto: en celular el aviso + filtros + paginación se comían todo y la tabla
				    quedaba sin filas visibles. Con el piso, el que scrollea es el contenido del modal. */}
				<Box sx={{ flex: 1, display: "flex", flexDirection: "column", minHeight: isPhone ? 440 : 280, position: "relative" }}>
					{fetching && (
						<Box
							sx={{
								position: "absolute",
								inset: 0,
								zIndex: 3,
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								bgcolor: alpha(theme.palette.background.paper, 0.55),
								borderRadius: 1.5,
							}}
						>
							<CircularProgress size={26} sx={{ color: BRAND_BLUE }} />
						</Box>
					)}
					{loading ? (
						<Stack alignItems="center" justifyContent="center" sx={{ flex: 1 }} spacing={1.25}>
							<CircularProgress size={28} sx={{ color: BRAND_BLUE }} />
							<Typography sx={{ fontSize: "0.78rem", color: "text.secondary", letterSpacing: "-0.005em" }}>Cargando archivados…</Typography>
						</Stack>
					) : items.length === 0 ? (
						<Stack alignItems="center" justifyContent="center" sx={{ flex: 1 }}>
							<EmptyResults
								message={
									searchText.trim()
										? `No se encontraron ${itemLabelPlural} para "${searchText.trim()}"`
										: responsableFilter || juzgadoFilter || ubicacionFilter
										? `No hay ${itemLabelPlural} archivad${itemType === "contacts" ? "os" : "as"} con ese filtro`
										: `No hay ${itemLabelPlural} archivad${itemType === "contacts" ? "os" : "as"}`
								}
							/>
						</Stack>
					) : (
						<Box
							sx={{
								borderRadius: 1.5,
								border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.18 : 0.12)}`,
								overflow: "hidden",
								flex: 1,
								display: "flex",
								flexDirection: "column",
								bgcolor: "background.paper",
							}}
						>
							<TableContainer sx={{ flex: 1, minHeight: 0 }}>
								<Table stickyHeader sx={tableSx}>
									<TableHead>
										<TableRow>
											<TableCell padding="checkbox" sx={{ position: "sticky !important", top: 0, zIndex: 2 }}>
												<Checkbox
													indeterminate={selected.length > 0 && selected.length < items.length}
													checked={items.length > 0 && selected.length === items.length}
													onChange={handleSelectAllClick}
													inputProps={{ "aria-label": "select all items" }}
													sx={checkboxSx}
												/>
											</TableCell>
											{columns.map((column) => (
												<TableCell
													key={column.id}
													style={{ minWidth: column.minWidth }}
													sx={{ position: "sticky !important", top: 0, zIndex: 2 }}
												>
													{column.label}
												</TableCell>
											))}
										</TableRow>
									</TableHead>
									<TableBody>
										{items.map((item) => {
											const isItemSelected = isSelected(item._id);
											return (
												<TableRow
													hover
													onClick={() => handleClick(item._id)}
													role="checkbox"
													aria-checked={isItemSelected}
													tabIndex={-1}
													key={item._id}
													selected={isItemSelected}
												>
													<TableCell padding="checkbox">
														<Checkbox checked={isItemSelected} sx={checkboxSx} />
													</TableCell>

													{itemType === "contacts" ? (
														<>
															<TableCell>
																<Typography sx={{ fontSize: "0.85rem", fontWeight: 600, letterSpacing: "-0.005em", color: "text.primary" }}>
																	{`${item.name} ${item.lastName || ""}`.trim()}
																</Typography>
															</TableCell>
															<TableCell>
																<Typography sx={{ fontSize: "0.8rem", color: "text.secondary", letterSpacing: "-0.005em" }}>
																	{item.email || "—"}
																</Typography>
															</TableCell>
															<TableCell>
																<Typography sx={{ fontSize: "0.8rem", color: "text.primary", fontVariantNumeric: "tabular-nums" }}>
																	{item.phone || "—"}
																</Typography>
															</TableCell>
														</>
													) : (
														<>
															<TableCell>
																<Typography sx={{ fontSize: "0.85rem", fontWeight: 600, letterSpacing: "-0.005em", color: "text.primary" }}>
																	{item.folderName}
																</Typography>
																{/* Número de expediente debajo de la carátula (13/11/2026): CUIJ en IOL/EJE, número en el resto. */}
																{(item.judFolder?.cuij || item.judFolder?.numberJudFolder) && (
																	<Typography
																		sx={{
																			fontSize: "0.72rem",
																			color: "text.secondary",
																			fontVariantNumeric: "tabular-nums",
																			letterSpacing: "-0.005em",
																		}}
																	>
																		{item.judFolder?.cuij || item.judFolder?.numberJudFolder}
																	</Typography>
																)}
															</TableCell>
															<TableCell>
																<Typography sx={{ fontSize: "0.8rem", color: "text.secondary", letterSpacing: "-0.005em" }}>
																	{item.materia || "—"}
																</Typography>
															</TableCell>
															<TableCell>
																<Typography
																	sx={{ fontSize: "0.78rem", color: "text.primary", letterSpacing: "-0.005em", whiteSpace: "nowrap" }}
																>
																	{radicacionOrigen(item) || "—"}
																</Typography>
																{radicacionSegunda(item) && (
																	<Typography sx={{ fontSize: "0.7rem", color: "text.secondary", letterSpacing: "-0.005em" }}>
																		{radicacionSegunda(item)}
																	</Typography>
																)}
															</TableCell>
															<TableCell>
																<Typography
																	sx={{ fontSize: "0.78rem", color: "text.primary", letterSpacing: "-0.005em", whiteSpace: "nowrap" }}
																>
																	{ubicacionInstancia(item) || "—"}
																</Typography>
																{ubicacionTexto(item) && (
																	<Tooltip title={ubicacionTexto(item)} placement="top-start" enterDelay={400}>
																		<Typography
																			noWrap
																			sx={{
																				display: "block",
																				maxWidth: isFullScreen ? 360 : 200,
																				fontSize: "0.7rem",
																				color: "text.secondary",
																				letterSpacing: "-0.005em",
																			}}
																		>
																			{ubicacionTexto(item)}
																		</Typography>
																	</Tooltip>
																)}
															</TableCell>
															<TableCell>
																<StatusPill value={item.status} />
															</TableCell>
															<TableCell>
																<Typography sx={{ fontSize: "0.78rem", color: "text.secondary", letterSpacing: "-0.005em" }}>
																	{archivedContextLabel(item)}
																</Typography>
															</TableCell>
															<TableCell>
																<Typography sx={{ fontSize: "0.78rem", color: "text.primary", fontVariantNumeric: "tabular-nums" }}>
																	{item.lastMovementDate ? new Date(item.lastMovementDate).toLocaleDateString("es-AR") : "—"}
																</Typography>
															</TableCell>
															{showResponsables && (
																<TableCell>
																	<TaskAssignees ids={item.responsables} max={3} emptyLabel="Sin responsable" />
																</TableCell>
															)}
														</>
													)}
												</TableRow>
											);
										})}
									</TableBody>
								</Table>
							</TableContainer>
						</Box>
					)}
				</Box>

				{pagination && (
					<Stack
						direction={{ xs: "column", sm: "row" }}
						alignItems={{ xs: "stretch", sm: "center" }}
						justifyContent="space-between"
						spacing={1.5}
						sx={{ mt: 2, flexShrink: 0 }}
					>
						<Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
							<Typography sx={{ fontSize: "0.72rem", color: "text.secondary", letterSpacing: "-0.005em" }}>
								{items.length > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0}–
								{Math.min(pagination.page * pagination.limit, pagination.total)} de{" "}
								<Box component="span" sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 600, color: "text.primary" }}>
									{pagination.total}
								</Box>
							</Typography>
							{onPageSizeChange && (
								<FormControl size="small" sx={{ minWidth: 120 }}>
									<Select
										value={pagination.limit}
										onChange={(e) => onPageSizeChange(Number(e.target.value))}
										disabled={loading || fetching}
										sx={selectSx}
									>
										<MenuItem value={5}>5 por página</MenuItem>
										<MenuItem value={10}>10 por página</MenuItem>
										<MenuItem value={25}>25 por página</MenuItem>
										<MenuItem value={50}>50 por página</MenuItem>
									</Select>
								</FormControl>
							)}
						</Stack>
						{onPageChange && (
							<Pagination
								count={pagination.totalPages}
								page={pagination.page}
								onChange={(_event, page) => onPageChange(page)}
								disabled={loading || fetching}
								showFirstButton
								showLastButton
								size="small"
								sx={paginationSx}
							/>
						)}
					</Stack>
				)}
			</DialogContent>

			<DialogActions sx={{ px: 3, py: 2, borderTop: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.18 : 0.1)}` }}>
				<Button onClick={onClose} disabled={loading} sx={ghostBtnSx}>
					Cancelar
				</Button>
				{onDeleteSelected && itemType === "folders" && (
					<Button
						variant="outlined"
						color="error"
						size="small"
						disabled={selected.length === 0 || loading}
						onClick={() => onDeleteSelected(selected)}
						sx={{ textTransform: "none" }}
						data-testid="archived-delete-btn"
					>
						{`Eliminar${selected.length > 0 ? ` (${selected.length})` : ""}`}
					</Button>
				)}
				{onAssignResponsables && (
					<Button
						variant="outlined"
						onClick={() => onAssignResponsables(selected)}
						disabled={selected.length === 0 || loading}
						startIcon={<UserEdit size={15} variant="Linear" />}
						sx={ghostBtnSx}
						data-testid="archived-assign-responsable-btn"
					>
						{`Asignar responsable${selected.length > 0 ? ` (${selected.length})` : ""}`}
					</Button>
				)}
				<Button
					variant="contained"
					onClick={handleUnarchive}
					disabled={selected.length === 0 || loading}
					startIcon={loading ? <CircularProgress size={14} color="inherit" /> : <Archive size={15} variant="Linear" />}
					sx={brandPrimarySx}
				>
					{loading ? "Procesando…" : `Desarchivar${selected.length > 0 ? ` (${selected.length})` : ""}`}
				</Button>
			</DialogActions>
		</Dialog>
	);
};

export default ArchivedItemsModal;
