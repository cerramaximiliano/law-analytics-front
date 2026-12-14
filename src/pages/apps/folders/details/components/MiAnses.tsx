import { useEffect, useState } from "react";
import {
	Alert,
	Box,
	Button,
	Checkbox,
	Chip,
	CircularProgress,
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
	TextField,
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
import {
	AnsesBeneficio,
	AnsesCarpeta,
	AnsesDesvincularPrevia,
	AnsesExpediente,
	AnsesPack,
	actualizarAnses,
	actualizarClaveAnses,
	ansesEnEspera,
	asignarBeneficioAnses,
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

const MOTIVOS: Record<string, string> = {
	clave_rechazada: "ANSES rechazó la clave: hay que actualizarla",
	segundo_factor: "ANSES pidió un código adicional",
	bloqueo_antibot: "El portal de ANSES no permitió el ingreso; se reintenta",
	captcha_rechazado: "El portal de ANSES no permitió el ingreso; se reintenta",
	portal: "El portal de ANSES no respondió; se reintenta",
	pausada: "Seguimiento en pausa",
	seguimiento_apagado: "Seguimiento automático apagado",
	sin_pack: "En pausa: la cuenta no tiene el Pack Previsional",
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
	if (e.statusReason === "clave_rechazada" || e.statusReason === "segundo_factor")
		return { label: MOTIVOS[e.statusReason], color: "error" };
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
export function AnsesExpedientes({
	folderId,
	data,
	onCambio,
}: {
	folderId: string;
	data: AnsesCarpeta;
	/** Con `onCambio` el estudio puede asignar a mano el beneficio de cada expediente. */
	onCambio?: (d: AnsesCarpeta) => void;
}) {
	const { isDark, borde } = useBorde();
	const [abriendo, setAbriendo] = useState<string | null>(null);
	const [asignando, setAsignando] = useState<string | null>(null);
	const beneficios = beneficiosDe(data);

	const asignar = async (numero: string, nroBenef: string) => {
		setAsignando(numero);
		try {
			onCambio?.(await asignarBeneficioAnses(folderId, numero, nroBenef || null));
		} catch (e: any) {
			avisar(mensajeDe(e, "No se pudo asignar el beneficio"), "error");
		} finally {
			setAsignando(null);
		}
	};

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
			{onCambio && e.numero && beneficios.length > 1 && (
				<TextField
					select
					size="small"
					label="Beneficio"
					value={e.beneficioOrigen === "manual" ? e.nroBenef || "" : ""}
					disabled={asignando === e.numero}
					onChange={(ev) => asignar(e.numero as string, ev.target.value)}
					sx={{ mt: 1.25, minWidth: 260 }}
					SelectProps={{ displayEmpty: true }}
					InputLabelProps={{ shrink: true }}
					data-testid="anses-asignar-beneficio"
				>
					<MenuItem value="">{e.beneficioOrigen === "deducido" ? "Automático (según el trámite)" : "Sin asignar"}</MenuItem>
					{beneficios.map((b) => (
						<MenuItem key={b.nroBenef} value={b.nroBenef}>
							{nombreBeneficio(b)}
						</MenuItem>
					))}
				</TextField>
			)}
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
			<AnsesEspera data={data} />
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
						<Stack spacing={2}>
							{[
								...beneficios.map((b) => ({ clave: b.nroBenef, titulo: nombreBeneficio(b) })),
								{ clave: "", titulo: "Sin beneficio asignado" },
							].map((g) => {
								const suyos = [...enCurso, ...cerrados].filter((e) => (e.nroBenef || "") === g.clave);
								if (suyos.length === 0) return null;
								return (
									<Box key={g.clave || "sin"} data-testid="anses-grupo-beneficio">
										{beneficios.length > 0 && (
											<Typography variant="overline" color="text.secondary" component="div" sx={{ mb: 0.5 }}>
												{g.titulo}
											</Typography>
										)}
										<Stack spacing={1.25}>{suyos.map(tarjeta)}</Stack>
									</Box>
								);
							})}
						</Stack>
					)}
				</Seccion>
			)}
			{(data.recibos?.length || 0) > 0 && <AnsesRecibos folderId={folderId} data={data} />}
		</Stack>
	);
}

/**
 * Recibos de haberes por beneficio y por año, con la descarga del PDF de cada uno.
 */
function AnsesRecibos({ folderId, data }: { folderId: string; data: AnsesCarpeta }) {
	const { borde } = useBorde();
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
		<Seccion
			titulo="Recibos de haberes"
			detalle={
				resumen?.cantidad
					? `${resumen.cantidad} recibos · ${periodo(resumen.desde)} a ${periodo(resumen.hasta)}${
							resumen.completos ? "" : " · se siguen descargando los anteriores"
					  }`
					: undefined
			}
		>
			<Stack direction="row" flexWrap="wrap" gap={1} sx={{ mb: 1.25 }} data-testid="anses-recibos">
				{beneficios.length > 1 && (
					<TextField select size="small" label="Beneficio" value={benef} onChange={(e) => setBenef(e.target.value)} sx={{ minWidth: 260 }}>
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
				<TableContainer sx={{ border: borde, borderRadius: 1.5 }}>
					<Table size="small">
						<TableHead>
							<TableRow>
								<TableCell>Período</TableCell>
								<TableCell align="right">Haberes</TableCell>
								<TableCell align="right">Deducciones</TableCell>
								<TableCell align="right">Neto</TableCell>
								<TableCell align="right">Recibo</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{propios
								.filter((r) => r.periodo.startsWith(anio))
								.map((r) => (
									<TableRow key={r.periodo}>
										<TableCell>{periodo(r.periodo)}</TableCell>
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
						</TableBody>
					</Table>
				</TableContainer>
			)}
		</Seccion>
	);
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
					Se borra la Clave de la Seguridad Social y dejamos de leer Mi ANSES de este cliente. Queda libre un lugar de tu Pack Previsional.
					Elegí qué hacer con lo ya leído.
				</Typography>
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
}: {
	data: AnsesCarpeta;
	/** Con `folderId` y `onCambio` se muestran las acciones (actualizar clave, pausar, pedir lectura). */
	folderId?: string;
	onCambio?: (d: AnsesCarpeta | null) => void;
	onVerExpedientes?: () => void;
}) {
	const { borde } = useBorde();
	const est = estado(data);
	const [ocupado, setOcupado] = useState(false);
	const [pideClave, setPideClave] = useState(false);
	const [clave, setClave] = useState("");
	const [desvincula, setDesvincula] = useState(false);
	const [borraConservado, setBorraConservado] = useState(false);
	const desvinculada = !!data.estado.desvinculada;
	const carpetaEnPausa = ["carpeta_archivada", "carpeta_en_papelera"].includes(data.estado.proxima?.motivo || "");
	const claveRechazada = ["clave_rechazada", "segundo_factor"].includes(data.estado.statusReason || "");
	// En la primera lectura todavía no hay nada que mostrar: va solo el aviso de espera, sin secciones vacías.
	const primeraEnEspera = !data.leidoEl && ansesEnEspera(data);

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
					{MOTIVOS[data.estado.statusReason || ""]}. El seguimiento queda en pausa hasta que cargues la clave nueva: no se vuelve a intentar
					con la anterior para no bloquearla.
				</Alert>
			)}

			<Stack direction="row" flexWrap="wrap" gap={1}>
				{onVerExpedientes && data.expedientes.length > 0 && (
					<Button size="small" variant="outlined" onClick={onVerExpedientes} sx={{ textTransform: "none" }}>
						Ver los {data.expedientes.length} expedientes administrativos y sus archivos
					</Button>
				)}
				{folderId && onCambio && !desvinculada && (
					<>
						<Button
							size="small"
							variant={claveRechazada ? "contained" : "text"}
							disabled={ocupado}
							onClick={() => setPideClave(true)}
							sx={{ textTransform: "none" }}
						>
							Actualizar clave
						</Button>
						{!claveRechazada && data.estado.enabled && !carpetaEnPausa && (
							<Button
								size="small"
								disabled={ocupado}
								onClick={() => hacer(() => pedirLecturaAnses(folderId), "Lectura completa pedida. Empieza en unos minutos.")}
								sx={{ textTransform: "none" }}
							>
								Pedir lectura completa
							</Button>
						)}
						<Button
							size="small"
							color="inherit"
							disabled={ocupado}
							onClick={() =>
								hacer(
									() => actualizarAnses(folderId, { enabled: !data.estado.enabled }),
									data.estado.enabled ? "Seguimiento en pausa" : "Seguimiento reanudado",
								)
							}
							sx={{ textTransform: "none" }}
						>
							{data.estado.enabled ? "Pausar seguimiento" : "Reanudar seguimiento"}
						</Button>
						<Button size="small" color="error" disabled={ocupado} onClick={() => setDesvincula(true)} sx={{ textTransform: "none" }}>
							Desvincular
						</Button>
					</>
				)}
				{folderId && onCambio && desvinculada && (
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
					<Seccion titulo="Beneficios" detalle={beneficiosDe(data).length ? "con los trámites de cada uno" : undefined}>
						{beneficiosDe(data).length === 0 ? (
							<Typography variant="body2" color="text.secondary">
								Sin beneficios registrados.
							</Typography>
						) : (
							<Stack spacing={1.25} data-testid="anses-beneficios">
								{beneficiosDe(data).map((b) => {
									const tramites = data.expedientes.filter((e) => e.nroBenef === b.nroBenef);
									return (
										<Box key={b.nroBenef} sx={{ p: 1.5, border: borde, borderRadius: 1.5 }}>
											<Typography variant="subtitle2">{b.tipo || "Beneficio"}</Typography>
											<Typography variant="body2">N° de beneficio: {b.nroBenef}</Typography>
											{(b.titular || b.cuilMasked) && (
												<Typography variant="caption" color="text.secondary" component="div">
													Titular: {b.titular || "—"}
													{b.cuilMasked ? ` · CUIL ${b.cuilMasked}` : ""}
													{b.apoderado ? ` · Persona apoderada: ${b.apoderado}` : ""}
												</Typography>
											)}
											{tramites.length > 0 && (
												<Box sx={{ mt: 0.75 }}>
													{tramites.map((e, i) => (
														<Typography key={`${e.numero}-${i}`} variant="body2">
															{e.tramite || "Trámite"} · Expediente {e.numero || "—"} ·{" "}
															{e.solapa === "encurso"
																? "en curso"
																: e.favorable === null
																? "cerrado"
																: e.favorable
																? "favorable"
																: "desfavorable"}
														</Typography>
													))}
												</Box>
											)}
											{b.recibos.cantidad > 0 && (
												<Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
													{b.recibos.cantidad} recibos de haberes ({periodo(b.recibos.desde)} a {periodo(b.recibos.hasta)})
												</Typography>
											)}
										</Box>
									);
								})}
								{data.beneficios && data.expedientes.some((e) => !e.nroBenef) && (
									<Box sx={{ p: 1.5, border: borde, borderRadius: 1.5 }}>
										<Typography variant="subtitle2">Trámites sin beneficio asignado</Typography>
										{data.expedientes
											.filter((e) => !e.nroBenef)
											.map((e, i) => (
												<Typography key={`${e.numero}-${i}`} variant="body2">
													{e.tramite || "Trámite"} · Expediente {e.numero || "—"}
												</Typography>
											))}
										<Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
											Mi ANSES no informa a qué beneficio corresponden. Se asignan desde Expedientes relacionados.
										</Typography>
									</Box>
								)}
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
				</>
			)}
		</Stack>
	);
}

const soloDigitos = (v: string) => v.replace(/\D/g, "");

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
}: {
	folderId: string;
	pack: AnsesPack | null;
	onVinculado: (d: AnsesCarpeta) => void;
}) {
	const { borde } = useBorde();
	const [abierto, setAbierto] = useState(false);
	const [guardando, setGuardando] = useState(false);
	const [cuil, setCuil] = useState("");
	const [clave, setClave] = useState("");
	const [etiqueta, setEtiqueta] = useState("");
	const [frecuenciaDias, setFrecuenciaDias] = useState<7 | 15>(7);
	const [consentimiento, setConsentimiento] = useState(false);

	if (!pack || (!pack.activo && !pack.enVenta)) return null;

	const sinCupo = pack.activo && pack.disponibles < 1;
	const cuilConError = cuil.trim() !== "" && !cuilValido(cuil);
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
					<SecurityUser size={22} color={BRAND_BLUE} variant="Bulk" />
					<Box>
						<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
							Trámite administrativo · Mi ANSES
						</Typography>
						<Typography variant="caption" color="text.secondary">
							{!pack.activo
								? "Seguí los expedientes, la historia laboral y las prestaciones de tu cliente. Es parte del Pack Previsional."
								: sinCupo
								? `Ya vinculaste los ${pack.maxClientes} clientes de tu Pack Previsional. Sumá un bloque para vincular más.`
								: `Vinculá la Clave de la Seguridad Social de tu cliente para seguir sus expedientes. Te quedan ${pack.disponibles} de ${pack.maxClientes} clientes.`}
						</Typography>
					</Box>
				</Stack>
				{pack.activo && !sinCupo && (
					<Button variant="contained" size="small" onClick={() => setAbierto(true)} sx={{ textTransform: "none", flexShrink: 0 }}>
						Vincular Mi ANSES
					</Button>
				)}
			</Stack>

			<Dialog open={abierto} onClose={() => !guardando && setAbierto(false)} maxWidth="xs" fullWidth>
				<DialogTitle>Vincular Mi ANSES a esta carpeta</DialogTitle>
				<DialogContent>
					<Stack spacing={2} sx={{ mt: 1 }}>
						<TextField
							autoFocus
							label="CUIL del cliente"
							value={cuil}
							onChange={(e) => setCuil(e.target.value)}
							error={cuilConError}
							helperText={cuilConError ? "El CUIL no es válido" : "11 dígitos, con o sin guiones"}
							inputProps={{ inputMode: "numeric" }}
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
					<Button onClick={() => setAbierto(false)} disabled={guardando} color="inherit">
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
