import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Alert, Box, Chip, Divider, Skeleton, Stack, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import { Buildings2, Calendar, InfoCircle, Link1, People } from "iconsax-react";
import { enqueueSnackbar } from "notistack";

// project-imports
import { useTeam } from "contexts/TeamContext";
import PjnAccountConnect from "sections/apps/folders/step-components/PjnAccountConnect";
import ScbaAccountConnect from "sections/apps/folders/step-components/ScbaAccountConnect";
import MevAccountConnect from "sections/apps/profiles/account/MevAccountConnect";
import SantaFeAccountConnect from "sections/apps/profiles/account/SantaFeAccountConnect";
import PlazosAutomaticosConfig from "sections/apps/profiles/account/PlazosAutomaticosConfig";
import AiAssistantsView from "sections/mcp/AiAssistantsView";
import ClaudeAiLogo from "components/icons/ClaudeAiLogo";
import ChatGptLogo from "components/icons/ChatGptLogo";
import ApiService from "store/reducers/ApiService";
import pjnCredentialsService from "api/pjnCredentials";
import santaFeCredentialsService from "api/santaFeCredentials";
import { dispatch } from "store";
import { fetchPjnSiteStatus } from "store/reducers/pjnSiteStatus";
import { fetchScbaSiteStatus } from "store/reducers/scbaSiteStatus";
import { fetchMevSiteStatus } from "store/reducers/mevSiteStatus";
import MevMaintenanceAlert from "components/MevMaintenanceAlert";
import { BRAND_BLUE, LIVE_GREEN, STALE_AMBER } from "themes/dashboardTokens";
import PreferenceRow from "sections/apps/profiles/account/PreferenceRow";
import AvisoEscritosDetenidos from "sections/actividad-propia/AvisoEscritosDetenidos";
import type { EstadoEscritos } from "services/actividadPropiaService";

// Fuera del componente: definida adentro, cada render del tab creaba un tipo nuevo y remontaba
// lo que contiene (PjnAccountConnect volvía a pedir el estado y mostraba el loader).
const SectionCard = ({
	eyebrow,
	title,
	subtitle,
	icon,
	rightSlot,
	children,
}: {
	eyebrow: string;
	title: string;
	subtitle?: string;
	icon: React.ReactNode;
	rightSlot?: React.ReactNode;
	children: React.ReactNode;
}) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	return (
		<Box
			sx={{
				borderRadius: 2,
				border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.18 : 0.1)}`,
				bgcolor: "background.paper",
				height: "100%",
				overflow: "hidden",
			}}
		>
			<Box
				sx={{
					px: { xs: 2, sm: 2.5 },
					py: 1.75,
					bgcolor: alpha(BRAND_BLUE, isDark ? 0.05 : 0.025),
					borderBottom: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.16 : 0.1)}`,
				}}
			>
				<Stack direction="row" spacing={1.25} alignItems="center">
					<Box
						sx={{
							width: 32,
							height: 32,
							borderRadius: 1,
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							bgcolor: alpha(BRAND_BLUE, isDark ? 0.16 : 0.08),
							border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.28 : 0.18)}`,
							color: BRAND_BLUE,
							flexShrink: 0,
						}}
					>
						{icon}
					</Box>
					<Stack spacing={0.125} sx={{ flex: 1, minWidth: 0 }}>
						<Stack direction="row" spacing={0.625} alignItems="center">
							<Box sx={{ width: 4, height: 4, borderRadius: "50%", bgcolor: BRAND_BLUE }} />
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
						<Typography sx={{ fontSize: "0.95rem", fontWeight: 600, letterSpacing: "-0.01em", color: "text.primary" }}>{title}</Typography>
						{subtitle && (
							<Typography sx={{ fontSize: "0.74rem", color: "text.secondary", letterSpacing: "-0.005em" }}>{subtitle}</Typography>
						)}
					</Stack>
					{rightSlot}
				</Stack>
			</Box>
			<Box sx={{ p: { xs: 2, sm: 2.5 } }}>{children}</Box>
		</Box>
	);
};

// ==============================|| ACCOUNT PROFILE - PJN INTEGRATION ||============================== //

const TabPjnIntegration = () => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	// Equipos (2/11/2026): las cuentas de portal son del equipo; las gestionan owner y admin.
	const { isTeamMode, isOwner, isAdmin } = useTeam();
	const canManageCredentials = !isTeamMode || isOwner || isAdmin;
	const avisoSoloGestores = (portal: string, extra: string) => (
		<Alert severity="info" icon={<InfoCircle size={18} />} sx={{ "& .MuiAlert-message": { fontSize: "0.85rem" } }}>
			La cuenta {portal} del equipo la gestionan el propietario o un administrador. {extra}
		</Alert>
	);

	const [serviceAvailable, setServiceAvailable] = useState(true);
	const [serviceMessage, setServiceMessage] = useState("");

	type ConnectionStatus = "connected" | "error" | "disconnected" | null;
	const [isConnected, setIsConnected] = useState<ConnectionStatus>(null);
	const [isScbaConnected, setIsScbaConnected] = useState<ConnectionStatus>(null);
	const [isMevConnected, setIsMevConnected] = useState<ConnectionStatus>(null);

	// Vista activa (PJN o SCBA) sincronizada con el query param `view`.
	// Permite que badges externos (FoldersSyncBadges) y links directos abran la
	// integración correcta sin que el user tenga que clickear el toggle. Default
	// 'pjn' si no hay param o el valor no es válido. Diseñado para extender a
	// nuevas integraciones (MEV, EJE, etc.): sumar valor al union + ToggleButton.
	type IntegrationView = "pjn" | "scba" | "mev" | "santafe" | "ia";
	const parseView = (v: string | null): IntegrationView =>
		v === "scba" ? "scba" : v === "mev" ? "mev" : v === "santafe" ? "santafe" : v === "ia" ? "ia" : "pjn";
	const [searchParams, setSearchParams] = useSearchParams();
	const initialView: IntegrationView = parseView(searchParams.get("view"));
	const [view, setView] = useState<IntegrationView>(initialView);

	// Mantener sincronizado view ← URL: si el user navega con el back/forward
	// del browser, el toggle refleja el cambio.
	useEffect(() => {
		const fromUrl = parseView(searchParams.get("view"));
		if (fromUrl !== view) setView(fromUrl);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [searchParams]);

	// Mantener sincronizado URL ← view: si el user toca el toggle, la URL refleja
	// el tab seleccionado (sharing-friendly + reactivo a back/forward).
	const handleViewChange = (next: IntegrationView) => {
		setView(next);
		setSearchParams(
			(prev) => {
				const params = new URLSearchParams(prev);
				params.set("view", next);
				return params;
			},
			{ replace: true },
		);
	};

	// Santa Fe (SISFE), etapa 1 (26/12/2026): la vista existe solo para las cuentas que el hub habilita
	// (grant `santafe_access`). null = todavía no se sabe; mientras tanto no se muestra ni se descarta.
	const [santaFeAccess, setSantaFeAccess] = useState<boolean | null>(null);
	useEffect(() => {
		let vivo = true;
		santaFeCredentialsService.getStatus().then((res) => {
			if (vivo) setSantaFeAccess(Boolean(res.success && res.data?.access));
		});
		return () => {
			vivo = false;
		};
	}, []);
	// Enlace directo a ?view=santafe sin acceso: se muestra PJN, sin tocar la URL.
	const effectiveView: IntegrationView = view === "santafe" && santaFeAccess !== true ? "pjn" : view;

	const [syncContactsEnabled, setSyncContactsEnabled] = useState(false);
	const [syncContactsLoading, setSyncContactsLoading] = useState(false);
	const [prefsLoaded, setPrefsLoaded] = useState(false);

	// Notificaciones de bandeja (cédulas) — fuente de verdad: la credencial PJN.
	const [bandejaNotifEnabled, setBandejaNotifEnabled] = useState(false);
	const [bandejaNotifLoading, setBandejaNotifLoading] = useState(false);

	// Escritos presentados (actos del letrado): interruptor de la cuenta, activado por defecto.
	const [escritos, setEscritos] = useState<EstadoEscritos | null>(null);
	const [escritosLoading, setEscritosLoading] = useState(false);

	const loadPreferences = useCallback(async () => {
		try {
			const [prefRes, credRes] = await Promise.all([ApiService.getUserPreferences(), pjnCredentialsService.getCredentialsStatus()]);
			if (prefRes.success && prefRes.data) {
				setSyncContactsEnabled(prefRes.data.pjn?.syncContactsFromIntervinientes ?? false);
			}
			if (credRes.success && credRes.data) {
				setBandejaNotifEnabled(credRes.data.bandejaNotificationsEnabled ?? false);
				setEscritos(credRes.data.escritos ?? null);
			}
		} finally {
			setPrefsLoaded(true);
		}
	}, []);

	useEffect(() => {
		loadPreferences();
	}, [loadPreferences]);

	// Estado de los portales fresco al entrar al tab: el banner/guard de
	// PjnAccountConnect depende de pjnSiteStatus, que puede estar stale si el
	// mantenimiento empezó después del login (broadcast one-shot perdido).
	useEffect(() => {
		dispatch(fetchPjnSiteStatus());
		dispatch(fetchScbaSiteStatus());
		dispatch(fetchMevSiteStatus());
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const handleToggleSyncContacts = async () => {
		const newValue = !syncContactsEnabled;
		setSyncContactsLoading(true);
		try {
			const response = await ApiService.updateUserPreferences({
				pjn: { syncContactsFromIntervinientes: newValue },
			} as any);
			if (response.success) {
				setSyncContactsEnabled(newValue);
				enqueueSnackbar(
					newValue
						? "Sincronización activada. Estamos agregando a tus contactos las partes y letrados ya descargados de tus carpetas PJN."
						: "Sincronización de intervinientes desactivada",
					{ variant: "success", anchorOrigin: { vertical: "bottom", horizontal: "right" } },
				);
			} else {
				enqueueSnackbar("Error al actualizar la preferencia", { variant: "error" });
			}
		} catch (error) {
			enqueueSnackbar("Error de conexión", { variant: "error" });
		} finally {
			setSyncContactsLoading(false);
		}
	};

	const handleToggleEscritos = async () => {
		const newValue = !(escritos?.activo ?? false);
		setEscritosLoading(true);
		try {
			const response = await pjnCredentialsService.toggleEscritos(newValue);
			if (response.success) {
				setEscritos((response as any).data?.escritos ?? (escritos ? { ...escritos, activo: newValue } : null));
				enqueueSnackbar(newValue ? "Escritos presentados activados" : "Escritos presentados desactivados", {
					variant: "success",
					anchorOrigin: { vertical: "bottom", horizontal: "right" },
				});
			} else {
				enqueueSnackbar(response.error || "Error al actualizar la preferencia", { variant: "error" });
			}
		} catch (error) {
			enqueueSnackbar("Error de conexión", { variant: "error" });
		} finally {
			setEscritosLoading(false);
		}
	};

	const handleToggleBandejaNotif = async () => {
		const newValue = !bandejaNotifEnabled;
		setBandejaNotifLoading(true);
		try {
			const response = await pjnCredentialsService.toggleBandejaNotifications(newValue);
			if (response.success) {
				setBandejaNotifEnabled(newValue);
				enqueueSnackbar(newValue ? "Notificaciones de cédulas activadas" : "Notificaciones de cédulas desactivadas", {
					variant: "success",
					anchorOrigin: { vertical: "bottom", horizontal: "right" },
				});
			} else {
				enqueueSnackbar(response.error || "Error al actualizar la preferencia", { variant: "error" });
			}
		} catch (error) {
			enqueueSnackbar("Error de conexión", { variant: "error" });
		} finally {
			setBandejaNotifLoading(false);
		}
	};

	const toggleButtonSx = {
		py: 0.875,
		px: 1.75,
		textTransform: "none" as const,
		fontWeight: 600,
		fontSize: "0.82rem",
		letterSpacing: "-0.005em",
		border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.24 : 0.16)} !important`,
		color: "text.secondary",
		transition: "background-color 0.15s ease, color 0.15s ease",
		"&.Mui-selected": {
			bgcolor: alpha(BRAND_BLUE, isDark ? 0.18 : 0.1),
			color: BRAND_BLUE,
			borderColor: `${alpha(BRAND_BLUE, isDark ? 0.45 : 0.32)} !important`,
			"&:hover": { bgcolor: alpha(BRAND_BLUE, isDark ? 0.22 : 0.14) },
		},
		"&:hover": { bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.05) },
	};

	const ViewStatusDot = ({ status }: { status: ConnectionStatus }) => {
		const color =
			status === "connected"
				? LIVE_GREEN
				: status === "error"
				? STALE_AMBER
				: status === "disconnected"
				? theme.palette.text.disabled
				: "transparent";
		return (
			<Box
				sx={{
					width: 6,
					height: 6,
					borderRadius: "50%",
					bgcolor: color,
					border: status === null ? `1px dashed ${alpha(theme.palette.text.disabled, 0.5)}` : "none",
					flexShrink: 0,
				}}
			/>
		);
	};

	const StatusPill = ({ status }: { status: Exclude<ConnectionStatus, null> }) => {
		const { color, label } =
			status === "connected"
				? { color: LIVE_GREEN, label: "Conectado" }
				: status === "error"
				? { color: STALE_AMBER, label: "Requiere atención" }
				: { color: theme.palette.text.secondary, label: "No conectado" };
		return (
			<Box
				sx={{
					display: "inline-flex",
					alignItems: "center",
					gap: 0.5,
					px: 0.875,
					py: 0.25,
					borderRadius: 0.75,
					bgcolor: alpha(color, isDark ? 0.16 : 0.1),
					border: `1px solid ${alpha(color, isDark ? 0.32 : 0.22)}`,
				}}
			>
				<Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: color }} />
				<Typography
					sx={{ fontSize: "0.66rem", fontWeight: 600, color, letterSpacing: "0.04em", textTransform: "uppercase", lineHeight: 1 }}
				>
					{label}
				</Typography>
			</Box>
		);
	};

	return (
		<Stack spacing={2.5}>
			<Box>
				<ToggleButtonGroup
					value={effectiveView}
					exclusive
					onChange={(_, value) => {
						if (value !== null) handleViewChange(value);
					}}
					size="small"
					sx={{ display: "flex", flexWrap: "wrap", gap: 1, "& .MuiToggleButtonGroup-grouped": { borderRadius: 1.25 } }}
				>
					<ToggleButton value="pjn" sx={toggleButtonSx}>
						<Stack direction="row" alignItems="center" spacing={1}>
							<Buildings2 size={15} variant="Bulk" />
							<span>Poder Judicial de la Nación</span>
							<ViewStatusDot status={isConnected} />
						</Stack>
					</ToggleButton>
					<ToggleButton value="scba" sx={toggleButtonSx}>
						<Stack direction="row" alignItems="center" spacing={1}>
							<Buildings2 size={15} variant="Bulk" />
							<span>Suprema Corte de Buenos Aires</span>
							<ViewStatusDot status={isScbaConnected} />
						</Stack>
					</ToggleButton>
					<ToggleButton value="mev" sx={toggleButtonSx}>
						<Stack direction="row" alignItems="center" spacing={1}>
							<Buildings2 size={15} variant="Bulk" />
							<span>Mesa de Entradas Virtual (MEV)</span>
							<ViewStatusDot status={isMevConnected} />
						</Stack>
					</ToggleButton>
					{santaFeAccess === true && (
						<ToggleButton value="santafe" sx={toggleButtonSx}>
							<Stack direction="row" alignItems="center" spacing={1}>
								<Buildings2 size={15} variant="Bulk" />
								<span>Poder Judicial de Santa Fe</span>
							</Stack>
						</ToggleButton>
					)}
					<ToggleButton value="ia" sx={toggleButtonSx}>
						<Stack direction="row" alignItems="center" spacing={1}>
							<Stack direction="row" alignItems="center" spacing={0.5}>
								<ClaudeAiLogo size={15} />
								<ChatGptLogo size={15} />
							</Stack>
							<span>Asistentes de IA (Claude, ChatGPT)</span>
						</Stack>
					</ToggleButton>
				</ToggleButtonGroup>
			</Box>

			{effectiveView === "pjn" ? (
				<Stack spacing={2.5}>
					<SectionCard
						eyebrow="Integración · Nación"
						title="Cuenta PJN"
						subtitle="Vincula tu cuenta del Poder Judicial de la Nación para sincronizar automáticamente todas tus causas."
						icon={<Link1 size={16} variant="Bulk" />}
						rightSlot={isConnected !== null ? <StatusPill status={isConnected} /> : undefined}
					>
						<PjnAccountConnect
							onServiceAvailableChange={(available, message) => {
								setServiceAvailable(available);
								setServiceMessage(message || "");
							}}
							onConnectionStatusChange={(connected) => setIsConnected(connected)}
						/>
					</SectionCard>

					<SectionCard
						eyebrow="Sincronización · Nación"
						title="Qué leemos de tu cuenta"
						subtitle="Elegí qué traemos del PJN a tus carpetas y qué te avisamos."
						icon={<People size={16} variant="Bulk" />}
					>
						{!serviceAvailable ? (
							<Alert severity="info" icon={<InfoCircle size={18} />} sx={{ "& .MuiAlert-message": { fontSize: "0.82rem" } }}>
								{serviceMessage || "La integración con el Poder Judicial de la Nación no está disponible en este momento."}
							</Alert>
						) : !prefsLoaded ? (
							<Stack spacing={2}>
								{[0, 1, 2].map((i) => (
									<Stack key={i} direction="row" spacing={2} alignItems="center">
										<Stack sx={{ flex: 1 }}>
											<Skeleton variant="text" width="30%" />
											<Skeleton variant="text" width="80%" />
										</Stack>
										<Skeleton variant="rounded" width={44} height={22} />
									</Stack>
								))}
							</Stack>
						) : (
							<Stack divider={<Divider flexItem />} spacing={2}>
								<PreferenceRow
									title="Escritos presentados"
									badge={<Chip size="small" label="Beta" color="primary" variant="outlined" />}
									description="Leemos de tu bandeja del PJN los escritos, cédulas y DEOX que presentaste y mostramos en cada carpeta los días desde la última presentación. Desactivado, no aparecen en el listado, el panel ni las carpetas."
									checked={escritos?.activo === true}
									onChange={handleToggleEscritos}
									// Sin bandeja de escritos no hay nada que leer: el interruptor no tendría efecto.
									disabled={!canManageCredentials || escritos?.habilitado === false}
									loading={escritosLoading}
								>
									{escritos?.habilitado === false ? (
										<Typography sx={{ fontSize: "0.74rem", color: "text.secondary" }}>
											Tu cuenta del PJN no tiene bandeja de escritos: el portal no nos da tus presentaciones.
										</Typography>
									) : escritos?.activo === true ? (
										<Stack spacing={0.75}>
											<Typography sx={{ fontSize: "0.74rem", color: "text.secondary" }}>
												Última sincronización:{" "}
												{escritos?.sincronizacion?.ultimaLectura
													? new Date(escritos.sincronizacion.ultimaLectura).toLocaleString("es-AR", {
															day: "2-digit",
															month: "2-digit",
															year: "numeric",
															hour: "2-digit",
															minute: "2-digit",
													  })
													: "todavía no hubo una lectura completa"}
											</Typography>
											<AvisoEscritosDetenidos sincronizacion={escritos?.sincronizacion} compacto />
										</Stack>
									) : null}
								</PreferenceRow>

								<PreferenceRow
									title="Notificaciones de cédulas"
									description="Recibí un email cuando lleguen nuevas cédulas electrónicas a tu bandeja del PJN (se incluyen junto a los movimientos del día)."
									checked={bandejaNotifEnabled}
									onChange={handleToggleBandejaNotif}
									loading={bandejaNotifLoading}
								/>

								<PreferenceRow
									title="Intervinientes como contactos"
									description="Los intervinientes (partes y letrados) de tus causas se crean como contactos en las carpetas vinculadas. Detectamos contactos existentes con el mismo CUIT para no duplicarlos."
									checked={syncContactsEnabled}
									onChange={handleToggleSyncContacts}
									loading={syncContactsLoading}
								>
									<Typography sx={{ fontSize: "0.74rem", color: "text.secondary" }}>
										{syncContactsEnabled
											? "La cantidad de contactos está sujeta a los límites de tu plan."
											: "Con muchas causas se pueden crear cientos de contactos; la cantidad está sujeta a los límites de tu plan."}
									</Typography>
								</PreferenceRow>
							</Stack>
						)}
					</SectionCard>

					<SectionCard
						eyebrow="Plazos · Nación"
						title="Vencimientos automáticos"
						subtitle="Te proponemos el vencimiento de cada cédula que llega a tus causas, con su fundamento."
						icon={<Calendar size={16} variant="Bulk" />}
					>
						<PlazosAutomaticosConfig />
					</SectionCard>
				</Stack>
			) : effectiveView === "scba" ? (
				<Stack spacing={2.5}>
					<SectionCard
						eyebrow="Integración · Buenos Aires"
						title="Cuenta SCBA"
						subtitle="Vincula tu domicilio electrónico de la Suprema Corte de Buenos Aires para sincronizar tus causas provinciales."
						icon={<Link1 size={16} variant="Bulk" />}
						rightSlot={isScbaConnected !== null ? <StatusPill status={isScbaConnected} /> : undefined}
					>
						{canManageCredentials ? (
							<ScbaAccountConnect onConnectionStatusChange={(connected) => setIsScbaConnected(connected)} />
						) : (
							avisoSoloGestores("de la SCBA", "Las causas que importa, públicas y privadas, quedan a disposición de todo el equipo.")
						)}
					</SectionCard>
				</Stack>
			) : effectiveView === "santafe" ? (
				<Stack spacing={2.5}>
					<SectionCard
						eyebrow="Integración · Santa Fe"
						title="Cuenta SISFE"
						subtitle="Guardá tu clave de matriculado del portal del Poder Judicial de Santa Fe. La integración está en desarrollo: todavía no sincroniza causas."
						icon={<Link1 size={16} variant="Bulk" />}
					>
						{canManageCredentials ? (
							<SantaFeAccountConnect />
						) : (
							avisoSoloGestores(
								"de SISFE",
								"Cuando la integración esté activa, las causas de Santa Fe van a quedar a disposición de todo el equipo.",
							)
						)}
					</SectionCard>
				</Stack>
			) : effectiveView === "ia" ? (
				<AiAssistantsView />
			) : (
				<Stack spacing={2.5}>
					<SectionCard
						eyebrow="Integración · MEV"
						title="Cuenta MEV"
						subtitle="Vinculá tu cuenta del portal MEV (mev.scba.gov.ar). Sirve para consultar las causas de Buenos Aires, que son públicas; con una sola credencial cubrimos todas las de la cuenta."
						icon={<Link1 size={16} variant="Bulk" />}
						rightSlot={isMevConnected !== null ? <StatusPill status={isMevConnected} /> : undefined}
					>
						<MevMaintenanceAlert
							compact
							contextHint="Tus causas de la MEV se van a actualizar solas cuando el portal vuelva; no hace falta que hagas nada."
							sx={{ mb: 1.5 }}
						/>
						{canManageCredentials ? (
							<MevAccountConnect onConnectionStatusChange={(connected) => setIsMevConnected(connected)} />
						) : (
							avisoSoloGestores(
								"de la MEV",
								"Con ella consultamos las causas de Buenos Aires, que son públicas: cualquiera del equipo con permiso de crear puede agregarlas.",
							)
						)}
					</SectionCard>
				</Stack>
			)}
		</Stack>
	);
};

export default TabPjnIntegration;
