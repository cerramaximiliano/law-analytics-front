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
	TableHead,
	TableRow,
	TextField,
	Typography,
} from "@mui/material";
import { ArrowRight, Calculator, DocumentDownload } from "iconsax-react";
import type { HaberCajaInput, HaberCajaResultado } from "services/haberCajaService";
import { obtenerCatalogoMovilidad } from "services/previsionalService";
import type { FalloMovilidad } from "services/previsionalService";
import {
	armarReajuste,
	calcularHaberReajustado,
	parametrosDelReajuste,
	INDICES_PBU,
	obtenerCatalogoReajuste,
	OPCIONES_REAJUSTE_INICIALES,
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
	onDescargarPdf?: (respuesta: HaberReajustadoRespuesta, parametros: { k: string; v: string }[]) => Promise<void> | void;
	/** Reajuste guardado con el haber de caja: el panel arranca con sus opciones y su resultado, sin recalcular. */
	inicial?: ReajusteGuardado | null;
	/** Avisa el reajuste calculado que queda a la vista (o null), para guardarlo junto al haber de caja. */
	onCambio?: (reajuste: ReajusteGuardado | null) => void;
}

/** Lo que se guarda del haber reajustado dentro del haber de caja (`variables.reajuste`). */
export interface ReajusteGuardado {
	opciones: OpcionesReajuste;
	respuesta: HaberReajustadoRespuesta;
}

const pesos = (n: number | null | undefined) =>
	n === null || n === undefined || Number.isNaN(n)
		? "-"
		: new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2 }).format(n);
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
}: Props) {
	const [descargando, setDescargando] = useState(false);
	const [o, setO] = useState<OpcionesReajuste>({ ...OPCIONES_REAJUSTE_INICIALES, ...(inicial?.opciones || {}) });
	const [catalogo, setCatalogo] = useState<CatalogoReajuste | null>(null);
	const [fallosMovilidad, setFallosMovilidad] = useState<FalloMovilidad[]>([]);
	const [errorCatalogo, setErrorCatalogo] = useState(false);
	const [calculando, setCalculando] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [respuesta, setRespuesta] = useState<HaberReajustadoRespuesta | null>(inicial?.respuesta?.reajustado ? inicial.respuesta : null);

	// el reajuste a la vista se avisa hacia arriba: se guarda junto al haber de caja
	useEffect(() => {
		onCambio?.(respuesta ? { opciones: o, respuesta } : null);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [respuesta]);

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
		setCalculando(true);
		setError(null);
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
					/>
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
					</TextField>
				</Grid>
				{o.pbu !== "no" && (
					<Grid item xs={12} md={6}>
						<InputLabel sx={{ mb: 0.5 }}>Índice del módulo de la PBU</InputLabel>
						<TextField
							select
							size="small"
							fullWidth
							value={o.pbuIndice}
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
					{casilla("sinTopeArt14", "Tope de la remuneración actualizada (art. 14 Res. SSS 6/09)")}
					{casilla("sinTopeArt24", "Tope de 35 años de la PC (art. 24)")}
					{casilla("sinTopeArt26", "Tope de la PC máxima (art. 26)")}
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
												falloMovilidad: nombre(fallosMovilidad, o.falloMovilidad),
												confiscatoriedad: nombre(catalogo?.confiscatoriedad || [], o.confiscatoriedad),
											}),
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
							endIcon={<ArrowRight size={18} />}
							sx={{ textTransform: "none" }}
							onClick={() => onIrAlRetroactivo(respuesta, o)}
							disabled={!!yendoAlRetroactivo}
						>
							{yendoAlRetroactivo ? "Armando la serie…" : "Llevar los dos haberes al retroactivo"}
						</Button>
					</Stack>
				</Box>
			)}
		</Paper>
	);
}
