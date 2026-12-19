import React from "react";
import { useState, useMemo } from "react";
import { useParams } from "react-router";
import { useNavigate } from "react-router-dom";
import dayjs from "utils/dayjs-config";
import { fechaCalculo } from "utils/calculatorDate";
import {
	Skeleton,
	Grid,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	Typography,
	IconButton,
	Box,
	useTheme,
	alpha,
	useMediaQuery,
	Collapse,
	Button,
	Tooltip,
	CircularProgress,
} from "@mui/material";
import MainCard from "components/MainCard";
import SimpleBar from "components/third-party/SimpleBar";
import {
	Calculator,
	TrendUp,
	TrendDown,
	Trash,
	Add,
	ArrowDown2,
	ArrowUp2,
	Coin,
	ExportSquare,
	DocumentDownload,
	Edit2,
} from "iconsax-react";
import ModalCalcTable from "../modals/ModalCalcTable";
import ModalCalcData from "../modals/ModalCalcData";
import { dispatch, useSelector } from "store";
import { deleteCalculator } from "store/reducers/calculator";
import { enqueueSnackbar } from "notistack";
import { motion, AnimatePresence } from "framer-motion";
import { useTeam } from "contexts/TeamContext";

import { CalculatorType } from "types/calculator";
import { BRAND_BLUE, LIVE_GREEN, STALE_AMBER } from "themes/dashboardTokens";
import { destinoCalculo, esRetroactivoPrevisional, etiquetaCalculo, rutaEditarRetroactivo, RUTA_MIS_CALCULOS } from "utils/calculatorLinks";
import { descargarPdfGuardado, tieneDetalleParaPdf } from "utils/previsionalGuardado";
import { sePuedeReabrir } from "sections/forms/wizard/calc-previsional/retroactivo/formModel/valoresDesdeGuardado";
import AlertCalculatorDelete from "sections/apps/calculator/AlertCalculatorDelete";

const formatAmount = (amount: number | null | undefined): string => {
	if (amount == null) return "No disponible";
	return `$${amount.toLocaleString("es-AR")}`;
};

const cardVariants = {
	hidden: { opacity: 0, y: 16 },
	visible: { opacity: 1, y: 0 },
	exit: { opacity: 0, y: -16 },
};

// Pill mapping: type → brand accent (los mismos colores que «Mis cálculos»)
const getTypeAccent = (type: string, errorMain: string): string => {
	switch (type) {
		case "Calculado":
			return BRAND_BLUE;
		case "Reclamado":
			return STALE_AMBER;
		case "Ofertado":
			return LIVE_GREEN;
		default:
			return errorMain;
	}
};

// ── Acciones de una fila ─────────────────────────────────────────────────────
// Abrir el cálculo en su calculadora (Guardados con el cálculo desplegado, o «Mis cálculos») y, para el retroactivo
// previsional, también descargar el PDF y reabrirlo en el wizard. Los montos cargados a mano no tienen a dónde ir.

const actionButtonSx = (accent: string, isDark: boolean) => ({
	width: 28,
	height: 28,
	borderRadius: 0.75,
	color: accent,
	bgcolor: alpha(accent, isDark ? 0.08 : 0.04),
	border: `1px solid ${alpha(accent, isDark ? 0.22 : 0.14)}`,
	"&:hover": {
		bgcolor: alpha(accent, isDark ? 0.18 : 0.1),
	},
});

interface CalcRowActionsProps {
	row: CalculatorType;
	onDelete: (id: string) => void;
	canDelete?: boolean;
	canUpdate?: boolean;
}

const CalcRowActions: React.FC<CalcRowActionsProps> = ({ row, onDelete, canDelete = true, canUpdate = true }) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const navigate = useNavigate();
	const rates = useSelector((state: any) => state.interestRates?.rates || []);
	const [generandoPdf, setGenerandoPdf] = useState(false);

	const destino = destinoCalculo(row);
	const retroactivo = esRetroactivoPrevisional(row);
	const conPdf = retroactivo && tieneDetalleParaPdf((row as any).variables);
	const reabrible = retroactivo && canUpdate && sePuedeReabrir(row);

	const descargarPdf = async () => {
		setGenerandoPdf(true);
		try {
			await descargarPdfGuardado(row, rates);
		} catch {
			enqueueSnackbar("No se pudo generar el PDF del cálculo", { variant: "error" });
		} finally {
			setGenerandoPdf(false);
		}
	};

	return (
		<Stack direction="row" spacing={0.5} justifyContent="flex-end" alignItems="center" onClick={(e) => e.stopPropagation()}>
			{destino && (
				<Tooltip title={destino.label}>
					<IconButton size="small" aria-label={destino.label} onClick={() => navigate(destino.to)} sx={actionButtonSx(BRAND_BLUE, isDark)}>
						<ExportSquare size={14} variant="Bulk" />
					</IconButton>
				</Tooltip>
			)}
			{conPdf && (
				<Tooltip title="Descargar PDF">
					<span>
						<IconButton
							size="small"
							aria-label="Descargar PDF"
							disabled={generandoPdf}
							onClick={descargarPdf}
							sx={actionButtonSx(BRAND_BLUE, isDark)}
						>
							{generandoPdf ? <CircularProgress size={12} /> : <DocumentDownload size={14} variant="Bulk" />}
						</IconButton>
					</span>
				</Tooltip>
			)}
			{reabrible && (
				<Tooltip title="Editar y recalcular">
					<IconButton
						size="small"
						aria-label="Editar y recalcular"
						onClick={() => navigate(rutaEditarRetroactivo(row))}
						sx={actionButtonSx(BRAND_BLUE, isDark)}
					>
						<Edit2 size={14} variant="Bulk" />
					</IconButton>
				</Tooltip>
			)}
			{canDelete && (
				<Tooltip title="Eliminar">
					<IconButton
						size="small"
						aria-label="Eliminar"
						onClick={() => onDelete(row._id)}
						sx={actionButtonSx(theme.palette.error.main, isDark)}
					>
						<Trash size={14} variant="Bulk" />
					</IconButton>
				</Tooltip>
			)}
		</Stack>
	);
};

// Stat card — brand
const StatCard: React.FC<{
	eyebrow: string;
	value: React.ReactNode;
	icon: React.ReactNode;
	subtitle?: string;
	trend?: number;
	accent: string;
	isLoading?: boolean;
	isDark: boolean;
}> = ({ eyebrow, value, icon, subtitle, trend, accent, isLoading, isDark }) => (
	<Box
		sx={{
			p: 1.75,
			borderRadius: 1.5,
			bgcolor: alpha(accent, isDark ? 0.06 : 0.03),
			border: `1px solid ${alpha(accent, isDark ? 0.22 : 0.14)}`,
			height: "100%",
		}}
	>
		<Stack direction="row" spacing={1.25} alignItems="flex-start">
			<Box
				sx={{
					width: 36,
					height: 36,
					borderRadius: 1,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					bgcolor: alpha(accent, isDark ? 0.18 : 0.1),
					border: `1px solid ${alpha(accent, isDark ? 0.32 : 0.22)}`,
					color: accent,
					flexShrink: 0,
				}}
			>
				{icon}
			</Box>
			<Stack spacing={0.125} sx={{ flex: 1, minWidth: 0 }}>
				<Stack direction="row" spacing={0.5} alignItems="center">
					<Box sx={{ width: 3, height: 3, borderRadius: "50%", bgcolor: accent }} />
					<Typography
						sx={{
							fontSize: "0.6rem",
							fontWeight: 600,
							letterSpacing: "0.08em",
							textTransform: "uppercase",
							color: "text.secondary",
						}}
					>
						{eyebrow}
					</Typography>
				</Stack>
				{isLoading ? (
					<Skeleton width="80%" height={28} />
				) : (
					<Typography
						sx={{
							fontSize: "1.15rem",
							fontWeight: 700,
							color: accent,
							letterSpacing: "-0.015em",
							fontVariantNumeric: "tabular-nums",
							lineHeight: 1.2,
						}}
					>
						{value}
					</Typography>
				)}
				{subtitle && (
					<Typography
						sx={{
							fontSize: "0.68rem",
							color: "text.secondary",
							letterSpacing: "-0.005em",
							overflow: "hidden",
							textOverflow: "ellipsis",
							whiteSpace: "nowrap",
						}}
					>
						{subtitle}
					</Typography>
				)}
			</Stack>
			{trend !== undefined && (
				<Box sx={{ flexShrink: 0 }}>
					<Stack direction="row" spacing={0.375} alignItems="center">
						{trend === 0 ? (
							<Box sx={{ width: 8, height: 2, bgcolor: "text.disabled", borderRadius: 1 }} />
						) : trend > 0 ? (
							<TrendUp size={12} variant="Bulk" color={LIVE_GREEN} />
						) : (
							<TrendDown size={12} variant="Bulk" color={LIVE_GREEN === accent ? STALE_AMBER : LIVE_GREEN} />
						)}
						<Typography
							sx={{
								fontSize: "0.7rem",
								fontWeight: 700,
								color: trend === 0 ? "text.secondary" : trend > 0 ? LIVE_GREEN : STALE_AMBER,
								letterSpacing: "-0.005em",
								fontVariantNumeric: "tabular-nums",
							}}
						>
							{trend === 0 ? "Base" : `${Math.abs(trend).toFixed(0)}%`}
						</Typography>
					</Stack>
				</Box>
			)}
		</Stack>
	</Box>
);

interface MobileCalcCardProps {
	row: CalculatorType;
	index: number;
	onDelete: (id: string) => void;
	previousAmount?: number;
	canDelete?: boolean;
	canUpdate?: boolean;
}

const MobileCalcCard: React.FC<MobileCalcCardProps> = ({ row, onDelete, previousAmount, canDelete = true, canUpdate = true }) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const errorColor = theme.palette.error.main;
	const [expanded, setExpanded] = useState(false);
	const typeAccent = getTypeAccent(row.type || "", errorColor);
	const percentageChange = previousAmount && row.amount ? ((row.amount - previousAmount) / previousAmount) * 100 : null;

	return (
		<Box
			sx={{
				mb: 1.25,
				borderRadius: 1.25,
				border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.18 : 0.1)}`,
				bgcolor: theme.palette.background.paper,
				transition: "all 180ms ease",
				"&:hover": {
					borderColor: alpha(BRAND_BLUE, isDark ? 0.36 : 0.26),
					bgcolor: alpha(BRAND_BLUE, isDark ? 0.04 : 0.02),
				},
			}}
		>
			<Box sx={{ p: 1.5, cursor: "pointer" }} onClick={() => setExpanded(!expanded)}>
				<Stack spacing={1.25}>
					<Stack direction="row" justifyContent="space-between" alignItems="flex-start">
						<Stack spacing={0.5} sx={{ minWidth: 0 }}>
							<Stack direction="row" spacing={0.75} alignItems="center">
								<Box
									sx={{
										display: "inline-flex",
										alignItems: "center",
										gap: 0.5,
										px: 0.75,
										py: 0.125,
										borderRadius: 0.625,
										bgcolor: alpha(typeAccent, isDark ? 0.16 : 0.1),
										border: `1px solid ${alpha(typeAccent, isDark ? 0.32 : 0.22)}`,
									}}
								>
									<Box sx={{ width: 4, height: 4, borderRadius: "50%", bgcolor: typeAccent }} />
									<Typography
										sx={{
											fontSize: "0.62rem",
											fontWeight: 600,
											color: typeAccent,
											letterSpacing: "0.04em",
											textTransform: "uppercase",
											lineHeight: 1,
										}}
									>
										{row.type || "N/D"}
									</Typography>
								</Box>
								<Typography sx={{ fontSize: "0.7rem", color: "text.secondary", letterSpacing: "-0.005em" }}>
									{row.date ? dayjs(row.date).fromNow() : "N/D"}
								</Typography>
							</Stack>
							<Typography
								sx={{
									fontSize: "1rem",
									fontWeight: 700,
									color: "text.primary",
									letterSpacing: "-0.015em",
									fontVariantNumeric: "tabular-nums",
								}}
							>
								{formatAmount(row.amount)}
							</Typography>
							{etiquetaCalculo(row) && (
								<Typography sx={{ fontSize: "0.7rem", color: "text.secondary", letterSpacing: "-0.005em" }}>
									{etiquetaCalculo(row)}
								</Typography>
							)}
						</Stack>
					</Stack>

					<Stack direction="row" justifyContent="space-between" alignItems="center">
						<Typography sx={{ fontSize: "0.78rem", color: "text.secondary", letterSpacing: "-0.005em" }}>
							{fechaCalculo(row.date) === "-" ? "N/D" : fechaCalculo(row.date)}
						</Typography>
						{percentageChange !== null && (
							<Stack direction="row" spacing={0.375} alignItems="center">
								{percentageChange > 0 ? (
									<TrendUp size={12} variant="Bulk" color={LIVE_GREEN} />
								) : (
									<TrendDown size={12} variant="Bulk" color={STALE_AMBER} />
								)}
								<Typography
									sx={{
										fontSize: "0.7rem",
										fontWeight: 600,
										color: percentageChange > 0 ? LIVE_GREEN : STALE_AMBER,
										letterSpacing: "-0.005em",
										fontVariantNumeric: "tabular-nums",
									}}
								>
									{Math.abs(percentageChange).toFixed(1)}%
								</Typography>
							</Stack>
						)}
					</Stack>
				</Stack>
			</Box>

			<Collapse in={expanded}>
				<Box
					sx={{
						borderTop: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.12 : 0.08)}`,
						p: 1.5,
						bgcolor: alpha(BRAND_BLUE, isDark ? 0.04 : 0.02),
					}}
				>
					<Stack direction="row" justifyContent="space-between">
						<Typography
							sx={{
								fontSize: "0.6rem",
								fontWeight: 600,
								letterSpacing: "0.08em",
								textTransform: "uppercase",
								color: "text.secondary",
							}}
						>
							Parte
						</Typography>
						<Typography sx={{ fontSize: "0.78rem", fontWeight: 500, color: "text.primary", letterSpacing: "-0.005em" }}>
							{row.user || "—"}
						</Typography>
					</Stack>
					<Box sx={{ mt: 1.25 }}>
						<CalcRowActions row={row} onDelete={onDelete} canDelete={canDelete} canUpdate={canUpdate} />
					</Box>
				</Box>
			</Collapse>
		</Box>
	);
};

const CalcTableResponsive = ({
	title,
	folderData,
}: {
	title: string;
	folderData: { folderName: string; monto: number; groupId?: string };
}) => {
	void title;
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const errorColor = theme.palette.error.main;
	const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
	const isTablet = useMediaQuery(theme.breakpoints.down("md"));
	const [open, setOpen] = useState(false);
	const [openItemModal, setOpenItemModal] = useState(false);
	// Cálculo a eliminar: se confirma antes, como en «Mis cálculos»
	const [aEliminar, setAEliminar] = useState<{ id: string; titulo: string } | null>(null);
	const { selectedCalculators, isLoader } = useSelector((state) => state.calculator);

	const { id } = useParams();
	const navigate = useNavigate();
	const { canDelete, canCreate, canUpdate } = useTeam();

	const sortedData = useMemo(
		() => selectedCalculators.slice().sort((a: any, b: any) => dayjs(b.date).diff(dayjs(a.date))),
		[selectedCalculators],
	);

	const latestOfferedAmount = useMemo(() => {
		const latestOffered = sortedData.find((item: any) => item.type === "Ofertado");
		return latestOffered?.amount ?? null;
	}, [sortedData]);

	const calculateTrend = useMemo(() => {
		if (sortedData.length < 2) return undefined;
		const latest = sortedData[0]?.amount || 0;
		const previous = sortedData[1]?.amount || 0;
		if (previous === 0) return undefined;
		return ((latest - previous) / previous) * 100;
	}, [sortedData]);

	const firstClaimedData = useMemo(() => {
		const claimedCalcs = sortedData.filter((item: any) => item.type === "Reclamado");
		if (claimedCalcs.length === 0) return null;
		const firstClaimed = claimedCalcs[claimedCalcs.length - 1];
		return {
			date: firstClaimed?.date,
			amount: firstClaimed?.amount,
		};
	}, [sortedData]);

	const differencePercentage = useMemo(() => {
		const claimedAmount = firstClaimedData?.amount ?? folderData?.monto;
		if (!claimedAmount || !latestOfferedAmount) return null;
		return ((latestOfferedAmount / claimedAmount) * 100).toFixed(1);
	}, [firstClaimedData?.amount, folderData?.monto, latestOfferedAmount]);

	const showEmptyState = !isLoader && sortedData.length === 0;

	const pedirEliminar = (calcId: string) => {
		const calc: any = sortedData.find((c: any) => c._id === calcId);
		const nombre = etiquetaCalculo(calc) || calc?.type || "Cálculo";
		const fecha = calc?.date ? fechaCalculo(calc.date) : null;
		setAEliminar({ id: calcId, titulo: fecha ? `${nombre} del ${fecha}` : nombre });
	};

	const handleDelete = async (calcId: string) => {
		try {
			const result = await dispatch(deleteCalculator(calcId));
			if (result.success) {
				enqueueSnackbar("Cálculo eliminado correctamente", {
					variant: "success",
					anchorOrigin: { vertical: "bottom", horizontal: "right" },
				});
			} else {
				enqueueSnackbar(result.error || "Error al eliminar el cálculo", {
					variant: "error",
					anchorOrigin: { vertical: "bottom", horizontal: "right" },
				});
			}
		} catch (error) {
			enqueueSnackbar("Error inesperado al eliminar el cálculo", {
				variant: "error",
				anchorOrigin: { vertical: "bottom", horizontal: "right" },
			});
		}
	};

	const TypePill = ({ type }: { type: string }) => {
		const accent = getTypeAccent(type, errorColor);
		return (
			<Box
				sx={{
					display: "inline-flex",
					alignItems: "center",
					gap: 0.5,
					px: 0.75,
					py: 0.125,
					borderRadius: 0.625,
					bgcolor: alpha(accent, isDark ? 0.16 : 0.1),
					border: `1px solid ${alpha(accent, isDark ? 0.32 : 0.22)}`,
				}}
			>
				<Box sx={{ width: 4, height: 4, borderRadius: "50%", bgcolor: accent }} />
				<Typography
					sx={{
						fontSize: "0.62rem",
						fontWeight: 600,
						color: accent,
						letterSpacing: "0.04em",
						textTransform: "uppercase",
						lineHeight: 1,
					}}
				>
					{type}
				</Typography>
			</Box>
		);
	};

	const EmptyState = () => (
		<Box
			sx={{
				p: 3.5,
				textAlign: "center",
				bgcolor: alpha(BRAND_BLUE, isDark ? 0.04 : 0.02),
				border: `1px dashed ${alpha(BRAND_BLUE, isDark ? 0.28 : 0.2)}`,
				borderRadius: 1.5,
			}}
		>
			<Box
				sx={{
					width: 56,
					height: 56,
					borderRadius: 1.5,
					display: "inline-flex",
					alignItems: "center",
					justifyContent: "center",
					bgcolor: alpha(BRAND_BLUE, isDark ? 0.14 : 0.08),
					border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.28 : 0.18)}`,
					color: BRAND_BLUE,
					mb: 1.5,
				}}
			>
				<Calculator size={28} variant="Bulk" />
			</Box>
			<Typography sx={{ fontSize: "1rem", fontWeight: 600, color: "text.primary", letterSpacing: "-0.015em" }}>
				Sin cálculos registrados
			</Typography>
			<Typography sx={{ fontSize: "0.82rem", color: "text.secondary", letterSpacing: "-0.005em", mt: 0.5, maxWidth: 320, mx: "auto" }}>
				Empezá agregando tu primer cálculo o registro.
			</Typography>
		</Box>
	);

	const ctaButtonSx = {
		textTransform: "none" as const,
		fontWeight: 600,
		letterSpacing: "-0.005em",
		bgcolor: BRAND_BLUE,
		color: "#fff",
		borderRadius: 1.25,
		py: 1,
		boxShadow: "none",
		"&:hover": { bgcolor: alpha(BRAND_BLUE, 0.88), boxShadow: "none" },
	};
	const ghostCtaSx = {
		textTransform: "none" as const,
		fontWeight: 600,
		letterSpacing: "-0.005em",
		color: BRAND_BLUE,
		borderRadius: 1.25,
		py: 1,
		border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.22 : 0.14)}`,
		bgcolor: "transparent",
		"&:hover": {
			bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.04),
			borderColor: alpha(BRAND_BLUE, isDark ? 0.36 : 0.26),
		},
	};

	return (
		<MainCard
			content={false}
			sx={{
				"& .MuiCardContent-root": { p: 0 },
				borderRadius: 1.5,
				border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.18 : 0.1)}`,
				boxShadow: "none",
				overflow: "hidden",
			}}
		>
			<ModalCalcData open={openItemModal} setOpen={setOpenItemModal} folderId={id} folderName={folderData?.folderName} />
			<ModalCalcTable open={open} setOpen={setOpen} folderName={folderData?.folderName} folderId={id} />

			<Box sx={{ p: 2 }}>
				{/* Stats */}
				<Grid container spacing={1.5} sx={{ mb: 2 }}>
					<Grid item xs={12} sm={6}>
						<StatCard
							eyebrow="Monto reclamado"
							value={formatAmount(firstClaimedData?.amount ?? folderData?.monto ?? null)}
							icon={<Calculator size={18} variant="Bulk" />}
							accent={BRAND_BLUE}
							subtitle={firstClaimedData?.date ? `Registrado el ${fechaCalculo(firstClaimedData.date)}` : "Monto inicial del reclamo"}
							trend={0}
							isLoading={isLoader}
							isDark={isDark}
						/>
					</Grid>
					<Grid item xs={12} sm={6}>
						<StatCard
							eyebrow="Último ofrecimiento"
							value={latestOfferedAmount !== null ? formatAmount(latestOfferedAmount) : "Sin ofertas"}
							icon={<Coin size={18} variant="Bulk" />}
							accent={latestOfferedAmount ? LIVE_GREEN : STALE_AMBER}
							subtitle={differencePercentage ? `${differencePercentage}% del monto reclamado` : "Aún no hay ofertas registradas"}
							trend={calculateTrend}
							isLoading={isLoader}
							isDark={isDark}
						/>
					</Grid>
				</Grid>

				{/* Content */}
				{showEmptyState ? (
					<>
						<EmptyState />
						{canCreate && (
							<Stack direction={{ xs: "column", sm: "row" }} spacing={1.25} sx={{ mt: 2 }}>
								<Button
									variant="contained"
									fullWidth
									startIcon={<Add size={16} variant="Bulk" />}
									onClick={() => setOpenItemModal(true)}
									sx={ctaButtonSx}
								>
									Nuevo monto
								</Button>
								<Button fullWidth onClick={() => setOpen(true)} sx={ghostCtaSx}>
									Gestionar cálculos
								</Button>
							</Stack>
						)}
					</>
				) : (
					<>
						{isMobile ? (
							<Box sx={{ maxHeight: 400, overflow: "auto" }}>
								<AnimatePresence>
									{sortedData.map((row: CalculatorType, index: number) => (
										<motion.div
											key={row._id}
											variants={cardVariants}
											initial="hidden"
											animate="visible"
											exit="exit"
											transition={{ delay: index * 0.04 }}
										>
											<MobileCalcCard
												row={row}
												index={index}
												onDelete={pedirEliminar}
												previousAmount={index < sortedData.length - 1 ? sortedData[index + 1].amount : undefined}
												canDelete={canDelete}
												canUpdate={canUpdate}
											/>
										</motion.div>
									))}
								</AnimatePresence>
							</Box>
						) : (
							<Box
								sx={{
									borderRadius: 1.5,
									border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.18 : 0.1)}`,
									overflow: "hidden",
								}}
							>
								<SimpleBar sx={{ maxHeight: 400 }}>
									<TableContainer>
										<Table size="small">
											<TableHead>
												<TableRow
													sx={{
														bgcolor: alpha(BRAND_BLUE, isDark ? 0.06 : 0.03),
														"& th": {
															borderBottom: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.18 : 0.1)}`,
															fontSize: "0.6rem",
															fontWeight: 600,
															letterSpacing: "0.08em",
															textTransform: "uppercase",
															color: "text.secondary",
															py: 1,
															px: isTablet ? 1.5 : 2,
														},
													}}
												>
													<TableCell>Fecha</TableCell>
													<TableCell>Tipo</TableCell>
													<TableCell>Parte</TableCell>
													<TableCell align="right">Monto</TableCell>
													<TableCell align="right" sx={{ width: 140 }}></TableCell>
												</TableRow>
											</TableHead>
											<TableBody>
												{sortedData.map((row: CalculatorType, index: number) => {
													const prevAmount = index < sortedData.length - 1 ? sortedData[index + 1].amount : null;
													// Clic en la fila: abre el cálculo en su calculadora (los montos cargados a mano no tienen destino)
													const destino = destinoCalculo(row);
													const etiqueta = etiquetaCalculo(row);
													return (
														<TableRow
															key={row._id}
															onClick={destino ? () => navigate(destino.to) : undefined}
															title={destino?.label}
															sx={{
																cursor: destino ? "pointer" : "default",
																"& td": {
																	borderBottom: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.12 : 0.08)}`,
																	py: 1.25,
																	px: isTablet ? 1.5 : 2,
																},
																"&:last-child td": { borderBottom: "none" },
																transition: "background 180ms ease",
																"&:hover": {
																	bgcolor: alpha(BRAND_BLUE, isDark ? 0.04 : 0.02),
																},
															}}
														>
															<TableCell>
																<Stack spacing={0.125}>
																	<Typography
																		sx={{
																			fontSize: "0.82rem",
																			fontWeight: 600,
																			color: "text.primary",
																			letterSpacing: "-0.005em",
																			fontVariantNumeric: "tabular-nums",
																		}}
																	>
																		{fechaCalculo(row.date) === "-" ? "N/D" : fechaCalculo(row.date)}
																	</Typography>
																	<Typography sx={{ fontSize: "0.68rem", color: "text.secondary", letterSpacing: "-0.005em" }}>
																		{row.date ? dayjs(row.date).fromNow() : "N/D"}
																	</Typography>
																</Stack>
															</TableCell>
															<TableCell>
																<Stack spacing={0.375} alignItems="flex-start">
																	<TypePill type={row.type || "N/D"} />
																	{etiqueta && (
																		<Typography sx={{ fontSize: "0.68rem", color: "text.secondary", letterSpacing: "-0.005em" }}>
																			{etiqueta}
																		</Typography>
																	)}
																</Stack>
															</TableCell>
															<TableCell>
																<Typography sx={{ fontSize: "0.78rem", color: "text.secondary", letterSpacing: "-0.005em" }}>
																	{row.user || "—"}
																</Typography>
															</TableCell>
															<TableCell align="right">
																<Stack spacing={0.125} alignItems="flex-end">
																	<Typography
																		sx={{
																			fontSize: "0.88rem",
																			fontWeight: 700,
																			color: "text.primary",
																			letterSpacing: "-0.005em",
																			fontVariantNumeric: "tabular-nums",
																		}}
																	>
																		{formatAmount(row.amount)}
																	</Typography>
																	{prevAmount !== null && row.amount && prevAmount && (
																		<Stack direction="row" spacing={0.375} alignItems="center">
																			{row.amount > prevAmount ? (
																				<ArrowUp2 size={10} variant="Bulk" color={LIVE_GREEN} />
																			) : (
																				<ArrowDown2 size={10} variant="Bulk" color={STALE_AMBER} />
																			)}
																			<Typography
																				sx={{
																					fontSize: "0.68rem",
																					fontWeight: 600,
																					color: row.amount > prevAmount ? LIVE_GREEN : STALE_AMBER,
																					letterSpacing: "-0.005em",
																					fontVariantNumeric: "tabular-nums",
																				}}
																			>
																				{Math.abs(((row.amount - prevAmount) / prevAmount) * 100).toFixed(1)}%
																			</Typography>
																		</Stack>
																	)}
																</Stack>
															</TableCell>
															<TableCell align="right">
																<CalcRowActions row={row} onDelete={pedirEliminar} canDelete={canDelete} canUpdate={canUpdate} />
															</TableCell>
														</TableRow>
													);
												})}
											</TableBody>
										</Table>
									</TableContainer>
								</SimpleBar>
							</Box>
						)}

						<Stack direction="row" justifyContent="flex-end" sx={{ mt: 1 }}>
							<Button
								size="small"
								endIcon={<ExportSquare size={14} variant="Bulk" />}
								onClick={() => navigate(RUTA_MIS_CALCULOS)}
								sx={{ textTransform: "none", fontWeight: 600, color: BRAND_BLUE, letterSpacing: "-0.005em" }}
							>
								Ver todos en Mis cálculos
							</Button>
						</Stack>

						{canCreate && (
							<Stack direction={{ xs: "column", sm: "row" }} spacing={1.25} sx={{ mt: 2 }}>
								<Button
									variant="contained"
									fullWidth
									startIcon={<Add size={16} variant="Bulk" />}
									onClick={() => setOpenItemModal(true)}
									sx={ctaButtonSx}
								>
									Nuevo monto
								</Button>
								<Button fullWidth onClick={() => setOpen(true)} sx={ghostCtaSx}>
									Gestionar cálculos
								</Button>
							</Stack>
						)}
					</>
				)}
			</Box>
			{/* sin `id`: el diálogo solo confirma; el borrado (con su aviso) lo hace handleDelete */}
			<AlertCalculatorDelete
				title={aEliminar?.titulo || ""}
				open={!!aEliminar}
				handleClose={(confirmado) => {
					const pendiente = aEliminar;
					setAEliminar(null);
					if (confirmado && pendiente) handleDelete(pendiente.id);
				}}
			/>
		</MainCard>
	);
};

export default CalcTableResponsive;
