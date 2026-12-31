import { topeParaRetroactivo } from "services/haberReajustadoService";
import type { OpcionesReajuste } from "services/haberReajustadoService";
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

// material-ui
import {
	Alert,
	AlertTitle,
	Box,
	Button,
	Divider,
	Grid,
	Paper,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	TextField,
	Typography,
} from "@mui/material";

// third-party
import { enqueueSnackbar } from "notistack";
import { idDeCaso } from "services/casosGuardadosService";

// project-imports
import dayjs from "utils/dayjs-config";
import { dispatch, useSelector } from "store";
import { addCalculator, updateCalculator } from "store/reducers/calculator";
import { useTeam } from "contexts/TeamContext";
import useSubscription from "hooks/useSubscription";
import { LimitErrorModal } from "sections/auth/LimitErrorModal";
import { ADDON_PACK_PREVISIONAL } from "utils/previsionalPack";
import DialogoPartePension from "./DialogoPartePension";
import HaberReajustadoPanel, { ReajusteGuardado } from "./HaberReajustadoPanel";
import HaberCajaDetalle from "./HaberCajaDetalle";
import {
	ClavePartePension,
	etiquetaPrestacion,
	HaberCajaInput,
	HaberCajaRespuesta,
	normalizarPeriodo,
	PartePension,
	partesDelReparto,
	repartoDe,
	RangoSerie,
	serieMensualHaberCaja,
	SerieMensualHaberCaja,
} from "services/haberCajaService";
import { descargarPdfHaberCaja } from "utils/haberCajaPdf";
import { ventanaFechaAFecha } from "utils/haberCajaVentana";
import { HaberCajaValues, titularDe } from "sections/forms/wizard/calc-previsional/haber-caja/formModel/haberCajaFormModel";
import {
	formularioParaGuardar,
	precargaRetroactivoDesdeHaberCaja,
	precargaConReajustado,
	ReclamadoReajustado,
	SUBCLASE_HABER_CAJA,
} from "sections/forms/wizard/calc-previsional/haber-caja/formModel/valoresDesdeGuardado";

// assets
import { ArrowRight, DocumentDownload, Save2 } from "iconsax-react";

/** Haber de caja guardado que se está editando (ver `?edit=` en la página). */
export interface HaberCajaEnEdicion {
	id: string;
	fecha?: string;
	titular?: string;
}

interface Props {
	respuesta: HaberCajaRespuesta;
	/** Entrada que armó la pantalla (respaldo si el hub no devuelve la suya). */
	input: HaberCajaInput;
	/** Valores del formulario con los que se calculó. */
	values: HaberCajaValues;
	enEdicion?: HaberCajaEnEdicion | null;
	onGuardado?: (modo: "actualizado" | "nuevo") => void;
	/** El resultado que se muestra es el guardado (cálculo reabierto, sin recalcular): cuándo se guardó y su serie mensual. */
	guardado?: { fecha?: string | null; serie?: SerieMensualHaberCaja | null; reajuste?: ReajusteGuardado | null } | null;
	/** Tras recalcular, volver a generar la serie que se estaba mostrando, con el mismo rango. */
	regenerarSerie?: RangoSerie | null;
	/** Avisa la serie que queda a la vista (o null), para regenerarla en el próximo cálculo. */
	onSerie?: (serie: SerieMensualHaberCaja | null) => void;
	/** El plan del usuario no tiene la feature: guardar muestra el aviso de plan en lugar de pedirlo al hub. */
	sinAcceso?: boolean;
	/** El hub devolvió el caso actualizado al calcular el reajustado. */
	onCasoActualizado?: (caso: any) => void;
	/** Opciones del reajustado del cálculo anterior, y aviso de sus cambios (sobreviven al recalcular). */
	opcionesReajuste?: OpcionesReajuste | null;
	onOpcionesReajuste?: (opciones: OpcionesReajuste) => void;
	/** Titular y carpeta que muestra ahora el formulario. No son datos del cálculo: se guardan los vigentes aunque se hayan cambiado después de calcular. */
	titularVigente?: Pick<HaberCajaValues, "reclamante" | "folderId" | "folderName"> | null;
}

const pesos = (n: number | null | undefined) =>
	n === null || n === undefined || Number.isNaN(n)
		? "-"
		: new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2 }).format(n);
const numero = (n: number | null | undefined) =>
	n === null || n === undefined || Number.isNaN(n)
		? "-"
		: new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
const coeficiente = (n: number | null | undefined) =>
	typeof n === "number" ? new Intl.NumberFormat("es-AR", { minimumFractionDigits: 4, maximumFractionDigits: 6 }).format(n) : "-";
const mesLegible = (p?: string | null) => (p && /^\d{4}-\d{2}/.test(p) ? `${p.slice(5, 7)}/${p.slice(0, 4)}` : p || "-");
const mesDeRango = (p?: string | null) => (p && /^\d{4}-\d{2}$/.test(p) ? `${p.slice(5, 7)}/${p.slice(0, 4)}` : "");
/** ISO con hora → DD/MM/AAAA HH:mm en hora local. */
const fechaHora = (iso?: string | null) => {
	const d = iso ? dayjs(iso) : null;
	return d && d.isValid() ? d.format("DD/MM/YYYY HH:mm") : null;
};
const mensajeDeError = (e: any, respaldo: string) => e?.response?.data?.mensaje || e?.mensaje || e?.message || respaldo;

/** Ruta de la calculadora de retroactivo; la precarga viaja en el `state` de la navegación. */
export const RUTA_RETROACTIVO = "/apps/calc/previsional";

export const AVISO_PLAN_GUARDAR = "Para guardar el cálculo necesitás un plan Estándar, Pro o Premium.";

export default function HaberCajaResultado({
	respuesta,
	input,
	values,
	enEdicion,
	onGuardado,
	guardado,
	regenerarSerie,
	onSerie,
	sinAcceso,
	onCasoActualizado,
	opcionesReajuste,
	onOpcionesReajuste,
	titularVigente,
}: Props) {
	// el titular y la carpeta salen del formulario de ahora; el resto, de los valores con que se calculó
	const valores: HaberCajaValues = titularVigente ? { ...values, ...titularVigente } : values;
	const folderId = valores.folderId || "";
	const folderName = folderId ? valores.folderName || "" : "";
	const navigate = useNavigate();
	const user = useSelector((state: any) => state.auth.user);
	const { getRequestHeaders } = useTeam();
	const { subscription } = useSubscription();
	const [guardando, setGuardando] = useState<"nuevo" | "cambios" | null>(null);
	const [guardadoId, setGuardadoId] = useState<string | null>(null);
	const [limite, setLimite] = useState<{ message: string; limitInfo?: any } | null>(null);
	// Serie mensual: el haber evolucionado mes a mes (anexo «Movilidad del haber mensual»); sale sola con el resultado y el usuario la acota con su rango
	// Al reabrir un guardado se muestra la serie que se guardó con él (con qué datos y cuándo se generó)
	const [serie, setSerie] = useState<SerieMensualHaberCaja | null>(guardado?.serie?.filas?.length ? guardado.serie : null);
	const rangoInicial = guardado?.serie?.rango || regenerarSerie || {};
	const [serieDesde, setSerieDesde] = useState(mesDeRango(rangoInicial.desde));
	const [serieHasta, setSerieHasta] = useState(mesDeRango(rangoInicial.hasta));
	const [planRequerido, setPlanRequerido] = useState<"modal" | "pack" | null>(null);
	// Pensión directa con derechohabientes: la serie y el retroactivo van por parte (ANSES liquida un beneficio por cada uno)
	const [parteSerie, setParteSerie] = useState<ClavePartePension | "">(guardado?.serie?.parte?.clave || "");
	const [eligiendoParte, setEligiendoParte] = useState(false);
	const [cargandoSerie, setCargandoSerie] = useState(false);
	const [errorSerie, setErrorSerie] = useState<string | null>(null);
	const [descargando, setDescargando] = useState(false);
	const [yendoAlRetroactivo, setYendoAlRetroactivo] = useState(false);

	const r = respuesta.resultado;
	const titular = titularDe(valores);
	const filas = r.remuneraciones?.filas || [];
	const rentas = r.rentas?.filas || [];
	const entradaDelMotor = respuesta.entrada || input;
	// el haber reajustado se calcula para la jubilación ordinaria y la anticipada (también con pensión derivada: el reajuste
	// va sobre el haber del causante), el retiro por invalidez y la pensión directa del art. 97 entera (sin la parte de un
	// derechohabiente)
	// el haber reajustado que queda a la vista se guarda con el haber de caja (`variables.reajuste`)
	const [reajuste, setReajuste] = useState<ReajusteGuardado | null>(guardado?.reajuste || null);
	// la prestación anticipada entra: su conversión a la edad sale del haber de caja (el reclamado se duplica ese mes)
	const reajustable =
		((values.prestacion === "jubilacion" || values.prestacion === "anticipada") && !r.pensionDirecta) ||
		values.prestacion === "retiroInvalidez" ||
		(values.prestacion === "pension" && !!r.pensionDirecta && !r.pensionDirecta.parte);
	const prestacion = values.prestacion === "jubilacion" && values.anticipada ? "anticipada" : values.prestacion;
	const nombrePrestacion = etiquetaPrestacion(prestacion) + (r.pensionDerivada ? " · pensión derivada" : "");
	// haber único del art. 97: retiro por invalidez o pensión directa
	const art97 = r.retiroInvalidez || r.pensionDirecta || null;
	const hayTopes = filas.some((f) => f.topeArt9 !== null || f.topeArt14 !== null || f.topeSimultaneo !== null);
	const hayCoeficiente = filas.some((f) => typeof f.coeficiente === "number");
	const haySimultaneos = filas.some((f) => f.topeSimultaneo !== null && f.topeSimultaneo !== undefined);

	// formato de `calculationResult` que leen el listado general de cálculos y las variables calculo.*
	const calculationResult = useMemo(
		() => ({
			reclamo: [
				{ key: "Prestación", value: nombrePrestacion },
				{ key: "Adquisición del derecho", value: values.fad ? dayjs(values.fad).format("DD/MM/YYYY") : "-" },
				{ key: "Haber valuado en", value: mesLegible(r.mesValuacion) },
			],
			indemnizacion: [
				...(art97
					? [
							{ key: `Prestación de referencia (${art97.pctReferencia} % del ingreso base)`, value: art97.prestacionReferencia },
							...(r.pensionDirecta
								? [
										{
											key: `Pensión (${r.pensionDirecta.porcentajePension} % de la prestación de referencia)`,
											value: r.pensionDirecta.haberPension,
										},
								  ]
								: []),
					  ]
					: [
							{ key: "PBU", value: r.PBU },
							{ key: "PC", value: r.PC },
							{ key: "PAP", value: r.PAP },
					  ]),
				...(r.suplemento ? [{ key: "Suplemento por movilidad", value: r.suplemento }] : []),
				...(r.zonaAustral ? [{ key: "Zona austral", value: r.zonaAustral }] : []),
				{ key: "Haber de caja", value: r.haber },
				...(r.pensionDerivada
					? [
							{
								key: `Pensión derivada (${r.pensionDerivada.porcentaje} %) a ${mesLegible(r.pensionDerivada.mes)}`,
								value: r.pensionDerivada.haberConMinimo,
							},
					  ]
					: []),
			],
			liquidacion: [],
			multas: [],
			otros: [
				{ key: "Promedio de remuneraciones (W)", value: r.W },
				...(r.R ? [{ key: "Promedio de rentas de autónomos (R)", value: r.R }] : []),
			],
			intereses: [],
		}),
		[r, nombrePrestacion, values.fad, art97],
	);

	// la serie que queda a la vista se avisa hacia arriba: en el próximo cálculo se vuelve a generar con el mismo rango
	useEffect(() => {
		onSerie?.(serie);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [serie]);

	const armarVariables = () => ({
		calculationResult,
		// la entrada tal como la recibió el motor (con la moneda de cada fila) y su resultado completo
		input: entradaDelMotor,
		resultado: r,
		// la serie mensual, si el usuario la generó (el retroactivo encadenado guarda además los percibidos que tomó de ella)
		...(serie ? { serieMensual: serie } : {}),
		// el haber reajustado, si se calculó: opciones de la pantalla, bloque enviado al motor, resultado y la entrada del
		// retroactivo que sale de él (sin repetir la entrada ni el haber de caja, que ya van arriba)
		...(reajuste && reajustable
			? {
					reajuste: {
						opciones: reajuste.opciones,
						entrada: reajuste.respuesta.reajuste,
						resultado: reajuste.respuesta.reajustado,
						entradaRetroactivo: reajuste.respuesta.entradaRetroactivo,
						datosVersion: reajuste.respuesta.datosVersion,
						seriesVersion: reajuste.respuesta.seriesVersion,
						...(reajuste.serie ? { serieMensual: reajuste.serie } : {}),
					},
			  }
			: {}),
		datosVersion: respuesta.datosVersion,
		programa: respuesta.programa,
		datosExpediente: {
			reclamante: titular || null,
			prestacion,
			fechaAdquisicion: values.fad || null,
			fechaAlta: values.alta || null,
		},
		// sin las remuneraciones: son las de `input` y al reabrir se rearman desde ahí (no se guardan dos veces)
		formulario: formularioParaGuardar(valores),
	});

	/** Qué hacer con un guardado que el hub rechazó. Devuelve true si ya se avisó. */
	const rechazoConAviso = (res: any): boolean => {
		// Sin el plan (el hub responde 403 con upgradeRequired, igual que al calcular): el aviso de plan ya lo abre el
		// interceptor global de la sesión (ServerContext) para todo 403 de plan; acá no se suma otro
		if (res?.status === 403 && res?.upgradeRequired) return true;
		if (res?.status === 413) {
			enqueueSnackbar(res?.error || "El cálculo es demasiado grande para guardarlo", { variant: "error" });
			return true;
		}
		return false;
	};

	const comunes = () => ({
		amount: r.haber,
		capital: r.haber,
		interest: 0,
		user: titular || user?.name || "Usuario",
		variables: armarVariables(),
	});

	const guardar = async () => {
		const userId = user?._id || user?.id;
		if (!userId) return enqueueSnackbar("No se encontró el usuario", { variant: "error" });
		if (sinAcceso) return setPlanRequerido("modal");
		setGuardando("nuevo");
		const res: any = await dispatch(
			addCalculator(
				{
					userId,
					date: dayjs().format("YYYY-MM-DD"),
					type: "Calculado",
					classType: "previsional",
					subClassType: SUBCLASE_HABER_CAJA,
					// primer eslabón de la cadena haber de caja → haber de reajuste → retroactivo
					cadenaPrevisional: {},
					...comunes(),
					...(folderId ? { folderId, folderName } : {}),
				} as any,
				{ headers: getRequestHeaders() },
			),
		);
		setGuardando(null);
		if (res?.success) {
			setGuardadoId(res.calculator?._id || null);
			enqueueSnackbar(enEdicion ? "Guardado como nuevo cálculo" : "Haber de caja guardado", { variant: "success" });
			if (enEdicion) onGuardado?.("nuevo");
		} else if (res?.status === 403 && res?.limitInfo) {
			// Límite de cálculos del plan: el hub lo rechaza en el POST
			setLimite({ message: res.error || "Alcanzaste el límite de cálculos de tu plan.", limitInfo: res.limitInfo });
		} else if (!rechazoConAviso(res)) enqueueSnackbar(res?.error || "No se pudo guardar el cálculo", { variant: "error" });
	};

	const guardarCambios = async () => {
		if (!enEdicion) return;
		if (sinAcceso) return setPlanRequerido("modal");
		setGuardando("cambios");
		const res: any = await dispatch(
			updateCalculator(enEdicion.id, {
				...comunes(),
				folderId: folderId || null,
				folderName: folderId ? folderName || null : null,
			} as any),
		);
		setGuardando(null);
		if (res?.success) {
			setGuardadoId(enEdicion.id);
			enqueueSnackbar("Haber de caja actualizado", { variant: "success" });
			onGuardado?.("actualizado");
		} else if (!rechazoConAviso(res)) enqueueSnackbar(res?.error || "No se pudieron guardar los cambios", { variant: "error" });
	};

	const rangoSerie = () => {
		const desde = serieDesde.trim() ? normalizarPeriodo(serieDesde) : null;
		const hasta = serieHasta.trim() ? normalizarPeriodo(serieHasta) : null;
		if ((serieDesde.trim() && !desde) || (serieHasta.trim() && !hasta)) return "Escribí los meses como MM/AAAA";
		if (desde && hasta && hasta < desde) return "El hasta es anterior al desde";
		return { ...(desde ? { desde } : {}), ...(hasta ? { hasta } : {}) };
	};
	const reparto = repartoDe(r);
	const partes = partesDelReparto(reparto);
	const pedirSerie = async (rango: RangoSerie) => {
		// con derechohabientes cargados la serie es la de una parte: hay que elegirla
		if (reparto && !parteSerie) return setErrorSerie("Elegí de qué parte de la pensión querés la serie mensual");
		setErrorSerie(null);
		setCargandoSerie(true);
		try {
			setSerie(
				await serieMensualHaberCaja(reparto && parteSerie ? { ...entradaDelMotor, parte: parteSerie } : entradaDelMotor, rango, {
					primerMesParcial: true,
				}),
			);
		} catch (e: any) {
			setErrorSerie(mensajeDeError(e, "No se pudo generar la serie mensual"));
		} finally {
			setCargandoSerie(false);
		}
	};
	const generarSerie = async () => {
		const rango = rangoSerie();
		if (typeof rango === "string") return setErrorSerie(rango);
		return pedirSerie(rango);
	};
	// Cálculo nuevo con una serie a la vista en el anterior: se genera sola con el mismo rango (no queda la serie vieja)
	useEffect(() => {
		// (con derechohabientes no se regenera sola: la parte se vuelve a elegir)
		if (regenerarSerie && !reparto) pedirSerie(regenerarSerie);
		// cálculo nuevo: el tiraje de la movilidad sale con el resultado, del primer haber al último mes con datos (un guardado
		// muestra la serie que se guardó con él, y con derechohabientes hay que elegir antes la parte)
		else if (!serie && !guardado && !reparto) pedirSerie({});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const descargarPdf = async () => {
		setDescargando(true);
		// el tiraje de la movilidad va siempre en el PDF: si no está a la vista se trae completo (con derechohabientes, el de la
		// parte elegida; sin parte elegida no hay una sola serie y el PDF sale sin el anexo)
		let serieDelPdf = serie;
		if (!serieDelPdf?.filas?.length && (!reparto || parteSerie)) {
			try {
				serieDelPdf = await serieMensualHaberCaja(
					reparto && parteSerie ? { ...entradaDelMotor, parte: parteSerie } : entradaDelMotor,
					{},
					{ primerMesParcial: true },
				);
				if (serieDelPdf?.filas?.length) setSerie(serieDelPdf);
			} catch (e: any) {
				enqueueSnackbar(`El PDF sale sin la movilidad mensual: ${mensajeDeError(e, "no se pudo generar la serie")}`, {
					variant: "warning",
				});
				serieDelPdf = null;
			}
		}
		await descargarPdfHaberCaja({
			entrada: entradaDelMotor as any,
			resultado: r as any,
			serie: serieDelPdf,
			datos: { titular: titular || null, carpeta: folderId ? folderName || null : null },
			// código de validación, como el retroactivo: el hub recalcula la entrada y lo emite si los importes coinciden
			validar: { calculatorId: guardadoId || enEdicion?.id || null, prestacion: nombrePrestacion },
		});
		setDescargando(false);
	};

	// Encadenar con el retroactivo: los percibidos del retroactivo son la serie mensual del haber de caja (desde el primer
	// haber hasta el último mes con datos; el desde y el hasta del reclamo se eligen allá). Si el haber de caja está
	// guardado, el retroactivo queda vinculado a él. Si la serie no se puede traer, pasa solo el haber, como haber pagado.
	// (el resultado guardado que se reabrió sin recalcular ya es el del cálculo guardado)
	const idVinculable = guardadoId || (guardado && enEdicion ? enEdicion.id : null);
	// El resultado pertenece a un caso guardado: «Guardar» suma una copia y lo principal es seguir la cadena
	const esCaso = !!idDeCaso(entradaDelMotor);
	const irAlRetroactivo = async (parte?: (PartePension & { importe: number }) | null, reajustado?: ReclamadoReajustado | null) => {
		// pensión directa con derechohabientes: primero se elige qué parte se lleva (un retroactivo por parte)
		if (reparto && !parte) return setEligiendoParte(true);
		setEligiendoParte(false);
		setYendoAlRetroactivo(true);
		let completa: SerieMensualHaberCaja | null = null;
		try {
			completa = await serieMensualHaberCaja(parte ? { ...entradaDelMotor, parte: parte.clave } : entradaDelMotor);
		} catch (e: any) {
			enqueueSnackbar(
				`No se pudo traer la serie mensual (${mensajeDeError(
					e,
					"error del servidor",
				)}): el retroactivo arranca solo con el haber de caja como haber pagado.`,
				{ variant: "warning" },
			);
		}
		setYendoAlRetroactivo(false);
		// el titular y la carpeta vigentes, no los del último cálculo: el retroactivo hereda los mismos que se guardan
		const base = precargaRetroactivoDesdeHaberCaja(r, valores, idVinculable, completa, parte || null);
		base.origen.casoId = idDeCaso(entradaDelMotor);
		// con el haber reajustado, el reclamado del retroactivo ya va cargado (importe, movilidad, mínimo, refuerzos)
		const precarga = reajustado ? precargaConReajustado(base, reajustado) : base;
		navigate(RUTA_RETROACTIVO + (folderId ? `?folder=${folderId}` : ""), { state: { desdeHaberCaja: precarga } });
	};

	// art. 97 con autónomos: las dos sumatorias de las últimas 60 mensualidades con aportes, como las imprime BlueCorp
	const rentasArt97 = art97 && r.rentas && typeof r.rentas.suma === "number" ? r.rentas : null;
	const tarjetasInvalidez: [string, number, string | null][] = art97
		? [
				...(rentasArt97
					? ([
							[
								"Promedio en relación de dependencia",
								r.W,
								r.remuneraciones ? `Suma ${numero(r.remuneraciones.suma)} ÷ ${r.remuneraciones.divisor}` : null,
							],
							[
								"Promedio de autónomos",
								rentasArt97.promedio ?? r.R,
								`Suma ${numero(rentasArt97.suma)} ÷ ${rentasArt97.divisor} · rentas a ${mesLegible(rentasArt97.mesTabla)}`,
							],
					  ] as [string, number, string | null][])
					: []),
				[
					"Ingreso base",
					art97.ingresoBase,
					rentasArt97
						? `Dependencia más autónomos${r.mensualidades ? ` · ${r.mensualidades.computadas} mensualidades con aportes` : ""}`
						: r.remuneraciones
						? `Suma ${numero(r.remuneraciones.suma)} ÷ ${r.remuneraciones.divisor}`
						: null,
				],
				["Prestación de referencia", art97.prestacionReferencia, `${numero(art97.pctReferencia)} % del ingreso base (${art97.norma})`],
				...(r.pensionDirecta
					? ([
							[
								"Pensión",
								r.pensionDirecta.haberPension,
								`${numero(r.pensionDirecta.porcentajePension)} % de la prestación de referencia (art. 98)`,
							],
					  ] as [string, number, string | null][])
					: []),
		  ]
		: [];

	// art. 97 con meses incompletos: cómo contó el motor la ventana de 60 meses (de fecha a fecha)
	const ventana = art97 ? ventanaFechaAFecha(r.mensualidades) : null;

	const tarjetasHaber: [string, number, string | null][] = [
		[
			"Promedio de remuneraciones (W)",
			r.W,
			r.remuneraciones ? `Suma ${numero(r.remuneraciones.suma)} ÷ ${r.remuneraciones.divisor}` : null,
		],
		...(r.R
			? ([
					[
						"Promedio de rentas de autónomos (R)",
						r.R,
						r.rentas ? `Rentas a ${mesLegible(r.rentas.mesTabla)} · ${r.rentas.meses} meses` : null,
					],
			  ] as [string, number, string | null][])
			: []),
		[
			"PBU",
			r.PBU,
			r.edadAvanzada
				? `${r.edadAvanzada.pbuPct} % de la PBU (edad avanzada)`
				: [r.pbuDetalle, r.anios && r.anios.pbu > 30 ? `${Math.min(r.anios.pbu - 30, 15)} años excedentes de 30` : null]
						.filter(Boolean)
						.join(" · ") || null,
		],
		[
			"PC",
			r.PC,
			r.topeAplicado
				? `Con el tope del art. 26 (sin tope: ${pesos(r.PCsinTope)})`
				: r.anios
				? `${numero(r.anios.N1computados ?? r.anios.N1)} años`
				: null,
		],
		["PAP", r.PAP, r.anios ? `${numero(r.anios.N2)} años` : null],
	];
	const tarjetas = art97 ? tarjetasInvalidez : tarjetasHaber;
	const serieGeneradaEn = fechaHora(serie?.generadaEn);
	const esSerieGuardada = !!serie && !!guardado?.serie && serie === guardado.serie;
	const serieConUnico = !!serie?.filas.some((f) => f.haberBase);
	const serieConZona = !!serie?.filas.some((f) => f.zonaAustral);
	const serieConObraSocial = !!serie?.filas.some((f) => typeof f.descuentoObraSocial === "number");
	const serieConAguinaldo = !!serie?.filas.some((f) => f.aguinaldo);

	return (
		<Box>
			<Divider sx={{ mb: 3 }} />
			<LimitErrorModal
				open={!!limite}
				onClose={() => setLimite(null)}
				message={limite?.message || ""}
				limitInfo={limite?.limitInfo}
				featureInfo={{ feature: "Cálculos guardados", plan: subscription?.plan || "free", availableIn: ["standard", "pro", "premium"] }}
				upgradeRequired={true}
			/>
			<LimitErrorModal
				open={!!planRequerido}
				onClose={() => setPlanRequerido(null)}
				message={planRequerido === "pack" ? "" : AVISO_PLAN_GUARDAR}
				addon={planRequerido === "pack" ? ADDON_PACK_PREVISIONAL : undefined}
				featureInfo={{ feature: "Cálculo previsional", plan: subscription?.plan || "free", availableIn: ["standard", "pro", "premium"] }}
				upgradeRequired={true}
			/>
			<DialogoPartePension open={eligiendoParte} reparto={reparto} onClose={() => setEligiendoParte(false)} onElegir={irAlRetroactivo} />
			<Typography variant="h5" sx={{ mb: 0.5 }}>
				Resultado
			</Typography>
			{guardado && !idDeCaso(entradaDelMotor) && (
				<Alert severity="info" sx={{ mb: 1.5 }}>
					Este es el resultado guardado{guardado.fecha && fechaHora(guardado.fecha) ? ` el ${fechaHora(guardado.fecha)}` : ""}
					{respuesta.datosVersion ? `, con los datos previsionales versión ${respuesta.datosVersion}` : ""}. Tocá «Calcular» para
					recalcularlo con los datos vigentes.
				</Alert>
			)}
			<Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
				{r.regimen?.descripcion ? `${r.regimen.descripcion}. ` : ""}
				{nombrePrestacion}. Remuneraciones actualizadas a {mesLegible(r.ancla)}. Haber valuado en {mesLegible(r.mesValuacion)}.
				{r.anticipada ? ` Prestación anticipada al ${r.anticipada.porcentaje} %.` : ""}
			</Typography>

			<Grid container spacing={2}>
				{tarjetas.map(([titulo, valor, detalle]) => (
					<Grid item xs={12} sm={6} md={tarjetas.length > 4 ? 2.4 : 3} key={titulo}>
						<Paper variant="outlined" sx={{ p: 2, height: "100%" }}>
							<Typography variant="caption" color="text.secondary">
								{titulo}
							</Typography>
							<Typography variant="h4" sx={{ mt: 0.5 }}>
								{pesos(valor)}
							</Typography>
							{detalle && (
								<Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
									{detalle}
								</Typography>
							)}
						</Paper>
					</Grid>
				))}
				<Grid item xs={12}>
					<Paper variant="outlined" sx={{ p: 2, borderColor: "primary.main", bgcolor: "primary.lighter" }}>
						<Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={1}>
							<Box>
								<Typography variant="caption" color="text.secondary">
									Haber de caja · {mesLegible(r.mesValuacion)}
								</Typography>
								<Typography variant="h3">{pesos(r.haber)}</Typography>
							</Box>
							<Box sx={{ textAlign: { sm: "right" } }}>
								{r.pensionPBU && (
									<Typography variant="body2" color="text.secondary">
										Pensión: {numero(r.pensionPBU.porcentajePension)} % del haber del causante ({pesos(r.pensionPBU.haberCausante)}),{" "}
										{r.pensionPBU.norma}
									</Typography>
								)}
								{!!r.suplemento && (
									<Typography variant="body2" color="text.secondary">
										Incluye suplemento por movilidad: {pesos(r.suplemento)}
									</Typography>
								)}
								{!!r.zonaAustral && (
									<Typography variant="body2" color="text.secondary">
										Incluye bonificación por zona austral: {pesos(r.zonaAustral)}
									</Typography>
								)}
								{!!r.descuentoMaximo && (
									<Typography variant="body2" color="text.secondary">
										Topeado al haber máximo ({pesos(r.haberMaximo)})
									</Typography>
								)}
								{!!r.complementoMinimo && (
									<Typography variant="body2" color="text.secondary">
										Con el complemento al haber mínimo: {pesos(r.haberConMinimo)}
									</Typography>
								)}
								{typeof r.descuentoObraSocial === "number" && (
									<Typography variant="body2" color="text.secondary" data-testid="obra-social">
										Obra social (3 % hasta el mínimo y 6 % sobre el resto): {pesos(-r.descuentoObraSocial)}
										{!!r.aguinaldo?.importe && (
											<Typography variant="body2" color="text.secondary" data-testid="aguinaldo">
												Aguinaldo de {mesLegible(r.aguinaldo.mes)}: {pesos(r.aguinaldo.importe)}
												{r.aguinaldo.dias < 180 ? ` (proporcional a ${r.aguinaldo.dias} días de 180)` : ""}
											</Typography>
										)}{" "}
										· Neto: {pesos(r.haberNeto)}
									</Typography>
								)}
							</Box>
						</Stack>
					</Paper>
				</Grid>
				{reparto && (
					<Grid item xs={12}>
						<Paper variant="outlined" sx={{ p: 2 }}>
							<Typography variant="subtitle1">Derechohabientes</Typography>
							<Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
								Haber de cada parte: su porcentaje sobre{" "}
								{r.pensionPBU ? "el haber que le correspondía al causante" : "la prestación de referencia del causante"} (
								{pesos(reparto.prestacionReferencia)}), {reparto.norma}. ANSES liquida un beneficio por cada derechohabiente: la serie
								mensual y el retroactivo se hacen por parte. Los importes de la tabla son los del mes del fallecimiento y van sin el haber
								mínimo ni el máximo, que se aplican una sola vez sobre la pensión entera y se reparten en proporción a los porcentajes.
								{reparto.prorrateado ? " Los porcentajes sumaban más del 100 % y se prorratearon." : ""}
							</Typography>
							<TableContainer>
								<Table size="small" aria-label="Reparto entre los derechohabientes">
									<TableHead>
										<TableRow>
											<TableCell>Derechohabiente</TableCell>
											<TableCell align="right">Porcentaje</TableCell>
											<TableCell align="right">Importe</TableCell>
										</TableRow>
									</TableHead>
									<TableBody>
										{reparto.filas.map((f, i) => (
											<TableRow key={`${f.derechohabiente}-${i}`}>
												<TableCell>{f.derechohabiente}</TableCell>
												<TableCell align="right">{numero(f.porcentaje)} %</TableCell>
												<TableCell align="right">{pesos(f.importe)}</TableCell>
											</TableRow>
										))}
										<TableRow>
											<TableCell>
												<strong>Total</strong>
											</TableCell>
											<TableCell align="right">
												<strong>{numero(reparto.porcentajeTotal)} %</strong>
											</TableCell>
											<TableCell align="right">
												<strong>{pesos(reparto.total)}</strong>
											</TableCell>
										</TableRow>
									</TableBody>
								</Table>
							</TableContainer>
						</Paper>
					</Grid>
				)}
				{r.pensionDerivada && (
					<Grid item xs={12}>
						<Paper variant="outlined" sx={{ p: 2 }}>
							<Typography variant="caption" color="text.secondary">
								Pensión derivada · {numero(r.pensionDerivada.porcentaje)} % del haber del causante desde {mesLegible(r.pensionDerivada.mes)}{" "}
								({r.pensionDerivada.norma})
							</Typography>
							<Typography variant="body1" sx={{ mt: 0.5 }}>
								{/* el retiro por invalidez es un haber único: sin PBU, PC ni PAP */}
								{art97
									? ""
									: `PBU ${pesos(r.pensionDerivada.PBU)} · PC ${pesos(r.pensionDerivada.PC)} · PAP ${pesos(r.pensionDerivada.PAP)} · `}
								Haber <strong>{pesos(r.pensionDerivada.haberConMinimo)}</strong>
								{r.pensionDerivada.complementoMinimo
									? ` (con el complemento al haber mínimo: ${pesos(r.pensionDerivada.complementoMinimo)})`
									: ""}
							</Typography>
						</Paper>
					</Grid>
				)}
				{r.alAcuerdo && (
					<Grid item xs={12}>
						<Paper variant="outlined" sx={{ p: 2 }}>
							<Typography variant="caption" color="text.secondary">
								Al mes de acuerdo · {mesLegible(r.alAcuerdo.mes)} (lo que imprime la constancia de ANSES)
							</Typography>
							<Typography variant="body1" sx={{ mt: 0.5 }}>
								PBU {pesos(r.alAcuerdo.PBU)} · PC {pesos(r.alAcuerdo.PC)} · PAP {pesos(r.alAcuerdo.PAP)} · Haber{" "}
								<strong>{pesos(r.alAcuerdo.haber)}</strong>
							</Typography>
						</Paper>
					</Grid>
				)}
			</Grid>

			{ventana && (
				<Paper variant="outlined" sx={{ p: 2, mt: 2 }} data-testid="ventana-fecha-a-fecha">
					<Typography variant="subtitle1">{ventana.titulo}</Typography>
					<Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
						Hay meses con aportes solo por una parte: la ventana del ingreso base se cuenta hacia atrás desde el último mes con aportes y
						cada mes vale lo que duran sus aportes (el mes entero, 1; el incompleto, sus días sobre 30), hasta completar 60 meses de tiempo.
						El detalle está también en los avisos del cálculo.
					</Typography>
					<Box component="ul" sx={{ m: 0, pl: 2.5 }}>
						{ventana.lineas.map(([rotulo, texto]) => (
							<Typography component="li" variant="body2" key={rotulo}>
								<strong>{rotulo}:</strong> {texto}
							</Typography>
						))}
					</Box>
				</Paper>
			)}

			{r.avisos?.length > 0 && (
				<Alert severity="warning" sx={{ mt: 2 }}>
					<AlertTitle>Avisos del cálculo</AlertTitle>
					<Box component="ul" sx={{ m: 0, pl: 2.5 }}>
						{r.avisos.map((a, i) => (
							<li key={i}>{a}</li>
						))}
					</Box>
				</Alert>
			)}

			{/* Guardar y encadenar. En un caso guardado, «Guardar» es una copia y lo principal es seguir al retroactivo */}
			<Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} justifyContent="flex-end" alignItems={{ sm: "center" }} sx={{ mt: 2 }}>
				{!idVinculable && (
					<Typography variant="caption" color="text.secondary" sx={{ mr: "auto" }}>
						{esCaso
							? "El caso ya está guardado, con su reajustado y su retroactivo. «Guardar copia» suma una aparte en tus cálculos guardados."
							: "Guardá el haber de caja para que el retroactivo quede vinculado a él."}
					</Typography>
				)}
				{enEdicion && (
					<Button variant="contained" startIcon={<Save2 size={18} />} onClick={guardarCambios} disabled={!!guardando}>
						{guardando === "cambios" ? "Guardando…" : "Guardar cambios"}
					</Button>
				)}
				<Button
					variant={enEdicion || esCaso ? "outlined" : "contained"}
					color={esCaso && !enEdicion ? "secondary" : "primary"}
					startIcon={<Save2 size={18} />}
					onClick={guardar}
					disabled={!!guardando || (!enEdicion && !!guardadoId)}
				>
					{guardando === "nuevo"
						? "Guardando…"
						: enEdicion
						? "Guardar como nuevo"
						: guardadoId
						? esCaso
							? "Copia guardada"
							: "Guardado"
						: esCaso
						? "Guardar copia"
						: "Guardar"}
				</Button>
				<Button
					variant="outlined"
					color="secondary"
					startIcon={<DocumentDownload size={18} />}
					onClick={descargarPdf}
					disabled={descargando}
					sx={{ textTransform: "none" }}
				>
					{descargando ? "Generando PDF…" : "Descargar PDF"}
				</Button>
				<Button
					variant={esCaso ? "contained" : "outlined"}
					color={esCaso ? "primary" : "secondary"}
					endIcon={<ArrowRight size={18} />}
					onClick={() => irAlRetroactivo()}
					disabled={!!guardando || yendoAlRetroactivo}
				>
					{yendoAlRetroactivo ? "Armando la serie…" : "Usar en el retroactivo"}
				</Button>
			</Stack>

			<HaberCajaDetalle resultado={r} />

			{/* Segundo eslabón de la cadena: el haber reajustado (jubilación, retiro por invalidez y pensión directa) */}
			{reajustable && (
				<HaberReajustadoPanel
					entrada={entradaDelMotor}
					caja={r}
					inicial={guardado?.reajuste || null}
					onCaso={onCasoActualizado}
					onDescargarPdf={async (resp, parametros, serieReajustado) => {
						await descargarPdfHaberCaja({
							entrada: entradaDelMotor as any,
							resultado: resp.reajustado as any,
							datos: { titular: titular || null, carpeta: folderId ? folderName || null : null },
							reajuste: { parametros, caja: { W: r.W, PBU: r.PBU, PC: r.PC, PAP: r.PAP, haberPuro: r.haberPuro } },
							serie: serieReajustado?.filas?.length ? (serieReajustado as any) : null,
						});
					}}
					onCambio={setReajuste}
					opcionesPrevias={opcionesReajuste || null}
					onOpciones={onOpcionesReajuste}
					sinAcceso={sinAcceso}
					onSinAcceso={(addon) => setPlanRequerido(addon === ADDON_PACK_PREVISIONAL ? "pack" : "modal")}
					yendoAlRetroactivo={yendoAlRetroactivo}
					onIrAlRetroactivo={(resp, opciones) =>
						irAlRetroactivo(null, {
							entradaRetroactivo: resp.entradaRetroactivo as any,
							confiscatoriedad: opciones.confiscatoriedad || undefined,
							tope: topeParaRetroactivo(opciones),
						})
					}
				/>
			)}

			{/* Serie mensual: el haber evolucionado mes a mes (lo que el retroactivo toma como haber percibido de cada mes) */}
			<Box sx={{ mt: 3 }}>
				<Typography variant="h5" sx={{ mb: 0.5 }}>
					Serie mensual del haber
				</Typography>
				<Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
					El haber de caja evolucionado mes a mes con todas las movilidades desde el primer haber. Cada mensual es el haber percibido de ese
					mes: «Usar en el retroactivo» lleva la serie completa y allá elegís desde y hasta cuándo se reclama. Sale sola con el resultado;
					con «Desde» y «Hasta» la acotás a un período.
				</Typography>
				<Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "flex-start" }}>
					{reparto && (
						<TextField
							select
							size="small"
							label="Parte de la pensión"
							value={parteSerie}
							onChange={(e) => setParteSerie(e.target.value as ClavePartePension)}
							InputLabelProps={{ shrink: true }}
							SelectProps={{ native: true }}
							inputProps={{ "aria-label": "Parte de la pensión para la serie" }}
							helperText="Un beneficio por derechohabiente; el mínimo y el máximo, sobre la pensión entera"
							sx={{ minWidth: 260 }}
						>
							<option value="" disabled>
								Elegí la parte
							</option>
							{partes.map((p) => (
								<option key={p.clave} value={p.clave}>
									{p.etiqueta} ({numero(p.porcentaje)} %)
								</option>
							))}
						</TextField>
					)}
					<TextField
						size="small"
						label="Desde"
						placeholder={mesLegible(r.mesParametros || r.mesValuacion)}
						value={serieDesde}
						onChange={(e) => setSerieDesde(e.target.value)}
						InputLabelProps={{ shrink: true }}
						inputProps={{ "aria-label": "Serie mensual desde" }}
						helperText="MM/AAAA. Vacío: el primer haber"
					/>
					<TextField
						size="small"
						label="Hasta"
						placeholder="Último mes"
						value={serieHasta}
						onChange={(e) => setSerieHasta(e.target.value)}
						InputLabelProps={{ shrink: true }}
						inputProps={{ "aria-label": "Serie mensual hasta" }}
						helperText="MM/AAAA. Vacío: el último mes con datos"
					/>
					<Button variant="outlined" onClick={generarSerie} disabled={cargandoSerie} sx={{ textTransform: "none", mt: { sm: 0.25 } }}>
						{cargandoSerie ? "Generando…" : serie ? "Volver a generar" : "Generar la serie mensual"}
					</Button>
				</Stack>
				{errorSerie && (
					<Alert severity="error" sx={{ mt: 1.5 }} onClose={() => setErrorSerie(null)}>
						{errorSerie}
					</Alert>
				)}
				{serie && (
					<Box sx={{ mt: 1.5 }}>
						{(serieGeneradaEn || serie.datosVersion || esSerieGuardada) && (
							<Typography variant="body2" color="text.secondary" sx={{ mb: 1 }} data-testid="serie-origen">
								{esSerieGuardada ? "Serie guardada con el cálculo" : "Serie"}
								{serieGeneradaEn
									? `: generada el ${serieGeneradaEn}`
									: esSerieGuardada && guardado?.fecha && fechaHora(guardado.fecha)
									? `: guardada el ${fechaHora(guardado.fecha)}`
									: ""}
								{serie.datosVersion || (esSerieGuardada && respuesta.datosVersion)
									? ` con los datos previsionales versión ${serie.datosVersion || respuesta.datosVersion}`
									: ""}
								.{esSerieGuardada ? " «Volver a generar» la arma de nuevo con los datos vigentes." : ""}
							</Typography>
						)}
						{serie.avisos?.length > 0 && (
							<Alert severity="info" sx={{ mb: 1.5 }}>
								{serie.avisos.map((a, i) => (
									<div key={i}>{a}</div>
								))}
							</Alert>
						)}
						<TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 420 }}>
							<Table size="small" stickyHeader aria-label="Serie mensual del haber">
								<TableHead>
									<TableRow>
										<TableCell>Mes</TableCell>
										{serieConUnico ? (
											<TableCell align="right">Haber</TableCell>
										) : (
											<>
												<TableCell align="right">PBU</TableCell>
												<TableCell align="right">PC</TableCell>
												<TableCell align="right">PAP</TableCell>
											</>
										)}
										<TableCell align="right">Suplementos</TableCell>
										<TableCell align="right">Haber puro</TableCell>
										{serieConZona && <TableCell align="right">Zona austral</TableCell>}
										<TableCell align="right">Tope máximo</TableCell>
										<TableCell align="right">Compl. mínimo</TableCell>
										<TableCell align="right">Haber al pago</TableCell>
										{serieConObraSocial && <TableCell align="right">Obra social</TableCell>}
										{serieConObraSocial && <TableCell align="right">Neto</TableCell>}
										{serieConAguinaldo && <TableCell align="right">Aguinaldo</TableCell>}
										<TableCell>Qué cambió</TableCell>
									</TableRow>
								</TableHead>
								<TableBody>
									{serie.filas.map((f) => (
										<TableRow key={f.mes} hover>
											<TableCell sx={{ whiteSpace: "nowrap" }}>
												{mesLegible(f.mes)}
												{f.pensionDerivada ? " · pensión" : ""}
											</TableCell>
											{serieConUnico ? (
												<TableCell align="right">{numero(f.haberBase)}</TableCell>
											) : (
												<>
													<TableCell align="right">{numero(f.PBU)}</TableCell>
													<TableCell align="right">{numero(f.PC)}</TableCell>
													<TableCell align="right">{numero(f.PAP)}</TableCell>
												</>
											)}
											<TableCell align="right">{numero((f.suplemento || 0) + (f.sumaFija || 0))}</TableCell>
											<TableCell align="right">{numero(f.haberPuro)}</TableCell>
											{serieConZona && <TableCell align="right">{f.zonaAustral ? numero(f.zonaAustral) : "-"}</TableCell>}
											<TableCell align="right">{f.descuentoMaximo ? numero(-f.descuentoMaximo) : "-"}</TableCell>
											<TableCell align="right">{f.complementoMinimo ? numero(f.complementoMinimo) : "-"}</TableCell>
											<TableCell align="right">
												<strong>{numero(f.haberAlPago)}</strong>
											</TableCell>
											{serieConObraSocial && (
												<TableCell align="right">
													{typeof f.descuentoObraSocial === "number" ? numero(-f.descuentoObraSocial) : "-"}
												</TableCell>
											)}
											{serieConObraSocial && (
												<TableCell align="right">{typeof f.haberNeto === "number" ? numero(f.haberNeto) : "-"}</TableCell>
											)}
											{serieConAguinaldo && (
												<TableCell align="right" title={f.aguinaldoDias ? `Proporcional a ${f.aguinaldoDias} días de 180` : undefined}>
													{f.aguinaldo ? numero(f.aguinaldo) : "-"}
												</TableCell>
											)}
											<TableCell sx={{ color: "text.secondary", minWidth: 180 }}>{f.cambio || ""}</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</TableContainer>
						<Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
							{serie.parte
								? `Serie de la parte «${serie.parte.etiqueta}» (${numero(
										serie.parte.porcentaje,
								  )} % al inicio): el haber mínimo y el máximo se aplican una sola vez sobre la pensión entera de cada mes y la parte es su proporción. `
								: reparto && serie.porcentajePension
								? `Serie de la pensión al ${numero(serie.porcentajePension)} %, sin repartir. `
								: ""}
							{serie.filas.length} {serie.filas.length === 1 ? "mes" : "meses"}, de {mesLegible(serie.desde)} a {mesLegible(serie.hasta)}.
							{serie.minimoGarantizado === false
								? " Haber al pago: bruto del mes con el máximo aplicado y sin completar al haber mínimo (se respondió «No» al haber mínimo garantizado), sin el descuento de obra social (lo calcula el retroactivo)."
								: " Haber al pago: bruto del mes con el máximo y el mínimo aplicados, sin el descuento de obra social (lo calcula el retroactivo)."}
							{serie.minimo82
								? " El mínimo incluye la garantía del 82 % del salario mínimo desde 1/2018 (Ley 24.241 art. 125 bis; Res. SSS 25-E/2017)."
								: ""}
							{" La serie se guarda con el cálculo y sale en el PDF."}
						</Typography>
					</Box>
				)}
			</Box>

			{rentas.length > 0 && (
				<Box sx={{ mt: 3 }}>
					<Typography variant="h5" sx={{ mb: 1.5 }}>
						Rentas de autónomos
					</Typography>
					<TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 360 }}>
						<Table size="small" stickyHeader>
							<TableHead>
								<TableRow>
									<TableCell>Desde</TableCell>
									<TableCell>Hasta</TableCell>
									<TableCell>Categoría</TableCell>
									<TableCell>Se computa como</TableCell>
									<TableCell align="right">Meses</TableCell>
									<TableCell align="right">Renta</TableCell>
								</TableRow>
							</TableHead>
							<TableBody>
								{rentas.map((f, i) => (
									<TableRow key={`${f.desde}-${i}`} hover>
										<TableCell>{mesLegible(f.desde)}</TableCell>
										<TableCell>{mesLegible(f.hasta)}</TableCell>
										<TableCell>{f.categoria}</TableCell>
										<TableCell>{f.categoriaComputable || "-"}</TableCell>
										<TableCell align="right">{f.meses}</TableCell>
										<TableCell align="right">{numero(f.renta)}</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</TableContainer>
				</Box>
			)}

			{filas.length > 0 && (
				<Box sx={{ mt: 3 }}>
					<Typography variant="h5" sx={{ mb: 1.5 }}>
						Remuneraciones actualizadas
					</Typography>
					<TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 480 }}>
						<Table size="small" stickyHeader>
							<TableHead>
								<TableRow>
									<TableCell>Período</TableCell>
									<TableCell align="right">Importe en pesos</TableCell>
									{hayTopes && <TableCell align="right">Tope art. 9</TableCell>}
									{hayCoeficiente && <TableCell align="right">Coeficiente</TableCell>}
									<TableCell align="right">Actualizada</TableCell>
									{hayTopes && <TableCell align="right">Tope art. 14</TableCell>}
									{haySimultaneos && <TableCell align="right">Tope simultáneos</TableCell>}
								</TableRow>
							</TableHead>
							<TableBody>
								{filas.map((f, i) => (
									<TableRow key={`${f.periodo}-${i}`} hover>
										<TableCell>{mesLegible(f.periodo)}</TableCell>
										<TableCell align="right">{numero(f.importe)}</TableCell>
										{hayTopes && <TableCell align="right">{numero(f.topeArt9)}</TableCell>}
										{hayCoeficiente && <TableCell align="right">{coeficiente(f.coeficiente)}</TableCell>}
										<TableCell align="right">{numero(f.actualizada)}</TableCell>
										{hayTopes && <TableCell align="right">{numero(f.topeArt14)}</TableCell>}
										{haySimultaneos && <TableCell align="right">{numero(f.topeSimultaneo)}</TableCell>}
									</TableRow>
								))}
							</TableBody>
						</Table>
					</TableContainer>
				</Box>
			)}

			<Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>
				Criterio: {respuesta.programa === "bluecorp" ? "BlueCorp" : "ANSES (primeros pagos)"} · Datos previsionales versión{" "}
				{respuesta.datosVersion}
			</Typography>
		</Box>
	);
}
