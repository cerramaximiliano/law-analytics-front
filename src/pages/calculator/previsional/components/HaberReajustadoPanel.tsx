// Haber reajustado: el haber de caja recién calculado, vuelto a calcular con los parámetros de la sentencia (índice de
// remuneraciones, PBU, topes, movilidad). Segundo eslabón de la cadena haber de caja → haber reajustado → retroactivo.
// Los valores por defecto son los de la pantalla «Datos para el Reajuste» de BlueCorp. Primera versión: jubilación
// ordinaria, sin aportes a capitalización ni servicios diferenciales.
import React, { useEffect, useRef, useState } from "react";
import useConfirmacion, { AVISO_SOBRESCRIBE } from "sections/addons/ConfirmarCaso";
import { conMeta, conPlazo, idDeCaso } from "services/casosGuardadosService";
import {
	Alert,
	AlertTitle,
	Autocomplete,
	Box,
	Button,
	Checkbox,
	FormControlLabel,
	Grid,
	InputLabel,
	MenuItem,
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
import { ArrowRight, Calculator, Chart21, DocumentDownload } from "iconsax-react";
import type { HaberCajaInput, HaberCajaResultado, SerieMensualHaberCaja } from "services/haberCajaService";
import { obtenerCatalogoMovilidad } from "services/previsionalService";
import { AnalisisPbuDetalle, AutonomosReajustadosDetalle, ConfiscatoriedadesDetalle } from "./HaberReajustadoDetalle";
import type { FalloMovilidad } from "services/previsionalService";
import {
	armarReajuste,
	calcularHaberReajustado,
	detalleDeuda,
	rentasPorIndice,
	parametrosDelReajuste,
	INDICES_PBU,
	obtenerCatalogoReajuste,
	OPCIONES_REAJUSTE_INICIALES,
	serieMensualHaberReajustado,
	opcionesArt97,
} from "services/haberReajustadoService";
import type { CatalogoReajuste, HaberReajustadoRespuesta, OpcionesReajuste } from "services/haberReajustadoService";
import {
	EVALUACION_FIJA,
	EVALUACION_OPCIONES,
	TIPO_TOPE_OPCIONES,
} from "sections/forms/wizard/calc-previsional/retroactivo/formModel/opcionesTope";

interface Props {
	/** Entrada con que se calculó el haber de caja (la que devolvió el hub). */
	entrada: HaberCajaInput;
	caja: HaberCajaResultado;
	/** Lleva el haber reajustado al retroactivo como haber reclamado. */
	onIrAlRetroactivo: (respuesta: HaberReajustadoRespuesta, opciones: OpcionesReajuste) => void;
	yendoAlRetroactivo?: boolean;
	/** El hub devolvió el caso actualizado (p. ej. un plazo nuevo tras renovarlo). */
	onCaso?: (caso: any) => void;
	sinAcceso?: boolean;
	/** Sin acceso al cálculo. `addon` = adicional que pidió el hub (p. ej. `previsional_pack`). */
	onSinAcceso?: (addon?: string) => void;
	/** Descarga la planilla del haber reajustado (el contenedor conoce al titular y la carpeta). */
	onDescargarPdf?: (
		respuesta: HaberReajustadoRespuesta,
		parametros: { k: string; v: string }[],
		/** La movilidad mensual del reajustado, si se generó: va como anexo de la planilla. */
		serie?: SerieMensualHaberCaja | null,
	) => Promise<void> | void;
	/** Reajuste guardado con el haber de caja: el panel arranca con sus opciones y su resultado, sin recalcular. */
	inicial?: ReajusteGuardado | null;
	/** Avisa el reajuste calculado que queda a la vista (o null), para guardarlo junto al haber de caja. */
	onCambio?: (reajuste: ReajusteGuardado | null) => void;
	/** Opciones elegidas en el cálculo anterior (al recalcular el haber de caja el panel arranca con ellas). */
	opcionesPrevias?: OpcionesReajuste | null;
	/** Avisa cada cambio de opciones, para conservarlas al recalcular el haber de caja. */
	onOpciones?: (opciones: OpcionesReajuste) => void;
}

/** Lo que se guarda del haber reajustado dentro del haber de caja (`variables.reajuste`). */
export interface ReajusteGuardado {
	opciones: OpcionesReajuste;
	respuesta: HaberReajustadoRespuesta;
	/** La movilidad mensual del reajustado, si se generó: vuelve al reabrir el cálculo. */
	serie?: SerieMensualHaberCaja | null;
}

const pesos = (n: number | null | undefined) =>
	n === null || n === undefined || Number.isNaN(n)
		? "-"
		: new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2 }).format(n);
const mesCorto = (p?: string | null) => (p && /^\d{4}-\d{2}/.test(p) ? `${p.slice(5, 7)}/${p.slice(0, 4)}` : p || "-");
const pct = (a: number, b: number) =>
	b > 0 ? `${a >= b ? "+" : ""}${(((a - b) / b) * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })} %` : "-";

const PISOS: { value: OpcionesReajuste["piso"]; label: string }[] = [
	{ value: "minimo", label: "Sí: nunca menos que el haber mínimo" },
	{ value: "minimo82", label: "Sí, con el 82 % del salario mínimo cuando corresponde" },
	{ value: "sinGarantia", label: "No" },
];
const REFUERZOS: { value: OpcionesReajuste["refuerzos"]; label: string }[] = [
	{ value: "no", label: "No" },
	{ value: "reclamado", label: "Sí, en el haber reclamado" },
	{ value: "percibido", label: "Sí, en el haber percibido" },
	{ value: "ambos", label: "Sí, en los dos" },
];

/** Suplemento por movilidad, suma fija del DNU 163/20 y bonificación por zona austral de la fila: lo que va fuera de PBU, PC y PAP. */
const suplementosDe = (f: object) => {
	const x = f as { suplemento?: number; sumaFija?: number; zonaAustral?: number };
	return Math.round(((x.suplemento || 0) + (x.sumaFija || 0) + (x.zonaAustral || 0)) * 100) / 100;
};

/** La pensión derivada del haber de caja en el formato del panel (fecha AAAA-MM-DD); null si no hay o está incompleta. */
export const pensionDerivadaDeCaja = (
	p?: { fallecimiento?: string; porcentaje?: number | string } | null,
): { fecha: string; porcentaje: number } | null => {
	if (!p || !p.fallecimiento) return null;
	const t = String(p.fallecimiento);
	const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
	const fecha = dmy
		? `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`
		: /^\d{4}-\d{2}-\d{2}/.test(t)
		? t.slice(0, 10)
		: null;
	const porcentaje = Number(p.porcentaje);
	return fecha && porcentaje > 0 && porcentaje <= 100 ? { fecha, porcentaje } : null;
};

export default function HaberReajustadoPanel({
	entrada,
	caja,
	onIrAlRetroactivo,
	onCaso,
	yendoAlRetroactivo,
	sinAcceso,
	onSinAcceso,
	inicial,
	onCambio,
	onDescargarPdf,
	opcionesPrevias,
	onOpciones,
}: Props) {
	const [descargando, setDescargando] = useState(false);
	// Con caso guardado: recalcular reemplaza la variante guardada (se avisa antes) y, pasado el plazo, usa otro caso
	const [confirmar, dialogoConfirmar] = useConfirmacion();
	const hayGuardado = useRef(!!inicial?.respuesta?.reajustado);
	// pensión derivada cargada en el haber de caja: el reajuste va sobre el haber del causante y la pensión sale de él
	// desde el fallecimiento, con la fecha y el porcentaje del haber de caja (no se editan acá)
	const derivadaCaja = pensionDerivadaDeCaja(entrada.pensionDerivada);
	const [o, setO] = useState<OpcionesReajuste>({
		...OPCIONES_REAJUSTE_INICIALES,
		...(inicial?.opciones || opcionesPrevias || {}),
		...(derivadaCaja ? { pensionFecha: derivadaCaja.fecha, pensionPct: derivadaCaja.porcentaje } : {}),
	});
	// retiro por invalidez y pensión directa (art. 97): haber único, sin las opciones propias de la jubilación
	const art97 = !!(caja.retiroInvalidez || caja.pensionDirecta);
	// El excedente de 30 años (art. 20) solo bonifica la PBU de las adquisiciones anteriores a 3/2009 (2,5 AMPO/MOPRE);
	// desde esa fecha la PBU es la suma fija de la tabla y el tope solo cuenta si además se reajusta la PBU inicial.
	const mesFad = String(entrada?.fechas?.fad || "").slice(0, 7);
	const art20Aplica = !art97 && (!mesFad || mesFad < "2009-03" || (!!o.pbu && o.pbu !== "no"));
	const oBase = art97 ? opcionesArt97(o) : o;
	const oc = art20Aplica || !oBase.sinTopeArt20 ? oBase : { ...oBase, sinTopeArt20: false };
	const [catalogo, setCatalogo] = useState<CatalogoReajuste | null>(null);
	const [fallosMovilidad, setFallosMovilidad] = useState<FalloMovilidad[]>([]);
	const [errorCatalogo, setErrorCatalogo] = useState(false);
	const [calculando, setCalculando] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [respuesta, setRespuesta] = useState<HaberReajustadoRespuesta | null>(inicial?.respuesta?.reajustado ? inicial.respuesta : null);
	// «Movilidad del haber mensual» del reajustado: el haber reclamado mes a mes (anexo de la planilla)
	const [serie, setSerie] = useState<SerieMensualHaberCaja | null>(inicial?.respuesta?.reajustado ? inicial.serie || null : null);
	const [generandoSerie, setGenerandoSerie] = useState(false);
	const [errorSerie, setErrorSerie] = useState<string | null>(null);

	// las opciones se avisan hacia arriba: sobreviven a un nuevo cálculo del haber de caja
	useEffect(() => {
		onOpciones?.(o);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [o]);

	// el reajuste a la vista se avisa hacia arriba: se guarda junto al haber de caja
	useEffect(() => {
		onCambio?.(respuesta ? { opciones: o, respuesta, ...(serie ? { serie } : {}) } : null);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [respuesta, serie]);

	useEffect(() => {
		let vivo = true;
		Promise.all([obtenerCatalogoReajuste(), obtenerCatalogoMovilidad()])
			.then(([c, m]) => {
				if (!vivo) return;
				setCatalogo(c);
				setFallosMovilidad(m.fallos.filter((f) => f.soportado));
			})
			.catch(() => vivo && setErrorCatalogo(true));
		return () => {
			vivo = false;
		};
	}, []);

	// cualquier cambio de opciones deja viejo el resultado
	const cambiar = (cambio: Partial<OpcionesReajuste>) => {
		setO((previo) => ({ ...previo, ...cambio }));
		setRespuesta(null);
		setSerie(null);
		setErrorSerie(null);
	};
	// el tope del haber máximo no cambia el haber reajustado (se aplica en el retroactivo): no deja viejo el resultado
	const cambiarTope = (cambio: Partial<OpcionesReajuste>) => setO((previo) => ({ ...previo, ...cambio }));
	const periodosTope = o.topePeriodos && o.topePeriodos.length ? o.topePeriodos : [{ desde: "", hasta: "" }];
	const cambiarPeriodoTope = (i: number, campo: "desde" | "hasta", valor: string) =>
		cambiarTope({ topePeriodos: periodosTope.map((p, j) => (j === i ? { ...p, [campo]: valor } : p)) });
	const generarSerie = async () => {
		if (sinAcceso) return onSinAcceso && onSinAcceso();
		setGenerandoSerie(true);
		setErrorSerie(null);
		try {
			setSerie(await serieMensualHaberReajustado(entrada, armarReajuste(oc)));
		} catch (e: any) {
			if (e?.response?.status === 403 && e?.response?.data?.upgradeRequired) {
				if (onSinAcceso) onSinAcceso(e?.response?.data?.addon);
			} else setErrorSerie(e?.response?.data?.mensaje || e?.mensaje || e?.message || "No se pudo generar la movilidad mensual");
			setSerie(null);
		} finally {
			setGenerandoSerie(false);
		}
	};
	// «Actis Caporale» (BlueCorp): si el tope no se quita, que corra solo cuando la quita no supera el 15 %
	const actis = (campo: "actisArt14" | "actisSimultaneos") => (
		<Box sx={{ ml: 3.5, mt: -0.75 }}>
			<FormControlLabel
				control={
					<Checkbox
						size="small"
						checked={!!o[campo]}
						onChange={(e) => cambiar({ [campo]: e.target.checked } as Partial<OpcionesReajuste>)}
					/>
				}
				label={<Typography variant="body2">Solo si la quita no supera el 15 % (Actis Caporale)</Typography>}
			/>
		</Box>
	);
	// arts. 9 y 26: cómo corre el tope cuando no se quita, con las opciones intermedias de BlueCorp
	const modoTope = (clave: "art9" | "art26") => {
		const [campoActis, campoModo] = clave === "art9" ? (["actisArt9", "modoArt9"] as const) : (["actisArt26", "modoArt26"] as const);
		const valor = o[campoModo] || (o[campoActis] ? "si15" : "aplica");
		return (
			<TextField
				select
				size="small"
				sx={{ ml: 3.5, mb: 0.5, minWidth: 240 }}
				value={valor}
				onChange={(e) => {
					const v = e.target.value;
					cambiar({
						[campoActis]: v === "si15",
						[campoModo]: v === "descuenta15" || v === "menos15dif" ? v : "",
					} as Partial<OpcionesReajuste>);
				}}
				inputProps={{ "aria-label": clave === "art9" ? "Cómo se aplica el tope del art. 9" : "Cómo se aplica el tope del art. 26" }}
			>
				<MenuItem value="aplica">Se aplica siempre</MenuItem>
				<MenuItem value="si15">Solo si la quita no supera el 15 % (Actis Caporale)</MenuItem>
				<MenuItem value="descuenta15">
					Si la quita supera el 15 %, descuenta el 15 % {clave === "art9" ? "de la remuneración" : "del tope de la PC"}
				</MenuItem>
				{clave === "art26" && <MenuItem value="menos15dif">Descuenta el 15 % de lo que excede el tope</MenuItem>}
			</TextField>
		);
	};
	const casilla = (campo: keyof OpcionesReajuste, label: string, ayuda?: string) => (
		<Box>
			<FormControlLabel
				control={
					<Checkbox
						size="small"
						checked={!!o[campo]}
						onChange={(e) => cambiar({ [campo]: e.target.checked } as Partial<OpcionesReajuste>)}
					/>
				}
				label={label}
			/>
			{ayuda && (
				<Typography variant="caption" color="text.secondary" sx={{ display: "block", ml: 3.5, mt: -0.5 }}>
					{ayuda}
				</Typography>
			)}
		</Box>
	);

	const calcular = async () => {
		if (sinAcceso) return onSinAcceso && onSinAcceso();
		if (idDeCaso(entrada) && hayGuardado.current) {
			const sigue = await confirmar({ titulo: "Reemplazar el haber reajustado guardado", texto: AVISO_SOBRESCRIBE, aceptar: "Recalcular" });
			if (!sigue) return;
		}
		setCalculando(true);
		setError(null);
		setSerie(null);
		setErrorSerie(null);
		try {
			const r = await conPlazo(
				(renovar) => calcularHaberReajustado(conMeta(entrada, { opciones: o, ...(renovar ? { renovar: true } : {}) }), armarReajuste(oc)),
				(mensaje) => confirmar({ titulo: "El plazo sin costo terminó", texto: mensaje, aceptar: "Usar 1 caso" }),
			);
			if (r === null) return;
			if (!r?.reajustado) throw new Error("El servidor no devolvió el haber reajustado");
			hayGuardado.current = true;
			if ((r as any).caso && onCaso) onCaso((r as any).caso);
			setRespuesta(r);
		} catch (e: any) {
			if (e?.response?.status === 403 && e?.response?.data?.upgradeRequired) {
				if (onSinAcceso) onSinAcceso(e?.response?.data?.addon);
			} else setError(e?.response?.data?.mensaje || e?.mensaje || e?.message || "No se pudo calcular el haber reajustado");
			setRespuesta(null);
		} finally {
			setCalculando(false);
		}
	};

	const fallosRem = (catalogo?.fallosRemuneraciones || []).filter((f) => f.soportado);
	const cadenaActiva = (o.cadenaRemuneraciones || []).length > 0;
	const cambiarTramo = (i: number, cambio: Partial<{ indice: string; hasta: string }>) =>
		cambiar({ cadenaRemuneraciones: o.cadenaRemuneraciones.map((t, j) => (j === i ? { ...t, ...cambio } : t)) });
	const quitarTramo = (i: number) => cambiar({ cadenaRemuneraciones: o.cadenaRemuneraciones.filter((_, j) => j !== i) });
	const tieneAutonomos = !!entrada?.autonomo?.periodos?.length;
	const hayAnteriores1969 = (entrada?.autonomo?.periodos || []).some(
		(x: { desde?: string }) => String(x?.desde || "").slice(0, 7) < "1969-01",
	);
	const hayMoratoria = (entrada?.autonomo?.periodos || []).some((x: { moratoria?: boolean }) => x?.moratoria === true);
	const nombreFallo = (f: { nombre: string; tribunal: string | null }) => (f.tribunal ? `${f.nombre} — ${f.tribunal}` : f.nombre);
	const hr = respuesta?.reajustado;
	const ingresoBase = (x: any) => (x?.retiroInvalidez || x?.pensionDirecta)?.ingresoBase as number | undefined;
	const filas: [string, number | undefined, number | undefined][] = hr
		? art97
			? [
					["Ingreso base (60 meses)", ingresoBase(caja), ingresoBase(hr)],
					[caja.pensionDirecta ? "Pensión" : "Retiro por invalidez", caja.haberPuro, hr.haberPuro],
			  ]
			: [
					["Promedio de remuneraciones", caja.W, hr.W],
					["PBU", caja.PBU, hr.PBU],
					["PC", caja.PC, hr.PC],
					["PAP", caja.PAP, hr.PAP],
					["Haber (PBU + PC + PAP)", caja.haberPuro, hr.haberPuro],
			  ]
		: [];

	return (
		<Paper variant="outlined" sx={{ p: 2.5, mt: 3 }}>
			<Typography variant="h5" sx={{ mb: 0.5 }}>
				Haber reajustado
			</Typography>
			<Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
				El mismo haber, calculado con los parámetros de la sentencia: cómo se actualizan las remuneraciones, si se reajusta la PBU, qué
				topes se quitan y con qué movilidad sigue. Lo que no cambies queda como en el haber de caja.
			</Typography>
			{errorCatalogo && (
				<Alert severity="warning" sx={{ mb: 2 }}>
					No se pudieron cargar los fallos del catálogo. Podés calcular igual con las demás opciones.
				</Alert>
			)}

			<Grid container spacing={2.5}>
				<Grid item xs={12} md={6}>
					<InputLabel sx={{ mb: 0.5 }}>Actualización de las remuneraciones</InputLabel>
					<Autocomplete
						size="small"
						options={fallosRem}
						getOptionLabel={nombreFallo}
						value={fallosRem.find((f) => f.id === o.falloRemuneraciones) || null}
						onChange={(_, f) => cambiar({ falloRemuneraciones: f ? f.id : "" })}
						isOptionEqualToValue={(a, b) => a.id === b.id}
						renderInput={(params) => <TextField {...params} placeholder="Como ANSES (sin reajustar)" />}
						noOptionsText="Sin fallos con ese nombre"
						disabled={cadenaActiva}
					/>
					<Button
						variant="text"
						size="small"
						sx={{ mt: 0.5, textTransform: "none" }}
						onClick={() => cambiar({ cadenaRemuneraciones: cadenaActiva ? [] : [{ indice: "", hasta: "" }] })}
					>
						{cadenaActiva ? "Volver a elegir un fallo" : "Armar la cadena de índices a mano"}
					</Button>
					{cadenaActiva && (
						<Stack spacing={1} sx={{ mt: 0.5 }}>
							{o.cadenaRemuneraciones.map((t, i) => (
								<Stack key={i} direction="row" spacing={1} alignItems="center">
									<TextField
										select
										size="small"
										sx={{ flex: 1 }}
										value={t.indice}
										onChange={(e) => cambiarTramo(i, { indice: e.target.value })}
										inputProps={{ "aria-label": `Índice del tramo ${i + 1}` }}
									>
										{(catalogo?.indicesRemuneraciones || []).map((x) => (
											<MenuItem key={x.value} value={x.value}>
												{x.label}
											</MenuItem>
										))}
									</TextField>
									<TextField
										size="small"
										sx={{ width: 130 }}
										placeholder={i === o.cadenaRemuneraciones.length - 1 ? "hasta el final" : "hasta MM/AAAA"}
										value={i === o.cadenaRemuneraciones.length - 1 ? "" : t.hasta}
										disabled={i === o.cadenaRemuneraciones.length - 1}
										onChange={(e) => cambiarTramo(i, { hasta: e.target.value })}
										inputProps={{ "aria-label": `Hasta del tramo ${i + 1}` }}
									/>
									<Button
										size="small"
										sx={{ minWidth: 0, textTransform: "none" }}
										onClick={() => quitarTramo(i)}
										aria-label={`Quitar el tramo ${i + 1}`}
									>
										Quitar
									</Button>
								</Stack>
							))}
							<Box>
								<Button
									size="small"
									sx={{ textTransform: "none" }}
									onClick={() => cambiar({ cadenaRemuneraciones: [...o.cadenaRemuneraciones, { indice: "", hasta: "" }] })}
								>
									Agregar un tramo
								</Button>
							</Box>
							<Typography variant="caption" color="text.secondary">
								Cada índice rige hasta el mes indicado y el siguiente continúa desde ahí; el último llega a la adquisición del derecho.
							</Typography>
						</Stack>
					)}
					{tieneAutonomos && art97 && (
						<Box sx={{ mt: 1 }}>
							{casilla(
								"volonte",
								"Reajusta las rentas de autónomos",
								"Las rentas de los 60 meses del ingreso base, con el criterio que elijas.",
							)}
							{o.volonte && (
								<TextField
									select
									size="small"
									sx={{ mt: 0.5, ml: 3.5, minWidth: 240 }}
									value={o.metodoRentas || "volonte"}
									onChange={(e) => cambiar({ metodoRentas: e.target.value as OpcionesReajuste["metodoRentas"] })}
									inputProps={{ "aria-label": "Cómo se reajustan las rentas de autónomos" }}
									helperText={
										o.metodoRentas === "ripte"
											? "Monto de la categoría de cada mes por RIPTE hasta 6/2008 y después los aumentos generales."
											: "Relación entre el monto de la categoría y el haber mínimo de cada mes (al menos un mínimo), por el haber mínimo a la adquisición."
									}
								>
									<MenuItem value="volonte">Volonté (relación con el haber mínimo)</MenuItem>
									<MenuItem value="ripte">RIPTE y aumentos generales</MenuItem>
								</TextField>
							)}
						</Box>
					)}
					{tieneAutonomos && !art97 && (
						<Box sx={{ mt: 1 }}>
							{casilla(
								"volonte",
								"Aportes autónomos anteriores a 7/1994 por Volonté",
								"Toma los períodos de autónomos del haber de caja; elegí abajo cómo van los posteriores.",
							)}
							{o.volonte && (
								<TextField
									select
									size="small"
									sx={{ mt: 0.5, mb: 1, ml: 3.5, minWidth: 240 }}
									value={o.autonomosPosteriores || "rentas"}
									onChange={(e) => cambiar({ autonomosPosteriores: e.target.value as OpcionesReajuste["autonomosPosteriores"] })}
									inputProps={{ "aria-label": "Aportes autónomos desde 7/1994" }}
								>
									<MenuItem value="rentas">Desde 7/1994: rentas por índice de salarios y aumentos</MenuItem>
									<MenuItem value="volonte">Desde 7/1994: también por Volonté (Makler)</MenuItem>
									<MenuItem value="anses">Desde 7/1994: según tablas de ANSES, sin reajustar</MenuItem>
									<MenuItem value="isbicSolo">Desde 7/1994: rentas por ISBIC</MenuItem>
									<MenuItem value="isbic">Desde 7/1994: rentas por ISBIC y aumentos desde 3/2009</MenuItem>
									<MenuItem value="ripte">Desde 7/1994: rentas por RIPTE y aumentos generales</MenuItem>
								</TextField>
							)}
							{rentasPorIndice(o) && (
								<Box sx={{ ml: 3.5 }}>
									{casilla(
										"lichtenstein",
										"Actis Caporale sobre las rentas actualizadas (Lichtenstein)",
										"Si la renta actualizada supera a la de las tablas de ANSES en menos del 15 %, entra la de ANSES.",
									)}
								</Box>
							)}
							{o.volonte && (
								<TextField
									select
									size="small"
									sx={{ mt: 0.5, mb: 1, ml: 3.5, minWidth: 240 }}
									value={o.baseVolonte || "fad"}
									onChange={(e) => cambiar({ baseVolonte: e.target.value as OpcionesReajuste["baseVolonte"] })}
									inputProps={{ "aria-label": "Haber mínimo de Volonté" }}
									helperText="La relación de cada mes se multiplica por este haber mínimo."
								>
									<MenuItem value="fad">Haber mínimo de la adquisición del derecho</MenuItem>
									<MenuItem value="isbic">Haber mínimo de 6/1994 por ISBIC</MenuItem>
									<MenuItem value="isbicAumentos">Haber mínimo de 6/1994 por ISBIC y aumentos de ANSES</MenuItem>
									<MenuItem value="badaro">Haber mínimo de 6/1994 por Badaro (salarios y aumentos)</MenuItem>
									<MenuItem value="ripte">Haber mínimo de 6/1994 por RIPTE y aumentos generales</MenuItem>
								</TextField>
							)}
							{o.volonte && (
								<TextField
									select
									size="small"
									sx={{ mt: 0.5, ml: 3.5, minWidth: 240 }}
									value={o.aniosAutonomos}
									onChange={(e) => cambiar({ aniosAutonomos: e.target.value as OpcionesReajuste["aniosAutonomos"] })}
									inputProps={{ "aria-label": "Años de autónomos que se toman" }}
								>
									<MenuItem value="total">Todos los años aportados</MenuItem>
									<MenuItem value="ultimos180">Los últimos 180 meses (Rodríguez)</MenuItem>
									<MenuItem value="mejores180">Los mejores 180 meses</MenuItem>
									<MenuItem value="necesarios">Los años necesarios (Makler)</MenuItem>
								</TextField>
							)}
							{o.volonte && (
								<Box sx={{ ml: 3.5 }}>
									{casilla(
										"pisoVolonte",
										"Si la relación de un mes es menor a 1, se iguala a 1",
										"Como BlueCorp: el mes vale al menos un haber mínimo. Sin tildar, se deja el porcentaje que resulta.",
									)}
									{hayAnteriores1969 && (
										<TextField
											select
											size="small"
											sx={{ mt: 0.5, minWidth: 240 }}
											value={o.minimo1969 || "caja"}
											onChange={(e) => cambiar({ minimo1969: e.target.value as OpcionesReajuste["minimo1969"] })}
											inputProps={{ "aria-label": "Haber mínimo para aportes anteriores a 1969" }}
										>
											<MenuItem value="caja">Antes de 1969: haber mínimo de la caja del aporte</MenuItem>
											<MenuItem value="menor">Antes de 1969: el menor de las tres cajas</MenuItem>
										</TextField>
									)}
									{hayMoratoria && (
										<TextField
											select
											size="small"
											sx={{ mt: 0.5, minWidth: 240 }}
											value={o.moratoria === "volonte1994" ? "junio1994" : o.moratoria || "anses"}
											onChange={(e) => cambiar({ moratoria: e.target.value as OpcionesReajuste["moratoria"] })}
											inputProps={{ "aria-label": "Aportes pagados con moratoria" }}
										>
											<MenuItem value="anses">Moratoria: conforme el método de ANSES</MenuItem>
											<MenuItem value="junio1994">Moratoria: a valor histórico (hasta 6/1994, el de junio de 1994)</MenuItem>
											<MenuItem value="volonte">Moratoria: también por Volonté</MenuItem>
										</TextField>
									)}
								</Box>
							)}
						</Box>
					)}
				</Grid>
				<Grid item xs={12} md={6}>
					<InputLabel sx={{ mb: 0.5 }}>Movilidad del haber reajustado</InputLabel>
					<Autocomplete
						size="small"
						options={fallosMovilidad}
						getOptionLabel={nombreFallo}
						value={fallosMovilidad.find((f) => f.id === o.falloMovilidad) || null}
						onChange={(_, f) => cambiar({ falloMovilidad: f ? f.id : "" })}
						isOptionEqualToValue={(a, b) => a.id === b.id}
						renderInput={(params) => <TextField {...params} placeholder="Aumentos generales de ANSES" />}
						noOptionsText="Sin fallos con ese nombre"
					/>
				</Grid>

				{!art97 && (
					<Grid item xs={12} md={6}>
						<InputLabel sx={{ mb: 0.5 }}>¿Reajusta la PBU inicial?</InputLabel>
						<TextField
							select
							size="small"
							fullWidth
							value={o.pbu}
							onChange={(e) => cambiar({ pbu: e.target.value as OpcionesReajuste["pbu"] })}
							inputProps={{ "aria-label": "Reajusta la PBU inicial" }}
						>
							<MenuItem value="no">No</MenuItem>
							<MenuItem value="siempre">Sí</MenuItem>
							<MenuItem value="quirogaSinReajustar">Si es mayor al 15 % (Quiroga)</MenuItem>
							<MenuItem value="soule">Fallo Soule (descuenta el 15 %)</MenuItem>
							<MenuItem value="vargas">Fallo Vargas, Aníbal</MenuItem>
							<MenuItem value="marinati">Fallo Marinati, Nilda Ana</MenuItem>
							<MenuItem value="quintana">Fallo Quintana (15 % o más; CSS, Sala III, 2026)</MenuItem>
						</TextField>
					</Grid>
				)}
				{!art97 && o.pbu !== "no" && (
					<Grid item xs={12} md={6}>
						<InputLabel sx={{ mb: 0.5 }}>Índice del módulo de la PBU</InputLabel>
						<TextField
							select
							size="small"
							fullWidth
							value={o.pbuIndice === "salarios" ? "badaro" : o.pbuIndice}
							onChange={(e) => cambiar({ pbuIndice: e.target.value })}
							inputProps={{ "aria-label": "Índice del módulo de la PBU" }}
						>
							{INDICES_PBU.map((i) => (
								<MenuItem key={i.value} value={i.value}>
									{i.label}
								</MenuItem>
							))}
						</TextField>
						{casilla(
							"pbuSinExcedente",
							"Sin el excedente de 30 años en la PBU reajustada (art. 20 inc. b)",
							"Por defecto la PBU reajustada lleva el 1 % por año sobre 30, como la de la caja. Marcalo si la sentencia no lo ordena.",
						)}
						{casilla(
							"pbu364",
							"Desde 3/2009, la PBU de la tabla (364,10)",
							"Si no, la PBU reajustada sigue con la movilidad. El haber total es el mismo.",
						)}
					</Grid>
				)}

				<Grid item xs={12} md={6}>
					<Typography variant="subtitle2" sx={{ mb: 0.5 }}>
						Topes que se quitan
					</Typography>
					{casilla("sinTopeArt9", "Tope de la remuneración (art. 9)")}
					{!o.sinTopeArt9 && !art97 && modoTope("art9")}
					{!art97 &&
						casilla(
							"maximoImponibleBadaro",
							"Actualiza la remuneración máxima (arts. 9 y 25) por Badaro",
							"No quita el tope: lo mueve desde 12/2001 con la movilidad del haber máximo por Badaro.",
						)}
					{casilla(
						"deudaAportes",
						"Calcula la deuda de aportes por remuneraciones sobre el tope",
						"11 % de lo que excede el tope en los meses en que no se aplicó.",
					)}
					{o.deudaAportes && (
						<Box sx={{ ml: 3.5 }}>
							{casilla("deudaAjustaPorIndice", "Actualiza la diferencia por el índice de las remuneraciones")}
							<TextField
								type="date"
								size="small"
								label="Intereses hasta (tasa pasiva BCRA)"
								InputLabelProps={{ shrink: true }}
								sx={{ mt: 0.5, mb: 0.5, minWidth: 240 }}
								value={o.deudaInteresesCierre || ""}
								onChange={(e) => cambiar({ deudaInteresesCierre: e.target.value })}
								helperText="Vacío: sin intereses. Corren desde el último día de cada mes."
							/>
						</Box>
					)}
					{casilla("sinTopeArt14", "Tope de la remuneración actualizada (art. 14 Res. SSS 6/09)")}
					{!o.sinTopeArt14 && !art97 && actis("actisArt14")}
					{!art97 &&
						casilla(
							"sinTopeSimultaneos",
							"Tope de las remuneraciones simultáneas (Dec. 679/95)",
							"Remuneración y renta de autónomo del mismo mes. BlueCorp no lo aplica en el haber reajustado.",
						)}
					{o.sinTopeSimultaneos === false && !art97 && actis("actisSimultaneos")}
					{!art97 &&
						o.volonte &&
						o.autonomosPosteriores === "anses" &&
						casilla(
							"sinTopeSimultaneosRentas",
							"Tope por aportes simultáneos entre remuneraciones y rentas",
							"Sin quitar (como BlueCorp): la renta según tablas de ANSES entra reducida en los meses en que, sumada a la remuneración, supera el máximo.",
						)}
					{art20Aplica && casilla("sinTopeArt20", "Tope del excedente de 45 años de aportes en la PBU (art. 20)")}
					{!art97 && casilla("sinTopeArt24", "Tope de 35 años de la PC (art. 24)")}
					{!art97 && casilla("sinTopeArt26", "Tope de la PC máxima (art. 26)")}
					{!o.sinTopeArt26 && !art97 && modoTope("art26")}
				</Grid>
				<Grid item xs={12} md={6}>
					<Typography variant="subtitle2" sx={{ mb: 0.5 }}>
						Otras decisiones
					</Typography>
					{!art97 && casilla("todasLasRemuneraciones", "Promedio con todas las remuneraciones, no las últimas 120")}
					{!art97 && casilla("pap15", "PAP al 1,5 % desde el inicio (adquisición anterior a 7/2007)")}
					{!art97 && casilla("betancur", "Fallo Betancur: el haber no baja del 70 % del promedio")}
					{!art97 && casilla("ampoFechaCaja", "AMPO a la misma fecha que el haber de caja")}
					{casilla("desagregaMismoIndice", "Desagregar las remuneraciones anuales con el mismo índice")}
				</Grid>

				<Grid item xs={12} md={4}>
					<InputLabel sx={{ mb: 0.5 }}>Haber mínimo garantizado</InputLabel>
					<TextField
						select
						size="small"
						fullWidth
						value={o.piso}
						onChange={(e) => cambiar({ piso: e.target.value as OpcionesReajuste["piso"] })}
						inputProps={{ "aria-label": "Haber mínimo garantizado" }}
					>
						{PISOS.map((p) => (
							<MenuItem key={p.value} value={p.value}>
								{p.label}
							</MenuItem>
						))}
					</TextField>
				</Grid>
				<Grid item xs={12} md={4}>
					<InputLabel sx={{ mb: 0.5 }}>Refuerzos previsionales</InputLabel>
					<TextField
						select
						size="small"
						fullWidth
						value={o.refuerzos}
						onChange={(e) => cambiar({ refuerzos: e.target.value as OpcionesReajuste["refuerzos"] })}
						inputProps={{ "aria-label": "Refuerzos previsionales" }}
					>
						{REFUERZOS.map((p) => (
							<MenuItem key={p.value} value={p.value}>
								{p.label}
							</MenuItem>
						))}
					</TextField>
				</Grid>
				<Grid item xs={12} md={4}>
					<InputLabel sx={{ mb: 0.5 }}>Índice de salarios: base del primer aumento</InputLabel>
					<TextField
						select
						size="small"
						fullWidth
						value={o.baseISAL || "diciembreAnterior"}
						onChange={(e) => cambiar({ baseISAL: e.target.value as OpcionesReajuste["baseISAL"] })}
						inputProps={{ "aria-label": "Índice de salarios: base del primer aumento" }}
						helperText="Solo cambia la movilidad con el índice de salarios del INDEC (Badaro)."
					>
						<MenuItem value="diciembreAnterior">Diciembre anterior</MenuItem>
						<MenuItem value="mesInicial">Mes inicial del haber</MenuItem>
					</TextField>
				</Grid>
				<Grid item xs={12} md={4}>
					<InputLabel sx={{ mb: 0.5 }}>Aumento de la PAP de 7/2007</InputLabel>
					<TextField
						select
						size="small"
						fullWidth
						value={o.pap2007 || "proporcional"}
						onChange={(e) => cambiar({ pap2007: e.target.value as OpcionesReajuste["pap2007"] })}
						inputProps={{ "aria-label": "Aumento de la PAP de 7/2007" }}
						helperText="Solo si la PAP nació al 0,85 % y el haber es anterior a 7/2007."
					>
						<MenuItem value="proporcional">Sigue la movilidad del fallo</MenuItem>
						<MenuItem value="general">Con los aumentos generales</MenuItem>
					</TextField>
				</Grid>
				<Grid item xs={12} md={4}>
					<InputLabel sx={{ mb: 0.5 }}>Pasa a pensión derivada desde</InputLabel>
					<Stack direction="row" spacing={1}>
						<TextField
							type="date"
							size="small"
							fullWidth
							disabled={!!derivadaCaja}
							value={o.pensionFecha || ""}
							onChange={(e) => cambiar({ pensionFecha: e.target.value })}
							inputProps={{ "aria-label": "Fecha de fallecimiento" }}
						/>
						<TextField
							select
							size="small"
							sx={{ minWidth: 96 }}
							disabled={!!derivadaCaja}
							value={o.pensionPct || 70}
							onChange={(e) => cambiar({ pensionPct: Number(e.target.value) })}
							inputProps={{ "aria-label": "Porcentaje de la pensión" }}
						>
							{[...new Set([70, 75, 50, o.pensionPct || 70])].map((p) => (
								<MenuItem key={p} value={p}>
									{String(p).replace(".", ",")} %
								</MenuItem>
							))}
						</TextField>
					</Stack>
					{derivadaCaja && (
						<Typography variant="caption" color="text.secondary">
							Sale del haber de caja: el reajuste va sobre la jubilación del causante y la pensión toma el porcentaje desde el
							fallecimiento.
						</Typography>
					)}
				</Grid>
				<Grid item xs={12} md={4}>
					<InputLabel sx={{ mb: 0.5 }}>Confiscatoriedad admitida</InputLabel>
					<TextField
						select
						size="small"
						fullWidth
						value={o.confiscatoriedad}
						onChange={(e) => cambiar({ confiscatoriedad: e.target.value })}
						inputProps={{ "aria-label": "Confiscatoriedad admitida" }}
					>
						<MenuItem value="">Sin confiscatoriedad</MenuItem>
						{(catalogo?.confiscatoriedad || [])
							.filter((c) => c.id !== "sin-confiscatoriedad")
							.map((c) => (
								<MenuItem key={c.id} value={c.id}>
									{c.nombre.charAt(0).toUpperCase() + c.nombre.slice(1)}
								</MenuItem>
							))}
					</TextField>
				</Grid>
				<Grid item xs={12}>
					<Typography variant="subtitle2" sx={{ mt: 1, mb: 0.5 }}>
						Tope del haber máximo (art. 9 inc. 3 Ley 24.463)
					</Typography>
					<Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
						No cambia el haber reajustado: se aplica mes a mes en el retroactivo, que lo recibe ya elegido en el paso 4.
					</Typography>
				</Grid>
				<Grid item xs={12} md={6}>
					<InputLabel sx={{ mb: 0.5 }}>¿Aplica el tope del haber máximo?</InputLabel>
					<TextField
						select
						size="small"
						fullWidth
						value={o.topeTipo || "no"}
						onChange={(e) => cambiarTope({ topeTipo: e.target.value })}
						inputProps={{ "aria-label": "Tope del haber máximo" }}
					>
						{TIPO_TOPE_OPCIONES.map((t) => (
							<MenuItem key={t.value} value={t.value}>
								{t.label}
							</MenuItem>
						))}
					</TextField>
				</Grid>
				{o.topeTipo && o.topeTipo !== "no" && (
					<>
						<Grid item xs={12} md={6}>
							<InputLabel sx={{ mb: 0.5 }}>Cómo se evalúa el tope</InputLabel>
							<TextField
								select
								size="small"
								fullWidth
								value={o.topeEvaluacion || "cadaPeriodo"}
								onChange={(e) => cambiarTope({ topeEvaluacion: e.target.value })}
								inputProps={{ "aria-label": "Cómo se evalúa el tope" }}
							>
								{EVALUACION_OPCIONES.map((t) => (
									<MenuItem key={t.value} value={t.value}>
										{t.label}
									</MenuItem>
								))}
							</TextField>
						</Grid>
						{o.topeEvaluacion === "mes" && (
							<Grid item xs={12} md={4}>
								<InputLabel sx={{ mb: 0.5 }}>Mes en que se evalúa</InputLabel>
								<TextField
									type="month"
									size="small"
									fullWidth
									value={o.topeMes || ""}
									onChange={(e) => cambiarTope({ topeMes: e.target.value })}
									inputProps={{ "aria-label": "Mes en que se evalúa el tope" }}
								/>
							</Grid>
						)}
						{EVALUACION_FIJA.includes(o.topeEvaluacion) && (
							<Grid item xs={12} md={4}>
								<InputLabel sx={{ mb: 0.5 }}>Porcentaje de quita (opcional)</InputLabel>
								<TextField
									type="number"
									size="small"
									fullWidth
									placeholder="Se calcula solo"
									value={o.topePorcentaje || ""}
									onChange={(e) => cambiarTope({ topePorcentaje: e.target.value })}
									inputProps={{ "aria-label": "Porcentaje de quita del tope", min: 0, step: "0.01" }}
								/>
							</Grid>
						)}
						<Grid item xs={12}>
							<InputLabel sx={{ mb: 0.5 }}>Períodos de aplicación (hasta tres)</InputLabel>
							{periodosTope.map((p, i) => (
								<Stack key={i} direction="row" spacing={1} alignItems="center" sx={{ mb: 1, maxWidth: 560 }}>
									<TextField
										type="date"
										size="small"
										fullWidth
										value={p.desde}
										onChange={(e) => cambiarPeriodoTope(i, "desde", e.target.value)}
										inputProps={{ "aria-label": `Período ${i + 1} del tope: desde` }}
									/>
									<TextField
										type="date"
										size="small"
										fullWidth
										value={p.hasta}
										onChange={(e) => cambiarPeriodoTope(i, "hasta", e.target.value)}
										inputProps={{ "aria-label": `Período ${i + 1} del tope: hasta` }}
									/>
									{i > 0 && (
										<Button
											size="small"
											color="error"
											onClick={() => cambiarTope({ topePeriodos: periodosTope.filter((_, j) => j !== i) })}
										>
											Quitar
										</Button>
									)}
								</Stack>
							))}
							{periodosTope.length < 3 && (
								<Button size="small" onClick={() => cambiarTope({ topePeriodos: [...periodosTope, { desde: "", hasta: "" }] })}>
									Agregar período
								</Button>
							)}
						</Grid>
						<Grid item xs={12} md={6}>
							<FormControlLabel
								control={
									<Checkbox
										size="small"
										checked={!!o.topeMaximoBadaro}
										onChange={(e) => cambiarTope({ topeMaximoBadaro: e.target.checked })}
									/>
								}
								label="Mover el haber máximo con la movilidad del fallo Badaro"
							/>
							{o.topeMaximoBadaro && (
								<TextField
									type="date"
									size="small"
									sx={{ ml: 3.5, maxWidth: 220 }}
									value={o.topeMaximoBadaroDesde || ""}
									onChange={(e) => cambiarTope({ topeMaximoBadaroDesde: e.target.value })}
									inputProps={{ "aria-label": "Haber máximo con Badaro desde" }}
								/>
							)}
						</Grid>
						{entrada?.zonaAustral && (
							<Grid item xs={12} md={6}>
								<FormControlLabel
									control={
										<Checkbox
											size="small"
											checked={!!o.topeZonaDesdeInicio}
											onChange={(e) => cambiarTope({ topeZonaDesdeInicio: e.target.checked })}
										/>
									}
									label="Tope de zona austral igual al tope por el coeficiente desde el inicio"
								/>
							</Grid>
						)}
					</>
				)}
			</Grid>
			<Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
				El mínimo, los refuerzos, la confiscatoriedad y el tope del haber máximo se aplican en el retroactivo, mes a mes.
			</Typography>

			{dialogoConfirmar}
			<Stack direction="row" spacing={1.5} sx={{ mt: 2 }}>
				<Button
					variant="contained"
					startIcon={<Calculator size={18} />}
					onClick={calcular}
					disabled={calculando}
					sx={{ textTransform: "none" }}
				>
					{calculando ? "Calculando…" : "Calcular el haber reajustado"}
				</Button>
			</Stack>

			{error && (
				<Alert severity="error" sx={{ mt: 2 }} onClose={() => setError(null)}>
					<AlertTitle>No se pudo calcular</AlertTitle>
					{error}
				</Alert>
			)}

			{hr && respuesta && (
				<Box sx={{ mt: 2.5 }}>
					<Table size="small" aria-label="Haber de caja y haber reajustado">
						<TableHead>
							<TableRow>
								<TableCell />
								<TableCell align="right">Haber de caja</TableCell>
								<TableCell align="right">Haber reajustado</TableCell>
								<TableCell align="right">Diferencia</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{filas.map(([nombre, a, b], i) => (
								<TableRow key={nombre} sx={i === filas.length - 1 ? { "& td": { fontWeight: 600 } } : undefined}>
									<TableCell>{nombre}</TableCell>
									<TableCell align="right">{pesos(a)}</TableCell>
									<TableCell align="right">{pesos(b)}</TableCell>
									<TableCell align="right">{pct(b || 0, a || 0)}</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
					{hr.reajuste?.pbu && !hr.reajuste.pbu.aplicada && !hr.reajuste.pbu.analisis && (
						<Alert severity="info" sx={{ mt: 1.5 }}>
							La PBU no se reajustó: con el criterio elegido la diferencia no alcanza ({pesos(hr.reajuste.pbu.reajustada)} reajustada contra{" "}
							{pesos(hr.reajuste.pbu.sinReajustar)}).
						</Alert>
					)}
					{hr.reajuste && <ConfiscatoriedadesDetalle reajuste={hr.reajuste as any} />}
					{hr.reajuste?.pbu?.analisis && <AnalisisPbuDetalle analisis={hr.reajuste.pbu.analisis} />}
					{hr.reajuste?.autonomos && <AutonomosReajustadosDetalle autonomos={hr.reajuste.autonomos} />}
					{hr.reajuste?.deudaAportes && (
						<Alert severity="info" sx={{ mt: 1.5 }}>
							Deuda de aportes por remuneraciones superiores al tope del art. 9: {pesos(hr.reajuste.deudaAportes.total)} (11 % de la
							diferencia en {hr.reajuste.deudaAportes.meses} {hr.reajuste.deudaAportes.meses === 1 ? "mes" : "meses"},{" "}
							{detalleDeuda(o, hr.reajuste.deudaAportes)}).
						</Alert>
					)}
					{(hr.avisos || []).length > 0 && (
						<Alert severity="info" sx={{ mt: 1.5 }}>
							{(hr.avisos || []).map((a, i) => (
								<Typography key={i} variant="body2">
									{a}
								</Typography>
							))}
						</Alert>
					)}
					<Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mt: 2 }}>
						{onDescargarPdf && (
							<Button
								variant="outlined"
								color="secondary"
								startIcon={<DocumentDownload size={18} />}
								sx={{ textTransform: "none" }}
								disabled={descargando}
								onClick={async () => {
									setDescargando(true);
									const nombre = (lista: { id: string; nombre: string; tribunal?: string | null }[], id: string) => {
										const f = lista.find((x) => x.id === id);
										return f ? (f.tribunal ? `${f.nombre} — ${f.tribunal}` : f.nombre) : null;
									};
									try {
										// el tiraje de la movilidad del haber reajustado va siempre en el PDF: si no se generó, se trae ahora
										let serieDelPdf = serie;
										if (!serieDelPdf?.filas?.length) {
											try {
												serieDelPdf = await serieMensualHaberReajustado(entrada, armarReajuste(oc));
												if (serieDelPdf?.filas?.length) setSerie(serieDelPdf);
											} catch (e: any) {
												setErrorSerie(
													`El PDF sale sin la movilidad mensual: ${
														e?.response?.data?.mensaje || e?.mensaje || e?.message || "no se pudo generar la serie"
													}`,
												);
												serieDelPdf = null;
											}
										}
										await onDescargarPdf(
											respuesta,
											parametrosDelReajuste(oc, {
												art97,
												topesEstado: respuesta.reajustado?.reajuste?.topesEstado,
												deudaAportes: respuesta.reajustado?.reajuste?.deudaAportes,
												tieneAutonomos,
												tieneMoratoria: hayMoratoria,
												falloRemuneraciones: nombre(catalogo?.fallosRemuneraciones || [], o.falloRemuneraciones),
												cadenaRemuneraciones: cadenaActiva
													? o.cadenaRemuneraciones
															.filter((t) => t.indice)
															.map(
																(t, i, l) =>
																	((catalogo?.indicesRemuneraciones || []).find((x) => x.value === t.indice)?.label || t.indice) +
																	(i < l.length - 1 && t.hasta ? ` hasta ${t.hasta}` : ""),
															)
													: null,
												falloMovilidad: nombre(fallosMovilidad, o.falloMovilidad),
												confiscatoriedad: nombre(catalogo?.confiscatoriedad || [], o.confiscatoriedad),
											}),
											serieDelPdf,
										);
									} finally {
										setDescargando(false);
									}
								}}
							>
								{descargando ? "Generando PDF…" : "Descargar PDF del reajustado"}
							</Button>
						)}
						<Button
							variant="outlined"
							color="secondary"
							startIcon={<Chart21 size={18} />}
							sx={{ textTransform: "none" }}
							onClick={generarSerie}
							disabled={generandoSerie}
						>
							{generandoSerie
								? "Generando la movilidad…"
								: serie
								? "Volver a generar la movilidad mensual"
								: "Generar la movilidad mensual"}
						</Button>
						<Button
							variant="outlined"
							color="secondary"
							endIcon={<ArrowRight size={18} />}
							sx={{ textTransform: "none" }}
							onClick={() => onIrAlRetroactivo(respuesta, o)}
							disabled={!!yendoAlRetroactivo}
						>
							{yendoAlRetroactivo ? "Armando la serie…" : "Llevar los dos haberes al retroactivo"}
						</Button>
					</Stack>
					{errorSerie && (
						<Alert severity="error" sx={{ mt: 2 }} onClose={() => setErrorSerie(null)}>
							{errorSerie}
						</Alert>
					)}
					{serie && serie.filas.length > 0 && (
						<Box sx={{ mt: 2.5 }}>
							<Typography variant="subtitle1" sx={{ mb: 0.5 }}>
								Movilidad mensual del haber reajustado
							</Typography>
							<Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
								El haber reajustado mes a mes, de {mesCorto(serie.desde)} a {mesCorto(serie.hasta)}: es el haber reclamado de cada mes en el
								retroactivo. Sale siempre como anexo en el PDF del reajustado.
							</Typography>
							{(serie.avisos || []).length > 0 && (
								<Alert severity="info" sx={{ mb: 1 }}>
									{serie.avisos.map((a, i) => (
										<Typography key={i} variant="body2">
											{a}
										</Typography>
									))}
								</Alert>
							)}
							<TableContainer sx={{ maxHeight: 360 }}>
								<Table size="small" stickyHeader aria-label="Movilidad mensual del haber reajustado">
									<TableHead>
										<TableRow>
											<TableCell>Mes</TableCell>
											<TableCell align="right">PBU</TableCell>
											<TableCell align="right">PC</TableCell>
											<TableCell align="right">PAP</TableCell>
											<TableCell align="right">Suplementos</TableCell>
											<TableCell align="right">Haber al pago</TableCell>
											<TableCell align="right">Neto</TableCell>
											<TableCell align="right">Aguinaldo</TableCell>
											<TableCell>Qué cambió</TableCell>
										</TableRow>
									</TableHead>
									<TableBody>
										{serie.filas.map((f) => (
											<TableRow key={f.mes}>
												<TableCell>{mesCorto(f.mes)}</TableCell>
												<TableCell align="right">{pesos(f.PBU)}</TableCell>
												<TableCell align="right">{pesos(f.PC)}</TableCell>
												<TableCell align="right">{pesos(f.PAP)}</TableCell>
												<TableCell align="right">{suplementosDe(f) ? pesos(suplementosDe(f)) : "-"}</TableCell>
												<TableCell align="right">{pesos(f.haberAlPago)}</TableCell>
												<TableCell align="right">{typeof f.haberNeto === "number" ? pesos(f.haberNeto) : "-"}</TableCell>
												<TableCell align="right">{f.aguinaldo ? pesos(f.aguinaldo) : "-"}</TableCell>
												<TableCell sx={{ color: "text.secondary", fontSize: 12, whiteSpace: "nowrap" }}>
													{(f as { cambio?: string }).cambio || ""}
												</TableCell>
											</TableRow>
										))}
									</TableBody>
								</Table>
							</TableContainer>
						</Box>
					)}
				</Box>
			)}
		</Paper>
	);
}
