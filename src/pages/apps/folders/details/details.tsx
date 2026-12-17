import React, { useState, useEffect, useMemo, useCallback, useRef, ReactNode, SyntheticEvent } from "react";
import { useParams, useNavigate } from "react-router";
import { useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import {
	Skeleton,
	Box,
	Tab,
	Tabs,
	Typography,
	useTheme,
	alpha,
	ToggleButton,
	ToggleButtonGroup,
	Tooltip,
	Button,
	useMediaQuery,
	Menu,
	MenuItem,
	ListItemIcon,
	ListItemText,
} from "@mui/material";
import {
	ExportSquare,
	InfoCircle,
	Activity,
	Briefcase,
	Category,
	TableDocument,
	DocumentText,
	FolderCross,
	ArrowLeft,
	Clock,
	TaskSquare,
	Warning2,
	Link21,
	MessageText1,
	DocumentDownload,
	Star1,
	FolderConnection,
	More,
} from "iconsax-react";
import MainCard from "components/MainCard";
import { useBreadcrumb } from "contexts/BreadcrumbContext";
import useSubscription from "hooks/useSubscription";
import { useScbaCredentialError } from "hooks/useScbaCredentialError";
import { usePjnCredentialError } from "hooks/usePjnCredentialError";
import { LimitErrorModal } from "sections/auth/LimitErrorModal";
import { formatFolderName } from "utils/formatFolderName";
import { isMevCredLoginFailure } from "utils/mevCredential";
import { BRAND_BLUE, STALE_AMBER } from "themes/dashboardTokens";
import { getPjnBindingState, PJN_PROFILE_PATH, formatPjnAccessCutoff, pjnCredErrorAffects } from "utils/pjnBindingState";
import { getScbaBindingState, SCBA_BINDING_LABEL, SCBA_BINDING_COPY, SCBA_PROFILE_PATH } from "utils/scbaBindingState";

// Components
import { FolderSourceBadge } from "../FolderSourceBadge";
import FolderDataCompact from "./components/FolderDataCompact";
import FolderPreJudDataCompact from "./components/FolderPreJudDataCompact";
import FolderJudDataCompact from "./components/FolderJudDataCompact";
import FolderDataImproved from "./components/FolderDataImproved";
import FolderPreJudDataImproved from "./components/FolderPreJudDataImproved";
import FolderJudDataImproved from "./components/FolderJudDataImproved";
import ActivityTables from "./components/ActivityTables";
import PjnCredErrorBanner from "sections/apps/folders/PjnCredErrorBanner";
import { UnificarSugerencia, useUnificarCarpetas } from "sections/apps/folders/UnificarCarpetas";
import ExpedientesRelacionadosTab from "./components/ExpedientesRelacionadosTab";
import FolderChatTab from "./components/FolderChatTab";
import { openExpedienteExport } from "utils/expedienteExportTracker";
import { useExpedienteChatAccess } from "hooks/useExpedienteChatAccess";
import { marcarFolderVisto } from "store/reducers/folder";
import HistorialTab from "./components/HistorialTab";
import SeguimientoTab from "./components/SeguimientoTab";
import { AnsesExpedientes, AnsesResumen, AnsesVincular } from "./components/MiAnses";
import { AnsesCarpeta, AnsesManualDatos, AnsesPack, ansesEnEspera, getAnsesCarpeta, getAnsesManual } from "api/anses";
import { AnsesManual } from "./components/AnsesManual";
import LinkToJudicialPower from "sections/apps/folders/LinkToJudicialPower";
import UnlinkFolderDialog from "sections/apps/folders/UnlinkFolderDialog";
import LinkToPJIol, { PortalIol } from "sections/apps/folders/LinkToPJIol";
import LinkToPJBuenosAires from "sections/apps/folders/LinkToPJBuenosAires";
import LinkToPJCaba from "sections/apps/folders/LinkToPJCaba";
import NavigationControls from "./components/NavigationControls";
import { TAB_PARAM_BY_INDEX, tabIndexFromParam } from "./tabParams";
import InfoTabsVertical from "./components/InfoTabsVertical";
import FolderTeamPanel from "sections/apps/folders/FolderTeamPanel";

// Actions
import { dispatch } from "store";
import { getFolderById, unarchiveFolders, updateFolderSeguimiento } from "store/reducers/folder";
import { openSnackbar } from "store/reducers/snackbar";
import { useTeam } from "contexts/TeamContext";
import { filterContactsByFolder, getContactsByUserId } from "store/reducers/contacts";
import GestionTabImproved from "./alternatives/GestionTabImproved";
import FolderRecursosTab from "./components/FolderRecursosTab";
import PendingVerificationView, { VerificationGate } from "sections/apps/folders/PendingVerificationView";
import ArchivedFolderView from "sections/apps/folders/ArchivedFolderView";
import { trackActivity } from "utils/productAnalytics";
import { showUnarchiveLimitSnackbar } from "utils/unarchiveLimitSnackbar";

// Botón del encabezado sin texto (celular): cuadrado de 32 px con el ícono centrado.
const MOBILE_ICON_ONLY_SX = { minWidth: 32, width: 32, px: 0, "& .MuiButton-startIcon": { m: 0 } } as const;

interface StateType {
	folder: {
		folder: any;
		folders?: any[];
		isLoader: boolean;
	};
	contacts: {
		contacts: any[];
		selectedContacts: any[];
		isLoader: boolean;
	};
	auth: {
		user: {
			_id: string;
		};
	};
}

// ==============================|| TAB PANEL ||============================== //

interface TabPanelProps {
	children?: ReactNode;
	index: number;
	value: number;
}

function TabPanel(props: TabPanelProps) {
	const { children, value, index, ...other } = props;

	return (
		<div role="tabpanel" hidden={value !== index} id={`folder-tabpanel-${index}`} aria-labelledby={`folder-tab-${index}`} {...other}>
			{value === index && <Box sx={{ pt: 2, px: 2, pb: 2 }}>{children}</Box>}
		</div>
	);
}

// Whitelist de jurisdicciones que tienen worker de sincronización.
// "Nacional" → PJN, "Buenos Aires" → SCBA/MEV, "CABA" → EJE.
// Estos labels matchean los que aparecen en folderJuris.label (data/folder.json
// para folders manuales, y los que setean los controllers de link-causa cuando
// se asocia con un worker automático).
const SYNCABLE_JURISDICCION_LABELS = ["Nacional", "Buenos Aires", "CABA", "Salta", "Catamarca", "Mendoza"];

function a11yProps(index: number) {
	return {
		id: `folder-tab-${index}`,
		"aria-controls": `folder-tabpanel-${index}`,
	};
}

// Sistemas cuyo vínculo es por número de expediente (portal público): se pueden
// re-vincular desde la propia carpeta. PJN, MEV y SCBA van por credenciales y se
// gestionan desde Integraciones.
// Sistemas cuyo vínculo es POR CARPETA (número de expediente): desvincular y volver
// a vincular es seguro desde la carpeta. MEV entra desde 2026-09-05 (la credencial
// de cuenta cubre todas las causas; el modal la pide si falta). PJN/SCBA no: se
// administran por credencial desde Perfil.
const RELINKABLE_SOURCES = ["eje", "mev", "pjsalta", "pjcatamarca", "pjmendoza"];

const Details = () => {
	const { id } = useParams<{ id: string }>();
	const theme = useTheme();
	const navigate = useNavigate();
	const [viewMode, setViewMode] = useState<"compact" | "detailed">("compact");
	const isDetailedView = viewMode === "detailed";
	const [openLinkJudicial, setOpenLinkJudicial] = useState(false);
	const [openUnlink, setOpenUnlink] = useState(false);
	const [iolPortal, setIolPortal] = useState<PortalIol | null>(null);
	const [openLinkPJBA, setOpenLinkPJBA] = useState(false);
	const [openLinkPJCaba, setOpenLinkPJCaba] = useState(false);
	const [limitErrorOpen, setLimitErrorOpen] = useState(false);
	const [limitErrorInfo, setLimitErrorInfo] = useState<any>(null);
	// Pestaña inicial leída de la URL en el primer render: si arrancaba en 0 y el efecto de
	// ?tab= la corregía después, se veía Información General un instante antes de saltar a
	// Actividad (ej. al entrar desde la carátula del listado). Chat IA se resuelve después
	// (requiere chequear acceso), así que acá cuenta como no permitido.
	const initialTabFromUrl = () => {
		const params = new URLSearchParams(window.location.search);
		if (params.get("movement")) return 1;
		return tabIndexFromParam(params.get("tab"), false) ?? 0;
	};
	const [tabValue, setTabValue] = useState(initialTabFromUrl);
	// Chat con IA sobre el expediente (feature expediente_chat): la pestaña solo
	// existe para carpetas PJN de usuarios con acceso.
	const chatAccess = useExpedienteChatAccess();
	// Mi ANSES (solo si la carpeta tiene una Clave de la Seguridad Social asociada): los expedientes administrativos
	// van en «Expedientes relacionados» y el resumen, dentro de «Etapa previa» de Información General.
	const [ansesData, setAnsesData] = useState<AnsesCarpeta | null>(null);
	// Pack Previsional del dueño de la carpeta: con el pack se puede vincular la clave desde «Etapa previa».
	const [ansesPack, setAnsesPack] = useState<AnsesPack | null>(null);
	useEffect(() => {
		let vigente = true;
		setAnsesData(null);
		setAnsesPack(null);
		if (!id) return;
		getAnsesCarpeta(id)
			.then((r) => {
				if (!vigente) return;
				setAnsesData(r.data);
				setAnsesPack(r.pack);
			})
			.catch(() => vigente && setAnsesData(null));
		return () => {
			vigente = false;
		};
	}, [id]);
	// Mientras Mi ANSES se está leyendo (clave recién vinculada o lectura completa pedida) la carpeta se vuelve a
	// consultar sola cada 10 segundos, hasta 20 minutos: los datos aparecen sin recargar la página.
	// ANSES cargado a mano (cualquier plan): expedientes y beneficios que el estudio registra sin seguimiento automático.
	const [ansesManual, setAnsesManual] = useState<AnsesManualDatos>({ expedientes: [], beneficios: [] });
	const cargarAnsesManual = useCallback(() => {
		if (!id) return;
		getAnsesManual(id)
			.then(setAnsesManual)
			.catch(() => undefined);
	}, [id]);
	useEffect(() => {
		setAnsesManual({ expedientes: [], beneficios: [] });
		cargarAnsesManual();
	}, [cargarAnsesManual]);
	const ansesEsperando = ansesEnEspera(ansesData);
	const conAnsesManual = ansesManual.expedientes.length + ansesManual.beneficios.length > 0;
	// Con solo los datos del caso, «ANSES carga manual» también se muestra en Etapa previa.
	const conDatosManuales = conAnsesManual || Boolean(ansesManual.caso);
	useEffect(() => {
		if (!id || !ansesEsperando) return;
		let vigente = true;
		const hasta = Date.now() + 20 * 60 * 1000;
		const timer: ReturnType<typeof setInterval> = setInterval(() => {
			if (Date.now() > hasta) {
				clearInterval(timer);
				return;
			}
			getAnsesCarpeta(id)
				.then((r) => {
					if (!vigente || !r.data) return;
					setAnsesData(r.data);
					setAnsesPack(r.pack);
				})
				.catch(() => undefined);
		}, 10000);
		return () => {
			vigente = false;
			clearInterval(timer);
		};
	}, [id, ansesEsperando]);
	// Al volver a la pestaña del navegador (o a la ventana) se vuelve a consultar en el momento: en segundo plano el
	// navegador frena los temporizadores, y sin esto la carpeta podía mostrar un estado viejo hasta el próximo ciclo.
	// Vale también fuera de la espera: una lectura semanal pudo haber empezado o terminado mientras tanto.
	const hayAnses = !!ansesData;
	useEffect(() => {
		if (!id || !hayAnses) return;
		let vigente = true;
		let ultima = Date.now();
		const refrescar = () => {
			if (document.visibilityState !== "visible" || Date.now() - ultima < 5000) return;
			ultima = Date.now();
			getAnsesCarpeta(id)
				.then((r) => {
					if (!vigente || !r.data) return;
					setAnsesData(r.data);
					setAnsesPack(r.pack);
				})
				.catch(() => undefined);
		};
		document.addEventListener("visibilitychange", refrescar);
		window.addEventListener("focus", refrescar);
		return () => {
			vigente = false;
			document.removeEventListener("visibilitychange", refrescar);
			window.removeEventListener("focus", refrescar);
		};
	}, [id, hayAnses]);
	// Abrir la carpeta la da por vista: resetea el "N sin ver" del listado y la marca «Visto».
	// Antes solo lo hacía la pestaña Actividad, y desde la lista se entra por Información General
	// (pedido de Silvia, 10/12/2026). Se repite al entrar a Actividad por si llegó algo con la carpeta abierta.
	const enActividad = tabValue === 1;
	useEffect(() => {
		if (id) dispatch(marcarFolderVisto(id));
	}, [id, enActividad]);
	const [folderNotFound, setFolderNotFound] = useState(false);
	const [searchParams, setSearchParams] = useSearchParams();
	// const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false); // Removed: Using icon tabs instead
	const { setCustomLabel, clearCustomLabel, setCustomSuffix } = useBreadcrumb();

	// Media queries for responsive design
	const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
	const isTablet = useMediaQuery(theme.breakpoints.down("md"));

	// Usar el hook de suscripción para verificar características
	const { canVinculateFolders } = useSubscription();

	// Optimized selectors with specific state slices
	const folder = useSelector((state: StateType) => state.folder.folder);
	// Sistema del que se desvincula, para el copy del diálogo.
	const origenVinculo = folder?.eje
		? "EJE"
		: folder?.mev
		? "MEV"
		: folder?.pjsalta
		? "PJ Salta"
		: folder?.pjcatamarca
		? "PJ Catamarca"
		: folder?.pjmendoza
		? "PJ Mendoza"
		: "el portal judicial";
	const isLoader = useSelector((state: StateType) => state.folder.isLoader);
	const contacts = useSelector((state: StateType) => state.contacts.contacts);
	const userId = useSelector((state: StateType) => state.auth.user?._id);

	// Desarchivar desde el banner de carpeta archivada
	const { getRequestHeaders, isTeamMode, canUpdate } = useTeam();
	// Rol de solo lectura en el equipo: se ve todo, sin acciones (el hub las rechaza igual).
	const soloLectura = isTeamMode && !canUpdate;

	// Seguimiento de expediente importante (6/11/2026).
	const handleToggleSeguimiento = useCallback(async () => {
		if (!id || !folder) return;
		const activo = !folder.seguimiento?.activo;
		const r = await dispatch(updateFolderSeguimiento(id, activo, undefined, getRequestHeaders()));
		dispatch(
			openSnackbar({
				open: true,
				message: r.success
					? activo
						? "Carpeta marcada para seguimiento"
						: "Carpeta quitada del seguimiento"
					: r.message || "No se pudo cambiar el seguimiento",
				variant: "alert",
				alert: { color: r.success ? "success" : "error" },
				close: true,
			}),
		);
	}, [id, folder, getRequestHeaders]);
	// Unificar una carpeta manual con una vinculada a un portal (se inicia desde cualquiera de las dos; solo titular
	// y administradores, lo decide el servidor). Queda la vinculada: al terminar se carga esa, con recarga completa
	// porque tareas, eventos, contactos y cálculos cambiaron todos juntos.
	const unificar = useUnificarCarpetas(id, !!folder && String(folder._id) === id && !folder.archived, (quedaId) => {
		setTimeout(() => {
			if (quedaId === id) window.location.reload();
			else window.location.assign(`/apps/folders/details/${quedaId}`);
		}, 1500);
	});
	const [accionesAnchor, setAccionesAnchor] = useState<null | HTMLElement>(null);
	const [unarchiving, setUnarchiving] = useState(false);
	const handleUnarchiveFromBanner = useCallback(async () => {
		if (!userId || !id || unarchiving) return;
		try {
			setUnarchiving(true);
			const result = await dispatch(unarchiveFolders(userId, [id], { headers: getRequestHeaders() }));
			if (result.success) {
				await dispatch(getFolderById(id, true));
				dispatch(
					openSnackbar({
						open: true,
						message: "Carpeta desarchivada correctamente",
						variant: "alert",
						alert: { color: "success" },
						close: true,
					}),
				);
			} else if (result.limitReached) {
				showUnarchiveLimitSnackbar({ active: result.active, planLimit: result.planLimit, navigate });
			} else {
				dispatch(
					openSnackbar({
						open: true,
						message: result.message || "Error al desarchivar la carpeta",
						variant: "alert",
						alert: { color: "error" },
						close: true,
					}),
				);
			}
		} catch (error) {
			dispatch(
				openSnackbar({
					open: true,
					message: "Error al desarchivar la carpeta",
					variant: "alert",
					alert: { color: "error" },
					close: true,
				}),
			);
		} finally {
			setUnarchiving(false);
		}
	}, [userId, id, unarchiving, getRequestHeaders, navigate]);

	// Memoized data fetching function
	const fetchData = useCallback(async () => {
		if (!id || id === "undefined") return;

		try {
			// Ejecutar las promesas en paralelo pero sin mezclar tipos
			const folderPromise = dispatch(getFolderById(id));
			const contactsPromise = userId ? dispatch(getContactsByUserId(userId)) : Promise.resolve();

			const [folderResult] = await Promise.all([folderPromise, contactsPromise]);

			// Check if folder was not found
			if (!folderResult.success) {
				setFolderNotFound(true);
			}
		} catch (error) {
			setFolderNotFound(true);
		}
	}, [id, userId]);

	// Data fetch when id changes
	useEffect(() => {
		// Reset folder not found state when id changes
		setFolderNotFound(false);
		fetchData();
		// Reset tab when changing folders: a la de la URL (el efecto de ?tab= lo completa
		// después para Chat IA), no a 0, para no mostrar Información General de paso.
		setTabValue(initialTabFromUrl());
	}, [id, fetchData]);

	// Deep-link a un movimiento (?movement=<id>, ej. desde la vista pública /m/:token):
	// abrir la pestaña Actividad para que ActivityTables monte y resalte el movimiento.
	// Va después del reset de arriba: en mount el reset pone 0 y esto lo lleva a 1.
	// ?tab=<pestaña> (ver tabParams.ts): la pestaña activa vive en la URL, así las
	// flechas anterior/siguiente la conservan al pasar de causa (pedido de Silvia,
	// 11/11/2026) y el aviso "Tu primera causa ya tiene N movimientos" abre Actividad.
	// `id` en las deps: al pasar de causa con el mismo ?tab= el objeto searchParams
	// no cambia, y sin esto el reset de arriba dejaría Información General.
	// Chat espera a que el acceso esté resuelto: sin acceso la pestaña no existe.
	useEffect(() => {
		if (searchParams.get("movement")) {
			setTabValue(1);
			return;
		}
		const index = tabIndexFromParam(searchParams.get("tab"), chatAccess.allowed);
		if (index !== null) setTabValue(index);
	}, [id, searchParams, chatAccess.allowed]);

	// Handle folder not found - redirect after showing message
	useEffect(() => {
		if (folderNotFound) {
			const timer = setTimeout(() => {
				navigate("/apps/folders/list");
			}, 3000);

			return () => clearTimeout(timer);
		}
	}, [folderNotFound, navigate]);

	// Contacts filtering with debounce
	useEffect(() => {
		if (!id || id === "undefined" || !contacts?.length) return;

		const timeoutId = setTimeout(() => {
			dispatch(filterContactsByFolder(id));
		}, 300);

		return () => clearTimeout(timeoutId);
	}, [id, contacts]);

	// Carátula en el título grande. Un solo efecto: mientras llega la carpeta deja un espacio (mantiene el alto) y con la
	// carpeta cargada pone el nombre. Antes eran dos efectos y un ref que recordaba el último nombre puesto: si el
	// primero volvía a correr (otra carpeta con la misma carátula, o una recarga en caliente) reponía el espacio y
	// el segundo no reescribía el nombre, y el título quedaba solo con el número de expediente.
	useEffect(() => {
		if (!id) return;
		const path = `apps/folders/details/${id}`;
		const propia = folder?._id === id;
		setCustomLabel(path, propia && folder?.folderName ? formatFolderName(folder.folderName) : "\u00A0");
	}, [id, folder?._id, folder?.folderName, setCustomLabel]);
	useEffect(() => {
		if (!id) return;
		return () => clearCustomLabel(`apps/folders/details/${id}`);
	}, [id, clearCustomLabel]);

	// Número de expediente al lado de la carátula en el título grande: dos carátulas
	// pueden ser idénticas (ej. reajuste de jubilación y de pensión del mismo actor).
	// Mismo criterio que la columna "Expediente" del listado (CUIJ en IOL/EJE, número en el resto).
	const expedienteTitulo = folder?.judFolder?.cuij || folder?.judFolder?.numberJudFolder || null;
	useEffect(() => {
		if (!id) return;
		const path = `apps/folders/details/${id}`;
		setCustomSuffix(path, isLoader ? null : expedienteTitulo);
		return () => setCustomSuffix(path, null);
	}, [id, isLoader, expedienteTitulo, setCustomSuffix]);

	const handleOpenLinkJudicial = useCallback(() => {
		// Verificar si el usuario tiene acceso a la característica de vincular carpetas
		const { canAccess, featureInfo } = canVinculateFolders();
		console.log(canAccess, featureInfo);
		if (canAccess) {
			// Si tiene acceso, mostrar el modal de vinculación
			setOpenLinkJudicial(true);
		} else {
			// Si no tiene acceso, mostrar el modal de error de límite
			setLimitErrorInfo(featureInfo);
			setLimitErrorOpen(true);
		}
	}, [canVinculateFolders]);

	const handleCloseLinkJudicial = useCallback(() => {
		setOpenLinkJudicial(false);
	}, []);

	const handleOpenLinkPJBA = useCallback(() => {
		// Verificar si el usuario tiene acceso a la característica de vincular carpetas
		const { canAccess, featureInfo } = canVinculateFolders();

		if (canAccess) {
			// Si tiene acceso, mostrar el modal de vinculación de Buenos Aires
			setOpenLinkPJBA(true);
		} else {
			// Si no tiene acceso, mostrar el modal de error de límite
			setLimitErrorInfo(featureInfo);
			setLimitErrorOpen(true);
		}
	}, []);

	const handleCloseLinkPJBA = useCallback(() => {
		setOpenLinkPJBA(false);
	}, []);

	const handleOpenLinkPJCaba = useCallback(() => {
		const { canAccess, featureInfo } = canVinculateFolders();

		if (canAccess) {
			setOpenLinkPJCaba(true);
		} else {
			setLimitErrorInfo(featureInfo);
			setLimitErrorOpen(true);
		}
	}, []);

	const handleCloseLinkPJCaba = useCallback(() => {
		setOpenLinkPJCaba(false);
	}, []);

	const handleCloseLimitErrorModal = useCallback(() => {
		setLimitErrorOpen(false);
	}, []);

	// Cambiar de pestaña la refleja en ?tab= (replace: no ensucia el historial).
	// Quita un deep-link de movimiento pendiente, que si no forzaría Actividad.
	const selectTab = useCallback(
		(newValue: number) => {
			setTabValue(newValue);
			setSearchParams(
				(prev) => {
					const next = new URLSearchParams(prev);
					const param = TAB_PARAM_BY_INDEX[newValue];
					if (param) next.set("tab", param);
					else next.delete("tab");
					next.delete("movement");
					next.delete("action");
					next.delete("open");
					return next;
				},
				{ replace: true },
			);
		},
		[setSearchParams],
	);

	const handleTabChange = useCallback((event: SyntheticEvent, newValue: number) => selectTab(newValue), [selectTab]);

	// Analítica: vista del detalle de carpeta (una vez por carpeta y pestaña; sin ids ni datos).
	const lastDetailViewKey = useRef<string>("");
	useEffect(() => {
		if (!folder?._id || folder._id !== id) return;
		const key = `${folder._id}:${tabValue}`;
		if (lastDetailViewKey.current === key) return;
		lastDetailViewKey.current = key;
		const tabNames = ["general", "actividad", "gestion", "recursos", "historial", "relaciones", "chat", "seguimiento"];
		trackActivity("folder_detail_view", { tab: tabNames[tabValue] ?? String(tabValue) });
	}, [folder?._id, id, tabValue]);

	// Drawer functions removed: Using icon tabs instead

	// Tab items configuration
	// Tab configuration with icons and labels
	interface TabItem {
		value: number;
		label: string;
		icon: React.ReactElement;
		shortLabel: string;
		ariaLabel: string;
		badge?: number;
	}

	// Cantidad de relaciones (del resumen que el listado trae por carpeta) para el badge de la pestaña.
	const relacionesTotal = useSelector((state: StateType) => state.folder.folders?.find((f: any) => f._id === id)?.relaciones?.total || 0);

	const tabItems = useMemo<TabItem[]>(
		() => [
			{
				value: 0,
				label: "Información General",
				icon: <InfoCircle size="20" />,
				shortLabel: "Info",
				ariaLabel: "Información General",
			},
			{
				value: 1,
				label: "Actividad",
				icon: <Activity size="20" />,
				shortLabel: "Actividad",
				ariaLabel: "Actividad",
			},
			{
				value: 2,
				label: "Gestión",
				icon: <Briefcase size="20" />,
				shortLabel: "Gestión",
				ariaLabel: "Gestión",
			},
			{
				value: 3,
				label: "Recursos",
				icon: <DocumentText size="20" />,
				shortLabel: "Recursos",
				ariaLabel: "Recursos",
			},
			// Con value fijo 5 y 6 para no correr los índices (hay deep-links que fuerzan setTabValue(1)).
			...(folder?.pjn || ansesData || conAnsesManual
				? [
						{
							value: 5,
							label: "Expedientes relacionados",
							icon: <Link21 size="20" />,
							shortLabel: "Relac.",
							ariaLabel: "Expedientes relacionados",
							badge: relacionesTotal + (ansesData?.novedades.length || 0) || undefined,
						},
				  ]
				: []),
			...(folder?.pjn && chatAccess.allowed
				? [
						{
							value: 6,
							label: "Chat IA",
							icon: <MessageText1 size="20" />,
							shortLabel: "Chat IA",
							ariaLabel: "Chat con IA sobre el expediente",
						},
				  ]
				: []),
			// Seguimiento es la anteúltima (16/11/2026): anotaciones del estudio + movimientos + cédulas.
			{
				value: 7,
				label: "Seguimiento",
				icon: <TaskSquare size="20" />,
				shortLabel: "Seguim.",
				ariaLabel: "Seguimiento del expediente",
			},
			// Historial siempre es la última pestaña a la derecha (15/11/2026); conserva su value 4.
			{
				value: 4,
				label: "Historial",
				icon: <Clock size="20" />,
				shortLabel: "Historial",
				ariaLabel: "Historial de Cambios",
			},
		],
		[folder?.pjn, relacionesTotal, chatAccess.allowed, ansesData, conAnsesManual],
	);

	// Al pasar con las flechas de una causa PJN en Relaciones/Chat IA a una que no
	// tiene esa pestaña: mostrar Información General en vez de un panel vacío.
	// Solo con la carpeta nueva ya cargada; la URL no se toca (si el acceso al chat
	// se resuelve después, el efecto de ?tab= vuelve a abrirlo).
	useEffect(() => {
		if (!folder?._id || folder._id !== id) return;
		if (!tabItems.some((tab) => tab.value === tabValue)) setTabValue(0);
	}, [folder?._id, id, tabItems, tabValue]);

	// «Expedientes relacionados» puede aparecer después (los datos de ANSES llegan más tarde que la carpeta):
	// si la URL la pedía y el efecto de arriba ya había vuelto a Información General, se abre al aparecer.
	const hayRelaciones = tabItems.some((tab) => tab.value === 5);
	useEffect(() => {
		if (hayRelaciones && tabIndexFromParam(searchParams.get("tab"), chatAccess.allowed) === 5) setTabValue(5);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [hayRelaciones]);

	// Flags de causa removida del listado origen (afectan el styling del chip).
	// Soporta listRemoved + listRemovedSource (nuevo) y pjnNotFound (legacy).
	// El tracking de "Mis Causas" sólo aplica a causas agregadas por los workers
	// de login (source = *-login). Las causas individuales (agregadas vía
	// pjn-workers / mev-workers / manual) no participan del listado y no deben
	// mostrar este aviso aunque el flag esté seteado por error.
	const isMevFromMisCausas = folder?.mev === true && folder?.source === "mev-login";
	// Cred PJN del user en error: misma señal que usa la lista (F14). Es por user, no por folder.
	const pjnCredError = usePjnCredentialError();
	// Estado PJN: predicados y copy compartidos con la lista y la fila expandida (F10).
	const pjnState = getPjnBindingState(folder, { credError: pjnCredError.credErrorScope });
	const isListRemovedMev = isMevFromMisCausas && folder?.listRemoved === true && folder?.listRemovedSource === "mev";

	const isDark = theme.palette.mode === "dark";

	// Estado de la cred SCBA del user: si está en error o expirada, los folders
	// SCBA del user quedan sin sync hasta que actualice. Se muestra en la pill
	// como warning. Predicados y copy compartidos con la lista y la fila (S15).
	const scbaCredError = useScbaCredentialError();
	const scbaState = getScbaBindingState(folder, { credError: scbaCredError.hasError });

	// Unified binding pill — replaces rainbow PJN/MEV/SCBA boxes with brand pattern.
	// Includes optional verification dot indicator at bottom-right (válida/inválida/pendiente).
	const renderJudicialLink = useMemo(() => {
		if (isLoader) {
			return <Skeleton variant="rectangular" width={180} height={36} sx={{ borderRadius: 1 }} />;
		}

		// Carpetas vinculadas a un portal: mismo badge que el listado (logo + tilde/alerta/error) con la
		// etiqueta corta cuando algo requiere atención. EJE, MEV y los portales IOL se desvinculan desde acá.
		const hasSource = !!(
			folder?.pjn ||
			folder?.mev ||
			folder?.scba ||
			folder?.eje ||
			folder?.pjsalta ||
			folder?.pjcatamarca ||
			folder?.pjmendoza
		);
		if (hasSource) {
			const unlinkable = !!(folder?.mev || folder?.eje || folder?.pjsalta || folder?.pjcatamarca || folder?.pjmendoza);
			return (
				<FolderSourceBadge
					folder={folder}
					pjnCredErrorActive={pjnCredError.credErrorScope}
					scbaCredErrorActive={!!scbaCredError.hasError}
					showLabel
					onActivate={unlinkable ? () => setOpenUnlink(true) : undefined}
				/>
			);
		}

		type BindingState = {
			label: string;
			accent: string;
			icon: React.ReactNode;
			tooltip?: string;
			onClick?: () => void;
		};

		let state: BindingState;

		if (folder?.previousSyncSource && RELINKABLE_SOURCES.includes(folder.previousSyncSource)) {
			// EJE, MEV y los portales IOL se vinculan por número de expediente, así
			// que re-vincular es seguro (MEV pide la credencial de cuenta si falta).
			state = {
				label: "Desvinculada — volver a vincular",
				accent: STALE_AMBER,
				icon: <Warning2 size={14} variant="Bulk" color={STALE_AMBER} />,
				tooltip: "Esta carpeta conserva todos sus datos pero ya no se sincroniza. Hacé clic para vincularla a un expediente.",
				onClick: handleOpenLinkJudicial,
			};
		} else if (folder?.previousSyncSource) {
			// Folder desvinculado via modo "keep" (PJN/SCBA). Bloqueamos la
			// re-vinculación individual: el matching por fuero+numero+año
			// puede asociar a una causa distinta de la original (sobre todo
			// en PJN colapsado) y los workers de PJN-login/SCBA-login
			// requieren credenciales que se gestionan desde Perfil.
			const sourceLabel = folder.previousSyncSource.toUpperCase();
			state =
				scbaState === "unlinked"
					? {
							// SCBA: copy compartido y click a Integraciones → SCBA (S15).
							label: SCBA_BINDING_LABEL.unlinked,
							accent: STALE_AMBER,
							icon: <Warning2 size={14} variant="Bulk" color={STALE_AMBER} />,
							tooltip: SCBA_BINDING_COPY.unlinked,
							onClick: () => navigate(SCBA_PROFILE_PATH),
					  }
					: {
							label: `Sincronización pausada (era ${sourceLabel})`,
							accent: STALE_AMBER,
							icon: <Warning2 size={14} variant="Bulk" color={STALE_AMBER} />,
							tooltip: `Esta carpeta fue desvinculada de ${sourceLabel}. Conserva el histórico de movimientos pero no recibe actualizaciones. Para reanudar la sincronización, vinculá tu cuenta desde Integraciones.`,
							onClick: () => navigate(PJN_PROFILE_PATH),
					  };
		} else if (folder?.folderJuris?.label && !SYNCABLE_JURISDICCION_LABELS.includes(folder.folderJuris.label)) {
			// Folder manual con jurisdicción fuera de las cubiertas por scrapers.
			// Hoy sincronizamos solo PJN (Nacional), SCBA/MEV (Buenos Aires) y
			// EJE (CABA). Si la jurisdicción del folder es otra (Jujuy, Córdoba,
			// etc.), bloqueamos "Vincular" porque el modal solo ofrece esos 3
			// destinos y elegir cualquiera asociaría la causa a un expediente
			// distinto del original.
			state = {
				label: "Jurisdicción no cubierta",
				accent: STALE_AMBER,
				icon: <Warning2 size={14} variant="Bulk" color={STALE_AMBER} />,
				tooltip: `Hoy solo sincronizamos causas de Nacional (PJN), Buenos Aires (SCBA/MEV), CABA (EJE), Salta, Catamarca y Mendoza. Esta carpeta es de ${folder.folderJuris.label} — solo podés actualizarla manualmente.`,
			};
		} else {
			state = {
				label: "Vincular con Poder Judicial",
				accent: BRAND_BLUE,
				icon: <ExportSquare size={14} variant="Linear" color={BRAND_BLUE} />,
				onClick: handleOpenLinkJudicial,
			};
		}

		return (
			<Box sx={{ position: "relative", display: "inline-flex" }}>
				<Tooltip title={state.tooltip ?? ""} disableHoverListener={!state.tooltip}>
					<Box
						onClick={state.onClick}
						sx={{
							display: "inline-flex",
							alignItems: "center",
							gap: 0.75,
							px: 1.25,
							py: 0.625,
							height: 36,
							borderRadius: 1,
							cursor: state.onClick ? "pointer" : "default",
							bgcolor: alpha(state.accent, isDark ? 0.14 : 0.08),
							border: `1px solid ${alpha(state.accent, isDark ? 0.32 : 0.22)}`,
							transition: "all 180ms ease",
							...(state.onClick && {
								"&:hover": {
									bgcolor: alpha(state.accent, isDark ? 0.22 : 0.14),
									borderColor: alpha(state.accent, isDark ? 0.48 : 0.36),
								},
							}),
						}}
					>
						{state.icon}
						<Typography
							sx={{
								fontSize: "0.78rem",
								fontWeight: 600,
								color: state.accent,
								letterSpacing: "-0.005em",
								lineHeight: 1.4,
							}}
						>
							{state.label}
						</Typography>
					</Box>
				</Tooltip>
			</Box>
		);
	}, [
		folder?.pjn,
		folder?.mev,
		folder?.mevCredentialStatus,
		folder?.scba,
		folder?.previousSyncSource,
		folder?.folderJuris?.label,
		pjnState,
		isListRemovedMev,
		scbaState,
		folder?.causaVerified,
		folder?.causaIsValid,
		handleOpenLinkJudicial,
		isLoader,
		theme,
		isDark,
		scbaCredError.hasError,
		navigate,
	]);

	// Memoized components - switch between compact and improved based on isDetailedView
	const MemoizedFolderData = useMemo(
		() =>
			isDetailedView ? (
				<FolderDataImproved isLoader={isLoader} folder={folder} />
			) : (
				<FolderDataCompact isLoader={isLoader} folder={folder} type="general" />
			),
		[isLoader, folder, isDetailedView],
	);

	const MemoizedPreJudData = useMemo(
		() =>
			isDetailedView ? (
				<FolderPreJudDataImproved isLoader={isLoader} folder={folder} />
			) : (
				<FolderPreJudDataCompact isLoader={isLoader} folder={folder} type="mediacion" />
			),
		[isLoader, folder, isDetailedView],
	);

	const MemoizedJudData = useMemo(
		() =>
			isDetailedView ? (
				<FolderJudDataImproved isLoader={isLoader} folder={folder} />
			) : (
				<FolderJudDataCompact isLoader={isLoader} folder={folder} type="judicial" />
			),
		[isLoader, folder, isDetailedView],
	);

	// Verification gate: si la carpeta es automática (PJN/MEV/EJE/SCBA) y todavía
	// no fue verificada/asociada/válida, bloqueamos la vista de detalle y
	// mostramos PendingVerificationView con acciones acotadas (reintentar,
	// soporte, eliminar). Esto evita que un usuario acceda al detalle por URL
	// directa cuando no hay datos sincronizados que mostrar.
	// Importante: sólo evaluamos cuando ya cargó el folder correcto (folder._id === id)
	// y no está en loading — caso contrario el gate puede ser un falso positivo
	// mientras llega la respuesta del backend.
	const verificationGate: VerificationGate | null = useMemo(() => {
		if (!folder || folder._id !== id || isLoader) return null;
		const isAutoFolder =
			folder.source === "auto" ||
			folder.pjn === true ||
			folder.mev === true ||
			folder.eje === true ||
			folder.scba === true ||
			folder.pjsalta === true ||
			folder.pjcatamarca === true ||
			folder.pjmendoza === true;
		if (!isAutoFolder) return null;

		if (folder.causaAssociationStatus === "pending_selection") return "pending_selection";
		// Corte de acceso (2026-09-28): la credencial del usuario cubría esta causa
		// reservada y cayó. El hub ya no responde 403: sirve los movimientos que su
		// credencial alcanzó a traer (firstSeenAt <= cutoff). Sin gate — el detalle
		// se muestra con el pill y el viewer avisa "Mostrando movimientos hasta el …".
		// Mismo predicado que el hub (accessCutoffForFolder): la fecha tiene que parsear;
		// si no, el hub responde 403 y acá corresponde el gate, no el viewer con error.
		const hasAccessCutoff =
			folder.pjn === true && folder.causaCredentialCovered === false && !!formatPjnAccessCutoff(folder.causaAccessCutoffAt);
		// Credencial PJN rechazada (2026-09-28) sobre una causa sin cobertura: el
		// motivo real es la contraseña, no la reserva → gate propio con CTA al
		// perfil. Las públicas no se bloquean (siguen actualizándose por scraping).
		// `pjnState` ya respeta la prioridad (cede ante pending_selection/failed).
		if (pjnState === "cred_error" && folder.causaCredentialCovered === false && !hasAccessCutoff) return "cred_error";
		// Causa reservada (Fase D): el backend ya niega el contenido (403
		// CAUSA_RESERVED); acá mostramos el gate correcto. Prevalece sobre
		// failed/invalid — los flags viejos pueden decir "inválida" pero el
		// motivo real es la reserva del tribunal.
		if (folder.pjn === true && folder.causaCredentialCovered === false && !hasAccessCutoff) {
			return folder.source === "pjn-login" ? "reserved_revoked" : "reserved";
		}
		// MEV con login fallido (invalid/expired/disabled): el worker dejó failed /
		// causaIsValid=false, pero el problema es la credencial. No bloqueamos el detalle:
		// los datos ya sincronizados siguen visibles y el chip ámbar avisa qué corregir.
		if (isMevCredLoginFailure(folder)) return folder.causaVerified !== true ? "pending" : null;
		// verified+inválida es el mismo estado que failed (F7 lo escribe así desde el
		// hub; F10: la lista y la fila expandida dicen "Asociación fallida" en ambos casos).
		if (folder.causaAssociationStatus === "failed" || (folder.causaVerified === true && folder.causaIsValid === false)) return "failed";
		if (folder.causaVerified !== true) return "pending";
		return null;
	}, [folder, id, isLoader, pjnState]);

	// Gate de carpeta archivada — prioridad sobre el gate de verificación: es el
	// estado dominante y bloquea el detalle completo (solo se muestra el aviso
	// con la acción de desarchivar), igual que una carpeta no verificada.
	// Sin condición sobre isLoader: unarchiveFolders enciende el loader global
	// durante el request y desmontaría el gate, dejando ver el contenido hasta
	// que el backend acepte o rechace (p. ej. por límite de plan). El guard
	// folder._id === id ya evita mostrar el gate de un folder stale; el gate
	// solo se va cuando el refetch post-desarchivo trae archived: false.
	if (folder && folder._id === id && folder.archived === true) {
		return (
			<ArchivedFolderView
				folder={folder}
				archivedReason={folder.archivedReason}
				unarchiving={unarchiving}
				onUnarchive={handleUnarchiveFromBanner}
			/>
		);
	}

	if (verificationGate) {
		return <PendingVerificationView folder={folder} gate={verificationGate} />;
	}

	// Show folder not found message
	if (folderNotFound) {
		const errorColor = theme.palette.error.main;
		return (
			<Box
				sx={{
					display: "flex",
					justifyContent: "center",
					alignItems: "center",
					minHeight: "60vh",
					px: 2,
					position: "relative",
					overflow: "hidden",
				}}
			>
				{/* Atmospheric backdrop */}
				<Box
					sx={{
						position: "absolute",
						inset: 0,
						pointerEvents: "none",
						background: `radial-gradient(circle at 50% 30%, ${alpha(errorColor, isDark ? 0.1 : 0.05)} 0%, transparent 60%)`,
					}}
				/>
				<Box
					sx={{
						position: "relative",
						width: "100%",
						maxWidth: 480,
						p: { xs: 3, md: 4 },
						borderRadius: 2,
						bgcolor: alpha(BRAND_BLUE, isDark ? 0.04 : 0.025),
						border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.16 : 0.1)}`,
					}}
				>
					<Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2.5 }}>
						{/* Icon ring — sober destructive */}
						<Box
							sx={{
								width: 64,
								height: 64,
								borderRadius: 1.5,
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								bgcolor: alpha(errorColor, isDark ? 0.16 : 0.08),
								border: `1px solid ${alpha(errorColor, isDark ? 0.32 : 0.2)}`,
								color: errorColor,
							}}
						>
							<FolderCross size={28} variant="Bulk" />
						</Box>

						{/* Eyebrow + title + body */}
						<Box sx={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
							<Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.625 }}>
								<Box sx={{ width: 4, height: 4, borderRadius: "50%", bgcolor: errorColor }} />
								<Typography
									sx={{
										fontSize: "0.6rem",
										fontWeight: 600,
										letterSpacing: "0.08em",
										textTransform: "uppercase",
										color: "text.secondary",
									}}
								>
									Sin acceso al recurso
								</Typography>
							</Box>
							<Typography
								sx={{
									fontSize: { xs: "1.1rem", md: "1.2rem" },
									fontWeight: 600,
									letterSpacing: "-0.015em",
									color: "text.primary",
									textWrap: "balance" as any,
								}}
							>
								Carpeta no encontrada
							</Typography>
							<Typography
								sx={{
									fontSize: "0.85rem",
									color: "text.secondary",
									letterSpacing: "-0.005em",
									lineHeight: 1.5,
									textWrap: "pretty" as any,
									maxWidth: 380,
								}}
							>
								La carpeta a la que intentás acceder no existe o no tenés permisos para verla.
							</Typography>
						</Box>

						{/* Redirect notice */}
						<Box
							sx={{
								display: "inline-flex",
								alignItems: "center",
								gap: 0.875,
								px: 1.5,
								py: 0.875,
								borderRadius: 1,
								bgcolor: alpha(BRAND_BLUE, isDark ? 0.14 : 0.08),
								border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.28 : 0.18)}`,
							}}
						>
							<ArrowLeft size={16} variant="Bulk" color={BRAND_BLUE} />
							<Typography
								sx={{
									fontSize: "0.78rem",
									fontWeight: 600,
									color: BRAND_BLUE,
									letterSpacing: "-0.005em",
								}}
							>
								Redirigiendo a la lista de carpetas…
							</Typography>
						</Box>
					</Box>
				</Box>
			</Box>
		);
	}

	return (
		<Box
			key={id}
			sx={{
				position: "relative",
				"@keyframes fadeIn": {
					from: { opacity: 0.7 },
					to: { opacity: 1 },
				},
				animation: "fadeIn 0.3s ease-in-out",
			}}
		>
			{/* Navigation controls positioned at breadcrumb level */}
			{id && (
				<Box
					sx={{
						position: "absolute",
						top: { xs: -56, md: -60 }, // Moved up by 8px
						right: 0,
						zIndex: 1100, // Higher than breadcrumb
						display: "flex",
						alignItems: "center",
						height: 36, // Match breadcrumb height
						// Agregar fondo para asegurar que el texto no se vea detrás
						backgroundColor: theme.palette.background.default,
						paddingLeft: 2,
					}}
				>
					<NavigationControls currentFolderId={id} tabParam={TAB_PARAM_BY_INDEX[tabValue]} inline />
				</Box>
			)}

			{/* Mobile Drawer for Navigation - Removed: Now using icon tabs */}

			{/* Credencial PJN rechazada (2026-09-28): los avisos siguen para las causas
			    públicas; las reservadas esperan la contraseña nueva. CTA al perfil. */}
			{pjnCredErrorAffects(folder, pjnCredError.credErrorScope) && (
				<PjnCredErrorBanner to={PJN_PROFILE_PATH} folderId={id} sx={{ mb: 1.5 }} />
			)}
			{unificar.sugerencias.length > 0 && (
				<UnificarSugerencia
					modo={unificar.modo}
					sugerencias={unificar.sugerencias}
					onUnificar={unificar.abrir}
					onDescartar={unificar.descartar}
				/>
			)}
			{unificar.dialog}

			<MainCard
				content={false}
				sx={{
					"& .MuiCardContent-root": { p: 0 },
					borderRadius: 2,
					border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.18 : 0.1)}`,
					boxShadow: "none",
				}}
			>
				<Box sx={{ width: "100%", position: "relative" }}>
					{/* Tab header — brand-tinted chrome */}
					<Box
						sx={{
							borderBottom: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.16 : 0.1)}`,
							bgcolor: alpha(BRAND_BLUE, isDark ? 0.04 : 0.02),
							px: { xs: 1.5, sm: 2 },
							pt: { xs: 1.5, sm: 2 },
						}}
					>
						<Box
							sx={{
								display: "flex",
								flexDirection: { xs: "column", sm: "column", md: "row" },
								justifyContent: { md: "space-between" },
								alignItems: { xs: "stretch", md: "center" },
								gap: { xs: 1.5, md: 0 },
								mb: { xs: 1.5, md: 0 },
							}}
						>
							{/* Mobile icon tabs */}
							{isMobile ? (
								<Box sx={{ display: "flex", alignItems: "center", width: "100%", justifyContent: "center" }}>
									<Box sx={{ display: "flex", gap: 0.5 }}>
										{tabItems.map((tab) => {
											const active = tabValue === tab.value;
											return (
												<Tooltip key={tab.value} title={tab.label} arrow>
													<Box
														onClick={() => selectTab(tab.value)}
														sx={{
															display: "flex",
															alignItems: "center",
															justifyContent: "center",
															width: 44,
															height: 44,
															borderRadius: 1,
															cursor: "pointer",
															color: active ? BRAND_BLUE : theme.palette.text.secondary,
															bgcolor: active ? alpha(BRAND_BLUE, isDark ? 0.16 : 0.08) : "transparent",
															border: `1px solid ${active ? alpha(BRAND_BLUE, isDark ? 0.32 : 0.22) : "transparent"}`,
															transition: "all 180ms ease",
															"&:hover": {
																color: BRAND_BLUE,
																bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.04),
															},
														}}
														aria-label={tab.ariaLabel}
														role="tab"
														aria-selected={active}
														tabIndex={0}
														onKeyDown={(e) => {
															if (e.key === "Enter" || e.key === " ") {
																e.preventDefault();
																selectTab(tab.value);
															}
														}}
													>
														{React.cloneElement(tab.icon, {
															size: 22,
															variant: active ? "Bulk" : "Linear",
														})}
													</Box>
												</Tooltip>
											);
										})}
									</Box>
								</Box>
							) : (
								<Tabs
									value={tabValue}
									onChange={handleTabChange}
									aria-label="folder detail tabs"
									variant="scrollable"
									scrollButtons="auto"
									TabIndicatorProps={{
										sx: {
											height: 2,
											borderRadius: "2px 2px 0 0",
											bgcolor: BRAND_BLUE,
										},
									}}
									sx={{
										minHeight: 44,
										"& .MuiTab-root": {
											minHeight: 44,
											textTransform: "none",
											fontSize: { xs: "0.78rem", sm: "0.82rem" },
											fontWeight: 600,
											letterSpacing: "-0.005em",
											px: { xs: 1.25, sm: 1.75 },
											py: 1,
											minWidth: { xs: "auto", sm: 110 },
											color: theme.palette.text.secondary,
											transition: "color 180ms ease",
											"&:hover": { color: BRAND_BLUE },
											"&.Mui-selected": { color: BRAND_BLUE },
										},
										"& .MuiTab-iconWrapper": {
											marginRight: { xs: 0.5, sm: 0.875 },
										},
									}}
								>
									{tabItems.map((tab) => {
										const active = tabValue === tab.value;
										return (
											<Tab
												key={tab.value}
												value={tab.value}
												label={
													tab.badge ? (
														<Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
															{isTablet ? tab.shortLabel : tab.label}
															<Box
																component="span"
																sx={{
																	bgcolor: "primary.main",
																	color: "#fff",
																	borderRadius: "9px",
																	fontSize: "0.68rem",
																	px: 0.75,
																	lineHeight: "16px",
																}}
															>
																{tab.badge}
															</Box>
														</Box>
													) : isTablet ? (
														tab.shortLabel
													) : (
														tab.label
													)
												}
												icon={React.cloneElement(tab.icon, {
													size: isTablet ? 16 : 18,
													variant: active ? "Bulk" : "Linear",
												})}
												iconPosition="start"
												{...a11yProps(tab.value)}
											/>
										);
									})}
								</Tabs>
							)}

							{/* View mode toggle + judicial link */}
							<Box
								sx={{
									display: "flex",
									gap: 1.25,
									alignItems: "center",
									justifyContent: { xs: "center", sm: "flex-start", md: "flex-end" },
									// Celular (16/11/2026): una sola fila de íconos; los textos ocupaban tres renglones arriba del contenido.
									flexWrap: "nowrap",
									pb: { xs: 1, md: 0.75 },
								}}
							>
								{/* View Mode Toggle — only on Info tab */}
								{tabValue === 0 && (
									<ToggleButtonGroup
										value={viewMode}
										exclusive
										onChange={(_, newViewMode) => newViewMode && setViewMode(newViewMode)}
										size="small"
										sx={{
											bgcolor: theme.palette.background.paper,
											borderRadius: 1,
											"& .MuiToggleButton-root": {
												px: 1.25,
												py: 0.625,
												height: 32,
												border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.22 : 0.14)}`,
												color: theme.palette.text.secondary,
												textTransform: "none",
												letterSpacing: "-0.005em",
												transition: "all 180ms ease",
												"&:first-of-type": {
													borderTopLeftRadius: 8,
													borderBottomLeftRadius: 8,
												},
												"&:last-of-type": {
													borderTopRightRadius: 8,
													borderBottomRightRadius: 8,
												},
												"&:hover": {
													bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.04),
													borderColor: alpha(BRAND_BLUE, isDark ? 0.32 : 0.22),
													color: BRAND_BLUE,
												},
												"&.Mui-selected": {
													bgcolor: alpha(BRAND_BLUE, isDark ? 0.16 : 0.08),
													borderColor: alpha(BRAND_BLUE, isDark ? 0.4 : 0.3),
													color: BRAND_BLUE,
													"&:hover": {
														bgcolor: alpha(BRAND_BLUE, isDark ? 0.22 : 0.12),
													},
												},
											},
										}}
									>
										<ToggleButton value="compact">
											<Tooltip title="Vista compacta">
												<Box sx={{ display: "flex", alignItems: "center", gap: 0.625 }}>
													<TableDocument size={14} variant="Bulk" />
													{!isMobile && (
														<Typography sx={{ fontSize: "0.74rem", fontWeight: 600, letterSpacing: "-0.005em" }}>Compacta</Typography>
													)}
												</Box>
											</Tooltip>
										</ToggleButton>
										<ToggleButton value="detailed">
											<Tooltip title="Vista detallada con mejor aprovechamiento del espacio">
												<Box sx={{ display: "flex", alignItems: "center", gap: 0.625 }}>
													<Category size={14} variant="Bulk" />
													{!isMobile && (
														<Typography sx={{ fontSize: "0.74rem", fontWeight: 600, letterSpacing: "-0.005em" }}>Detallada</Typography>
													)}
												</Box>
											</Tooltip>
										</ToggleButton>
									</ToggleButtonGroup>
								)}
								{renderJudicialLink}
								{/* Seguimiento de expediente importante (6/11/2026): cualquier jurisdicción, con o sin equipo */}
								{id && folder && (
									<Tooltip
										title={
											folder.seguimiento?.activo
												? "Expediente destacado. Clic para quitar la marca."
												: "Destacar como expediente importante"
										}
									>
										<Button
											size="small"
											variant="outlined"
											startIcon={<Star1 size={14} variant={folder.seguimiento?.activo ? "Bold" : "Linear"} />}
											onClick={handleToggleSeguimiento}
											data-testid="folder-detail-seguimiento"
											aria-label={folder.seguimiento?.activo ? "Quitar de seguimiento" : "Marcar para seguimiento"}
											sx={{
												height: 32,
												// Solo ícono en cualquier ancho (16/11/2026): con la solapa Seguimiento ya no entran los rótulos.
												...MOBILE_ICON_ONLY_SX,
												flexShrink: 0,
												whiteSpace: "nowrap",
												textTransform: "none",
												fontSize: "0.74rem",
												fontWeight: 600,
												letterSpacing: "-0.005em",
												borderRadius: 1,
												bgcolor: folder.seguimiento?.activo ? alpha(STALE_AMBER, isDark ? 0.16 : 0.1) : theme.palette.background.paper,
												color: folder.seguimiento?.activo ? STALE_AMBER : theme.palette.text.secondary,
												border: `1px solid ${
													folder.seguimiento?.activo ? alpha(STALE_AMBER, 0.4) : alpha(BRAND_BLUE, isDark ? 0.22 : 0.14)
												}`,
												transition: "all 180ms ease",
												"&:hover": {
													bgcolor: alpha(STALE_AMBER, isDark ? 0.2 : 0.14),
													borderColor: alpha(STALE_AMBER, 0.5),
													color: STALE_AMBER,
												},
											}}
										></Button>
									</Tooltip>
								)}
								{/* Descarga del expediente completo (PJN con causa verificada y válida) */}
								{folder?.pjn && folder?.causaVerified === true && folder?.causaIsValid !== false && id && (
									<Tooltip title="Descargar el expediente completo en PDF">
										<Button
											size="small"
											variant="outlined"
											startIcon={<DocumentDownload size={14} variant="Bulk" />}
											onClick={() => openExpedienteExport(id, folder.folderName)}
											data-testid="folder-detail-download-expediente"
											aria-label="Descargar el expediente completo en PDF"
											sx={{
												// Mismo lenguaje que el toggle Compacta/Detallada: 32 px, borde BRAND_BLUE tenue, texto 0.74rem.
												height: 32,
												// Solo ícono en cualquier ancho (16/11/2026): con la solapa Seguimiento ya no entran los rótulos.
												...MOBILE_ICON_ONLY_SX,
												flexShrink: 0,
												whiteSpace: "nowrap",
												textTransform: "none",
												fontSize: "0.74rem",
												fontWeight: 600,
												letterSpacing: "-0.005em",
												borderRadius: 1,
												bgcolor: theme.palette.background.paper,
												color: theme.palette.text.secondary,
												border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.22 : 0.14)}`,
												transition: "all 180ms ease",
												"&:hover": {
													bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.04),
													borderColor: alpha(BRAND_BLUE, isDark ? 0.32 : 0.22),
													color: BRAND_BLUE,
												},
											}}
										></Button>
									</Tooltip>
								)}
								{/* Menú de acciones de la carpeta: lo que no es de uso diario (hoy, unificar). */}
								{unificar.canUnificar && (
									<>
										<Tooltip title="Más acciones">
											<Button
												size="small"
												variant="outlined"
												startIcon={<More size={14} />}
												onClick={(e) => setAccionesAnchor(e.currentTarget)}
												data-testid="folder-detail-acciones"
												aria-label="Más acciones de la carpeta"
												aria-haspopup="menu"
												aria-expanded={!!accionesAnchor}
												sx={{
													height: 32,
													...MOBILE_ICON_ONLY_SX,
													flexShrink: 0,
													borderRadius: 1,
													bgcolor: theme.palette.background.paper,
													color: theme.palette.text.secondary,
													border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.22 : 0.14)}`,
													"&:hover": {
														bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.04),
														borderColor: alpha(BRAND_BLUE, isDark ? 0.32 : 0.22),
														color: BRAND_BLUE,
													},
												}}
											></Button>
										</Tooltip>
										<Menu
											anchorEl={accionesAnchor}
											open={!!accionesAnchor}
											onClose={() => setAccionesAnchor(null)}
											anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
											transformOrigin={{ vertical: "top", horizontal: "right" }}
										>
											<MenuItem
												data-testid="folder-detail-unificar"
												onClick={() => {
													setAccionesAnchor(null);
													unificar.abrir();
												}}
											>
												<ListItemIcon>
													<FolderConnection size={18} variant="Bulk" />
												</ListItemIcon>
												<ListItemText
													primary={unificar.modo === "se_une" ? "Unir esta carpeta a una vinculada" : "Unir una carpeta manual a esta"}
													secondary={
														unificar.modo === "se_une"
															? "Pasa todo lo cargado acá a la carpeta del expediente"
															: "Por ejemplo, la de la etapa administrativa"
													}
												/>
											</MenuItem>
										</Menu>
									</>
								)}
							</Box>
						</Box>
					</Box>

					{/* Equipos: responsables y regla de avisos de la carpeta (solo modo equipo) */}
					{isTeamMode && id && folder && (
						<FolderTeamPanel folderId={id} responsables={folder.responsables} notificationPolicy={folder.notificationPolicy} />
					)}

					{/* Tab 1: Información General */}
					<TabPanel value={tabValue} index={0}>
						<InfoTabsVertical
							folderData={folder}
							basicDataComponent={MemoizedFolderData}
							mediationDataComponent={MemoizedPreJudData}
							judicialDataComponent={MemoizedJudData}
							ansesComponent={
								ansesData ? (
									<>
										<AnsesResumen
											data={ansesData}
											folderId={id}
											pack={ansesPack}
											onCambio={soloLectura ? undefined : setAnsesData}
											onVerExpedientes={() => selectTab(5)}
										/>
										{/* Desvinculado conservando lo leído: se puede volver a vincular al mismo cliente. */}
										{id && ansesData.estado.desvinculada && !soloLectura && (
											<Box sx={{ mt: 2 }}>
												<AnsesVincular folderId={id} pack={ansesPack} onVinculado={setAnsesData} />
											</Box>
										)}
									</>
								) : id && !soloLectura && (ansesPack?.activo || ansesPack?.enVenta) ? (
									<AnsesVincular folderId={id} pack={ansesPack} onVinculado={setAnsesData} />
								) : undefined
							}
							ansesManualComponent={
								id && (!soloLectura || conDatosManuales) ? (
									<AnsesManual folderId={id} data={ansesManual} onCambio={cargarAnsesManual} soloLectura={soloLectura} />
								) : undefined
							}
							conAnsesManual={conDatosManuales}
							soloLectura={soloLectura}
							ansesStatus={
								ansesData
									? ansesData.estado.desvinculada
										? "desvinculado"
										: ansesData.estado.statusReason === "ok"
										? "al día"
										: ansesData.leidoEl
										? "con avisos"
										: "sin leer"
									: undefined
							}
							isLoader={isLoader}
						/>
					</TabPanel>

					{/* Tab 2: Actividad */}
					<TabPanel value={tabValue} index={1}>
						<ActivityTables
							folderName={folder?.folderName}
							accessCutoffAt={folder?.causaAccessCutoffAt ?? null}
							pjn={!!folder?.pjn}
							actividadPropia={folder?.ultimaActividadLetrado ?? null}
						/>
					</TabPanel>

					{/* Tab 3: Gestión */}
					<TabPanel value={tabValue} index={2}>
						{folder && <GestionTabImproved folder={folder} isDetailedView={isDetailedView} />}
					</TabPanel>

					{/* Tab 4: Recursos */}
					<TabPanel value={tabValue} index={3}>
						{id && <FolderRecursosTab folderId={id} folderName={folder?.folderName} />}
					</TabPanel>

					{/* Tab 5: Historial */}
					<TabPanel value={tabValue} index={4}>
						{id && <HistorialTab folderId={id} />}
					</TabPanel>

					{/* Seguimiento (value 7): se monta al abrirla, trae movimientos y cédulas */}
					<TabPanel value={tabValue} index={7}>
						{id && tabValue === 7 && <SeguimientoTab folderId={id} folderName={folder?.folderName} />}
					</TabPanel>

					{/* Tab 6: expedientes judiciales relacionados (PJN) y, aparte, los administrativos de ANSES */}
					<TabPanel value={tabValue} index={5}>
						{folder?.pjn && (
							<ExpedientesRelacionadosTab
								folder={folder}
								sinEstadoVacio={!!ansesData || conAnsesManual}
								titulo={ansesData || conAnsesManual ? "Expedientes judiciales" : undefined}
							/>
						)}
						{id && ansesData && (
							<Box sx={{ p: { xs: 1, sm: 2 }, pt: { xs: 1, sm: folder?.pjn ? 1 : 2 } }}>
								<AnsesExpedientes folderId={id} data={ansesData} />
							</Box>
						)}
						{/* Lo cargado a mano de ANSES: los mismos trámites que en Información General → Etapa previa. */}
						{id && conAnsesManual && (
							<Box sx={{ p: { xs: 1, sm: 2 }, pt: { xs: 1, sm: folder?.pjn || ansesData ? 1 : 2 } }}>
								<AnsesManual folderId={id} data={ansesManual} onCambio={cargarAnsesManual} soloLectura={soloLectura} />
							</Box>
						)}
					</TabPanel>

					{/* Tab 7: Chat con IA sobre el expediente (PJN, usuarios con acceso) */}
					<TabPanel value={tabValue} index={6}>
						{folder?.pjn && chatAccess.allowed && tabValue === 6 && <FolderChatTab folder={folder} />}
					</TabPanel>
				</Box>

				{id && folder && (
					<UnlinkFolderDialog
						open={openUnlink}
						onClose={() => setOpenUnlink(false)}
						folderId={id}
						folderName={folder.folderName}
						origen={origenVinculo}
					/>
				)}

				{id && folder && iolPortal && (
					<LinkToPJIol
						open={!!iolPortal}
						onCancel={() => setIolPortal(null)}
						onBack={() => {
							setIolPortal(null);
							handleOpenLinkJudicial();
						}}
						folderId={id}
						folderName={folder.folderName}
						folder={folder}
						portal={iolPortal}
					/>
				)}

				{/* LinkToJudicialPower Modal */}
				{id && folder && (
					<LinkToJudicialPower
						onSelectIol={(portal) => setIolPortal(portal)}
						openLink={openLinkJudicial}
						onCancelLink={handleCloseLinkJudicial}
						folderId={id}
						folderName={folder.folderName}
						onSelectBuenosAires={handleOpenLinkPJBA}
						onSelectCaba={handleOpenLinkPJCaba}
						folderJurisLabel={folder.folderJuris?.label}
						folder={folder}
					/>
				)}

				{/* LinkToPJBuenosAires Modal */}
				{id && folder && (
					<LinkToPJBuenosAires
						folder={folder}
						open={openLinkPJBA}
						onCancel={handleCloseLinkPJBA}
						onBack={() => {
							setOpenLinkPJBA(false);
							setOpenLinkJudicial(true);
						}}
						folderId={id}
						folderName={folder.folderName}
					/>
				)}

				{/* LinkToPJCaba Modal */}
				{id && folder && (
					<LinkToPJCaba
						folder={folder}
						open={openLinkPJCaba}
						onCancel={handleCloseLinkPJCaba}
						onBack={() => {
							setOpenLinkPJCaba(false);
							setOpenLinkJudicial(true);
						}}
						folderId={id}
						folderName={folder.folderName}
					/>
				)}

				{/* Modal de error cuando no se tiene acceso a la característica */}
				<LimitErrorModal
					open={limitErrorOpen}
					onClose={handleCloseLimitErrorModal}
					message="Esta característica no está disponible en tu plan actual."
					featureInfo={limitErrorInfo}
					upgradeRequired={true}
				/>
			</MainCard>
		</Box>
	);
};

export default Details;
