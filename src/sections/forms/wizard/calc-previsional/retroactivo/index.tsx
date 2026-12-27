import React, { useEffect, useMemo, useRef, useState } from "react";

// material-ui
import { Alert, Box, Button, Stack, Typography, Zoom } from "@mui/material";

// third-party
import { enqueueSnackbar } from "notistack";

// project-imports
import AnimateButton from "components/@extended/AnimateButton";
import { Formik, Form } from "formik";
import {
	armarInputRetroactivo,
	calcularRetroactivo,
	registrarRetroactivoBloqueado,
	RetroactivoInput,
	RetroactivoResultado,
} from "services/previsionalService";
import { trackActivity } from "utils/productAnalytics";
import { trackFeatureLocked } from "utils/gtm";
import { fechaCalculo } from "utils/calculatorDate";

import previsionalFormModel from "./formModel/previsionalFormModel";
import formInitialValues from "./formModel/formInitialValues";
import validationSchema from "./formModel/validationSchema";
import RevalidarAlCorregir from "./components/RevalidarAlCorregir";
import { valoresDesdeCalculadora } from "./formModel/valoresDesdeGuardado";
import { PrecargaRetroactivo } from "../haber-caja/formModel/valoresDesdeGuardado";

import FirstForm from "./first";
import SecondForm from "./second";
import ThirdForm from "./third";
import FourthForm from "./fourth";
import FifthForm from "./fifth";
import ResultadoCalculo, { CalculoEnEdicion } from "./components/ResultadoCalculo";
import useSubscription from "hooks/useSubscription";
import { LimitErrorModal } from "sections/auth/LimitErrorModal";
import { ADDON_PACK_PREVISIONAL, MENSAJE_PACK, esFaltaDePack } from "utils/previsionalPack";
import useCasosPrevisionales from "hooks/useCasosPrevisionales";
import useConfirmacion, { AVISO_SOBRESCRIBE } from "sections/addons/ConfirmarCaso";
import { conPlazo, fechaCorta, pideConfirmarCaso } from "services/casosGuardadosService";
import type { CasoGuardado, CasoGuardadoDetalle, MetaCaso } from "services/casosGuardadosService";
import { CasosPrevisionalesAviso, hayOferta } from "sections/addons/CasosPrevisionales";

// Feature paga (PlanConfig): el hub responde 403 con upgradeRequired si el plan no la tiene
const FEATURE = "calculoPrevisional";

const steps = ["Datos del expediente", "Haberes", "Movilidad", "Topes", "Intereses"];
const mesLegible = (p?: string | null) => (p && /^\d{4}-\d{2}/.test(p) ? `${p.slice(5, 7)}/${p.slice(0, 4)}` : p || "-");
const { formId, formField } = previsionalFormModel;

// ==============================|| PREVISIONAL RETROACTIVO WIZARD ||============================== //

interface PrevisionalRetroactivoWizardProps {
	folder?: any;
	onFolderChange?: (folderId: string | null) => void;
	/** Cálculo guardado (documento de `calculators`) que se reabre para editar. */
	calculadoraEnEdicion?: any | null;
	/** Descartar la edición: la página limpia `?edit=`. */
	onSalirEdicion?: () => void;
	/** Ya se guardó (actualizado o como nuevo): la página limpia `?edit=` y vuelve a Guardados. */
	onGuardado?: (modo: "actualizado" | "nuevo") => void;
	/**
	 * Cálculo encadenado: haber que viene de un haber de caja (más adelante, de un haber de reajuste). Precarga el haber
	 * percibido y deja el origen en los valores (`cadenaOrigen`) para que el guardado quede vinculado.
	 */
	precarga?: PrecargaRetroactivo | null;
	/** Caso guardado que se reabre (`?caso=<id>`): arranca con su último retroactivo calculado a la vista. */
	casoGuardado?: CasoGuardadoDetalle | null;
	/** Avisa el caso del cálculo (para dejarlo en la dirección) o null al empezar uno nuevo. */
	onCaso?: (id: string | null) => void;
}

const MARCA_CARPETA = "__CAUSA_VINCULADA__";
/** Titular del cálculo: el nombre cargado o, con carpeta vinculada, el de la carpeta. */
const titularDe = (values: any): string =>
	typeof values?.reclamante === "string" && values.reclamante.startsWith(MARCA_CARPETA)
		? values.folderName || ""
		: String(values?.reclamante || "").trim();

function _renderStepContent(step: number, formField: any, folder?: any, onFolderChange?: (folderId: string | null) => void) {
	switch (step) {
		case 0:
			return <FirstForm formField={formField} folder={folder} onFolderChange={onFolderChange} />;
		case 1:
			return <SecondForm formField={formField} />;
		case 2:
			return <ThirdForm formField={formField} />;
		case 3:
			return <FourthForm formField={formField} />;
		case 4:
			return <FifthForm formField={formField} />;
		default:
			return null;
	}
}

const PrevisionalRetroactivoWizard = ({
	folder,
	onFolderChange,
	calculadoraEnEdicion,
	onSalirEdicion,
	onGuardado,
	precarga,
	casoGuardado,
	onCaso,
}: PrevisionalRetroactivoWizardProps) => {
	const [activeStep, setActiveStep] = useState(0);
	// Caso reabierto: su último retroactivo (resultado, entrada y formulario) se muestra sin recalcular
	const delCaso = casoGuardado?.r?.respuesta && casoGuardado.r.formulario ? casoGuardado : null;
	const [calculo, setCalculo] = useState<{ resultado: RetroactivoResultado; input: RetroactivoInput; values: any } | null>(() =>
		delCaso ? { resultado: delCaso.r!.respuesta, input: delCaso.r!.input, values: { ...delCaso.r!.formulario, casoId: delCaso.id } } : null,
	);
	const [valoresPrevios, setValoresPrevios] = useState<any>(() => (delCaso ? { ...delCaso.r!.formulario, casoId: delCaso.id } : null));
	const [confirmar, dialogoConfirmar] = useConfirmacion();
	// el caso ya tiene un retroactivo guardado: recalcular lo reemplaza (se avisa antes)
	const hayGuardado = useRef(!!delCaso);
	const [caso, setCaso] = useState<CasoGuardado | null>(delCaso);
	const [mejorarPlan, setMejorarPlan] = useState(false);
	// el 403 del hub pide el Pack Previsional (addon) en lugar de un plan
	const [faltaPack, setFaltaPack] = useState(false);
	const { subscription, hasFeatureLocal } = useSubscription();
	// Sin suscripción cargada todavía no se bloquea: decide el hub
	// Casos sueltos: quien los tiene calcula aunque su plan no incluya los cálculos (decide el hub).
	const casosSueltos = useCasosPrevisionales();
	const sinAcceso = !!subscription && !hasFeatureLocal(FEATURE) && !casosSueltos.acceso;

	// Una vez por apertura del aviso de plan (sinAcceso o 403 del hub), no por render
	useEffect(() => {
		if (!mejorarPlan) return;
		trackFeatureLocked("previsional", "plan");
		registrarRetroactivoBloqueado();
	}, [mejorarPlan]);

	// Edición de un guardado: valores iniciales desde `variables.formulario` (o `input` como fallback).
	// Si el guardado es anterior y no trae ninguno de los dos, se avisa y se sigue con el formulario vacío.
	const valoresEdicion = useMemo(
		() => (calculadoraEnEdicion ? valoresDesdeCalculadora(calculadoraEnEdicion) : null),
		[calculadoraEnEdicion],
	);
	const enEdicion: CalculoEnEdicion | null =
		calculadoraEnEdicion && valoresEdicion
			? {
					id: calculadoraEnEdicion._id,
					fecha: calculadoraEnEdicion.date,
					titular: calculadoraEnEdicion.user || calculadoraEnEdicion.variables?.datosExpediente?.reclamante || "",
			  }
			: null;

	// Valores iniciales de un cálculo encadenado (no aplica al reabrir un guardado)
	const valoresPrecarga = useMemo(
		() => (precarga && !calculadoraEnEdicion ? { ...formInitialValues, ...precarga.valores, cadenaOrigen: precarga.origen } : null),
		[precarga, calculadoraEnEdicion],
	);

	const isLastStep = activeStep === steps.length - 1;
	const currentValidationSchema = validationSchema[activeStep];

	const handleBack = () => {
		setActiveStep((prev) => prev - 1);
	};

	const handleReset = () => {
		setActiveStep(0);
		setCalculo(null);
		setValoresPrevios(null);
		setCaso(null);
		hayGuardado.current = false;
		onCaso?.(null);
	};

	async function _handleSubmit(values: any, actions: any) {
		if (!isLastStep) {
			setActiveStep((prev) => prev + 1);
			actions.setTouched({});
			actions.setSubmitting(false);
			return;
		}
		if (sinAcceso) {
			setFaltaPack(hayOferta(casosSueltos.casos));
			setMejorarPlan(true);
			actions.setSubmitting(false);
			return;
		}
		try {
			const input = armarInputRetroactivo(values);
			// El caso: el del haber del que sale (si sigue vinculado) o el propio de un retroactivo independiente ya calculado
			const origen = values.cadenaOrigen && !values.cadenaOrigen.origenBorrado ? values.cadenaOrigen : null;
			const idCaso: string | null = values.casoId || origen?.casoId || null;
			if (idCaso && hayGuardado.current) {
				const sigue = await confirmar({ titulo: "Reemplazar el retroactivo guardado", texto: AVISO_SOBRESCRIBE, aceptar: "Recalcular" });
				if (!sigue) return;
			}
			const meta: MetaCaso = idCaso
				? { id: idCaso, formulario: values }
				: {
						titular: titularDe(values),
						folderId: values.folderId || null,
						folderName: values.folderId ? values.folderName || "" : "",
						formulario: values,
				  };
			const llamar = (extra: Partial<MetaCaso> = {}) => calcularRetroactivo({ ...input, _caso: { ...meta, ...extra } } as RetroactivoInput);
			let resultado: RetroactivoResultado | null;
			try {
				resultado = await conPlazo(
					(renovar) => llamar(renovar ? { renovar: true } : {}),
					(mensaje) => confirmar({ titulo: "El plazo sin costo terminó", texto: mensaje, aceptar: "Usar 1 caso" }),
				);
			} catch (e: any) {
				// Retroactivo independiente con el pack o con casos sueltos: es un caso propio y el hub pide aceptarlo
				if (!pideConfirmarCaso(e)) throw e;
				const dias = casosSueltos.casos?.diasVariantes || 7;
				const acepta = await confirmar({
					titulo: "Vas a usar 1 caso",
					texto: (
						<>
							Este retroactivo de <strong>{titularDe(values) || "este titular"}</strong> es un caso propio. Durante {dias} días podés variar
							importes, movilidad, topes e intereses sin costo; el inicio de las diferencias y la fecha del haber percibido quedan fijos. El
							caso se guarda solo.
						</>
					),
					aceptar: "Calcular",
				});
				if (!acepta) return;
				resultado = await llamar({ nuevo: true });
			}
			if (resultado === null) return;
			trackActivity("calculator_run", { type: "previsional", mode: enEdicion ? "edit" : "new" });
			const delCalculo: CasoGuardado | null = (resultado as any).caso || null;
			const conCaso = delCalculo ? { ...values, casoId: delCalculo.id } : values;
			if (delCalculo) {
				hayGuardado.current = true;
				setCaso(delCalculo);
				onCaso?.(delCalculo.id);
				if (delCalculo.nuevo || delCalculo.renovado)
					enqueueSnackbar(`Caso guardado. Podés variarlo sin costo hasta el ${fechaCorta(delCalculo.gratisHasta)}.`, {
						variant: "success",
					});
				casosSueltos.refrescar();
			}
			setValoresPrevios(conCaso);
			setCalculo({ resultado, input, values: conCaso });
		} catch (error: any) {
			if (error?.response?.status === 403 && error?.response?.data?.upgradeRequired) {
				setFaltaPack(esFaltaDePack(error));
				setMejorarPlan(true);
				return;
			}
			const mensaje = error?.response?.data?.mensaje || error?.mensaje || error?.message || "No se pudo calcular el retroactivo";
			enqueueSnackbar(mensaje, {
				variant: "error",
				anchorOrigin: { vertical: "bottom", horizontal: "right" },
				TransitionComponent: Zoom,
				autoHideDuration: 6000,
			});
		} finally {
			actions.setSubmitting(false);
		}
	}

	if (calculo) {
		return (
			<>
				{dialogoConfirmar}
				{caso && (
					<Alert severity="info" sx={{ mb: 2 }} data-testid="retro-caso">
						Este cálculo está guardado como caso de {caso.titular}.{" "}
						{caso.vigente
							? `Podés modificarlo y recalcularlo sin costo hasta el ${fechaCorta(caso.gratisHasta)}; cada recálculo reemplaza al anterior.`
							: `El plazo para variarlo sin costo terminó el ${fechaCorta(caso.gratisHasta)}: recalcularlo usa 1 caso.`}
					</Alert>
				)}
				<ResultadoCalculo
					resultado={calculo.resultado}
					input={calculo.input}
					values={calculo.values}
					onModificar={() => setCalculo(null)}
					onNuevoCalculo={() => {
						handleReset();
						onSalirEdicion?.();
					}}
					enEdicion={enEdicion}
					onGuardado={onGuardado}
				/>
			</>
		);
	}

	return (
		<Box sx={{ width: "100%" }}>
			{dialogoConfirmar}
			{enEdicion && (
				<Alert
					severity="warning"
					sx={{ mb: 3 }}
					action={
						<Button color="inherit" size="small" onClick={onSalirEdicion} sx={{ textTransform: "none" }}>
							Descartar edición
						</Button>
					}
				>
					Estás editando el cálculo guardado del {enEdicion.fecha ? fechaCalculo(enEdicion.fecha) : "—"}
					{enEdicion.titular ? ` (${enEdicion.titular})` : ""}. Los cambios no se aplican hasta que guardes.
					{calculadoraEnEdicion?.keepUpdated
						? " Tiene la actualización automática activa: al guardar con otra fecha de cierre, se volverá a extender al último mes publicado. Si cargás los percibidos mes a mes, se desactiva."
						: ""}
				</Alert>
			)}
			{calculadoraEnEdicion && !valoresEdicion && (
				<Alert
					severity="info"
					sx={{ mb: 3 }}
					action={
						<Button color="inherit" size="small" onClick={onSalirEdicion} sx={{ textTransform: "none" }}>
							Entendido
						</Button>
					}
				>
					Este cálculo es anterior y no se puede reabrir para editar. Podés cargar uno nuevo.
				</Alert>
			)}
			{valoresPrecarga && precarga && (
				<Alert severity="info" sx={{ mb: 3 }}>
					{precarga.origen.serie
						? `Los haberes percibidos vienen del haber de caja calculado: su serie mensual, de ${mesLegible(
								precarga.origen.serie.desde,
						  )} a ${mesLegible(
								precarga.origen.serie.hasta,
						  )}. En el paso 2 elegís desde y hasta cuándo se reclama y podés corregirlos o desvincularlos.`
						: `El haber pagado por ANSES viene del haber de caja calculado (${mesLegible(precarga.origen.mes)}). Podés corregirlo.`}{" "}
					{precarga.origen.etapa === "haberReajuste"
						? "El haber reclamado y su movilidad vienen del haber reajustado; los podés revisar en los pasos 2 y 3, y el tope del haber máximo elegido ahí, en el paso 4. "
						: ""}
					{precarga.origen.calculatorId
						? "Al guardar, este retroactivo queda vinculado a ese haber de caja."
						: "El haber de caja no está guardado: este retroactivo no queda vinculado a él."}
				</Alert>
			)}
			{!calculo && (
				<Box sx={{ mb: 3, "&:empty": { display: "none" } }}>
					<CasosPrevisionalesAviso />
				</Box>
			)}
			{sinAcceso && (
				<Alert severity="info" sx={{ mb: 3 }}>
					El cálculo de retroactivos previsionales está disponible en los planes Estándar, Pro y Premium. Podés cargar los datos; para
					calcular, mejorá tu plan.
				</Alert>
			)}
			<LimitErrorModal
				open={mejorarPlan}
				onClose={() => {
					setMejorarPlan(false);
					setFaltaPack(false);
				}}
				addon={faltaPack ? ADDON_PACK_PREVISIONAL : undefined}
				message={faltaPack ? MENSAJE_PACK : "Para calcular retroactivos previsionales necesitás un plan Estándar, Pro o Premium."}
				featureInfo={{
					feature: "Retroactivo previsional",
					plan: subscription?.plan || "free",
					availableIn: ["standard", "pro", "premium"],
				}}
				upgradeRequired={true}
			/>
			{/* Progress Steps */}
			<Stack direction="row" spacing={1.5} sx={{ pb: 4 }}>
				{steps.map((label, index) => (
					<Box key={label} sx={{ position: "relative", width: "100%" }}>
						<Box
							sx={{
								height: 3,
								bgcolor: index <= activeStep ? "primary.main" : "divider",
								borderRadius: 1,
								transition: "all 0.3s ease",
							}}
						/>
						<Typography
							variant="caption"
							sx={{
								position: "absolute",
								top: 6,
								fontSize: 11,
								color: index <= activeStep ? "primary.main" : "text.secondary",
								transition: "color 0.3s ease",
							}}
						>
							{label}
						</Typography>
					</Box>
				))}
			</Stack>

			<Formik
				initialValues={valoresPrevios || valoresEdicion || valoresPrecarga || formInitialValues}
				validationSchema={currentValidationSchema}
				onSubmit={_handleSubmit}
				validateOnChange={false}
				validateOnBlur={true}
			>
				{({ isSubmitting, values, setValues }) => (
					<Form id={formId}>
						<RevalidarAlCorregir />
						{_renderStepContent(activeStep, formField, folder, onFolderChange)}

						<Stack direction="row" justifyContent={activeStep !== 0 ? "space-between" : "flex-end"} alignItems="center">
							{activeStep !== 0 && (
								<Button onClick={handleBack} sx={{ my: 3, ml: 1 }} disabled={isSubmitting}>
									Atrás
								</Button>
							)}
							<Stack direction="row" spacing={1} alignItems="center">
								<AnimateButton>
									<Button disabled={isSubmitting} variant="contained" type="submit" sx={{ my: 3, ml: 1 }}>
										{isLastStep ? "Calcular" : "Siguiente"}
									</Button>
								</AnimateButton>
							</Stack>
						</Stack>
					</Form>
				)}
			</Formik>
		</Box>
	);
};

export default PrevisionalRetroactivoWizard;
