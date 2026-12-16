import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isPjnConnected, isPjnCredentialBroken } from "utils/pjnBindingState";
import { Box, Stack, Typography, LinearProgress, Chip, Skeleton, Tooltip } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import MainCard from "components/MainCard";
import Avatar from "components/@extended/Avatar";
import { FolderOpen, Profile2User, Calculator, StatusUp, TickCircle, Add, Warning2, ArrowRight2, Driver, People } from "iconsax-react";
import { useSelector, dispatch } from "store";
import { fetchUserStats } from "store/reducers/userStats";
import { cleanPlanDisplayName } from "utils/planPricingUtils";
import { useNavigate } from "react-router-dom";
import pjnCredentialsService from "api/pjnCredentials";
import scbaCredentialsService from "api/scbaCredentials";
import logoPJBuenosAires from "assets/images/logos/logo_pj_buenos_aires.svg";
// IOL-8: mismos assets que judicialPowerSelection.tsx / LinkToJudicialPower.tsx
// para las jurisdicciones que quedan detrás del toggle "mostrar más".
import logoPJCatamarca from "assets/images/logos/logo_pj_catamarca.png";
import logoPJMendoza from "assets/images/logos/logo_pj_mendoza.png";
import { BRAND_BLUE } from "themes/dashboardTokens";
import { useTeam } from "contexts/TeamContext";
import { isScbaConnected, isScbaCredentialBroken, SCBA_PROFILE_PATH } from "utils/scbaBindingState";

// ==============================|| CONSTANTS ||============================== //

const PJN_LOGO_URL = "https://res.cloudinary.com/dqyoeolib/image/upload/v1746884259/xndhymcmzv3kk0f62v0y.png";
const CABA_LOGO_URL = "https://res.cloudinary.com/dqyoeolib/image/upload/v1770081495/ChatGPT_Image_2_feb_2026_09_44_56_p.m._ymi66g.png";
const PJSALTA_LOGO_URL =
	"https://res.cloudinary.com/dqyoeolib/image/upload/v1779137783/ChatGPT_Image_18_may_2026__05_52_35_p.m.-removebg-preview_bngpqd.png";

// ==============================|| TYPES ||============================== //

type ResourceType = "folders" | "contacts" | "calculators" | "storage" | "teamMembers";

interface ResourceUsageBarProps {
	resourceType: ResourceType;
	compact?: boolean;
	barWidth?: number;
	onCabaClick?: () => void;
	onBaClick?: () => void;
	onPjnClick?: () => void;
	// IOL-8: jurisdicciones sin cuenta (shortcut para agregar causa individual),
	// igual patrón que onCabaClick — detrás del toggle "mostrar más" de FoldersSyncBadges.
	onSaltaClick?: () => void;
	onCatamarcaClick?: () => void;
	onMendozaClick?: () => void;
	/** Deshabilita el padding horizontal interno cuando el contenedor padre ya provee el suyo. */
	disableContainerPadding?: boolean;
}

interface ResourceUsageWidgetProps {
	title?: string;
	/** Suma la fila de almacenamiento (en Suscripción; el Inicio ya tiene su propio cuadro). */
	conAlmacenamiento?: boolean;
}

// Estado funcional de la pill — define la afordancia y el indicador visual.
//   "connected"    → la cuenta está sincronizada (PJN/SCBA). Check verde.
//   "disconnected" → la cuenta es conectable pero no está conectada (PJN/SCBA sin login). Ícono "+"
//                    neutro como los atajos (2026-09-30): no conectar no es una alerta; el ámbar
//                    queda solo para `attention` (cuenta conectada que requiere acción).
//   "shortcut"     → no hay concepto de cuenta para esta jurisdicción (EJE/CABA);
//                    la pill es un atajo para cargar una causa individual. Ícono "+".
//   "loading"      → estado de carga inicial de credenciales.
// `attention`: la cuenta está vinculada pero la credencial fue rechazada /
// expiró — el click va a Integraciones a actualizar la contraseña (S15).
type JurisdictionState = "connected" | "attention" | "disconnected" | "shortcut" | "loading";

interface JurisdictionPillProps {
	logoSrc: string;
	alt: string;
	logoBg: string;
	label: string;
	tooltip: string;
	state: JurisdictionState;
	onClick?: () => void;
}

// ==============================|| HELPERS ||============================== //

const RESOURCE_CONFIG: Record<ResourceType, { label: string; icon: React.ReactNode }> = {
	folders: { label: "Carpetas", icon: <FolderOpen variant="Bold" size={18} /> },
	contacts: { label: "Contactos", icon: <Profile2User variant="Bold" size={18} /> },
	calculators: { label: "Calculadoras", icon: <Calculator variant="Bold" size={18} /> },
	storage: { label: "Almacenamiento", icon: <Driver variant="Bold" size={18} /> },
	teamMembers: { label: "Integrantes", icon: <People variant="Bold" size={18} /> },
};

/** Uso y límite de un recurso. Almacenamiento en MB (el uso llega en bytes); integrantes solo en equipo. */
const usoDe = (type: ResourceType, userStats: any): { count: number; limit: number } => {
	if (type === "storage")
		return { count: (userStats?.storage?.total ?? 0) / (1024 * 1024), limit: userStats?.planInfo?.limits?.storage ?? 0 };
	return { count: userStats?.counts?.[type] ?? 0, limit: userStats?.planInfo?.limits?.[type] ?? 0 };
};

/** «100,8 / 200 MB» para almacenamiento; «12 / 1000» para el resto. */
const usoTexto = (type: ResourceType, count: number, limit: number) =>
	type === "storage"
		? `${count.toLocaleString("es-AR", { maximumFractionDigits: 1 })} / ${limit.toLocaleString("es-AR")} MB`
		: `${count} / ${limit}`;

const getUsageColor = (percentage: number): "primary" | "warning" | "error" => {
	if (percentage < 80) return "primary";
	if (percentage < 100) return "warning";
	return "error";
};

// ==============================|| JURISDICTION PILL ||============================== //
// Pill horizontal con logo + label + indicador de estado. Reemplaza al antiguo
// JudicialBadge (tile 26x26 con label minúsculo abajo) que se veía amontonado
// en mobile cuando se acumulan varias jurisdicciones.
// Pensada para escalar: nuevas jurisdicciones se suman con la misma forma.

const JurisdictionPill = ({ logoSrc, alt, logoBg, label, tooltip, state, onClick }: JurisdictionPillProps) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const isInteractive = !!onClick;
	const isConnected = state === "connected";

	// Indicador a la derecha — distingue funcionalmente las pills:
	//   connected: tilde verde (cuenta sincronizada)
	//   attention: warning ámbar (credencial rechazada/expirada, requiere acción)
	//   disconnected: ícono "+" brand, igual que shortcut (no conectada ≠ alerta)
	//   shortcut: ícono "+" brand (no es cuenta, es atajo para agregar causa)
	//   loading: dot neutro animado
	const indicator = (() => {
		if (state === "connected") {
			return <TickCircle size={14} variant="Bold" color={theme.palette.success.main} />;
		}
		if (state === "attention") {
			return <Warning2 size={14} variant="Bold" color={theme.palette.warning.main} />;
		}
		if (state === "shortcut" || state === "disconnected") {
			return (
				<Box
					sx={{
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						width: 14,
						height: 14,
						color: alpha(BRAND_BLUE, isDark ? 0.85 : 0.7),
					}}
				>
					<Add size={14} variant="Bold" />
				</Box>
			);
		}
		// loading
		return (
			<Box
				aria-hidden
				sx={{
					width: 7,
					height: 7,
					borderRadius: "50%",
					bgcolor: alpha(theme.palette.text.primary, 0.2),
					flexShrink: 0,
				}}
			/>
		);
	})();

	return (
		<Tooltip title={tooltip} arrow placement="top">
			<Box
				component={isInteractive ? "button" : "div"}
				onClick={onClick}
				aria-label={tooltip}
				sx={{
					display: "inline-flex",
					alignItems: "center",
					gap: 0.875,
					// minWidth uniforme — todas las pills se ven como mini-cards del
					// mismo ancho. Se expanden si la sigla es más larga (futuras
					// jurisdicciones). 100px cubre cómodo "CABA" + logo + estado.
					minWidth: 100,
					height: 34,
					px: 1.125,
					borderRadius: 1.25,
					border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.24 : 0.16)}`,
					bgcolor: isConnected
						? alpha(BRAND_BLUE, isDark ? 0.14 : 0.06)
						: state === "attention"
						? alpha(theme.palette.warning.main, isDark ? 0.16 : 0.08)
						: theme.palette.background.paper,
					cursor: isInteractive ? "pointer" : "default",
					transition: "background-color 0.15s ease, border-color 0.15s ease, transform 0.1s ease",
					flexShrink: 0,
					font: "inherit",
					textAlign: "left",
					appearance: "none",
					"&:hover": isInteractive
						? {
								bgcolor: alpha(BRAND_BLUE, isDark ? 0.2 : 0.09),
								borderColor: alpha(BRAND_BLUE, isDark ? 0.42 : 0.28),
						  }
						: {},
					"&:active": isInteractive ? { transform: "scale(0.97)" } : {},
					"&:focus-visible": {
						outline: `2px solid ${alpha(BRAND_BLUE, 0.45)}`,
						outlineOffset: 2,
					},
				}}
			>
				{/* Logo (mantiene el bg-color original del organismo para reconocimiento) */}
				<Box
					sx={{
						width: 22,
						height: 22,
						borderRadius: 0.625,
						backgroundColor: logoBg,
						border: `1px solid ${alpha(theme.palette.text.primary, isDark ? 0.14 : 0.06)}`,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						p: "2px",
						flexShrink: 0,
					}}
				>
					<img src={logoSrc} alt={alt} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
				</Box>

				<Typography
					sx={{
						fontSize: "0.78rem",
						fontWeight: 600,
						letterSpacing: "0.01em",
						color: "text.primary",
						lineHeight: 1,
						fontVariantNumeric: "tabular-nums",
					}}
				>
					{label}
				</Typography>

				{/* Indicador pinneado a la derecha con ml: auto — garantiza que la
				    pill se vea uniforme aunque la sigla sea más corta. */}
				<Box sx={{ display: "flex", alignItems: "center", ml: "auto" }}>{indicator}</Box>
			</Box>
		</Tooltip>
	);
};

// ==============================|| FOLDERS SYNC BADGES (NAMED EXPORT) ||============================== //

export const FoldersSyncBadges = ({
	onCabaClick,
	onBaClick,
	onPjnClick,
	onSaltaClick,
	onCatamarcaClick,
	onMendozaClick,
}: {
	onCabaClick?: () => void;
	onBaClick?: () => void;
	onPjnClick?: () => void;
	onSaltaClick?: () => void;
	onCatamarcaClick?: () => void;
	onMendozaClick?: () => void;
} = {}) => {
	const navigate = useNavigate();
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	// IOL-8: carrusel de 2 "páginas" — PJN/BA/CABA (tráfico alto + estado de
	// cuenta real) y Salta/Catamarca/Mendoza (shortcuts, igual patrón que CABA).
	// Reemplaza dos intentos previos: un botón "+3/Menos" que no encajaba visualmente,
	// y luego un toggle show/hide que agregaba una fila nueva abajo (el Stack tenía
	// flexWrap) y aparecía/desaparecía de golpe. Ahora es un slide real: ambas
	// páginas están montadas una al lado de la otra dentro de un viewport de ancho
	// fijo con overflow oculto, y sólo se anima `translateX` — la saliente se ve
	// desplazarse hacia afuera mientras la entrante se desliza adentro, sin nunca
	// ocupar una segunda línea (el viewport no crece).
	const [showMoreJurisdictions, setShowMoreJurisdictions] = useState(false);
	const page0Ref = useRef<HTMLDivElement>(null);
	const page1Ref = useRef<HTMLDivElement>(null);
	const [slotWidth, setSlotWidth] = useState(0);

	// Mide el ancho natural de cada página (varía: "Catamarca" es bastante más
	// larga que "BA") y usa el más ancho como ancho fijo del viewport, para que
	// el slide no recorte contenido de ninguna de las dos. Vuelve a medir si
	// cambia el contenido (ej. tooltip/label por i18n futuro) via ResizeObserver.
	useLayoutEffect(() => {
		const measure = () => {
			const w0 = page0Ref.current?.scrollWidth ?? 0;
			const w1 = page1Ref.current?.scrollWidth ?? 0;
			setSlotWidth(Math.max(w0, w1));
		};
		measure();
		const ro = new ResizeObserver(measure);
		if (page0Ref.current) ro.observe(page0Ref.current);
		if (page1Ref.current) ro.observe(page1Ref.current);
		return () => ro.disconnect();
	}, []);
	// null = cargando. "attention" = cred vinculada pero rechazada/expirada:
	// el badge avisa y el click lleva a Integraciones a actualizarla.
	type AccountState = "connected" | "attention" | "disconnected";
	const [pjnSynced, setPjnSynced] = useState<AccountState | null>(null);
	const [scbaSynced, setScbaSynced] = useState<AccountState | null>(null);

	// Reactivity: cuando la sync termina o falla, el endpoint quedó stale respecto
	// del estado real. Leemos pjnSync/scbaSync del store para actualizar el chip
	// sin esperar a que el usuario recargue.
	const pjnSync = useSelector((state: any) => state.pjnSync);
	const scbaSync = useSelector((state: any) => state.scbaSync);

	// Fetch del endpoint:
	//   - en mount (un user ya conectado desde sesión anterior tiene Redux vacío
	//     pero credencial válida en backend);
	//   - cuando credentialsChangedAt cambia (mutación local: link/unlink/...).
	// El status real de la credencial sólo lo sabe el backend tras link/unlink,
	// por eso esa rama requiere HTTP. Para sync completed/error usamos el slice
	// directo (ver useEffects más abajo).
	useEffect(() => {
		pjnCredentialsService
			.getCredentialsStatus()
			.then((response) => {
				// "Conectada" no es solo "isValid=true en este instante" — un error
				// transitorio (NETWORK_ERROR, PORTAL_TIMEOUT) deja la cred enabled +
				// verified pero baja isValid temporalmente. Si fuéramos estrictos con
				// isValid, el badge diría "no conectada" cuando la cred sí está vinculada
				// y operativa, solo con error técnico. Criterio: tiene cred + enabled +
				// verified (login funcionó alguna vez) + no marcada como inválida.
				// CREDENTIAL_INVALID y REQUIRED_ACTION sí marcan credentialInvalid=true
				// → caen al branch "no conectada", correcto.
				const d = response.data;
				if (!response.success || !response.hasCredentials || !d) {
					setPjnSynced("disconnected");
				} else if (isPjnCredentialBroken(d)) {
					setPjnSynced("attention");
				} else {
					setPjnSynced(isPjnConnected(d) && d.verified === true ? "connected" : "disconnected");
				}
			})
			.catch(() => {
				setPjnSynced("disconnected");
			});
	}, [pjnSync?.credentialsChangedAt]);

	useEffect(() => {
		scbaCredentialsService
			.getCredentialsStatus()
			.then((response) => {
				// Criterio único de "conectada" (S15): habilitada, no expirada, sin error.
				// Una cuenta sincronizando ya cuenta como conectada.
				const d = response.data;
				if (!response.success || !response.hasCredentials || !d) {
					setScbaSynced("disconnected");
				} else if (isScbaCredentialBroken(d)) {
					setScbaSynced("attention");
				} else {
					setScbaSynced(isScbaConnected(d) ? "connected" : "disconnected");
				}
			})
			.catch(() => {
				setScbaSynced("disconnected");
			});
	}, [scbaSync?.credentialsChangedAt]);

	// Reactividad post-sync: aplicar el resultado directamente desde Redux sin HTTP.
	// completedAt cambia → connected. hasError cambia → attention (la cred sigue
	// vinculada, pero falló: hay que actualizarla desde Integraciones).
	useEffect(() => {
		if (pjnSync?.completedAt) setPjnSynced("connected");
	}, [pjnSync?.completedAt]);
	useEffect(() => {
		if (pjnSync?.hasError) setPjnSynced("attention");
	}, [pjnSync?.hasError]);
	useEffect(() => {
		if (scbaSync?.completedAt) setScbaSynced("connected");
	}, [scbaSync?.completedAt]);
	useEffect(() => {
		if (scbaSync?.hasError) setScbaSynced("attention");
	}, [scbaSync?.hasError]);

	const pjnTooltip =
		pjnSynced === null
			? "PJN · Poder Judicial de la Nación — Cargando estado…"
			: pjnSynced === "connected"
			? "PJN · Cuenta conectada — Click para administrar"
			: pjnSynced === "attention"
			? "PJN · Requiere atención — Tus credenciales fueron rechazadas. Click para actualizarlas"
			: onPjnClick
			? "PJN · Cuenta no conectada — Click para agregar una causa del Poder Judicial de la Nación"
			: "PJN · Cuenta no conectada — Click para conectar y sincronizar tus causas";

	const scbaTooltip =
		scbaSynced === null
			? "BA · Buenos Aires — Cargando estado…"
			: scbaSynced === "connected"
			? "BA · Cuenta conectada — Click para administrar"
			: scbaSynced === "attention"
			? "BA · Requiere atención — El portal rechazó tus credenciales. Click para actualizarlas"
			: onBaClick
			? "BA · Cuenta no conectada — Click para agregar una causa del Poder Judicial de la Provincia"
			: "BA · Buenos Aires — No conectada";

	const pjnState: JurisdictionState = pjnSynced === null ? "loading" : pjnSynced;
	const scbaState: JurisdictionState = scbaSynced === null ? "loading" : scbaSynced;

	// Ruta de la vista de Integraciones donde se administra cada cuenta vinculada.
	// `TabPjnIntegration` lee el query param `view` para mostrar el tab correcto.
	// Diseñado para extender a nuevas integraciones (mev, eje, ...): basta agregar
	// el valor al ToggleButtonGroup y pasarlo acá.
	const buildIntegrationsPath = (provider: "pjn" | "scba") => `/apps/profiles/account/pjn?view=${provider}`;

	// Click handler PJN:
	//   - Conectada o con credencial rechazada → ir a integraciones tab=pjn
	//     (administrar / actualizar contraseña).
	//   - No conectada → usar callback del padre (típicamente abre modal "agregar
	//     causa"); si no hay callback, fallback a integraciones tab=pjn.
	const handlePjnClick = () => {
		if (pjnSynced === "connected" || pjnSynced === "attention") {
			navigate(buildIntegrationsPath("pjn"));
		} else if (onPjnClick) {
			onPjnClick();
		} else {
			navigate(buildIntegrationsPath("pjn"));
		}
	};

	// Click handler SCBA: mismo patrón, pero apunta al tab SCBA cuando va a integraciones.
	const handleScbaClick = () => {
		if (scbaSynced === "connected" || scbaSynced === "attention") {
			navigate(SCBA_PROFILE_PATH);
		} else if (onBaClick) {
			onBaClick();
		}
	};

	const EXTRA_JURISDICTIONS_COUNT = 3;

	return (
		<Stack direction="row" alignItems="center" spacing={0.75}>
			{/* Viewport de ancho fijo — overflow oculto, nunca crece ni envuelve a una
			    segunda línea. Adentro, las 2 páginas van una al lado de la otra y sólo
			    se anima el transform del track; ver comentario en el estado de arriba. */}
			<Box sx={{ position: "relative", overflow: "hidden", width: slotWidth || "auto", maxWidth: "100%", height: 34, flexShrink: 0 }}>
				<Box
					sx={{
						display: "flex",
						position: "absolute",
						top: 0,
						left: 0,
						transform: `translateX(${showMoreJurisdictions ? -slotWidth : 0}px)`,
						transition: "transform 320ms cubic-bezier(0.4, 0, 0.2, 1)",
					}}
				>
					<Stack ref={page0Ref} direction="row" spacing={0.75} sx={{ width: slotWidth || "auto", flexShrink: 0 }}>
						<JurisdictionPill
							logoSrc={PJN_LOGO_URL}
							alt="PJN"
							logoBg="#222E43"
							label="PJN"
							tooltip={pjnTooltip}
							state={pjnState}
							onClick={handlePjnClick}
						/>
						<JurisdictionPill
							logoSrc={logoPJBuenosAires}
							alt="PJ Buenos Aires"
							logoBg="#f8f8f8"
							label="BA"
							tooltip={scbaTooltip}
							state={scbaState}
							onClick={scbaSynced === "connected" || scbaSynced === "attention" || onBaClick ? handleScbaClick : undefined}
						/>
						<JurisdictionPill
							logoSrc={CABA_LOGO_URL}
							alt="PJ CABA"
							logoBg="#f8f8f8"
							label="CABA"
							tooltip={
								onCabaClick ? "CABA · Ciudad de Buenos Aires — Click para agregar una causa individual" : "CABA · Ciudad de Buenos Aires"
							}
							state="shortcut"
							onClick={onCabaClick}
						/>
					</Stack>
					{/* IOL-8: las 3 jurisdicciones "extra" son todas shortcut (sin cuenta
					    propia), igual patrón que CABA — un click abre el wizard de alta con
					    esa jurisdicción pre-seleccionada (ver handleOpen{Salta,Catamarca,
					    Mendoza}Folder en folders.tsx). Montada siempre (no condicional) para
					    que el ResizeObserver pueda medirla incluso mientras está fuera de
					    vista, y para no perder el estado si tuviera alguno. */}
					<Stack ref={page1Ref} direction="row" spacing={0.75} sx={{ width: slotWidth || "auto", flexShrink: 0 }}>
						<JurisdictionPill
							logoSrc={PJSALTA_LOGO_URL}
							alt="PJ Salta"
							logoBg="#ffffff"
							label="Salta"
							tooltip={
								onSaltaClick
									? "PJ Salta · Poder Judicial de Salta — Click para agregar una causa individual"
									: "PJ Salta · Poder Judicial de Salta"
							}
							state="shortcut"
							onClick={onSaltaClick}
						/>
						<JurisdictionPill
							logoSrc={logoPJCatamarca}
							alt="PJ Catamarca"
							logoBg="#ffffff"
							label="Catamarca"
							tooltip={
								onCatamarcaClick
									? "PJ Catamarca · Poder Judicial de Catamarca — Click para agregar una causa individual"
									: "PJ Catamarca · Poder Judicial de Catamarca"
							}
							state="shortcut"
							onClick={onCatamarcaClick}
						/>
						<JurisdictionPill
							logoSrc={logoPJMendoza}
							alt="PJ Mendoza"
							logoBg="#ffffff"
							label="Mendoza"
							tooltip={
								onMendozaClick
									? "PJ Mendoza · Poder Judicial de Mendoza — Click para agregar una causa individual"
									: "PJ Mendoza · Poder Judicial de Mendoza"
							}
							state="shortcut"
							onClick={onMendozaClick}
						/>
					</Stack>
				</Box>
			</Box>
			<Tooltip title={showMoreJurisdictions ? "Volver" : `Ver ${EXTRA_JURISDICTIONS_COUNT} jurisdicciones más`} arrow placement="top">
				<Box
					component="button"
					onClick={() => setShowMoreJurisdictions((v) => !v)}
					aria-label={showMoreJurisdictions ? "Ocultar jurisdicciones adicionales" : `Ver ${EXTRA_JURISDICTIONS_COUNT} jurisdicciones más`}
					aria-expanded={showMoreJurisdictions}
					sx={{
						display: "inline-flex",
						alignItems: "center",
						justifyContent: "center",
						width: 34,
						height: 34,
						borderRadius: "50%",
						border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.24 : 0.16)}`,
						bgcolor: theme.palette.background.paper,
						cursor: "pointer",
						transition: "background-color 0.15s ease, border-color 0.15s ease, transform 0.15s ease",
						flexShrink: 0,
						font: "inherit",
						appearance: "none",
						color: alpha(BRAND_BLUE, isDark ? 0.85 : 0.7),
						"&:hover": {
							bgcolor: alpha(BRAND_BLUE, isDark ? 0.2 : 0.09),
							borderColor: alpha(BRAND_BLUE, isDark ? 0.42 : 0.28),
						},
						"&:active": { transform: "scale(0.9)" },
						"&:focus-visible": {
							outline: `2px solid ${alpha(BRAND_BLUE, 0.45)}`,
							outlineOffset: 2,
						},
					}}
				>
					{/* Apunta hacia "las otras opciones" y se da vuelta 180° al
					    expandir — misma flecha vuelve a apuntar "hacia atrás" para
					    volver, sin necesitar texto "más/menos". */}
					<ArrowRight2
						size={16}
						variant="Bold"
						style={{ transform: showMoreJurisdictions ? "rotate(180deg)" : "none", transition: "transform 0.2s ease" }}
					/>
				</Box>
			</Tooltip>
		</Stack>
	);
};

// ==============================|| RESOURCE USAGE BAR (NAMED EXPORT) ||============================== //

export const ResourceUsageBar = ({
	resourceType,
	compact = false,
	barWidth,
	onCabaClick,
	onBaClick,
	onPjnClick,
	onSaltaClick,
	onCatamarcaClick,
	onMendozaClick,
	disableContainerPadding = false,
}: ResourceUsageBarProps) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const containerPx = disableContainerPadding ? 0 : compact ? { xs: 2, sm: 3 } : 0;
	const containerPy = disableContainerPadding ? 0 : compact ? 1 : 0;
	const userStats = useSelector((state) => state.userStats.data);
	const loading = useSelector((state) => state.userStats.loading);

	// Self-fetch si no hay datos disponibles
	useEffect(() => {
		if (!userStats?.planInfo && !loading) {
			dispatch(fetchUserStats() as any);
		}
	}, [userStats?.planInfo, loading]);

	const config = RESOURCE_CONFIG[resourceType];
	const { count, limit } = usoDe(resourceType, userStats);
	const isUnlimited = limit === 0;
	const percentage = isUnlimited ? 0 : Math.min((count / limit) * 100, 100);
	const color = getUsageColor(percentage);
	const isFolders = resourceType === "folders";
	// El plan es del titular (9/12/2026): a un integrante que no es titular ni admin la barra le mostraba el uso del
	// equipo contra el límite de su propio plan («507 / 5» en rojo). Sin barra; las insignias de sincronización quedan.
	const { isTeamMode, isAdmin: isTeamManager } = useTeam();
	const hidePlan = isTeamMode && !isTeamManager;

	const syncBadges =
		isFolders && compact ? (
			<Box sx={{ mt: hidePlan ? 0 : 1.25, display: "flex", justifyContent: { xs: "flex-start", md: "flex-end" } }}>
				<FoldersSyncBadges
					onCabaClick={onCabaClick}
					onBaClick={onBaClick}
					onPjnClick={onPjnClick}
					onSaltaClick={onSaltaClick}
					onCatamarcaClick={onCatamarcaClick}
					onMendozaClick={onMendozaClick}
				/>
			</Box>
		) : null;

	if (hidePlan) return syncBadges ? <Box sx={{ px: containerPx, py: containerPy }}>{syncBadges}</Box> : null;

	// Skeleton mientras carga
	if (loading && !userStats?.planInfo) {
		return (
			<Box sx={{ px: containerPx, py: containerPy }}>
				<Stack direction="row" alignItems="center" spacing={1.5}>
					<Skeleton variant="circular" width={18} height={18} />
					<Skeleton variant="text" width={70} />
					<Skeleton variant="rectangular" height={compact ? 9 : 10} sx={{ flex: 1, borderRadius: 1.25 }} />
					<Skeleton variant="text" width={50} />
				</Stack>
			</Box>
		);
	}

	// No mostrar si no hay datos de plan
	if (!userStats?.planInfo) return null;

	return (
		<Box sx={{ px: containerPx, py: containerPy }}>
			<Stack direction="row" alignItems="center" spacing={1.5}>
				<Box sx={{ color: isUnlimited ? theme.palette.text.secondary : theme.palette[color].main, display: "flex" }}>{config.icon}</Box>
				<Typography variant="caption" sx={{ fontWeight: 500, minWidth: 85 }}>
					{config.label}
				</Typography>
				{isUnlimited ? (
					<Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
						Ilimitado
					</Typography>
				) : (
					<>
						<Tooltip
							title={`${isFolders ? "Carpetas activas del plan" : config.label}: ${usoTexto(resourceType, count, limit).replace(
								" / ",
								" de ",
							)} (${Math.round(percentage)}%)`}
							placement="top"
						>
							<LinearProgress
								variant="determinate"
								value={percentage}
								color={color}
								aria-label={isFolders ? `Carpetas activas del plan: ${count} de ${limit}` : `${config.label}: ${count} de ${limit}`}
								aria-valuenow={count}
								aria-valuemin={0}
								aria-valuemax={limit}
								sx={{
									flex: 1,
									// Subimos altura de 6→9 en compact para que tenga más presencia
									// visual incluso cuando la columna del header queda angosta.
									height: compact ? 9 : 10,
									borderRadius: 1.25,
									minWidth: 80,
									backgroundColor: alpha(theme.palette.text.primary, isDark ? 0.18 : 0.08),
									"& .MuiLinearProgress-bar": {
										borderRadius: 1.25,
									},
								}}
							/>
						</Tooltip>
						<Tooltip title={isFolders ? "Carpetas activas del plan" : config.label} placement="top">
							<Typography
								variant="caption"
								color="text.secondary"
								sx={{ minWidth: 55, textAlign: "right", cursor: "default", fontVariantNumeric: "tabular-nums" }}
							>
								{usoTexto(resourceType, count, limit)}
							</Typography>
						</Tooltip>
					</>
				)}
			</Stack>

			{/* Sync pills jurisdiccionales — fila propia debajo de la barra. Mantiene
			    el agrupamiento visual (mismo card) sin amontonar todo en una sola
			    línea. Escala bien cuando se sumen más jurisdicciones. */}
			{syncBadges}
		</Box>
	);
};

// ==============================|| RESOURCE USAGE WIDGET (DEFAULT EXPORT) ||============================== //

const ResourceUsageWidget = ({ title = "Uso de Recursos", conAlmacenamiento = false }: ResourceUsageWidgetProps) => {
	const navigate = useNavigate();
	const userStats = useSelector((state) => state.userStats.data);
	const loading = useSelector((state) => state.userStats.loading);

	// Self-fetch si no hay datos disponibles
	useEffect(() => {
		if (!userStats?.planInfo && !loading) {
			dispatch(fetchUserStats() as any);
		}
	}, [userStats?.planInfo, loading]);

	// Calcular si algún recurso está en zona crítica
	// Almacenamiento si se pide; integrantes solo si la cuenta es de un equipo (el hub manda el cupo).
	const resources: ResourceType[] = [
		"folders",
		"contacts",
		"calculators",
		...(conAlmacenamiento ? (["storage"] as ResourceType[]) : []),
		...(typeof userStats?.planInfo?.limits?.teamMembers === "number" ? (["teamMembers"] as ResourceType[]) : []),
	];
	const maxPercentage = resources.reduce((max, type) => {
		const { count, limit } = usoDe(type, userStats);
		if (limit === 0) return max;
		return Math.max(max, Math.min((count / limit) * 100, 100));
	}, 0);
	const headerColor = getUsageColor(maxPercentage);

	// Skeleton mientras carga
	if (loading && !userStats?.planInfo) {
		return (
			<MainCard>
				<Stack spacing={2}>
					<Stack direction="row" alignItems="center" spacing={2}>
						<Skeleton variant="rounded" width={40} height={40} />
						<Skeleton variant="text" width={120} />
					</Stack>
					{[0, 1, 2].map((i) => (
						<Stack key={i} direction="row" alignItems="center" spacing={1.5}>
							<Skeleton variant="circular" width={18} height={18} />
							<Skeleton variant="text" width={70} />
							<Skeleton variant="rectangular" height={8} sx={{ flex: 1, borderRadius: 1 }} />
							<Skeleton variant="text" width={50} />
						</Stack>
					))}
				</Stack>
			</MainCard>
		);
	}

	if (!userStats?.planInfo) return null;

	const anyNearLimit = maxPercentage >= 80;

	return (
		<MainCard>
			<Stack spacing={2}>
				{/* Header */}
				<Stack direction="row" alignItems="center" justifyContent="space-between">
					<Stack direction="row" alignItems="center" spacing={2}>
						<Avatar variant="rounded" color={headerColor}>
							<StatusUp />
						</Avatar>
						<Stack spacing={0.5}>
							<Typography variant="subtitle1">{title}</Typography>
							{userStats.planInfo.planName && (
								<Typography variant="caption" color="text.secondary">
									{cleanPlanDisplayName(userStats.planInfo.planName)}
								</Typography>
							)}
						</Stack>
					</Stack>
					{anyNearLimit && (
						<Chip
							label="Mejorar plan"
							color="warning"
							size="small"
							variant="outlined"
							onClick={() => navigate("/suscripciones/tables")}
							sx={{ cursor: "pointer" }}
						/>
					)}
				</Stack>

				{/* Barras de recursos */}
				{resources.map((type) => (
					<ResourceUsageBar key={type} resourceType={type} />
				))}
			</Stack>
		</MainCard>
	);
};

export default ResourceUsageWidget;
