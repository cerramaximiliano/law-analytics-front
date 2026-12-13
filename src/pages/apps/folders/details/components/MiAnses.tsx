import { useState } from "react";
import {
	Alert,
	Box,
	Button,
	Chip,
	CircularProgress,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	Typography,
	useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { DocumentDownload, DocumentText, SecurityUser } from "iconsax-react";
import { AnsesCarpeta, AnsesExpediente, getAnsesArchivoUrl } from "api/anses";
import { dispatch } from "store";
import { openSnackbar } from "store/reducers/snackbar";
import { BRAND_BLUE } from "themes/dashboardTokens";
import TabEmptyState from "./TabEmptyState";

const MOTIVOS: Record<string, string> = {
	clave_rechazada: "ANSES rechazó la clave: hay que actualizarla",
	segundo_factor: "ANSES pidió un código adicional",
	bloqueo_antibot: "El portal de ANSES no permitió el ingreso; se reintenta",
	captcha_rechazado: "El portal de ANSES no permitió el ingreso; se reintenta",
	portal: "El portal de ANSES no respondió; se reintenta",
	pausada: "Seguimiento en pausa",
	seguimiento_apagado: "Seguimiento automático apagado",
};

// "2026-12-13" → "13/12/2026"; "2005-12" → "12/2005". Sin Date: son fechas sin hora.
const dia = (v?: string | null) => {
	const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
	return m ? `${m[3]}/${m[2]}/${m[1]}` : "—";
};
const periodo = (v?: string | null) => {
	const m = String(v || "").match(/^(\d{4})-(\d{2})/);
	return m ? `${m[2]}/${m[1]}` : v || "—";
};
const fechaHora = (v?: string | null) => (v ? new Date(v).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" }) : "—");
const peso = (bytes: number | null) => (bytes ? `${(bytes / 1048576).toFixed(1).replace(".", ",")} MB` : "");

function estado(data: AnsesCarpeta): { label: string; color: "success" | "info" | "warning" | "error" | "default" } {
	const e = data.estado;
	if (!e.enabled) return { label: "En pausa", color: "default" };
	if (e.syncStatus === "syncing") return { label: "Leyendo Mi ANSES…", color: "info" };
	if (e.statusReason === "clave_rechazada" || e.statusReason === "segundo_factor")
		return { label: MOTIVOS[e.statusReason], color: "error" };
	if (e.syncStatus === "error") return { label: MOTIVOS[e.statusReason || ""] || "No se pudo leer; se reintenta", color: "warning" };
	if (e.statusReason === "ok") return { label: "Al día", color: "success" };
	return { label: "Primera lectura pendiente", color: "warning" };
}

function proximaTexto(data: AnsesCarpeta): string {
	const p = data.estado.proxima || {};
	if (p.motivo) return MOTIVOS[p.motivo] || "";
	if (p.cuando === "proxima_pasada")
		return p.tipo === "seguimiento" ? "Próxima revisión: en la próxima pasada" : "Lectura completa: en la próxima pasada";
	return p.cuando ? `Próxima revisión: ${fechaHora(p.cuando)}` : "";
}

const Seccion = ({ titulo, detalle, children }: { titulo: string; detalle?: string; children: React.ReactNode }) => (
	<Box>
		<Stack direction="row" alignItems="baseline" spacing={1} sx={{ mb: 1 }}>
			<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
				{titulo}
			</Typography>
			{detalle && (
				<Typography variant="caption" color="text.secondary">
					{detalle}
				</Typography>
			)}
		</Stack>
		{children}
	</Box>
);

const useBorde = () => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	return { isDark, borde: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.24 : 0.14)}` };
};

/**
 * Expedientes administrativos de ANSES con sus archivos: va dentro de «Expedientes relacionados».
 */
export function AnsesExpedientes({ folderId, data }: { folderId: string; data: AnsesCarpeta }) {
	const { isDark, borde } = useBorde();
	const [abriendo, setAbriendo] = useState<string | null>(null);

	const abrirArchivo = async (idPortal: string) => {
		setAbriendo(idPortal);
		try {
			const url = await getAnsesArchivoUrl(folderId, idPortal);
			window.open(url, "_blank", "noopener,noreferrer");
		} catch (e: any) {
			dispatch(
				openSnackbar({
					open: true,
					message: e?.response?.data?.message || "No se pudo abrir el archivo",
					variant: "alert",
					alert: { color: "error" },
					close: true,
				}),
			);
		} finally {
			setAbriendo(null);
		}
	};

	const enCurso = data.expedientes.filter((e) => e.solapa === "encurso");
	const cerrados = data.expedientes.filter((e) => e.solapa !== "encurso");

	const tarjeta = (e: AnsesExpediente, i: number) => (
		<Box key={`${e.numero}-${i}`} sx={{ p: 1.75, border: borde, borderRadius: 1.5, bgcolor: alpha(BRAND_BLUE, isDark ? 0.04 : 0.015) }}>
			<Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1}>
				<Box sx={{ minWidth: 0 }}>
					<Typography variant="subtitle2">{e.tramite || "Trámite"}</Typography>
					<Typography variant="caption" color="text.secondary">
						Expediente {e.numero || "—"}
						{e.oficina ? ` · ${e.oficina}` : ""}
					</Typography>
				</Box>
				{e.solapa === "encurso" ? (
					<Chip size="small" color="info" label="En curso" sx={{ alignSelf: "flex-start" }} />
				) : e.favorable === null ? (
					<Chip size="small" label="Cerrado" sx={{ alignSelf: "flex-start" }} />
				) : (
					<Chip
						size="small"
						color={e.favorable ? "success" : "error"}
						label={e.favorable ? "Favorable" : "Desfavorable"}
						sx={{ alignSelf: "flex-start" }}
					/>
				)}
			</Stack>
			{e.estadoTexto && (
				<Typography variant="body2" sx={{ mt: 1 }}>
					{e.estadoTexto}
				</Typography>
			)}
			<Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.75 }}>
				Inicio: {dia(e.fechaAlta)} · Último estado: {dia(e.fechaEstado)}
				{e.fechaResolucion ? ` · Resolución: ${dia(e.fechaResolucion)}` : ""}
			</Typography>
			{e.archivos.length > 0 && (
				<Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 1.25 }}>
					{e.archivos.map((a) => (
						<Button
							key={a.idPortal}
							size="small"
							variant="outlined"
							disabled={!a.disponible || abriendo === a.idPortal}
							onClick={() => abrirArchivo(a.idPortal)}
							startIcon={abriendo === a.idPortal ? <CircularProgress size={14} /> : <DocumentDownload size={16} />}
							sx={{ textTransform: "none", maxWidth: "100%" }}
							title={a.disponible ? a.nombre : "Todavía no se descargó de Mi ANSES"}
						>
							<Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
								{a.nombre}
								{a.disponible ? (peso(a.bytes) ? ` · ${peso(a.bytes)}` : "") : " · pendiente"}
							</Box>
						</Button>
					))}
				</Stack>
			)}
		</Box>
	);

	return (
		<Stack spacing={2} data-testid="anses-expedientes">
			{data.novedades.length > 0 && (
				<Alert severity="info">
					<Typography variant="subtitle2" sx={{ mb: 0.5 }}>
						Novedades desde la lectura anterior
					</Typography>
					{data.novedades.map((n, i) => (
						<Typography key={i} variant="body2">
							{n.tipo === "expediente_nuevo"
								? "Expediente nuevo"
								: n.tipo === "expediente_resuelto"
								? "Expediente resuelto"
								: "Cambio de estado"}{" "}
							{n.numero || ""}
							{n.despues ? `: ${n.despues}` : ""}
						</Typography>
					))}
				</Alert>
			)}

			{!data.leidoEl ? (
				<TabEmptyState
					icon={<DocumentText size={26} variant="Bulk" />}
					title="Todavía no hay una lectura de Mi ANSES"
					subtitle="La primera lectura trae los expedientes administrativos y sus archivos."
					testId="mi-anses-sin-lectura"
				/>
			) : (
				<Seccion titulo="Expedientes administrativos de ANSES" detalle={`${enCurso.length} en curso · ${cerrados.length} cerrados`}>
					{data.expedientes.length === 0 ? (
						<Typography variant="body2" color="text.secondary">
							Mi ANSES no muestra expedientes para esta persona.
						</Typography>
					) : (
						<Stack spacing={1.25}>{[...enCurso, ...cerrados].map(tarjeta)}</Stack>
					)}
				</Seccion>
			)}
		</Stack>
	);
}

/**
 * Resumen de Mi ANSES (estado de la lectura, prestaciones e historia laboral): va dentro de «Etapa previa» de Información General, debajo de la mediación.
 */
export function AnsesResumen({ data, onVerExpedientes }: { data: AnsesCarpeta; onVerExpedientes?: () => void }) {
	const { borde } = useBorde();
	const est = estado(data);

	return (
		<Stack spacing={3} data-testid="anses-resumen">
			<Box sx={{ p: 1.75, border: borde, borderRadius: 1.5 }}>
				<Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={1}>
					<Stack direction="row" spacing={1.25} alignItems="center">
						<SecurityUser size={22} color={BRAND_BLUE} variant="Bulk" />
						<Box>
							<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
								Trámite administrativo · Mi ANSES{data.estado.etiqueta ? ` · ${data.estado.etiqueta}` : ""}
							</Typography>
							<Typography variant="caption" color="text.secondary">
								CUIL {data.estado.cuilMasked} · Última lectura: {fechaHora(data.estado.lastSync)}
								{proximaTexto(data) ? ` · ${proximaTexto(data)}` : ""}
							</Typography>
						</Box>
					</Stack>
					<Chip size="small" color={est.color} label={est.label} sx={{ alignSelf: { xs: "flex-start", sm: "center" } }} />
				</Stack>
			</Box>

			{onVerExpedientes && data.expedientes.length > 0 && (
				<Box>
					<Button size="small" variant="outlined" onClick={onVerExpedientes} sx={{ textTransform: "none" }}>
						Ver los {data.expedientes.length} expedientes administrativos y sus archivos
					</Button>
				</Box>
			)}
			<Seccion titulo="Prestaciones">
				{data.prestaciones.length === 0 ? (
					<Typography variant="body2" color="text.secondary">
						Sin prestaciones registradas.
					</Typography>
				) : (
					<Stack direction="row" flexWrap="wrap" gap={1}>
						{data.prestaciones.map((p, i) => (
							<Chip key={i} variant="outlined" label={`${p.tipo || "Prestación"} · N° ${p.nroBenef || "—"}`} />
						))}
					</Stack>
				)}
			</Seccion>
			<Seccion
				titulo="Historia laboral"
				detalle={
					data.historiaLaboral?.total
						? `Total SIPA: ${data.historiaLaboral.total.anios} años ${data.historiaLaboral.total.meses} meses · leída el ${fechaHora(
								data.historiaLaboral.leidaEl,
						  )}`
						: undefined
				}
			>
				{!data.historiaLaboral || data.historiaLaboral.periodos.length === 0 ? (
					<Typography variant="body2" color="text.secondary">
						Sin períodos registrados.
					</Typography>
				) : (
					<TableContainer sx={{ border: borde, borderRadius: 1.5 }}>
						<Table size="small">
							<TableHead>
								<TableRow>
									<TableCell>Razón social</TableCell>
									<TableCell>CUIT / cuenta</TableCell>
									<TableCell>Desde</TableCell>
									<TableCell>Hasta</TableCell>
								</TableRow>
							</TableHead>
							<TableBody>
								{data.historiaLaboral.periodos.map((p, i) => (
									<TableRow key={i}>
										<TableCell>{p.razonSocial || "—"}</TableCell>
										<TableCell>{p.cuit || "—"}</TableCell>
										<TableCell>{periodo(p.desde)}</TableCell>
										<TableCell>{periodo(p.hasta)}</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</TableContainer>
				)}
			</Seccion>
		</Stack>
	);
}
