import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink, useLocation } from "react-router-dom";
import { useDispatch } from "react-redux";

// material-ui
import { useTheme, alpha } from "@mui/material/styles";
import { Box, Container, Grid, Stack, Typography } from "@mui/material";

// third-party
import { motion } from "framer-motion";

// project-imports
import PlanCard from "components/cards/PlanCard";
import ApiService, { Plan } from "store/reducers/ApiService";
import { PLANES_RESPALDO } from "data/planesRespaldo";
import CustomBreadcrumbs from "components/guides/CustomBreadcrumbs";
import PageBackground from "components/PageBackground";
import McpAddonCard from "sections/mcp/McpAddonCard";
import { usePublicIntegrations } from "hooks/usePublicIntegrations";
import useMcpAddon from "hooks/useMcpAddon";
import { cleanPlanDisplayName, getCurrentEnvironment } from "utils/planPricingUtils";
import { pushGTMEvent } from "utils/gtm";
import { MCP_ADDON_ANCHOR, MCP_ADDON_NAME, MCP_ADDON_REQUIRED_PLANS, isMcpAddonVisible } from "utils/mcpAddonState";
import { planNamesList } from "utils/planNames";
import { openSnackbar } from "store/reducers/snackbar";
import PlanCheckoutAddonOption from "sections/mcp/PlanCheckoutAddonOption";
import usePlanCheckoutAddon, { type PlanCheckoutAddonOptions } from "hooks/usePlanCheckoutAddon";
import { getPlanPricing } from "utils/planPricingUtils";
import { activePercentOff, addAmounts, isAddonCompatiblePlan, PLAN_CHECKOUT_ADDON_CODES, planShortName } from "utils/planCheckoutAddon";
import PlanCheckoutBlocksOption from "sections/addons/PlanCheckoutBlocksOption";
import PrevisionalPackPublicCard from "sections/addons/PrevisionalPackPublicCard";
import usePlanCheckoutBlocks from "hooks/usePlanCheckoutBlocks";
import useAuth from "hooks/useAuth";
import ExtraFoldersStripCard from "sections/plans/ExtraFoldersStripCard";
import PlansComparison from "sections/plans/PlansComparison";
import PackOfferCard from "sections/plans/PackOfferCard";
import { discountDurationLabel, findPackOffer, packBlocks, packWantsConnector } from "utils/planCheckoutPack";
import {
	BLOCKS_PLAN_ID,
	blocksMonthlyCost,
	EXTRA_FOLDERS_KEY,
	formatPlanBlocksTotal,
	planCheckoutBlocksErrorMessage,
	withBlocks,
} from "utils/planCheckoutBlocks";
import { trackActivity } from "utils/productAnalytics";

// ============================== TOKENS ============================== //
// Compartidos con PlanCard. Mantener en sync con sections/landing/Planes.tsx.
const BRAND_BLUE = "#3A7BFF";

// Cupos que muestra cada tarjeta; el resto está en la tabla comparativa.
const SUMMARY_RESOURCES = ["folders", "teamMembers", "aiQueriesPerMonth", "jurisprudenciaSearchPerMonth"];

// ============================== HELPERS ============================== //

// El plan recomendado es el estándar — mismo criterio que la landing.
const HIGHLIGHTED_PLAN_ID = "standard";
const isHighlightedPlan = (planId: string): boolean => planId === HIGHLIGHTED_PLAN_ID;

// Texto del CTA por plan — consistente con la landing.
const ctaLabelFor = (plan: Plan, loadingPlanId: string | null): string => {
	if (!plan.isActive) return "No disponible";
	if (loadingPlanId === plan.planId) return "Procesando...";
	if (plan.planId === "free") return "Empezar gratis";
	return `Probar ${cleanPlanDisplayName(plan.displayName)}`;
};

// Los botones van al registro con el plan elegido, igual que el teaser de la
// landing (source=plan_teaser). Iban a /login: quien llegaba desde un precio de
// Google Ads caía en el inicio de sesión y se perdían el origen y el plan.
const registerUrlFor = (planId: string): string => `/register?source=plans_page&plan=${encodeURIComponent(planId)}`;

const trackPlanCTA = (planId: string) => {
	pushGTMEvent("cta_click_plans_page", { source: "plans_page", plan: planId });
};

// ============================== PLANS ============================== //

const Plans = () => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const dispatch = useDispatch();
	const { hash } = useLocation();
	const { integrations } = usePublicIntegrations();
	const { addon } = useMcpAddon();

	// Tarjeta del add-on "Conectores de IA" (mcp_access, cubre Claude.ai y ChatGPT):
	// visible con la integración abierta al público (también para anónimos), o si el
	// usuario ya lo tiene, tiene acceso beta o es admin (venta cerrada, puede comprar
	// igual) — isMcpAddonVisible, misma regla que Cuenta → Suscripción. Ojo: si /me
	// falla al cargar (hub reiniciando), la SPA queda como anónima y con la venta
	// cerrada la tarjeta no aparece aunque la sesión exista.
	const showMcpAddon = integrations.claudeAi.enabled || integrations.chatGpt.enabled || isMcpAddonVisible(addon);

	// Las tarjetas se dibujan desde el primer momento con el respaldo estático y
	// se actualizan en sitio cuando responde la API (mismo criterio que la sección
	// Planes de la landing). Antes había un indicador de carga que después se
	// reemplazaba por las cuatro tarjetas: todo lo de abajo saltaba (CLS 0,98) y
	// quien llegaba desde un precio del anuncio veía una página sin precios.
	const [plans, setPlans] = useState<Plan[]>(PLANES_RESPALDO);
	const [loadingPlanId, setLoadingPlanId] = useState<string | null>(null);

	// Plan + add-on "Conectores de IA" en un solo checkout (logueado y SIN plan pago, con
	// el add-on a la venta): los planes pagos muestran el checkbox y su CTA abre el
	// checkout directo (con o sin add-on). El resto de los usuarios sigue yendo al
	// registro como siempre (los de plan pago cambian de plan desde /suscripciones/tables).
	const addonCheckout = usePlanCheckoutAddon();
	// Bloques de «Causas adicionales» en el mismo pago que Premium (utils/planCheckoutBlocks).
	const planBlocks = usePlanCheckoutBlocks();
	const { isLoggedIn } = useAuth();

	// Pack (combo) propuesto por un cupón vigente (utils/planCheckoutPack): tarjeta propia arriba
	// de los planes con el plan + bloques + conector ya elegidos. Comparte la selección con la
	// tarjeta del plan, así que editar en una se ve en la otra. Solo en la rama de alta (logueado
	// sin plan pago, con el checkout directo disponible). Esta es la vista PÚBLICA: solo packs de
	// cupones para todos; los dirigidos a una persona se ofrecen en Cuenta → Suscripción.
	const packOffer = useMemo(() => findPackOffer(plans, { publicOnly: true }), [plans]);
	const packPlanId = packOffer?.plan.planId ?? null;
	const packOffersAddon = !!packPlanId && addonCheckout.offer && isAddonCompatiblePlan(packPlanId);
	const packOffersBlocks = packOffersAddon && planBlocks.offer && packPlanId === BLOCKS_PLAN_ID;
	const showPack = !!packOffer && !!isLoggedIn && packOffersAddon;
	const [packApplied, setPackApplied] = useState<string | null>(null);
	useEffect(() => {
		if (!packOffer || !showPack) return;
		const key = `${packOffer.discount.code}:${packOffersBlocks ? "b" : "-"}`;
		if (packApplied === key) return;
		if (packOffersBlocks) planBlocks.setBlocks(packBlocks(packOffer.pack));
		addonCheckout.setSelected(packOffer.plan.planId, packWantsConnector(packOffer.pack));
		setPackApplied(key);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [packOffer, showPack, packOffersBlocks, packApplied]);

	const snackbar = (message: string, color: "success" | "error" | "warning" | "info") =>
		dispatch(openSnackbar({ open: true, message, variant: "alert", alert: { color }, close: true }));

	/** POST /api/subscriptions/checkout (alta) y redirección a Stripe. Devuelve la respuesta. */
	const startPlanCheckout = async (plan: Plan, addonOptions?: PlanCheckoutAddonOptions) => {
		setLoadingPlanId(plan.planId);
		trackActivity("subscription_checkout_start", { plan: plan.planId, mode: addonOptions ? "plan_addon" : "plan" });
		try {
			const discountCode = plan.activeDiscounts && plan.activeDiscounts.length > 0 ? plan.activeDiscounts[0].code : undefined;
			const res = (await ApiService.subscribeToPlan(
				plan.planId,
				`${window.location.origin}/apps/subscription/success`,
				`${window.location.origin}/plans`,
				discountCode,
				addonOptions,
			)) as any;
			if (res?.success && res.url) {
				window.location.href = res.url;
				return res;
			}
			if (res?.success) {
				// Sin url: el hub detectó una suscripción viva (desincronización) u otra respuesta informativa.
				snackbar(res.message || "Revisá tu suscripción desde Cuenta → Suscripción.", "info");
				return res;
			}
			if (addonOptions && res?.code && PLAN_CHECKOUT_ADDON_CODES.has(res.code)) return res; // lo resuelve el diálogo
			const isBusinessRejection = typeof res?.statusCode === "number" && res.statusCode >= 400 && res.statusCode < 500;
			snackbar(res?.message || "No se pudo iniciar el pago.", isBusinessRejection ? "warning" : "error");
			if (!isBusinessRejection) ApiService.reportFailedCheckout(plan.planId, res?.message || "Respuesta no exitosa al iniciar el checkout");
			return res;
		} finally {
			setLoadingPlanId(null);
		}
	};

	/**
	 * «Suscribirme» / «Contratar el pack»: abre el diálogo del conector si está marcado (acepta la
	 * política) y lanza el checkout de alta con el plan, los bloques y el conector elegidos. Lo
	 * comparten la tarjeta del plan y la tarjeta del pack.
	 */
	const launchCheckout = (
		plan: Plan,
		blocksHere: number,
		comboPlanName: string,
		comboPlanPrice: number | null,
		planCurrency: string | undefined,
		percentOff: number | null,
	) => {
		trackPlanCTA(plan.planId);
		addonCheckout.begin({
			planId: plan.planId,
			planName: comboPlanName,
			planPrice: comboPlanPrice,
			planCurrency,
			discountPercent: percentOff,
			proceed: async (addonOptions) => {
				if (blocksHere <= 0) return startPlanCheckout(plan, addonOptions);
				const res = await startPlanCheckout(plan, {
					addons: withBlocks(addonOptions?.addons, blocksHere),
					acceptedPolicyVersion: addonOptions?.acceptedPolicyVersion ?? null,
				});
				// Rechazo de los bloques (devuelto sin aviso): avisar acá y cerrar el diálogo del conector.
				const blocksOnly = !addonOptions;
				if (
					res?.success === false &&
					res.code &&
					PLAN_CHECKOUT_ADDON_CODES.has(res.code) &&
					(blocksOnly || res.addon === EXTRA_FOLDERS_KEY)
				) {
					snackbar(planCheckoutBlocksErrorMessage(res.code, res.reason, res.message), "info");
					planBlocks.reset();
					planBlocks.refresh();
					return { success: false, code: "BLOCKS_REJECTED" };
				}
				return res;
			},
		});
	};

	/** Precios y combo de un plan para el checkout directo (tarjeta del plan y tarjeta del pack). */
	const comboFor = (plan: Plan) => {
		const pricing = getPlanPricing(plan);
		const addonPlanName = planShortName(plan.displayName);
		const addonPlanPrice = pricing.billingPeriod === "monthly" ? pricing.basePrice : null;
		const offerBlocksHere = planBlocks.offer && plan.planId === BLOCKS_PLAN_ID && addonPlanPrice !== null;
		const blocksHere = offerBlocksHere ? planBlocks.blocks : 0;
		const blocksCost = blocksMonthlyCost(blocksHere, planBlocks.unitPrice);
		const comboPlanName = blocksHere > 0 ? `${addonPlanName} + ${blocksHere} ${blocksHere === 1 ? "bloque" : "bloques"}` : addonPlanName;
		const comboPlanPrice =
			blocksHere > 0 && addonPlanPrice !== null && blocksCost !== null ? addAmounts(addonPlanPrice, blocksCost) : addonPlanPrice;
		// Descuento porcentual vigente para este usuario (dirigido o público): el checkout lo
		// aplica a todos los ítems, así que los totales del combo lo muestran también.
		const percentOff = activePercentOff(plan.activeDiscounts?.[0]);
		return { pricing, addonPlanName, addonPlanPrice, offerBlocksHere, blocksHere, blocksCost, comboPlanName, comboPlanPrice, percentOff };
	};

	// Plan gratuito → subir al grid de planes (sin redirect, ya estás en /plans).
	const handleMcpUpgrade = () => {
		window.scrollTo({ top: 0, behavior: "smooth" });
		dispatch(
			openSnackbar({
				open: true,
				message: `Elegí un plan ${planNamesList(addon?.requiredPlans ?? MCP_ADDON_REQUIRED_PLANS, plans)} para sumar ${MCP_ADDON_NAME}.`,
				variant: "alert",
				alert: { color: "info" },
				close: true,
			}),
		);
	};

	// Deep link /plans#conectores-ia: bajar a la tarjeta del add-on cuando se monta.
	useEffect(() => {
		if (hash !== `#${MCP_ADDON_ANCHOR}` || !showMcpAddon) return;
		const t = setTimeout(() => document.getElementById(MCP_ADDON_ANCHOR)?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
		return () => clearTimeout(t);
	}, [hash, showMcpAddon]);

	const breadcrumbItems = [{ title: "Inicio", to: "/" }, { title: "Planes y Precios" }];

	useEffect(() => {
		let cancelled = false;
		const fetchPlans = async () => {
			try {
				const response = await ApiService.getPublicPlans();
				if (!cancelled && response.success && response.data?.length) {
					setPlans(response.data);
				}
			} catch {
				// silencioso: quedan los valores del respaldo
			}
		};
		fetchPlans();
		return () => {
			cancelled = true;
		};
	}, []);

	// `currentEnv` ya no se usa acá — la lógica de visibility vive en PlanCard.
	void getCurrentEnvironment;

	return (
		<Box
			component="section"
			sx={{
				pt: { xs: 10, md: 10.5 },
				pb: { xs: 6, md: 10 },
				position: "relative",
				overflow: "hidden",
			}}
		>
			<PageBackground variant="light" />

			{/* Spotlight atmosférico detrás del plan destacado — mismo lenguaje
			    que la sección Planes de la landing (radial brand-blue blur). */}
			<Box
				aria-hidden
				sx={{
					position: "absolute",
					top: "55%",
					left: "50%",
					transform: "translate(-50%, -50%)",
					width: { xs: 520, md: 880 },
					height: { xs: 520, md: 880 },
					borderRadius: "50%",
					background: `radial-gradient(circle, ${alpha(BRAND_BLUE, isDark ? 0.14 : 0.08)} 0%, ${alpha(
						BRAND_BLUE,
						isDark ? 0.05 : 0.03,
					)} 40%, transparent 70%)`,
					filter: "blur(70px)",
					pointerEvents: "none",
					zIndex: 0,
				}}
			/>

			<Container sx={{ position: "relative", zIndex: 1 }}>
				<CustomBreadcrumbs items={breadcrumbItems} />

				{/* Hero — typography editorial coherente con landing */}
				<Box sx={{ textAlign: "center", mt: { xs: 2, md: 0 }, mb: { xs: 4, md: 3.5 } }}>
					<motion.div
						initial={{ opacity: 0, y: 30 }}
						animate={{ opacity: 1, y: 0 }}
						transition={{ type: "spring", stiffness: 150, damping: 30 }}
					>
						<Typography
							variant="h1"
							sx={{
								fontSize: { xs: "2rem", sm: "2.5rem", md: "2rem" },
								fontWeight: 600,
								lineHeight: 1.08,
								letterSpacing: "-0.025em",
								textWrap: "balance",
								mb: { xs: 2, md: 0.5 },
								color: isDark ? theme.palette.grey[50] : theme.palette.grey[900],
							}}
						>
							Planes para cada tamaño de estudio
						</Typography>
					</motion.div>
					<motion.div
						initial={{ opacity: 0, y: 20 }}
						animate={{ opacity: 1, y: 0 }}
						transition={{ type: "spring", stiffness: 150, damping: 30, delay: 0.1 }}
					>
						<Typography
							sx={{
								maxWidth: 640,
								mx: "auto",
								fontSize: "1rem",
								fontWeight: 400,
								lineHeight: 1.5,
								letterSpacing: "-0.005em",
								color: theme.palette.text.secondary,
								textWrap: "pretty",
							}}
						>
							Elegí el plan que mejor se adapte a tu estudio. Cambiá cuando quieras.
						</Typography>
					</motion.div>
				</Box>

				{showPack &&
					packOffer &&
					(() => {
						const { pricing, addonPlanName, addonPlanPrice, blocksHere, comboPlanName, comboPlanPrice, percentOff } = comboFor(
							packOffer.plan,
						);
						const badge =
							packOffer.discount.badge || (percentOff !== null ? `${percentOff} % OFF ${discountDurationLabel(packOffer.discount)}` : null);
						return (
							<PackOfferCard
								title={packOffer.pack.title || "Pack para tu estudio"}
								subtitle={packOffer.pack.subtitle || packOffer.discount.promotionalMessage || null}
								badge={badge}
								planId={packOffer.plan.planId}
								planName={addonPlanName}
								planPrice={addonPlanPrice}
								currency={pricing.currency || "usd"}
								planFolders={packOffer.plan.resourceLimits?.find((r) => r.name === "folders")?.limit ?? null}
								blocks={{
									offer: packOffersBlocks,
									value: planBlocks.blocks,
									max: planBlocks.maxBlocks,
									unitPrice: planBlocks.unitPrice,
									foldersPerBlock: planBlocks.foldersPerBlock,
									onChange: planBlocks.setBlocks,
								}}
								connector={{
									offer: packOffersAddon,
									checked: addonCheckout.isSelected(packOffer.plan.planId),
									price: addonCheckout.addonPrice.amount,
									onChange: (checked) => addonCheckout.setSelected(packOffer.plan.planId, checked),
								}}
								percentOff={percentOff}
								durationLabel={discountDurationLabel(packOffer.discount)}
								cta={{
									label: packOffer.pack.ctaLabel || "Contratar el pack",
									onClick: () => launchCheckout(packOffer.plan, blocksHere, comboPlanName, comboPlanPrice, pricing.currency, percentOff),
									disabled: loadingPlanId !== null || addonCheckout.busy,
									loading: loadingPlanId === packOffer.plan.planId,
								}}
							/>
						);
					})()}

				<Grid container spacing={3} alignItems="stretch" justifyContent="center">
					{plans.map((plan, idx) => {
						const highlighted = isHighlightedPlan(plan.planId);
						const offerAddonHere = addonCheckout.offer && plan.isActive && isAddonCompatiblePlan(plan.planId);
						const { pricing, addonPlanPrice, offerBlocksHere, blocksHere, comboPlanName, comboPlanPrice, percentOff } = comboFor(plan);
						if (offerAddonHere) {
							return (
								<Grid item xs={12} sm={6} lg={3} key={plan.planId}>
									<PlanCard
										plan={plan}
										highlighted={highlighted}
										animationIdx={idx}
										summaryResources={SUMMARY_RESOURCES}
										dataTestId={`plans-card-${plan.planId}`}
										beforeCta={
											<>
												{offerBlocksHere && (
													<PlanCheckoutBlocksOption
														planId={plan.planId}
														blocks={blocksHere}
														maxBlocks={planBlocks.maxBlocks}
														onChange={planBlocks.setBlocks}
														unitPrice={planBlocks.unitPrice}
														unitCurrency={planBlocks.unitCurrency}
														foldersPerBlock={planBlocks.foldersPerBlock}
														totalLabel={formatPlanBlocksTotal({
															planPrice: addonPlanPrice,
															planCurrency: pricing?.currency,
															planFolders: plan.resourceLimits?.find((r) => r.name === "folders")?.limit ?? null,
															blocks: blocksHere,
															unitPrice: planBlocks.unitPrice,
															unitCurrency: planBlocks.unitCurrency,
															foldersPerBlock: planBlocks.foldersPerBlock,
															discountPercent: percentOff,
														})}
														disabled={loadingPlanId !== null}
													/>
												)}
												<PlanCheckoutAddonOption
													planId={plan.planId}
													checked={addonCheckout.isSelected(plan.planId)}
													onChange={(checked) => addonCheckout.setSelected(plan.planId, checked)}
													addonPrice={addonCheckout.addonPrice.amount}
													addonCurrency={addonCheckout.addonPrice.currency}
													totalLabel={addonCheckout.totalFor(comboPlanName, comboPlanPrice, pricing?.currency, percentOff)}
													disabled={loadingPlanId !== null}
												/>
											</>
										}
										cta={{
											label: loadingPlanId === plan.planId ? "Procesando..." : "Suscribirme",
											disabled: loadingPlanId !== null || addonCheckout.busy,
											loading: loadingPlanId === plan.planId,
											onClick: () => launchCheckout(plan, blocksHere, comboPlanName, comboPlanPrice, pricing?.currency, percentOff),
											variant: highlighted ? "contained" : "outlined",
											color: "primary",
											dataTestId: `plans-cta-${plan.planId}`,
										}}
									/>
								</Grid>
							);
						}
						return (
							<Grid item xs={12} sm={6} lg={3} key={plan.planId}>
								<PlanCard
									plan={plan}
									highlighted={highlighted}
									animationIdx={idx}
									summaryResources={SUMMARY_RESOURCES}
									ctaBelowPrice={!addonCheckout.offer}
									cta={{
										label: ctaLabelFor(plan, loadingPlanId),
										component: RouterLink,
										to: registerUrlFor(plan.planId),
										disabled: !plan.isActive || loadingPlanId !== null,
										loading: loadingPlanId === plan.planId,
										onClick: () => {
											if (!plan.isActive) return;
											trackPlanCTA(plan.planId);
											setLoadingPlanId(plan.planId);
										},
										variant: highlighted ? "contained" : "outlined",
										color: "primary",
									}}
								/>
							</Grid>
						);
					})}
				</Grid>

				{/* Adicionales en una franja. «Conectores de IA»: una tarjeta para ambos asistentes (mcp_access cubre
				    Claude.ai y ChatGPT); NO va a /register salvo para anónimos (source=mcp_addon). Tracking:
				    mcp_plans_cta_click con user_state (la-ads). «Pack Previsional» y «Causas adicionales» aparecen
				    solo con su venta abierta y precio en Stripe; sin ninguno se oculta la franja entera. */}
				<Box sx={{ mt: 3, "&:not(:has([data-addons] > *))": { display: "none" } }}>
					<Stack direction="row" alignItems="baseline" sx={{ flexWrap: "wrap", columnGap: 1.25, mb: 1.25 }}>
						<Typography component="h2" sx={{ fontSize: "1.1rem", fontWeight: 600, letterSpacing: "-0.01em" }}>
							Sumale a tu plan
						</Typography>
						<Typography sx={{ fontSize: "0.85rem", color: "text.secondary" }}>Adicionales opcionales para los planes pagos</Typography>
					</Stack>
					<Box
						data-addons
						sx={{
							display: "grid",
							gap: 2.5,
							gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 290px), 1fr))",
							alignItems: "stretch",
						}}
					>
						{showMcpAddon && (
							<Box id={MCP_ADDON_ANCHOR} sx={{ minWidth: 0, scrollMarginTop: 96 }}>
								<McpAddonCard variant="strip" location="plans_page" plans={plans} onUpgradeClick={handleMcpUpgrade} />
							</Box>
						)}
						<PrevisionalPackPublicCard plans={plans} />
						<ExtraFoldersStripCard plans={plans} />
					</Box>
				</Box>

				<Box sx={{ mt: { xs: 5, md: 7 } }}>
					<PlansComparison plans={plans} highlightedPlanId={HIGHLIGHTED_PLAN_ID} />
				</Box>
				{addonCheckout.dialogs}
			</Container>
		</Box>
	);
};

export default Plans;
