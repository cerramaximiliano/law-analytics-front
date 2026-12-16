import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { colorVisible, luminancia, textoSobre } from "utils/coloresSeguimiento";
import {
	Alert,
	Box,
	Button,
	Checkbox,
	Chip,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	IconButton,
	InputAdornment,
	Menu,
	MenuItem,
	Skeleton,
	Stack,
	FormControlLabel,
	TablePagination,
	TextField,
	ToggleButton,
	ToggleButtonGroup,
	Tooltip,
	Typography,
	useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import {
	ArrowDown,
	Calendar1,
	ArrowUp,
	Bookmark,
	CloseCircle,
	DocumentDownload,
	Edit2,
	Judge,
	DocumentText,
	More,
	NoteText,
	Notification,
	Paperclip2,
	Gallery,
	Refresh2,
	SearchNormal1,
	Setting2,
	Setting4,
	Flag,
	TickCircle,
	Trash,
	CalendarAdd,
} from "iconsax-react";
import CalculadoraPlazoDialog, {
	eventoDeVencimiento,
	textoGracia,
	textoVencimiento,
	VinculoVencimiento,
} from "sections/apps/calendar/judicial/CalculadoraPlazoDialog";
import { calcularPlazo, formatDia, getCalendarioConfig, plantillaInicial, ResultadoPlazo, TipoPlazo } from "api/calendarioJudicial";
import { addEvent, deleteEvent } from "store/reducers/events";
import TabEmptyState from "./TabEmptyState";
import { situacionLabel } from "utils/controlCarpetas";
import { dispatch } from "store";
import { addNote, deleteNote, updateNote } from "store/reducers/notes";
import { openSnackbar } from "store/reducers/snackbar";
import { useSelector } from "react-redux";
import { useTeam } from "contexts/TeamContext";
import PaginationWithJump from "components/shared/PaginationWithJump";
import PDFViewer from "components/shared/PDFViewer";
import PjnAccessAlert from "components/shared/PjnAccessAlert";
import { PjnAccess } from "types/movements";
import { buildCsv, buildPdf } from "sections/apps/folders/ExportFoldersDialog";
import { FolderEtiquetas } from "sections/apps/folders/EtiquetasExpediente";
import EtiquetasYTiposDialog from "sections/apps/folders/EtiquetasYTiposDialog";
import { BRAND_BLUE } from "themes/dashboardTokens";
import {
	ATTACHMENT_ACCEPT,
	NoteAttachment,
	attachmentProblem,
	deleteNoteAttachment,
	formatBytes,
	getAttachmentUrl,
	getAttachmentViewUrl,
	setNoteFijada,
	uploadNoteAttachment,
} from "api/folderAttachments";
import AttachmentViewer, { AttachmentToView } from "sections/apps/folders/attachments/AttachmentViewer";

// ==============================|| SEGUIMIENTO DE LA CARPETA ||============================== //
// Una sola lista, por fecha y hora, con lo que anota el estudio, los movimientos del expediente
// y las cédulas. Los tipos de anotación (nombre, letra y color) los define cada estudio: acá no
// hay ninguno fijo.

type Fuente = "anotacion" | "movimiento" | "cedula" | "evento";
/** Las filas suman los cambios de situación del expediente PJN, que no son un filtro: entran con «Movimientos». */
type FuenteItem = Fuente | "situacion";

/** Opciones de Seguimiento de cada usuario (16/12/2026); las dos arrancan apagadas. */
interface PrefsSeguimiento {
	/** Aviso arriba de la solapa con la situación actual del expediente (EN DESPACHO, EN LETRA…). */
	situacionAviso: boolean;
	/** Cada cambio de situación como una fila de la lista. */
	situacionCambios: boolean;
}
const PREFS_DEFAULT: PrefsSeguimiento = { situacionAviso: false, situacionCambios: false };

interface Tipo {
	_id?: string;
	nombre: string;
	letra: string;
	color: string;
}

interface Item {
	id: string;
	fuente: FuenteItem;
	/** Cambios de situación: la nueva y la anterior, tal como las informa el portal. */
	situacion?: string;
	anterior?: string | null;
	fecha: string;
	texto: string;
	detalle?: string;
	tipoId?: string | null;
	autor?: string;
	noteId?: string;
	origen?: string;
	vencimiento?: string | null;
	/** Vencimientos de la agenda enlazados a esta fila (10/12/2026). */
	vencimientos?: { eventId: string; fecha: string; titulo: string }[];
	/** _id del movimiento, para enlazarle un vencimiento. */
	movementId?: string;
	/** Documento del movimiento o de la cédula, si lo hay. */
	link?: string;
	hasPdf?: boolean;
	sourceId?: string;
	descripcion?: string;
	/** Eventos: fin y si es de todo el día. */
	fin?: string | null;
	todoElDia?: boolean;
	/** Anotaciones: archivos adjuntos (9/12/2026). */
	adjuntos?: NoteAttachment[];
	/** Anotación fijada (12/12/2026): queda arriba de la lista. */
	fijada?: boolean;
}

interface Respuesta {
	items: Item[];
	pagination: { total: number; page: number; limit: number; pages: number };
	conteo: Record<Fuente, number>;
	/** Cuántas anotaciones fijadas tiene la carpeta. */
	fijadas?: number;
	avisos: string[];
	/** Plan sin movimientos judiciales: el mismo dato de acceso que usa Actividad. */
	accesos?: PjnAccess[];
	tipos: Tipo[];
	/** Etiquetas que tiene puestas la carpeta (ids del catálogo del estudio). */
	folderEstados?: string[];
	canConfig: boolean;
	canAnotar: boolean;
	canEditar: boolean;
	canEliminar: boolean;
	/** Fijadas: quién fija y quién desfija lo decide la cuenta (Etiquetas y categorías → permisos). */
	canFijar?: boolean;
	canDesfijar?: boolean;
	/** 'todos' = la fijada la ve todo el equipo; 'propio' = solo quien la fijó. */
	fijadasVisibilidad?: "todos" | "propio";
	/** Situación del expediente PJN (null si no es PJN o el portal no la informa). */
	situacion?: { situacion: string; desde: string | null } | null;
	preferencias?: PrefsSeguimiento;
}

interface SeguimientoTabProps {
	folderId: string;
	folderName?: string;
}

// Mismo paginado que Actividad → Movimientos: filas por página a elección, 10 por defecto.
const PAGE_SIZES = [5, 10, 25, 50];
const PAGE_SIZE_KEY = "la.seguimiento.pageSize.v1";
const pageSizeInicial = () => {
	try {
		const n = Number(localStorage.getItem(PAGE_SIZE_KEY));
		return PAGE_SIZES.includes(n) ? n : 10;
	} catch {
		return 10;
	}
};

const TEXTO_MAX = 2000;
const LOADER_MIN_MS = 300;
const API = import.meta.env.VITE_BASE_URL;

const FUENTE_LABEL: Record<Fuente, string> = { anotacion: "Anotaciones", movimiento: "Movimientos", cedula: "Cédulas", evento: "Eventos" };
const FUENTE_SINGULAR: Record<FuenteItem, string> = {
	anotacion: "Anotación",
	movimiento: "Movimiento",
	cedula: "Cédula",
	evento: "Evento",
	situacion: "Situación del expediente",
};

// Situación del expediente: el pase a despacho se destaca en ámbar; el resto va en un tono neutro.
const esDespacho = (s?: string | null) => /DESPACHO/i.test(String(s || ""));
const diaAR = (iso: string | null | undefined) => {
	if (!iso) return "";
	const d = new Date(iso);
	return Number.isNaN(d.getTime())
		? ""
		: d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Argentina/Buenos_Aires" });
};
const ORIGEN_LABEL: Record<string, string> = {
	pjn: "PJN",
	mev: "MEV",
	scba: "SCBA",
	eje: "EJE",
	pjsalta: "PJ Salta",
	pjcatamarca: "PJ Catamarca",
	pjmendoza: "PJ Mendoza",
	manual: "Cargado a mano",
};

const pad = (n: number) => String(n).padStart(2, "0");
/** Date → valor de <input type="datetime-local"> en hora local. */
const toLocalInput = (d: Date) =>
	`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
// Los movimientos de los portales traen solo el día, guardado como medianoche UTC: se muestra
// ese día, sin hora, en vez de correrlo a la tarde anterior. Una anotación siempre tiene hora
// (`conHora`): la de las 21:00 cae justo en medianoche UTC y no es «solo el día».
const fechaHora = (iso: string, conHora = false) => {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return { fecha: "—", hora: "" };
	if (!conHora && d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) {
		return { fecha: `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`, hora: "" };
	}
	return { fecha: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, hora: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
};

/** Día (AAAA-MM-DD) de una fila: el de calendario si vino como medianoche UTC (portales), si no el local. */
const diaDe = (iso: string) => {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "";
	if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) return d.toISOString().slice(0, 10);
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const diaLocal = (day: string) => {
	const [y, m, d] = day.split("-").map(Number);
	return new Date(y, m - 1, d);
};
/** Enlace del vencimiento con la fila: noteRef para anotaciones, movementRef para movimientos y cédulas. */
const vinculoDe = (item: Item): VinculoVencimiento | null => {
	if (item.fuente === "anotacion") return item.noteId ? { noteRef: item.noteId } : null;
	const source = (item.origen || "manual") as VinculoVencimiento["movementSource"];
	if (item.fuente === "movimiento") {
		// El _id del movimiento es la referencia de Actividad → Movimientos (en PJN, "{causaId}:{sourceId}"): con él el
		// vencimiento se ve también allá. Sin _id (movimiento repetido el mismo día), el documento o el id de la fila.
		const ref = item.movementId || item.link || item.id;
		return { movementRef: ref, movementSource: source };
	}
	if (item.fuente === "cedula") {
		return { movementRef: item.movementId || item.link || item.sourceId || item.id, movementSource: "pjn" };
	}
	return null;
};
const VENCIMIENTO_COLOR = "#ff4d4f";

// Un color fuera de la paleta puede no leerse como texto sobre el fondo del tema: ahí va el color normal.
const colorDeTexto = (hex: string, isDark: boolean, fallback: string) => {
	const visible = colorVisible(hex, isDark);
	const l = luminancia(visible);
	return (isDark && l < 0.3) || (!isDark && l > 0.75) ? fallback : visible;
};
const bordeDe = (hex: string, isDark: boolean) => (!isDark && luminancia(hex) > 0.85 ? "rgba(27,37,51,0.45)" : colorVisible(hex, isDark));

const aviso = (message: string, color: "success" | "error" = "error") =>
	dispatch(openSnackbar({ open: true, message, variant: "alert", alert: { color }, close: true }));

// ── Botón de tipo (la letra, con el color del estudio) ─────────────────────────

const TipoBoton = ({
	tipo,
	activo,
	onClick,
	disabled,
	size = 24,
}: {
	tipo: Tipo;
	activo: boolean;
	onClick?: () => void;
	disabled?: boolean;
	size?: number;
}) => (
	<Tooltip title={onClick ? `${tipo.nombre}${activo ? " (clic para quitar)" : ""}` : tipo.nombre}>
		<Box
			component={onClick ? "button" : "span"}
			type={onClick ? "button" : undefined}
			onClick={onClick}
			disabled={onClick ? disabled : undefined}
			aria-label={tipo.nombre}
			aria-pressed={onClick ? activo : undefined}
			data-testid="seguimiento-tipo"
			sx={(theme) => ({
				width: size,
				height: size,
				minWidth: size,
				display: "inline-flex",
				alignItems: "center",
				justifyContent: "center",
				borderRadius: 0.75,
				fontSize: size <= 20 ? "0.66rem" : "0.72rem",
				fontWeight: 700,
				lineHeight: 1,
				fontFamily: "inherit",
				p: 0,
				cursor: onClick ? "pointer" : "default",
				border: `1.5px solid ${bordeDe(tipo.color, theme.palette.mode === "dark")}`,
				bgcolor: activo ? colorVisible(tipo.color, theme.palette.mode === "dark") : "transparent",
				color: activo ? textoSobre(colorVisible(tipo.color, theme.palette.mode === "dark")) : "text.primary",
				opacity: disabled ? 0.5 : 1,
				transition: "background-color .12s",
				"&:hover": onClick
					? {
							bgcolor: activo
								? colorVisible(tipo.color, theme.palette.mode === "dark")
								: alpha(bordeDe(tipo.color, theme.palette.mode === "dark"), 0.18),
					  }
					: undefined,
			})}
		>
			{tipo.letra}
		</Box>
	</Tooltip>
);

// ── Solapa ─────────────────────────────────────────────────────────────────────

const SeguimientoTab: React.FC<SeguimientoTabProps> = ({ folderId, folderName }) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const { getRequestHeaders, getTeamIdForResource } = useTeam();
	const userId = useSelector((state: any) => state.auth?.user?._id);

	const [data, setData] = useState<Respuesta | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(true);
	const [showLoader, setShowLoader] = useState(true);
	const [page, setPage] = useState(1);
	const [order, setOrder] = useState<"desc" | "asc">("desc");
	// Opciones de la vista (situación del expediente): de cada usuario, se guardan en su perfil.
	const [prefs, setPrefs] = useState<PrefsSeguimiento>(PREFS_DEFAULT);
	const [opcionesAnchor, setOpcionesAnchor] = useState<HTMLElement | null>(null);
	const [fuentes, setFuentes] = useState<Fuente[]>([]);
	const [tipoFiltro, setTipoFiltro] = useState<string>("");
	// Fijadas (12/12/2026, pedido de Estudio FS): el filtro y si la anotación que se está escribiendo nace fijada.
	const [soloFijadas, setSoloFijadas] = useState(false);
	const [fijarNueva, setFijarNueva] = useState(false);
	const [search, setSearch] = useState("");
	const [searchDebounced, setSearchDebounced] = useState("");
	const [reload, setReload] = useState(0);

	// Alta
	const [texto, setTexto] = useState("");
	const [fecha, setFecha] = useState(() => toLocalInput(new Date()));
	const fechaTocada = useRef(false);
	const [tipoNuevo, setTipoNuevo] = useState<string | null>(null);
	const [guardando, setGuardando] = useState(false);

	// Edición y baja
	const [editId, setEditId] = useState<string | null>(null);
	const [editTexto, setEditTexto] = useState("");
	const [editFecha, setEditFecha] = useState("");
	const [ocupado, setOcupado] = useState<string | null>(null);
	const [borrar, setBorrar] = useState<Item | null>(null);
	const [borrarVencimientos, setBorrarVencimientos] = useState(true);
	// Vencimiento desde una fila (opción A) y al escribir la anotación (opción B).
	const [vencDesde, setVencDesde] = useState<Item | null>(null);
	const [venceOn, setVenceOn] = useState(false);
	const [vModo, setVModo] = useState<"calcular" | "fecha">("calcular");
	const [vDias, setVDias] = useState("5");
	const [vTipo, setVTipo] = useState<TipoPlazo>("habiles");
	const [vDesde, setVDesde] = useState("");
	const [vFecha, setVFecha] = useState("");
	const [vResultado, setVResultado] = useState<ResultadoPlazo | null>(null);
	const [vGracia, setVGracia] = useState(false);
	const [vError, setVError] = useState<string | null>(null);
	// Calendario de la jurisdicción de la carpeta (el mismo que preselecciona la calculadora).
	const [vPlantilla, setVPlantilla] = useState<string | null>(null);
	const [pageSize, setPageSize] = useState<number>(pageSizeInicial);
	// Documento abierto y menús de la fila (acciones de la anotación y tipos).
	const [accionesMenu, setAccionesMenu] = useState<{ anchor: HTMLElement; item: Item } | null>(null);
	// Adjuntos (9/12/2026, pedido de Estudio FS): los del alta, el destino de «Adjuntar archivo» y el visor.
	const [pendientes, setPendientes] = useState<File[]>([]);
	const altaFileRef = useRef<HTMLInputElement>(null);
	const filaFileRef = useRef<HTMLInputElement>(null);
	const [adjuntarA, setAdjuntarA] = useState<Item | null>(null);
	const [subiendo, setSubiendo] = useState<string | null>(null);
	const [verAdjunto, setVerAdjunto] = useState<(AttachmentToView & { id: string }) | null>(null);
	const [borrarAdjunto, setBorrarAdjunto] = useState<{ item: Item; adjunto: NoteAttachment } | null>(null);
	const [pdf, setPdf] = useState<{ url: string; title: string } | null>(null);
	const [abriendoPdf, setAbriendoPdf] = useState<string | null>(null);
	const [tipoMenu, setTipoMenu] = useState<{ anchor: HTMLElement; item: Item } | null>(null);

	const [configOpen, setConfigOpen] = useState(false);
	const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);
	const [exportando, setExportando] = useState(false);

	useEffect(() => {
		const t = setTimeout(() => setSearchDebounced(search.trim()), 300);
		return () => clearTimeout(t);
	}, [search]);

	useEffect(() => {
		setPage(1);
	}, [order, fuentes, tipoFiltro, soloFijadas, searchDebounced, folderId, pageSize]);

	const params = useMemo(
		() => ({
			order,
			...(fuentes.length ? { fuentes: fuentes.join(",") } : {}),
			...(tipoFiltro ? { tipo: tipoFiltro } : {}),
			...(searchDebounced ? { search: searchDebounced } : {}),
			...(soloFijadas ? { fijadas: "1" } : {}),
		}),
		[order, fuentes, tipoFiltro, searchDebounced, soloFijadas],
	);

	useEffect(() => {
		let cancelled = false;
		const desde = Date.now();
		setLoading(true);
		setShowLoader(true);
		axios
			.get(`${API}/api/folders/${folderId}/seguimiento`, { params: { ...params, page, limit: pageSize } })
			.then((res) => {
				if (cancelled) return;
				setData(res.data);
				setError(null);
			})
			.catch((e) => {
				if (cancelled) return;
				setError(e?.response?.data?.message || "No se pudo cargar el seguimiento.");
			})
			.finally(() => {
				if (cancelled) return;
				setLoading(false);
				// El esqueleto se mantiene un mínimo: una recarga instantánea se ve como un parpadeo.
				setTimeout(() => !cancelled && setShowLoader(false), Math.max(0, LOADER_MIN_MS - (Date.now() - desde)));
			});
		return () => {
			cancelled = true;
		};
	}, [folderId, page, pageSize, params, reload]);

	const tipos = useMemo(() => data?.tipos || [], [data?.tipos]);
	const tipoPorId = useMemo(() => new Map(tipos.map((t) => [t._id as string, t])), [tipos]);
	const refrescar = useCallback(() => setReload((n) => n + 1), []);

	useEffect(() => {
		if (data?.preferencias) setPrefs(data.preferencias);
	}, [data?.preferencias]);

	const cambiarPref = async (clave: keyof PrefsSeguimiento, valor: boolean) => {
		const previas = prefs;
		setPrefs({ ...prefs, [clave]: valor });
		try {
			const res = await axios.put(`${API}/api/seguimiento/preferencias`, { [clave]: valor });
			if (res.data?.preferencias) setPrefs(res.data.preferencias);
			// Los cambios de situación los agrega el servidor a la lista: hay que volver a pedirla.
			if (clave === "situacionCambios") refrescar();
		} catch {
			setPrefs(previas);
		}
	};

	// Opción B: con «Vence» abierto, calcula el vencimiento desde la fecha elegida (plazo de gracia opcional).
	useEffect(() => {
		if (!venceOn || vModo !== "calcular" || !vPlantilla) return;
		const n = Number(vDias);
		if (!/^\d{4}-\d{2}-\d{2}$/.test(vDesde) || !Number.isInteger(n) || n < 1 || n > 365) {
			setVResultado(null);
			setVError(vDias && (!Number.isInteger(n) || n < 1 || n > 365) ? "Entre 1 y 365 días" : null);
			return;
		}
		let vigente = true;
		const t = setTimeout(async () => {
			const r = await calcularPlazo({ fecha: vDesde, dias: n, tipo: vTipo, plantilla: vPlantilla, ...(vGracia ? { gracia: true } : {}) });
			if (!vigente) return;
			if (r.success) {
				setVResultado(r.data);
				setVError(null);
			} else {
				setVResultado(null);
				setVError(r.error);
			}
		}, 300);
		return () => {
			vigente = false;
			clearTimeout(t);
		};
	}, [venceOn, vModo, vDias, vTipo, vDesde, vPlantilla, vGracia]);

	const abrirVence = () => {
		if (venceOn) return setVenceOn(false);
		setVDesde((fecha || toLocalInput(new Date())).slice(0, 10));
		setVFecha("");
		setVResultado(null);
		setVError(null);
		setVGracia(false);
		setVenceOn(true);
		if (!vPlantilla) getCalendarioConfig(folderId).then((r) => setVPlantilla(plantillaInicial(r.success ? r.data : null)));
	};
	const venceDia = venceOn ? (vModo === "fecha" ? (/^\d{4}-\d{2}-\d{2}$/.test(vFecha) ? vFecha : "") : vResultado?.vencimiento || "") : "";

	/** Crea el vencimiento de la anotación recién guardada (noteRef). Devuelve el error, si hubo. */
	const guardarVencimientoDeNota = async (noteId: string, t: string) => {
		if (!venceDia) return null;
		const groupId = getTeamIdForResource();
		const dia = diaLocal(venceDia);
		const cuando = vModo === "calcular" && vResultado ? eventoDeVencimiento(vResultado) : { allDay: true, start: dia, end: dia };
		const titulo = t.length > 120 ? `${t.slice(0, 117)}…` : t;
		const detalle =
			vModo === "calcular" && vResultado ? textoVencimiento(vResultado, titulo).detalle : "Fecha de vencimiento elegida a mano.";
		const r = (await dispatch(
			addEvent(
				{
					userId,
					...(groupId ? { groupId } : {}),
					folderId,
					...(folderName ? { folderName } : {}),
					title: titulo,
					description: detalle,
					color: VENCIMIENTO_COLOR,
					...cuando,
					type: "vencimiento",
					noteRef: noteId,
				},
				{ headers: getRequestHeaders() },
			),
		)) as { success: boolean; error?: string };
		return r?.success ? null : r?.error || "error";
	};

	const anotar = async () => {
		const t = texto.trim();
		if (!t || guardando) return;
		setGuardando(true);
		const result = await dispatch(
			addNote(
				{
					title: t,
					content: t,
					userId,
					folderId,
					kind: "anotacion",
					...(tipoNuevo ? { tipoId: tipoNuevo } : {}),
					...(fechaTocada.current && fecha ? { occurredAt: new Date(fecha).toISOString() } : {}),
				},
				{ headers: getRequestHeaders() },
			),
		);
		if (!result.success) {
			setGuardando(false);
			return aviso(result.error || "No se pudo guardar la anotación.");
		}
		const noteId = result.note?._id;
		if (noteId && pendientes.length) {
			const fallas = await subirArchivos(noteId, pendientes);
			if (fallas.length) aviso(`La anotación se guardó, pero ${fallas.join(" ")}`);
		}
		if (noteId && venceDia) {
			const err = await guardarVencimientoDeNota(noteId, t);
			if (err) aviso(`La anotación se guardó, pero no el vencimiento (${err}).`);
		}
		if (noteId && fijarNueva && data?.canFijar) {
			const r = await setNoteFijada(folderId, noteId, true, getRequestHeaders());
			if (!r.success) aviso(`La anotación se guardó, pero no quedó fijada (${r.error}).`);
		}
		setFijarNueva(false);
		setVenceOn(false);
		setPendientes([]);
		setGuardando(false);
		setTexto("");
		setFecha(toLocalInput(new Date()));
		fechaTocada.current = false;
		if (page !== 1) setPage(1);
		else refrescar();
	};

	/** Sube los archivos de a uno; devuelve los mensajes de los que fallaron. */
	const subirArchivos = async (noteId: string, files: File[]) => {
		const fallas: string[] = [];
		for (const f of files) {
			const r = await uploadNoteAttachment(folderId, noteId, f, getRequestHeaders());
			if (!r.success) {
				fallas.push(r.error);
				if (r.code === "STORAGE_LIMIT") break;
			}
		}
		return fallas;
	};

	/** Valida en el navegador lo elegido; los que no sirven se avisan y quedan afuera. */
	const elegirArchivos = (list: FileList | null): File[] => {
		const files = Array.from(list || []);
		const problemas = files.map(attachmentProblem).filter(Boolean) as string[];
		if (problemas.length) aviso(problemas.join(". "));
		return files.filter((f) => !attachmentProblem(f));
	};

	const fijarFila = async (item: Item) => {
		if (!item.noteId) return;
		setOcupado(item.id);
		const r = await setNoteFijada(folderId, item.noteId, !item.fijada, getRequestHeaders());
		setOcupado(null);
		if (!r.success) return aviso(r.error);
		refrescar();
	};

	const adjuntarAFila = async (item: Item, list: FileList | null) => {
		const files = elegirArchivos(list);
		if (!item.noteId || !files.length) return;
		setSubiendo(item.id);
		const fallas = await subirArchivos(item.noteId, files);
		setSubiendo(null);
		if (fallas.length) aviso(fallas.join(" "));
		else aviso(files.length === 1 ? "Archivo adjuntado." : `${files.length} archivos adjuntados.`, "success");
		refrescar();
	};

	const abrirAdjunto = async (a: NoteAttachment) => {
		try {
			const url = await getAttachmentViewUrl(folderId, a, getRequestHeaders());
			setVerAdjunto({ id: a._id, url, fileName: a.fileName, contentType: a.contentType });
		} catch {
			aviso("No pudimos abrir el archivo.");
		}
	};

	const descargarAdjunto = async (attachmentId: string) => {
		try {
			window.location.assign(await getAttachmentUrl(folderId, attachmentId, true, getRequestHeaders()));
		} catch {
			aviso("No pudimos descargar el archivo.");
		}
	};

	const confirmarBorrarAdjunto = async () => {
		if (!borrarAdjunto?.item.noteId) return;
		const { item, adjunto } = borrarAdjunto;
		setBorrarAdjunto(null);
		setOcupado(item.id);
		const r = await deleteNoteAttachment(folderId, item.noteId as string, adjunto._id, getRequestHeaders());
		setOcupado(null);
		if (!r.success) return aviso(r.error);
		refrescar();
	};

	const modificar = async (item: Item, patch: Record<string, unknown>) => {
		if (!item.noteId) return false;
		setOcupado(item.id);
		const result: any = await dispatch(updateNote(item.noteId, patch as any));
		setOcupado(null);
		if (result?.success === false) {
			aviso(result.error || "No se pudo modificar la anotación.");
			return false;
		}
		refrescar();
		return true;
	};

	const cambiarTipo = (item: Item, tipoId: string) => modificar(item, { tipoId: item.tipoId === tipoId ? null : tipoId });

	const empezarEdicion = (item: Item) => {
		setEditId(item.id);
		setEditTexto(item.texto);
		setEditFecha(toLocalInput(new Date(item.fecha)));
	};

	const guardarEdicion = async (item: Item) => {
		const t = editTexto.trim();
		if (!t) return;
		const ok = await modificar(item, { content: t, ...(editFecha ? { occurredAt: new Date(editFecha).toISOString() } : {}) });
		if (ok) setEditId(null);
	};

	const confirmarBorrado = async () => {
		if (!borrar?.noteId) return;
		setOcupado(borrar.id);
		const result: any = await dispatch(deleteNote(borrar.noteId));
		if (result?.success !== false && borrarVencimientos && borrar.vencimientos?.length) {
			for (const v of borrar.vencimientos) await dispatch(deleteEvent(v.eventId));
		}
		setOcupado(null);
		setBorrar(null);
		if (result?.success === false) return aviso(result.error || "No se pudo eliminar la anotación.");
		refrescar();
	};

	const exportar = async (formato: "pdf" | "csv") => {
		setExportAnchor(null);
		setExportando(true);
		try {
			// Todo lo que cumple los filtros actuales, no solo la página visible.
			const filas: Item[] = [];
			for (let p = 1; p <= 20; p++) {
				const res = await axios.get(`${API}/api/folders/${folderId}/seguimiento`, { params: { ...params, page: p, limit: 500 } });
				filas.push(...(res.data.items || []));
				if (p >= (res.data.pagination?.pages || 1)) break;
			}
			const columns = [
				{ id: "fecha", label: "Fecha" },
				{ id: "hora", label: "Hora" },
				{ id: "tipo", label: "Tipo" },
				{ id: "descripcion", label: "Descripción" },
				{ id: "autor", label: "Anotó" },
			];
			const rows = filas.map((i) => {
				const fh = fechaHora(i.fecha, i.fuente === "anotacion");
				return {
					fecha: fh.fecha,
					hora: fh.hora,
					tipo: i.fuente === "anotacion" ? tipoPorId.get(i.tipoId || "")?.nombre || "Anotación" : FUENTE_SINGULAR[i.fuente],
					descripcion: [i.texto, i.detalle].filter(Boolean).join(" — "),
					autor: i.autor || (i.origen ? ORIGEN_LABEL[i.origen] || i.origen : ""),
				};
			});
			const hoy = new Date();
			const stamp = `${hoy.getFullYear()}-${pad(hoy.getMonth() + 1)}-${pad(hoy.getDate())}`;
			const blob =
				formato === "csv"
					? new Blob([buildCsv(columns, rows)], { type: "text/csv;charset=utf-8" })
					: await buildPdf(
							columns,
							rows,
							`${folderName || "Carpeta"} · ${rows.length} registros · ${fechaHora(hoy.toISOString(), true).fecha}`,
							{
								title: "Seguimiento",
								weights: { fecha: 1, hora: 0.6, tipo: 1.2, descripcion: 6, autor: 1.6 },
							},
					  );
			const url = URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = `seguimiento-${stamp}.${formato}`;
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 1000);
		} catch {
			aviso("No se pudo generar el archivo.");
		} finally {
			setExportando(false);
		}
	};

	const tieneDocumento = (item: Item) => Boolean(item.link || item.hasPdf);
	// Abre el PDF del movimiento o de la cédula en el mismo visor que Actividad.
	const verDocumento = async (item: Item) => {
		if (item.fuente === "cedula" && item.hasPdf && item.sourceId && !item.link) {
			setAbriendoPdf(item.id);
			try {
				const res = await axios.get(`${API}/api/folders/${folderId}/cedulas/${encodeURIComponent(item.sourceId)}/pdf-url`);
				const url = res.data?.pdfUrl || res.data?.url;
				if (!url) throw new Error("sin url");
				setPdf({ url, title: item.texto });
			} catch {
				aviso("No se pudo abrir el documento de la cédula.");
			} finally {
				setAbriendoPdf(null);
			}
			return;
		}
		if (item.link) setPdf({ url: item.link, title: item.texto });
	};

	const toggleFuente = (f: Fuente) => setFuentes((cur) => (cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f]));

	const panelSx = {
		p: 1.5,
		mb: 2,
		bgcolor: alpha(BRAND_BLUE, isDark ? 0.05 : 0.025),
		border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.18 : 0.1)}`,
		borderRadius: 1.5,
	};
	const chipSx = (activo: boolean) => ({
		height: 26,
		fontSize: "0.75rem",
		fontWeight: activo ? 600 : 500,
		bgcolor: activo ? alpha(BRAND_BLUE, isDark ? 0.24 : 0.12) : "transparent",
		border: `1px solid ${alpha(BRAND_BLUE, activo ? 0.45 : 0.2)}`,
		color: activo ? BRAND_BLUE : "text.secondary",
		"&:hover": { bgcolor: alpha(BRAND_BLUE, isDark ? 0.2 : 0.1) },
	});
	const iconBtnSx = {
		width: 32,
		height: 32,
		borderRadius: 1,
		color: BRAND_BLUE,
		bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.04),
		border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.22 : 0.14)}`,
		"&:hover": { bgcolor: alpha(BRAND_BLUE, isDark ? 0.18 : 0.1) },
	};

	const hayFiltros = fuentes.length > 0 || !!tipoFiltro || !!searchDebounced || soloFijadas;
	// Movimientos del portal que el plan no muestra (solo sin búsqueda ni filtro de tipo, que no los alcanzan).
	const bloqueados = !tipoFiltro && !searchDebounced ? data?.accesos?.[0]?.availableMovements || 0 : 0;
	const total = data?.pagination.total ?? 0;

	const renderItem = (item: Item) => {
		const esSituacion = item.fuente === "situacion";
		// Un cambio de situación vale por el día (el portal no da la hora).
		const fh = esSituacion ? { fecha: diaAR(item.fecha), hora: "" } : fechaHora(item.fecha, item.fuente === "anotacion");
		const tipo = item.fuente === "anotacion" ? tipoPorId.get(item.tipoId || "") : undefined;
		const esAnotacion = item.fuente === "anotacion";
		const acentoSituacion = esDespacho(item.situacion) ? theme.palette.warning.main : theme.palette.text.secondary;
		const color = tipo ? colorDeTexto(tipo.color, isDark, theme.palette.text.primary) : theme.palette.text.primary;
		const enEdicion = editId === item.id;
		const puedeTipar = Boolean(data?.canEditar) && tipos.length > 0;
		const Icono =
			item.fuente === "movimiento"
				? Judge
				: item.fuente === "cedula"
				? Notification
				: item.fuente === "evento"
				? Calendar1
				: esSituacion
				? Flag
				: NoteText;
		return (
			<Box
				key={item.id}
				data-testid="seguimiento-item"
				data-fuente={item.fuente}
				sx={{
					display: "flex",
					gap: 1.25,
					alignItems: "flex-start",
					px: 1.25,
					py: 0.9,
					borderBottom: `1px solid ${theme.palette.divider}`,
					borderLeft: `3px solid ${
						tipo
							? colorVisible(tipo.color, isDark)
							: esAnotacion
							? alpha(BRAND_BLUE, 0.5)
							: esSituacion
							? alpha(acentoSituacion, 0.7)
							: "transparent"
					}`,
					bgcolor: item.fijada
						? alpha(theme.palette.warning.main, isDark ? 0.12 : 0.08)
						: esSituacion
						? alpha(acentoSituacion, isDark ? 0.1 : 0.06)
						: esAnotacion
						? "transparent"
						: alpha(theme.palette.text.primary, isDark ? 0.04 : 0.025),
					opacity: ocupado === item.id ? 0.55 : 1,
				}}
			>
				<Box sx={{ width: 86, flexShrink: 0, pt: 0.1 }}>
					<Typography sx={{ fontSize: "0.78rem", fontWeight: 600, color: "text.primary", lineHeight: 1.3 }}>{fh.fecha}</Typography>
					<Typography sx={{ fontSize: "0.72rem", color: "text.secondary", lineHeight: 1.3 }}>{fh.hora}</Typography>
				</Box>
				<Box sx={{ width: 24, flexShrink: 0, display: "flex", justifyContent: "center", pt: 0.1 }}>
					{esAnotacion && puedeTipar ? (
						// El tipo se cambia desde la misma letra: un clic abre los tipos del estudio.
						<Tooltip title={tipo ? `${tipo.nombre}. Clic para cambiar la categoría.` : "Sin categoría. Clic para elegir una."}>
							<Box
								component="button"
								type="button"
								onClick={(e: React.MouseEvent<HTMLElement>) => setTipoMenu({ anchor: e.currentTarget, item })}
								disabled={ocupado === item.id}
								aria-label="Cambiar la categoría"
								data-testid="seguimiento-tipo-fila"
								sx={{
									width: 22,
									height: 22,
									p: 0,
									display: "inline-flex",
									alignItems: "center",
									justifyContent: "center",
									borderRadius: 0.75,
									fontSize: "0.7rem",
									fontWeight: 700,
									fontFamily: "inherit",
									lineHeight: 1,
									cursor: "pointer",
									border: tipo ? `1.5px solid ${bordeDe(tipo.color, isDark)}` : `1.5px dashed ${alpha(theme.palette.text.secondary, 0.55)}`,
									bgcolor: tipo ? colorVisible(tipo.color, isDark) : "transparent",
									color: tipo ? textoSobre(colorVisible(tipo.color, isDark)) : theme.palette.text.secondary,
									"&:hover": { boxShadow: `0 0 0 2px ${alpha(tipo ? colorVisible(tipo.color, isDark) : BRAND_BLUE, 0.25)}` },
								}}
							>
								{tipo ? tipo.letra : "+"}
							</Box>
						</Tooltip>
					) : tipo ? (
						<TipoBoton tipo={tipo} activo size={22} />
					) : (
						<Tooltip title={FUENTE_SINGULAR[item.fuente]}>
							<Box sx={{ display: "inline-flex", color: esSituacion ? acentoSituacion : "text.secondary" }}>
								<Icono size={16} variant={esAnotacion ? "Linear" : "Bulk"} />
							</Box>
						</Tooltip>
					)}
				</Box>
				<Box sx={{ flex: 1, minWidth: 0 }}>
					{enEdicion ? (
						<Stack spacing={1}>
							<TextField
								value={editTexto}
								onChange={(e) => setEditTexto(e.target.value.slice(0, TEXTO_MAX))}
								size="small"
								fullWidth
								multiline
								maxRows={6}
								autoFocus
								inputProps={{ "aria-label": "Texto de la anotación" }}
							/>
							<Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
								<TextField
									type="datetime-local"
									size="small"
									value={editFecha}
									onChange={(e) => setEditFecha(e.target.value)}
									inputProps={{ "aria-label": "Fecha y hora" }}
									sx={{ width: 210 }}
								/>
								<Button
									size="small"
									variant="contained"
									onClick={() => guardarEdicion(item)}
									disabled={!editTexto.trim() || ocupado === item.id}
								>
									Guardar
								</Button>
								<Button size="small" color="secondary" onClick={() => setEditId(null)}>
									Cancelar
								</Button>
							</Stack>
						</Stack>
					) : (
						<>
							<Typography
								data-testid="seguimiento-texto"
								sx={{ fontSize: "0.86rem", color, whiteSpace: "pre-wrap", wordBreak: "break-word", lineHeight: 1.4 }}
							>
								{esSituacion ? (
									<>
										Pasó a <b>{situacionLabel(item.situacion).toLowerCase()}</b>
									</>
								) : (
									item.texto || "—"
								)}
							</Typography>
							<Typography sx={{ fontSize: "0.72rem", color: "text.secondary", mt: 0.2, lineHeight: 1.35 }}>
								{item.fijada && (
									<Box
										component="span"
										data-testid="seguimiento-fijada"
										sx={{ display: "inline-flex", alignItems: "center", gap: 0.4, mr: 0.75, fontWeight: 600, color: "warning.dark" }}
									>
										<Bookmark size={12} variant="Bold" />
										Fijada ·
									</Box>
								)}
								{esAnotacion
									? [tipo?.nombre, item.autor].filter(Boolean).join(" · ") || "Anotación"
									: esSituacion
									? [FUENTE_SINGULAR.situacion, "PJN", item.anterior ? `antes ${situacionLabel(item.anterior).toLowerCase()}` : null]
											.filter(Boolean)
											.join(" · ")
									: [FUENTE_SINGULAR[item.fuente], item.origen ? ORIGEN_LABEL[item.origen] || item.origen : null, item.detalle]
											.filter(Boolean)
											.join(" · ")}
								{item.vencimiento ? ` · Vence ${fechaHora(item.vencimiento).fecha}` : ""}
							</Typography>
							{item.vencimientos?.length ? (
								<Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 0.6 }} data-testid="seguimiento-vencimientos">
									{item.vencimientos.slice(0, 3).map((v) => (
										<Tooltip key={v.eventId} title={v.titulo}>
											<Chip
												size="small"
												icon={<Calendar1 size={13} />}
												label={`Vence ${formatDia(diaDe(v.fecha))}`}
												sx={{
													height: 22,
													fontSize: "0.72rem",
													fontWeight: 600,
													color: theme.palette.error.dark,
													bgcolor: alpha(theme.palette.error.main, 0.1),
													"& .MuiChip-icon": { color: "inherit" },
												}}
											/>
										</Tooltip>
									))}
								</Stack>
							) : null}
							{esAnotacion && (item.adjuntos?.length || subiendo === item.id) ? (
								<Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 0.6 }} data-testid="seguimiento-adjuntos">
									{(item.adjuntos || []).map((a) => (
										<Chip
											key={a._id}
											size="small"
											variant="outlined"
											icon={a.contentType === "application/pdf" ? <DocumentText size={14} /> : <Gallery size={14} />}
											label={`${a.fileName} · ${formatBytes(a.size)}`}
											onClick={() => abrirAdjunto(a)}
											onDelete={data?.canEditar ? () => setBorrarAdjunto({ item, adjunto: a }) : undefined}
											deleteIcon={
												<Tooltip title="Quitar el archivo">
													<CloseCircle size={14} />
												</Tooltip>
											}
											sx={{
												maxWidth: 320,
												height: 24,
												fontSize: "0.74rem",
												"& .MuiChip-label": { overflow: "hidden", textOverflow: "ellipsis" },
											}}
										/>
									))}
									{subiendo === item.id && <Chip size="small" label="Subiendo…" sx={{ height: 24, fontSize: "0.74rem" }} />}
								</Stack>
							) : null}
						</>
					)}
				</Box>
				{/* Agregar vencimiento (anotaciones, movimientos y cédulas): abre la calculadora con la fecha y el texto de la fila. */}
				<Box sx={{ width: 30, flexShrink: 0, display: "flex", justifyContent: "center" }}>
					{!enEdicion && data?.canAnotar && vinculoDe(item) && (
						<Tooltip title="Agregar vencimiento">
							<IconButton
								size="small"
								onClick={() => setVencDesde(item)}
								aria-label="Agregar vencimiento"
								data-testid="seguimiento-agregar-vencimiento"
							>
								<CalendarAdd size={16} />
							</IconButton>
						</Tooltip>
					)}
				</Box>
				{/* Una sola acción por fila, siempre en el mismo lugar: documento (movimientos y cédulas) o menú (anotaciones). */}
				<Box sx={{ width: 30, flexShrink: 0, display: "flex", justifyContent: "center" }}>
					{!enEdicion && esAnotacion && (data?.canEditar || data?.canEliminar || (item.fijada ? data?.canDesfijar : data?.canFijar)) && (
						<Tooltip title="Acciones de la anotación">
							<IconButton
								size="small"
								onClick={(e) => setAccionesMenu({ anchor: e.currentTarget, item })}
								disabled={ocupado === item.id}
								aria-label="Acciones de la anotación"
								data-testid="seguimiento-acciones"
							>
								<More size={16} />
							</IconButton>
						</Tooltip>
					)}
					{!esAnotacion && tieneDocumento(item) && (
						<Tooltip title="Ver documento">
							<span>
								<IconButton size="small" onClick={() => verDocumento(item)} disabled={abriendoPdf === item.id} aria-label="Ver documento">
									<DocumentText size={16} />
								</IconButton>
							</span>
						</Tooltip>
					)}
				</Box>
			</Box>
		);
	};

	return (
		<Box sx={{ p: { xs: 1, sm: 2 } }}>
			{/* Encabezado */}
			<Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 2, flexWrap: "wrap" }}>
				<Box sx={{ mr: "auto" }}>
					<Typography sx={{ fontSize: "0.62rem", fontWeight: 600, color: BRAND_BLUE, letterSpacing: "0.08em", textTransform: "uppercase" }}>
						• Seguimiento
					</Typography>
					<Stack direction="row" spacing={1} alignItems="center">
						<Typography sx={{ fontSize: "1.05rem", fontWeight: 600, letterSpacing: "-0.015em" }}>Movimientos del expediente</Typography>
						{data && <Chip size="small" label={`${total} ${total === 1 ? "registro" : "registros"}`} sx={chipSx(true)} />}
					</Stack>
				</Box>
				<TextField
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					placeholder="Buscar en el seguimiento…"
					size="small"
					inputProps={{ "aria-label": "Buscar en el seguimiento" }}
					InputProps={{
						startAdornment: (
							<InputAdornment position="start">
								<SearchNormal1 size={16} />
							</InputAdornment>
						),
						endAdornment: search ? (
							<InputAdornment position="end">
								<IconButton size="small" aria-label="Borrar búsqueda" onClick={() => setSearch("")} edge="end">
									<CloseCircle size={16} />
								</IconButton>
							</InputAdornment>
						) : null,
					}}
					sx={{ flex: "1 1 200px", maxWidth: 320, "& .MuiInputBase-root": { height: 32, fontSize: "0.82rem" } }}
				/>
				<Stack direction="row" spacing={0.75}>
					<Tooltip title="Actualizar">
						<span>
							<IconButton
								size="small"
								onClick={refrescar}
								disabled={loading}
								aria-label="Actualizar"
								data-testid="seguimiento-actualizar"
								sx={iconBtnSx}
							>
								<Refresh2 size={16} />
							</IconButton>
						</span>
					</Tooltip>
					<Tooltip
						title={
							order === "desc"
								? "Lo más nuevo arriba. Clic para ver lo más viejo arriba."
								: "Lo más viejo arriba. Clic para ver lo más nuevo arriba."
						}
					>
						<IconButton
							size="small"
							onClick={() => setOrder((o) => (o === "desc" ? "asc" : "desc"))}
							aria-label="Cambiar orden"
							data-testid="seguimiento-orden"
							sx={iconBtnSx}
						>
							{order === "desc" ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
						</IconButton>
					</Tooltip>
					<Tooltip title="Imprimir o exportar">
						<span>
							<IconButton
								size="small"
								onClick={(e) => setExportAnchor(e.currentTarget)}
								disabled={exportando || total === 0}
								aria-label="Imprimir o exportar"
								sx={iconBtnSx}
							>
								<DocumentDownload size={16} />
							</IconButton>
						</span>
					</Tooltip>
					{data?.situacion && (
						<Tooltip title="Opciones de la vista">
							<IconButton
								size="small"
								onClick={(e) => setOpcionesAnchor(e.currentTarget)}
								aria-label="Opciones de la vista"
								data-testid="seguimiento-opciones"
								sx={iconBtnSx}
							>
								<Setting4 size={16} />
							</IconButton>
						</Tooltip>
					)}
					{data?.canConfig && (
						<Tooltip title="Etiquetas y categorías">
							<IconButton size="small" onClick={() => setConfigOpen(true)} aria-label="Etiquetas y categorías" sx={iconBtnSx}>
								<Setting2 size={16} />
							</IconButton>
						</Tooltip>
					)}
				</Stack>
				<Menu anchorEl={exportAnchor} open={!!exportAnchor} onClose={() => setExportAnchor(null)}>
					<MenuItem onClick={() => exportar("pdf")}>PDF, para imprimir</MenuItem>
					<MenuItem onClick={() => exportar("csv")}>Planilla (CSV)</MenuItem>
				</Menu>
				<Menu
					anchorEl={opcionesAnchor}
					open={!!opcionesAnchor}
					onClose={() => setOpcionesAnchor(null)}
					data-testid="seguimiento-opciones-menu"
				>
					<Typography
						sx={{ px: 2, pt: 1, pb: 0.5, fontSize: "0.7rem", fontWeight: 600, color: "text.secondary", textTransform: "uppercase" }}
					>
						Situación del expediente
					</Typography>
					<MenuItem onClick={() => cambiarPref("situacionAviso", !prefs.situacionAviso)} sx={{ alignItems: "flex-start", maxWidth: 360 }}>
						<Checkbox size="small" checked={prefs.situacionAviso} sx={{ p: 0, mr: 1, mt: 0.1 }} />
						<Box>
							<Typography sx={{ fontSize: "0.85rem" }}>Mostrar la situación arriba</Typography>
							<Typography sx={{ fontSize: "0.72rem", color: "text.secondary", whiteSpace: "normal" }}>
								Un aviso con la situación actual (a despacho, en letra) y desde cuándo.
							</Typography>
						</Box>
					</MenuItem>
					<MenuItem
						onClick={() => cambiarPref("situacionCambios", !prefs.situacionCambios)}
						sx={{ alignItems: "flex-start", maxWidth: 360 }}
					>
						<Checkbox size="small" checked={prefs.situacionCambios} sx={{ p: 0, mr: 1, mt: 0.1 }} />
						<Box>
							<Typography sx={{ fontSize: "0.85rem" }}>Mostrar los cambios de situación en la lista</Typography>
							<Typography sx={{ fontSize: "0.72rem", color: "text.secondary", whiteSpace: "normal" }}>
								Cada pase a despacho o a letra como una fila, junto a los movimientos.
							</Typography>
						</Box>
					</MenuItem>
					<Typography sx={{ px: 2, pt: 0.5, pb: 1, fontSize: "0.7rem", color: "text.secondary", maxWidth: 360, whiteSpace: "normal" }}>
						Son opciones tuyas: valen para todas tus carpetas y no cambian lo que ven los demás.
					</Typography>
				</Menu>
			</Box>

			{/* Situación del expediente PJN (opción del usuario, apagada por defecto) */}
			{prefs.situacionAviso && data?.situacion && (
				<Box
					data-testid="seguimiento-situacion"
					sx={{
						display: "flex",
						alignItems: "center",
						gap: 1.25,
						mb: 2,
						px: 1.5,
						py: 1,
						borderRadius: 1,
						border: `1px solid ${alpha(
							esDespacho(data.situacion.situacion) ? theme.palette.warning.main : theme.palette.text.secondary,
							0.35,
						)}`,
						bgcolor: alpha(
							esDespacho(data.situacion.situacion) ? theme.palette.warning.main : theme.palette.text.secondary,
							isDark ? 0.12 : 0.07,
						),
					}}
				>
					<Flag
						size={18}
						variant="Bulk"
						color={esDespacho(data.situacion.situacion) ? theme.palette.warning.main : theme.palette.text.secondary}
					/>
					<Box>
						<Typography sx={{ fontSize: "0.9rem", fontWeight: 600, lineHeight: 1.3 }}>
							{situacionLabel(data.situacion.situacion)}
							{data.situacion.desde ? ` desde el ${diaAR(data.situacion.desde)}` : ""}
						</Typography>
						<Typography sx={{ fontSize: "0.72rem", color: "text.secondary", lineHeight: 1.3 }}>
							Situación del expediente en el PJN{data.situacion.desde ? "" : " · todavía no registramos desde cuándo"}
						</Typography>
					</Box>
				</Box>
			)}

			{/* Etiquetas del expediente (los «estados» del estudio) */}
			{data && (
				<Box sx={{ mb: 1.5 }}>
					<FolderEtiquetas
						folderId={folderId}
						value={data.folderEstados || []}
						canEdit={data.canEditar}
						onChange={(ids) => setData((d) => (d ? { ...d, folderEstados: ids } : d))}
						onConfigSaved={({ tipos: nuevos }) => {
							setData((d) => (d ? { ...d, tipos: nuevos as Tipo[] } : d));
							refrescar();
						}}
					/>
				</Box>
			)}

			{/* Alta de anotación */}
			{data?.canAnotar && (
				<Box sx={panelSx} data-testid="seguimiento-anotar">
					<Stack direction={{ xs: "column", md: "row" }} spacing={1.25} alignItems={{ xs: "stretch", md: "flex-start" }}>
						<TextField
							value={texto}
							onChange={(e) => setTexto(e.target.value.slice(0, TEXTO_MAX))}
							onKeyDown={(e) => {
								if (e.key === "Enter" && !e.shiftKey) {
									e.preventDefault();
									if (!venceOn || venceDia) anotar();
								}
							}}
							placeholder="Anotá un movimiento: llamé al cliente, subí escrito, a despacho…"
							size="small"
							fullWidth
							multiline
							maxRows={5}
							disabled={guardando}
							inputProps={{ "aria-label": "Anotación" }}
							helperText="Enter guarda; Shift + Enter agrega un renglón."
							sx={{ "& .MuiInputBase-root": { bgcolor: "background.paper", fontSize: "0.875rem" } }}
						/>
						<Stack direction="row" spacing={1} alignItems="center" sx={{ flexShrink: 0, flexWrap: "wrap", minHeight: 37 }} useFlexGap>
							{tipos.map((t) => (
								<TipoBoton
									key={t._id}
									tipo={t}
									activo={tipoNuevo === t._id}
									size={28}
									disabled={guardando}
									onClick={() => setTipoNuevo((cur) => (cur === t._id ? null : (t._id as string)))}
								/>
							))}
							<Tooltip title="Fecha y hora del movimiento. Cambiala para anotar algo de otro día o un pendiente futuro.">
								<TextField
									type="datetime-local"
									size="small"
									value={fecha}
									onChange={(e) => {
										fechaTocada.current = true;
										setFecha(e.target.value);
									}}
									disabled={guardando}
									inputProps={{ "aria-label": "Fecha y hora" }}
									sx={{ width: 205, "& .MuiInputBase-root": { bgcolor: "background.paper", fontSize: "0.82rem" } }}
								/>
							</Tooltip>
							<Tooltip title="Adjuntar PDF o foto (DNI, CBU, resolución…). Hasta 10 MB cada uno.">
								<span>
									<IconButton
										size="small"
										onClick={() => altaFileRef.current?.click()}
										disabled={guardando}
										aria-label="Adjuntar archivos a la anotación"
										data-testid="seguimiento-adjuntar"
										sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 1, width: 37, height: 37 }}
									>
										<Paperclip2 size={18} />
									</IconButton>
								</span>
							</Tooltip>
							{data?.canFijar && (
								<Tooltip
									title={
										fijarNueva
											? "La anotación va a quedar fijada arriba de la lista"
											: data.fijadasVisibilidad === "propio"
											? "Fijar esta anotación arriba de la lista (solo para vos)"
											: "Fijar esta anotación arriba de la lista, para todo el equipo"
									}
								>
									<span>
										<IconButton
											size="small"
											onClick={() => setFijarNueva((v) => !v)}
											disabled={guardando}
											aria-label="Fijar la anotación arriba"
											aria-pressed={fijarNueva}
											data-testid="seguimiento-fijar-nueva"
											sx={{
												border: `1px solid ${fijarNueva ? theme.palette.warning.main : theme.palette.divider}`,
												borderRadius: 1,
												width: 37,
												height: 37,
												...(fijarNueva ? { color: "warning.dark", bgcolor: alpha(theme.palette.warning.main, 0.12) } : {}),
											}}
										>
											<Bookmark size={18} variant={fijarNueva ? "Bold" : "Linear"} />
										</IconButton>
									</span>
								</Tooltip>
							)}
							<Tooltip title="Agregarle un vencimiento a esta anotación: se calcula en días hábiles o corridos y va a la agenda">
								<span>
									<Button
										size="small"
										variant={venceOn ? "contained" : "outlined"}
										color={venceOn ? "primary" : "secondary"}
										onClick={abrirVence}
										disabled={guardando}
										startIcon={<CalendarAdd size={16} />}
										aria-pressed={venceOn}
										data-testid="seguimiento-vence"
										sx={{ height: 37, textTransform: "none", ...(venceOn ? {} : { borderColor: theme.palette.divider }) }}
									>
										Vence
									</Button>
								</span>
							</Tooltip>
							<input
								ref={altaFileRef}
								aria-label="Elegir archivos para la anotación"
								type="file"
								hidden
								multiple
								accept={ATTACHMENT_ACCEPT}
								onChange={(e) => {
									const files = elegirArchivos(e.target.files);
									if (files.length) setPendientes((cur) => [...cur, ...files]);
									e.target.value = "";
								}}
							/>
							<Button
								variant="contained"
								size="small"
								onClick={anotar}
								disabled={!texto.trim() || guardando || (venceOn && !venceDia)}
								sx={{ height: 37, px: 2.25 }}
							>
								{guardando ? (pendientes.length ? "Subiendo…" : "Guardando…") : venceOn ? "Anotar con vencimiento" : "Anotar"}
							</Button>
						</Stack>
					</Stack>
					{venceOn && (
						<Box
							data-testid="seguimiento-vence-panel"
							sx={{
								mt: 1.25,
								p: 1.5,
								borderRadius: 1.5,
								border: `1px solid ${alpha(theme.palette.primary.main, 0.35)}`,
								bgcolor: alpha(theme.palette.primary.main, 0.04),
							}}
						>
							<Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap" useFlexGap>
								<ToggleButtonGroup
									size="small"
									exclusive
									value={vModo}
									onChange={(_, v) => v && setVModo(v)}
									sx={{ "& .MuiToggleButton-root": { textTransform: "none", height: 37, px: 1.5 } }}
								>
									<ToggleButton value="calcular">Calcular</ToggleButton>
									<ToggleButton value="fecha">Elegir fecha</ToggleButton>
								</ToggleButtonGroup>
								{vModo === "calcular" ? (
									<>
										<TextField
											label="Días"
											size="small"
											value={vDias}
											onChange={(e) => setVDias(e.target.value.replace(/\D/g, "").slice(0, 3))}
											inputProps={{ inputMode: "numeric", "aria-label": "Días del plazo" }}
											sx={{ width: 80, "& .MuiInputBase-root": { bgcolor: "background.paper" } }}
										/>
										<ToggleButtonGroup
											size="small"
											exclusive
											value={vTipo}
											onChange={(_, v) => v && setVTipo(v)}
											sx={{ "& .MuiToggleButton-root": { textTransform: "none", height: 37, px: 1.5 } }}
										>
											<ToggleButton value="habiles">Hábiles</ToggleButton>
											<ToggleButton value="corridos">Corridos</ToggleButton>
										</ToggleButtonGroup>
										<TextField
											label="Desde la notificación del"
											type="date"
											size="small"
											value={vDesde}
											onChange={(e) => setVDesde(e.target.value)}
											InputLabelProps={{ shrink: true }}
											sx={{ width: 200, "& .MuiInputBase-root": { bgcolor: "background.paper" } }}
										/>
										<FormControlLabel
											sx={{ ml: 0, "& .MuiFormControlLabel-label": { fontSize: "0.8rem" } }}
											control={
												<Checkbox
													size="small"
													checked={vGracia}
													onChange={(e) => setVGracia(e.target.checked)}
													inputProps={{ "data-testid": "seguimiento-vence-gracia" } as React.InputHTMLAttributes<HTMLInputElement>}
												/>
											}
											label="Con plazo de gracia"
										/>
									</>
								) : (
									<TextField
										label="Vence el"
										type="date"
										size="small"
										value={vFecha}
										onChange={(e) => setVFecha(e.target.value)}
										InputLabelProps={{ shrink: true }}
										sx={{ width: 180, "& .MuiInputBase-root": { bgcolor: "background.paper" } }}
									/>
								)}
							</Stack>
							<Typography sx={{ fontSize: "0.8rem", mt: 1 }} data-testid="seguimiento-vence-resultado">
								{vError ? (
									<Box component="span" sx={{ color: "error.main" }}>
										{vError}
									</Box>
								) : venceDia ? (
									<>
										<strong>Vence el {formatDia(venceDia)}</strong>
										{vModo === "calcular" && vResultado && textoGracia(vResultado) ? ` · ${textoGracia(vResultado)}` : ""}
										{vModo === "calcular" && vResultado
											? `${
													vResultado.salteados.length
														? ` · saltea ${vResultado.salteados.length} ${
																vResultado.salteados.length === 1 ? "día inhábil" : "días inhábiles"
														  }`
														: " · sin feriados en el tramo"
											  } · ${vResultado.plantilla ? `calendario ${vResultado.plantilla.nombre}` : "sin plantilla de feriados"}`
											: ""}
										{" · se agrega a la agenda de la carpeta"}
									</>
								) : (
									<Box component="span" sx={{ color: "text.secondary" }}>
										{vModo === "fecha" ? "Elegí la fecha de vencimiento." : "Calculando…"}
									</Box>
								)}
							</Typography>
						</Box>
					)}
					{pendientes.length > 0 && (
						<Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 1 }} data-testid="seguimiento-pendientes">
							{pendientes.map((f, i) => (
								<Chip
									key={`${f.name}-${i}`}
									size="small"
									icon={<Paperclip2 size={14} />}
									label={`${f.name} · ${formatBytes(f.size)}`}
									onDelete={guardando ? undefined : () => setPendientes((cur) => cur.filter((_, j) => j !== i))}
									sx={{ maxWidth: 320, "& .MuiChip-label": { overflow: "hidden", textOverflow: "ellipsis" } }}
								/>
							))}
							<Typography sx={{ fontSize: "0.72rem", color: "text.secondary", alignSelf: "center" }}>
								Se adjuntan al guardar la anotación.
							</Typography>
						</Stack>
					)}
				</Box>
			)}

			{/* Filtros */}
			<Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
				{/* "Todo" limpia fuente y categoría: si solo limpiara la fuente, una categoría marcada seguía filtrando. */}
				<Chip
					label="Todo"
					size="small"
					clickable
					data-testid="seguimiento-fuente-todo"
					onClick={() => {
						setFuentes([]);
						setTipoFiltro("");
						setSoloFijadas(false);
					}}
					sx={chipSx(fuentes.length === 0 && !tipoFiltro && !soloFijadas)}
				/>
				{(Object.keys(FUENTE_LABEL) as Fuente[]).map((f) => (
					<Chip
						key={f}
						size="small"
						clickable
						data-testid={`seguimiento-fuente-${f}`}
						label={`${FUENTE_LABEL[f]}${data ? ` (${data.conteo[f] ?? 0})` : ""}`}
						onClick={() => toggleFuente(f)}
						sx={chipSx(fuentes.includes(f))}
					/>
				))}
				{/* Solo si hay alguna fijada (o el filtro quedó puesto y se desfijó la última). */}
				{((data?.fijadas ?? 0) > 0 || soloFijadas) && (
					<Chip
						size="small"
						clickable
						icon={<Bookmark size={13} variant={soloFijadas ? "Bold" : "Linear"} />}
						data-testid="seguimiento-fijadas"
						label={`Fijadas (${data?.fijadas ?? 0})`}
						onClick={() => setSoloFijadas((v) => !v)}
						sx={{ ...chipSx(soloFijadas), "& .MuiChip-icon": { color: "inherit", ml: 0.75 } }}
					/>
				)}
				{tipos.length > 0 && (
					<>
						<Box sx={{ width: "1px", height: 18, bgcolor: "divider", mx: 0.5 }} />
						<Typography sx={{ fontSize: "0.72rem", color: "text.secondary" }}>Categoría:</Typography>
						{tipos.map((t) => (
							<TipoBoton
								key={t._id}
								tipo={t}
								activo={tipoFiltro === t._id}
								size={24}
								onClick={() => setTipoFiltro((cur) => (cur === t._id ? "" : (t._id as string)))}
							/>
						))}
						<Chip
							label="Sin categoría"
							size="small"
							clickable
							onClick={() => setTipoFiltro((cur) => (cur === "sin" ? "" : "sin"))}
							sx={chipSx(tipoFiltro === "sin")}
						/>
					</>
				)}
			</Stack>

			{/* Plan sin movimientos judiciales: el mismo aviso que Actividad (se ven solo los últimos). */}
			{data?.accesos?.[0] && (
				<Box sx={{ mb: 1.5 }} data-testid="seguimiento-plan">
					<PjnAccessAlert pjnAccess={data.accesos[0]} />
				</Box>
			)}
			{data?.avisos?.map((a) => (
				<Alert key={a} severity="info" sx={{ mb: 1.5, py: 0.25 }}>
					{a}
				</Alert>
			))}
			{error && (
				<Alert severity="error" sx={{ mb: 1.5 }}>
					{error}
				</Alert>
			)}

			{/* Lista */}
			{showLoader ? (
				<Box data-testid="seguimiento-cargando">
					{Array.from({ length: 8 }).map((_, i) => (
						<Box key={i} sx={{ display: "flex", gap: 1.25, px: 1.25, py: 1, borderBottom: `1px solid ${theme.palette.divider}` }}>
							<Skeleton variant="text" width={80} height={20} />
							<Skeleton variant="rounded" width={22} height={22} />
							<Skeleton variant="text" width={`${55 + ((i * 13) % 35)}%`} height={20} />
						</Box>
					))}
				</Box>
			) : total === 0 && !loading ? (
				<TabEmptyState
					testId="seguimiento-vacio"
					icon={hayFiltros ? <SearchNormal1 size={28} variant="Bulk" /> : <NoteText size={28} variant="Bulk" />}
					title={hayFiltros ? "Sin resultados" : "Todavía no hay movimientos"}
					subtitle={
						hayFiltros
							? "Ningún registro coincide con la búsqueda o los filtros."
							: "Acá vas a ver juntos lo que anote el estudio, los movimientos del expediente y las cédulas."
					}
				/>
			) : (
				<Box sx={{ border: `1px solid ${theme.palette.divider}`, borderBottom: "none", borderRadius: 1, overflow: "hidden" }}>
					{(data?.items || []).map(renderItem)}
					{/* Al final de la lista, filas borrosas por los movimientos que el plan no muestra (como en Actividad). */}
					{bloqueados > 0 &&
						page >= (data?.pagination.pages || 1) &&
						Array.from({ length: Math.min(3, bloqueados) }).map((_, i) => (
							<Box
								key={`bloqueado-${i}`}
								data-testid="seguimiento-bloqueado"
								aria-hidden
								sx={{
									display: "flex",
									gap: 1.25,
									px: 1.25,
									py: 0.9,
									borderBottom: `1px solid ${theme.palette.divider}`,
									borderLeft: "3px solid transparent",
									filter: "blur(3px)",
									userSelect: "none",
									pointerEvents: "none",
									color: "text.disabled",
								}}
							>
								<Typography sx={{ width: 86, flexShrink: 0, fontSize: "0.78rem", fontWeight: 600 }}>00/00/0000</Typography>
								<Box sx={{ width: 24, flexShrink: 0 }} />
								<Box sx={{ flex: 1 }}>
									<Typography sx={{ fontSize: "0.86rem" }}>
										{["Providencia simple - Téngase presente", "Notificación electrónica", "Pase a despacho"][i]}
									</Typography>
									<Typography sx={{ fontSize: "0.72rem" }}>Movimiento · PJN</Typography>
								</Box>
							</Box>
						))}
				</Box>
			)}

			{/* Paginación: la misma que Actividad → Movimientos */}
			{data && total > 0 && (
				<Box
					sx={{
						display: "flex",
						justifyContent: "space-between",
						alignItems: "center",
						flexWrap: "wrap",
						gap: 1,
						mt: 1.5,
						pt: 1,
						borderTop: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.16 : 0.1)}`,
					}}
					data-testid="seguimiento-paginacion"
				>
					<TablePagination
						rowsPerPageOptions={PAGE_SIZES}
						component="div"
						count={total}
						rowsPerPage={pageSize}
						page={Math.min(page - 1, Math.max(0, data.pagination.pages - 1))}
						onPageChange={(_e, p) => setPage(p + 1)}
						onRowsPerPageChange={(e) => {
							const n = parseInt(e.target.value, 10);
							setPageSize(n);
							try {
								localStorage.setItem(PAGE_SIZE_KEY, String(n));
							} catch {
								/* sin almacenamiento local: no se recuerda */
							}
						}}
						labelRowsPerPage="Filas por página"
						labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
						sx={{
							"& .MuiTablePagination-toolbar": { paddingLeft: 0, minHeight: 44 },
							"& .MuiTablePagination-actions": { display: "none" },
							"& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows": {
								fontSize: "0.74rem",
								fontWeight: 500,
								letterSpacing: "-0.005em",
								color: "text.secondary",
								fontVariantNumeric: "tabular-nums",
							},
							"& .MuiTablePagination-select": {
								fontSize: "0.78rem",
								fontWeight: 600,
								color: BRAND_BLUE,
								fontVariantNumeric: "tabular-nums",
								borderRadius: 0.875,
							},
						}}
					/>
					{data.pagination.pages > 1 && (
						<PaginationWithJump
							page={page - 1}
							totalPages={data.pagination.pages}
							onPageChange={(p) => setPage(p + 1)}
							disabled={loading}
						/>
					)}
				</Box>
			)}

			{/* Menú de tipos: se abre desde la letra de la fila */}
			<Menu anchorEl={tipoMenu?.anchor} open={!!tipoMenu} onClose={() => setTipoMenu(null)}>
				{tipos.map((t) => (
					<MenuItem
						key={t._id}
						dense
						selected={tipoMenu?.item.tipoId === t._id}
						onClick={() => {
							if (tipoMenu) cambiarTipo(tipoMenu.item, t._id as string);
							setTipoMenu(null);
						}}
					>
						<Box sx={{ mr: 1, display: "inline-flex" }}>
							<TipoBoton tipo={t} activo size={20} />
						</Box>
						{t.nombre}
					</MenuItem>
				))}
				{tipoMenu?.item.tipoId && (
					<MenuItem
						dense
						onClick={() => {
							if (tipoMenu) modificar(tipoMenu.item, { tipoId: null });
							setTipoMenu(null);
						}}
						sx={{ borderTop: `1px solid ${theme.palette.divider}`, mt: 0.5, color: "text.secondary" }}
					>
						Sin categoría
					</MenuItem>
				)}
			</Menu>

			{/* Menú de la anotación */}
			<Menu anchorEl={accionesMenu?.anchor} open={!!accionesMenu} onClose={() => setAccionesMenu(null)}>
				{data?.canEditar && (
					<MenuItem
						dense
						onClick={() => {
							if (accionesMenu) empezarEdicion(accionesMenu.item);
							setAccionesMenu(null);
						}}
					>
						<Edit2 size={15} style={{ marginRight: 8 }} />
						Modificar
					</MenuItem>
				)}
				{(accionesMenu?.item.fijada ? data?.canDesfijar : data?.canFijar) && (
					<MenuItem
						dense
						data-testid="seguimiento-fijar"
						onClick={() => {
							if (accionesMenu) fijarFila(accionesMenu.item);
							setAccionesMenu(null);
						}}
					>
						<Bookmark size={15} variant={accionesMenu?.item.fijada ? "Bold" : "Linear"} style={{ marginRight: 8 }} />
						{accionesMenu?.item.fijada ? "Quitar de fijadas" : "Fijar arriba"}
					</MenuItem>
				)}
				{data?.canEditar && (
					<MenuItem
						dense
						onClick={() => {
							if (accionesMenu) {
								setAdjuntarA(accionesMenu.item);
								filaFileRef.current?.click();
							}
							setAccionesMenu(null);
						}}
					>
						<Paperclip2 size={15} style={{ marginRight: 8 }} />
						Adjuntar archivo
					</MenuItem>
				)}
				{data?.canEliminar && (
					<MenuItem
						dense
						onClick={() => {
							if (accionesMenu) {
								setBorrarVencimientos(true);
								setBorrar(accionesMenu.item);
							}
							setAccionesMenu(null);
						}}
						sx={{ color: "error.main" }}
					>
						<Trash size={15} style={{ marginRight: 8 }} />
						Eliminar
					</MenuItem>
				)}
			</Menu>

			<PDFViewer open={!!pdf} onClose={() => setPdf(null)} url={pdf?.url || ""} title={pdf?.title || "Documento"} />

			<input
				ref={filaFileRef}
				aria-label="Elegir archivos para adjuntar"
				type="file"
				hidden
				multiple
				accept={ATTACHMENT_ACCEPT}
				onChange={(e) => {
					const destino = adjuntarA;
					const files = e.target.files;
					setAdjuntarA(null);
					if (destino) adjuntarAFila(destino, files).finally(() => (e.target.value = ""));
					else e.target.value = "";
				}}
			/>
			<AttachmentViewer
				attachment={verAdjunto}
				onClose={() => setVerAdjunto(null)}
				onDownload={verAdjunto ? () => descargarAdjunto(verAdjunto.id) : undefined}
			/>
			<Dialog open={!!borrarAdjunto} onClose={() => setBorrarAdjunto(null)} maxWidth="xs" fullWidth>
				<DialogTitle>¿Quitar este archivo?</DialogTitle>
				<DialogContent>
					<Typography sx={{ fontSize: "0.86rem", color: "text.secondary" }}>
						«{borrarAdjunto?.adjunto.fileName}» se borra de la anotación y de Documentación. No se puede deshacer.
					</Typography>
				</DialogContent>
				<DialogActions sx={{ px: 3, pb: 2 }}>
					<Button onClick={() => setBorrarAdjunto(null)} color="secondary">
						Cancelar
					</Button>
					<Button onClick={confirmarBorrarAdjunto} color="error" variant="contained" startIcon={<Trash size={16} />}>
						Quitar
					</Button>
				</DialogActions>
			</Dialog>

			<EtiquetasYTiposDialog
				open={configOpen}
				onClose={() => setConfigOpen(false)}
				onSaved={({ tipos: nuevos }) => {
					setData((d) => (d ? { ...d, tipos: nuevos as Tipo[] } : d));
					if (tipoNuevo && !nuevos.some((t) => t._id === tipoNuevo)) setTipoNuevo(null);
					if (tipoFiltro && tipoFiltro !== "sin" && !nuevos.some((t) => t._id === tipoFiltro)) setTipoFiltro("");
					refrescar();
				}}
			/>

			<Dialog open={!!borrar} onClose={() => setBorrar(null)} maxWidth="xs" fullWidth>
				<DialogTitle>¿Eliminar esta anotación?</DialogTitle>
				<DialogContent>
					<Typography sx={{ fontSize: "0.86rem", color: "text.secondary", whiteSpace: "pre-wrap" }}>{borrar?.texto}</Typography>
					{borrar?.vencimientos?.length ? (
						<FormControlLabel
							sx={{ mt: 1.5 }}
							control={<Checkbox checked={borrarVencimientos} onChange={(e) => setBorrarVencimientos(e.target.checked)} />}
							label={
								borrar.vencimientos.length === 1
									? `Borrar también su vencimiento del ${formatDia(diaDe(borrar.vencimientos[0].fecha), { conDia: false })}`
									: `Borrar también sus ${borrar.vencimientos.length} vencimientos`
							}
						/>
					) : null}
				</DialogContent>
				<DialogActions sx={{ px: 3, pb: 2 }}>
					<Button onClick={() => setBorrar(null)} color="secondary">
						Cancelar
					</Button>
					<Button onClick={confirmarBorrado} color="error" variant="contained" startIcon={<TickCircle size={16} />}>
						Eliminar
					</Button>
				</DialogActions>
			</Dialog>

			<CalculadoraPlazoDialog
				open={!!vencDesde}
				onClose={() => setVencDesde(null)}
				folderId={folderId}
				folderName={folderName}
				inicial={
					vencDesde
						? {
								fecha: diaDe(vencDesde.fecha),
								descripcion: vencDesde.texto.length > 120 ? `${vencDesde.texto.slice(0, 117)}…` : vencDesde.texto,
								origen: `${
									vencDesde.fuente === "anotacion" ? "la anotación" : vencDesde.fuente === "cedula" ? "la cédula" : "el movimiento"
								} del ${fechaHora(vencDesde.fecha).fecha} · ${
									vencDesde.texto.length > 80 ? `${vencDesde.texto.slice(0, 77)}…` : vencDesde.texto
								}`,
						  }
						: undefined
				}
				vinculo={vencDesde ? vinculoDe(vencDesde) || undefined : undefined}
				onSaved={refrescar}
			/>
		</Box>
	);
};

export default SeguimientoTab;
