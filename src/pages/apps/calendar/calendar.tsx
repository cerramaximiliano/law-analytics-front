import React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";

// material-ui
import { alpha, Theme, useTheme } from "@mui/material/styles";
import {
	useMediaQuery,
	Box,
	Tooltip,
	Typography,
	Button,
	Stack,
	IconButton,
	Grid,
	DialogTitle,
	DialogContent,
	DialogActions,
	List,
	ListItem,
	ListItemButton,
	ListItemIcon,
	ListItemText,
	Checkbox,
	CircularProgress,
	Skeleton,
	Card,
	Chip,
	Link,
	MenuItem,
	Select,
	Menu,
	Popover,
	Switch,
	Divider,
	ListSubheader,
} from "@mui/material";
import ResponsiveDialog from "components/@extended/ResponsiveDialog";

// third-party
import FullCalendar from "@fullcalendar/react";
import { DateSelectArg, EventClickArg, EventDropArg, EventSourceInput } from "@fullcalendar/core";
import interactionPlugin, { EventResizeDoneArg } from "@fullcalendar/interaction";
import listPlugin from "@fullcalendar/list";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import timelinePlugin from "@fullcalendar/timeline";
import esLocale from "@fullcalendar/core/locales/es";
import dayjs from "utils/dayjs-config";
// project imports
import { PopupTransition } from "components/@extended/Transitions";
import CalendarStyled from "sections/apps/calendar/CalendarStyled";
import AddEventForm from "sections/apps/calendar/AddEventForm";
import GoogleCalendarSync from "sections/apps/calendar/GoogleCalendarSync";
import FeriadosJudicialesDialog from "sections/apps/calendar/judicial/FeriadosJudicialesDialog";
import CalculadoraPlazoDialog from "sections/apps/calendar/judicial/CalculadoraPlazoDialog";
import {
	addDaysStr,
	agruparTramos,
	CalendarioConfig,
	DiaInhabil,
	getCalendarioConfig,
	getCalendarioJudicial,
	opcionesDePlantilla,
	plantillaInicial,
	toDay as toDayStr,
} from "api/calendarioJudicial";
import { GuideCalendar } from "components/guides";
import { BRAND_BLUE, LIVE_GREEN, STALE_AMBER } from "themes/dashboardTokens";

import {
	//getEvents,
	selectRange,
	updateCalendarView,
} from "store/reducers/calendar";

// types
import {
	Add,
	Calendar as CalendarIcon,
	Edit2,
	InfoCircle,
	Link1,
	Trash,
	ArrowLeft2,
	ArrowRight2,
	DocumentText,
	Printer,
	Calculator,
	Flag,
	ArrowDown2,
	More,
	Google,
	Setting2,
} from "iconsax-react";
import { dispatch, useSelector } from "store";
import { addBatchEvents, deleteEvent, getEventsByUserId, getEventsByGroupId, selectEvent, updateEvent } from "store/reducers/events";
import { openSnackbar } from "store/reducers/snackbar";

// Importación de eventos y carpetas types
import { Event } from "types/events";
import { Folder } from "types/folders";
import { getFoldersByUserId } from "store/reducers/folder";
import { useTeam } from "contexts/TeamContext";
import { getTeamAssignees } from "utils/teamAssignees";
import { buildEventsPrintDocument, buildPrintHtml, eventMatchesResponsable, printHtml, SIN_RESPONSABLE } from "utils/teamReports";
import googleCalendarService from "services/googleCalendarService";

// ==============================|| LINK FOLDERS MODAL ||============================== //

interface LinkFoldersModalProps {
	open: boolean;
	onClose: () => void;
	event: Event | null;
	onLink: (folderIds: string[], folders: Folder[]) => void;
	availableFolders: Folder[];
	loadingFolders: boolean;
}

const LinkFoldersModal = ({ open, onClose, event, onLink, availableFolders, loadingFolders }: LinkFoldersModalProps) => {
	const theme = useTheme();
	const [selectedFolders, setSelectedFolders] = useState<string[]>([]);

	// Si el evento ya está vinculado a una carpeta, pre-seleccionarla
	useEffect(() => {
		if (open && event?.folderId) {
			setSelectedFolders([event.folderId]);
		} else if (open) {
			setSelectedFolders([]);
		}
	}, [open, event]);

	const handleToggleFolder = (folderId: string) => {
		// Solo permitimos una carpeta seleccionada a la vez
		setSelectedFolders([folderId]);
	};

	const handleLinkFolders = () => {
		onLink(selectedFolders, availableFolders);
		onClose();
	};

	return (
		<ResponsiveDialog
			open={open}
			onClose={onClose}
			maxWidth="sm"
			fullWidth
			TransitionComponent={PopupTransition}
			sx={{ "& .MuiDialog-paper": { p: 0, bgcolor: alpha(BRAND_BLUE, 0.035) } }}
		>
			<DialogTitle
				sx={{
					bgcolor: alpha(BRAND_BLUE, 0.05),
					p: 3,
					borderBottom: `1px solid ${alpha(BRAND_BLUE, 0.18)}`,
				}}
			>
				<Stack direction="row" justifyContent="space-between" alignItems="center">
					<Stack direction="row" alignItems="center" spacing={1}>
						<Link1 size={24} color={theme.palette.primary.main} />
						<Typography variant="h5" sx={{ color: theme.palette.primary.main, fontWeight: 600 }}>
							Vincular evento a carpetas
						</Typography>
					</Stack>
				</Stack>
			</DialogTitle>
			<DialogContent sx={{ p: 3 }}>
				{loadingFolders ? (
					<Box sx={{ display: "flex", justifyContent: "center", p: 3 }}>
						<CircularProgress />
					</Box>
				) : availableFolders.length === 0 ? (
					<Typography variant="body1" sx={{ textAlign: "center", p: 3 }}>
						No hay carpetas disponibles para vincular. Cree una carpeta primero.
					</Typography>
				) : (
					<Box sx={{ mt: 2 }}>
						<Typography variant="subtitle1" gutterBottom>
							Seleccione una carpeta para vincular este evento:
						</Typography>
						<Typography variant="body2" color="text.secondary" gutterBottom sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
							<InfoCircle size={14} />
							Nota: Sólo se permite vincular un evento a una única carpeta.
						</Typography>
						<List sx={{ width: "100%", bgcolor: "background.paper" }}>
							{availableFolders.map((folder) => (
								<ListItem key={folder._id} disablePadding>
									<ListItemButton onClick={() => handleToggleFolder(folder._id)}>
										<ListItemIcon>
											<Checkbox edge="start" checked={selectedFolders.includes(folder._id)} tabIndex={-1} disableRipple />
										</ListItemIcon>
										<ListItemText primary={folder.folderName} secondary={folder.description || `Estado: ${folder.status}`} />
									</ListItemButton>
								</ListItem>
							))}
						</List>
					</Box>
				)}
			</DialogContent>
			<DialogActions
				sx={{
					p: 2.5,
					bgcolor: theme.palette.background.default,
					borderTop: `1px solid ${theme.palette.divider}`,
				}}
			>
				<Button color="error" onClick={onClose}>
					Cancelar
				</Button>
				<Button variant="contained" onClick={handleLinkFolders} disabled={loadingFolders || selectedFolders.length === 0}>
					Vincular
				</Button>
			</DialogActions>
		</ResponsiveDialog>
	);
};

// ==============================|| CALENDAR - MAIN ||============================== //

// Tipos de props para EventDetailsView
interface EventDetailsViewProps {
	event: Event | null | undefined;
	onClose: () => void;
	onEdit: () => void;
	onLink: () => void;
	onDelete: () => void;
	canUpdate?: boolean;
	canDelete?: boolean;
}

// Componente para la visualización detallada de un evento
const EventDetailsView = ({ event, onClose, onEdit, onLink, onDelete, canUpdate = true, canDelete = true }: EventDetailsViewProps) => {
	const theme = useTheme();
	const navigate = useNavigate();
	const eventType = event?.type || "";

	// Navegar a la carpeta vinculada (la ruta cambia → el diálogo se desmonta).
	const handleGoToFolder = () => {
		if (!event?.folderId) return;
		onClose();
		navigate(`/apps/folders/details/${event.folderId}`);
	};

	// Navegar al movimiento puntual que originó este evento. `open=1` porque el
	// click en "Ir al movimiento" es intención explícita de verlo: además de
	// resaltar la fila, auto-abre el visor (los deep-links de email quedan
	// highlight-only, sin open).
	const handleGoToMovement = () => {
		if (!event?.movementRef || !event?.folderId) return;
		onClose();
		navigate(`/apps/folders/details/${event.folderId}?movement=${encodeURIComponent(event.movementRef)}&open=1`);
	};

	// Mapeo de tipos a etiquetas en español
	const eventTypeLabels: Record<string, string> = {
		audiencia: "Audiencia",
		vencimiento: "Vencimiento",
		reunion: "Reunión",
		otro: "Otro",
		google: "Google Calendar",
	};

	// Obtener el tipo formateado en español
	const formattedType = eventTypeLabels[eventType as keyof typeof eventTypeLabels] || eventType;

	// Formatear fechas para mostrar
	const formatDate = (date: Date | string | undefined): string => {
		if (!date) return "";
		const d = new Date(date);
		return d.toLocaleString("es-ES", {
			day: "2-digit",
			month: "2-digit",
			year: "numeric",
			hour: "2-digit",
			minute: "2-digit",
		});
	};

	return (
		<>
			<DialogTitle
				sx={{
					bgcolor: alpha(BRAND_BLUE, 0.05),
					p: 3,
					borderBottom: `1px solid ${alpha(BRAND_BLUE, 0.18)}`,
				}}
			>
				<Stack direction="row" justifyContent="space-between" alignItems="center">
					<Stack direction="row" alignItems="center" spacing={1}>
						<CalendarIcon size={24} color={theme.palette.primary.main} />
						<Typography variant="h5" sx={{ color: theme.palette.primary.main, fontWeight: 600 }}>
							Detalles del Evento
						</Typography>
					</Stack>
				</Stack>
			</DialogTitle>
			<Box sx={{ height: 1, bgcolor: alpha(BRAND_BLUE, 0.18) }} />
			<DialogContent
				sx={{
					p: 3,
					display: "flex",
					flexDirection: "column",
					gap: { xs: 1.5, sm: 2, md: 3 },
				}}
			>
				<Box sx={{ mb: 2 }}>
					<Typography variant="h4" gutterBottom>
						{event?.title}
					</Typography>

					<Grid container spacing={2} sx={{ mt: 2 }}>
						<Grid item xs={12} md={6}>
							<Typography variant="subtitle2" color="textSecondary">
								Tipo:
							</Typography>
							<Typography variant="body1" sx={{ mb: 1 }}>
								<Box
									component="span"
									sx={{
										display: "inline-block",
										width: 12,
										height: 12,
										borderRadius: "50%",
										backgroundColor: event?.color || theme.palette.primary.main,
										mr: 1,
									}}
								/>
								{formattedType}
							</Typography>
						</Grid>

						<Grid item xs={12} md={6}>
							<Typography variant="subtitle2" color="textSecondary">
								Duración:
							</Typography>
							<Typography variant="body1" sx={{ mb: 1 }}>
								{event?.allDay ? "Todo el día" : "Hora específica"}
							</Typography>
						</Grid>

						<Grid item xs={12} md={6}>
							<Typography variant="subtitle2" color="textSecondary">
								Fecha de inicio:
							</Typography>
							<Typography variant="body1" sx={{ mb: 1 }}>
								{formatDate(event?.start)}
							</Typography>
						</Grid>

						<Grid item xs={12} md={6}>
							<Typography variant="subtitle2" color="textSecondary">
								Fecha de finalización:
							</Typography>
							<Typography variant="body1" sx={{ mb: 1 }}>
								{formatDate(event?.end)}
							</Typography>
						</Grid>

						{event?.description && (
							<Grid item xs={12}>
								<Typography variant="subtitle2" color="textSecondary">
									Descripción:
								</Typography>
								<Typography variant="body1" sx={{ mb: 1, whiteSpace: "pre-wrap" }}>
									{event.description}
								</Typography>
							</Grid>
						)}

						{event?.folderName && (
							<Grid item xs={12}>
								<Typography variant="subtitle2" color="textSecondary">
									Carpeta:
								</Typography>
								{event?.folderId ? (
									<Link
										component="button"
										type="button"
										onClick={handleGoToFolder}
										sx={{
											mb: 1,
											fontSize: "1rem",
											fontWeight: 500,
											color: theme.palette.primary.main,
											textDecorationColor: alpha(theme.palette.primary.main, 0.4),
											cursor: "pointer",
										}}
									>
										{event.folderName}
									</Link>
								) : (
									<Typography variant="body1" sx={{ mb: 1 }}>
										{event.folderName}
									</Typography>
								)}
							</Grid>
						)}

						{event?.movementRef && event?.folderId && (
							<Grid item xs={12}>
								<Typography variant="subtitle2" color="textSecondary" sx={{ mb: 0.75 }}>
									Movimiento vinculado:
								</Typography>
								<Tooltip title="Ir al movimiento del expediente">
									<Chip
										icon={<DocumentText size={16} />}
										label="Ir al movimiento"
										color="info"
										variant="outlined"
										clickable
										onClick={handleGoToMovement}
										sx={{ fontWeight: 600 }}
									/>
								</Tooltip>
							</Grid>
						)}
					</Grid>
				</Box>
			</DialogContent>
			<Box sx={{ height: 1, bgcolor: alpha(BRAND_BLUE, 0.18) }} />
			<DialogActions
				sx={{
					p: 2.5,
					bgcolor: theme.palette.background.default,
					borderTop: `1px solid ${theme.palette.divider}`,
				}}
			>
				<Grid container justifyContent="space-between" alignItems="center">
					<Grid item>
						{canDelete && (
							<Tooltip title="Eliminar Evento" placement="top">
								<IconButton onClick={onDelete} size="large" color="error" data-testid="calendar-delete-btn">
									<Trash variant="Bold" />
								</IconButton>
							</Tooltip>
						)}
						{canUpdate && (
							<Tooltip title="Vincular Evento" placement="top">
								<IconButton onClick={onLink} size="large" color="primary" sx={{ ml: canDelete ? 1 : 0 }} data-testid="calendar-link-btn">
									<Link1 variant="Bold" />
								</IconButton>
							</Tooltip>
						)}
					</Grid>
					<Grid item>
						<Stack direction="row" spacing={2} alignItems="center">
							<Button color="error" onClick={onClose}>
								Cerrar
							</Button>
							{canUpdate && (
								<Button variant="contained" startIcon={<Edit2 />} onClick={onEdit}>
									Editar
								</Button>
							)}
						</Stack>
					</Grid>
				</Grid>
			</DialogActions>
		</>
	);
};

const Calendar = () => {
	const theme = useTheme();
	const matchDownSM = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));

	// Compute the responsive initial view synchronously so FullCalendar receives the
	// correct value on its very first render — before any useEffect fires.
	const responsiveInitialView = matchDownSM ? "listWeek" : "dayGridMonth";

	const [loading, setLoading] = useState<boolean>(true);
	const [guideOpen, setGuideOpen] = useState<boolean>(false);
	const [localModalOpen, setLocalModalOpen] = useState(false);
	const [isEditingEvent, setIsEditingEvent] = useState(false);
	const [isViewingEvent, setIsViewingEvent] = useState(false);
	const [linkFoldersOpen, setLinkFoldersOpen] = useState(false);

	// Estado para las carpetas disponibles
	const [availableFolders, setAvailableFolders] = useState<Folder[]>([]);
	const [loadingFolders, setLoadingFolders] = useState<boolean>(false);

	const { calendarView, selectedRange } = useSelector((state) => state.calendar);
	const { events, error: eventsError } = useSelector((state) => state.events);
	const { isConnected: isGoogleConnected } = useSelector((state) => state.googleCalendar);
	const { drawerOpen } = useSelector((state) => state.menu);

	const auth = useSelector((state) => state.auth);
	const id = auth.user?._id;

	// Team context - para cargar recursos del equipo si hay uno activo
	// isOwner: true if user is the owner of the active team (can manage Google Calendar sync)
	const { activeTeam, isTeamMode, canCreate, canUpdate, canDelete, isOwner, isAdmin, isInitialized: isTeamInitialized } = useTeam();

	// Equipos: filtro por responsable («todos», un integrante o SIN_RESPONSABLE). Usa los
	// `responsables` que el hub agrega a cada evento (los de su carpeta; sin carpeta, quien lo creó).
	// Solo owner/admin filtran por otros integrantes (12/11/2026).
	const showResponsableFilter = isTeamMode && !!activeTeam && isAdmin;
	const [responsableFilter, setResponsableFilter] = useState<string>("todos");
	const teamAssignees = useMemo(() => getTeamAssignees(activeTeam), [activeTeam]);
	useEffect(() => {
		setResponsableFilter("todos");
	}, [activeTeam?._id]);
	const visibleEvents = useMemo(
		() => (showResponsableFilter ? events.filter((ev) => eventMatchesResponsable(ev, responsableFilter)) : events),
		[events, showResponsableFilter, responsableFilter],
	);

	// Componente autónomo para manejar el modal
	const selectedEvent = useSelector((state) => {
		const { selectedEventId } = state.events;
		const { events } = state.events;
		if (selectedEventId) {
			const found = events.find((event) => event._id === selectedEventId);
			return found;
		}
		return null;
	});

	useEffect(() => {
		const fetchData = async () => {
			if (!id || id === "undefined") return;

			// Esperar a que el TeamContext esté inicializado
			if (!isTeamInitialized) return;

			// Si está en modo equipo pero aún no hay equipo activo seleccionado, esperar
			if (isTeamMode && !activeTeam?._id) return;

			setLoading(true);
			try {
				// Si hay equipo activo, cargar eventos del grupo
				// Si no, cargar eventos del usuario
				if (isTeamMode && activeTeam?._id) {
					await dispatch(getEventsByGroupId(activeTeam._id));
				} else {
					await dispatch(getEventsByUserId(id));
				}
			} catch (error) {
				console.error("Error loading events:", error);
			} finally {
				setLoading(false);
			}
		};
		fetchData();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [id, activeTeam?._id, isTeamMode, isTeamInitialized, dispatch]);

	// Mostrar snackbar cuando la carga de eventos falla
	useEffect(() => {
		if (eventsError) {
			dispatch(
				openSnackbar({
					open: true,
					message: "Error al cargar los eventos. Intentá de nuevo.",
					variant: "alert",
					alert: { color: "error" },
					close: true,
				}),
			);
		}
	}, [eventsError, dispatch]);

	// Recargar eventos cuando cambie el estado de conexión de Google Calendar
	useEffect(() => {
		// Solo recargar si hay un userId válido, TeamContext inicializado y Google Calendar se acaba de desconectar
		if (id && id !== "undefined" && !isGoogleConnected && isTeamInitialized) {
			// Pequeño delay para asegurar que el backend completó la eliminación
			const timer = setTimeout(() => {
				if (isTeamMode && activeTeam?._id) {
					dispatch(getEventsByGroupId(activeTeam._id));
				} else if (!isTeamMode) {
					dispatch(getEventsByUserId(id));
				}
			}, 500);
			return () => clearTimeout(timer);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isGoogleConnected, id, activeTeam?._id, isTeamMode, isTeamInitialized, dispatch]);

	useEffect(() => {
		const calendarEl = calendarRef.current;
		if (calendarEl) {
			const calendarApi = calendarEl.getApi();
			const newView = matchDownSM ? "listWeek" : "dayGridMonth";
			calendarApi.changeView(newView);
			dispatch(updateCalendarView(newView));
		}

		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [matchDownSM]);

	// Forzar re-renderizado cuando cambia el tamaño del contenedor
	useEffect(() => {
		const handleResize = () => {
			const calendarEl = calendarRef.current;
			if (calendarEl) {
				const calendarApi = calendarEl.getApi();
				// Forzar al calendario a recalcular su tamaño
				setTimeout(() => {
					calendarApi.updateSize();
				}, 300); // Delay para esperar que termine la animación del sidebar
			}
		};

		// Escuchar cambios de tamaño de la ventana
		window.addEventListener("resize", handleResize);

		// También escuchar cambios en el sidebar (si existe un estado global para esto)
		// Opción alternativa: usar ResizeObserver para detectar cambios en el contenedor
		const calendarApi = calendarRef.current?.getApi();
		let resizeObserver: ResizeObserver | null = null;

		if (calendarApi) {
			// Usar el elemento DOM del calendario a través de elementos específicos si es necesario
			// Por ahora, simplemente observar cambios en el documento
			resizeObserver = new ResizeObserver(() => {
				handleResize();
			});
			// Observar el elemento padre del calendario si existe
			const calendarElement = document.querySelector(".fc-daygrid") || document.querySelector(".fc-view-harness");
			if (calendarElement) {
				resizeObserver.observe(calendarElement);
			}
		}

		return () => {
			window.removeEventListener("resize", handleResize);
			if (resizeObserver) {
				resizeObserver.disconnect();
			}
		};
	}, []);

	// Actualizar el calendario cuando cambia el estado del drawer
	useEffect(() => {
		const calendarEl = calendarRef.current;
		if (calendarEl) {
			const calendarApi = calendarEl.getApi();
			// Esperar a que termine la animación del drawer
			setTimeout(() => {
				calendarApi.updateSize();
			}, 350);
		}
	}, [drawerOpen]);

	const calendarRef = useRef<FullCalendar>(null);

	// Calendario judicial (9/12/2026): feriados de la plantilla de fueros nacionales y del estudio, de fondo.
	const [rangoVisible, setRangoVisible] = useState<{ desde: string; hasta: string } | null>(null);
	const [feriados, setFeriados] = useState<DiaInhabil[]>([]);
	const [mostrarFeriados, setMostrarFeriados] = useState(() => localStorage.getItem("la.calendar.feriados") !== "0");
	const [feriadosOpen, setFeriadosOpen] = useState(false);
	const [calculadoraOpen, setCalculadoraOpen] = useState(false);
	const [feriadosAnchor, setFeriadosAnchor] = useState<HTMLElement | null>(null);
	const [masAnchor, setMasAnchor] = useState<HTMLElement | null>(null);
	const [googleOpen, setGoogleOpen] = useState(false);
	const [feriadosVersion, setFeriadosVersion] = useState(0);

	useEffect(() => {
		localStorage.setItem("la.calendar.feriados", mostrarFeriados ? "1" : "0");
	}, [mostrarFeriados]);

	// Plantilla con la que se sombrea la agenda: la que eligió la persona en este navegador o la de la cuenta.
	const [calConfig, setCalConfig] = useState<CalendarioConfig | null>(null);
	const [plantillaElegida, setPlantillaElegida] = useState<string | null>(() => localStorage.getItem("la.calendar.plantilla"));
	useEffect(() => {
		let cancel = false;
		getCalendarioConfig().then((r) => {
			if (!cancel && r.success) setCalConfig(r.data);
		});
		return () => {
			cancel = true;
		};
	}, [feriadosVersion]);
	const opcionesPlantilla = useMemo(() => opcionesDePlantilla(calConfig), [calConfig]);
	const plantillaAgenda =
		plantillaElegida && opcionesPlantilla.some((o) => o.id === plantillaElegida) ? plantillaElegida : plantillaInicial(calConfig);
	const elegirPlantilla = (id: string) => {
		localStorage.setItem("la.calendar.plantilla", id);
		setPlantillaElegida(id);
	};

	useEffect(() => {
		if (!rangoVisible || !mostrarFeriados || !calConfig) return setFeriados([]);
		let cancel = false;
		getCalendarioJudicial(rangoVisible.desde, rangoVisible.hasta, plantillaAgenda).then((r) => {
			if (!cancel && r.success) setFeriados(r.data.dias);
		});
		return () => {
			cancel = true;
		};
	}, [rangoVisible, mostrarFeriados, feriadosVersion, calConfig, plantillaAgenda]);

	const [date, setDate] = useState(new Date());

	// calendar toolbar events
	const handleDateToday = () => {
		const calendarEl = calendarRef.current;

		if (calendarEl) {
			const calendarApi = calendarEl.getApi();

			calendarApi.today();
			setDate(calendarApi.getDate());
		}
	};

	const handleViewChange = (newView: string) => {
		const calendarEl = calendarRef.current;
		if (calendarEl) {
			const calendarApi = calendarEl.getApi();
			calendarApi.changeView(newView);
			dispatch(updateCalendarView(newView));
		}
	};

	const handleDatePrev = () => {
		const calendarEl = calendarRef.current;

		if (calendarEl) {
			const calendarApi = calendarEl.getApi();

			calendarApi.prev();
			setDate(calendarApi.getDate());
		}
	};

	const handleDateNext = () => {
		const calendarEl = calendarRef.current;

		if (calendarEl) {
			const calendarApi = calendarEl.getApi();

			calendarApi.next();
			setDate(calendarApi.getDate());
		}
	};

	// calendar events
	const handleRangeSelect = (arg: DateSelectArg) => {
		const calendarEl = calendarRef.current;
		if (calendarEl) {
			const calendarApi = calendarEl.getApi();
			calendarApi.unselect();
		}

		// Al seleccionar un rango de fechas para crear un nuevo evento
		setIsEditingEvent(false);
		setIsViewingEvent(false);
		dispatch(selectEvent(null));
		dispatch(selectRange(arg.start, arg.end));
		setLocalModalOpen(true);
	};

	const handleEventSelect = (arg: EventClickArg) => {
		if (arg.event.extendedProps?.feriado) return;
		// Cuando se selecciona un evento existente, ahora lo mostramos en vista de detalles
		const eventId = arg.event.extendedProps?._id || arg.event.id;

		setIsEditingEvent(false);
		setIsViewingEvent(true);
		dispatch(selectEvent(eventId));
		setLocalModalOpen(true);
	};

	const handleEventUpdate = async ({ event }: EventResizeDoneArg | EventDropArg) => {
		try {
			const eventId = event.extendedProps?._id || event.id;
			dispatch(
				updateEvent(eventId, {
					allDay: event.allDay,
					start: event.start ? new Date(event.start) : undefined,
					end: event.end ? new Date(event.end) : undefined,
				}),
			);
		} catch (error) {}
	};

	const handleModalClose = () => {
		setLocalModalOpen(false);
		setIsViewingEvent(false);
		setIsEditingEvent(false);
		dispatch(selectEvent(null));
	};

	const handleAddEventClick = () => {
		setIsEditingEvent(false);
		setIsViewingEvent(false);
		dispatch(selectEvent(null));
		setLocalModalOpen(true);
	};

	// Onboarding (O4, 2026-09-12): el checklist del dashboard navega con
	// ?action=create y antes esta página lo ignoraba. Abre "Nuevo evento" una
	// sola vez, cuando terminó la carga inicial.
	const [searchParams, setSearchParams] = useSearchParams();
	const [onboardingActionFired, setOnboardingActionFired] = useState(false);
	useEffect(() => {
		if (onboardingActionFired || loading) return;
		if (searchParams.get("action") !== "create") return;
		setOnboardingActionFired(true);
		if (canCreate) handleAddEventClick();
		const next = new URLSearchParams(searchParams);
		next.delete("action");
		setSearchParams(next, { replace: true });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [searchParams, setSearchParams, loading, canCreate, onboardingActionFired]);

	const handleSwitchToEditMode = () => {
		setIsViewingEvent(false);
		setIsEditingEvent(true);
	};

	const handleDeleteEvent = async () => {
		if (selectedEvent?._id) {
			let googleIdToDelete: string | null = selectedEvent.googleCalendarId || null;

			// Si no tiene googleCalendarId pero está autenticado, intentar buscarlo
			if (!googleIdToDelete && googleCalendarService.isSignedIn && selectedEvent.title && selectedEvent.start) {
				googleIdToDelete = await googleCalendarService.findGoogleEventByTitleAndDate(selectedEvent.title, new Date(selectedEvent.start));

				if (googleIdToDelete) {
					// Opcionalmente, actualizar la BD con el ID encontrado
					try {
						const baseUrl = import.meta.env.VITE_BASE_URL || "http://localhost:5000";
						await axios.patch(
							`${baseUrl}/api/events/${selectedEvent._id}/google-id`,
							{ googleCalendarId: googleIdToDelete },
							{
								headers: {
									"Content-Type": "application/json",
									Authorization: `Bearer ${localStorage.getItem("token")}`,
								},
							},
						);
					} catch (err) {
						// Ignorar errores de actualización, no son críticos
					}
				}
			}

			// Si tenemos un ID de Google (original o encontrado), eliminarlo
			let googleDeleteSuccess = true;
			let googleDeleteMessage = "";

			if (googleIdToDelete && googleCalendarService.isSignedIn) {
				try {
					await googleCalendarService.deleteEvent(googleIdToDelete);
					console.log("Evento eliminado de Google Calendar exitosamente");
				} catch (error: any) {
					// Solo marcar como fallo si no es porque el evento ya fue eliminado
					if (error?.status !== 404 && error?.status !== 410) {
						console.error("Error eliminando de Google Calendar:", error);
						googleDeleteSuccess = false;
						googleDeleteMessage = " (No se pudo eliminar de Google Calendar)";
					}
					// Continuar con la eliminación local aunque falle en Google
				}
			} else if (googleIdToDelete && !googleCalendarService.isSignedIn) {
				// Tiene ID de Google pero no está conectado
				googleDeleteSuccess = false;
				googleDeleteMessage = " (Conecta Google Calendar para eliminar también de Google)";
			}

			// Eliminar de la base de datos local
			dispatch(deleteEvent(selectedEvent._id));

			// Mensaje diferenciado según el resultado
			const message = googleDeleteSuccess ? "Evento eliminado correctamente." : `Evento eliminado localmente${googleDeleteMessage}`;

			const alertColor = googleDeleteSuccess ? "success" : "warning";

			dispatch(
				openSnackbar({
					open: true,
					message,
					variant: "alert",
					alert: {
						color: alertColor,
					},
					close: false,
				}),
			);
			handleModalClose();
		}
	};

	const handleLinkEvent = () => {
		// Cargar las carpetas antes de abrir el modal
		const loadFolders = async () => {
			if (id) {
				setLoadingFolders(true);
				try {
					const result = await dispatch(getFoldersByUserId(id));
					if (result && result.success) {
						setAvailableFolders(result.folders);
					}
				} catch (error) {
					dispatch(
						openSnackbar({
							open: true,
							message: "Error al cargar las carpetas.",
							variant: "alert",
							alert: {
								color: "error",
							},
							close: true,
						}),
					);
				} finally {
					setLoadingFolders(false);
				}
			}
		};

		loadFolders();
		// Abre el modal de vinculación
		setLinkFoldersOpen(true);
	};

	const handleLinkFolders = async (folderIds: string[], folders: Folder[]) => {
		if (selectedEvent?._id) {
			try {
				// Obtiene el ID de la carpeta seleccionada (solo una)
				const folderId = folderIds.length > 0 ? folderIds[0] : null;

				// Obtiene el nombre de la carpeta de la lista de carpetas proporcionada
				let folderName = "";
				if (folderId) {
					const folder = folders.find((f) => f._id === folderId);
					folderName = folder?.folderName || "";
				}

				// Actualiza el evento con la nueva vinculación
				await dispatch(
					updateEvent(selectedEvent._id, {
						allDay: selectedEvent.allDay,
						start: selectedEvent.start,
						end: selectedEvent.end,
						title: selectedEvent.title,
						description: selectedEvent.description,
						type: selectedEvent.type,
						folderId: folderId || undefined,
						folderName,
					}),
				);

				dispatch(
					openSnackbar({
						open: true,
						message: "Evento vinculado correctamente.",
						variant: "alert",
						alert: {
							color: "success",
						},
						close: true,
					}),
				);
			} catch (error) {
				dispatch(
					openSnackbar({
						open: true,
						message: "Error al vincular el evento.",
						variant: "alert",
						alert: {
							color: "error",
						},
						close: true,
					}),
				);
			}
		}
	};

	// Componente de Skeleton para el calendario
	if (loading) {
		const isDarkSk = theme.palette.mode === "dark";
		return (
			<Stack spacing={{ xs: 1, sm: 2.5 }}>
				{/* Skeleton del header card brand — mantiene la estructura del page */}
				<Box
					sx={{
						border: `1px solid ${alpha(BRAND_BLUE, isDarkSk ? 0.18 : 0.12)}`,
						boxShadow: `0 4px 18px ${alpha(BRAND_BLUE, isDarkSk ? 0.16 : 0.08)}`,
						borderRadius: 1.5,
						px: { xs: 1.5, sm: 2.5 },
						py: { xs: 1.25, sm: 1.75 },
					}}
				>
					<Stack direction={{ xs: "column", md: "row" }} alignItems="center" spacing={{ xs: 1.25, md: 3 }}>
						<Stack direction="row" alignItems="center" spacing={1.5} sx={{ flex: { md: 1 }, width: "100%" }}>
							<Skeleton variant="rounded" width={100} height={22} />
							<Skeleton variant="text" sx={{ flex: 1 }} height={18} />
						</Stack>
						<Stack direction="row" alignItems="center" spacing={1}>
							<Skeleton variant="circular" width={18} height={18} />
							<Skeleton variant="text" width={120} height={18} />
						</Stack>
					</Stack>
				</Box>

				<Box sx={{ position: "relative" }}>
					<CalendarStyled>
						{/* Skeleton para barra superior integrada */}
						<Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2} sx={{ mb: 2 }}>
							{/* Skeleton para Google Calendar Sync - Solo para owner o modo personal */}
							{(!isTeamMode || isOwner) && (
								<Box sx={{ maxWidth: { xs: "200px", sm: "300px", md: "400px" } }}>
									<Skeleton variant="rectangular" height={36} sx={{ borderRadius: 1 }} />
								</Box>
							)}

							{/* Skeleton para controles del calendario */}
							<Stack direction="row" alignItems="center" spacing={1}>
								<Skeleton variant="circular" width={28} height={28} />
								<Skeleton variant="circular" width={28} height={28} />
								<Skeleton variant="circular" width={28} height={28} />
								<Skeleton variant="text" width={150} height={28} sx={{ mx: 2 }} />
							</Stack>

							{/* Skeleton para botones de vista y acciones */}
							<Stack direction="row" spacing={1} alignItems="center">
								<Stack direction="row" spacing={0.5}>
									<Skeleton variant="circular" width={28} height={28} />
									<Skeleton variant="circular" width={28} height={28} />
									<Skeleton variant="circular" width={28} height={28} />
								</Stack>
								<Skeleton variant="rectangular" width={1} height={24} sx={{ mx: 1 }} />
								<Skeleton variant="circular" width={40} height={40} />
								<Skeleton variant="circular" width={40} height={40} />
							</Stack>
						</Stack>

						{/* Skeleton para FullCalendar */}
						<Card sx={{ overflow: "hidden" }}>
							<Box sx={{ p: 2 }}>
								{/* Encabezados de días de la semana */}
								<Grid container sx={{ mb: 1, pb: 1, borderBottom: "1px solid", borderColor: "divider" }}>
									{["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"].map((day) => (
										<Grid item xs key={day} sx={{ textAlign: "center" }}>
											<Typography variant="subtitle2" color="text.secondary">
												{matchDownSM ? day.substring(0, 3) : day}
											</Typography>
										</Grid>
									))}
								</Grid>

								{/* Grid del calendario - 5 semanas típicamente */}
								<Grid container>
									{Array.from({ length: 35 }, (_, i) => (
										<Grid
											item
											xs={1.714}
											key={i}
											sx={{
												border: "1px solid",
												borderColor: "divider",
												minHeight: matchDownSM ? 60 : 80,
												p: 0.5,
											}}
										>
											{/* Número del día */}
											<Skeleton variant="text" width={25} height={20} sx={{ mb: 0.5 }} />

											{/* Eventos simulados */}
											{i % 3 === 0 && (
												<Skeleton
													variant="rectangular"
													height={18}
													sx={{
														mb: 0.5,
														borderRadius: 0.5,
														bgcolor: alpha(BRAND_BLUE, 0.16),
													}}
												/>
											)}
											{i % 7 === 0 && (
												<Skeleton
													variant="rectangular"
													height={18}
													sx={{
														mb: 0.5,
														borderRadius: 0.5,
														bgcolor: alpha(STALE_AMBER, 0.16),
													}}
												/>
											)}
											{i % 5 === 0 && i % 3 !== 0 && (
												<Skeleton
													variant="rectangular"
													height={18}
													sx={{
														borderRadius: 0.5,
														bgcolor: alpha(LIVE_GREEN, 0.16),
													}}
												/>
											)}
										</Grid>
									))}
								</Grid>
							</Box>
						</Card>
					</CalendarStyled>
				</Box>
			</Stack>
		);
	}

	// Preprocesar los eventos para asegurarnos de que tengan el formato correcto
	const formattedEvents = visibleEvents.map((event) => ({
		id: event._id,
		title: event.title,
		start: event.start,
		end: event.end,
		allDay: event.allDay,
		color: event.color,
		extendedProps: {
			description: event.description,
			_id: event._id,
			type: event.type,
			folderId: event.folderId,
			folderName: event.folderName,
			movementRef: event.movementRef,
			movementSource: event.movementSource,
		},
	}));

	const feriadoEvents = agruparTramos(feriados).map((t) => ({
		id: `feriado-${t.fecha}`,
		title: t.descripcion,
		start: t.fecha,
		end: addDaysStr(t.hasta, 1),
		allDay: true,
		display: "background",
		backgroundColor: t.origen === "propio" ? alpha(STALE_AMBER, 0.18) : alpha(theme.palette.grey[500], 0.16),
		extendedProps: { feriado: true, origen: t.origen, etiqueta: t.etiqueta },
	}));

	// Función para manejar eventos importados de Google Calendar
	const handleEventsImported = async (importedEvents: any[]) => {
		if (!id || id === "undefined") return;

		console.log("📥 Eventos recibidos para importar:", {
			total: importedEvents?.length || 0,
			primerosEventos: importedEvents?.slice(0, 5).map((e) => ({
				title: e.title,
				start: e.start,
				googleId: e.googleCalendarId || e.id,
				allDay: e.allDay,
			})),
		});

		const totalEvents = importedEvents.length;

		// Mostrar mensaje de inicio
		dispatch(
			openSnackbar({
				open: true,
				message: `Preparando importación de ${totalEvents} evento(s) de Google Calendar...`,
				variant: "alert",
				alert: {
					color: "info",
				},
				close: false,
			}),
		);

		// Filtrar eventos que ya existen localmente antes de intentar crearlos
		const existingGoogleIds = new Set(events.filter((e) => e.googleCalendarId).map((e) => e.googleCalendarId));

		// Preparar solo eventos que no existen localmente
		const eventsToCreate: Event[] = importedEvents
			.filter((googleEvent) => {
				const googleId = googleEvent.googleCalendarId || googleEvent.id;
				// Filtrar si ya existe por googleCalendarId
				if (googleId && existingGoogleIds.has(googleId)) {
					console.log(`Evento omitido (ya existe): ${googleEvent.title}`);
					return false;
				}
				return true;
			})
			.map((googleEvent) => ({
				title: googleEvent.title || "Sin título",
				description: googleEvent.description || "",
				type: "google", // Tipo específico para eventos de Google Calendar
				color: googleEvent.color || "#4285f4", // Color azul de Google
				allDay: googleEvent.allDay || false,
				start: googleEvent.start,
				end: googleEvent.end || googleEvent.start,
				googleCalendarId: googleEvent.googleCalendarId || googleEvent.id,
				userId: id, // Agregar el userId del contexto
			}));

		// Si todos los eventos ya existen, informar al usuario
		if (eventsToCreate.length === 0 && importedEvents.length > 0) {
			dispatch(
				openSnackbar({
					open: true,
					message: "Todos los eventos ya están sincronizados",
					variant: "alert",
					alert: {
						color: "info",
					},
					close: true,
				}),
			);
			return;
		}

		// Callback para mostrar progreso
		const handleProgress = (processed: number, total: number) => {
			const percentage = Math.round((processed / total) * 100);
			dispatch(
				openSnackbar({
					open: true,
					message: `Importando eventos... ${processed}/${total} (${percentage}%)`,
					variant: "alert",
					alert: {
						color: "info",
					},
					close: false,
				}),
			);
		};

		// Procesar todos los eventos usando el endpoint batch optimizado
		// El addBatchEvents ahora maneja automáticamente:
		// - Lotes de hasta 100 eventos
		// - Retry con backoff exponencial
		// - Respeto del header Retry-After
		// - Fallback a creación individual si es necesario
		const result = await dispatch(addBatchEvents(eventsToCreate, handleProgress));

		// Mostrar mensaje de resultado final
		const { successCount = 0, errorCount = 0, duplicatesCount = 0, createdCount } = result;
		// Los ya existentes no son errores: el índice único los rechaza al
		// reimportar un calendario que ya se había traído.
		const nuevos = createdCount ?? Math.max(0, successCount - duplicatesCount);

		if (successCount > 0 || errorCount > 0) {
			let message = "";
			let color: "success" | "warning" | "error" = "success";

			if (errorCount === 0 && nuevos === 0 && duplicatesCount > 0) {
				message = `Ya estaba todo sincronizado: ${duplicatesCount} evento(s) sin cambios`;
				color = "success";
			} else if (successCount > 0 && errorCount === 0) {
				message = `✓ Importación completada: ${nuevos} evento(s) nuevo(s)${duplicatesCount > 0 ? `, ${duplicatesCount} ya estaban` : ""}`;
				color = "success";
			} else if (successCount > 0 && errorCount > 0) {
				message = `Importación parcial: ${nuevos} nuevo(s), ${errorCount} error(es)`;
				color = "warning";
			} else {
				message = `Error en la importación: No se pudieron importar ${errorCount} evento(s)`;
				color = "error";
			}

			dispatch(
				openSnackbar({
					open: true,
					message,
					variant: "alert",
					alert: {
						color,
					},
					close: true,
				}),
			);

			// Recargar eventos después de la importación
			if (successCount > 0) {
				dispatch(getEventsByUserId(id));
			}
		} else {
			dispatch(
				openSnackbar({
					open: true,
					message: "No se encontraron eventos para importar",
					variant: "alert",
					alert: {
						color: "info",
					},
					close: true,
				}),
			);
		}
	};

	const isDark = theme.palette.mode === "dark";

	// Brand primary button — sober (no shadow, no lift), patrón de la sesión.
	const brandPrimaryButtonSx = {
		textTransform: "none",
		bgcolor: BRAND_BLUE,
		color: "#fff",
		fontWeight: 600,
		letterSpacing: "-0.005em",
		borderRadius: 1.25,
		boxShadow: "none",
		whiteSpace: "nowrap",
		flexShrink: 0,
		px: 1.5,
		transition: "background-color 0.15s ease",
		"&:hover": { bgcolor: alpha(BRAND_BLUE, 0.88), boxShadow: "none" },
	} as const;

	// Impresión de los eventos del período visible, agrupados por responsable.
	const handlePrintEvents = () => {
		const view = calendarRef.current?.getApi().view;
		const rangeStart = view?.activeStart ?? dayjs(date).startOf("month").toDate();
		const rangeEnd = view?.activeEnd ?? dayjs(date).endOf("month").toDate();
		const inRange = visibleEvents.filter((ev) => {
			const start = new Date(ev.start).getTime();
			const end = ev.end ? new Date(ev.end).getTime() : start;
			return start < rangeEnd.getTime() && end >= rangeStart.getTime();
		});
		printHtml(
			buildPrintHtml(
				buildEventsPrintDocument({
					teamName: activeTeam?.name,
					events: inRange,
					assignees: teamAssignees,
					periodLabel: view?.title || dayjs(date).format("MMMM YYYY"),
					onlyKey: responsableFilter === "todos" ? null : responsableFilter,
				}),
			),
		);
	};

	// Stat compacto del header — eventos del mes actual.
	const eventsThisMonth = visibleEvents.filter((ev) => {
		const eventDate = dayjs(ev.start);
		return eventDate.isSame(date, "month");
	}).length;

	return (
		<Stack spacing={{ xs: 1, sm: 2.5 }}>
			{/* ── HEADER DE SECCIÓN ────────────────────────────────────────── */}
			<Box
				sx={{
					position: "relative",
					overflow: "hidden",
					bgcolor: theme.palette.background.paper,
					border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.18 : 0.12)}`,
					boxShadow: `0 4px 18px ${alpha(BRAND_BLUE, isDark ? 0.16 : 0.08)}`,
					borderRadius: 1.5,
					px: { xs: 1.5, sm: 2.5 },
					py: { xs: 1.25, sm: 1.75 },
				}}
			>
				<Box
					aria-hidden
					sx={{
						display: { xs: "none", md: "block" },
						position: "absolute",
						top: "-80%",
						right: "-10%",
						width: 280,
						height: 280,
						borderRadius: "50%",
						background: `radial-gradient(circle, ${alpha(BRAND_BLUE, isDark ? 0.15 : 0.09)} 0%, transparent 65%)`,
						filter: "blur(50px)",
						pointerEvents: "none",
						zIndex: 0,
					}}
				/>
				<Box
					aria-hidden
					sx={{
						display: { xs: "none", md: "block" },
						position: "absolute",
						inset: 0,
						backgroundImage: `radial-gradient(${alpha(theme.palette.text.primary, isDark ? 0.06 : 0.04)} 1px, transparent 1px)`,
						backgroundSize: "22px 22px",
						maskImage: "radial-gradient(ellipse 50% 100% at 90% 50%, #000 0%, transparent 70%)",
						WebkitMaskImage: "radial-gradient(ellipse 50% 100% at 90% 50%, #000 0%, transparent 70%)",
						pointerEvents: "none",
						zIndex: 0,
					}}
				/>

				<Stack
					direction={{ xs: "column", md: "row" }}
					alignItems={{ xs: "stretch", md: "center" }}
					spacing={{ xs: 1.25, md: 3 }}
					sx={{ position: "relative", zIndex: 1 }}
				>
					<Stack
						direction="row"
						alignItems="center"
						spacing={1.5}
						sx={{ flex: { md: 1 }, minWidth: 0, display: { xs: "none", md: "flex" } }}
					>
						<Box
							sx={{
								display: "inline-flex",
								alignItems: "center",
								px: 1.25,
								py: 0.4,
								borderRadius: 1,
								bgcolor: alpha(BRAND_BLUE, isDark ? 0.16 : 0.08),
								border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.32 : 0.2)}`,
								flexShrink: 0,
							}}
						>
							<Typography
								sx={{
									fontSize: "0.68rem",
									fontWeight: 600,
									letterSpacing: "0.14em",
									textTransform: "uppercase",
									color: BRAND_BLUE,
									fontVariantNumeric: "tabular-nums",
								}}
							>
								Calendario
							</Typography>
						</Box>
						<Typography sx={{ fontSize: "0.875rem", color: "text.secondary", lineHeight: 1.5, textWrap: "pretty" }}>
							Audiencias, vencimientos y reuniones de tus expedientes en un solo lugar.
						</Typography>
					</Stack>

					{/* Stat compacto: eventos del mes actual */}
					<Stack
						direction="row"
						alignItems="center"
						spacing={1.25}
						sx={{
							flexShrink: 0,
							pl: { md: 2 },
							borderLeft: { md: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.16 : 0.1)}` },
						}}
					>
						<CalendarIcon variant="Bulk" size={18} style={{ color: BRAND_BLUE, flexShrink: 0 }} />
						<Stack direction="row" alignItems="baseline" spacing={0.5}>
							<Typography sx={{ fontSize: "0.875rem", fontWeight: 600, color: "text.primary", fontVariantNumeric: "tabular-nums" }}>
								{eventsThisMonth}
							</Typography>
							<Typography sx={{ fontSize: "0.78rem", color: "text.secondary" }}>
								{eventsThisMonth === 1 ? "evento este mes" : "eventos este mes"}
							</Typography>
						</Stack>
					</Stack>
				</Stack>
			</Box>

			<Box sx={{ position: "relative" }}>
				<CalendarStyled
					sx={
						mostrarFeriados
							? {
									// Sábados y domingos son inhábiles: mismo gris que los feriados de la plantilla.
									"& .fc-daygrid-day.fc-day-sat, & .fc-daygrid-day.fc-day-sun, & .fc-timegrid-col.fc-day-sat, & .fc-timegrid-col.fc-day-sun":
										{ backgroundColor: alpha(theme.palette.grey[500], 0.16) },
							  }
							: undefined
					}
				>
					{/* Barra del calendario (rediseño 10/12/2026): navegación y vista a la izquierda; a la derecha solo las
					    acciones de uso diario. Los feriados se agrupan en un menú y lo ocasional (Google Calendar, imprimir,
					    guía) va en «Más». */}
					<Stack
						direction={{ xs: "column", md: "row" }}
						justifyContent="space-between"
						alignItems={{ xs: "stretch", md: "center" }}
						spacing={1.5}
						sx={{ mb: 2 }}
					>
						{/* Navegación, fecha y vista */}
						<Stack direction="row" alignItems="center" spacing={0.5} sx={{ minWidth: 0 }}>
							<IconButton onClick={handleDatePrev} size="small" aria-label="Período anterior" data-testid="calendar-prev-btn">
								<ArrowLeft2 size={18} />
							</IconButton>
							<IconButton onClick={handleDateNext} size="small" aria-label="Período siguiente" data-testid="calendar-next-btn">
								<ArrowRight2 size={18} />
							</IconButton>
							<Button
								onClick={handleDateToday}
								size="small"
								color="secondary"
								data-testid="calendar-today-btn"
								sx={{ textTransform: "none", minWidth: 0, px: 1, fontWeight: 500 }}
							>
								Hoy
							</Button>
							<Typography
								variant={matchDownSM ? "body1" : "h6"}
								color="textPrimary"
								data-testid="calendar-month-title"
								sx={{ fontWeight: 600, pl: { xs: 0.5, sm: 1 }, whiteSpace: "nowrap", flex: { xs: 1, md: "none" } }}
							>
								{dayjs(date).format(matchDownSM ? "MMM YYYY" : "MMMM YYYY")}
							</Typography>
							{!matchDownSM && (
								<Stack
									direction="row"
									sx={{ ml: 1.5, p: 0.25, borderRadius: 1.25, bgcolor: alpha(BRAND_BLUE, isDark ? 0.1 : 0.05) }}
									role="group"
									aria-label="Vista del calendario"
								>
									{[
										{ label: "Mes", value: "dayGridMonth" },
										{ label: "Semana", value: "timeGridWeek" },
										{ label: "Día", value: "timeGridDay" },
									].map((viewOption) => {
										const isActive = viewOption.value === calendarView;
										return (
											<Button
												key={viewOption.value}
												size="small"
												onClick={() => handleViewChange(viewOption.value)}
												aria-pressed={isActive}
												data-testid={`calendar-view-${viewOption.value}`}
												sx={{
													textTransform: "none",
													minWidth: 0,
													px: 1.25,
													py: 0.25,
													fontSize: "0.8125rem",
													fontWeight: isActive ? 600 : 500,
													color: isActive ? BRAND_BLUE : "text.secondary",
													bgcolor: isActive ? "background.paper" : "transparent",
													boxShadow: isActive ? `0 0 0 1px ${alpha(BRAND_BLUE, 0.25)}` : "none",
													"&:hover": { bgcolor: isActive ? "background.paper" : alpha(BRAND_BLUE, isDark ? 0.12 : 0.08) },
												}}
											>
												{viewOption.label}
											</Button>
										);
									})}
								</Stack>
							)}
						</Stack>

						{/* Filtro y acciones */}
						<Stack
							direction="row"
							alignItems="center"
							justifyContent={{ xs: "space-between", md: "flex-end" }}
							sx={{ flexWrap: "wrap", gap: 1 }}
						>
							{/* Equipos: filtro por responsable */}
							{showResponsableFilter && (
								<Select
									size="small"
									value={responsableFilter}
									onChange={(e) => setResponsableFilter(String(e.target.value))}
									inputProps={{ "aria-label": "Filtrar eventos por responsable" }}
									renderValue={(value) =>
										value === "todos"
											? "Responsable: todos"
											: value === SIN_RESPONSABLE
											? "Sin responsable"
											: teamAssignees.find((a) => a.id === value)?.name || "Miembro"
									}
									data-testid="calendar-responsable-filter"
									sx={{
										minWidth: { xs: 120, sm: 170 },
										maxWidth: { xs: "none", sm: 220 },
										flex: { xs: 1, sm: "none" },
										"& .MuiSelect-select": { py: "5px", fontSize: "0.8125rem", fontWeight: 500 },
									}}
								>
									<MenuItem value="todos">Todos</MenuItem>
									{teamAssignees.map((a) => (
										<MenuItem key={a.id} value={a.id}>
											{a.name}
											{a.isOwner ? " · Propietario" : ""}
										</MenuItem>
									))}
									<MenuItem value={SIN_RESPONSABLE}>Sin responsable</MenuItem>
								</Select>
							)}

							{/* Feriados: mostrar u ocultar, con qué calendario, y administrarlos */}
							<Button
								variant="outlined"
								color="secondary"
								size="small"
								startIcon={
									matchDownSM ? undefined : (
										<Flag size={16} variant={mostrarFeriados ? "Bulk" : "Linear"} color={mostrarFeriados ? BRAND_BLUE : undefined} />
									)
								}
								endIcon={matchDownSM ? undefined : <ArrowDown2 size={14} />}
								onClick={(e) => setFeriadosAnchor(e.currentTarget)}
								aria-haspopup="menu"
								aria-expanded={Boolean(feriadosAnchor)}
								aria-label="Feriados"
								data-testid="calendar-feriados-btn"
								sx={{ textTransform: "none", whiteSpace: "nowrap", flexShrink: 0, minWidth: matchDownSM ? 0 : undefined }}
							>
								{matchDownSM ? (
									<Flag size={18} variant={mostrarFeriados ? "Bulk" : "Linear"} color={mostrarFeriados ? BRAND_BLUE : undefined} />
								) : (
									"Feriados"
								)}
							</Button>
							<Menu
								anchorEl={feriadosAnchor}
								open={Boolean(feriadosAnchor)}
								onClose={() => setFeriadosAnchor(null)}
								slotProps={{ paper: { sx: { minWidth: 290, maxWidth: 340 } } }}
							>
								<MenuItem onClick={() => setMostrarFeriados((v) => !v)} data-testid="calendar-feriados-toggle">
									<ListItemText primary="Mostrar en la agenda" secondary="Sombrea feriados, ferias y fines de semana" />
									<Switch
										edge="end"
										size="small"
										checked={mostrarFeriados}
										inputProps={{ "aria-label": "Mostrar los feriados en la agenda" }}
									/>
								</MenuItem>
								<Divider />
								<ListSubheader sx={{ lineHeight: "32px", bgcolor: "transparent" }}>Calendario</ListSubheader>
								{opcionesPlantilla.map((o) => (
									<MenuItem
										key={o.id}
										selected={mostrarFeriados && o.id === plantillaAgenda}
										disabled={!mostrarFeriados || !calConfig}
										onClick={() => {
											elegirPlantilla(o.id);
											setFeriadosAnchor(null);
										}}
										data-testid={`calendar-plantilla-${o.id}`}
										sx={{ fontSize: "0.875rem" }}
									>
										{o.nombre}
									</MenuItem>
								))}
								<Divider />
								<MenuItem
									onClick={() => {
										setFeriadosAnchor(null);
										setFeriadosOpen(true);
									}}
									data-testid="calendar-feriados-admin"
								>
									<ListItemIcon sx={{ minWidth: 30 }}>
										<Setting2 size={16} />
									</ListItemIcon>
									<ListItemText primary="Administrar feriados…" />
								</MenuItem>
							</Menu>

							<Tooltip title="Calcular el vencimiento de un plazo en días hábiles o corridos">
								<Button
									variant="outlined"
									color="secondary"
									size="small"
									startIcon={matchDownSM ? undefined : <Calculator size={16} />}
									onClick={() => setCalculadoraOpen(true)}
									aria-label="Calcular plazo"
									data-testid="calendar-calculadora-btn"
									sx={{ textTransform: "none", whiteSpace: "nowrap", flexShrink: 0, minWidth: matchDownSM ? 0 : undefined }}
								>
									{matchDownSM ? <Calculator size={18} /> : "Calcular plazo"}
								</Button>
							</Tooltip>

							{canCreate && (
								<Button
									variant="contained"
									startIcon={matchDownSM ? undefined : <Add variant="Bulk" size={18} />}
									onClick={handleAddEventClick}
									size="small"
									aria-label="Nuevo evento"
									sx={{ ...brandPrimaryButtonSx, ...(matchDownSM ? { minWidth: 0, px: 1 } : {}) }}
									data-testid="calendar-add-btn"
								>
									{matchDownSM ? <Add variant="Bulk" size={20} /> : "Nuevo evento"}
								</Button>
							)}

							{/* Lo ocasional */}
							<Tooltip title="Más opciones">
								<IconButton
									size="small"
									onClick={(e) => setMasAnchor(e.currentTarget)}
									aria-label="Más opciones"
									aria-haspopup="menu"
									data-testid="calendar-mas-btn"
								>
									<More size={20} />
								</IconButton>
							</Tooltip>
							<Menu anchorEl={masAnchor} open={Boolean(masAnchor) && !googleOpen} onClose={() => setMasAnchor(null)}>
								{(!isTeamMode || isOwner) && (
									<MenuItem onClick={() => setGoogleOpen(true)} data-testid="calendar-google-btn">
										<ListItemIcon sx={{ minWidth: 30 }}>
											<Google size={16} />
										</ListItemIcon>
										<ListItemText primary="Google Calendar" secondary="Vincular y sincronizar" />
									</MenuItem>
								)}
								{showResponsableFilter && (
									<MenuItem
										onClick={() => {
											setMasAnchor(null);
											handlePrintEvents();
										}}
										data-testid="calendar-print-btn"
									>
										<ListItemIcon sx={{ minWidth: 30 }}>
											<Printer size={16} />
										</ListItemIcon>
										<ListItemText primary="Imprimir por responsable" secondary="Los eventos del período en pantalla" />
									</MenuItem>
								)}
								<MenuItem
									onClick={() => {
										setMasAnchor(null);
										setGuideOpen(true);
									}}
									data-testid="calendar-guide-btn"
								>
									<ListItemIcon sx={{ minWidth: 30 }}>
										<InfoCircle size={16} />
									</ListItemIcon>
									<ListItemText primary="Guía del calendario" />
								</MenuItem>
							</Menu>
							{/* Google Calendar: siempre montado (mantiene la sincronización), visible solo al abrirlo. */}
							{(!isTeamMode || isOwner) && (
								<Popover
									open={googleOpen}
									anchorEl={masAnchor}
									keepMounted
									onClose={() => {
										setGoogleOpen(false);
										setMasAnchor(null);
									}}
									anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
									transformOrigin={{ vertical: "top", horizontal: "right" }}
									slotProps={{ paper: { sx: { p: 1.5, width: 360, maxWidth: "calc(100vw - 32px)" } } }}
								>
									<GoogleCalendarSync localEvents={events} onEventsImported={handleEventsImported} />
								</Popover>
							)}
						</Stack>
					</Stack>

					<FullCalendar
						weekends
						editable={canUpdate}
						droppable={canCreate}
						selectable={canCreate}
						events={[...formattedEvents, ...feriadoEvents] as EventSourceInput}
						datesSet={(arg) => {
							const desde = toDayStr(arg.start);
							const hasta = toDayStr(new Date(arg.end.getTime() - 86400000));
							setRangoVisible((prev) => (prev && prev.desde === desde && prev.hasta === hasta ? prev : { desde, hasta }));
						}}
						ref={calendarRef}
						rerenderDelay={10}
						initialDate={date}
						initialView={responsiveInitialView}
						dayMaxEventRows={4}
						eventDisplay="block"
						headerToolbar={false}
						allDayMaintainDuration
						eventResizableFromStart={canUpdate}
						select={canCreate ? handleRangeSelect : undefined}
						eventDrop={canUpdate ? handleEventUpdate : undefined}
						eventClick={handleEventSelect}
						eventResize={canUpdate ? handleEventUpdate : undefined}
						locale={esLocale}
						// En desktop: altura constraineada al viewport — el calendario
						// scrollea internamente sus celdas (vía dayMaxEvents) en vez de
						// expandirse infinitamente y empujar el page hacia abajo.
						// En mobile: auto para no romper el scroll vertical natural.
						height={matchDownSM ? "auto" : "calc(100vh - 340px)"}
						dayMaxEvents
						fixedWeekCount={false}
						showNonCurrentDates={false}
						plugins={[listPlugin, dayGridPlugin, timelinePlugin, timeGridPlugin, interactionPlugin]}
						eventContent={(eventArg) => {
							if (eventArg.event.extendedProps?.feriado) {
								return (
									<Tooltip title={`${eventArg.event.extendedProps.etiqueta}: ${eventArg.event.title}`} placement="top" arrow>
										<Typography
											variant="caption"
											sx={{
												display: "block",
												position: "absolute",
												left: 0,
												right: 0,
												bottom: 2,
												px: 0.5,
												fontSize: "0.68rem",
												fontStyle: "normal",
												color: eventArg.event.extendedProps.origen === "propio" ? STALE_AMBER : "text.secondary",
												whiteSpace: "nowrap",
												overflow: "hidden",
												textOverflow: "ellipsis",
											}}
										>
											{eventArg.event.title}
										</Typography>
									</Tooltip>
								);
							}
							const title = eventArg.event.title;
							// timeText can be empty for all-day events; only render when present
							const time = eventArg.timeText;
							// Marcador para vencimientos vinculados a un movimiento judicial.
							const hasMovement = Boolean(eventArg.event.extendedProps?.movementRef);
							return (
								<Tooltip title={hasMovement ? `${title} · vinculado a un movimiento` : title} placement="top" arrow>
									<Box
										sx={{
											display: "flex",
											alignItems: "center",
											width: "100%",
											overflow: "hidden",
											px: 0.5,
										}}
									>
										{hasMovement && (
											<Box component="span" sx={{ flexShrink: 0, mr: 0.4, display: "inline-flex", alignItems: "center" }}>
												<DocumentText size={11} variant="Bold" />
											</Box>
										)}
										{time && (
											<Typography
												component="span"
												variant="caption"
												sx={{
													flexShrink: 0,
													mr: 0.5,
													fontWeight: 600,
												}}
											>
												{time}
											</Typography>
										)}
										<Typography
											component="span"
											variant="caption"
											sx={{
												overflow: "hidden",
												textOverflow: "ellipsis",
												whiteSpace: "nowrap",
												display: "block",
											}}
										>
											{title}
										</Typography>
									</Box>
								</Tooltip>
							);
						}}
						noEventsContent={
							<Box
								sx={{
									display: "flex",
									flexDirection: "column",
									alignItems: "center",
									justifyContent: "center",
									height: "100%",
									p: 3,
								}}
							>
								<Typography variant="h5" color="textSecondary" sx={{ mb: 1 }}>
									No hay eventos programados
								</Typography>
								<Typography variant="body2" color="textSecondary">
									Haga clic en un día para agregar un nuevo evento o use el botón "+" para crear uno rápidamente.
								</Typography>
							</Box>
						}
					/>
				</CalendarStyled>

				{/* Dialog manejado localmente */}
				<ResponsiveDialog
					maxWidth="md"
					TransitionComponent={PopupTransition}
					fullWidth
					onClose={handleModalClose}
					open={localModalOpen}
					sx={{ "& .MuiDialog-paper": { p: 0, bgcolor: "background.paper" } }}
				>
					{isViewingEvent ? (
						<EventDetailsView
							event={selectedEvent}
							onClose={handleModalClose}
							onEdit={handleSwitchToEditMode}
							onDelete={handleDeleteEvent}
							onLink={handleLinkEvent}
							canUpdate={canUpdate}
							canDelete={canDelete}
						/>
					) : (
						<AddEventForm event={isEditingEvent ? selectedEvent : null} range={selectedRange} onCancel={handleModalClose} userId={id} />
					)}
				</ResponsiveDialog>

				{/* Guía del Calendario */}
				<GuideCalendar open={guideOpen} onClose={() => setGuideOpen(false)} />

				<FeriadosJudicialesDialog
					open={feriadosOpen}
					onClose={() => setFeriadosOpen(false)}
					onChanged={() => setFeriadosVersion((v) => v + 1)}
				/>
				<CalculadoraPlazoDialog
					plantillaPreferida={mostrarFeriados ? plantillaAgenda : undefined}
					open={calculadoraOpen}
					onClose={() => setCalculadoraOpen(false)}
					onOpenFeriados={() => setFeriadosOpen(true)}
				/>

				{/* Modal para vincular evento a carpetas */}
				<LinkFoldersModal
					open={linkFoldersOpen}
					onClose={() => setLinkFoldersOpen(false)}
					event={selectedEvent || null}
					onLink={handleLinkFolders}
					availableFolders={availableFolders}
					loadingFolders={loadingFolders}
				/>
			</Box>
		</Stack>
	);
};

export default Calendar;
