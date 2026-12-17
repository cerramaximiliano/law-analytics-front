import React, { FC, useCallback, useEffect, useMemo, useRef, useState, Fragment } from "react";
import { useNavigate } from "react-router-dom";

// material-ui
import { alpha, useTheme } from "@mui/material/styles";
import {
	Box,
	Button,
	Chip,
	CircularProgress,
	Collapse,
	Grid,
	Paper,
	Skeleton,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableRow,
	Tooltip,
	Typography,
	useMediaQuery,
} from "@mui/material";

// third-party
import {
	Cell,
	Column,
	HeaderGroup,
	Row,
	useExpanded,
	useFilters,
	useGlobalFilter,
	usePagination,
	useRowSelect,
	useSortBy,
	useTable,
} from "react-table";
import dayjs from "utils/dayjs-config";
import { fechaCalculo } from "utils/calculatorDate";

// project-imports
import MainCard from "components/MainCard";
import ScrollX from "components/ScrollX";
import IconButton from "components/@extended/IconButton";
import { EmptyTable, HeaderSort, SortingSelect, TablePagination, TableRowSelection } from "components/third-party/ReactTable";
import { renderFilterTypes, GlobalFilter } from "utils/react-table";
import AlertCalculatorDelete from "pages/calculator/intereses/components/AlertCalculatorDelete";
import LinkCauseModal from "sections/forms/wizard/calc-laboral/components/linkCauseModal";
import { dispatch, useSelector } from "store";
import { getCalculatorsByFilter, clearSelectedCalculators, updateCalculator } from "store/reducers/calculator";
import { openSnackbar } from "store/reducers/snackbar";
import { InterestRate } from "store/reducers/interestRates";
import TablaRetroactivo, { flagsDeFilas } from "components/calculator/TablaRetroactivo";
import LiquidacionPorTramos from "components/calculator/LiquidacionPorTramos";
import { sePuedeReabrir } from "sections/forms/wizard/calc-previsional/retroactivo/formModel/valoresDesdeGuardado";
import { esHaberCajaGuardado } from "sections/forms/wizard/calc-previsional/haber-caja/formModel/valoresDesdeGuardado";
import { descargarPdfRetroactivo, tieneDetalleParaPdf } from "utils/previsionalPdf";
import { etiquetaVersion, fechaActualizadoAl, puedeMantenerActualizado, tienePercibidoManual } from "utils/previsionalKeepUpdated";
import { AVISO_PERCIBIDO_MANUAL_SIN_ACTUALIZACION, descripcionRefuerzos, nombreIndiceMovilidad } from "services/previsionalService";
import { esFaltaDePack } from "utils/previsionalPack";

// assets
import { ArrowDown2, ArrowUp2, DocumentDownload, Edit2, Eye, EyeSlash, Link21, Refresh, Trash } from "iconsax-react";

// ── Constantes ────────────────────────────────────────────────────────────────

const CustomGlobalFilter = GlobalFilter as any;
const CustomSortingSelect = SortingSelect as any;

const PRESTACION_LABELS: Record<string, string> = {
	jubilacion_ordinaria: "Jubilación Ordinaria",
	pension_derivada: "Pensión derivada",
	retiro_invalidez: "Retiro por invalidez",
	pension_directa: "Pensión directa (art. 97)",
};

const OBRA_SOCIAL_LABELS: Record<string, string> = {
	inssjyp_pami: "INSSJyP (PAMI)",
};

const TOPE_LABELS: Record<string, string> = {
	no: "No",
	si: "Sí",
	actis_caporale_menor_15: '"Actis Caporale" — si el tope es menor al 15%',
	actis_caporale_menor_15_sino_descuenta: '"Actis Caporale" — si es menor al 15%, sino descuenta el 15%',
};

// Las tasas vienen dinámicamente del store; este mapa es sólo fallback para
// valores ya guardados antes de cargar el listado completo.
const TASA_FALLBACK_LABELS: Record<string, string> = {
	tasaPasivaBNA: "Tasa Pasiva BNA",
	tasaPasivaBCRA: "Tasa Pasiva BCRA",
	tasaActivaBNA: "Tasa Activa BNA",
	tasaActivaTnaBNA: "Tasa Activa TNA BNA",
	cer: "CER",
	icl: "ICL BCRA",
	tasaActivaCNAT2601: "Tasa Activa BNA - Acta 2601",
	tasaActivaCNAT2658: "Tasa Activa BNA - Acta 2658",
	tasaActivaCNAT2764: "Tasa Activa BNA - Acta 2764",
	acta2601: "Acta 2601",
	acta2630: "Acta 2630",
};

const formatPesos = (value: number | null | undefined) =>
	value != null ? new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(value) : "-";

const formatDate = (value: string | null | undefined) =>
	!value ? "-" : /^\d{2}\/\d{2}\/\d{4}$/.test(value) ? value : dayjs(value).format("DD/MM/YYYY");

// Los cálculos guardados desde el motor (12/10/2026) traen el formulario en `variables.formulario` y el resultado en
// `variables.resultado`; los anteriores, los campos sueltos en `variables`.
const variablesDe = (calc: any) => {
	const raw = calc?.variables || {};
	return {
		...raw,
		...(raw.formulario || {}),
		reclamante: raw.datosExpediente?.reclamante ?? raw.formulario?.reclamante ?? raw.reclamante,
		totales: raw.resultado?.totales || null,
		resultado: raw.resultado || null,
		// Versiones anteriores que arrastra el hub al actualizar un guardado (PUT /api/calculators/:id)
		historial: Array.isArray(raw.historial) ? raw.historial : [],
	};
};

// ── DetalleMesAMes ────────────────────────────────────────────────────────────

function DetalleMesAMes({ resultado }: { resultado: any }) {
	const [abierto, setAbierto] = useState(false);
	const filas = Array.isArray(resultado?.filas) ? resultado.filas : [];

	if (!filas.length) {
		return (
			<Typography variant="body2" color="text.secondary">
				Este cálculo no tiene el detalle mes a mes guardado.
			</Typography>
		);
	}

	const flags = flagsDeFilas(filas, resultado?.bono?.tratamiento);
	// Con pagos a cuenta se muestra la liquidación por tramos (tabla cortada en cada pago + cuadro Detalle + pagos)
	const porTramos =
		Array.isArray(resultado?.pagos) && resultado.pagos.length > 0 && Array.isArray(resultado?.tramos) && resultado.tramos.length > 0;

	return (
		<Box>
			<Button
				size="small"
				onClick={() => setAbierto((v) => !v)}
				endIcon={abierto ? <ArrowUp2 size={14} /> : <ArrowDown2 size={14} />}
				sx={{ textTransform: "none", mb: 1 }}
			>
				{abierto ? "Ocultar" : "Ver"} el detalle mes a mes ({filas.length} {filas.length === 1 ? "mes" : "meses"})
			</Button>
			<Collapse in={abierto} unmountOnExit>
				{porTramos ? (
					<LiquidacionPorTramos resultado={resultado} />
				) : (
					<TablaRetroactivo filas={filas} {...flags} totales={resultado?.totales || null} maxHeight={440} />
				)}
			</Collapse>
		</Box>
	);
}

// PDF de un cálculo guardado: titular/expediente/prestación salen de `datosExpediente` (o del formulario, en guardados
// sin ese bloque) y la tasa legible del store.
const descargarPdfGuardado = (calc: any, rates: InterestRate[]) => {
	const raw = calc?.variables || {};
	const datos = raw.datosExpediente || {};
	const form = raw.formulario || {};
	const tasa = raw.input?.tasa || form.tasaInteresSentencia || raw.tasaInteresSentencia;
	return descargarPdfRetroactivo({
		resultado: raw.resultado,
		input: raw.input,
		calculatorId: calc?._id || null,
		datos: {
			titular: datos.reclamante || variablesDe(calc).reclamante || calc.user,
			expedienteAdmin: datos.expedienteAdmin || form.expedienteAdmin || raw.expedienteAdmin,
			prestacion: datos.prestacion || form.prestacion || raw.prestacion,
			fechaAdquisicion: datos.fechaAdquisicion || form.fechaAdquisicion || null,
			percibidoDesdeHaberCaja: !!form.cadenaOrigen?.serie && raw.input?.percibido?.modo === "manual",
			carpeta: calc.folderName,
			tasaLabel: rates.find((r) => r.value === tasa)?.label || TASA_FALLBACK_LABELS[tasa],
		},
	});
};

// ── ExpandedRow ───────────────────────────────────────────────────────────────

function ExpandedRow({ row, rates }: { row: Row<any>; rates: InterestRate[] }) {
	const theme = useTheme();
	const vars = variablesDe(row.original);

	const sectionStyle = {
		p: 2,
		bgcolor: alpha(theme.palette.primary.main, 0.04),
		borderRadius: 1,
		border: `1px solid ${alpha(theme.palette.primary.main, 0.12)}`,
	};

	const labelStyle = { color: "text.secondary", fontSize: "0.75rem", fontWeight: 500, mb: 0.25 };
	const valueStyle = { fontWeight: 500 };

	return (
		<Box sx={{ p: 2.5 }}>
			<Grid container spacing={2}>
				{vars.totales && (
					<Grid item xs={12}>
						<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
							Resultado
						</Typography>
						<Paper elevation={0} sx={sectionStyle}>
							<Grid container spacing={2}>
								{[
									["Capital", vars.totales.capital],
									["Intereses", vars.totales.intereses],
									["Pagos a cuenta", vars.totales.pagado],
									["Saldo", vars.totales.saldo],
								].map(([k, v]) => (
									<Grid item xs={6} md={3} key={k as string}>
										<Typography sx={labelStyle}>{k}</Typography>
										<Typography sx={valueStyle}>{formatPesos(v as number)}</Typography>
									</Grid>
								))}
							</Grid>
						</Paper>
					</Grid>
				)}

				{/* Mes a mes (los guardados anteriores al motor no lo tienen) */}
				<Grid item xs={12}>
					<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
						Detalle mes a mes
					</Typography>
					<Paper elevation={0} sx={sectionStyle}>
						<DetalleMesAMes resultado={vars.resultado} />
					</Paper>
				</Grid>

				{/* Datos del expediente */}
				<Grid item xs={12}>
					<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
						Datos del Expediente
					</Typography>
					<Paper elevation={0} sx={sectionStyle}>
						<Grid container spacing={2}>
							<Grid item xs={12} sm={6} md={4}>
								<Typography sx={labelStyle}>Titular / Reclamante</Typography>
								<Typography sx={valueStyle}>{vars.reclamante || row.original.user || "-"}</Typography>
							</Grid>
							<Grid item xs={12} sm={6} md={4}>
								<Typography sx={labelStyle}>Nº Expediente Administrativo</Typography>
								<Typography sx={{ ...valueStyle, fontFamily: "monospace" }}>{vars.expedienteAdmin || "-"}</Typography>
							</Grid>
							<Grid item xs={12} sm={6} md={4}>
								<Typography sx={labelStyle}>Prestación</Typography>
								<Typography sx={valueStyle}>{PRESTACION_LABELS[vars.prestacion] || vars.prestacion || "-"}</Typography>
							</Grid>
							<Grid item xs={12} sm={6} md={4}>
								<Typography sx={labelStyle}>Descuento Obra Social</Typography>
								<Typography sx={valueStyle}>{OBRA_SOCIAL_LABELS[vars.obraSocial] || vars.obraSocial || "Sin descuento"}</Typography>
							</Grid>
							<Grid item xs={12} sm={6} md={4}>
								<Typography sx={labelStyle}>Fecha de Adquisición del Derecho</Typography>
								<Typography sx={valueStyle}>{formatDate(vars.fechaAdquisicion)}</Typography>
							</Grid>
							<Grid item xs={12} sm={6} md={4}>
								<Typography sx={labelStyle}>Fecha de Alta</Typography>
								<Typography sx={valueStyle}>{vars.fechaAlta || "-"}</Typography>
							</Grid>
						</Grid>
					</Paper>
				</Grid>

				{/* Haberes */}
				<Grid item xs={12} sm={6}>
					<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
						Haber Pagado ANSES
					</Typography>
					<Paper elevation={0} sx={sectionStyle}>
						<Stack spacing={1}>
							<Box>
								<Typography sx={labelStyle}>Importe</Typography>
								<Typography sx={valueStyle}>{formatPesos(vars.haberPagadoAnses)}</Typography>
							</Box>
							<Box>
								<Typography sx={labelStyle}>Pagado al</Typography>
								<Typography sx={valueStyle}>{formatDate(vars.haberPagadoAl)}</Typography>
							</Box>
						</Stack>
					</Paper>
				</Grid>

				<Grid item xs={12} sm={6}>
					<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
						Haber Reclamado
					</Typography>
					<Paper elevation={0} sx={sectionStyle}>
						<Stack spacing={1}>
							<Box>
								<Typography sx={labelStyle}>Importe</Typography>
								<Typography sx={{ ...valueStyle, color: "primary.main", fontSize: "1.1rem" }}>
									{formatPesos(vars.haberReclamado || row.original.amount)}
								</Typography>
							</Box>
							<Box>
								<Typography sx={labelStyle}>Moneda</Typography>
								<Typography sx={valueStyle}>{vars.monedaReclamado || "ARS"}</Typography>
							</Box>
						</Stack>
					</Paper>
				</Grid>

				{/* Haber reajustado (solo si corresponde) */}
				{vars.tieneReajuste && (
					<Grid item xs={12} sm={6}>
						<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
							Haber Reajustado por ANSES
						</Typography>
						<Paper elevation={0} sx={sectionStyle}>
							<Grid container spacing={1}>
								<Grid item xs={12} sm={6}>
									<Typography sx={labelStyle}>Fecha de Alta del Haber Reajustado</Typography>
									<Typography sx={valueStyle}>{formatDate(vars.fechaAltaReajuste)}</Typography>
								</Grid>
								<Grid item xs={12} sm={6}>
									<Typography sx={labelStyle}>Importe</Typography>
									<Typography sx={valueStyle}>{formatPesos(vars.importeReajuste)}</Typography>
								</Grid>
							</Grid>
						</Paper>
					</Grid>
				)}

				{/* Criterios de movilidad */}
				{vars.criteriosMovilidad?.length > 0 && (
					<Grid item xs={12}>
						<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
							Criterios de Movilidad
						</Typography>
						<Paper elevation={0} sx={sectionStyle}>
							<Stack spacing={1}>
								{vars.criteriosMovilidad.map((c: any, idx: number) => (
									<Stack key={idx} direction="row" spacing={2} alignItems="center">
										<Chip size="small" label={idx + 1} color="primary" sx={{ minWidth: 28, height: 22, fontSize: "0.7rem" }} />
										<Box>
											<Typography sx={labelStyle}>Índice</Typography>
											<Typography sx={valueStyle}>{nombreIndiceMovilidad(c.indiceMovilidad)}</Typography>
										</Box>
										<Box>
											<Typography sx={labelStyle}>Desde</Typography>
											<Typography sx={valueStyle}>{formatDate(c.fechaDesde)}</Typography>
										</Box>
									</Stack>
								))}
							</Stack>
						</Paper>
					</Grid>
				)}

				{/* Opciones del haber reclamado y refuerzos */}
				{(vars.noInferiorAlPercibido || descripcionRefuerzos(vars)) && (
					<Grid item xs={12}>
						<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
							Opciones del cálculo
						</Typography>
						<Paper elevation={0} sx={sectionStyle}>
							<Stack spacing={1}>
								{vars.noInferiorAlPercibido && (
									<Box>
										<Typography sx={labelStyle}>Haber no inferior al percibido</Typography>
										<Typography sx={valueStyle}>Sí: si el criterio da menos que lo cobrado, se toma el percibido</Typography>
									</Box>
								)}
								{descripcionRefuerzos(vars) && (
									<Box>
										<Typography sx={labelStyle}>Refuerzos previsionales</Typography>
										<Typography sx={valueStyle}>{descripcionRefuerzos(vars)}</Typography>
									</Box>
								)}
							</Stack>
						</Paper>
					</Grid>
				)}

				{/* Topes */}
				{vars.tipoTope && vars.tipoTope !== "no" && (
					<Grid item xs={12}>
						<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
							Aplicación de Topes
						</Typography>
						<Paper elevation={0} sx={sectionStyle}>
							<Grid container spacing={2}>
								<Grid item xs={12}>
									<Typography sx={labelStyle}>Criterio</Typography>
									<Typography sx={valueStyle}>{TOPE_LABELS[vars.tipoTope] || vars.tipoTope}</Typography>
								</Grid>
								<Grid item xs={6}>
									<Typography sx={labelStyle}>Desde</Typography>
									<Typography sx={valueStyle}>{formatDate(vars.topeDesde)}</Typography>
								</Grid>
								<Grid item xs={6}>
									<Typography sx={labelStyle}>Hasta</Typography>
									<Typography sx={valueStyle}>{formatDate(vars.topeHasta)}</Typography>
								</Grid>
							</Grid>
						</Paper>
					</Grid>
				)}

				{/* Tasa de interés de sentencia */}
				{vars.tasaInteresSentencia && (
					<Grid item xs={12} sm={6}>
						<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
							Tasa de Interés de Sentencia
						</Typography>
						<Paper elevation={0} sx={sectionStyle}>
							<Typography sx={labelStyle}>Tasa seleccionada</Typography>
							<Typography sx={valueStyle}>
								{rates.find((r) => r.value === vars.tasaInteresSentencia)?.label ||
									TASA_FALLBACK_LABELS[vars.tasaInteresSentencia] ||
									vars.tasaInteresSentencia}
							</Typography>
						</Paper>
					</Grid>
				)}

				{/* Versiones anteriores (las arrastra el hub al guardar cambios sobre un guardado) */}
				{vars.historial.length > 0 && (
					<Grid item xs={12}>
						<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
							Versiones anteriores
						</Typography>
						<Paper elevation={0} sx={sectionStyle}>
							<Stack spacing={0.75}>
								{[...vars.historial].reverse().map((h: any, idx: number) => {
									const saldo = h?.totales?.saldo ?? h?.resultado?.totales?.saldo;
									return (
										<Stack key={idx} direction="row" spacing={2} alignItems="baseline" flexWrap="wrap" useFlexGap>
											<Typography sx={{ ...valueStyle, minWidth: 140 }}>
												{h?.fecha ? dayjs(h.fecha).format("DD/MM/YYYY HH:mm") : "-"}
											</Typography>
											<Chip
												size="small"
												variant="light"
												color={h?.motivo === "actualizacion_automatica" ? "primary" : "secondary"}
												label={etiquetaVersion(h)}
												sx={{ height: 20, fontSize: "0.7rem" }}
											/>
											<Typography variant="body2" color="text.secondary">
												Saldo: {formatPesos(saldo)}
											</Typography>
										</Stack>
									);
								})}
							</Stack>
						</Paper>
					</Grid>
				)}
			</Grid>
		</Box>
	);
}

// ── ReactTable ────────────────────────────────────────────────────────────────

interface ReactTableProps {
	columns: Column[];
	data: any[];
	renderRowSubComponent: FC<{ row: Row<any> }>;
	isLoading: boolean;
	expandedRowId: string | null;
	onToggleExpanded: (id: string) => void;
}

function ReactTable({ columns, data, renderRowSubComponent, isLoading, expandedRowId, onToggleExpanded }: ReactTableProps) {
	const theme = useTheme();
	const matchDownSM = useMediaQuery(theme.breakpoints.down("sm"));
	const filterTypes = useMemo(() => renderFilterTypes, []);
	const sortBy = { id: "date", desc: true };

	const {
		getTableProps,
		getTableBodyProps,
		headerGroups,
		prepareRow,
		setHiddenColumns,
		allColumns,
		rows,
		page,
		gotoPage,
		setPageSize,
		state: { globalFilter, selectedRowIds, pageIndex, pageSize },
		preGlobalFilteredRows,
		setGlobalFilter,
		setSortBy,
	} = useTable(
		{
			columns,
			data,
			filterTypes,
			initialState: {
				pageIndex: 0,
				pageSize: 10,
				hiddenColumns: ["_id", "folderId"],
				sortBy: [sortBy],
			},
		},
		useGlobalFilter,
		useFilters,
		useSortBy,
		useExpanded,
		usePagination,
		useRowSelect,
	);

	useEffect(() => {
		setHiddenColumns(["_id", "folderId"]);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [matchDownSM]);

	if (isLoading) {
		return (
			<Stack spacing={2} sx={{ p: 3 }}>
				{[1, 2, 3].map((i) => (
					<Skeleton key={i} variant="rounded" height={52} />
				))}
			</Stack>
		);
	}

	return (
		<>
			<TableRowSelection selected={Object.keys(selectedRowIds).length} />
			<Stack spacing={3}>
				<Stack
					direction={matchDownSM ? "column" : "row"}
					spacing={2}
					justifyContent="space-between"
					alignItems={matchDownSM ? "flex-start" : "flex-start"}
					sx={{ p: 3, pb: 0 }}
				>
					<Stack direction="column" spacing={2} sx={{ width: matchDownSM ? "100%" : "300px" }}>
						<CustomGlobalFilter
							preGlobalFilteredRows={preGlobalFilteredRows}
							globalFilter={globalFilter}
							setGlobalFilter={setGlobalFilter}
						/>
						<CustomSortingSelect sortBy={sortBy.id} setSortBy={setSortBy} allColumns={allColumns} />
					</Stack>
				</Stack>

				<ScrollX>
					<Table {...getTableProps()}>
						<TableHead>
							{headerGroups.map((headerGroup: HeaderGroup<any>) => (
								<TableRow {...headerGroup.getHeaderGroupProps()}>
									{headerGroup.headers.map((column: HeaderGroup<any>) => (
										<TableCell {...column.getHeaderProps([{ className: (column as any).className }])}>
											<HeaderSort column={column as any} />
										</TableCell>
									))}
								</TableRow>
							))}
						</TableHead>
						<TableBody {...getTableBodyProps()}>
							{page.length > 0 ? (
								page.map((row: Row<any>) => {
									prepareRow(row);
									const isExpanded = expandedRowId === row.original._id;
									return (
										<Fragment key={row.original._id}>
											<TableRow
												{...row.getRowProps()}
												sx={{
													cursor: "pointer",
													bgcolor: isExpanded ? alpha(theme.palette.primary.lighter, 0.35) : "inherit",
												}}
												onClick={() => onToggleExpanded(row.original._id)}
											>
												{row.cells.map((cell: Cell<any>) => (
													<TableCell {...cell.getCellProps([{ className: (cell.column as any).className }])}>
														{cell.render("Cell")}
													</TableCell>
												))}
											</TableRow>
											{isExpanded && (
												<TableRow>
													<TableCell colSpan={row.cells.length} sx={{ p: 0, borderBottom: "none" }}>
														<Collapse in={isExpanded} timeout="auto">
															{renderRowSubComponent({ row })}
														</Collapse>
													</TableCell>
												</TableRow>
											)}
										</Fragment>
									);
								})
							) : (
								<EmptyTable msg="Sin cálculos guardados" colSpan={columns.length} />
							)}
						</TableBody>
					</Table>
				</ScrollX>

				<Box sx={{ p: 2, borderTop: `1px solid ${theme.palette.divider}` }}>
					<TablePagination gotoPage={gotoPage} rows={rows} setPageSize={setPageSize} pageSize={pageSize} pageIndex={pageIndex} />
				</Box>
			</Stack>
		</>
	);
}

// ── SavedPrevisional ──────────────────────────────────────────────────────────

export default function SavedPrevisional() {
	const navigate = useNavigate();
	const userId = useSelector((state: any) => state.auth.user?._id);
	const { selectedCalculators, isLoader } = useSelector((state: any) => state.calculator);
	const rates: InterestRate[] = useSelector((state: any) => state.interestRates.rates || []);

	const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
	const [deleteOpen, setDeleteOpen] = useState(false);
	const [deleteId, setDeleteId] = useState("");
	const [deleteTitle, setDeleteTitle] = useState("");
	const [linkModalOpen, setLinkModalOpen] = useState(false);
	const [linkCalculationId, setLinkCalculationId] = useState("");
	const [keepUpdatedLoading, setKeepUpdatedLoading] = useState<string | null>(null);

	const isMountedRef = useRef(false);
	const isFirstRenderRef = useRef(true);

	useEffect(() => {
		isMountedRef.current = true;

		const timeoutId = setTimeout(
			() => {
				if (userId && isMountedRef.current) {
					dispatch(
						getCalculatorsByFilter({
							userId,
							type: "Calculado",
							classType: "previsional",
						}),
					);
				}
			},
			isFirstRenderRef.current ? 100 : 0,
		);

		isFirstRenderRef.current = false;

		return () => {
			clearTimeout(timeoutId);
			isMountedRef.current = false;
			dispatch(clearSelectedCalculators());
		};
	}, [userId]);

	const handleToggleExpanded = useCallback((id: string) => {
		setExpandedRowId((prev) => (prev === id ? null : id));
	}, []);

	const handleDeleteOpen = useCallback((id: string, title: string) => {
		setDeleteId(id);
		setDeleteTitle(title);
		setDeleteOpen(true);
	}, []);

	const handleDeleteClose = useCallback(() => {
		setDeleteOpen(false);
		setDeleteId("");
		setDeleteTitle("");
	}, []);

	// Reabrir en el wizard: la página lee `?edit=` y precarga el formulario con lo guardado
	const handleEditar = useCallback(
		(calc: any) => {
			const params = new URLSearchParams({ edit: calc._id });
			if (calc.folderId) params.set("folder", calc.folderId);
			navigate(`/apps/calc/previsional?${params.toString()}`);
		},
		[navigate],
	);

	// Mantener actualizado: al activarlo el hub recalcula en el momento y devuelve el cálculo extendido al último mes
	// con movilidad publicada; al desactivarlo el cálculo queda como estaba.
	const handleKeepUpdatedChange = useCallback(async (calculatorId: string, keepUpdated: boolean) => {
		setKeepUpdatedLoading(calculatorId);
		const avisar = (message: string, color: "success" | "error") =>
			dispatch(openSnackbar({ open: true, message, variant: "alert", alert: { color }, close: true }));
		try {
			const result = await dispatch(updateCalculator(calculatorId, { keepUpdated }) as any);
			if (result?.success) {
				const fecha = fechaActualizadoAl(result.calculator);
				avisar(
					keepUpdated
						? `Actualización automática activada: el cálculo se extendió al ${fecha || "último mes publicado"}`
						: "Actualización automática desactivada",
					"success",
				);
			} else if (result?.status === 403 && result?.upgradeRequired) {
				// activar la actualización recalcula el retroactivo: pide el mismo plan que calcularlo
				avisar(
					esFaltaDePack(result)
						? "La actualización automática recalcula el cálculo: necesitás el Pack Previsional."
						: "Para activar la actualización automática de un cálculo previsional necesitás un plan Estándar, Pro o Premium.",
					"error",
				);
			} else {
				avisar(result?.error || "No se pudo cambiar la actualización automática", "error");
			}
		} catch {
			avisar("No se pudo cambiar la actualización automática", "error");
		} finally {
			setKeepUpdatedLoading(null);
		}
	}, []);

	// Los haberes de caja guardados comparten classType con el retroactivo y tienen su propio listado
	const retroactivos = useMemo(() => (selectedCalculators || []).filter((c: any) => !esHaberCajaGuardado(c)), [selectedCalculators]);

	const columns: Column[] = useMemo(
		() => [
			{
				Header: "#",
				accessor: "_id",
				className: "cell-center",
			},
			{
				Header: "folderId",
				accessor: "folderId",
			},
			{
				Header: "Fecha",
				accessor: "date",
				Cell: ({ row }: { row: Row<any> }) => <Typography noWrap>{fechaCalculo(row.original.date)}</Typography>,
			},
			{
				Header: "Titular / Carátula",
				accessor: "user",
				Cell: ({ row }: { row: Row<any> }) => {
					const titular = row.original.user || variablesDe(row.original).reclamante;
					const carpeta = row.original.folderName;

					return (
						<Stack spacing={0.25}>
							{titular && (
								<Tooltip title={titular}>
									<Typography noWrap sx={{ maxWidth: 200, fontWeight: 500 }}>
										{titular}
									</Typography>
								</Tooltip>
							)}
							{carpeta ? (
								<Tooltip title={carpeta}>
									<Typography noWrap variant="caption" color="text.secondary" sx={{ maxWidth: 200 }}>
										{carpeta}
									</Typography>
								</Tooltip>
							) : (
								<Button
									variant="text"
									size="small"
									sx={{ p: 0, minWidth: 0, fontSize: "0.7rem", color: "primary.main", justifyContent: "flex-start" }}
									onClick={(e) => {
										e.stopPropagation();
										setLinkCalculationId(row.original._id);
										setLinkModalOpen(true);
									}}
								>
									Vincular carpeta
								</Button>
							)}
						</Stack>
					);
				},
			},
			{
				Header: "Prestación",
				accessor: "subClassType",
				Cell: ({ row }: { row: Row<any> }) => {
					const prestacion = variablesDe(row.original).prestacion;
					return <Typography noWrap>{PRESTACION_LABELS[prestacion] || prestacion || "-"}</Typography>;
				},
			},
			{
				Header: "Saldo",
				accessor: "amount",
				Cell: ({ row }: { row: Row<any> }) => {
					const actualizadoAl = row.original.keepUpdated ? fechaActualizadoAl(row.original) : null;
					return (
						<Stack spacing={0.5} alignItems="flex-start">
							<Typography noWrap fontWeight={500}>
								{formatPesos(
									variablesDe(row.original).totales ? row.original.amount : variablesDe(row.original).haberReclamado || row.original.amount,
								)}
							</Typography>
							{actualizadoAl && (
								<Chip
									size="small"
									variant="light"
									color="primary"
									icon={<Refresh size={12} />}
									label={`Actualizado al ${actualizadoAl}`}
									sx={{ height: 20, fontSize: "0.7rem" }}
								/>
							)}
						</Stack>
					);
				},
			},
			{
				Header: "Expediente",
				accessor: "variables",
				// «variables» es un objeto: ordenar por él no significa nada.
				disableSortBy: true,
				Cell: ({ row }: { row: Row<any> }) => (
					<Typography noWrap sx={{ fontFamily: "monospace", fontSize: "0.8rem" }}>
						{variablesDe(row.original).expedienteAdmin || "-"}
					</Typography>
				),
			},
			{
				Header: "Tasa sentencia",
				id: "tasaSentencia",
				accessor: "subClassType",
				Cell: ({ row }: { row: Row<any> }) => {
					const tasaValue = variablesDe(row.original).tasaInteresSentencia || row.original.subClassType;
					const label = rates.find((r) => r.value === tasaValue)?.label || TASA_FALLBACK_LABELS[tasaValue] || tasaValue || "-";
					return (
						<Tooltip title={label} arrow>
							<Typography noWrap sx={{ maxWidth: 160 }}>
								{label}
							</Typography>
						</Tooltip>
					);
				},
			},
			{
				Header: "Acciones",
				className: "cell-center",
				disableSortBy: true,
				Cell: ({ row }: { row: Row<any> }) => {
					const isExpanded = expandedRowId === row.original._id;
					const titular = row.original.user || variablesDe(row.original).reclamante || "este cálculo";
					const reabrible = sePuedeReabrir(row.original);
					const actualizable = puedeMantenerActualizado(row.original);
					const activo = !!row.original.keepUpdated;
					const cambiando = keepUpdatedLoading === row.original._id;
					return (
						<Stack direction="row" spacing={0.5} justifyContent="center" onClick={(e) => e.stopPropagation()}>
							<Tooltip title={isExpanded ? "Cerrar detalle" : "Ver detalle"}>
								<IconButton
									size="small"
									color={isExpanded ? "primary" : "secondary"}
									onClick={() => handleToggleExpanded(row.original._id)}
								>
									{isExpanded ? <EyeSlash size={18} /> : <Eye size={18} />}
								</IconButton>
							</Tooltip>
							<Tooltip title={reabrible ? "Editar y recalcular" : "Este cálculo es anterior y no se puede reabrir"}>
								<span>
									<IconButton size="small" color="secondary" disabled={!reabrible} onClick={() => handleEditar(row.original)}>
										<Edit2 size={18} />
									</IconButton>
								</span>
							</Tooltip>
							<Tooltip
								title={
									!actualizable && tienePercibidoManual(row.original)
										? AVISO_PERCIBIDO_MANUAL_SIN_ACTUALIZACION
										: !actualizable
										? "Este cálculo es anterior y no se puede actualizar"
										: activo
										? "Se actualiza solo con cada mes de movilidad publicado"
										: "Activar actualización automática"
								}
							>
								<span>
									<IconButton
										size="small"
										color={activo ? "primary" : "secondary"}
										aria-label="Mantener actualizado"
										aria-pressed={activo}
										disabled={!actualizable || cambiando}
										onClick={() => handleKeepUpdatedChange(row.original._id, !activo)}
									>
										{cambiando ? <CircularProgress size={16} /> : <Refresh size={18} variant={activo ? "Bold" : "Linear"} />}
									</IconButton>
								</span>
							</Tooltip>
							<Tooltip title="Vincular carpeta">
								<IconButton
									size="small"
									color="secondary"
									onClick={() => {
										setLinkCalculationId(row.original._id);
										setLinkModalOpen(true);
									}}
								>
									<Link21 size={18} />
								</IconButton>
							</Tooltip>
							<Tooltip
								title={
									tieneDetalleParaPdf(row.original.variables)
										? "Descargar PDF"
										: "Este cálculo es anterior y no tiene el detalle para el PDF"
								}
							>
								<span>
									<IconButton
										size="small"
										color="secondary"
										disabled={!tieneDetalleParaPdf(row.original.variables)}
										onClick={() => descargarPdfGuardado(row.original, rates)}
									>
										<DocumentDownload size={18} />
									</IconButton>
								</span>
							</Tooltip>
							<Tooltip title="Eliminar">
								<IconButton size="small" color="error" onClick={() => handleDeleteOpen(row.original._id, titular)}>
									<Trash size={18} />
								</IconButton>
							</Tooltip>
						</Stack>
					);
				},
			},
		],
		[expandedRowId, handleToggleExpanded, handleDeleteOpen, handleEditar, handleKeepUpdatedChange, keepUpdatedLoading, rates],
	);

	return (
		<>
			<MainCard content={false}>
				<ReactTable
					columns={columns}
					data={retroactivos}
					renderRowSubComponent={({ row }: { row: Row<any> }) => <ExpandedRow row={row} rates={rates} />}
					isLoading={isLoader && !keepUpdatedLoading}
					expandedRowId={expandedRowId}
					onToggleExpanded={handleToggleExpanded}
				/>
			</MainCard>

			<AlertCalculatorDelete id={deleteId} title={deleteTitle} open={deleteOpen} handleClose={handleDeleteClose} />

			<LinkCauseModal open={linkModalOpen} onClose={() => setLinkModalOpen(false)} calculationId={linkCalculationId} />
		</>
	);
}
