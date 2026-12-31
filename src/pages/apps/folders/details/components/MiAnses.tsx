import { useEffect, useState } from "react";
import {
	Alert,
	Box,
	Button,
	Checkbox,
	Chip,
	CircularProgress,
	Collapse,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	FormControlLabel,
	LinearProgress,
	MenuItem,
	Radio,
	RadioGroup,
	Stack,
	Tab,
	Tabs,
	TextField,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableRow,
	Typography,
	useMediaQuery,
	useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { ArrowDown2, ArrowRight2, DocumentDownload, DocumentText } from "iconsax-react";
import iconoAnses from "assets/images/logos/logo_anses_icono.svg";
import {
	AnsesBeneficio,
	AnsesCarpeta,
	AnsesDesvincularPrevia,
	AnsesExpediente,
	AnsesPack,
	actualizarAnses,
	actualizarClaveAnses,
	ansesEnEspera,
	desvincularAnses,
	getAnsesArchivoUrl,
	getAnsesDesvincularPrevia,
	getAnsesRecibo,
	pedirLecturaAnses,
	vincularAnses,
} from "api/anses";
import { dispatch } from "store";
import { openSnackbar } from "store/reducers/snackbar";
import { BRAND_BLUE } from "themes/dashboardTokens";
import TabEmptyState from "./TabEmptyState";
import { RUTA_PACK } from "utils/previsionalPack";

const MOTIVOS: Record<string, string> = {
	clave_rechazada: "ANSES rechazó la clave: hay que actualizarla",
	segundo_factor: "ANSES pidió un código adicional",
	validar_contacto: "El titular tiene que validar sus datos en Mi ANSES",
	bloqueo_antibot: "El portal de ANSES no permitió el ingreso; se reintenta",
	captcha_rechazado: "ANSES no aceptó la verificación de seguridad; se reintenta solo",
	portal: "El portal de ANSES no respondió; se reintenta",
	interrumpida: "La lectura se cortó por un reinicio del servicio; se reintenta en unos minutos",
	pausada: "Seguimiento en pausa",
	seguimiento_apagado: "Seguimiento automático apagado",
	sin_pack: "En pausa: la cuenta no tiene el Pack Previsional",
	excede_pack: "En pausa: hay más clientes vinculados que los que incluye el Pack Previsional",
	carpeta_archivada: "En pausa: la carpeta está archivada. Se retoma al desarchivarla",
	carpeta_en_papelera: "En pausa: la carpeta está en la papelera",
	sin_carpeta: "En pausa: la carpeta ya no existe",
};

const avisar = (message: string, color: "success" | "error" = "success") =>
	dispatch(openSnackbar({ open: true, message, variant: "alert", alert: { color }, close: true }));
const mensajeDe = (e: any, porDefecto: string) => e?.response?.data?.message || porDefecto;

// "2026-12-13" → "13/12/2026"; "2005-12" → "12/2005". Sin Date: son fechas sin hora.
const dia = (v?: string | null) => {
	const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
	return m ? `${m[3]}/${m[2]}/${m[1]}` : "—";
};
const periodo = (v?: string | null) => {
	const m = String(v || "").match(/^(\d{4})-(\d{2})/);
	return m ? `${m[2]}/${m[1]}` : v || "—";
};
const fechaCorta = (v?: string | null) =>
	v ? new Date(v).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";
const fechaHora = (v?: string | null) => (v ? new Date(v).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" }) : "—");
const pesos = (n?: number | null) => (typeof n === "number" ? n.toLocaleString("es-AR", { style: "currency", currency: "ARS" }) : "—");
// Beneficios de la respuesta; con un hub anterior solo llegan las prestaciones (sin trámites ni recibos).
const beneficiosDe = (data: AnsesCarpeta): AnsesBeneficio[] =>
	data.beneficios ||
	data.prestaciones
		.filter((p) => p.nroBenef)
		.map((p) => ({
			nroBenef: p.nroBenef as string,
			tipo: p.tipo,
			titular: null,
			cuilMasked: null,
			apoderado: null,
			expedientes: [],
			recibos: { cantidad: 0, desde: null, hasta: null, completos: false },
		}));
const nombreBeneficio = (b: { tipo: string | null; nroBenef: string }) => `${b.tipo || "Beneficio"} · N° ${b.nroBenef}`;
const peso = (bytes: number | null) => (bytes ? `${(bytes / 1048576).toFixed(1).replace(".", ",")} MB` : "");

function estado(data: AnsesCarpeta): { label: string; color: "success" | "info" | "warning" | "error" | "default" } {
	const e = data.estado;
	if (e.desvinculada) return { label: "Desvinculado · datos conservados", color: "default" };
	if (!e.enabled) return { label: "En pausa", color: "default" };
	if (e.syncStatus === "syncing") return { label: "Leyendo Mi ANSES…", color: "info" };
	if (e.proxima?.motivo === "carpeta_archivada" || e.proxima?.motivo === "carpeta_en_papelera")
		return { label: "En pausa: carpeta archivada", color: "default" };
	if (e.proxima?.cuando === "ahora")
		return { label: e.proxima.tipo === "alta" ? "Primera lectura en cola" : "Lectura en cola", color: "info" };
	if (e.statusReason === "sin_pack") return { label: "En pausa: sin Pack Previsional", color: "default" };
	if (e.statusReason === "excede_pack") return { label: "En pausa: sin lugar en el Pack", color: "default" };
	if (e.statusReason === "clave_rechazada" || e.statusReason === "segundo_factor")
		return { label: MOTIVOS[e.statusReason], color: "error" };
	if (e.statusReason === "validar_contacto") return { label: "Acción del titular pendiente", color: "warning" };
	if (e.syncStatus === "error") return { label: MOTIVOS[e.statusReason || ""] || "No se pudo leer; se reintenta", color: "warning" };
	if (e.statusReason === "ok") return { label: "Al día", color: "success" };
	return { label: "Primera lectura pendiente", color: "warning" };
}

function proximaTexto(data: AnsesCarpeta): string {
	if (data.estado.desvinculada) return "";
	const p = data.estado.proxima || {};
	if (p.motivo) return MOTIVOS[p.motivo] || "";
	if (data.estado.syncStatus === "syncing") return "";
	if (p.cuando === "ahora") return "Empieza en unos minutos";
	// Reintento cercano (el captcha no pasó): sin fecha, que confunde; el lejano (un día) sí la lleva.
	if (p.reintento && p.cuando && new Date(p.cuando).getTime() - Date.now() < 3600000) return "Se reintenta en unos minutos";
	if (p.reintento && p.cuando) return `Se reintenta el ${fechaHora(p.cuando)}`;
	if (p.cuando === "proxima_pasada")
		return p.tipo === "seguimiento" ? "Próxima revisión: en la próxima pasada" : "Lectura completa: en la próxima pasada";
	return p.cuando ? `Próxima revisión: ${fechaHora(p.cuando)}` : "";
}

/**
 * Aviso de espera mientras el worker lee Mi ANSES (clave recién vinculada o lectura completa pedida).
 * La carpeta se vuelve a consultar sola (details.tsx), así que no hace falta recargar.
 */
export function AnsesEspera({ data }: { data: AnsesCarpeta }) {
	if (!ansesEnEspera(data)) return null;
	const leyendo = data.estado.syncStatus === "syncing";
	const primera = !data.leidoEl;
	return (
		<Alert severity="info" icon={false} data-testid="anses-espera" sx={{ "& .MuiAlert-message": { width: "100%" } }}>
			<Typography variant="subtitle2">
				{leyendo
					? "Estamos leyendo Mi ANSES"
					: primera
					? "La primera lectura empieza en unos minutos"
					: "La lectura completa empieza en unos minutos"}
			</Typography>
			<Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
				{primera
					? "Traemos expedientes, beneficios, historia laboral y recibos. Suele tardar entre 2 y 10 minutos según la cantidad de archivos."
					: "Mientras tanto ves los datos de la lectura anterior."}{" "}
				Esta pantalla se actualiza sola: podés seguir trabajando en la carpeta.
			</Typography>
			<LinearProgress variant={leyendo ? "indeterminate" : "query"} sx={{ borderRadius: 1 }} />
		</Alert>
	);
}

const useBorde = () => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	// esCelular: en pantallas angostas las tablas anchas pasan a filas apiladas.
	const esCelular = useMediaQuery(theme.breakpoints.down("sm"));
	return { isDark, esCelular, borde: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.24 : 0.14)}` };
};

type Columna = { titulo: string; ancho: string; align?: "right" };

/**
 * Tabla con encabezado fijo de verdad: el encabezado va fuera de la zona que se desplaza, así la barra de
 * desplazamiento recorre solo las filas y no lo tapa. Las dos tablas comparten anchos de columna y ambas reservan
 * el lugar de la barra (scrollbar-gutter) para que las columnas queden alineadas.
 */
const TablaFija = ({
	columnas,
	alto,
	anchoMin,
	testId,
	children,
}: {
	columnas: Columna[];
	alto: number;
	anchoMin?: number;
	testId?: string;
	children: React.ReactNode;
}) => {
	const { isDark, borde } = useBorde();
	const cols = (
		<colgroup>
			{columnas.map((c) => (
				<col key={c.titulo} style={{ width: c.ancho }} />
			))}
		</colgroup>
	);
	return (
		<Box
			sx={{ border: borde, borderRadius: 1.5, overflowX: "auto", overflowY: "hidden", colorScheme: isDark ? "dark" : "light" }}
			data-testid={testId}
		>
			<Box sx={{ minWidth: anchoMin }}>
				<Box sx={{ overflow: "hidden", scrollbarGutter: "stable", borderBottom: borde }}>
					<Table size="small" sx={{ tableLayout: "fixed" }}>
						{cols}
						<TableHead>
							<TableRow>
								{columnas.map((c) => (
									<TableCell key={c.titulo} align={c.align} sx={{ borderBottom: "none" }}>
										{c.titulo}
									</TableCell>
								))}
							</TableRow>
						</TableHead>
					</Table>
				</Box>
				<Box sx={{ maxHeight: alto, overflowY: "auto", overflowX: "hidden", scrollbarGutter: "stable" }} data-testid="tabla-filas">
					<Table size="small" sx={{ tableLayout: "fixed", "& tr:last-of-type td": { borderBottom: "none" } }}>
						{cols}
						<TableBody>{children}</TableBody>
					</Table>
				</Box>
			</Box>
		</Box>
	);
};

/** Estado en una pastilla tenue con punto de color, como las del resto del detalle de carpeta (no un chip relleno). */
export const Pastilla = ({ label, color }: { label: string; color: "success" | "info" | "warning" | "error" | "default" }) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const tono = color === "default" ? theme.palette.text.secondary : theme.palette[color].main;
	return (
		<Box
			sx={{
				display: "inline-flex",
				alignItems: "center",
				gap: 0.5,
				px: 0.75,
				py: 0.375,
				borderRadius: 0.625,
				flexShrink: 0,
				bgcolor: alpha(tono, isDark ? 0.16 : 0.1),
				border: `1px solid ${alpha(tono, isDark ? 0.32 : 0.22)}`,
			}}
		>
			<Box sx={{ width: 5, height: 5, borderRadius: "50%", bgcolor: tono }} />
			<Typography
				sx={{ fontSize: "0.62rem", fontWeight: 600, color: tono, letterSpacing: "0.04em", textTransform: "uppercase", lineHeight: 1 }}
			>
				{label}
			</Typography>
		</Box>
	);
};

// Botones con el mismo criterio que el resto del detalle de carpeta (ver FolderPreJudDataImproved).
export const BTN_PRIMARIO = {
	textTransform: "none",
	fontWeight: 600,
	letterSpacing: "-0.005em",
	bgcolor: BRAND_BLUE,
	color: "#fff",
	borderRadius: 1,
	boxShadow: "none",
	"&:hover": { bgcolor: alpha(BRAND_BLUE, 0.88), boxShadow: "none" },
} as const;
export const BTN_SECUNDARIO = {
	textTransform: "none",
	fontWeight: 600,
	letterSpacing: "-0.005em",
	color: "text.secondary",
	borderRadius: 1,
	borderColor: "divider",
	"&:hover": { color: BRAND_BLUE, bgcolor: alpha(BRAND_BLUE, 0.04), borderColor: alpha(BRAND_BLUE, 0.28) },
} as const;

/** Rótulo chico en mayúsculas con el punto de marca, como los encabezados del detalle de carpeta. */
const Rotulo = ({ children }: { children: React.ReactNode }) => (
	<Stack direction="row" spacing={0.5} alignItems="center">
		<Box sx={{ width: 4, height: 4, borderRadius: "50%", bgcolor: BRAND_BLUE }} />
		<Typography sx={{ fontSize: "0.6rem", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "text.secondary" }}>
			{children}
		</Typography>
	</Stack>
);

// Mi ANSES suele nombrar el archivo con el número del expediente: varios archivos quedan con el mismo rótulo.
// En ese caso se numeran; un nombre propio (resolucion.pdf) se muestra tal cual.
const nombreArchivo = (nombre: string, e: AnsesExpediente, n: number) => {
	const limpio = (nombre || "").replace(/\.[a-z0-9]{2,4}$/i, "").replace(/\D/g, "");
	const generico = !nombre || (!!limpio && limpio === (e.numero || "").replace(/\D/g, ""));
	return generico ? `Archivo digital${e.archivos.length > 1 ? ` ${n + 1}` : ""}` : nombre;
};

const resultadoDe = (e: AnsesExpediente): { label: string; color: "info" | "success" | "error" | "default" } =>
	e.solapa === "encurso"
		? { label: "En curso", color: "info" }
		: e.favorable === null
		? { label: "Cerrado", color: "default" }
		: e.favorable
		? { label: "Favorable", color: "success" }
		: { label: "Desfavorable", color: "error" };

/**
 * Lo administrativo de ANSES dentro de «Expedientes relacionados»: expedientes con sus archivos, recibos de
 * haberes e historia laboral, en pestañas para que la vista no crezca hacia abajo.
 */
// Mi ANSES publica algunos expedientes sin la descripción del trámite: queda el código, que al menos los distingue.
export const nombreTramite = (e: { tramite?: string | null; tipoTramite?: string | null }) =>
	e.tramite || (e.tipoTramite ? `Trámite sin descripción (código ${e.tipoTramite})` : "Trámite");

export function AnsesExpedientes({ folderId, data }: { folderId: string; data: AnsesCarpeta }) {
	const { isDark, borde } = useBorde();
	const [abriendo, setAbriendo] = useState<string | null>(null);
	const beneficios = beneficiosDe(data);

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
	const [solapa, setSolapa] = useState<"expedientes" | "recibos" | "historia">("expedientes");
	// Los expedientes en curso arrancan abiertos; los cerrados, plegados.
	const [abiertos, setAbiertos] = useState<Record<string, boolean>>({});
	const estaAbierto = (e: AnsesExpediente, clave: string) => abiertos[clave] ?? e.solapa === "encurso";
	const nRecibos = data.recibos?.length || 0;
	const nPeriodos = data.historiaLaboral?.periodos.length || 0;

	const fila = (e: AnsesExpediente, i: number, ultima: boolean) => {
		const clave = `${e.numero}-${i}`;
		const abierto = estaAbierto(e, clave);
		const res = resultadoDe(e);
		return (
			<Box key={clave} sx={{ borderBottom: ultima ? "none" : borde }} data-testid="anses-expediente">
				<Stack
					direction="row"
					alignItems="center"
					spacing={1}
					role="button"
					tabIndex={0}
					aria-expanded={abierto}
					onClick={() => setAbiertos((a) => ({ ...a, [clave]: !abierto }))}
					onKeyDown={(ev) => {
						if (ev.key === "Enter" || ev.key === " ") {
							ev.preventDefault();
							setAbiertos((a) => ({ ...a, [clave]: !abierto }));
						}
					}}
					sx={{ px: 1.5, py: 1, cursor: "pointer", "&:hover": { bgcolor: alpha(BRAND_BLUE, isDark ? 0.06 : 0.025) } }}
				>
					{abierto ? <ArrowDown2 size={14} /> : <ArrowRight2 size={14} />}
					<Box sx={{ minWidth: 0, flex: 1 }}>
						<Typography variant="subtitle2" noWrap>
							{nombreTramite(e)}
						</Typography>
						<Typography variant="caption" color="text.secondary" noWrap component="div">
							Expediente {e.numero || "—"} · Último estado: {dia(e.fechaEstado)}
							{e.archivos.length ? ` · ${e.archivos.length} archivo${e.archivos.length === 1 ? "" : "s"}` : ""}
						</Typography>
					</Box>
					<Pastilla color={res.color} label={res.label} />
				</Stack>
				<Collapse in={abierto} unmountOnExit>
					<Box sx={{ px: 1.5, pb: 1.5, pl: 4.5 }}>
						{e.estadoTexto && <Typography variant="body2">{e.estadoTexto}</Typography>}
						<Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
							{e.oficina ? `${e.oficina} · ` : ""}Inicio: {dia(e.fechaAlta)}
							{e.fechaResolucion ? ` · Resolución: ${dia(e.fechaResolucion)}` : ""}
						</Typography>
						{e.archivos.length === 0 && e.documentosNota && (
							<Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.75 }} data-testid="anses-documentos-nota">
								Sin archivos para descargar. Mi ANSES informa: «{e.documentosNota}»
							</Typography>
						)}
						{e.archivos.length > 0 && (
							<Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 1.25 }}>
								{e.archivos.map((a, n) => (
									<Button
										key={a.idPortal}
										size="small"
										variant="outlined"
										disabled={!a.disponible || abriendo === a.idPortal}
										onClick={() => abrirArchivo(a.idPortal)}
										startIcon={abriendo === a.idPortal ? <CircularProgress size={14} /> : <DocumentDownload size={16} />}
										sx={{ ...BTN_SECUNDARIO, maxWidth: "100%" }}
										title={a.disponible ? a.nombre : "Todavía no se descargó de Mi ANSES"}
									>
										<Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
											{nombreArchivo(a.nombre, e, n)}
											{a.disponible ? (peso(a.bytes) ? ` · ${peso(a.bytes)}` : "") : " · pendiente"}
										</Box>
									</Button>
								))}
							</Stack>
						)}
					</Box>
				</Collapse>
			</Box>
		);
	};

	return (
		<Stack spacing={1.5} data-testid="anses-expedientes">
			<Box>
				<Rotulo>Expedientes administrativos</Rotulo>
				<Stack direction="row" alignItems="baseline" spacing={1} flexWrap="wrap" useFlexGap>
					<Typography sx={{ fontSize: "1.05rem", fontWeight: 600, letterSpacing: "-0.01em" }}>ANSES</Typography>
					<Typography variant="caption" color="text.secondary">
						{data.estado.etiqueta ? `${data.estado.etiqueta} · ` : ""}CUIL {data.estado.cuilMasked} · Última lectura:{" "}
						{fechaHora(data.estado.lastSync)}
					</Typography>
				</Stack>
			</Box>
			<AnsesEspera data={data} />
			{data.novedades.length > 0 && (
				<Alert severity="info">
					<Typography variant="subtitle2" sx={{ mb: 0.5 }}>
						Novedades desde la lectura anterior
					</Typography>
					{data.novedades.map((n, i) => (
						<Typography key={i} variant="body2">
							{textoNovedad(n)}
						</Typography>
					))}
				</Alert>
			)}

			{!data.leidoEl ? (
				<TabEmptyState
					icon={<DocumentText size={26} variant="Bulk" />}
					title="Todavía no hay una lectura de Mi ANSES"
					subtitle="La primera lectura trae los expedientes administrativos, los recibos y la historia laboral."
					testId="mi-anses-sin-lectura"
				/>
			) : (
				<Box sx={{ border: borde, borderRadius: 1.5, overflow: "hidden" }}>
					<Tabs
						value={solapa}
						onChange={(_e, v) => setSolapa(v)}
						variant="scrollable"
						scrollButtons="auto"
						sx={{ px: 1, minHeight: 40, borderBottom: borde, "& .MuiTab-root": { textTransform: "none", minHeight: 40, fontWeight: 600 } }}
					>
						<Tab value="expedientes" label={`Expedientes (${data.expedientes.length})`} />
						{nRecibos > 0 && <Tab value="recibos" label={`Recibos de haberes (${nRecibos})`} />}
						<Tab value="historia" label={`Historia laboral${nPeriodos ? ` (${nPeriodos})` : ""}`} />
					</Tabs>

					{solapa === "expedientes" && (
						<Box>
							{data.expedientes.length === 0 ? (
								<Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
									Mi ANSES no muestra expedientes para esta persona.
								</Typography>
							) : (
								<>
									<Typography variant="caption" color="text.secondary" component="div" sx={{ px: 1.5, pt: 1 }}>
										{enCurso.length} en curso · {cerrados.length} cerrados
									</Typography>
									{[
										...beneficios.map((b) => ({ clave: b.nroBenef, titulo: nombreBeneficio(b) })),
										{ clave: "", titulo: "Otros trámites" },
									].map((g) => {
										const suyos = [...enCurso, ...cerrados].filter((e) => (e.nroBenef || "") === g.clave);
										if (suyos.length === 0) return null;
										return (
											<Box key={g.clave || "sin"} data-testid="anses-grupo-beneficio">
												{beneficios.length > 0 && (
													<Typography
														variant="overline"
														color="text.secondary"
														component="div"
														sx={{ px: 1.5, pt: 1, lineHeight: 1.6, bgcolor: alpha(BRAND_BLUE, isDark ? 0.06 : 0.025), borderBottom: borde }}
													>
														{g.titulo}
													</Typography>
												)}
												{suyos.map((e, i) => fila(e, data.expedientes.indexOf(e), i === suyos.length - 1))}
											</Box>
										);
									})}
								</>
							)}
						</Box>
					)}
					{solapa === "recibos" && (
						<Box sx={{ p: 1.5 }}>
							<AnsesRecibos folderId={folderId} data={data} />
						</Box>
					)}
					{solapa === "historia" && (
						<Box sx={{ p: 1.5 }}>
							<AnsesHistoria data={data} />
						</Box>
					)}
				</Box>
			)}
		</Stack>
	);
}

/** Historia laboral: períodos declarados y total SIPA. La tabla tiene alto máximo y se desplaza adentro. */
function AnsesHistoria({ data }: { data: AnsesCarpeta }) {
	const hl = data.historiaLaboral;
	if (!hl || hl.periodos.length === 0)
		return (
			<Typography variant="body2" color="text.secondary">
				Sin períodos registrados.
			</Typography>
		);
	return (
		<Box data-testid="anses-historia">
			{hl.total && (
				<Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1 }}>
					Total SIPA: {hl.total.anios} años {hl.total.meses} meses · leída el {fechaHora(hl.leidaEl)}
				</Typography>
			)}
			<TablaFija
				alto={440}
				anchoMin={460}
				columnas={[
					{ titulo: "Razón social", ancho: "40%" },
					{ titulo: "CUIT / cuenta", ancho: "26%" },
					{ titulo: "Desde", ancho: "17%" },
					{ titulo: "Hasta", ancho: "17%" },
				]}
			>
				{hl.periodos.map((p, i) => (
					<TableRow key={i}>
						<TableCell>{p.razonSocial || "—"}</TableCell>
						<TableCell>{p.cuit || "—"}</TableCell>
						<TableCell>{periodo(p.desde)}</TableCell>
						<TableCell>{periodo(p.hasta)}</TableCell>
					</TableRow>
				))}
			</TablaFija>
		</Box>
	);
}

/**
 * Recibos de haberes por beneficio y por año, con la descarga del PDF de cada uno.
 */
function AnsesRecibos({ folderId, data }: { folderId: string; data: AnsesCarpeta }) {
	const beneficios = beneficiosDe(data);
	const recibos = data.recibos || [];
	const [benef, setBenef] = useState(
		beneficios.find((b) => recibos.some((r) => r.nroBenef === b.nroBenef))?.nroBenef || recibos[0]?.nroBenef || "",
	);
	const propios = recibos.filter((r) => r.nroBenef === benef);
	const anios = [...new Set(propios.map((r) => r.periodo.slice(0, 4)))].sort().reverse();
	const [anioElegido, setAnio] = useState("");
	const anio = anios.includes(anioElegido) ? anioElegido : anios[0] || "";
	const [abriendo, setAbriendo] = useState<string | null>(null);
	const resumen = beneficios.find((b) => b.nroBenef === benef)?.recibos;

	const abrir = async (p: string) => {
		setAbriendo(p);
		try {
			const r = await getAnsesRecibo(folderId, benef, p);
			if (r.url) window.open(r.url, "_blank", "noopener,noreferrer");
			else avisar("El PDF de ese recibo todavía no se descargó de Mi ANSES", "error");
		} catch (e: any) {
			avisar(mensajeDe(e, "No se pudo abrir el recibo"), "error");
		} finally {
			setAbriendo(null);
		}
	};

	return (
		<Box>
			{!!resumen?.cantidad && (
				<Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1 }}>
					{resumen.cantidad} recibos · {periodo(resumen.desde)} a {periodo(resumen.hasta)}
					{resumen.completos ? "" : " · se siguen descargando los anteriores"}
				</Typography>
			)}
			<Stack direction="row" flexWrap="wrap" gap={1} sx={{ mb: 1.25 }} data-testid="anses-recibos">
				{beneficios.length > 1 && (
					<TextField
						select
						size="small"
						label="Beneficio"
						value={benef}
						onChange={(e) => setBenef(e.target.value)}
						sx={{ minWidth: { xs: 0, sm: 260 }, width: { xs: "100%", sm: "auto" } }}
					>
						{beneficios.map((b) => (
							<MenuItem key={b.nroBenef} value={b.nroBenef}>
								{nombreBeneficio(b)}
							</MenuItem>
						))}
					</TextField>
				)}
				{anios.length > 1 && (
					<TextField select size="small" label="Año" value={anio} onChange={(e) => setAnio(e.target.value)} sx={{ minWidth: 110 }}>
						{anios.map((a) => (
							<MenuItem key={a} value={a}>
								{a}
							</MenuItem>
						))}
					</TextField>
				)}
			</Stack>
			{propios.length === 0 ? (
				<Typography variant="body2" color="text.secondary">
					Todavía no hay recibos leídos de este beneficio.
				</Typography>
			) : (
				<TablaFija
					alto={380}
					anchoMin={560}
					columnas={[
						{ titulo: "Período", ancho: "34%" },
						{ titulo: "Haberes", ancho: "18%", align: "right" },
						{ titulo: "Deducciones", ancho: "18%", align: "right" },
						{ titulo: "Neto", ancho: "18%", align: "right" },
						{ titulo: "Recibo", ancho: "12%", align: "right" },
					]}
				>
					{propios
						.filter((r) => r.periodo.startsWith(anio))
						.map((r) => (
							<TableRow key={r.periodo}>
								<TableCell>
									{periodo(r.periodo)}
									{r.hitos?.map((h) => (
										<Chip
											key={h}
											size="small"
											color="secondary"
											variant="outlined"
											label={h === "variacion_haber" ? etiquetaVariacion(r.variacion) : HITO_RECIBO[h] || h}
											sx={{ ml: 0.75, height: 20, fontSize: "0.7rem" }}
											data-testid="anses-recibo-hito"
										/>
									))}
								</TableCell>
								<TableCell align="right">{pesos(r.haberes)}</TableCell>
								<TableCell align="right">{pesos(r.deducciones)}</TableCell>
								<TableCell align="right">{pesos(r.neto)}</TableCell>
								<TableCell align="right">
									<Button
										size="small"
										disabled={!r.disponible || abriendo === r.periodo}
										onClick={() => abrir(r.periodo)}
										startIcon={abriendo === r.periodo ? <CircularProgress size={14} /> : <DocumentDownload size={16} />}
										sx={{ textTransform: "none" }}
										title={r.disponible ? "Abrir el recibo en PDF" : "Todavía no se descargó de Mi ANSES"}
									>
										{r.disponible ? "PDF" : "Pendiente"}
									</Button>
								</TableCell>
							</TableRow>
						))}
				</TablaFija>
			)}
		</Box>
	);
}

/** Lo que el seguimiento detectó en un recibo, por su concepto. */
const HITO_RECIBO: Record<string, string> = {
	reajuste_sentencia: "Haber reajustado",
	retroactivo_sentencia: "Retroactivo de sentencia",
	variacion_haber: "Cambio fuera de la movilidad",
};

const COMPONENTE: Record<string, string> = {
	"001/001": "la PBU",
	"001/111": "la PBU",
	"001/002": "la PC",
	"001/003": "la PAP",
	"001/117": "la liquidación provisional",
};
const enLista = (v: string[]) => (v.length < 2 ? v.join("") : `${v.slice(0, -1).join(", ")} y ${v[v.length - 1]}`);

/** Qué cambió fuera de la movilidad en un recibo: «Subieron la PC y la PAP», «Subió la PC; bajó la PAP». */
export function etiquetaVariacion(v?: { codigos: string[]; bajan: string[] }): string {
	if (!v?.codigos?.length) return HITO_RECIBO.variacion_haber;
	const baja = new Set(v.bajan || []);
	const nombres = (cs: string[]) => [...new Set(cs.map((c) => COMPONENTE[c] || c))];
	const suben = nombres(v.codigos.filter((c) => !baja.has(c)));
	const bajan = nombres(v.codigos.filter((c) => baja.has(c)));
	const frase = [
		suben.length ? `${suben.length > 1 ? "subieron" : "subió"} ${enLista(suben)}` : "",
		bajan.length ? `${bajan.length > 1 ? "bajaron" : "bajó"} ${enLista(bajan)}` : "",
	]
		.filter(Boolean)
		.join("; ");
	return `${frase.charAt(0).toUpperCase()}${frase.slice(1)} fuera de la movilidad`;
}

/** Una novedad de la lectura en palabras del estudio. */
export function textoNovedad(n: AnsesCarpeta["novedades"][number]): string {
	if (n.tipo === "recibo_retroactivo")
		return `Pago de retroactivo de sentencia en el recibo de ${periodo(n.despues)} · beneficio ${n.numero || ""}`;
	if (n.tipo === "recibo_variacion")
		return `Cambio del haber fuera de la movilidad en el recibo de ${periodo(n.despues)}${n.detalle ? ` (${n.detalle})` : ""} · beneficio ${
			n.numero || ""
		}`;
	if (n.tipo === "recibo_reajuste")
		return `Haber reajustado por sentencia desde el recibo de ${periodo(n.despues)} · beneficio ${n.numero || ""}`;
	if (n.tipo === "beneficio_nuevo") return `Beneficio nuevo ${n.numero || ""}${n.despues ? `: ${n.despues}` : ""}`;
	const rotulo =
		n.tipo === "expediente_nuevo" ? "Expediente nuevo" : n.tipo === "expediente_resuelto" ? "Expediente resuelto" : "Cambio de estado";
	return `${rotulo} ${n.numero || ""}${n.despues ? `: ${n.despues}` : ""}`;
}

const mb = (bytes: number) => `${(bytes / 1048576).toFixed(1).replace(".", ",")} MB`;

/**
 * Desvincular Mi ANSES: siempre borra la clave y corta el seguimiento. El estudio elige si conserva lo leído
 * (pasa a contar contra el almacenamiento del plan, solo si entra) o lo borra con sus archivos.
 */
function DesvincularDialog({
	folderId,
	abierto,
	onCerrar,
	onHecho,
}: {
	folderId: string;
	abierto: boolean;
	onCerrar: () => void;
	onHecho: (d: AnsesCarpeta | null) => void;
}) {
	const [previa, setPrevia] = useState<AnsesDesvincularPrevia | null>(null);
	const [error, setError] = useState("");
	const [opcion, setOpcion] = useState<"conservar" | "borrar" | "">("");
	const [ocupado, setOcupado] = useState(false);

	useEffect(() => {
		if (!abierto) return;
		let vigente = true;
		setPrevia(null);
		setError("");
		setOpcion("");
		getAnsesDesvincularPrevia(folderId)
			.then((p) => vigente && setPrevia(p))
			.catch((e) => vigente && setError(mensajeDe(e, "No se pudo calcular cuánto ocupa lo leído")));
		return () => {
			vigente = false;
		};
	}, [abierto, folderId]);

	const confirmar = async () => {
		setOcupado(true);
		try {
			const d = await desvincularAnses(folderId, opcion === "conservar");
			avisar(opcion === "conservar" ? "Mi ANSES desvinculado. Lo leído queda en la carpeta." : "Mi ANSES desvinculado. Se borró lo leído.");
			onHecho(d);
			onCerrar();
		} catch (e: any) {
			avisar(mensajeDe(e, "No se pudo desvincular Mi ANSES"), "error");
		} finally {
			setOcupado(false);
		}
	};

	return (
		<Dialog open={abierto} onClose={() => !ocupado && onCerrar()} maxWidth="sm" fullWidth data-testid="anses-desvincular">
			<DialogTitle>Desvincular Mi ANSES</DialogTitle>
			<DialogContent>
				<Typography variant="body2" sx={{ mb: 2 }}>
					Se borra la Clave de la Seguridad Social y dejamos de leer Mi ANSES de este cliente. Elegí qué hacer con lo ya leído.
				</Typography>
				{previa?.liberaEl ? (
					<Alert severity="info" sx={{ mb: 2 }} data-testid="anses-desvincular-lugar">
						Este cliente sigue ocupando un lugar de tu Pack Previsional hasta el {fechaCorta(previa.liberaEl)}: cada cliente ocupa su lugar
						al menos 30 días desde que se vincula. Si lo volvés a vincular antes, no ocupa otro.
					</Alert>
				) : previa ? (
					<Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
						Queda libre un lugar de tu Pack Previsional.
					</Typography>
				) : null}
				{error && <Alert severity="error">{error}</Alert>}
				{!previa && !error && <CircularProgress size={22} />}
				{previa && (
					<RadioGroup value={opcion} onChange={(e) => setOpcion(e.target.value as "conservar" | "borrar")}>
						<FormControlLabel
							value="conservar"
							disabled={!previa.entra || ocupado}
							control={<Radio />}
							label={
								<Box sx={{ py: 0.5 }}>
									<Typography variant="subtitle2">Conservar lo leído en la carpeta</Typography>
									<Typography variant="caption" color="text.secondary" component="div">
										Expedientes, historia laboral, beneficios, recibos y {previa.archivos} archivo{previa.archivos === 1 ? "" : "s"}: ocupan{" "}
										{mb(previa.bytes)}, que pasan a contar en el almacenamiento de tu plan
										{previa.limiteBytes !== null ? ` (usás ${mb(previa.usadoBytes)} de ${mb(previa.limiteBytes)})` : ""}.
									</Typography>
									{!previa.entra && (
										<Typography variant="caption" color="error" component="div">
											No entra en el almacenamiento de tu plan. Liberá espacio para poder conservarlo.
										</Typography>
									)}
								</Box>
							}
						/>
						<FormControlLabel
							value="borrar"
							disabled={ocupado}
							control={<Radio />}
							label={
								<Box sx={{ py: 0.5 }}>
									<Typography variant="subtitle2">Borrar lo leído</Typography>
									<Typography variant="caption" color="text.secondary" component="div">
										Se eliminan los datos y los archivos descargados. No se puede deshacer.
									</Typography>
								</Box>
							}
						/>
					</RadioGroup>
				)}
			</DialogContent>
			<DialogActions>
				<Button onClick={onCerrar} disabled={ocupado} color="inherit">
					Cancelar
				</Button>
				<Button variant="contained" color={opcion === "borrar" ? "error" : "primary"} disabled={!opcion || ocupado} onClick={confirmar}>
					{opcion === "borrar" ? "Desvincular y borrar" : "Desvincular"}
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/**
 * Resumen de Mi ANSES (estado de la lectura, prestaciones e historia laboral): va dentro de «Etapa previa» de Información General, debajo de la mediación.
 */
export function AnsesResumen({
	data,
	folderId,
	onCambio,
	onVerExpedientes,
	pack,
}: {
	/** Pack del dueño de la carpeta: sin pack se avisa y no se ofrecen las acciones que el hub rechaza. */
	pack?: AnsesPack | null;
	data: AnsesCarpeta;
	/** Con `folderId` y `onCambio` se muestran las acciones (actualizar clave, pausar, pedir lectura). */
	folderId?: string;
	onCambio?: (d: AnsesCarpeta | null) => void;
	onVerExpedientes?: () => void;
}) {
	const { isDark, esCelular, borde } = useBorde();
	const est = estado(data);
	const [ocupado, setOcupado] = useState(false);
	const sinPack = !!pack && !pack.activo;
	const [pideClave, setPideClave] = useState(false);
	const [clave, setClave] = useState("");
	const [desvincula, setDesvincula] = useState(false);
	const [borraConservado, setBorraConservado] = useState(false);
	const desvinculada = !!data.estado.desvinculada;
	const carpetaEnPausa = ["carpeta_archivada", "carpeta_en_papelera"].includes(data.estado.proxima?.motivo || "");
	const claveRechazada = ["clave_rechazada", "segundo_factor"].includes(data.estado.statusReason || "");
	// Cambiar la clave y desvincular son del titular y de los administradores del equipo (el hub rechaza al resto).
	const administra = data.permisos?.administrar !== false;
	// ANSES no deja entrar hasta que el titular valide sus datos de contacto: lo hace él, y el estudio avisa cuando está.
	const validarContacto = data.estado.statusReason === "validar_contacto";
	// En la primera lectura todavía no hay nada que mostrar: va solo el aviso de espera, sin secciones vacías.
	// Sin ninguna lectura todavía (en cola, leyendo, o frenada por ANSES) no hay cifras ni expedientes que mostrar.
	const primeraEnEspera = !data.leidoEl && (ansesEnEspera(data) || data.estado.statusReason === "validar_contacto");

	const hacer = async (accion: () => Promise<AnsesCarpeta>, ok: string) => {
		setOcupado(true);
		try {
			onCambio?.(await accion());
			avisar(ok);
			return true;
		} catch (e: any) {
			avisar(mensajeDe(e, "No se pudo completar la acción"), "error");
			return false;
		} finally {
			setOcupado(false);
		}
	};

	return (
		<Stack spacing={2} data-testid="anses-resumen">
			<Box sx={{ p: 2.5, border: borde, borderRadius: 2, bgcolor: alpha(BRAND_BLUE, isDark ? 0.05 : 0.025) }}>
				<Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" alignItems={{ md: "center" }} spacing={2}>
					<Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
						<IconoAnses lado={40} />
						<Box sx={{ minWidth: 0 }}>
							<Rotulo>Trámite administrativo</Rotulo>
							<Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
								<Typography sx={{ fontSize: "1.25rem", fontWeight: 600, color: "text.primary", letterSpacing: "-0.015em" }}>
									Mi ANSES
								</Typography>
								<Pastilla color={est.color} label={est.label} />
							</Stack>
							<Typography variant="caption" color="text.secondary" component="div">
								{data.estado.etiqueta ? `${data.estado.etiqueta} · ` : ""}CUIL {data.estado.cuilMasked} · Última lectura:{" "}
								{fechaHora(data.estado.lastSync)}
								{proximaTexto(data) ? ` · ${proximaTexto(data)}` : ""}
							</Typography>
						</Box>
					</Stack>
					{onVerExpedientes && !primeraEnEspera && (
						<Button variant="contained" onClick={onVerExpedientes} sx={{ ...BTN_PRIMARIO, py: 1, flexShrink: 0 }}>
							Ver expedientes, recibos e historia laboral
						</Button>
					)}
				</Stack>
			</Box>

			<AnsesEspera data={data} />

			{desvinculada && (
				<Alert severity="info" data-testid="anses-desvinculada">
					Mi ANSES está desvinculado de esta carpeta desde el {dia(data.estado.desvinculadaEl || null)}: no se guarda la clave ni se vuelve
					a leer. Lo leído se conserva
					{data.estado.conservadoBytes ? ` y ocupa ${mb(data.estado.conservadoBytes)} del almacenamiento de tu plan` : ""}.
				</Alert>
			)}

			{claveRechazada && (
				<Alert severity="error">
					{MOTIVOS[data.estado.statusReason || ""]}. El seguimiento queda en pausa hasta que{" "}
					{administra ? "cargues la clave nueva" : "el titular de la cuenta o un administrador del equipo cargue la clave nueva"}: no se
					vuelve a intentar con la anterior para no bloquearla.
				</Alert>
			)}

			{validarContacto && (
				<Alert
					severity="warning"
					data-testid="anses-validar-contacto"
					action={
						folderId && onCambio && data.estado.enabled && !carpetaEnPausa ? (
							<Button
								size="small"
								color="inherit"
								disabled={ocupado}
								onClick={() => hacer(() => pedirLecturaAnses(folderId), "Listo: volvemos a ingresar en unos minutos.")}
								sx={{ textTransform: "none", fontWeight: 600, whiteSpace: "nowrap" }}
							>
								Ya los validó: reintentar
							</Button>
						) : undefined
					}
				>
					<strong>ANSES le pide al titular que valide sus datos de contacto antes de dejarlo entrar a Mi ANSES.</strong> Tiene que hacerlo
					él: ingresar a Mi ANSES con su CUIL y su clave y completar «Validar ahora» (confirma su correo y su teléfono). No ingresamos de
					nuevo hasta que nos avises, y la clave no cambia.
				</Alert>
			)}

			{sinPack && !desvinculada && (
				<Alert
					severity="warning"
					data-testid="anses-sin-pack"
					action={
						<Button color="inherit" size="small" href={RUTA_PACK} sx={{ textTransform: "none", whiteSpace: "nowrap" }}>
							Ver el pack
						</Button>
					}
				>
					Tu cuenta no tiene el Pack Previsional. Lo leído sigue disponible, pero no se pueden pedir lecturas ni actualizar la clave hasta
					sumarlo.
				</Alert>
			)}

			<Stack direction="row" flexWrap="wrap" gap={1} alignItems="center">
				{folderId && onCambio && !desvinculada && (
					<>
						{administra && (
							<Button
								size="small"
								variant={claveRechazada ? "contained" : "outlined"}
								disabled={ocupado || sinPack}
								onClick={() => setPideClave(true)}
								sx={claveRechazada ? BTN_PRIMARIO : BTN_SECUNDARIO}
							>
								Actualizar clave
							</Button>
						)}
						{!claveRechazada && !validarContacto && data.estado.enabled && !carpetaEnPausa && (
							<Button
								size="small"
								variant="outlined"
								disabled={ocupado || sinPack}
								onClick={() => hacer(() => pedirLecturaAnses(folderId), "Lectura completa pedida. Empieza en unos minutos.")}
								sx={BTN_SECUNDARIO}
							>
								Pedir lectura completa
							</Button>
						)}
						<Button
							size="small"
							variant="outlined"
							disabled={ocupado}
							onClick={() =>
								hacer(
									() => actualizarAnses(folderId, { enabled: !data.estado.enabled }),
									data.estado.enabled ? "Seguimiento en pausa" : "Seguimiento reanudado",
								)
							}
							sx={BTN_SECUNDARIO}
						>
							{data.estado.enabled ? "Pausar seguimiento" : "Reanudar seguimiento"}
						</Button>
						{administra && (
							<Button
								size="small"
								color="error"
								disabled={ocupado}
								onClick={() => setDesvincula(true)}
								sx={{ textTransform: "none", fontWeight: 600, ml: { sm: "auto" } }}
							>
								Desvincular
							</Button>
						)}
					</>
				)}
				{folderId && onCambio && desvinculada && administra && (
					<Button size="small" color="error" disabled={ocupado} onClick={() => setBorraConservado(true)} sx={{ textTransform: "none" }}>
						Borrar lo conservado
					</Button>
				)}
			</Stack>

			{folderId && onCambio && (
				<>
					<DesvincularDialog folderId={folderId} abierto={desvincula} onCerrar={() => setDesvincula(false)} onHecho={onCambio} />
					<Dialog open={borraConservado} onClose={() => !ocupado && setBorraConservado(false)} maxWidth="xs" fullWidth>
						<DialogTitle>Borrar lo conservado de Mi ANSES</DialogTitle>
						<DialogContent>
							<Typography variant="body2">
								Se eliminan los datos y los archivos de Mi ANSES de esta carpeta
								{data.estado.conservadoBytes ? ` y se liberan ${mb(data.estado.conservadoBytes)} de tu almacenamiento` : ""}. No se puede
								deshacer.
							</Typography>
						</DialogContent>
						<DialogActions>
							<Button onClick={() => setBorraConservado(false)} disabled={ocupado} color="inherit">
								Cancelar
							</Button>
							<Button
								variant="contained"
								color="error"
								disabled={ocupado}
								onClick={async () => {
									setOcupado(true);
									try {
										await desvincularAnses(folderId, false);
										avisar("Se borró lo conservado de Mi ANSES.");
										setBorraConservado(false);
										onCambio(null);
									} catch (e: any) {
										avisar(mensajeDe(e, "No se pudo borrar lo conservado"), "error");
									} finally {
										setOcupado(false);
									}
								}}
							>
								Borrar
							</Button>
						</DialogActions>
					</Dialog>
				</>
			)}

			{folderId && (
				<Dialog open={pideClave} onClose={() => !ocupado && setPideClave(false)} maxWidth="xs" fullWidth>
					<DialogTitle>Actualizar la clave de Mi ANSES</DialogTitle>
					<DialogContent>
						<TextField
							autoFocus
							fullWidth
							type="password"
							label="Clave de la Seguridad Social"
							value={clave}
							onChange={(e) => setClave(e.target.value)}
							autoComplete="new-password"
							sx={{ mt: 1 }}
						/>
					</DialogContent>
					<DialogActions>
						<Button onClick={() => setPideClave(false)} disabled={ocupado} color="inherit">
							Cancelar
						</Button>
						<Button
							variant="contained"
							disabled={ocupado || !clave.trim()}
							onClick={async () => {
								if (await hacer(() => actualizarClaveAnses(folderId, clave), "Clave actualizada. Volvemos a leer Mi ANSES.")) {
									setClave("");
									setPideClave(false);
								}
							}}
						>
							Guardar
						</Button>
					</DialogActions>
				</Dialog>
			)}
			{!primeraEnEspera && (
				<>
					{/* Cifras de la lectura: el detalle está en Expedientes relacionados */}
					<Box
						sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" } }}
						data-testid="anses-cifras"
					>
						{[
							{
								rotulo: "Expedientes",
								valor: String(data.expedientes.length),
								nota: `${data.expedientes.filter((e) => e.solapa === "encurso").length} en curso`,
							},
							{ rotulo: "Beneficios", valor: String(beneficiosDe(data).length), nota: "" },
							{ rotulo: "Recibos de haberes", valor: String(data.recibos?.length || 0), nota: "" },
							{
								rotulo: "Historia laboral",
								valor: data.historiaLaboral?.total ? `${data.historiaLaboral.total.anios} a ${data.historiaLaboral.total.meses} m` : "—",
								nota: data.historiaLaboral?.periodos.length ? `${data.historiaLaboral.periodos.length} períodos` : "",
							},
						].map((c) => (
							<Box key={c.rotulo} sx={{ minWidth: 0, px: 1.5, py: 1, border: borde, borderRadius: 1.5 }}>
								<Typography
									sx={{ fontSize: "0.6rem", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "text.secondary" }}
								>
									{c.rotulo}
								</Typography>
								<Typography sx={{ fontSize: "1.05rem", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{c.valor}</Typography>
								{c.nota && (
									<Typography variant="caption" color="text.secondary">
										{c.nota}
									</Typography>
								)}
							</Box>
						))}
					</Box>

					{beneficiosDe(data).length === 0 ? (
						<Typography variant="body2" color="text.secondary">
							Sin beneficios registrados.
						</Typography>
					) : esCelular ? (
						<Box sx={{ border: borde, borderRadius: 1.5 }} data-testid="anses-beneficios">
							{beneficiosDe(data).map((b, n) => {
								const tramites = data.expedientes.filter((e) => e.nroBenef === b.nroBenef);
								return (
									<Box key={b.nroBenef} sx={{ px: 1.5, py: 1, borderTop: n ? borde : "none" }}>
										<Typography variant="subtitle2">
											{b.tipo || "Beneficio"} · {b.nroBenef}
										</Typography>
										<Typography variant="caption" color="text.secondary" component="div">
											{b.titular || "—"}
											{b.apoderado ? ` · Persona apoderada: ${b.apoderado}` : ""}
										</Typography>
										<Typography variant="caption" color="text.secondary" component="div">
											{tramites.length
												? tramites.map((e) => `${nombreTramite(e)} (${resultadoDe(e).label.toLowerCase()})`).join(", ")
												: "Sin trámites"}
											{b.recibos.cantidad > 0 ? ` · ${b.recibos.cantidad} recibos` : ""}
										</Typography>
									</Box>
								);
							})}
						</Box>
					) : (
						<TablaFija
							alto={220}
							anchoMin={620}
							testId="anses-beneficios"
							columnas={[
								{ titulo: "Beneficio", ancho: "14%" },
								{ titulo: "N°", ancho: "13%" },
								{ titulo: "Titular", ancho: "31%" },
								{ titulo: "Trámites", ancho: "22%" },
								{ titulo: "Recibos", ancho: "20%", align: "right" },
							]}
						>
							{beneficiosDe(data).map((b) => {
								const tramites = data.expedientes.filter((e) => e.nroBenef === b.nroBenef);
								return (
									<TableRow key={b.nroBenef}>
										<TableCell sx={{ fontWeight: 600 }}>{b.tipo || "Beneficio"}</TableCell>
										<TableCell sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{b.nroBenef}</TableCell>
										<TableCell>
											{b.titular || "—"}
											{b.apoderado && (
												<Typography variant="caption" color="text.secondary" component="div">
													Persona apoderada: {b.apoderado}
												</Typography>
											)}
										</TableCell>
										<TableCell>
											{tramites.length === 0
												? "—"
												: tramites.map((e, i) => (
														<Typography key={`${e.numero}-${i}`} variant="caption" component="div">
															{nombreTramite(e)} · {resultadoDe(e).label.toLowerCase()}
														</Typography>
												  ))}
										</TableCell>
										<TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
											{b.recibos.cantidad > 0 ? `${b.recibos.cantidad} (${periodo(b.recibos.desde)} a ${periodo(b.recibos.hasta)})` : "—"}
										</TableCell>
									</TableRow>
								);
							})}
						</TablaFija>
					)}
					{data.beneficios && data.expedientes.some((e) => !e.nroBenef) && (
						<Typography variant="caption" color="text.secondary" data-testid="anses-sin-beneficio">
							Además hay {data.expedientes.filter((e) => !e.nroBenef).length} trámite(s) que Mi ANSES no relaciona con un beneficio; están
							en Expedientes relacionados.
						</Typography>
					)}
				</>
			)}
		</Stack>
	);
}

/** Ícono cuadrado de ANSES (la «A» de la marca sobre su círculo celeste), como los de las otras jurisdicciones. */
export const IconoAnses = ({ lado = 40 }: { lado?: number }) => (
	<img src={iconoAnses} alt="ANSES" style={{ width: lado, height: lado, display: "block", flexShrink: 0 }} />
);

const soloDigitos = (v: string) => v.replace(/\D/g, "");

/** Dónde se contrata o se amplía el Pack Previsional. */
export { RUTA_PACK };

/** Deja solo números (hasta 11) y los muestra como XX-XXXXXXXX-X mientras se escribe. */
export function formatearCuil(v: string): string {
	const d = soloDigitos(v).slice(0, 11);
	if (d.length <= 2) return d;
	if (d.length <= 10) return `${d.slice(0, 2)}-${d.slice(2)}`;
	return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`;
}

// CUIL: 11 dígitos con dígito verificador (módulo 11). Mismo cálculo que el hub.
export function cuilValido(cuil: string): boolean {
	const d = soloDigitos(cuil);
	if (d.length !== 11) return false;
	const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
	const suma = pesos.reduce((acc, p, i) => acc + p * Number(d[i]), 0);
	const resto = 11 - (suma % 11);
	const verificador = resto === 11 ? 0 : resto === 10 ? 9 : resto;
	return verificador === Number(d[10]);
}

/**
 * Vincular Mi ANSES desde la carpeta: va dentro de «Etapa previa» cuando la carpeta todavía no tiene la clave.
 * Con el Pack Previsional activo muestra el formulario; sin el pack, solo si está en venta, avisa que es parte del pack.
 * Sin pack y sin venta no muestra nada.
 */
export function AnsesVincular({
	folderId,
	pack,
	onVinculado,
	abrirAlMontar,
	alCerrarSinGuardar,
}: {
	folderId: string;
	pack: AnsesPack | null;
	/** Recién agregado desde «Etapa previa»: abre el formulario sin otro clic (si el pack lo permite). */
	abrirAlMontar?: boolean;
	/** Cerrar el formulario sin vincular: «Etapa previa» deshace el agregado. */
	alCerrarSinGuardar?: () => void;
	onVinculado: (d: AnsesCarpeta) => void;
}) {
	const { borde } = useBorde();
	const [abierto, setAbierto] = useState(() => !!abrirAlMontar && !!pack?.activo && (pack?.disponibles ?? 0) > 0);
	const [guardando, setGuardando] = useState(false);
	const [cuil, setCuil] = useState("");
	const [clave, setClave] = useState("");
	const [etiqueta, setEtiqueta] = useState("");
	const [frecuenciaDias, setFrecuenciaDias] = useState<7 | 15>(7);
	const [consentimiento, setConsentimiento] = useState(false);

	if (!pack || (!pack.activo && !pack.enVenta)) return null;

	const sinCupo = pack.activo && pack.disponibles < 1;
	const cerrar = () => {
		setAbierto(false);
		alCerrarSinGuardar?.();
	};
	const cuilConError = soloDigitos(cuil).length === 11 && !cuilValido(cuil);
	const listo = cuilValido(cuil) && clave.trim() !== "" && consentimiento;

	const guardar = async () => {
		setGuardando(true);
		try {
			const d = await vincularAnses(folderId, {
				cuil: soloDigitos(cuil),
				clave,
				etiqueta: etiqueta.trim() || undefined,
				frecuenciaDias,
				consentimiento,
			});
			setClave("");
			setAbierto(false);
			avisar("Mi ANSES vinculado. Empezamos a leer los datos: tarda unos minutos.");
			onVinculado(d);
		} catch (e: any) {
			avisar(mensajeDe(e, "No se pudo vincular Mi ANSES"), "error");
		} finally {
			setGuardando(false);
		}
	};

	return (
		<Box sx={{ p: 1.75, border: borde, borderRadius: 1.5 }} data-testid="anses-vincular">
			<Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={1.5}>
				<Stack direction="row" spacing={1.25} alignItems="center">
					<IconoAnses lado={34} />
					<Box>
						<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
							Trámite administrativo · Mi ANSES
						</Typography>
						<Typography variant="caption" color="text.secondary">
							{!pack.activo
								? "Seguí los expedientes, la historia laboral y las prestaciones de tu cliente. Es parte del Pack Previsional."
								: sinCupo
								? `Ya vinculaste los ${pack.maxClientes} clientes de tu Pack Previsional.${
										pack.proximaLiberacion ? ` El próximo lugar se libera el ${fechaCorta(pack.proximaLiberacion)}.` : ""
								  } Sumá un bloque para vincular más.`
								: `Vinculá la Clave de la Seguridad Social de tu cliente para seguir sus expedientes. Te quedan ${pack.disponibles} de ${pack.maxClientes} clientes.`}
						</Typography>
					</Box>
				</Stack>
				{pack.activo && !sinCupo && (
					<Button variant="contained" size="small" onClick={() => setAbierto(true)} sx={{ textTransform: "none", flexShrink: 0 }}>
						Vincular Mi ANSES
					</Button>
				)}
				{(!pack.activo || sinCupo) && (
					<Button
						variant="contained"
						size="small"
						href={RUTA_PACK}
						sx={{ textTransform: "none", flexShrink: 0 }}
						data-testid="anses-ir-al-pack"
					>
						{sinCupo ? "Sumar un bloque" : "Ver el Pack Previsional"}
					</Button>
				)}
			</Stack>

			<Dialog open={abierto} onClose={() => !guardando && cerrar()} maxWidth="xs" fullWidth>
				<DialogTitle>Vincular Mi ANSES a esta carpeta</DialogTitle>
				<DialogContent>
					<Stack spacing={2} sx={{ mt: 1 }}>
						<TextField
							autoFocus
							label="CUIL del cliente"
							value={cuil}
							onChange={(e) => setCuil(formatearCuil(e.target.value))}
							error={cuilConError}
							placeholder="XX-XXXXXXXX-X"
							helperText={cuilConError ? "El CUIL no es válido" : "Solo números: los guiones se ponen solos"}
							inputProps={{ inputMode: "numeric", maxLength: 13 }}
							autoComplete="off"
						/>
						<TextField
							type="password"
							label="Clave de la Seguridad Social"
							value={clave}
							onChange={(e) => setClave(e.target.value)}
							helperText="Se guarda cifrada. Si ANSES la rechaza, no se vuelve a intentar hasta que la actualices."
							autoComplete="new-password"
						/>
						<TextField label="Nombre del cliente (opcional)" value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} />
						<TextField
							select
							label="Revisar expedientes"
							value={frecuenciaDias}
							onChange={(e) => setFrecuenciaDias(Number(e.target.value) === 15 ? 15 : 7)}
						>
							<MenuItem value={7}>Cada 7 días</MenuItem>
							<MenuItem value={15}>Cada 15 días</MenuItem>
						</TextField>
						<FormControlLabel
							control={<Checkbox checked={consentimiento} onChange={(e) => setConsentimiento(e.target.checked)} />}
							label={<Typography variant="body2">El titular me autorizó a usar su clave para consultar Mi ANSES.</Typography>}
						/>
					</Stack>
				</DialogContent>
				<DialogActions>
					<Button onClick={cerrar} disabled={guardando} color="inherit">
						Cancelar
					</Button>
					<Button variant="contained" onClick={guardar} disabled={!listo || guardando}>
						{guardando ? "Guardando…" : "Vincular"}
					</Button>
				</DialogActions>
			</Dialog>
		</Box>
	);
}
