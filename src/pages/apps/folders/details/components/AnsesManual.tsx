import { useEffect, useRef, useState } from "react";
import {
	Box,
	Button,
	Collapse,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	IconButton,
	Link,
	MenuItem,
	Stack,
	TextField,
	Tooltip,
	Typography,
	useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { Add, ArrowDown2, ArrowRight2, DocumentText, Edit2, Paperclip2, Trash } from "iconsax-react";
import {
	AnsesManualCampos,
	AnsesManualDatos,
	AnsesManualTramite,
	AnsesSituacion,
	borrarAnsesManual,
	borrarArchivoAnsesManual,
	crearAnsesManual,
	editarAnsesManual,
	subirArchivoAnsesManual,
} from "api/anses";
import { attachmentProblem, getAttachmentUrl } from "api/folderAttachments";
import { dispatch } from "store";
import { openSnackbar } from "store/reducers/snackbar";
import { BRAND_BLUE } from "themes/dashboardTokens";
import { BTN_SECUNDARIO, IconoAnses, Pastilla } from "./MiAnses";
import { DatosCaso } from "./DatosCaso";

/**
 * Trámites de ANSES cargados a mano: expedientes y beneficios con los mismos datos que trae el seguimiento
 * automático, más sus documentos (cuentan contra el almacenamiento del plan y se ven en Recursos → Documentación).
 * Para carpetas sin seguimiento o cuentas sin Pack Previsional; convive con Mi ANSES vinculado.
 */

type Clase = "expediente" | "beneficio";

const avisar = (message: string, color: "success" | "error" = "success") =>
	dispatch(openSnackbar({ open: true, message, variant: "alert", alert: { color }, close: true }));
const motivo = (e: any, porDefecto: string) => e?.response?.data?.message || porDefecto;

const SITUACIONES: { valor: AnsesSituacion; rotulo: string; color: "info" | "success" | "error" | "default" }[] = [
	{ valor: "en_curso", rotulo: "En curso", color: "info" },
	{ valor: "favorable", rotulo: "Favorable", color: "success" },
	{ valor: "desfavorable", rotulo: "Desfavorable", color: "error" },
	{ valor: "cerrado", rotulo: "Cerrado", color: "default" },
];
const situacionDe = (s?: AnsesSituacion) => SITUACIONES.find((x) => x.valor === s) || SITUACIONES[0];

/** «2021-05-06» → «06/05/2021». */
export const fechaCorta = (iso?: string | null) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split("-").reverse().join("/") : "");
const peso = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

const VACIO: Record<string, string> = {
	numero: "",
	tramite: "",
	estadoTexto: "",
	oficina: "",
	fechaAlta: "",
	fechaEstado: "",
	fechaResolucion: "",
	situacion: "en_curso",
	nroBenef: "",
	tipo: "",
	titular: "",
	apoderado: "",
	notas: "",
};

function Formulario({
	folderId,
	clase,
	tramite,
	beneficios,
	onCerrar,
	onGuardado,
}: {
	folderId: string;
	clase: Clase;
	tramite: AnsesManualTramite | null;
	beneficios: AnsesManualTramite[];
	onCerrar: () => void;
	onGuardado: () => void;
}) {
	const [v, setV] = useState<Record<string, string>>(() => {
		const inicial = { ...VACIO };
		if (tramite) Object.keys(VACIO).forEach((k) => (inicial[k] = ((tramite as any)[k] as string) || VACIO[k]));
		return inicial;
	});
	const [guardando, setGuardando] = useState(false);
	const campo = (k: string) => ({
		value: v[k],
		onChange: (e: any) => setV((x) => ({ ...x, [k]: e.target.value })),
		size: "small" as const,
		fullWidth: true,
	});
	const fecha = (k: string, label: string) => <TextField {...campo(k)} type="date" label={label} InputLabelProps={{ shrink: true }} />;
	const listo = clase === "expediente" ? !!(v.numero.trim() || v.tramite.trim()) : !!(v.nroBenef.trim() || v.tipo.trim());

	const guardar = async () => {
		setGuardando(true);
		try {
			const campos = { ...v, clase } as AnsesManualCampos;
			if (tramite) await editarAnsesManual(folderId, tramite._id, campos);
			else await crearAnsesManual(folderId, campos);
			avisar(tramite ? "Cambios guardados" : clase === "expediente" ? "Expediente agregado" : "Beneficio agregado");
			onGuardado();
		} catch (e) {
			avisar(motivo(e, "No se pudo guardar"), "error");
		} finally {
			setGuardando(false);
		}
	};

	return (
		<Dialog open onClose={() => !guardando && onCerrar()} maxWidth="sm" fullWidth>
			<DialogTitle>
				{tramite ? "Editar" : "Agregar"} {clase === "expediente" ? "expediente de ANSES" : "beneficio de ANSES"}
			</DialogTitle>
			<DialogContent>
				{clase === "expediente" ? (
					<Stack spacing={2} sx={{ mt: 1 }}>
						<Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
							<TextField {...campo("numero")} autoFocus label="N° de expediente" placeholder="024-27-00000000-0-000-000001" />
							<TextField {...campo("tramite")} label="Tipo de trámite" placeholder="Jubilaciones, Pensión derivada…" />
						</Stack>
						<Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
							<TextField {...campo("situacion")} select label="Situación">
								{SITUACIONES.map((s) => (
									<MenuItem key={s.valor} value={s.valor}>
										{s.rotulo}
									</MenuItem>
								))}
							</TextField>
							<TextField {...campo("oficina")} label="Oficina" />
						</Stack>
						<TextField {...campo("estadoTexto")} label="Estado" placeholder="Lo que informa ANSES sobre el trámite" multiline minRows={2} />
						<Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
							{fecha("fechaAlta", "Inicio")}
							{fecha("fechaEstado", "Último estado")}
							{fecha("fechaResolucion", "Resolución")}
						</Stack>
						{beneficios.length > 0 ? (
							<TextField {...campo("nroBenef")} select label="Beneficio al que corresponde (opcional)">
								<MenuItem value="">Ninguno</MenuItem>
								{beneficios
									.filter((b) => b.nroBenef)
									.map((b) => (
										<MenuItem key={b._id} value={b.nroBenef}>
											{[b.tipo, b.nroBenef].filter(Boolean).join(" · ")}
										</MenuItem>
									))}
							</TextField>
						) : null}
						<TextField {...campo("notas")} label="Notas (opcional)" multiline minRows={2} />
					</Stack>
				) : (
					<Stack spacing={2} sx={{ mt: 1 }}>
						<Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
							<TextField {...campo("tipo")} autoFocus label="Tipo de beneficio" placeholder="Jubilación, Pensión…" />
							<TextField {...campo("nroBenef")} label="N° de beneficio" />
						</Stack>
						<Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
							<TextField {...campo("titular")} label="Titular" />
							<TextField {...campo("apoderado")} label="Apoderado (opcional)" />
						</Stack>
						<TextField {...campo("notas")} label="Notas (opcional)" multiline minRows={2} />
					</Stack>
				)}
			</DialogContent>
			<DialogActions sx={{ px: 3, pb: 2 }}>
				<Button onClick={onCerrar} disabled={guardando} sx={{ textTransform: "none" }}>
					Cancelar
				</Button>
				<Button variant="contained" onClick={guardar} disabled={!listo || guardando} sx={{ textTransform: "none" }}>
					{guardando ? "Guardando…" : "Guardar"}
				</Button>
			</DialogActions>
		</Dialog>
	);
}

function Fila({
	folderId,
	t,
	onEditar,
	onCambio,
	soloLectura,
}: {
	folderId: string;
	t: AnsesManualTramite;
	onEditar: () => void;
	onCambio: () => void;
	soloLectura?: boolean;
}) {
	const theme = useTheme();
	const [abierta, setAbierta] = useState(false);
	const [ocupado, setOcupado] = useState(false);
	const [confirma, setConfirma] = useState(false);
	const entrada = useRef<HTMLInputElement>(null);
	const esExp = t.clase === "expediente";
	const sit = situacionDe(t.situacion);
	const titulo = esExp ? t.tramite || "Expediente" : t.tipo || "Beneficio";
	const numero = esExp ? t.numero : t.nroBenef;
	const detalle = esExp
		? [
				["Estado", t.estadoTexto],
				["Oficina", t.oficina],
				["Inicio", fechaCorta(t.fechaAlta)],
				["Último estado", fechaCorta(t.fechaEstado)],
				["Resolución", fechaCorta(t.fechaResolucion)],
				["Beneficio", t.nroBenef],
				["Notas", t.notas],
		  ]
		: [
				["Titular", t.titular],
				["Apoderado", t.apoderado],
				["Notas", t.notas],
		  ];

	const hacer = async (fn: () => Promise<unknown>, ok: string, mal: string) => {
		setOcupado(true);
		try {
			await fn();
			avisar(ok);
			onCambio();
		} catch (e) {
			avisar(motivo(e, mal), "error");
		} finally {
			setOcupado(false);
		}
	};
	const subir = (file?: File) => {
		if (!file) return;
		const problema = attachmentProblem(file);
		if (problema) return avisar(problema, "error");
		setAbierta(true);
		hacer(() => subirArchivoAnsesManual(folderId, t._id, file), "Documento subido", "No se pudo subir el documento");
	};
	const abrir = async (id: string) => {
		try {
			window.open(await getAttachmentUrl(folderId, id), "_blank", "noopener");
		} catch (e) {
			avisar(motivo(e, "No se pudo abrir el documento"), "error");
		}
	};

	return (
		<Box sx={{ borderTop: `1px solid ${theme.palette.divider}` }} data-testid={`anses-manual-${t.clase}`}>
			<Stack
				direction="row"
				alignItems="center"
				spacing={1}
				sx={{ px: 1.5, py: 1, cursor: "pointer" }}
				onClick={() => setAbierta((a) => !a)}
			>
				{abierta ? <ArrowDown2 size={14} /> : <ArrowRight2 size={14} />}
				<Box sx={{ flex: 1, minWidth: 0 }}>
					<Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
						{titulo}
						{numero ? (
							<Box component="span" sx={{ fontWeight: 400, color: "text.secondary", ml: 1, fontVariantNumeric: "tabular-nums" }}>
								{numero}
							</Box>
						) : null}
					</Typography>
					{esExp && t.estadoTexto ? (
						<Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
							{t.estadoTexto}
						</Typography>
					) : null}
				</Box>
				{t.archivos.length > 0 && (
					<Stack direction="row" alignItems="center" spacing={0.5} sx={{ color: "text.secondary", flexShrink: 0 }}>
						<Paperclip2 size={14} />
						<Typography variant="caption">{t.archivos.length}</Typography>
					</Stack>
				)}
				{esExp && <Pastilla label={sit.rotulo} color={sit.color} />}
			</Stack>
			<Collapse in={abierta} unmountOnExit>
				<Box sx={{ px: 2, pb: 1.5, pl: 4.5 }}>
					<Stack spacing={0.5} sx={{ mb: 1.5 }}>
						{detalle
							.filter(([, valor]) => valor)
							.map(([rotulo, valor]) => (
								<Typography key={rotulo} variant="caption" sx={{ whiteSpace: "pre-wrap" }}>
									<Box component="span" sx={{ color: "text.secondary" }}>
										{rotulo}:{" "}
									</Box>
									{valor}
								</Typography>
							))}
					</Stack>
					{t.archivos.map((a) => (
						<Stack key={a._id} direction="row" alignItems="center" spacing={1} sx={{ py: 0.25 }}>
							<DocumentText size={15} color={BRAND_BLUE} />
							<Link
								component="button"
								variant="body2"
								underline="hover"
								onClick={() => abrir(a._id)}
								sx={{ textAlign: "left", minWidth: 0 }}
								noWrap
							>
								{a.fileName}
							</Link>
							<Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
								{peso(a.size)}
							</Typography>
							{!soloLectura && (
								<Tooltip title="Quitar documento">
									<span>
										<IconButton
											size="small"
											aria-label={`Quitar ${a.fileName}`}
											disabled={ocupado}
											onClick={() =>
												hacer(() => borrarArchivoAnsesManual(folderId, t._id, a._id), "Documento quitado", "No se pudo quitar el documento")
											}
										>
											<Trash size={14} />
										</IconButton>
									</span>
								</Tooltip>
							)}
						</Stack>
					))}
					<input
						ref={entrada}
						type="file"
						hidden
						accept="application/pdf,image/jpeg,image/png"
						data-testid="anses-manual-archivo"
						onChange={(e) => {
							subir(e.target.files?.[0]);
							e.target.value = "";
						}}
					/>
					<Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 1, display: soloLectura ? "none" : "flex" }}>
						<Button
							size="small"
							variant="outlined"
							startIcon={<Paperclip2 size={14} />}
							disabled={ocupado}
							onClick={() => entrada.current?.click()}
							sx={BTN_SECUNDARIO}
						>
							{ocupado ? "Un momento…" : "Subir documento"}
						</Button>
						<Button
							size="small"
							variant="outlined"
							startIcon={<Edit2 size={14} />}
							disabled={ocupado}
							onClick={onEditar}
							sx={BTN_SECUNDARIO}
						>
							Editar
						</Button>
						<Button
							size="small"
							color="error"
							disabled={ocupado}
							onClick={() => setConfirma(true)}
							sx={{ textTransform: "none", ml: "auto" }}
						>
							Eliminar
						</Button>
					</Stack>
				</Box>
			</Collapse>
			<Dialog open={confirma} onClose={() => setConfirma(false)} maxWidth="xs" fullWidth>
				<DialogTitle>Eliminar {esExp ? "expediente" : "beneficio"}</DialogTitle>
				<DialogContent>
					<Typography variant="body2">
						Se elimina «{[titulo, numero].filter(Boolean).join(" · ")}»
						{t.archivos.length ? ` y ${t.archivos.length === 1 ? "su documento" : `sus ${t.archivos.length} documentos`}` : ""}. No se puede
						deshacer.
					</Typography>
				</DialogContent>
				<DialogActions sx={{ px: 3, pb: 2 }}>
					<Button onClick={() => setConfirma(false)} sx={{ textTransform: "none" }}>
						Cancelar
					</Button>
					<Button
						color="error"
						variant="contained"
						sx={{ textTransform: "none" }}
						onClick={() => {
							setConfirma(false);
							hacer(() => borrarAnsesManual(folderId, t._id), "Eliminado", "No se pudo eliminar");
						}}
					>
						Eliminar
					</Button>
				</DialogActions>
			</Dialog>
		</Box>
	);
}

export function AnsesManual({
	folderId,
	data,
	onCambio,
	abrirAlMontar,
	alCerrarSinGuardar,
	soloLectura,
}: {
	/** Quien mira no puede editar la carpeta (rol de solo lectura): sin agregar, editar, subir ni eliminar. */
	soloLectura?: boolean;
	folderId: string;
	data: AnsesManualDatos;
	/** Vuelve a pedir los datos al hub. */
	onCambio: () => void;
	/** Recién agregado desde «Etapa previa»: abre el formulario de expediente. */
	abrirAlMontar?: boolean;
	/** Cerrar el formulario sin guardar: «Etapa previa» deshace el agregado. */
	alCerrarSinGuardar?: () => void;
}) {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const [form, setForm] = useState<{ clase: Clase; tramite: AnsesManualTramite | null } | null>(null);
	useEffect(() => {
		if (abrirAlMontar && !soloLectura) setForm({ clase: "expediente", tramite: null });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);
	const vacio = !data.expedientes.length && !data.beneficios.length;
	const grupo = (titulo: string, items: AnsesManualTramite[]) =>
		items.length > 0 && (
			<Box>
				<Typography
					sx={{
						px: 1.5,
						py: 0.75,
						fontSize: "0.68rem",
						fontWeight: 600,
						letterSpacing: "0.06em",
						textTransform: "uppercase",
						color: "text.secondary",
					}}
				>
					{titulo} ({items.length})
				</Typography>
				{items.map((t) => (
					<Fila
						key={t._id}
						folderId={folderId}
						t={t}
						onCambio={onCambio}
						soloLectura={soloLectura}
						onEditar={() => setForm({ clase: t.clase, tramite: t })}
					/>
				))}
			</Box>
		);

	return (
		<Box data-testid="anses-manual" sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 1.5, overflow: "hidden" }}>
			<Stack
				direction={{ xs: "column", sm: "row" }}
				alignItems={{ sm: "center" }}
				spacing={1.5}
				sx={{ p: 2, bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.03) }}
			>
				<Stack direction="row" spacing={1.5} alignItems="center" sx={{ flex: 1, minWidth: 0 }}>
					<IconoAnses lado={34} />
					<Box sx={{ minWidth: 0 }}>
						<Typography
							sx={{ fontSize: "0.68rem", fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "text.secondary" }}
						>
							Trámite administrativo · carga manual
						</Typography>
						<Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
							ANSES
						</Typography>
						<Typography variant="caption" color="text.secondary">
							Datos cargados por el estudio, sin seguimiento automático.
						</Typography>
					</Box>
				</Stack>
				<Stack direction="row" spacing={1} flexShrink={0} sx={{ display: soloLectura ? "none" : "flex" }}>
					<Button
						size="small"
						variant="outlined"
						startIcon={<Add size={14} />}
						onClick={() => setForm({ clase: "expediente", tramite: null })}
						sx={BTN_SECUNDARIO}
					>
						Expediente
					</Button>
					<Button
						size="small"
						variant="outlined"
						startIcon={<Add size={14} />}
						onClick={() => setForm({ clase: "beneficio", tramite: null })}
						sx={BTN_SECUNDARIO}
					>
						Beneficio
					</Button>
				</Stack>
			</Stack>
			<DatosCaso folderId={folderId} datos={data.caso} onCambio={onCambio} soloLectura={soloLectura} />
			{vacio ? (
				<Typography variant="body2" color="text.secondary" sx={{ p: 2, borderTop: `1px solid ${theme.palette.divider}` }}>
					{soloLectura
						? "Todavía no hay expedientes ni beneficios cargados."
						: "Todavía no hay expedientes ni beneficios cargados. Agregá uno; después podés subirle documentos."}
				</Typography>
			) : (
				<>
					{grupo("Beneficios", data.beneficios)}
					{grupo("Expedientes", data.expedientes)}
				</>
			)}
			{form && (
				<Formulario
					folderId={folderId}
					clase={form.clase}
					tramite={form.tramite}
					beneficios={data.beneficios}
					onCerrar={() => {
						setForm(null);
						alCerrarSinGuardar?.();
					}}
					onGuardado={() => {
						setForm(null);
						onCambio();
					}}
				/>
			)}
		</Box>
	);
}
