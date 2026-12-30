import type { OpcionesReajuste } from "services/haberReajustadoService";
import React, { ClipboardEvent, KeyboardEvent, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";

// material-ui
import {
	Accordion,
	AccordionDetails,
	AccordionSummary,
	Alert,
	AlertTitle,
	Box,
	Button,
	Checkbox,
	Chip,
	CircularProgress,
	Collapse,
	Divider,
	FormControlLabel,
	FormHelperText,
	Grid,
	IconButton,
	InputAdornment,
	MenuItem,
	Paper,
	Stack,
	Switch,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TablePagination,
	TableRow,
	TextField,
	Tooltip,
	Typography,
} from "@mui/material";

// third-party
import { Form, Formik, FormikHelpers, getIn, useFormikContext } from "formik";

// project-imports
import InputField from "components/UI/InputField";
import NumberField from "components/UI/NumberField";
import LinkCauseSelector from "sections/forms/wizard/calc-previsional/retroactivo/components/LinkCauseSelector";
import { enqueueSnackbar } from "notistack";
import useConfirmacion from "sections/addons/ConfirmarCaso";
import {
	actualizarCasoGuardado,
	calculadoraDesdeCaso,
	esSinCasos,
	fechaCorta,
	idDeCaso,
	marcarCaso,
	obtenerCasoGuardado,
	sinSaldoParaCasoNuevo,
} from "services/casosGuardadosService";
import type { CasoGuardado, CasoGuardadoDetalle } from "services/casosGuardadosService";
import {
	avisoDeCategoria,
	calcularHaberCaja,
	CatalogoHaberCaja,
	categoriasOfrecidas,
	CRITERIO_MONEDAS_POR_DEFECTO,
	CriterioMonedasViejas,
	criteriosMonedasViejas,
	esPeriodoAnteriorAlPeso,
	equiparacionDeCategoria,
	excedentesDe30,
	HaberCajaInput,
	HaberCajaRespuesta,
	leerFilasPegadas,
	monedaPorDefectoDelPeriodo,
	monedaSegunCriterio,
	primerMesEnPesos,
	normalizarPeriodo,
	obtenerCatalogoHaberCaja,
	prestacionesDelCatalogo,
	RangoSerie,
	SerieMensualHaberCaja,
	etiquetaPrestacion,
} from "services/haberCajaService";
import {
	admiteDerivada,
	aniosPBUCalculados,
	armarEntradaHaberCaja,
	CAUSA_VINCULADA,
	esAnticipada,
	sinServicios,
	admiteDiasParciales,
	admitePbuAmpoAl,
	admitePapRecalculo,
	pbuAmpoAlPorDefecto,
	diasDe,
	PORCENTAJE_PENSION_DIRECTA,
	ClaseServicio,
	FilaAutonomoForm,
	filaAutonomoVacia,
	FilaRemuneracionForm,
	filaRemuneracionVacia,
	FORM_ID,
	HaberCajaValues,
	nuevaFilaAutonomo,
	nuevaFilaRemuneracion,
	TramoServicio,
	titularDe,
	valoresIniciales,
} from "sections/forms/wizard/calc-previsional/haber-caja/formModel/haberCajaFormModel";
import crearValidationSchema from "sections/forms/wizard/calc-previsional/haber-caja/formModel/validationSchema";
import {
	formularioParaGuardar,
	calculoDesdeGuardado,
	valoresDesdeCalculadora,
} from "sections/forms/wizard/calc-previsional/haber-caja/formModel/valoresDesdeGuardado";
import HaberCajaResultado, { HaberCajaEnEdicion } from "./HaberCajaResultado";
import ImportarPrpa from "./ImportarPrpa";
import { ALCANCE_CARGA_PRPA, type CargaPrpa } from "sections/forms/wizard/calc-previsional/haber-caja/formModel/valoresDesdePrpa";
import useSubscription from "hooks/useSubscription";
import { LimitErrorModal } from "sections/auth/LimitErrorModal";
import { ADDON_PACK_PREVISIONAL, MENSAJE_PACK, esFaltaDePack } from "utils/previsionalPack";
import useCasosPrevisionales from "hooks/useCasosPrevisionales";
import { CasosPrevisionalesAviso, hayOferta } from "sections/addons/CasosPrevisionales";
import { fechaCalculo } from "utils/calculatorDate";

// assets
import { Add, ArrowDown2, ArrowUp2, Calculator, Trash } from "iconsax-react";

// Misma feature paga que el retroactivo previsional: el hub responde 403 con upgradeRequired si el plan no la tiene
const FEATURE = "calculoPrevisional";
/** Filas de la grilla de remuneraciones que se dibujan a la vez (el resto, con el paginador). */
export const FILAS_POR_PAGINA = 100;

const CLASES: { clase: ClaseServicio; etiqueta: string }[] = [
	{ clase: "n", etiqueta: "Relación de dependencia" },
	{ clase: "m", etiqueta: "Autónomos" },
	{ clase: "p", etiqueta: "Simultáneos" },
];
const TRAMOS: { tramo: TramoServicio; etiqueta: string }[] = [
	{ tramo: "antes", etiqueta: "hasta 6/1994" },
	{ tramo: "despues", etiqueta: "desde 7/1994" },
];
const UNIDADES = [
	["a", "Años"],
	["m", "Meses"],
	["d", "Días"],
] as const;

interface Props {
	/** Carpeta de `?folder=`: el cálculo arranca vinculado a ella. */
	folder?: any;
	onFolderChange?: (folderId: string | null) => void;
	/** Haber de caja guardado que se reabre para editar. */
	calculadoraEnEdicion?: any | null;
	onSalirEdicion?: () => void;
	onGuardado?: (modo: "actualizado" | "nuevo") => void;
	/** Caso guardado que se reabre (`?caso=<id>`): se muestra lo guardado, con el haber de caja cerrado. */
	casoGuardado?: CasoGuardadoDetalle | null;
	/** Avisa el caso que nació al calcular (para dejarlo en la dirección) o null al empezar uno nuevo. */
	onCaso?: (id: string | null) => void;
}

/** Mensajes de error de Formik aplanados (los de las grillas vienen anidados por fila). */
function mensajesDe(errores: unknown, salida: string[] = []): string[] {
	if (!errores) return salida;
	if (typeof errores === "string") {
		if (errores && !salida.includes(errores)) salida.push(errores);
	} else if (Array.isArray(errores)) errores.forEach((e) => mensajesDe(e, salida));
	else if (typeof errores === "object") Object.values(errores as object).forEach((e) => mensajesDe(e, salida));
	return salida;
}

// ---- filas de las grillas (memoizadas: al tipear en una fila no se vuelven a dibujar las demás) ----

/**
 * Enter en un casillero de texto de una grilla: pasa al siguiente (los desplegables y los botones se saltean) y no envía
 * el formulario. Devuelve "fin" si era el último casillero, "movido" si avanzó y null si la tecla no era para esto.
 */
export function avanzarConEnter(e: KeyboardEvent<HTMLElement>): "movido" | "fin" | null {
	if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return null;
	const actual = e.target;
	if (!(actual instanceof HTMLInputElement) || actual.type === "checkbox" || actual.type === "radio") return null;
	e.preventDefault();
	const campos = Array.from(
		e.currentTarget.querySelectorAll<HTMLInputElement>('tbody input:not([disabled]):not([type="checkbox"]):not([type="radio"])'),
	);
	const i = campos.indexOf(actual);
	if (i < 0) return null;
	if (i + 1 >= campos.length) return "fin";
	campos[i + 1].focus();
	campos[i + 1].select();
	return "movido";
}

interface FilaRemuneracionProps {
	fila: FilaRemuneracionForm;
	indice: number;
	error: any;
	catalogo: CatalogoHaberCaja | null;
	/** Muestra la columna «Días» (renglones parciales del art. 97). */
	conDias: boolean;
	onCambiar: (indice: number, campo: keyof FilaRemuneracionForm, valor: string) => void;
	onQuitar: (id: number) => void;
}

const FilaRemuneracionGrilla = memo(function FilaRemuneracionGrilla({
	fila: f,
	indice: i,
	error,
	catalogo,
	conDias,
	onCambiar,
	onQuitar,
}: FilaRemuneracionProps) {
	const periodo = normalizarPeriodo(f.periodo);
	const automatica = monedaPorDefectoDelPeriodo(catalogo, periodo);
	const elegida = f.moneda ? catalogo?.monedas.find((m) => m.clave === f.moneda) : automatica;
	const normalizar = (campo: "periodo" | "hasta") => {
		const p = normalizarPeriodo(f[campo]);
		if (p && p !== f[campo]) onCambiar(i, campo, p);
	};
	return (
		<TableRow>
			<TableCell sx={{ color: "text.secondary" }}>{i + 1}</TableCell>
			<TableCell>
				<TextField
					fullWidth
					size="small"
					placeholder="MM/AAAA"
					value={f.periodo}
					onChange={(e) => onCambiar(i, "periodo", e.target.value)}
					onBlur={() => normalizar("periodo")}
					error={!!error?.periodo || (!!f.periodo.trim() && !periodo)}
					inputProps={{ "aria-label": `Período de la fila ${i + 1}` }}
				/>
			</TableCell>
			<TableCell>
				<TextField
					fullWidth
					size="small"
					placeholder="Un mes"
					value={f.hasta}
					onChange={(e) => onCambiar(i, "hasta", e.target.value)}
					onBlur={() => normalizar("hasta")}
					error={!!error?.hasta}
					inputProps={{ "aria-label": `Hasta de la fila ${i + 1}` }}
				/>
			</TableCell>
			{conDias && (
				<TableCell>
					<TextField
						fullWidth
						size="small"
						placeholder="Mes entero"
						value={f.dias || ""}
						onChange={(e) => onCambiar(i, "dias", e.target.value)}
						error={!!error?.dias || Number.isNaN(diasDe(f.dias))}
						inputProps={{ inputMode: "numeric", maxLength: 2, "aria-label": `Días de la fila ${i + 1}` }}
					/>
				</TableCell>
			)}
			<TableCell>
				<TextField
					fullWidth
					size="small"
					placeholder="0,00"
					value={f.importe}
					onChange={(e) => onCambiar(i, "importe", e.target.value)}
					error={!!error?.importe}
					InputProps={{ startAdornment: <InputAdornment position="start">{elegida?.simbolo || "$"}</InputAdornment> }}
					inputProps={{ inputMode: "decimal", "aria-label": `Importe de la fila ${i + 1}` }}
				/>
			</TableCell>
			<TableCell>
				<TextField
					select
					fullWidth
					size="small"
					value={f.moneda}
					onChange={(e) => onCambiar(i, "moneda", e.target.value)}
					disabled={!catalogo}
					SelectProps={{ native: true }}
					inputProps={{ "aria-label": `Moneda de la fila ${i + 1}` }}
				>
					<option value="">{automatica ? `${automatica.etiqueta} (automática)` : "Automática"}</option>
					{(catalogo?.monedas || []).map((m) => (
						<option key={m.clave} value={m.clave}>
							{m.etiqueta}
						</option>
					))}
				</TextField>
			</TableCell>
			<TableCell align="right">
				<Tooltip title="Quitar fila">
					<IconButton size="small" color="error" onClick={() => onQuitar(f.id)} aria-label={`Quitar la fila ${i + 1}`}>
						<Trash size={16} />
					</IconButton>
				</Tooltip>
			</TableCell>
		</TableRow>
	);
});

interface FilaAutonomoProps {
	fila: FilaAutonomoForm;
	indice: number;
	error: any;
	catalogo: CatalogoHaberCaja | null;
	sinEquiparacion: boolean;
	onCambiar: (indice: number, campo: keyof FilaAutonomoForm, valor: string) => void;
	onMoratoria: (indice: number, valor: boolean) => void;
	onQuitar: (id: number) => void;
}

const FilaAutonomoGrilla = memo(function FilaAutonomoGrilla({
	fila: f,
	indice: i,
	error,
	catalogo,
	sinEquiparacion,
	onCambiar,
	onMoratoria,
	onQuitar,
}: FilaAutonomoProps) {
	const desde = normalizarPeriodo(f.desde);
	const hasta = normalizarPeriodo(f.hasta);
	const periodoListo = !!desde && !!hasta && hasta >= desde;
	// Las categorías que se ofrecen son las de la época del período (catálogo del hub); el resto queda en «Otras»
	const ofrecidas = periodoListo ? categoriasOfrecidas(catalogo, desde, hasta) : [];
	const otras = (catalogo?.categorias || []).filter((c) => !ofrecidas.some((o) => o.codigo === c.codigo));
	const aviso = periodoListo && f.categoria ? avisoDeCategoria(catalogo, f.categoria, desde, hasta) : null;
	const equiparada = periodoListo && f.categoria && !sinEquiparacion ? equiparacionDeCategoria(catalogo, f.categoria, desde, hasta) : null;
	const cruzaEpocas = periodoListo && !!catalogo && !ofrecidas.length;
	const ayuda =
		error?.categoria ||
		aviso ||
		(equiparada ? `Se computa ${equiparada}.` : null) ||
		(cruzaEpocas && !f.categoria ? "El período cruza épocas con categorías distintas: conviene partirlo." : null);
	const normalizar = (campo: "desde" | "hasta") => {
		const p = normalizarPeriodo(f[campo]);
		if (p && p !== f[campo]) onCambiar(i, campo, p);
	};
	return (
		<TableRow>
			<TableCell sx={{ verticalAlign: "top" }}>
				<TextField
					fullWidth
					size="small"
					placeholder="MM/AAAA"
					value={f.desde}
					onChange={(e) => onCambiar(i, "desde", e.target.value)}
					onBlur={() => normalizar("desde")}
					error={!!error?.desde}
					helperText={error?.desde}
					inputProps={{ "aria-label": `Desde del período de autónomos ${i + 1}` }}
				/>
			</TableCell>
			<TableCell sx={{ verticalAlign: "top" }}>
				<TextField
					fullWidth
					size="small"
					placeholder="MM/AAAA"
					value={f.hasta}
					onChange={(e) => onCambiar(i, "hasta", e.target.value)}
					onBlur={() => normalizar("hasta")}
					error={!!error?.hasta}
					helperText={error?.hasta}
					inputProps={{ "aria-label": `Hasta del período de autónomos ${i + 1}` }}
				/>
			</TableCell>
			<TableCell sx={{ verticalAlign: "top" }}>
				<TextField
					select
					fullWidth
					size="small"
					value={f.categoria}
					onChange={(e) => onCambiar(i, "categoria", e.target.value)}
					disabled={!catalogo}
					error={!!error?.categoria}
					helperText={ayuda}
					FormHelperTextProps={{ sx: { color: error?.categoria ? undefined : aviso ? "warning.dark" : undefined } }}
					SelectProps={{ native: true }}
					inputProps={{ "aria-label": `Categoría del período de autónomos ${i + 1}` }}
				>
					<option value="">{periodoListo ? "Elegí la categoría" : "Cargá el período"}</option>
					{ofrecidas.length > 0 && (
						<optgroup label="Categorías del período">
							{ofrecidas.map((c) => (
								<option key={c.codigo} value={c.codigo}>
									{c.etiqueta}
								</option>
							))}
						</optgroup>
					)}
					<optgroup label={ofrecidas.length ? "Otras categorías" : "Categorías"}>
						{otras.map((c) => (
							<option key={c.codigo} value={c.codigo}>
								{c.etiqueta}
							</option>
						))}
					</optgroup>
				</TextField>
			</TableCell>
			<TableCell align="center" sx={{ verticalAlign: "top" }}>
				{/* No cambia el haber de caja (entra con su categoría); el haber reajustado calcula estos aportes aparte */}
				<Tooltip title="No cambia el haber de caja. En el haber reajustado, los aportes con moratoria se calculan aparte.">
					<span>
						<Checkbox
							size="small"
							checked={!!f.moratoria}
							onChange={(e) => onMoratoria(i, e.target.checked)}
							inputProps={{ "aria-label": `Moratoria del período de autónomos ${i + 1}` }}
						/>
					</span>
				</Tooltip>
			</TableCell>
			<TableCell align="right" sx={{ verticalAlign: "top" }}>
				<Tooltip title="Quitar período">
					<IconButton size="small" color="error" onClick={() => onQuitar(f.id)} aria-label={`Quitar el período de autónomos ${i + 1}`}>
						<Trash size={16} />
					</IconButton>
				</Tooltip>
			</TableCell>
		</TableRow>
	);
});

// ---- formulario ----

interface FormularioProps {
	catalogo: CatalogoHaberCaja | null;
	errorCatalogo: boolean;
	onReintentarCatalogo: () => void;
	folder?: any;
	onFolderChange?: (folderId: string | null) => void;
	cargando: boolean;
	onLimpiar: () => void;
	/** El caso ya tiene su haber de caja calculado: los datos quedan fijos (solo se cambian el titular y la carpeta). */
	caso?: CasoGuardado | null;
	bloqueado?: boolean;
	onNuevoCaso?: () => void;
}

// En pantallas angostas el plazo baja de renglón en lugar de cortarse
const CHIP_PLAZO = { height: "auto", minHeight: 24, "& .MuiChip-label": { whiteSpace: "normal", py: 0.25 } } as const;

function Formulario({
	catalogo,
	errorCatalogo,
	onReintentarCatalogo,
	folder,
	onFolderChange,
	cargando,
	onLimpiar,
	caso,
	bloqueado,
	onNuevoCaso,
}: FormularioProps) {
	const { values, errors, submitCount, setFieldValue, setFieldError, getFieldProps } = useFormikContext<HaberCajaValues>();
	// La validación corre al calcular; al corregir una fila marcada se le quita el error para no dejarlo viejo a la vista
	const erroresRef = useRef(errors);
	erroresRef.current = errors;
	const limpiarErrorDeFila = useCallback(
		(grilla: "remuneraciones" | "autonomos", indice: number) => {
			const e = erroresRef.current[grilla];
			if (Array.isArray(e) && e[indice]) setFieldError(`${grilla}[${indice}]`, undefined);
		},
		[setFieldError],
	);
	const [avisoPegado, setAvisoPegado] = useState<string | null>(null);
	// Con el caso cerrado los datos del haber de caja se pliegan: se consultan, no se editan
	const [verDatos, setVerDatos] = useState(false);
	const resumenDatos = [
		etiquetaPrestacion(values.prestacion, catalogo),
		values.fad ? `FAD ${fechaCorta(values.fad)}` : "",
		values.cese ? `cese ${fechaCorta(values.cese)}` : "",
		values.solicitud ? `solicitud ${fechaCorta(values.solicitud)}` : "",
	]
		.filter(Boolean)
		.join(" · ");
	// las dos pensiones directas de ANSES: la del art. 97 (ingreso base, la de BlueCorp) y la del afiliado con derecho a
	// jubilación (PBU, PC y PAP, con servicios)
	const esPensionArt97 = values.prestacion === "pension";
	const esPensionPBU = values.prestacion === "pensionJubilacion";
	const esPension = esPensionArt97 || esPensionPBU;
	const esInvalidez = values.prestacion === "retiroInvalidez";
	// la pensión directa del art. 97 no pide servicios (BlueCorp tampoco); el retiro por invalidez los muestra con su nota
	const ocultaServicios = esPensionArt97;
	const anticipada = esAnticipada(values);
	const puedeDerivada = admiteDerivada(values.prestacion);
	const prestaciones = prestacionesDelCatalogo(catalogo);
	// Años de la PBU que salen de los servicios cargados (lo que calcula el motor) y sus excedentes de 30
	const aniosPBU = aniosPBUCalculados(values.servicios);
	const excedentesCalculados = aniosPBU === null ? null : excedentesDe30(aniosPBU);

	// ---- carpeta vinculada (igual que el retroactivo) ----
	const carpetaInicial =
		folder || (values.folderId ? { _id: values.folderId, folderName: values.folderName || "Carpeta vinculada", materia: "" } : null);
	const [metodo, setMetodo] = useState<"manual" | "causa">(carpetaInicial ? "causa" : "manual");
	const [carpeta, setCarpeta] = useState<any>(carpetaInicial);
	// Se compara con el valor del formulario y no con `carpeta`: si la carpeta llega por la URL al montar, `carpeta` ya
	// arranca con ella y el formulario quedaba sin folderId (se veía elegida pero se guardaba sin carpeta).
	useEffect(() => {
		if (folder && (folder._id !== carpeta?._id || folder._id !== values.folderId)) {
			setCarpeta(folder);
			setMetodo("causa");
			setFieldValue("reclamante", `${CAUSA_VINCULADA}${folder._id}`, false);
			setFieldValue("folderId", folder._id, false);
			setFieldValue("folderName", folder.folderName || "", false);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [folder?._id]);
	const cambiarMetodo = (m: "manual" | "causa", datosCarpeta: any, meta?: { folderId: string; folderName: string }) => {
		setMetodo(m);
		setCarpeta(datosCarpeta);
		if (m === "causa" && datosCarpeta) {
			setFieldValue("reclamante", `${CAUSA_VINCULADA}${datosCarpeta._id}`);
			if (meta) {
				setFieldValue("folderId", meta.folderId);
				setFieldValue("folderName", meta.folderName);
			}
			if (onFolderChange && meta?.folderId) onFolderChange(meta.folderId);
		} else {
			setFieldValue("reclamante", "");
			setFieldValue("folderId", "");
			setFieldValue("folderName", "");
			if (onFolderChange) onFolderChange(null);
		}
	};

	// ---- grilla de remuneraciones ----
	const remuneraciones = values.remuneraciones;
	// La grilla se muestra de a tramos: con cientos de filas (el tope son 1.500) dibujarlas todas juntas traba la pantalla
	const [pagina, setPagina] = useState(0);
	const paginas = Math.max(1, Math.ceil(remuneraciones.length / FILAS_POR_PAGINA));
	const paginaVisible = Math.min(pagina, paginas - 1);
	const desdeFila = paginaVisible * FILAS_POR_PAGINA;
	// al calcular con errores en la grilla se va al tramo de la primera fila marcada (una vez por intento: los errores
	// llegan después de que Formik cuenta el envío)
	const envioAtendido = useRef(0);
	useEffect(() => {
		if (!submitCount || envioAtendido.current === submitCount || !Array.isArray(errors.remuneraciones)) return;
		const primera = errors.remuneraciones.findIndex((e) => !!e);
		if (primera < 0) return;
		envioAtendido.current = submitCount;
		setPagina(Math.floor(primera / FILAS_POR_PAGINA));
	}, [submitCount, errors.remuneraciones]);
	const cargadas = useMemo(() => remuneraciones.filter((f) => !filaRemuneracionVacia(f)).length, [remuneraciones]);
	const cambiarRemuneracion = useCallback(
		(indice: number, campo: keyof FilaRemuneracionForm, valor: string) => {
			setFieldValue(`remuneraciones[${indice}].${campo}`, valor, false);
			limpiarErrorDeFila("remuneraciones", indice);
		},
		[setFieldValue, limpiarErrorDeFila],
	);
	const quitarRemuneracion = useCallback(
		(id: number) =>
			setFieldValue(
				"remuneraciones",
				values.remuneraciones.length > 1 ? values.remuneraciones.filter((f) => f.id !== id) : [nuevaFilaRemuneracion()],
				false,
			),
		[setFieldValue, values.remuneraciones],
	);
	// Enter pasa al casillero siguiente de la grilla (como Tab, pero salteando la moneda y el botón de quitar). En el
	// último casillero sigue en el tramo siguiente o agrega una fila. También evita que Enter dispare el cálculo.
	const grillaRemuneraciones = useRef<HTMLDivElement | null>(null);
	const focoPendiente = useRef<number | null>(null);
	useEffect(() => {
		const fila = focoPendiente.current;
		if (fila === null) return;
		const campo = grillaRemuneraciones.current?.querySelector<HTMLInputElement>(`input[aria-label="Período de la fila ${fila + 1}"]`);
		if (!campo) return;
		focoPendiente.current = null;
		campo.focus();
		campo.select();
	}, [remuneraciones.length, paginaVisible]);
	const enterEnRemuneraciones = (e: KeyboardEvent<HTMLDivElement>) => {
		const siguiente = avanzarConEnter(e);
		if (siguiente !== "fin") return;
		// soltar el foco antes de redibujar: así el período tipeado se normaliza
		(e.target as HTMLElement).blur();
		const proxima = desdeFila + FILAS_POR_PAGINA;
		if (proxima < remuneraciones.length) {
			focoPendiente.current = proxima;
			setPagina(paginaVisible + 1);
			return;
		}
		focoPendiente.current = remuneraciones.length;
		setFieldValue("remuneraciones", [...remuneraciones, nuevaFilaRemuneracion()], false);
		setPagina(Math.floor(remuneraciones.length / FILAS_POR_PAGINA));
	};

	// Pegado desde una planilla: si el texto trae varias celdas (tabulaciones o saltos de línea) se convierte en filas;
	// si es un valor suelto se deja que el campo lo pegue como siempre.
	const pegar = (e: ClipboardEvent<HTMLDivElement>) => {
		const texto = e.clipboardData.getData("text/plain");
		if (!/[\t\n]/.test(texto.trim())) return;
		e.preventDefault();
		const { filas: pegadas, descartadas } = leerFilasPegadas(texto);
		if (!pegadas.length) {
			setAvisoPegado("No se pudo leer ninguna fila de lo pegado. Se esperan dos columnas: período (MM/AAAA o AAAA-MM) e importe.");
			return;
		}
		setFieldValue(
			"remuneraciones",
			[
				...remuneraciones.filter((f) => !filaRemuneracionVacia(f)),
				...pegadas.map((f) =>
					nuevaFilaRemuneracion(
						f.periodo,
						f.importe,
						"",
						monedaSegunCriterio(values.monedasViejas || CRITERIO_MONEDAS_POR_DEFECTO, f.periodo, catalogo),
					),
				),
			],
			false,
		);
		// los errores que quedaron marcados eran de las filas de antes de pegar
		setFieldError("remuneraciones", undefined);
		setPagina(0);
		setAvisoPegado(
			`Se pegaron ${pegadas.length} ${pegadas.length === 1 ? "fila" : "filas"}` +
				(descartadas
					? ` (${descartadas} ${descartadas === 1 ? "línea descartada" : "líneas descartadas"} por no tener período e importe).`
					: ".") +
				" La moneda de cada una se asigna según el período, como lo hace BlueCorp; si la constancia trae los importes viejos ya convertidos a pesos, indicalo abajo.",
		);
	};

	// Importes anteriores al peso: la moneda automática es la convención de BlueCorp (la tabla la publica el catálogo); la
	// constancia de ANSES los trae ya convertidos a pesos. El control cambia la moneda de todas esas filas de una vez.
	const filasViejas = useMemo(
		() =>
			remuneraciones.filter((f) => {
				const p = normalizarPeriodo(f.periodo);
				return esPeriodoAnteriorAlPeso(catalogo, p);
			}).length,
		[remuneraciones, catalogo],
	);
	// año desde el que la moneda es el peso: sale del catálogo
	const anioDelPeso = (primerMesEnPesos(catalogo) || "").slice(0, 4);
	const cambiarMonedasViejas = (criterio: CriterioMonedasViejas) => {
		setFieldValue("monedasViejas", criterio, false);
		setFieldValue(
			"remuneraciones",
			remuneraciones.map((f) => {
				const p = normalizarPeriodo(f.periodo);
				return p && esPeriodoAnteriorAlPeso(catalogo, p) ? { ...f, moneda: monedaSegunCriterio(criterio, p, catalogo) } : f;
			}),
			false,
		);
	};

	// ---- grilla de autónomos ----
	const autonomos = values.autonomos;

	// Constancia de ANSES leída: se vuelca lo leído y queda a la vista qué mirar contra el papel
	const [avisoPrpa, setAvisoPrpa] = useState<string | null>(null);
	const cargarPrpa = (carga: CargaPrpa) => {
		Object.entries(carga.valores).forEach(([campo, valor]) => setFieldValue(campo, valor, false));
		setPagina(0);
		setAvisoPegado(null);
		const partes = [
			carga.alcance === "remuneraciones"
				? "Se cargaron las remuneraciones leídas de la constancia. Las fechas, los tiempos de servicio, los aportes autónomos y la prestación se completan a mano."
				: "Se cargó lo leído de la constancia. Revisá la prestación y las opciones de cálculo antes de calcular.",
		];
		if (carga.filasARevisar.length)
			partes.push(
				`Filas a mirar contra el papel: ${carga.filasARevisar.slice(0, 30).join(", ")}${carga.filasARevisar.length > 30 ? "…" : ""}.`,
			);
		if (carga.mesesSinLeer.length)
			partes.push(
				`Meses del promedio sin leer: ${carga.mesesSinLeer.slice(0, 30).join(", ")}${carga.mesesSinLeer.length > 30 ? "…" : ""}.`,
			);
		if (carga.aCompletar.length) partes.push(`Falta completar a mano: ${carga.aCompletar.join("; ")}.`);
		setAvisoPrpa(partes.join(" "));
	};
	const cambiarAutonomo = useCallback(
		(indice: number, campo: keyof FilaAutonomoForm, valor: string) => {
			setFieldValue(`autonomos[${indice}].${campo}`, valor, false);
			limpiarErrorDeFila("autonomos", indice);
		},
		[setFieldValue, limpiarErrorDeFila],
	);
	const marcarMoratoria = useCallback(
		(indice: number, valor: boolean) => setFieldValue(`autonomos[${indice}].moratoria`, valor, false),
		[setFieldValue],
	);
	const quitarAutonomo = useCallback(
		(id: number) =>
			setFieldValue(
				"autonomos",
				values.autonomos.filter((f) => f.id !== id),
				false,
			),
		[setFieldValue, values.autonomos],
	);

	const errorRemuneraciones = typeof errors.remuneraciones === "string" ? errors.remuneraciones : null;
	// renglones parciales: solo en el retiro por invalidez y la pensión directa del art. 97 (ventana de fecha a fecha)
	const conDias = admiteDiasParciales(values.prestacion);
	const errorDias = Array.isArray(errors.remuneraciones)
		? (errors.remuneraciones as any[]).find((e) => e && typeof e === "object" && e.dias)?.dias || null
		: null;
	const errorAutonomos = typeof errors.autonomos === "string" ? errors.autonomos : null;
	const errorServicios = errors.servicios ? mensajesDe(errors.servicios)[0] : null;
	const mensajes = submitCount > 0 ? mensajesDe(errors) : [];
	const hayAutonomos = autonomos.some((f) => !filaAutonomoVacia(f));

	const fecha = (name: keyof HaberCajaValues & string, label: string, ayuda?: string, extra?: object) => (
		<Grid item xs={12} sm={6} md={4} lg={2.4}>
			<InputField
				fullWidth
				type="date"
				name={name}
				label={label}
				InputLabelProps={{ shrink: true }}
				{...(ayuda ? { helperText: getIn(errors, name) || ayuda } : {})}
				{...extra}
			/>
		</Grid>
	);
	const casilla = (name: keyof HaberCajaValues & string, label: string, extra?: object) => (
		<FormControlLabel
			control={<Checkbox checked={!!values[name]} onChange={(e) => setFieldValue(name, e.target.checked)} />}
			label={label}
			{...extra}
		/>
	);

	return (
		<Stack spacing={3}>
			{bloqueado && (
				<Paper
					variant="outlined"
					data-testid="hc-cerrado"
					sx={{ p: 2, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5, bgcolor: "action.hover" }}
				>
					<Box sx={{ flex: "1 1 320px", minWidth: 0 }}>
						<Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 0.5 }}>
							<Typography variant="subtitle1">Caso guardado</Typography>
							{caso?.gratisHasta &&
								(caso.vigente ? (
									<Chip
										size="small"
										color="success"
										variant="outlined"
										label={`Variantes sin costo hasta el ${fechaCorta(caso.gratisHasta)}`}
										sx={CHIP_PLAZO}
									/>
								) : (
									<Chip
										size="small"
										variant="outlined"
										label={`El plazo sin costo terminó el ${fechaCorta(caso.gratisHasta)}`}
										sx={CHIP_PLAZO}
									/>
								))}
						</Stack>
						<Typography variant="body2" color="text.secondary">
							El haber de caja queda fijo. Podés cambiar el titular y la carpeta, y calcular el haber reajustado y el retroactivo. Para
							corregir un dato del haber de caja, iniciá un caso nuevo.
						</Typography>
					</Box>
					<Button variant="outlined" onClick={onNuevoCaso} sx={{ textTransform: "none", flexShrink: 0 }} data-testid="hc-nuevo-caso">
						Nuevo caso
					</Button>
				</Paper>
			)}
			{/* Titular y carpeta */}
			<Box>
				<Typography variant="h5" sx={{ mb: 2 }}>
					Titular
				</Typography>
				<LinkCauseSelector
					requiereField="reclamante"
					requeridoField="folderId"
					onMethodChange={cambiarMetodo}
					initialFolder={carpetaInicial}
				/>
				<Box sx={{ mt: 2 }}>
					{metodo === "causa" && carpeta ? (
						<Paper variant="outlined" sx={{ p: 1.5, borderColor: "primary.main" }}>
							<Typography variant="body1" fontWeight={500}>
								{carpeta.folderName}
							</Typography>
						</Paper>
					) : (
						<Grid container spacing={2}>
							<Grid item xs={12} md={6}>
								<InputField fullWidth name="reclamante" label="Titular" placeholder="Apellido y nombre o nombre del caso" />
							</Grid>
						</Grid>
					)}
				</Box>
			</Box>

			<Divider />

			{bloqueado && (
				<Stack
					direction={{ xs: "column", sm: "row" }}
					alignItems={{ xs: "flex-start", sm: "center" }}
					spacing={{ xs: 0.5, sm: 1.5 }}
					data-testid="hc-resumen"
				>
					<Box sx={{ flex: 1, minWidth: 0 }}>
						<Typography variant="h5">Datos del haber de caja</Typography>
						<Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
							{resumenDatos}
						</Typography>
					</Box>
					<Button
						size="small"
						color="secondary"
						onClick={() => setVerDatos((v) => !v)}
						endIcon={verDatos ? <ArrowUp2 size={14} /> : <ArrowDown2 size={14} />}
						sx={{ textTransform: "none", flexShrink: 0 }}
						aria-expanded={verDatos}
						data-testid="hc-ver-datos"
					>
						{verDatos ? "Ocultar datos" : "Ver datos"}
					</Button>
				</Stack>
			)}
			<Collapse in={!bloqueado || verDatos} timeout={bloqueado ? "auto" : 0} sx={bloqueado && !verDatos ? { "&&": { mt: 0 } } : undefined}>
				<Box
					component="fieldset"
					data-testid="hc-datos"
					disabled={!!bloqueado}
					{...(bloqueado ? ({ inert: "" } as any) : {})}
					sx={{ border: 0, p: 0, m: 0, minWidth: 0, ...(bloqueado ? { pointerEvents: "none", opacity: 0.6 } : {}) }}
				>
					<Stack spacing={3}>
						{/* Prestación y fechas */}
						<Box>
							<Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" sx={{ mb: 2, gap: 1 }}>
								<Typography variant="h5">Prestación y fechas</Typography>
								{!bloqueado && (
									<ImportarPrpa
										onCargar={cargarPrpa}
										hayDatos={cargadas > 0 || (ALCANCE_CARGA_PRPA === "todo" && (autonomos.length > 0 || !!values.fad))}
									/>
								)}
							</Stack>
							{avisoPrpa && (
								<Alert severity="info" onClose={() => setAvisoPrpa(null)} sx={{ mb: 2 }} data-testid="hc-aviso-prpa">
									{avisoPrpa}
								</Alert>
							)}
							<Grid container spacing={2}>
								<Grid item xs={12} sm={6} md={4}>
									<TextField
										select
										fullWidth
										label="Prestación"
										{...getFieldProps("prestacion")}
										onChange={(e) => {
											setFieldValue("prestacion", e.target.value);
											// la casilla de los guardados anteriores deja de mandar: la anticipada es una prestación del selector
											setFieldValue("anticipada", false, false);
										}}
										value={anticipada ? "anticipada" : values.prestacion}
									>
										{prestaciones.map((p) => (
											<MenuItem key={p.clave} value={p.clave} disabled={!p.habilitada}>
												{p.etiqueta}
												{!p.habilitada && p.leyenda ? ` — ${p.leyenda}` : ""}
											</MenuItem>
										))}
									</TextField>
								</Grid>
								{esPension && (
									<Grid item xs={12} sm={6} md={3}>
										<NumberField
											fullWidth
											name="porcentajePension"
											label="Porcentaje de la pensión"
											decimalScale={2}
											placeholder={String(PORCENTAJE_PENSION_DIRECTA)}
											helperText={`Sobre ${
												esPensionPBU ? "el haber del causante (PBU, PC y PAP)" : "la prestación de referencia del causante"
											}. Vacío: ${PORCENTAJE_PENSION_DIRECTA} %.`}
											InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
										/>
									</Grid>
								)}
								{(esInvalidez || esPensionArt97) && (
									<Grid item xs={12} sm={6} md={4}>
										<TextField
											select
											fullWidth
											label={esPension ? "¿Era afiliado regular o irregular?" : "Aportante"}
											helperText="Prestación de referencia sobre el ingreso base (Ley 24.241 art. 97)"
											{...getFieldProps("tipoAfiliado")}
										>
											<MenuItem value="regular">
												{esPension
													? "Regular: aportó al menos 30 de los últimos 36 meses o cumple los requisitos de la PBU (70 %)"
													: "Regular (70 %)"}
											</MenuItem>
											<MenuItem value="irregular">
												{esPension ? "Irregular: aportó al menos 18 de los últimos 36 meses (50 %)" : "Irregular con derecho (50 %)"}
											</MenuItem>
											{esPension && (
												<MenuItem value="noRegular" disabled>
													No regular: aportó menos de 18 de los últimos 36 meses — todavía no se calcula
												</MenuItem>
											)}
										</TextField>
									</Grid>
								)}
								{anticipada && (
									<Grid item xs={12} sm={6} md={3}>
										<NumberField
											fullWidth
											name="anticipadaPorcentaje"
											label="Porcentaje de la anticipada"
											decimalScale={2}
											helperText="Vacío: 50 % (Ley 25.994) u 80 % (Dec. 674/21) según la fecha."
											InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
										/>
									</Grid>
								)}
								{anticipada && (
									<Grid item xs={12} sm={6} md={3}>
										<TextField
											fullWidth
											label="Cumple la edad en"
											placeholder="MM/AAAA"
											helperText="65 años los varones, 60 las mujeres: desde ese mes el haber se paga entero"
											{...getFieldProps("anticipadaConversion")}
										/>
									</Grid>
								)}
								<Grid item xs={12} sm={6} md={3}>
									<TextField
										select
										fullWidth
										label="Criterio de cálculo"
										helperText="Convenciones de redondeo y de topes"
										{...getFieldProps("programa")}
									>
										<MenuItem value="ansesPrpa">ANSES (primeros pagos)</MenuItem>
										<MenuItem value="bluecorp">BlueCorp</MenuItem>
									</TextField>
								</Grid>
							</Grid>
							{esPension && (
								<>
									{/* Datos del causante y de los derechohabientes, como los pide BlueCorp. El nacimiento y el sexo no intervienen en
						    el cálculo (deshabilitados); las cantidades de derechohabientes arman la tabla del reparto del art. 98 */}
									<Grid container spacing={2} sx={{ mt: 0 }}>
										<Grid item xs={12} sm={6} md={3}>
											<InputField
												fullWidth
												disabled
												type="date"
												name="causanteNacimiento"
												label="Nacimiento del causante"
												InputLabelProps={{ shrink: true }}
											/>
										</Grid>
										<Grid item xs={12} sm={6} md={2}>
											<TextField select fullWidth disabled label="Sexo del causante" {...getFieldProps("causanteSexo")}>
												<MenuItem value="">-</MenuItem>
												<MenuItem value="F">Femenino</MenuItem>
												<MenuItem value="M">Masculino</MenuItem>
											</TextField>
										</Grid>
										<Grid item xs={12} sm={6} md={3}>
											<InputField
												fullWidth
												name="conyuges"
												label="Cónyuges o convivientes con derecho"
												inputProps={{ inputMode: "numeric" }}
											/>
										</Grid>
										<Grid item xs={12} sm={6} md={2}>
											<InputField fullWidth name="hijosMenores" label="Hijos menores de 18" inputProps={{ inputMode: "numeric" }} />
										</Grid>
										<Grid item xs={12} sm={6} md={2}>
											<InputField fullWidth name="hijosIncapacitados" label="Hijos incapacitados" inputProps={{ inputMode: "numeric" }} />
										</Grid>
										{Number(values.hijosMenores) > 0 && (
											<Grid item xs={12} sm={6} md={5}>
												<InputField
													fullWidth
													name="hijosHasta"
													label="Hijos menores: último mes con derecho (opcional)"
													placeholder="MM/AAAA; varios separados por coma"
													InputLabelProps={{ shrink: true }}
												/>
											</Grid>
										)}
									</Grid>
									<Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
										Sin derechohabientes cargados, el haber de la pensión es el porcentaje de la pensión (70 %) sobre{" "}
										{esPensionPBU ? "el haber que le correspondía al causante" : "la prestación de referencia del causante"}. Si cargás
										cónyuges o hijos, el resultado muestra el haber de cada parte y el total (Ley 24.241 art. 98: cónyuge o conviviente 50 %
										con hijos y 70 % sin hijos; cada hijo 20 %), y la serie mensual y el retroactivo se hacen por parte, porque ANSES
										liquida un beneficio por derechohabiente. El haber mínimo y el máximo se aplican una sola vez sobre la pensión entera
										(la suma de las partes con derecho en cada mes) y el resultado se reparte en proporción a los porcentajes. Si un hijo
										menor pierde el derecho, cargá su último mes con derecho: desde el mes siguiente los porcentajes se recalculan con los
										que quedan. El nacimiento y el sexo del causante no intervienen en el cálculo.
										{esPensionPBU
											? " Esta pensión es la del afiliado que reunía los requisitos de la jubilación: usa los años de servicios."
											: " La pensión directa del art. 97 no usa los años de servicios."}
									</Typography>
								</>
							)}
							{/* «¿Es pensión derivada?» de BlueCorp: la pensión es el porcentaje del haber del causante desde su fallecimiento */}
							<Grid container spacing={2} sx={{ mt: 0 }} alignItems="flex-start">
								<Grid item xs={12} sm={6} md={4}>
									<Tooltip
										title={
											puedeDerivada
												? ""
												: "Se pregunta sobre la prestación del causante (jubilación, edad avanzada o anticipada), no sobre la pensión directa ni el retiro por invalidez"
										}
									>
										<span>{casilla("pensionDerivada", "¿Es pensión derivada?", { disabled: !puedeDerivada })}</span>
									</Tooltip>
								</Grid>
								{values.pensionDerivada && puedeDerivada && (
									<>
										<Grid item xs={12} sm={6} md={4}>
											<NumberField
												fullWidth
												name="pensionDerivadaPorcentaje"
												label="Porcentaje de la pensión derivada"
												decimalScale={2}
												helperText="Sobre el haber del causante (p. ej. 70)"
												InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
											/>
										</Grid>
										<Grid item xs={12} sm={6} md={4}>
											<InputField
												fullWidth
												type="date"
												name="pensionDerivadaFallecimiento"
												label="Fallecimiento del causante"
												InputLabelProps={{ shrink: true }}
											/>
										</Grid>
									</>
								)}
							</Grid>
							<Grid container spacing={2} sx={{ mt: 0 }}>
								{fecha(
									"fad",
									esPension
										? "Fecha de fallecimiento (FAD)"
										: esInvalidez
										? "Fecha de la invalidez (FAD)"
										: "Adquisición del derecho (FAD)",
								)}
								{fecha(
									"cese",
									"Cese",
									esPensionArt97 ? "Opcional en la pensión directa" : esInvalidez ? "Opcional en el retiro por invalidez" : undefined,
								)}
								{fecha("solicitud", "Solicitud")}
								{fecha("alta", "Alta")}
								{fecha("acuerdo", "Acuerdo", "Opcional: suma PBU, PC y PAP a ese mes")}
								{/* Primer mes parcial de la movilidad mensual y días del primer aguinaldo */}
								{fecha(
									"inicioPago",
									"Inicial de pago",
									"Opcional: si falta, la adquisición o la solicitud, la posterior. El primer mes de la movilidad sale proporcional a los días",
								)}
							</Grid>
						</Box>

						<Divider />

						{/* Servicios */}
						{!ocultaServicios && (
							<Box>
								<Typography variant="h5" sx={{ mb: 0.5 }}>
									Servicios
								</Typography>
								<Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
									Años, meses y días de la constancia, antes y después de 7/1994 (PC y PAP), por clase de servicio.
									{esInvalidez ? " El retiro por invalidez sale del ingreso base: no usa los años de servicios." : ""}
								</Typography>
								<TableContainer component={Paper} variant="outlined" sx={{ borderColor: errorServicios ? "error.main" : undefined }}>
									<Table size="small">
										<TableHead>
											<TableRow>
												<TableCell />
												{TRAMOS.map((t) => (
													<TableCell key={t.tramo} align="center">
														{t.tramo === "antes" ? "Hasta el 6/1994 (PC)" : "Desde el 7/1994 (PAP)"}
													</TableCell>
												))}
											</TableRow>
										</TableHead>
										<TableBody>
											{CLASES.map((c) => (
												<TableRow key={c.clase}>
													<TableCell sx={{ whiteSpace: "nowrap" }}>{c.etiqueta}</TableCell>
													{TRAMOS.map((t) => (
														<TableCell key={t.tramo}>
															<Stack direction="row" spacing={1}>
																{UNIDADES.map(([u, etiqueta]) => {
																	const name = `servicios.${c.clase}.${t.tramo}.${u}`;
																	return (
																		<TextField
																			key={u}
																			fullWidth
																			size="small"
																			placeholder={etiqueta}
																			value={getIn(values, name) || ""}
																			onChange={(e) => setFieldValue(name, e.target.value.replace(/\D/g, ""), false)}
																			error={!!getIn(errors, `servicios.${c.clase}.${t.tramo}`)}
																			inputProps={{
																				inputMode: "numeric",
																				maxLength: 2,
																				"aria-label": `${etiqueta} de ${c.etiqueta.toLowerCase()} ${t.etiqueta}`,
																			}}
																		/>
																	);
																})}
															</Stack>
														</TableCell>
													))}
												</TableRow>
											))}
										</TableBody>
									</Table>
								</TableContainer>
								{errorServicios && <FormHelperText error>{errorServicios}</FormHelperText>}
								{!esInvalidez && (
									<Grid container spacing={2} sx={{ mt: 0.5 }}>
										<Grid item xs={12} sm={6} md={4}>
											<TextField
												fullWidth
												label="Servicios excedentes (años)"
												placeholder={excedentesCalculados === null ? "Según los servicios" : String(excedentesCalculados)}
												value={values.excedentesPBU}
												onChange={(e) => setFieldValue("excedentesPBU", e.target.value.replace(/\D/g, "").slice(0, 2), false)}
												error={!!errors.excedentesPBU}
												InputLabelProps={{ shrink: true }}
												inputProps={{ inputMode: "numeric", "aria-label": "Servicios excedentes de 30 años" }}
												helperText={
													(errors.excedentesPBU as string) ||
													(values.excedentesPBU !== ""
														? `Corregido a mano: ${values.excedentesPBU} sobre 30${
																excedentesCalculados !== null ? ` (de los servicios salen ${excedentesCalculados})` : ""
														  }. Vacío vuelve al cálculo automático.`
														: excedentesCalculados === null
														? "Años de aportes excedentes de 30. Salen de los servicios cargados."
														: `De los servicios cargados salen ${aniosPBU} años: ${excedentesCalculados} excedentes de 30. Podés corregirlos.`)
												}
											/>
										</Grid>
										<Grid item xs={12} sm={6} md={8} sx={{ display: "flex", alignItems: "center" }}>
											<Typography variant="caption" color="text.secondary">
												Cantidad de años de aportes excedentes de 30 (más de 6 meses se computan como 1 año). Bonifican la PBU con 1 % por
												año, hasta 15 (Ley 24.241 art. 20), en los beneficios con FAD anterior a 3/2009; desde esa fecha la PBU es la de la
												tabla.
											</Typography>
										</Grid>
									</Grid>
								)}
							</Box>
						)}

						{!ocultaServicios && <Divider />}

						{/* Remuneraciones */}
						<Box>
							<Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" sx={{ mb: 1, gap: 1 }}>
								<Typography variant="h5">Remuneraciones</Typography>
								<Stack direction="row" spacing={1}>
									<Button
										size="small"
										color="secondary"
										onClick={() => {
											setFieldValue("remuneraciones", [nuevaFilaRemuneracion()], false);
											setAvisoPegado(null);
										}}
										disabled={!cargadas}
									>
										Vaciar
									</Button>
									<Button
										size="small"
										variant="outlined"
										startIcon={<Add size={16} />}
										onClick={() => {
											setFieldValue("remuneraciones", [...remuneraciones, nuevaFilaRemuneracion()], false);
											// la fila nueva queda al final: se muestra su tramo
											setPagina(Math.floor(remuneraciones.length / FILAS_POR_PAGINA));
										}}
									>
										Agregar fila
									</Button>
								</Stack>
							</Stack>
							<Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
								Una fila por mes; para un renglón de varios meses cargá también el «hasta» y el importe total. Varias filas del mismo mes
								son empleadores distintos. La moneda se asigna sola según el período, como lo hace BlueCorp, y se puede corregir. Podés
								copiar dos columnas de una planilla (período e importe) y pegarlas sobre la grilla. El período se puede escribir sin la
								barra (102025) y con Enter se pasa al casillero siguiente; en el último se agrega una fila.
								{conDias &&
									" Si un mes tiene aportes solo por una parte (el del alta o el de la baja), cargá en «Días» cuántos fueron, de 1 a 30: la ventana de 60 meses del ingreso base se cuenta de fecha a fecha y ese mes vale sus días sobre 30; el importe va entero, sin prorratear. Vacío, el mes cuenta entero. Las filas pegadas entran sin días: completalos después en la grilla."}
							</Typography>
							{avisoPegado && (
								<Alert severity="info" onClose={() => setAvisoPegado(null)} sx={{ mb: 1.5 }}>
									{avisoPegado}
								</Alert>
							)}
							{filasViejas > 0 && (
								<Alert severity="warning" sx={{ mb: 1.5 }}>
									<AlertTitle>
										Hay {filasViejas} {filasViejas === 1 ? "remuneración anterior" : "remuneraciones anteriores"} a {anioDelPeso}: revisá en
										qué moneda {filasViejas === 1 ? "está" : "están"}
									</AlertTitle>
									Sin indicarlo, se toman como los carga BlueCorp. La constancia de ANSES suele traer esos importes ya convertidos a pesos:
									si es tu caso, cambialo acá. Con la moneda equivocada el promedio cambia mucho (pasar de una moneda a otra es correr la
									coma).
									<TextField
										select
										fullWidth
										size="small"
										sx={{ mt: 1.5, maxWidth: 520, display: "flex" }}
										label={`Los importes anteriores a ${anioDelPeso} están`}
										value={values.monedasViejas || CRITERIO_MONEDAS_POR_DEFECTO}
										onChange={(e) => cambiarMonedasViejas(e.target.value as CriterioMonedasViejas)}
										SelectProps={{ native: true }}
										inputProps={{ "aria-label": "Moneda de los importes anteriores al peso" }}
									>
										{criteriosMonedasViejas(catalogo).map((c) => (
											<option key={c.clave} value={c.clave}>
												{c.etiqueta}
											</option>
										))}
									</TextField>
									<Typography variant="caption" sx={{ display: "block", mt: 0.5 }}>
										Cambia la moneda de todas esas filas de una vez; después podés corregir cada una en la grilla.
									</Typography>
								</Alert>
							)}
							<TableContainer
								component={Paper}
								variant="outlined"
								onPaste={pegar}
								onKeyDown={enterEnRemuneraciones}
								ref={grillaRemuneraciones}
								sx={{ maxHeight: 420, borderColor: errors.remuneraciones && submitCount > 0 ? "error.main" : undefined }}
							>
								<Table size="small" stickyHeader>
									<TableHead>
										<TableRow>
											<TableCell sx={{ width: 48 }}>#</TableCell>
											<TableCell sx={{ minWidth: 110 }}>Período</TableCell>
											<TableCell sx={{ minWidth: 110 }}>Hasta</TableCell>
											{conDias && <TableCell sx={{ minWidth: 110 }}>Días</TableCell>}
											<TableCell sx={{ minWidth: 150 }}>Importe</TableCell>
											<TableCell sx={{ minWidth: 220 }}>Moneda</TableCell>
											<TableCell sx={{ width: 48 }} />
										</TableRow>
									</TableHead>
									<TableBody>
										{remuneraciones.slice(desdeFila, desdeFila + FILAS_POR_PAGINA).map((f, k) => (
											<FilaRemuneracionGrilla
												key={f.id}
												fila={f}
												indice={desdeFila + k}
												error={Array.isArray(errors.remuneraciones) ? errors.remuneraciones[desdeFila + k] : undefined}
												catalogo={catalogo}
												conDias={conDias}
												onCambiar={cambiarRemuneracion}
												onQuitar={quitarRemuneracion}
											/>
										))}
									</TableBody>
								</Table>
							</TableContainer>
							{remuneraciones.length > FILAS_POR_PAGINA && (
								<TablePagination
									component="div"
									count={remuneraciones.length}
									page={paginaVisible}
									onPageChange={(_e, p) => setPagina(p)}
									rowsPerPage={FILAS_POR_PAGINA}
									rowsPerPageOptions={[FILAS_POR_PAGINA]}
									labelDisplayedRows={({ from, to, count }) => `Filas ${from} a ${to} de ${count}`}
									getItemAriaLabel={(tipo) =>
										tipo === "next" ? "Filas siguientes" : tipo === "previous" ? "Filas anteriores" : `Ir al ${tipo}`
									}
								/>
							)}
							<Typography
								variant="caption"
								color={errorRemuneraciones || (conDias && errorDias) ? "error" : "text.secondary"}
								sx={{ display: "block", mt: 1 }}
								data-testid="estado-remuneraciones"
							>
								{errorRemuneraciones ||
									(conDias && errorDias) ||
									`${cargadas} ${cargadas === 1 ? "remuneración cargada" : "remuneraciones cargadas"}`}
							</Typography>
							<Grid container spacing={2} sx={{ mt: 0.5 }}>
								<Grid item xs={12} sm={6} md={3}>
									<InputField fullWidth name="promedioDesde" label="Período del promedio: desde" placeholder="MM/AAAA" />
								</Grid>
								<Grid item xs={12} sm={6} md={3}>
									<InputField fullWidth name="promedioHasta" label="Período del promedio: hasta" placeholder="MM/AAAA" />
								</Grid>
								<Grid item xs={12} md={6} sx={{ display: "flex", alignItems: "center" }}>
									<Typography variant="caption" color="text.secondary">
										Opcional. El «Período Dde/Hasta» de la constancia: solo las remuneraciones de ese período entran en el promedio. Vacío,
										entran todas las cargadas.
									</Typography>
								</Grid>
							</Grid>
						</Box>

						<Divider />

						{/* Autónomos */}
						<Box>
							<Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" sx={{ mb: 1, gap: 1 }}>
								<Typography variant="h5">Aportes autónomos</Typography>
								<Button
									size="small"
									variant="outlined"
									startIcon={<Add size={16} />}
									onClick={() => setFieldValue("autonomos", [...autonomos, nuevaFilaAutonomo()], false)}
								>
									Agregar período
								</Button>
							</Stack>
							<Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
								Un período por categoría, con la categoría histórica (la efectivamente aportada): las que se ofrecen son las de la época del
								período y debajo se muestra cómo se computa. Los años de servicios autónomos y simultáneos se cargan arriba, en Servicios.
							</Typography>
							{errorCatalogo && (
								<Alert
									severity="warning"
									sx={{ mb: 1.5 }}
									action={
										<Button color="inherit" size="small" onClick={onReintentarCatalogo}>
											Reintentar
										</Button>
									}
								>
									No se pudo cargar el catálogo de categorías y monedas. Sin él no se pueden elegir categorías; la moneda de cada
									remuneración la asigna el servidor por el período.
								</Alert>
							)}
							{autonomos.length > 0 && (
								<TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 420 }} onKeyDown={avanzarConEnter}>
									<Table size="small" stickyHeader>
										<TableHead>
											<TableRow>
												<TableCell sx={{ minWidth: 120 }}>Desde</TableCell>
												<TableCell sx={{ minWidth: 120 }}>Hasta</TableCell>
												<TableCell sx={{ minWidth: 260 }}>Categoría</TableCell>
												<TableCell align="center" sx={{ width: 90 }}>
													Moratoria
												</TableCell>
												<TableCell sx={{ width: 48 }} />
											</TableRow>
										</TableHead>
										<TableBody>
											{autonomos.map((f, i) => (
												<FilaAutonomoGrilla
													key={f.id}
													fila={f}
													indice={i}
													error={Array.isArray(errors.autonomos) ? errors.autonomos[i] : undefined}
													catalogo={catalogo}
													sinEquiparacion={values.sinEquiparacion}
													onCambiar={cambiarAutonomo}
													onMoratoria={marcarMoratoria}
													onQuitar={quitarAutonomo}
												/>
											))}
										</TableBody>
									</Table>
								</TableContainer>
							)}
							{errorAutonomos && <FormHelperText error>{errorAutonomos}</FormHelperText>}
							<FormControlLabel
								sx={{ mt: 1 }}
								control={
									<Switch
										checked={values.sinEquiparacion}
										onChange={(e) => setFieldValue("sinEquiparacion", e.target.checked)}
										disabled={!hayAutonomos}
									/>
								}
								label="Computar la categoría efectivamente aportada (sin la equiparación del Dec. 1361/80)"
							/>
						</Box>

						<Divider />

						{/* Haber mínimo: las dos preguntas de BlueCorp */}
						{
							<Box>
								<Typography variant="h5" sx={{ mb: 2 }}>
									Haber mínimo
								</Typography>
								<Grid container spacing={2}>
									<Grid item xs={12} md={6}>
										<TextField
											select
											fullWidth
											label="¿Considera el haber mínimo garantizado?"
											value={values.aplicarMinimo ? "si" : "no"}
											onChange={(e) => setFieldValue("aplicarMinimo", e.target.value === "si")}
											helperText="Por defecto sí: el haber de caja nunca será inferior al mínimo. Si consta que el percibido fue menor o nulo, optá por no."
											SelectProps={{ native: true }}
											inputProps={{ "aria-label": "¿Considera el haber mínimo garantizado?" }}
										>
											<option value="si">Sí</option>
											<option value="no">No</option>
										</TextField>
									</Grid>
									{
										<Grid item xs={12} md={6}>
											<TextField
												select
												fullWidth
												label="¿Aplica el mínimo del 82 % del SMVyM?"
												value={values.minimo82 || ""}
												onChange={(e) => setFieldValue("minimo82", e.target.value)}
												SelectProps={{ native: true }}
												InputLabelProps={{ shrink: true }}
												helperText="Sí para los beneficios otorgados por cumplir los requisitos de edad y servicios de su régimen; No si se accedió por moratoria (Ley 24.476, art. 6 Ley 25.994 o Ley 26.970). Ley 24.241 art. 125 bis; Res. SSS 25-E/2017. Rige desde 1/2018 en la serie mensual."
												inputProps={{ "aria-label": "¿Aplica el mínimo del 82 % del SMVyM?" }}
											>
												<option value="">
													{sinServicios(values.prestacion) && values.tipoAfiliado === "irregular"
														? "Según el beneficio (no: afiliado irregular)"
														: values.moratoria
														? "Según el beneficio (no: moratoria)"
														: "Según el beneficio (sí, salvo moratoria)"}
												</option>
												<option value="si">Sí</option>
												<option value="no">No</option>
											</TextField>
											<FormControlLabel
												sx={{ mt: 0.5 }}
												control={
													<Checkbox
														checked={!!values.moratoria}
														onChange={(e) => {
															// con moratoria la pregunta queda en «no»; al desmarcar vuelve a decidir el cálculo
															setFieldValue("moratoria", e.target.checked);
															setFieldValue("minimo82", e.target.checked ? "no" : "");
														}}
													/>
												}
												label="El beneficio se obtuvo con moratoria"
											/>
										</Grid>
									}
								</Grid>
							</Box>
						}

						{/* Otras entradas */}
						<Box>
							<Typography variant="h5" sx={{ mb: 2 }}>
								Bonificaciones y convenios
							</Typography>
							<Grid container spacing={2} alignItems="center">
								<Grid item xs={12} md={4}>
									{casilla("zonaAustral", "Bonificación por zona austral (Ley 19.485)")}
								</Grid>
								<Grid item xs={12} sm={6} md={4}>
									<NumberField
										fullWidth
										name="reciprocidad"
										label="Porcentaje de reciprocidad a cargo de ANSES"
										decimalScale={4}
										helperText="Opcional (p. ej. 81,67). Vacío: sin convenio de reciprocidad."
										InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
									/>
								</Grid>
								<Grid item xs={12} sm={6} md={4}>
									<TextField
										select
										fullWidth
										label="La reciprocidad se aplica sobre"
										disabled={values.reciprocidad === "" || values.reciprocidad === undefined || values.reciprocidad === null}
										{...getFieldProps("reciprocidadAlcance")}
									>
										<MenuItem value="pbu">Solo la PBU</MenuItem>
										<MenuItem value="todas">PBU, PC y PAP</MenuItem>
									</TextField>
								</Grid>
							</Grid>
						</Box>

						{/* Opciones de cálculo: los ajustes con que se valida la correspondencia con la liquidación de ANSES */}
						<Accordion variant="outlined" disableGutters>
							<AccordionSummary expandIcon={<ArrowDown2 size={16} />}>
								<Typography variant="subtitle1">Opciones de cálculo</Typography>
							</AccordionSummary>
							<AccordionDetails>
								<Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
									Por defecto el cálculo sigue la norma. Estas opciones reproducen lo que a veces hace ANSES al liquidar, para validar la
									correspondencia con la constancia.
									{admitePbuAmpoAl(values) &&
										" La excepción es el módulo de la PBU: viene como lo liquidó ANSES y la opción permite volver a la regla general."}
								</Typography>
								<Grid container spacing={2}>
									<Grid item xs={12} sm={6}>
										<TextField select fullWidth label="Remuneraciones actualizadas al mes de" {...getFieldProps("mesActualizacion")}>
											<MenuItem value="cesacion">La cesación (norma)</MenuItem>
											<MenuItem value="acuerdo">El acuerdo</MenuItem>
										</TextField>
									</Grid>
									{admitePapRecalculo(values) && (
										<Grid item xs={12} sm={6}>
											<TextField
												select
												fullWidth
												label="PAP al 1,5 % desde"
												{...getFieldProps("papRecalculoDesde")}
												helperText="El 1,5 % rige desde julio de 2007, pero ANSES lo liquidó desde el mensual de septiembre: las altas de julio y agosto salieron con la PAP al 0,85 %."
											>
												<MenuItem value="2007-07">Julio de 2007 (norma)</MenuItem>
												<MenuItem value="2007-09">Septiembre de 2007 (como liquidó ANSES)</MenuItem>
											</TextField>
										</Grid>
									)}
									<Grid item xs={12} sm={6}>
										<TextField select fullWidth label="Divisor del promedio de remuneraciones" {...getFieldProps("divisorW")}>
											<MenuItem value="">Según el criterio de cálculo</MenuItem>
											<MenuItem value="meses">Meses con remuneración (hasta 120)</MenuItem>
											<MenuItem value="120">Siempre 120</MenuItem>
										</TextField>
									</Grid>
									<Grid item xs={12} sm={6}>
										<TextField
											select
											fullWidth
											label="Meses anteriores a 7/1994 que pasan de 35 años (PC)"
											helperText="La PC computa hasta 35 años: de qué clase de servicio se quitan los meses que sobran (Dec. 679/95)"
											{...getFieldProps("excedente35")}
										>
											<MenuItem value="">Según el criterio de cálculo</MenuItem>
											<MenuItem value="menosFavorable">Los menos favorables</MenuItem>
											<MenuItem value="autonomos">Primero los de autónomos</MenuItem>
											<MenuItem value="dependencia">Primero los de dependencia</MenuItem>
											<MenuItem value="ninguno">No quitar ninguno</MenuItem>
										</TextField>
									</Grid>
									<Grid item xs={12} sm={6}>
										{admitePbuAmpoAl(values) && (
											<TextField
												select
												fullWidth
												label="Módulo de la PBU"
												value={values.pbuAmpoAl || pbuAmpoAlPorDefecto(values.programa)}
												onChange={(e) => setFieldValue("pbuAmpoAl", e.target.value)}
												SelectProps={{ native: true }}
												InputLabelProps={{ shrink: true }}
												helperText="ANSES liquidó la PBU de las prestaciones adquiridas hasta 2006 con el AMPO vigente al cese. La regla general toma la fecha de solicitud: con esta opción podés calcularla de la otra manera."
												inputProps={{ "aria-label": "Módulo de la PBU" }}
											>
												<option value="cese">AMPO del mes de cese (como liquidó ANSES)</option>
												<option value="adquisicion">AMPO de la adquisición (regla general)</option>
											</TextField>
										)}
									</Grid>
									<Grid item xs={12} sm={6}>
										{casilla("topeArt9", "Tope del art. 9 sobre la remuneración del mes")}
									</Grid>
									<Grid item xs={12} sm={6}>
										{casilla("topeArt14", "Tope del máximo a la cesación sobre la remuneración actualizada")}
									</Grid>
									<Grid item xs={12} sm={6}>
										{casilla("aplicarMaximo", "Aplicar el haber máximo")}
									</Grid>
								</Grid>
							</AccordionDetails>
						</Accordion>
					</Stack>
				</Box>
			</Collapse>

			{mensajes.length > 0 && (
				<Alert severity="error">
					<AlertTitle>Revisá los datos antes de calcular</AlertTitle>
					<Box component="ul" sx={{ m: 0, pl: 2.5 }}>
						{mensajes.slice(0, 8).map((m) => (
							<li key={m}>{m}</li>
						))}
						{mensajes.length > 8 && <li>y {mensajes.length - 8} más</li>}
					</Box>
				</Alert>
			)}

			{!bloqueado && <CasosPrevisionalesAviso refresco={cargando} />}

			{/* Acciones */}
			{bloqueado ? null : (
				<Stack direction="row" spacing={1.5} justifyContent="flex-end">
					<Button color="secondary" onClick={onLimpiar} disabled={cargando}>
						Limpiar
					</Button>
					<Button
						variant="contained"
						type="submit"
						disabled={cargando}
						startIcon={cargando ? <CircularProgress size={16} color="inherit" /> : <Calculator size={18} />}
					>
						{cargando ? "Calculando…" : "Calcular"}
					</Button>
				</Stack>
			)}
		</Stack>
	);
}

// ==============================|| HABER DE CAJA: FORMULARIO Y RESULTADO ||============================== //

type TitularVigente = Pick<HaberCajaValues, "reclamante" | "folderId" | "folderName">;

/** Informa afuera del formulario el titular y la carpeta de ahora: el resultado se dibuja fuera de Formik y guarda los vigentes. */
function ObservarTitular({ onChange }: { onChange: (t: TitularVigente) => void }) {
	const { values } = useFormikContext<HaberCajaValues>();
	useEffect(() => {
		onChange({ reclamante: values.reclamante || "", folderId: values.folderId || "", folderName: values.folderName || "" });
	}, [values.reclamante, values.folderId, values.folderName, onChange]);
	return null;
}

export default function HaberCajaCalculadora({
	folder,
	onFolderChange,
	calculadoraEnEdicion,
	onSalirEdicion,
	onGuardado,
	casoGuardado,
	onCaso,
}: Props) {
	// Lo que se reabre: un haber de caja guardado a mano (edición) o un caso guardado solo, en la misma forma
	const delCaso = useMemo(() => calculadoraDesdeCaso(casoGuardado || null), [casoGuardado]);
	const reabierto = calculadoraEnEdicion || delCaso;
	const [confirmar, dialogoConfirmar] = useConfirmacion();
	// El caso al que pertenece lo que está en pantalla: con él, el haber de caja queda cerrado
	const [caso, setCaso] = useState<CasoGuardado | null>(casoGuardado && delCaso ? casoGuardado : null);
	const idCasoEdicion = idDeCaso(calculadoraEnEdicion?.variables?.input);
	useEffect(() => {
		// un guardado a mano que pertenece a un caso: se trae el caso (plazo, titular)
		if (!idCasoEdicion || caso) return;
		let vivo = true;
		obtenerCasoGuardado(idCasoEdicion)
			.then((c) => vivo && setCaso(c))
			.catch(() => undefined);
		return () => {
			vivo = false;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [idCasoEdicion]);
	const [catalogo, setCatalogo] = useState<CatalogoHaberCaja | null>(null);
	const [errorCatalogo, setErrorCatalogo] = useState(false);
	const [errorCalculo, setErrorCalculo] = useState<string | null>(null);
	const [titularVigente, setTitularVigente] = useState<TitularVigente | null>(null);
	const [calculo, setCalculo] = useState<{
		respuesta: HaberCajaRespuesta;
		input: HaberCajaInput;
		values: HaberCajaValues;
		/** El resultado es el guardado (cálculo reabierto, todavía sin recalcular). */
		guardado?: { fecha: string | null; serie: SerieMensualHaberCaja | null; reajuste?: any } | null;
		/** Cuántas veces se calculó en esta pantalla: cada cálculo monta el resultado de cero. */
		n: number;
	} | null>(() => {
		// Al reabrir un guardado se muestra lo que se guardó (resultado y serie mensual), sin recalcular
		const guardado = reabierto ? calculoDesdeGuardado(reabierto, valoresDesdeCalculadora(reabierto)) : null;
		return guardado ? { ...guardado, n: 0 } : null;
	});
	// Rango de la serie mensual que está a la vista: al recalcular se vuelve a generar con ese rango
	const serieALaVista = useRef<RangoSerie | null>(null);
	// opciones del haber reajustado a la vista: el resultado se vuelve a montar en cada cálculo y el panel las retoma
	const opcionesReajusteALaVista = useRef<OpcionesReajuste | null>(null);
	const alCambiarOpcionesReajuste = useCallback((o: OpcionesReajuste) => {
		opcionesReajusteALaVista.current = o;
	}, []);
	const alCambiarSerie = useCallback((serie: SerieMensualHaberCaja | null) => {
		serieALaVista.current = serie ? serie.rango || {} : null;
	}, []);
	const [mejorarPlan, setMejorarPlan] = useState(false);
	// el 403 del hub pide el Pack Previsional (addon) en lugar de un plan
	const [faltaPack, setFaltaPack] = useState(false);
	const { subscription, hasFeatureLocal } = useSubscription();
	// Sin suscripción cargada todavía no se bloquea: decide el hub
	// Casos sueltos: quien los tiene calcula aunque su plan no incluya los cálculos (decide el hub).
	const casosSueltos = useCasosPrevisionales();
	const sinAcceso = !!subscription && !hasFeatureLocal(FEATURE) && !casosSueltos.acceso;

	// Catálogo del hub: categorías de autónomos por época, moneda por defecto de cada período y prestaciones
	const cargarCatalogo = useCallback(async () => {
		setErrorCatalogo(false);
		try {
			setCatalogo(await obtenerCatalogoHaberCaja());
		} catch {
			setErrorCatalogo(true);
		}
	}, []);
	useEffect(() => {
		cargarCatalogo();
	}, [cargarCatalogo]);

	const esquema = useMemo(() => crearValidationSchema(catalogo), [catalogo]);

	// Edición de un guardado: valores iniciales desde `variables.formulario` (o `input` como respaldo)
	const valoresEdicion = useMemo(() => (reabierto ? valoresDesdeCalculadora(reabierto) : null), [reabierto]);
	const enEdicion: HaberCajaEnEdicion | null =
		calculadoraEnEdicion && valoresEdicion
			? { id: calculadoraEnEdicion._id, fecha: calculadoraEnEdicion.date, titular: calculadoraEnEdicion.user || "" }
			: null;
	const [iniciales] = useState<HaberCajaValues>(() => valoresEdicion || valoresIniciales());

	async function calcular(values: HaberCajaValues, acciones: FormikHelpers<HaberCajaValues>) {
		if (sinAcceso) {
			// Con la venta de casos abierta, el aviso del pack (que los ofrece) en lugar del de planes.
			setFaltaPack(hayOferta(casosSueltos.casos));
			setMejorarPlan(true);
			acciones.setSubmitting(false);
			return;
		}
		if (caso) {
			// el haber de caja del caso está cerrado: no se recalcula
			acciones.setSubmitting(false);
			return;
		}
		if (sinSaldoParaCasoNuevo(casosSueltos, hasFeatureLocal(FEATURE))) {
			// sin casos no se pregunta «Vas a usar 1 caso»: directo al aviso que ofrece comprar o contratar el pack
			setFaltaPack(true);
			setMejorarPlan(true);
			acciones.setSubmitting(false);
			return;
		}
		setErrorCalculo(null);
		try {
			const input = armarEntradaHaberCaja(values, catalogo);
			const dias = casosSueltos.casos?.diasVariantes || 7;
			const acepta = await confirmar({
				titulo: "Vas a usar 1 caso",
				texto: (
					<>
						Haber de caja de <strong>{titularDe(values) || "este titular"}</strong>.
					</>
				),
				puntos: [
					"El haber de caja queda fijo: para corregir un dato hay que iniciar un caso nuevo.",
					`El reajustado y el retroactivo se calculan y se varían sin costo durante ${dias} días.`,
					"El caso se guarda solo.",
				],
				aceptar: "Calcular",
			});
			if (!acepta) return;
			const respuesta = await calcularHaberCaja({
				...input,
				_caso: {
					nuevo: true,
					titular: titularDe(values),
					folderId: values.folderId || null,
					folderName: values.folderId ? values.folderName || "" : "",
					formulario: formularioParaGuardar(values),
				},
			} as HaberCajaInput);
			if (!respuesta?.resultado) throw new Error("El servidor no devolvió el resultado del cálculo");
			const nacido = respuesta.caso || null;
			// la entrada queda marcada con su caso: la serie, el reajustado y el retroactivo viajan con él
			const marcada = { ...respuesta, entrada: marcarCaso(respuesta.entrada || input, nacido?.id) };
			setCalculo((previo) => ({ respuesta: marcada, input: marcarCaso(input, nacido?.id), values, n: (previo?.n || 0) + 1 }));
			if (nacido) {
				setCaso(nacido);
				onCaso?.(nacido.id);
				enqueueSnackbar(
					`Caso guardado. Podés calcular el reajustado y el retroactivo, y variarlos sin costo hasta el ${fechaCorta(nacido.gratisHasta)}.`,
					{ variant: "success" },
				);
			}
			casosSueltos.refrescar();
		} catch (error: any) {
			if (esSinCasos(error) && error?.response?.status === 429) {
				setErrorCalculo(error.response.data?.mensaje || "No te quedan casos en este período.");
				return;
			}
			if (error?.response?.status === 403 && error?.response?.data?.upgradeRequired) {
				setFaltaPack(esFaltaDePack(error));
				setMejorarPlan(true);
				return;
			}
			setCalculo(null);
			setErrorCalculo(error?.response?.data?.mensaje || error?.mensaje || error?.message || "No se pudo calcular el haber de caja");
		} finally {
			acciones.setSubmitting(false);
		}
	}

	// Titular y carpeta del caso: se pueden cambiar después de calcular y se guardan solos (no tocan el cálculo ni el plazo)
	const titularAhora = titularVigente ? titularDe(titularVigente as any) : "";
	const carpetaAhora = titularVigente?.folderId || "";
	useEffect(() => {
		if (!caso || !titularVigente || !titularAhora) return;
		if (titularAhora === caso.titular && carpetaAhora === (caso.folderId || "")) return;
		const t = setTimeout(() => {
			actualizarCasoGuardado(caso.id, {
				titular: titularAhora,
				folderId: carpetaAhora || null,
				folderName: carpetaAhora ? titularVigente.folderName || "" : "",
			})
				.then((c) => setCaso((previo) => (previo && previo.id === c.id ? { ...previo, ...c } : previo)))
				.catch(() => undefined);
		}, 900);
		return () => clearTimeout(t);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [caso?.id, caso?.titular, caso?.folderId, titularAhora, carpetaAhora]);

	return (
		<Stack spacing={3}>
			{dialogoConfirmar}
			<Typography variant="body2" color="text.secondary">
				Haber inicial de la Ley 24.241 (PBU + PC + PAP) tal como lo liquida ANSES, a partir de las fechas, los servicios, las remuneraciones
				y los aportes autónomos de la constancia de primeros pagos. FAD desde 7/1994. Del resultado sale también la serie mensual del haber,
				que el retroactivo toma como haberes percibidos.
			</Typography>

			{enEdicion && (
				<Alert
					severity="warning"
					action={
						<Button color="inherit" size="small" onClick={onSalirEdicion} sx={{ textTransform: "none" }}>
							Descartar edición
						</Button>
					}
				>
					Estás editando el haber de caja guardado del {enEdicion.fecha ? fechaCalculo(enEdicion.fecha) : "—"}
					{enEdicion.titular ? ` (${enEdicion.titular})` : ""}. Los cambios no se aplican hasta que guardes.
				</Alert>
			)}
			{calculadoraEnEdicion && !valoresEdicion && (
				<Alert severity="info">Este cálculo no se puede reabrir para editar. Podés cargar uno nuevo.</Alert>
			)}
			{sinAcceso && (
				<Alert severity="info">
					El cálculo del haber de caja está disponible en los planes Estándar, Pro y Premium. Podés cargar los datos; para calcular, mejorá
					tu plan.
				</Alert>
			)}
			<LimitErrorModal
				open={mejorarPlan}
				onClose={() => {
					setMejorarPlan(false);
					setFaltaPack(false);
				}}
				addon={faltaPack ? ADDON_PACK_PREVISIONAL : undefined}
				message={faltaPack ? MENSAJE_PACK : "Para calcular el haber de caja necesitás un plan Estándar, Pro o Premium."}
				featureInfo={{ feature: "Haber de caja", plan: subscription?.plan || "free", availableIn: ["standard", "pro", "premium"] }}
				upgradeRequired={true}
			/>

			<Formik initialValues={iniciales} validationSchema={esquema} onSubmit={calcular} validateOnChange={false} validateOnBlur={true}>
				{({ isSubmitting, resetForm }) => (
					<Form id={FORM_ID} noValidate>
						<ObservarTitular onChange={setTitularVigente} />
						<Formulario
							catalogo={catalogo}
							errorCatalogo={errorCatalogo}
							onReintentarCatalogo={cargarCatalogo}
							folder={folder}
							onFolderChange={onFolderChange}
							cargando={isSubmitting}
							caso={caso}
							bloqueado={!!caso}
							onNuevoCaso={() => {
								resetForm({ values: valoresIniciales() });
								setErrorCalculo(null);
								setCalculo(null);
								setCaso(null);
								if (onCaso) onCaso(null);
							}}
							onLimpiar={() => {
								resetForm({ values: valoresIniciales() });
								setErrorCalculo(null);
								setCalculo(null);
								if (onFolderChange) onFolderChange(null);
							}}
						/>
					</Form>
				)}
			</Formik>

			{errorCalculo && (
				<Alert severity="error" onClose={() => setErrorCalculo(null)}>
					<AlertTitle>No se pudo calcular</AlertTitle>
					{errorCalculo}
				</Alert>
			)}

			{calculo && (
				<HaberCajaResultado
					key={calculo.n}
					respuesta={calculo.respuesta}
					input={calculo.input}
					values={calculo.values}
					enEdicion={enEdicion}
					onGuardado={onGuardado}
					guardado={calculo.guardado || null}
					regenerarSerie={calculo.n > 0 ? serieALaVista.current : null}
					onSerie={alCambiarSerie}
					sinAcceso={sinAcceso}
					onCasoActualizado={(c) => setCaso((previo) => (previo && c && previo.id === c.id ? { ...previo, ...c } : previo))}
					opcionesReajuste={calculo.n > 0 ? opcionesReajusteALaVista.current : null}
					onOpcionesReajuste={alCambiarOpcionesReajuste}
					titularVigente={titularVigente}
				/>
			)}
		</Stack>
	);
}
