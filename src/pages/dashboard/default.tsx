import React from "react";
// material-ui
import { isDevReview } from "utils/devReview";
import { lazy, Suspense, useState, useEffect, useMemo, useCallback, useRef } from "react";
import { alpha } from "@mui/material/styles";
import { Grid, Stack, Typography, Snackbar, Alert, Skeleton, Fade, CircularProgress, Box } from "@mui/material";

// project-imports
import EcommerceDataCard from "components/cards/statistics/WidgetDataCard";
import BarsDataWidget from "sections/widget/chart/BarsDataWidget";
import ErrorStateCard from "components/ErrorStateCard";
import OnboardingChecklist, { useJudicialConnectionState } from "components/cards/OnboardingChecklist";
import PrimeraCausa from "components/cards/PrimeraCausa";

import RepeatCustomerRate from "sections/widget/chart/FoldersDataRate";
import FinancialWidget from "sections/widget/chart/FinancialWidget";
import ActiveFoldersWidget from "sections/widget/chart/ActiveFoldersWidget";

import AssignUsers from "sections/widget/chart/TaskWidget";
import UpcomingMovementEventsWidget from "sections/widget/chart/UpcomingMovementEventsWidget";
import StorageWidget from "sections/widget/chart/StorageWidget";
import ResourceUsageWidget from "sections/widget/chart/ResourceUsageWidget";
import ActividadPropiaWidget from "sections/widget/chart/ActividadPropiaWidget";

// assets
import { Calendar, CloudChange } from "iconsax-react";
import WelcomeBanner from "sections/dashboard/default/WelcomeBanner";
import FirstSyncBanner from "sections/dashboard/default/FirstSyncBanner";
import { useSelector, dispatch } from "store";
import { getUnifiedStats } from "store/reducers/unifiedStats";
import { DashboardStats } from "types/unified-stats";
import ApiService, { OnboardingSignals, OnboardingStatus } from "store/reducers/ApiService";
import { BRAND_BLUE } from "themes/dashboardTokens";

// hooks
import { useNavigate, useSearchParams } from "react-router-dom";
import { useEffectiveUser } from "hooks/useEffectiveUser";
import { useTeam } from "contexts/TeamContext";
import { readTeamHint } from "utils/teamHint";
import { useUpcomingDeadlines } from "hooks/useUpcomingDeadlines";

// Oferta de la app (Android y computadora), cargada aparte. Se pide junto con la página: pedida al renderizar,
// llegaba con las tarjetas ya pintadas y las empujaba hacia abajo.
const dashboardAppCardChunk = import("components/app-download/DashboardAppCard");
const DashboardAppCard = lazy(() => dashboardAppCardChunk);

// Key para sessionStorage (evitar multiples incrementos por sesion)
const ONBOARDING_SESSION_KEY = "onboarding_session_checked";

// Key para el override de la vista del banner (solo admin, ver useEffect abajo)
const ONBOARDING_OVERRIDE_KEY = "dashboard_onboarding_override";

// ==============================|| DASHBOARD - DEFAULT ||============================== //

/** Grid item que estira su tarjeta al alto de la fila. */
const igualAltura = { display: "flex", "& > *": { flex: 1, minWidth: 0 } } as const;

const DashboardDefault = () => {
	// El widget de presentaciones PJN solo se muestra con credencial PJN con bandeja: la fila 2 se acomoda según eso.
	const [hayPresentacionesPjn, setHayPresentacionesPjn] = useState(false);
	const navigate = useNavigate();

	// Override de la vista del WelcomeBanner para preview/dev. Solo lo usan
	// usuarios ADMIN_ROLE. Persiste en sessionStorage entre refreshes/navegación
	// dentro de la sesión del tab.
	//   ?onboarding=force → fuerza el hero onboarding
	//   ?onboarding=skip  → fuerza el billboard default
	//   ?onboarding=primera → muestra la pantalla "Primera causa" aunque la cuenta tenga carpetas (revisión)
	//   ?onboarding=clear → limpia el override
	//   sin param          → usa el override de sessionStorage si existe, o el estado real
	const [searchParams, setSearchParams] = useSearchParams();
	// ?conectar=pjn|scba: el registro de un clic desde el correo aterriza acá y abre directo «Conectar mi cuenta».
	const conectarParam = searchParams.get("conectar");
	const conectarDesdeEnlace = conectarParam === "pjn" || conectarParam === "scba" ? conectarParam : null;
	const [onboardingOverride, setOnboardingOverride] = useState<"force" | "skip" | "primera" | null>(() => {
		if (typeof window === "undefined") return null;
		const stored = sessionStorage.getItem(ONBOARDING_OVERRIDE_KEY);
		return stored === "force" || stored === "skip" || stored === "primera" ? stored : null;
	});

	const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: "error" | "success" }>({
		open: false,
		message: "",
		severity: "error",
	});

	// Estado de onboarding obtenido del backend
	const [onboardingStatus, setOnboardingStatus] = useState<OnboardingStatus | null>(null);
	const [onboardingSignals, setOnboardingSignals] = useState<OnboardingSignals | null>(null);
	const [onboardingLoading, setOnboardingLoading] = useState(true);
	const [isDismissing, setIsDismissing] = useState(false);

	// Ref para evitar doble fetch
	const onboardingFetched = useRef(false);

	const user = useSelector((state) => state.auth.user);
	const personalUserId = user?._id; // For personal features like onboarding
	const isAdmin = user?.role === "ADMIN_ROLE";

	// Get effective user for team-aware data fetching
	const { effectiveUserId, isReady: isTeamReady } = useEffectiveUser();
	const { isInitialized: isTeamsInitialized, isTeamMode, isAdmin: isTeamManager, activeTeam, userRole } = useTeam();
	// Integrante de un equipo que no es titular ni administrador (9/12/2026): no le corresponden la guía de inicio
	// de una cuenta nueva ni los widgets del plan (no puede mejorarlo); si ve solo lo suyo, tampoco las analíticas
	// del estudio (el hub responde `restricted`).
	const isTeamMember = isTeamMode && !isTeamManager;
	const statsRestricted = useSelector((state) => state.unifiedStats.restricted) === "propio";
	const lastFetchedUserId = useSelector((state) => state.unifiedStats.lastFetchedUserId);

	// Fuente de verdad EN VIVO de los vencimientos — compartida con el widget de
	// lista y la card de Vencimientos 7/15/30. La KPI "Próximos vencimientos" de
	// abajo lee de acá (antes leía dashboardData.deadlines.nextWeek, que estaba
	// cacheado 24 h y bugueado a 0 por un mismatch de claves en el backend).
	const { counts: deadlineCounts } = useUpcomingDeadlines();

	// Sync del query param al sessionStorage + state. Solo admin.
	useEffect(() => {
		if (!isAdmin) return;
		const param = searchParams.get("onboarding");
		if (param === "force" || param === "skip" || param === "primera") {
			sessionStorage.setItem(ONBOARDING_OVERRIDE_KEY, param);
			if (param === "primera") {
				// Revisión: vuelve a mostrarla aunque se haya tocado "Explorar la app primero"
				sessionStorage.removeItem("primera_causa_skip");
				setFirstCausaSkipped(false);
			}
			setOnboardingOverride(param);
		} else if (param === "clear") {
			sessionStorage.removeItem(ONBOARDING_OVERRIDE_KEY);
			setOnboardingOverride(null);
			// Limpia el param de la URL así no se re-aplica al refrescar
			searchParams.delete("onboarding");
			setSearchParams(searchParams, { replace: true });
		}
	}, [searchParams, isAdmin, setSearchParams]);

	const clearOnboardingOverride = () => {
		sessionStorage.removeItem(ONBOARDING_OVERRIDE_KEY);
		setOnboardingOverride(null);
		searchParams.delete("onboarding");
		setSearchParams(searchParams, { replace: true });
	};

	// Obtener datos del store unificado
	const { data: unifiedData, isLoading, error, lastUpdated, isInitialized } = useSelector((state) => state.unifiedStats);
	const dashboardData = unifiedData?.dashboard || null;

	// Cargar estado de onboarding del backend. Onboarding es una feature
	// personal, usa personalUserId. La primera llamada de la sesión del navegador
	// cuenta como sesión de onboarding (incrementa el contador); al volver al
	// dashboard dentro de la misma sesión (después de crear un contacto, vincular
	// una causa, etc.) se usa `peek` para refrescar estado y señales sin contarla.
	// Antes se servía el cache de sessionStorage y los steps quedaban viejos.
	useEffect(() => {
		const fetchOnboarding = async () => {
			if (!personalUserId || onboardingFetched.current) return;

			// Marcar como fetched para evitar dobles llamadas
			onboardingFetched.current = true;

			const sessionKey = `${ONBOARDING_SESSION_KEY}_${personalUserId}`;
			const dataKey = `onboarding_data_${personalUserId}`;
			const sessionChecked = !!sessionStorage.getItem(sessionKey);

			try {
				setOnboardingLoading(true);
				const response = (await ApiService.getOnboardingStatus({ peek: sessionChecked })) as any;
				if (response.success && response.onboarding) {
					setOnboardingStatus(response.onboarding);
					setOnboardingSignals(response.signals || null);
					sessionStorage.setItem(sessionKey, "true");
					sessionStorage.setItem(dataKey, JSON.stringify(response.onboarding));
				}
			} catch (err) {
				console.error("Error al obtener estado de onboarding:", err);
				// Sin backend: usar el último estado conocido de la sesión (sin señales)
				const cachedData = sessionStorage.getItem(dataKey);
				if (cachedData) setOnboardingStatus(JSON.parse(cachedData));
			} finally {
				setOnboardingLoading(false);
			}
		};

		fetchOnboarding();
	}, [personalUserId]);

	// Determinar si mostrar onboarding.
	// Cambio vs versión anterior: ya NO se apaga por umbral de sesiones ni por
	// "ya creó una carpeta". El checklist nuevo (OnboardingChecklist) tiene 4
	// pasos y el principal — vincular cuenta del Poder Judicial — recién aparece
	// recién después de crear la primera carpeta. Se oculta solo cuando:
	//   1. El user lo dismissa explícitamente (link "Ocultar guía"), o
	//   2. El backend marca onboardingComplete=true (al alcanzar 4/4 el componente
	//      lo dispara via ApiService.updateOnboarding({step: 'first_feature'})).
	const showOnboarding = useMemo(() => {
		if (isTeamMember) return false;
		// Override (state hidratado desde sessionStorage + query param) — solo admin.
		if (isAdmin) {
			if (onboardingOverride === "force") return true;
			if (onboardingOverride === "skip") return false;
		}

		// Mientras no se sabe, no: si las estadísticas llegan primero, el esqueleto del saludo se iba y volvía.
		if (onboardingLoading) {
			return false;
		}

		if (onboardingStatus?.onboardingComplete || onboardingStatus?.dismissed) {
			return false;
		}

		if (!dashboardData) {
			return false;
		}

		return true;
	}, [onboardingStatus, onboardingLoading, dashboardData, onboardingOverride, isAdmin, isTeamMember]);

	// Estado combinado de carga (ambos deben estar listos)
	const isFullyLoading = isLoading || onboardingLoading;

	const hasFolders = (dashboardData?.folders?.total || 0) > 0;

	// Estado de cred judicial (PJN/SCBA/MEV). Skip si el onboarding no se va a
	// mostrar — evita requests inútiles en cada carga del dashboard del user
	// que ya completó/dismissó el flow. Se basa en showOnboarding (y no en
	// complete/dismissed) para que la vista forzada de admin también lo consulte.
	// Primer minuto (2026-10-13): sin carpetas, en lugar del checklist se muestra
	// PrimeraCausa (una sola acción: cargar una causa por número). Queda "enganchada"
	// una vez mostrada para que el resultado de la búsqueda no desaparezca cuando
	// el dashboard se recarga con la carpeta nueva. "Explorar la app primero" la
	// saltea en esta sesión del navegador.
	const [firstCausaSkipped, setFirstCausaSkipped] = useState<boolean>(() => {
		try {
			return sessionStorage.getItem("primera_causa_skip") === "1";
		} catch {
			return false;
		}
	});
	const [firstCausaLatched, setFirstCausaLatched] = useState(false);
	const forceFirstCausa = (isAdmin && onboardingOverride === "primera") || isDevReview();
	const firstCausaEligible =
		(forceFirstCausa || showOnboarding) &&
		(forceFirstCausa || !hasFolders) &&
		!firstCausaSkipped &&
		!isFullyLoading &&
		!error &&
		!!dashboardData;
	useEffect(() => {
		if (firstCausaEligible) setFirstCausaLatched(true);
	}, [firstCausaEligible]);
	const showFirstCausa = firstCausaLatched && !firstCausaSkipped;
	const handleSkipFirstCausa = useCallback(() => {
		try {
			sessionStorage.setItem("primera_causa_skip", "1");
		} catch {
			/* sin storage: se saltea igual en memoria */
		}
		setFirstCausaSkipped(true);
	}, []);

	const skipJudicialFetch = !showOnboarding || onboardingLoading || showFirstCausa || (!hasFolders && !firstCausaSkipped);
	const judicialState = useJudicialConnectionState(skipJudicialFetch);

	// Nombre del usuario para el banner
	const userName = user?.firstName || user?.name?.split(" ")[0] || "";

	// Funcion para descartar el onboarding
	const handleDismissOnboarding = useCallback(async () => {
		try {
			setIsDismissing(true);
			const response = (await ApiService.dismissOnboarding()) as any;
			if (response.success && response.onboarding) {
				// Actualizar estado local
				setOnboardingStatus(response.onboarding);
				// Actualizar cache en sessionStorage
				if (personalUserId) {
					sessionStorage.setItem(`onboarding_data_${personalUserId}`, JSON.stringify(response.onboarding));
				}
				setSnackbar({
					open: true,
					message: "No volverás a ver esta guía de inicio",
					severity: "success",
				});
			}
		} catch (err) {
			console.error("Error al descartar onboarding:", err);
			setSnackbar({
				open: true,
				message: "Error al actualizar preferencias",
				severity: "error",
			});
		} finally {
			setIsDismissing(false);
		}
	}, [personalUserId]);

	// Cargar datos del dashboard usando el store unificado
	// Usa effectiveUserId (owner's userId en modo equipo) para mostrar datos del equipo.
	// Si el usuario nunca tuvo equipos (pista local "none" o sin pista en cuentas nuevas
	// que aún no cargaron sus equipos), no se espera a `getUserTeams`: se piden ya los
	// datos personales en paralelo. Si luego resulta tener equipo, effectiveUserId cambia
	// y se vuelve a pedir con el userId correcto (lastFetchedUserId !== effectiveUserId).
	// Con pista "teams" se espera al equipo como antes (evita mostrar datos personales).
	useEffect(() => {
		if (!effectiveUserId) return;
		const teamHint = readTeamHint(personalUserId);
		const optimistic = !isTeamReady && !isTeamsInitialized && teamHint !== "teams";
		if (!isTeamReady && !optimistic) return;
		if (!isInitialized || lastFetchedUserId !== effectiveUserId) {
			dispatch(getUnifiedStats(effectiveUserId, "dashboard,folders"));
		}
	}, [effectiveUserId, isTeamReady, isTeamsInitialized, isInitialized, lastFetchedUserId, personalUserId]);

	// userStats (widget de almacenamiento) ya se pide una sola vez en ServerContext al
	// iniciar sesión / validar la sesión; antes se repetía acá.

	// Manejar errores
	useEffect(() => {
		if (error) {
			setSnackbar({ open: true, message: error, severity: "error" });
		}
	}, [error]);

	// Funcion para cerrar el snackbar
	const handleCloseSnackbar = () => {
		setSnackbar((prev) => ({ ...prev, open: false }));
	};

	const calculateTrend = (dataKey: keyof DashboardStats["trends"]) => {
		// Verificar si dashboardData existe
		const trendData = dashboardData?.trends?.[dataKey];

		// Check if trendData is an array with at least 2 items
		if (!dashboardData || !dashboardData.trends || !trendData || !Array.isArray(trendData) || trendData.length < 2) {
			return { direction: "up", percentage: 0 };
		}

		const currentMonth = trendData[0].count;
		const previousMonth = trendData[1].count;

		if (previousMonth === 0) return { direction: "up", percentage: 100 };

		// Calcular el porcentaje de cambio como numero
		const changePercentageValue = ((currentMonth - previousMonth) / previousMonth) * 100;
		// Formatear para mostrar
		const changePercentageFormatted = changePercentageValue.toFixed(1);

		// Determinar la direccion usando el valor numerico
		const direction = changePercentageValue >= 0 ? "up" : "down";

		return {
			direction,
			percentage: Math.abs(parseFloat(changePercentageFormatted)),
		};
	};

	// Solo calcular tendencias si hay datos
	const foldersTrend = dashboardData ? calculateTrend("newFolders") : { direction: "up", percentage: 0 };

	// Funcion para reintentar la carga
	// Usa effectiveUserId (owner's userId en modo equipo) para mantener consistencia
	// Debe pedir las mismas secciones que el initial load — un fetch parcial wipea
	// el resto de state.data y los widgets de folders quedan en "Sin datos".
	const handleRetry = () => {
		if (effectiveUserId && isTeamReady) {
			dispatch(getUnifiedStats(effectiveUserId, "dashboard,folders", true));
		}
	};

	// Renderizar skeleton loader para las tarjetas
	const renderSkeletonCards = () => (
		<>
			{[1, 2, 3, 4].map((item) => (
				<Grid item xs={12} sm={6} lg={3} key={item}>
					<Skeleton variant="rectangular" height={200} sx={{ borderRadius: 1.5 }} />
				</Grid>
			))}
			<Grid item xs={12} md={6} lg={5}>
				<Skeleton variant="rectangular" height={420} sx={{ borderRadius: 1.5 }} />
			</Grid>
			<Grid item xs={12} md={6} lg={4}>
				<Skeleton variant="rectangular" height={420} sx={{ borderRadius: 1.5 }} />
			</Grid>
			<Grid item xs={12} md={6} lg={3}>
				<Stack spacing={3}>
					<Skeleton variant="rectangular" height={170} sx={{ borderRadius: 1.5 }} />
					<Skeleton variant="rectangular" height={100} sx={{ borderRadius: 1.5 }} />
					<Skeleton variant="rectangular" height={70} sx={{ borderRadius: 1.5 }} />
				</Stack>
			</Grid>
		</>
	);

	// Determinar tipo de error para el componente ErrorStateCard
	const getErrorType = () => {
		if (error?.includes("sesion") || error?.includes("autorizado")) return "permission";
		if (error?.includes("conectar") || error?.includes("conexion")) return "connection";
		if (error?.includes("404") || error?.includes("encontrado")) return "notFound";
		return "general";
	};

	// Renderizar el dashboard
	return (
		<>
			<Grid container rowSpacing={4.5} columnSpacing={2.75}>
				{/* Chip indicador admin — solo visible cuando hay override activo */}
				{isAdmin && onboardingOverride && (
					<Grid item xs={12} sx={{ pb: 0 }}>
						<Box
							sx={{
								display: "inline-flex",
								alignItems: "center",
								gap: 1,
								px: 1.5,
								py: 0.5,
								borderRadius: 1,
								bgcolor: (t) => alpha(BRAND_BLUE, t.palette.mode === "dark" ? 0.18 : 0.1),
								border: `1px solid ${alpha(BRAND_BLUE, 0.32)}`,
							}}
						>
							<Box
								aria-hidden
								sx={{
									width: 7,
									height: 7,
									borderRadius: "50%",
									bgcolor: BRAND_BLUE,
								}}
							/>
							<Typography
								sx={{
									fontSize: "0.72rem",
									fontWeight: 600,
									letterSpacing: "0.02em",
									color: BRAND_BLUE,
									fontVariantNumeric: "tabular-nums",
								}}
							>
								Vista forzada: onboarding={onboardingOverride}
							</Typography>
							<Box
								component="button"
								onClick={clearOnboardingOverride}
								sx={{
									ml: 0.5,
									fontSize: "0.7rem",
									fontWeight: 600,
									color: BRAND_BLUE,
									textDecoration: "underline",
									textUnderlineOffset: "2px",
									background: "none",
									border: "none",
									cursor: "pointer",
									p: 0,
									"&:hover": { opacity: 0.7 },
								}}
							>
								Limpiar
							</Box>
						</Box>
					</Grid>
				)}

				{/* Header del dashboard: WelcomeBanner (variante default) cuando NO hay
				    onboarding. Cuando hay onboarding, el OnboardingChecklist se
				    renderiza más abajo dentro del bloque condicional y reemplaza al
				    banner — sin esto saldrían dos hero rows uno arriba del otro. */}
				{!showOnboarding && !showFirstCausa && (
					<Grid item xs={12}>
						{isFullyLoading ? (
							<Skeleton variant="rectangular" height={120} sx={{ borderRadius: 1.5 }} />
						) : (
							<Fade in={!isFullyLoading} timeout={300}>
								<div>
									<WelcomeBanner userName={userName} />
								</div>
							</Fade>
						)}
						{lastUpdated && !isFullyLoading && !error && (
							<Typography
								variant="caption"
								color="text.secondary"
								sx={{
									display: "flex",
									justifyContent: "flex-end",
									mt: 1,
								}}
							>
								Última actualización:{" "}
								{new Date(lastUpdated).toLocaleString("es-AR", {
									day: "2-digit",
									month: "2-digit",
									year: "numeric",
									hour: "2-digit",
									minute: "2-digit",
								})}
							</Typography>
						)}
					</Grid>
				)}

				{/* Overlay de loading cuando se esta descartando */}
				{isDismissing && (
					<Grid item xs={12}>
						<Box
							sx={{
								display: "flex",
								justifyContent: "center",
								alignItems: "center",
								py: 4,
							}}
						>
							<CircularProgress size={32} />
							<Typography variant="body2" color="text.secondary" sx={{ ml: 2 }}>
								Actualizando preferencias...
							</Typography>
						</Box>
					</Grid>
				)}

				{/* Contenido del dashboard - skeleton mientras carga */}
				{isFullyLoading && !isDismissing && !showFirstCausa && renderSkeletonCards()}

				{/* Mostrar error si existe */}
				{error && !isFullyLoading && !isDismissing && !showFirstCausa && (
					<Grid item xs={12}>
						<ErrorStateCard
							type={getErrorType()}
							onRetry={handleRetry}
							title={
								error.includes("sesion")
									? "Sesion expirada"
									: error.includes("permisos")
									? "Acceso restringido"
									: error.includes("conectar")
									? "Sin conexion al servidor"
									: undefined
							}
						/>
					</Grid>
				)}

				{/* Mostrar onboarding checklist para usuarios sin onboarding completado.
				    Si el user ya creó carpeta (step 1 done), el checklist sigue
				    visible empujando al step #2 — conectar cuenta judicial — que
				    es el cuello de botella real (0% activación a 90 días). */}
				{/* Primer minuto: usuario sin carpetas → una sola acción, cargar una causa por número. */}
				{showFirstCausa && (
					<Grid item xs={12}>
						<PrimeraCausa
							userName={userName}
							preferredJurisdiction={onboardingSignals?.preferredJurisdiction || null}
							onExplore={handleSkipFirstCausa}
							onFolderCreated={handleRetry}
							abrirConectar={conectarDesdeEnlace}
						/>
					</Grid>
				)}

				{!showFirstCausa && !isFullyLoading && !error && dashboardData && showOnboarding && !isDismissing && !judicialState.loading && (
					<Fade in timeout={400}>
						<Grid container item spacing={2.75}>
							{/* Checklist full-width. Si el user ya tiene carpetas, el
							    dashboard completo se renderiza debajo (O2, 2026-09-12): antes
							    el checklist lo reemplazaba y, como no se podía completar, el
							    user nunca volvía a ver KPIs, tareas ni vencimientos. */}
							<Grid item xs={12}>
								<OnboardingChecklist
									userId={personalUserId}
									userName={userName}
									hasFolders={hasFolders}
									hasPjnCredentials={judicialState.hasPjnCredentials}
									hasScbaCredentials={judicialState.hasScbaCredentials}
									hasMevCredentials={judicialState.hasMevCredentials}
									hasLinkedFolders={(onboardingSignals?.linkedFolders || 0) > 0}
									hasContacts={(onboardingSignals?.contacts || 0) > 0}
									hasDeadlines={(onboardingSignals?.deadlines || 0) > 0}
									preferredJurisdiction={onboardingSignals?.preferredJurisdiction || null}
									onDismiss={handleDismissOnboarding}
								/>
							</Grid>
						</Grid>
					</Fade>
				)}

				{/* Momento de éxito: primera causa con movimientos sincronizados. Una sola
				    vez por usuario y carpeta; se muestra con o sin checklist. */}
				{!showFirstCausa && !isFullyLoading && !error && !isDismissing && onboardingSignals?.firstSyncedFolder && (
					<Grid item xs={12}>
						<FirstSyncBanner userId={personalUserId} folder={onboardingSignals.firstSyncedFolder} />
					</Grid>
				)}

				{/* Oferta de la app después del registro (2026-10-22): recién con una carpeta cargada (antes,
				    lo único es la primera causa). Android y computadora; se cierra para siempre (el cierre
				    se guarda en el usuario, 2026-11-11). */}
				{!showFirstCausa && !isFullyLoading && !error && !isDismissing && hasFolders && (
					<Grid item xs={12} sx={{ "&:empty": { display: "none" } }}>
						<Suspense fallback={null}>
							<DashboardAppCard dismissedOnServer={!!onboardingStatus?.appCardDismissedAt} />
						</Suspense>
					</Grid>
				)}

				{/* Integrante que ve solo lo suyo: sin analíticas del estudio; sus vencimientos, sus tareas y su actividad. */}
				{!isFullyLoading && !error && statsRestricted && !isDismissing && (
					<Fade in timeout={400}>
						<Grid container item spacing={2.75}>
							<Grid item xs={12}>
								<Alert severity="info" sx={{ alignItems: "center" }}>
									<Typography variant="body2">
										Sos {userRole === "editor" ? "editor" : userRole === "viewer" ? "visualizador" : "integrante"} de{" "}
										<strong>{activeTeam?.name || "tu equipo"}</strong>. Acá ves tus vencimientos y tus tareas; las estadísticas del estudio
										las ven el titular y los administradores.
									</Typography>
								</Alert>
							</Grid>
							<Grid item xs={12} md={6} lg={hayPresentacionesPjn ? 5 : 6} sx={igualAltura}>
								<UpcomingMovementEventsWidget />
							</Grid>
							<Grid item xs={12} md={6} lg={hayPresentacionesPjn ? 4 : 6} sx={igualAltura}>
								<AssignUsers />
							</Grid>
							<Grid item xs={12} md={6} lg={3} sx={{ ...igualAltura, display: hayPresentacionesPjn ? "flex" : "none" }}>
								<ActividadPropiaWidget onVisible={setHayPresentacionesPjn} />
							</Grid>
						</Grid>
					</Fade>
				)}

				{/* Datos normales: sin onboarding, o con onboarding si el user ya tiene
				    carpetas (el checklist queda arriba). Sin carpetas el dashboard está
				    vacío y el checklist ocupa toda la vista. */}
				{!showFirstCausa && !isFullyLoading && !error && dashboardData && (!showOnboarding || hasFolders) && !isDismissing && (
					<Fade in timeout={400}>
						<Grid container item spacing={2.75}>
							{/* row 1 - Mostrar estadisticas clave del dashboard */}
							<Grid item xs={12} sm={6} lg={3} sx={igualAltura}>
								<FinancialWidget foldersTrend={foldersTrend} />
							</Grid>

							<Grid item xs={12} sm={6} lg={3} sx={igualAltura}>
								<ActiveFoldersWidget />
							</Grid>

							<Grid item xs={12} sm={6} lg={3} sx={igualAltura}>
								<EcommerceDataCard
									title="Tareas pendientes"
									count={(dashboardData?.tasks?.pending || 0).toString()}
									color="success"
									iconPrimary={<Calendar size={20} variant="Bulk" />}
									onClick={() => navigate("/tareas")}
									percentage={
										<Typography
											variant="caption"
											sx={{
												color: "text.secondary",
												fontVariantNumeric: "tabular-nums",
												letterSpacing: "-0.005em",
											}}
										>
											{dashboardData?.tasks?.completed || 0} completadas · {dashboardData?.tasks?.overdue || 0} vencidas
										</Typography>
									}
								>
									<BarsDataWidget color={BRAND_BLUE} data={dashboardData?.trends?.tasks?.map((item) => item.count) || undefined} />
								</EcommerceDataCard>
							</Grid>

							<Grid item xs={12} sm={6} lg={3} sx={igualAltura}>
								<EcommerceDataCard
									title="Próximos vencimientos"
									count={(deadlineCounts.total || 0).toString()}
									color="error"
									iconPrimary={<CloudChange size={20} variant="Bulk" />}
									onClick={() => navigate("/apps/calendar")}
									percentage={
										<Typography variant="caption" sx={{ color: "text.secondary", letterSpacing: "-0.005em" }}>
											Vencimientos y audiencias agendados
										</Typography>
									}
								>
									<BarsDataWidget color={BRAND_BLUE} data={dashboardData?.trends?.deadlines?.map((item) => item.count) || undefined} />
								</EcommerceDataCard>
							</Grid>

							{/* Fila 2: distribución, vencimientos y, con credencial PJN con bandeja, presentaciones del letrado.
							    Sin ese widget, las dos primeras se reparten el ancho. Mismas alturas en la fila. */}
							<Grid item xs={12} md={6} lg={hayPresentacionesPjn ? 5 : 7} sx={igualAltura}>
								<RepeatCustomerRate />
							</Grid>
							<Grid item xs={12} md={6} lg={hayPresentacionesPjn ? 4 : 5} sx={igualAltura}>
								<UpcomingMovementEventsWidget />
							</Grid>
							<Grid item xs={12} md={6} lg={3} sx={{ ...igualAltura, display: hayPresentacionesPjn ? "flex" : "none" }}>
								<ActividadPropiaWidget onVisible={setHayPresentacionesPjn} />
							</Grid>

							{/* Fila 3: utilidades en tres columnas iguales */}
							<Grid item xs={12} md={6} lg={isTeamMember ? 12 : 4} sx={igualAltura}>
								<AssignUsers />
							</Grid>
							{/* El plan y el almacenamiento son del titular: un integrante no puede mejorarlos (9/12/2026). */}
							{!isTeamMember && (
								<Grid item xs={12} md={6} lg={4} sx={igualAltura}>
									<ResourceUsageWidget />
								</Grid>
							)}
							{!isTeamMember && (
								<Grid item xs={12} md={6} lg={4} sx={igualAltura}>
									<StorageWidget />
								</Grid>
							)}
						</Grid>
					</Fade>
				)}
			</Grid>

			{/* Agregar Snackbar para mostrar mensajes */}
			<Snackbar open={snackbar.open} autoHideDuration={6000} onClose={handleCloseSnackbar}>
				<Alert onClose={handleCloseSnackbar} severity={snackbar.severity} sx={{ width: "100%" }}>
					{snackbar.message}
				</Alert>
			</Snackbar>
		</>
	);
};

export default DashboardDefault;
