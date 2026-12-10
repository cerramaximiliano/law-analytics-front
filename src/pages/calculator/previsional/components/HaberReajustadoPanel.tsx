// Haber reajustado: el haber de caja recién calculado, vuelto a calcular con los parámetros de la sentencia (índice de
// remuneraciones, PBU, topes, movilidad). Segundo eslabón de la cadena haber de caja → haber reajustado → retroactivo.
// Los valores por defecto son los de la pantalla «Datos para el Reajuste» de BlueCorp. Primera versión: jubilación
// ordinaria, sin aportes a capitalización ni servicios diferenciales.
import React, { useEffect, useState } from "react";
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
import type { FalloMovilidad } from "services/previsionalService";
import {
	armarReajuste,
	calcularHaberReajustado,
	parametrosDelReajuste,
	INDICES_PBU,
	obtenerCatalogoReajuste,
	OPCIONES_REAJUSTE_INICIALES,
	serieMensualHaberReajustado,
} from "services/haberReajustadoService";
import type { CatalogoReajuste, HaberReajustadoRespuesta, OpcionesReajuste } from "services/haberReajustadoService";

interface Props {
	/** Entrada con que se calculó el haber de caja (la que devolvió el hub). */
	entrada: HaberCajaInput;
	caja: HaberCajaResultado;
	/** Lleva el haber reajustado al retroactivo como haber reclamado. */
	onIrAlRetroactivo: (respuesta: HaberReajustadoRespuesta, opciones: OpcionesReajuste) => void;
	yendoAlRetroactivo?: boolean;
	sinAcceso?: boolean;
	onSinAcceso?: () => void;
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

export default function HaberReajustadoPanel({
	entrada,
	caja,
	onIrAlRetroactivo,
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
	const [o, setO] = useState<OpcionesReajuste>({ ...OPCIONES_REAJUSTE_INICIALES, ...(inicial?.opciones || opcionesPrevias || {}) });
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
	const generarSerie = async () => {
		if (sinAcceso) return onSinAcceso && onSinAcceso();
		setGenerandoSerie(true);
		setErrorSerie(null);
		try {
			setSerie(await serieMensualHaberReajustado(entrada, armarReajuste(o)));
		} catch (e: any) {
			if (e?.response?.status === 403 && e?.response?.data?.upgradeRequired) {
				if (onSinAcceso) onSinAcceso();
			} else setErrorSerie(e?.response?.data?.mensaje || e?.mensaje || e?.message || "No se pudo generar la movilidad mensual");
			setSerie(null);
		} finally {
			setGenerandoSerie(false);
		}
	};
	// «Actis Caporale» (BlueCorp): si el tope no se quita, que corra solo cuando la quita no supera el 15 %
	const actis = (campo: "actisArt9" | "actisArt14" | "actisArt26") => (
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
		setCalculando(true);
		setError(null);
		setSerie(null);
		setErrorSerie(null);
		try {
			const r = await calcularHaberReajustado(entrada, armarReajuste(o));
			if (!r?.reajustado) throw new Error("El servidor no devolvió el haber reajustado");
			setRespuesta(r);
		} catch (e: any) {
			if (e?.response?.status === 403 && e?.response?.data?.upgradeRequired) {
				if (onSinAcceso) onSinAcceso();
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
	const nombreFallo = (f: { nombre: string; tribunal: string | null }) => (f.tribunal ? `${f.nombre} — ${f.tribunal}` : f.nombre);
	const hr = respuesta?.reajustado;
	const filas: [string, number | undefined, number | undefined][] = hr
		? [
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
					{tieneAutonomos && (
						<Box sx={{ mt: 1 }}>
							{casilla(
								"volonte",
								"Aportes autónomos anteriores a 7/1994 por Volonté",
								"Toma los períodos de autónomos del haber de caja; los posteriores se actualizan como rentas.",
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
									<MenuItem value="ultimos180">Los últimos 180 meses</MenuItem>
									<MenuItem value="necesarios">Los años necesarios (Makler)</MenuItem>
								</TextField>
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
				{o.pbu !== "no" && (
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
					{!o.sinTopeArt9 && actis("actisArt9")}
					{casilla("sinTopeArt14", "Tope de la remuneración actualizada (art. 14 Res. SSS 6/09)")}
					{!o.sinTopeArt14 && actis("actisArt14")}
					{casilla("sinTopeArt24", "Tope de 35 años de la PC (art. 24)")}
					{casilla("sinTopeArt26", "Tope de la PC máxima (art. 26)")}
					{!o.sinTopeArt26 && actis("actisArt26")}
				</Grid>
				<Grid item xs={12} md={6}>
					<Typography variant="subtitle2" sx={{ mb: 0.5 }}>
						Otras decisiones
					</Typography>
					{casilla("todasLasRemuneraciones", "Promedio con todas las remuneraciones, no las últimas 120")}
					{casilla("pap15", "PAP al 1,5 % desde el inicio (adquisición anterior a 7/2007)")}
					{casilla("betancur", "Fallo Betancur: el haber no baja del 70 % del promedio")}
					{casilla("ampoFechaCaja", "AMPO a la misma fecha que el haber de caja")}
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
							value={o.pensionFecha || ""}
							onChange={(e) => cambiar({ pensionFecha: e.target.value })}
							inputProps={{ "aria-label": "Fecha de fallecimiento" }}
						/>
						<TextField
							select
							size="small"
							sx={{ minWidth: 96 }}
							value={o.pensionPct || 70}
							onChange={(e) => cambiar({ pensionPct: Number(e.target.value) })}
							inputProps={{ "aria-label": "Porcentaje de la pensión" }}
						>
							<MenuItem value={70}>70 %</MenuItem>
							<MenuItem value={75}>75 %</MenuItem>
							<MenuItem value={50}>50 %</MenuItem>
						</TextField>
					</Stack>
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
			</Grid>
			<Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
				El mínimo, los refuerzos y la confiscatoriedad se aplican en el retroactivo, mes a mes.
			</Typography>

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
					{hr.reajuste?.pbu && !hr.reajuste.pbu.aplicada && (
						<Alert severity="info" sx={{ mt: 1.5 }}>
							La PBU no se reajustó: con el criterio elegido la diferencia no alcanza ({pesos(hr.reajuste.pbu.reajustada)} reajustada contra{" "}
							{pesos(hr.reajuste.pbu.sinReajustar)}).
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
										await onDescargarPdf(
											respuesta,
											parametrosDelReajuste(o, {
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
											serie,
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
								retroactivo. Sale como anexo en el PDF del reajustado.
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
