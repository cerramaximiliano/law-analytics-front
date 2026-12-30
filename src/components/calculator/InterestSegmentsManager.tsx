import React, { useState, useEffect, useCallback } from "react";
import AvisoTasasSinCargar from "components/calculator/AvisoTasasSinCargar";
import {
	Box,
	Button,
	Card,
	CardContent,
	Checkbox,
	CircularProgress,
	Collapse,
	FormControlLabel,
	Grid,
	IconButton,
	InputAdornment,
	MenuItem,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	TextField,
	ToggleButton,
	ToggleButtonGroup,
	Tooltip,
	Typography,
	Alert,
	Chip,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { Add, Trash, Calculator, Edit2, TickCircle, CloseCircle } from "iconsax-react";
import { DatePicker, LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import dayjs, { Dayjs } from "dayjs";
import dayjsCfg from "utils/dayjs-config";
import { calcularTramos } from "services/tasasCalculoService";
import "dayjs/locale/es";

// Types
export type InterestType = "indexed" | "simple";
export type RatePeriod = "daily" | "monthly" | "annual";
export type CapitalizationFrequency = "none" | "monthly" | "quarterly" | "semiannual" | "annual";

// Tope y piso del art. 55 de la Ley 27.802 (el nombre "CER" del tipo queda por compatibilidad con los
// cálculos guardados). Dos criterios, calculados en el hub:
//   ipc (por defecto): Techo = C × (IPC_final / IPC_inicial × (1 + 0,03 × días / 365) − 1) — texto legal,
//        CNAT Sala II "Ferrero" (19/3/2026), calculadora 32 del CPACF.
//   cer: Techo = C × (CER_tm / CER_t0 × 1,03^(días / 365) − 1) — calculadora del BCRA (Notas aclaratorias).
//   Piso: 0,67 × Techo. Sin `criterio` (guardados antes del 12/10/2026) es CER.
export type CriterioTopeArt55 = "ipc" | "cer";
export interface CERComparison {
	disponible: boolean;
	criterio?: CriterioTopeArt55;
	motivo?: string;
	aviso?: string;
	techo?: { factor: number; monto: number };
	piso?: { factor: number; monto: number };
	componentes?: {
		cerInicial?: number;
		fechaCerInicial?: string;
		cerFinal?: number;
		fechaCerFinal?: string;
		ipcInicial?: number;
		periodoInicial?: string;
		ipcFinal?: number;
		periodoFinal?: string;
		diasCorridos: number;
		tasaPura: number;
	};
}

export const TOPE_ART55_OPCIONES: { value: CriterioTopeArt55; label: string }[] = [
	{ value: "ipc", label: "IPC INDEC + 3 % simple (texto legal · CNAT Sala II · CPACF)" },
	{ value: "cer", label: "CER + 3 % compuesto (calculadora del BCRA)" },
];
export const criterioTope = (cmp?: CERComparison): CriterioTopeArt55 => (cmp?.criterio === "ipc" ? "ipc" : "cer");
export const etiquetaTope = (cmp?: CERComparison) => (criterioTope(cmp) === "ipc" ? "IPC + 3 %" : "CER + 3 %");
const detalleTope = (cmp: CERComparison) => {
	const c = cmp.componentes;
	if (!c) return "";
	if (criterioTope(cmp) === "ipc") {
		return `IPC ${c.periodoInicial}: ${Number(c.ipcInicial).toFixed(4)} | IPC ${c.periodoFinal}: ${Number(c.ipcFinal).toFixed(4)} | ${
			c.diasCorridos
		} días | 3 % anual simple`;
	}
	return `CER ${dayjs(c.fechaCerInicial).format("DD/MM/YYYY")}: ${c.cerInicial} | CER ${dayjs(c.fechaCerFinal).format("DD/MM/YYYY")}: ${
		c.cerFinal
	} | ${c.diasCorridos} días | 3 % anual compuesto`;
};

// Constante exportada: tasas para las cuales aplica la comparativa CER (Ley 27.802 art.55(a)).
// Por ahora solo tasaPasivaBCRA27802 según las Notas BCRA.
export const RATES_WITH_CER_COMPARISON = ["tasaPasivaBCRA27802"] as const;
export const supportsCERComparison = (rate?: string): boolean => !!rate && (RATES_WITH_CER_COMPARISON as readonly string[]).includes(rate);

export interface InterestSegment {
	id: string;
	startDate: string;
	endDate: string;
	rate: string;
	rateName?: string;
	capital: number;
	interest: number;
	coefficient: number;
	isExtension?: boolean;
	isCalculated?: boolean;
	// Campos para interés simple
	interestType?: InterestType;
	simpleRate?: number;
	ratePeriod?: RatePeriod;
	capitalizationFrequency?: CapitalizationFrequency;
	// Primera capitalización (DD/MM/YYYY), como en CPACF: p. ej. la notificación de la demanda.
	// Después se capitaliza cada 365 días. Sin fecha, cada 365 días desde el inicio del tramo.
	firstCapitalizationDate?: string;
	// Activa el tope y piso del art. 55 (Ley 27.802) para este tramo.
	// Solo tiene efecto cuando rate ∈ RATES_WITH_CER_COMPARISON.
	cerComparisonEnabled?: boolean;
	// Índice del tope: "ipc" (por defecto) o "cer" (calculadora del BCRA).
	topeCriterion?: CriterioTopeArt55;
	// Resultado de la comparativa CER si se calculó. Cuando está disponible,
	// el interés efectivo del tramo queda acotado a [piso.monto, techo.monto].
	cerComparison?: CERComparison;
}

// Devuelve el interés efectivo del tramo aplicando clamp por comparativa CER si está disponible.
// Las sumatorias (totales del wizard, capitalización al próximo tramo) deben usar este valor.
export const getEffectiveInterest = (segment: InterestSegment): number => {
	const cmp = segment.cerComparison;
	if (!cmp || !cmp.disponible || !cmp.techo || !cmp.piso) return segment.interest;
	return Math.max(cmp.piso.monto, Math.min(cmp.techo.monto, segment.interest));
};

export interface InterestRate {
	label: string;
	value: string;
	fechaInicio: Date;
	fechaUltima: Date;
	// Vigencia jurídica (TasasConfig.vigente/avisoVigencia/norma del hub)
	vigente?: boolean;
	avisoVigencia?: string;
	norma?: string;
	tipoIndice?: string;
	// Configuración de la serie (TasasConfig): cómo publica la fuente y hasta dónde hay datos
	periodicidad?: "diaria" | "diariaHabil" | "mensual";
	fuente?: string;
	unidadOrigen?: string;
	ultimoPeriodo?: string;
	fechaUltimaCompleta?: Date | null;
}

interface InterestSegmentsManagerProps {
	capital: number;
	initialDate?: string;
	segments: InterestSegment[];
	onSegmentsChange: (segments: InterestSegment[]) => void;
	availableRates: InterestRate[];
	disabled?: boolean;
	capitalizeInterest: boolean;
	onCapitalizeChange: (capitalize: boolean) => void;
	onTotalChange?: (total: { interest: number; amount: number }) => void;
}

const MAX_SEGMENTS = 10;

// Opciones de período para interés simple
const RATE_PERIODS: { value: RatePeriod; label: string; daysPerPeriod: number }[] = [
	{ value: "daily", label: "Diario", daysPerPeriod: 1 },
	{ value: "monthly", label: "Mensual", daysPerPeriod: 30 },
	{ value: "annual", label: "Anual", daysPerPeriod: 365 },
];

// Opciones de capitalización para interés simple
// Períodos en días corridos, como las calculadoras del CPACF y el motor del hub (anual = 365 días).
const CAPITALIZATION_OPTIONS: { value: CapitalizationFrequency; label: string; days: number }[] = [
	{ value: "none", label: "Sin capitalización", days: 0 },
	{ value: "monthly", label: "Mensual", days: 30 },
	{ value: "quarterly", label: "Trimestral", days: 90 },
	{ value: "semiannual", label: "Semestral", days: 180 },
	{ value: "annual", label: "Anual", days: 365 },
];

// Helper para obtener días por período
const getDaysPerPeriod = (period: RatePeriod): number => {
	return RATE_PERIODS.find((p) => p.value === period)?.daysPerPeriod || 365;
};

// Helper para calcular días entre fechas
const calculateDaysBetween = (startDate: string, endDate: string): number => {
	const start = dayjs(startDate, "DD/MM/YYYY");
	const end = dayjs(endDate, "DD/MM/YYYY");
	return end.diff(start, "day"); // Diferencia exacta de días
};

// Helper para calcular interés simple con capitalización opcional
const calculateSimpleInterest = (
	capital: number,
	rate: number,
	ratePeriod: RatePeriod,
	startDate: string,
	endDate: string,
	capitalizationFrequency: CapitalizationFrequency = "none",
): { interest: number; coefficient: number; details?: any } => {
	const start = dayjs(startDate, "DD/MM/YYYY");
	const end = dayjs(endDate, "DD/MM/YYYY");
	const daysPerPeriod = getDaysPerPeriod(ratePeriod);
	const rateDecimal = rate / 100;

	// Sin capitalización: cálculo simple
	if (capitalizationFrequency === "none") {
		const days = end.diff(start, "day");
		const coefficient = (rateDecimal * days) / daysPerPeriod;
		const interest = Math.round(capital * coefficient);
		return { interest, coefficient };
	}

	// Con capitalización: calcular por períodos
	const capOption = CAPITALIZATION_OPTIONS.find((c) => c.value === capitalizationFrequency);
	const daysPerCapitalization = capOption?.days || 365;

	let currentDate = start.clone();
	let accumulatedCapital = capital;
	let totalInterest = 0;
	const periods: any[] = [];

	while (currentDate.isBefore(end)) {
		// Calcular fecha fin del período de capitalización
		let periodEnd = currentDate.add(daysPerCapitalization, "day");

		// Si el período excede la fecha final, usar la fecha final
		if (periodEnd.isAfter(end)) {
			periodEnd = end;
		}

		// Calcular días del período
		const periodDays = periodEnd.diff(currentDate, "day");

		// Calcular interés del período
		const periodCoefficient = (rateDecimal * periodDays) / daysPerPeriod;
		const periodInterest = Math.round(accumulatedCapital * periodCoefficient);

		periods.push({
			start: currentDate.format("DD/MM/YYYY"),
			end: periodEnd.format("DD/MM/YYYY"),
			days: periodDays,
			capital: accumulatedCapital,
			interest: periodInterest,
			coefficient: periodCoefficient,
		});

		totalInterest += periodInterest;

		// Capitalizar: agregar interés al capital para el siguiente período
		accumulatedCapital += periodInterest;

		// Mover al siguiente período
		currentDate = periodEnd;
	}

	// Coeficiente total efectivo
	const totalCoefficient = totalInterest / capital;

	return {
		interest: totalInterest,
		coefficient: totalCoefficient,
		details: {
			periods,
			finalCapital: accumulatedCapital,
			capitalizationFrequency,
		},
	};
};

// Helper para generar ID único
const generateId = () => `segment_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

// Helper para formatear moneda
const formatCurrency = (value: number): string => {
	return new Intl.NumberFormat("es-AR", {
		style: "currency",
		currency: "ARS",
	}).format(value);
};

// Helper para obtener nombre de tasa
const getRateName = (rateValue: string, rates: InterestRate[]): string => {
	const rate = rates.find((r) => r.value === rateValue);
	return rate?.label || rateValue;
};

// localeText para los DatePickers — placeholder en español (AAAA para Año
// en lugar de YYYY). El parsing sigue usando el adapter dayjs con format
// DD/MM/YYYY: solo cambia el texto del hint visible.
const datePickerLocaleText = {
	fieldYearPlaceholder: (params: { digitAmount: number }) => "A".repeat(params.digitAmount),
};

// Helper para validar fecha dentro del rango de la tasa
const isDateInRateRange = (date: string, rate: string, rates: InterestRate[]): boolean => {
	const rateConfig = rates.find((r) => r.value === rate);
	if (!rateConfig) return false;

	const dateObj = dayjs(date, "DD/MM/YYYY");
	const inicio = dayjs(rateConfig.fechaInicio);
	const ultima = dayjs(rateConfig.fechaUltima);

	return dateObj.isAfter(inicio.subtract(1, "day")) && dateObj.isBefore(ultima.add(1, "day"));
};

// Texto de rango disponible para los mensajes de validación
const describirRango = (rate: string, rates: InterestRate[]): string => {
	const r = rates.find((x) => x.value === rate);
	if (!r) return "";
	if (r.periodicidad === "mensual") {
		return ` (meses disponibles: ${dayjsCfg.utc(r.fechaInicio).format("MM/YYYY")} a ${dayjsCfg.utc(r.fechaUltima).format("MM/YYYY")})`;
	}
	return ` (datos del ${dayjsCfg.utc(r.fechaInicio).format("DD/MM/YYYY")} al ${dayjsCfg.utc(r.fechaUltima).format("DD/MM/YYYY")})`;
};

// Cómo se computa la serie elegida, según su periodicidad (TasasConfig)
export const describirSerie = (r?: InterestRate): string | null => {
	if (!r || !r.periodicidad) return null;
	const fuente = r.fuente ? ` Fuente: ${r.fuente}.` : "";
	if (r.periodicidad === "mensual") {
		const ultimo = r.ultimoPeriodo ? dayjsCfg(r.ultimoPeriodo, "YYYY-MM").format("MM/YYYY") : dayjsCfg.utc(r.fechaUltima).format("MM/YYYY");
		const regla =
			r.tipoIndice === "variacionMensual"
				? "Se acumula la variación de los meses posteriores al mes inicial, hasta el mes final."
				: "Se toma el nivel del mes inicial y el del mes final.";
		return `Serie mensual. ${regla} Último mes publicado: ${ultimo}.${fuente}`;
	}
	if (r.periodicidad === "diariaHabil") {
		return `TNA publicada en días hábiles: fines de semana y feriados repiten el último valor. Último dato: ${dayjs
			.utc(r.fechaUltima)
			.format("DD/MM/YYYY")}.${fuente}`;
	}
	return r.fuente ? `Serie diaria. Último dato: ${dayjsCfg.utc(r.fechaUltima).format("DD/MM/YYYY")}.${fuente}` : null;
};

const InterestSegmentsManager: React.FC<InterestSegmentsManagerProps> = ({
	capital,
	initialDate,
	segments,
	onSegmentsChange,
	availableRates,
	disabled = false,
	capitalizeInterest,
	onCapitalizeChange,
	onTotalChange,
}) => {
	const theme = useTheme();
	const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);
	const [editingSegment, setEditingSegment] = useState<Partial<InterestSegment> | null>(null);
	const [isCalculating, setIsCalculating] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [isAddingNew, setIsAddingNew] = useState(false);
	const [newSegment, setNewSegment] = useState<Partial<InterestSegment>>({
		interestType: "indexed",
		ratePeriod: "annual",
		capitalizationFrequency: "none",
	});

	// Track previous capital to detect changes
	const [prevCapital, setPrevCapital] = useState<number>(capital);

	// Recalcular todos los segmentos cuando el capital cambia significativamente
	useEffect(() => {
		// Solo recalcular si hay segmentos y el capital cambió significativamente (más de $1)
		if (segments.length > 0 && Math.abs(capital - prevCapital) > 1) {
			setPrevCapital(capital);

			// Recalcular todos los segmentos con el nuevo capital
			const recalculateAllSegments = async () => {
				const updatedSegments = [...segments];
				let hasChanges = false;

				for (let i = 0; i < updatedSegments.length; i++) {
					let segmentCapital = capital;

					// Si hay capitalización, calcular capital acumulado
					if (capitalizeInterest && i > 0) {
						for (let j = 0; j < i; j++) {
							segmentCapital += getEffectiveInterest(updatedSegments[j]);
						}
					}

					// Solo recalcular si el capital del segmento cambió
					if (Math.abs(updatedSegments[i].capital - segmentCapital) > 1) {
						const segment = updatedSegments[i];
						let result: { interest: number; coefficient: number; cerComparison?: CERComparison } | null = null;

						if (segment.interestType === "simple" && segment.simpleRate && segment.ratePeriod) {
							// Recalcular interés simple localmente
							result = calculateSimpleInterest(
								segmentCapital,
								segment.simpleRate,
								segment.ratePeriod,
								segment.startDate,
								segment.endDate,
								segment.capitalizationFrequency || "none",
							);
						} else {
							// Recalcular interés indexado mediante API
							result = await calculateSegmentInterest(segment, segmentCapital);
						}

						if (result) {
							updatedSegments[i] = {
								...segment,
								capital: segmentCapital,
								interest: result.interest,
								coefficient: result.coefficient,
								cerComparison: "cerComparison" in result ? result.cerComparison : segment.cerComparison,
							};
							hasChanges = true;
						}
					}
				}

				if (hasChanges) {
					onSegmentsChange(updatedSegments);
				}
			};

			recalculateAllSegments();
		}
	}, [capital]); // Solo depender de capital para evitar loops

	// Calcular totales cuando cambian los segmentos o la capitalización.
	// Usa el interés efectivo (clamp por comparativa CER si aplica).
	useEffect(() => {
		if (onTotalChange && segments.length > 0) {
			const totalInterest = segments.reduce((sum, seg) => sum + getEffectiveInterest(seg), 0);
			const lastSegment = segments[segments.length - 1];
			const lastEffective = lastSegment ? getEffectiveInterest(lastSegment) : 0;
			const finalAmount = capitalizeInterest ? (lastSegment?.capital || capital) + lastEffective : capital + totalInterest;

			onTotalChange({ interest: totalInterest, amount: finalAmount });
		}
	}, [segments, capitalizeInterest, capital, onTotalChange]);

	const rateInfo = (rateValue?: string) => availableRates.find((r) => r.value === rateValue);
	const isDailyRate = (rateValue?: string) => rateInfo(rateValue)?.tipoIndice === "interesDiario";
	const indexedRateName = (rateValue: string, cap?: CapitalizationFrequency) => {
		const base = getRateName(rateValue, availableRates);
		const capLabel = CAPITALIZATION_OPTIONS.find((c) => c.value === cap)?.label;
		return cap && cap !== "none" && capLabel ? `${base} (Cap. ${capLabel})` : base;
	};

	// Calcular intereses para un segmento específico
	const calculateSegmentInterest = useCallback(
		async (
			segment: Partial<InterestSegment>,
			segmentCapital: number,
		): Promise<{ interest: number; coefficient: number; cerComparison?: CERComparison } | null> => {
			if (!segment.startDate || !segment.endDate || !segment.rate) {
				setError("Debe completar todos los campos del tramo");
				return null;
			}

			try {
				// Motor único del hub (POST /api/tasas/calcular). La capitalización dentro del
				// tramo (acta CNAT 2764: anual) solo aplica a series de interés diario.
				const capitalizacion =
					segment.capitalizationFrequency && segment.capitalizationFrequency !== "none" ? segment.capitalizationFrequency : undefined;
				const r = await calcularTramos({
					capital: segmentCapital,
					tramos: [
						{
							desde: segment.startDate,
							hasta: segment.endDate,
							tasa: segment.rate,
							...(capitalizacion ? { capitalizacion } : {}),
							...(capitalizacion && segment.firstCapitalizationDate ? { primeraCapitalizacion: segment.firstCapitalizationDate } : {}),
							...(segment.cerComparisonEnabled && supportsCERComparison(segment.rate)
								? { comparativaCER: true, criterioTope: segment.topeCriterion || "ipc" }
								: {}),
						},
					],
				});
				const tramo = r.tramos?.[0];
				if (tramo) {
					return {
						interest: tramo.interes,
						coefficient: tramo.coeficiente,
						cerComparison: tramo.comparativaCER,
					};
				}

				return null;
			} catch (err: any) {
				const errorMsg = err.response?.data?.mensaje || err.response?.data?.message || err.message || "Error al calcular intereses";
				setError(errorMsg);
				return null;
			}
		},
		[],
	);

	// Obtener el capital para un segmento según si hay capitalización
	const getCapitalForSegment = useCallback(
		(index: number): number => {
			if (!capitalizeInterest || index === 0) {
				return capital;
			}

			// Capitalización: sumar capital + intereses (efectivos, post-clamp CER) de segmentos anteriores
			let accumulatedCapital = capital;
			for (let i = 0; i < index; i++) {
				if (segments[i]?.isCalculated) {
					accumulatedCapital += getEffectiveInterest(segments[i]);
				}
			}
			return accumulatedCapital;
		},
		[capital, capitalizeInterest, segments],
	);

	// Agregar nuevo segmento
	const handleAddSegment = () => {
		if (segments.length >= MAX_SEGMENTS) {
			setError(`Máximo ${MAX_SEGMENTS} tramos permitidos`);
			return;
		}

		// Determinar fecha inicial del nuevo segmento
		let defaultStartDate = "";

		if (segments.length > 0) {
			// Si hay segmentos previos, el nuevo empieza el día después del último
			const lastSegment = segments[segments.length - 1];
			if (lastSegment.endDate) {
				defaultStartDate = dayjs(lastSegment.endDate, "DD/MM/YYYY").add(1, "day").format("DD/MM/YYYY");
			}
		} else if (initialDate) {
			// Solo usar initialDate si se proporciona explícitamente (ej: fecha de egreso en laboral)
			defaultStartDate = initialDate;
		}
		// Si es el primer segmento y no hay initialDate, dejar vacío para que el usuario elija

		setNewSegment({
			startDate: defaultStartDate,
			endDate: "",
			rate: "",
			interestType: "indexed",
			simpleRate: undefined,
			ratePeriod: "annual",
			capitalizationFrequency: "none",
		});
		setIsAddingNew(true);
		setError(null);
	};

	// Guardar nuevo segmento
	const handleSaveNewSegment = async () => {
		const isSimpleInterest = newSegment.interestType === "simple";

		// Validar campos según el tipo de interés
		if (!newSegment.startDate || !newSegment.endDate) {
			setError("Debe completar las fechas");
			return;
		}

		if (isSimpleInterest) {
			if (newSegment.simpleRate === undefined || newSegment.simpleRate <= 0) {
				setError("Debe ingresar una tasa de interés válida");
				return;
			}
			if (!newSegment.ratePeriod) {
				setError("Debe seleccionar el período de la tasa");
				return;
			}
		} else {
			if (!newSegment.rate) {
				setError("Debe seleccionar una tasa de interés");
				return;
			}
			// Validar fechas dentro del rango de la tasa
			if (!isDateInRateRange(newSegment.startDate, newSegment.rate, availableRates)) {
				setError(
					`La fecha inicial está fuera del rango disponible para la tasa seleccionada${describirRango(newSegment.rate, availableRates)}`,
				);
				return;
			}
			if (!isDateInRateRange(newSegment.endDate, newSegment.rate, availableRates)) {
				setError(
					`La fecha final está fuera del rango disponible para la tasa seleccionada${describirRango(newSegment.rate, availableRates)}`,
				);
				return;
			}
		}

		// Validar que fecha final sea mayor que inicial
		if (dayjs(newSegment.endDate, "DD/MM/YYYY").isBefore(dayjs(newSegment.startDate, "DD/MM/YYYY"))) {
			setError("La fecha final debe ser posterior a la fecha inicial");
			return;
		}

		// Validar que la fecha inicial no sea anterior a la fecha base
		// (ej. fecha de egreso del cómputo del capital). Solo aplica cuando se
		// pasa initialDate al componente.
		if (initialDate) {
			const baseDate = dayjs(initialDate, "DD/MM/YYYY");
			const newStartDate = dayjs(newSegment.startDate, "DD/MM/YYYY");
			if (newStartDate.isBefore(baseDate)) {
				setError(`La fecha inicial no puede ser anterior a ${initialDate} (fecha base del cómputo)`);
				return;
			}
		}

		// Validar que no haya superposición con el tramo anterior
		if (segments.length > 0) {
			const lastSegment = segments[segments.length - 1];
			const lastEndDate = dayjs(lastSegment.endDate, "DD/MM/YYYY");
			const newStartDate = dayjs(newSegment.startDate, "DD/MM/YYYY");

			// La fecha de inicio del nuevo tramo debe ser posterior a la fecha de fin del anterior
			if (newStartDate.isBefore(lastEndDate) || newStartDate.isSame(lastEndDate)) {
				setError(`La fecha inicial debe ser posterior al ${lastSegment.endDate} (fin del tramo anterior)`);
				return;
			}

			// Advertir si hay un gap grande entre tramos (más de 1 día)
			const expectedStartDate = lastEndDate.add(1, "day");
			if (newStartDate.isAfter(expectedStartDate)) {
				// Solo advertencia, pero permitir continuar - el usuario puede querer dejar un período sin intereses
			}
		}

		setIsCalculating("new");
		setError(null);

		const segmentCapital = getCapitalForSegment(segments.length);
		let result: { interest: number; coefficient: number; cerComparison?: CERComparison } | null = null;

		if (isSimpleInterest) {
			// Calcular interés simple localmente
			result = calculateSimpleInterest(
				segmentCapital,
				newSegment.simpleRate!,
				newSegment.ratePeriod!,
				newSegment.startDate,
				newSegment.endDate,
				newSegment.capitalizationFrequency || "none",
			);
		} else {
			// Calcular interés indexado mediante API
			result = await calculateSegmentInterest(newSegment, segmentCapital);
		}

		if (result) {
			const ratePeriodLabel = RATE_PERIODS.find((p) => p.value === newSegment.ratePeriod)?.label || "";
			const capLabel = CAPITALIZATION_OPTIONS.find((c) => c.value === newSegment.capitalizationFrequency)?.label || "";
			const rateNameParts = [`Interés Simple ${newSegment.simpleRate}% ${ratePeriodLabel}`];
			if (newSegment.capitalizationFrequency && newSegment.capitalizationFrequency !== "none") {
				rateNameParts.push(`(Cap. ${capLabel})`);
			}

			const newSegmentComplete: InterestSegment = {
				id: generateId(),
				startDate: newSegment.startDate,
				endDate: newSegment.endDate,
				rate: isSimpleInterest ? "simple" : newSegment.rate!,
				rateName: isSimpleInterest ? rateNameParts.join(" ") : indexedRateName(newSegment.rate!, newSegment.capitalizationFrequency),
				capital: segmentCapital,
				interest: result.interest,
				coefficient: result.coefficient,
				isCalculated: true,
				isExtension: false,
				interestType: newSegment.interestType,
				simpleRate: isSimpleInterest ? newSegment.simpleRate : undefined,
				ratePeriod: isSimpleInterest ? newSegment.ratePeriod : undefined,
				capitalizationFrequency:
					isSimpleInterest || newSegment.capitalizationFrequency !== "none" ? newSegment.capitalizationFrequency : undefined,
				cerComparisonEnabled: !isSimpleInterest && supportsCERComparison(newSegment.rate) ? !!newSegment.cerComparisonEnabled : undefined,
				topeCriterion:
					!isSimpleInterest && supportsCERComparison(newSegment.rate) && newSegment.cerComparisonEnabled
						? newSegment.topeCriterion || "ipc"
						: undefined,
				firstCapitalizationDate:
					!isSimpleInterest && newSegment.capitalizationFrequency === "annual" && newSegment.firstCapitalizationDate
						? newSegment.firstCapitalizationDate
						: undefined,
				cerComparison: "cerComparison" in result ? result.cerComparison : undefined,
			};

			onSegmentsChange([...segments, newSegmentComplete]);
			setIsAddingNew(false);
			setNewSegment({ interestType: "indexed", ratePeriod: "annual", capitalizationFrequency: "none" });
		}

		setIsCalculating(null);
	};

	// Cancelar agregar nuevo
	const handleCancelNew = () => {
		setIsAddingNew(false);
		setNewSegment({ interestType: "indexed", ratePeriod: "annual", capitalizationFrequency: "none" });
		setError(null);
	};

	// Iniciar edición de segmento
	const handleStartEdit = (segment: InterestSegment) => {
		setEditingSegmentId(segment.id);
		setEditingSegment({ ...segment });
		setError(null);
	};

	// Guardar edición
	const handleSaveEdit = async () => {
		if (!editingSegment || !editingSegmentId) return;

		const isSimpleInterest = editingSegment.interestType === "simple";

		if (!editingSegment.startDate || !editingSegment.endDate) {
			setError("Debe completar las fechas");
			return;
		}

		if (isSimpleInterest) {
			if (editingSegment.simpleRate === undefined || editingSegment.simpleRate <= 0) {
				setError("Debe ingresar una tasa de interés válida");
				return;
			}
			if (!editingSegment.ratePeriod) {
				setError("Debe seleccionar el período de la tasa");
				return;
			}
		} else {
			if (!editingSegment.rate) {
				setError("Debe seleccionar una tasa de interés");
				return;
			}
			// Validar fechas
			if (!isDateInRateRange(editingSegment.startDate, editingSegment.rate, availableRates)) {
				setError(
					`La fecha inicial está fuera del rango disponible para la tasa seleccionada${describirRango(
						editingSegment.rate,
						availableRates,
					)}`,
				);
				return;
			}
			if (!isDateInRateRange(editingSegment.endDate, editingSegment.rate, availableRates)) {
				setError(
					`La fecha final está fuera del rango disponible para la tasa seleccionada${describirRango(editingSegment.rate, availableRates)}`,
				);
				return;
			}
		}

		if (dayjs(editingSegment.endDate, "DD/MM/YYYY").isBefore(dayjs(editingSegment.startDate, "DD/MM/YYYY"))) {
			setError("La fecha final debe ser posterior a la fecha inicial");
			return;
		}

		// Validar que la fecha inicial no sea anterior a la fecha base
		if (initialDate) {
			const baseDate = dayjs(initialDate, "DD/MM/YYYY");
			const editStartDate = dayjs(editingSegment.startDate, "DD/MM/YYYY");
			if (editStartDate.isBefore(baseDate)) {
				setError(`La fecha inicial no puede ser anterior a ${initialDate} (fecha base del cómputo)`);
				return;
			}
		}

		const segmentIndex = segments.findIndex((s) => s.id === editingSegmentId);

		// Validar que no haya superposición con el tramo anterior
		if (segmentIndex > 0) {
			const prevSegment = segments[segmentIndex - 1];
			const prevEndDate = dayjs(prevSegment.endDate, "DD/MM/YYYY");
			const editStartDate = dayjs(editingSegment.startDate, "DD/MM/YYYY");

			if (editStartDate.isBefore(prevEndDate) || editStartDate.isSame(prevEndDate)) {
				setError(`La fecha inicial debe ser posterior al ${prevSegment.endDate} (fin del tramo anterior)`);
				return;
			}
		}

		// Validar que no haya superposición con el tramo siguiente
		if (segmentIndex < segments.length - 1) {
			const nextSegment = segments[segmentIndex + 1];
			const nextStartDate = dayjs(nextSegment.startDate, "DD/MM/YYYY");
			const editEndDate = dayjs(editingSegment.endDate, "DD/MM/YYYY");

			if (editEndDate.isAfter(nextStartDate) || editEndDate.isSame(nextStartDate)) {
				setError(`La fecha final debe ser anterior al ${nextSegment.startDate} (inicio del tramo siguiente)`);
				return;
			}
		}

		setIsCalculating(editingSegmentId);
		setError(null);
		const segmentCapital = getCapitalForSegment(segmentIndex);
		let result: { interest: number; coefficient: number; cerComparison?: CERComparison } | null = null;

		if (isSimpleInterest) {
			// Calcular interés simple localmente
			result = calculateSimpleInterest(
				segmentCapital,
				editingSegment.simpleRate!,
				editingSegment.ratePeriod!,
				editingSegment.startDate,
				editingSegment.endDate,
				editingSegment.capitalizationFrequency || "none",
			);
		} else {
			// Calcular interés indexado mediante API
			result = await calculateSegmentInterest(editingSegment, segmentCapital);
		}

		if (result) {
			const ratePeriodLabel = RATE_PERIODS.find((p) => p.value === editingSegment.ratePeriod)?.label || "";
			const capLabel = CAPITALIZATION_OPTIONS.find((c) => c.value === editingSegment.capitalizationFrequency)?.label || "";
			const rateNameParts = [`Interés Simple ${editingSegment.simpleRate}% ${ratePeriodLabel}`];
			if (editingSegment.capitalizationFrequency && editingSegment.capitalizationFrequency !== "none") {
				rateNameParts.push(`(Cap. ${capLabel})`);
			}

			const updatedSegments = segments.map((seg) => {
				if (seg.id === editingSegmentId) {
					const newRate = isSimpleInterest ? "simple" : editingSegment.rate!;
					const cerEnabled =
						!isSimpleInterest && supportsCERComparison(editingSegment.rate) ? !!editingSegment.cerComparisonEnabled : undefined;
					return {
						...seg,
						startDate: editingSegment.startDate!,
						endDate: editingSegment.endDate!,
						rate: newRate,
						rateName: isSimpleInterest
							? rateNameParts.join(" ")
							: indexedRateName(editingSegment.rate!, editingSegment.capitalizationFrequency),
						capital: segmentCapital,
						interest: result!.interest,
						coefficient: result!.coefficient,
						isCalculated: true,
						interestType: editingSegment.interestType,
						simpleRate: isSimpleInterest ? editingSegment.simpleRate : undefined,
						ratePeriod: isSimpleInterest ? editingSegment.ratePeriod : undefined,
						capitalizationFrequency:
							isSimpleInterest || (editingSegment.capitalizationFrequency && editingSegment.capitalizationFrequency !== "none")
								? editingSegment.capitalizationFrequency
								: undefined,
						cerComparisonEnabled: cerEnabled,
						topeCriterion: cerEnabled ? editingSegment.topeCriterion || "ipc" : undefined,
						// Si la tasa cambió y no soporta comparativa, limpiar el resultado.
						cerComparison: cerEnabled === undefined ? undefined : result!.cerComparison ?? seg.cerComparison,
					};
				}
				return seg;
			});

			// Si hay capitalización, recalcular segmentos posteriores
			if (capitalizeInterest && segmentIndex < segments.length - 1) {
				await recalculateSubsequentSegments(updatedSegments, segmentIndex);
			} else {
				onSegmentsChange(updatedSegments);
			}

			setEditingSegmentId(null);
			setEditingSegment(null);
		}

		setIsCalculating(null);
	};

	// Recalcular segmentos posteriores cuando hay capitalización
	const recalculateSubsequentSegments = async (currentSegments: InterestSegment[], fromIndex: number) => {
		const updatedSegments = [...currentSegments];

		for (let i = fromIndex + 1; i < updatedSegments.length; i++) {
			const segment = updatedSegments[i];
			let newCapital = capital;

			// Calcular capital acumulado (efectivo, post-clamp CER)
			for (let j = 0; j < i; j++) {
				newCapital += getEffectiveInterest(updatedSegments[j]);
			}

			let result: { interest: number; coefficient: number; cerComparison?: CERComparison } | null = null;

			if (segment.interestType === "simple" && segment.simpleRate && segment.ratePeriod) {
				// Recalcular interés simple
				result = calculateSimpleInterest(
					newCapital,
					segment.simpleRate,
					segment.ratePeriod,
					segment.startDate,
					segment.endDate,
					segment.capitalizationFrequency || "none",
				);
			} else {
				// Recalcular interés indexado
				result = await calculateSegmentInterest(segment, newCapital);
			}

			if (result) {
				updatedSegments[i] = {
					...segment,
					capital: newCapital,
					interest: result.interest,
					coefficient: result.coefficient,
					cerComparison: result.cerComparison ?? segment.cerComparison,
				};
			}
		}

		onSegmentsChange(updatedSegments);
	};

	// Cancelar edición
	const handleCancelEdit = () => {
		setEditingSegmentId(null);
		setEditingSegment(null);
		setError(null);
	};

	// Eliminar segmento
	const handleDeleteSegment = (segmentId: string) => {
		const segmentIndex = segments.findIndex((s) => s.id === segmentId);
		const newSegments = segments.filter((s) => s.id !== segmentId);

		// Si hay capitalización y eliminamos un segmento del medio, recalcular
		if (capitalizeInterest && segmentIndex < segments.length - 1 && newSegments.length > 0) {
			recalculateSubsequentSegments(newSegments, Math.max(0, segmentIndex - 1));
		} else {
			onSegmentsChange(newSegments);
		}
	};

	// Manejar cambio de capitalización
	const handleCapitalizeChange = async (checked: boolean) => {
		onCapitalizeChange(checked);

		// Recalcular todos los segmentos con la nueva configuración
		if (segments.length > 1) {
			const updatedSegments = [...segments];

			for (let i = 0; i < updatedSegments.length; i++) {
				let segmentCapital = capital;

				if (checked && i > 0) {
					// Con capitalización
					for (let j = 0; j < i; j++) {
						segmentCapital += updatedSegments[j].interest || 0;
					}
				}

				if (updatedSegments[i].capital !== segmentCapital) {
					const segment = updatedSegments[i];
					let result: { interest: number; coefficient: number; cerComparison?: CERComparison } | null = null;

					if (segment.interestType === "simple" && segment.simpleRate && segment.ratePeriod) {
						// Recalcular interés simple
						result = calculateSimpleInterest(
							segmentCapital,
							segment.simpleRate,
							segment.ratePeriod,
							segment.startDate,
							segment.endDate,
							segment.capitalizationFrequency || "none",
						);
					} else {
						// Recalcular interés indexado
						result = await calculateSegmentInterest(segment, segmentCapital);
					}

					if (result) {
						updatedSegments[i] = {
							...updatedSegments[i],
							capital: segmentCapital,
							interest: result.interest,
							coefficient: result.coefficient,
						};
					}
				}
			}

			onSegmentsChange(updatedSegments);
		}
	};

	// Calcular totales (usa interés efectivo: clamp por comparativa CER si aplica)
	const totalInterest = segments.reduce((sum, seg) => sum + getEffectiveInterest(seg), 0);
	const lastSeg = segments[segments.length - 1];
	const finalAmount = capitalizeInterest
		? (lastSeg?.capital || capital) + (lastSeg ? getEffectiveInterest(lastSeg) : 0)
		: capital + totalInterest;

	// Fecha mínima permitida para el inicio de un nuevo tramo:
	//   - si hay tramos previos: día siguiente al fin del último
	//   - sino, si hay initialDate (ej. fecha de egreso): esa fecha
	//   - sino: sin restricción
	const segmentMinDate: Dayjs | undefined =
		segments.length > 0
			? dayjs(segments[segments.length - 1].endDate, "DD/MM/YYYY").add(1, "day")
			: initialDate
			? dayjs(initialDate, "DD/MM/YYYY")
			: undefined;

	return (
		<Box>
			<AvisoTasasSinCargar />
			{/* Header */}
			<Stack direction="row" justifyContent="space-between" alignItems="center" mb={2} flexWrap="wrap" gap={1}>
				<Typography variant="h6">Tramos de Intereses</Typography>
				<FormControlLabel
					control={
						<Checkbox
							checked={capitalizeInterest}
							onChange={(e) => handleCapitalizeChange(e.target.checked)}
							disabled={disabled || segments.length === 0}
						/>
					}
					label="Capitalizar intereses"
				/>
			</Stack>

			{/* Mensaje de error (solo cuando el form de nuevo tramo está cerrado;
			    si está abierto, el error se muestra dentro del Card para que sea visible
			    sin que el usuario tenga que scrollear) */}
			{error && !isAddingNew && (
				<Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
					{error}
				</Alert>
			)}

			{/* Tabla de tramos */}
			{segments.length > 0 && (
				<TableContainer component={Card} sx={{ mb: 2 }}>
					<Table size="small">
						<TableHead>
							<TableRow>
								<TableCell>#</TableCell>
								<TableCell>Fecha Inicio</TableCell>
								<TableCell>Fecha Fin</TableCell>
								<TableCell>Tasa</TableCell>
								<TableCell align="right">Capital</TableCell>
								<TableCell align="right">Coeficiente</TableCell>
								<TableCell align="right">Interés</TableCell>
								<TableCell align="center">Acciones</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{segments.map((segment, index) => {
								const cmp = segment.cerComparison;
								const effective = getEffectiveInterest(segment);
								const isClamped = cmp?.disponible && effective !== segment.interest;
								const clampLabel = !isClamped ? null : effective === cmp?.techo?.monto ? "Ajustado al techo" : "Ajustado al piso";
								return (
									<React.Fragment key={segment.id}>
										<TableRow
											sx={{
												bgcolor: segment.isExtension ? "action.hover" : "inherit",
											}}
										>
											{editingSegmentId === segment.id ? (
												// Modo edición
												<>
													<TableCell>
														<Stack spacing={0.5}>
															<Typography variant="caption">{index + 1}</Typography>
															<ToggleButtonGroup
																value={editingSegment?.interestType || "indexed"}
																exclusive
																onChange={(_e, value) => {
																	if (value !== null) {
																		setEditingSegment({
																			...editingSegment,
																			interestType: value as InterestType,
																			rate: value === "simple" ? "simple" : editingSegment?.rate,
																		});
																	}
																}}
																size="small"
															>
																<ToggleButton value="indexed" sx={{ py: 0.25, px: 0.5, fontSize: 10 }}>
																	Index
																</ToggleButton>
																<ToggleButton value="simple" sx={{ py: 0.25, px: 0.5, fontSize: 10 }}>
																	Simple
																</ToggleButton>
															</ToggleButtonGroup>
														</Stack>
													</TableCell>
													<TableCell>
														<LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="es" localeText={datePickerLocaleText}>
															<DatePicker
																value={editingSegment?.startDate ? dayjs(editingSegment.startDate, "DD/MM/YYYY") : null}
																onChange={(date: Dayjs | null) =>
																	setEditingSegment({
																		...editingSegment,
																		startDate: date?.format("DD/MM/YYYY") || "",
																	})
																}
																format="DD/MM/YYYY"
																slotProps={{
																	textField: { size: "small", sx: { width: 140 } },
																}}
															/>
														</LocalizationProvider>
													</TableCell>
													<TableCell>
														<LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="es" localeText={datePickerLocaleText}>
															<DatePicker
																value={editingSegment?.endDate ? dayjs(editingSegment.endDate, "DD/MM/YYYY") : null}
																onChange={(date: Dayjs | null) =>
																	setEditingSegment({
																		...editingSegment,
																		endDate: date?.format("DD/MM/YYYY") || "",
																	})
																}
																format="DD/MM/YYYY"
																slotProps={{
																	textField: { size: "small", sx: { width: 140 } },
																}}
															/>
														</LocalizationProvider>
													</TableCell>
													<TableCell>
														{editingSegment?.interestType === "simple" ? (
															<Stack direction="row" spacing={1} flexWrap="wrap">
																<TextField
																	label="Tasa"
																	size="small"
																	type="number"
																	value={editingSegment?.simpleRate ?? ""}
																	onChange={(e) =>
																		setEditingSegment({
																			...editingSegment,
																			simpleRate: e.target.value ? parseFloat(e.target.value) : undefined,
																		})
																	}
																	InputProps={{
																		endAdornment: <InputAdornment position="end">%</InputAdornment>,
																	}}
																	inputProps={{ min: 0, step: 0.01 }}
																	sx={{ width: 80 }}
																/>
																<TextField
																	select
																	label="Período"
																	size="small"
																	value={editingSegment?.ratePeriod || "annual"}
																	onChange={(e) =>
																		setEditingSegment({
																			...editingSegment,
																			ratePeriod: e.target.value as RatePeriod,
																		})
																	}
																	sx={{ width: 90 }}
																>
																	{RATE_PERIODS.map((period) => (
																		<MenuItem key={period.value} value={period.value}>
																			{period.label}
																		</MenuItem>
																	))}
																</TextField>
																<TextField
																	select
																	label="Capitaliz."
																	size="small"
																	value={editingSegment?.capitalizationFrequency || "none"}
																	onChange={(e) =>
																		setEditingSegment({
																			...editingSegment,
																			capitalizationFrequency: e.target.value as CapitalizationFrequency,
																		})
																	}
																	sx={{ width: 110 }}
																>
																	{CAPITALIZATION_OPTIONS.map((cap) => (
																		<MenuItem key={cap.value} value={cap.value}>
																			{cap.label}
																		</MenuItem>
																	))}
																</TextField>
															</Stack>
														) : (
															<Stack spacing={0.5}>
																<TextField
																	select
																	size="small"
																	value={editingSegment?.rate || ""}
																	onChange={(e) =>
																		setEditingSegment({
																			...editingSegment,
																			rate: e.target.value,
																			// si cambia a una tasa que no soporta CER, limpiar el flag
																			cerComparisonEnabled: supportsCERComparison(e.target.value)
																				? editingSegment?.cerComparisonEnabled
																				: false,
																		})
																	}
																	sx={{ minWidth: 180 }}
																>
																	{availableRates.map((rate) => (
																		<MenuItem key={rate.value} value={rate.value}>
																			{rate.label}
																		</MenuItem>
																	))}
																</TextField>
																{supportsCERComparison(editingSegment?.rate) && (
																	<FormControlLabel
																		sx={{ m: 0 }}
																		control={
																			<Checkbox
																				size="small"
																				checked={!!editingSegment?.cerComparisonEnabled}
																				onChange={(e) =>
																					setEditingSegment({
																						...editingSegment,
																						cerComparisonEnabled: e.target.checked,
																					})
																				}
																				color="info"
																			/>
																		}
																		label={
																			<Typography variant="caption" color="info.main" fontWeight={500}>
																				Tope y piso art. 55 (Ley 27.802)
																			</Typography>
																		}
																	/>
																)}
																{supportsCERComparison(editingSegment?.rate) && editingSegment?.cerComparisonEnabled && (
																	<TextField
																		select
																		size="small"
																		value={editingSegment?.topeCriterion || "ipc"}
																		onChange={(e) =>
																			setEditingSegment({ ...editingSegment, topeCriterion: e.target.value as CriterioTopeArt55 })
																		}
																		SelectProps={{ MenuProps: { disablePortal: false } }}
																		sx={{ minWidth: 220 }}
																	>
																		{TOPE_ART55_OPCIONES.map((o) => (
																			<MenuItem key={o.value} value={o.value}>
																				<Typography variant="caption">{o.label}</Typography>
																			</MenuItem>
																		))}
																	</TextField>
																)}
															</Stack>
														)}
													</TableCell>
													<TableCell align="right">-</TableCell>
													<TableCell align="right">-</TableCell>
													<TableCell align="right">-</TableCell>
													<TableCell align="center">
														<Stack direction="row" spacing={0.5} justifyContent="center">
															{isCalculating === segment.id ? (
																<CircularProgress size={20} />
															) : (
																<>
																	<IconButton size="small" color="success" onClick={handleSaveEdit}>
																		<TickCircle size={18} />
																	</IconButton>
																	<IconButton size="small" color="error" onClick={handleCancelEdit}>
																		<CloseCircle size={18} />
																	</IconButton>
																</>
															)}
														</Stack>
													</TableCell>
												</>
											) : (
												// Modo visualización
												<>
													<TableCell>
														{index + 1}
														{segment.isExtension && <Chip label="Extensión" size="small" color="info" sx={{ ml: 1 }} />}
													</TableCell>
													<TableCell>{segment.startDate}</TableCell>
													<TableCell>{segment.endDate}</TableCell>
													<TableCell>{segment.rateName || segment.rate}</TableCell>
													<TableCell align="right">{formatCurrency(segment.capital)}</TableCell>
													<TableCell align="right">{(segment.coefficient * 100).toFixed(4)}%</TableCell>
													<TableCell align="right" sx={{ color: "success.main", fontWeight: 500 }}>
														{cmp?.disponible ? (
															<Stack alignItems="flex-end" spacing={0.25}>
																<Typography
																	variant="caption"
																	sx={{
																		color: "text.secondary",
																		textDecoration: isClamped ? "line-through" : "none",
																		fontSize: 12,
																		fontWeight: 500,
																	}}
																>
																	Calc: {formatCurrency(segment.interest)}
																</Typography>
																<Typography
																	variant="caption"
																	sx={{
																		color: effective === cmp.piso?.monto ? "success.main" : "text.secondary",
																		fontWeight: effective === cmp.piso?.monto ? 700 : 500,
																		fontSize: 12,
																	}}
																>
																	{effective === cmp.piso?.monto && "▸ "}Piso: {formatCurrency(cmp.piso?.monto || 0)}
																</Typography>
																<Typography
																	variant="caption"
																	sx={{
																		color: effective === cmp.techo?.monto ? "warning.main" : "text.secondary",
																		fontWeight: effective === cmp.techo?.monto ? 700 : 500,
																		fontSize: 12,
																	}}
																>
																	{effective === cmp.techo?.monto && "▸ "}Techo: {formatCurrency(cmp.techo?.monto || 0)}
																</Typography>
																<Typography variant="body2" sx={{ color: "success.main", fontWeight: 700, mt: 0.25 }}>
																	{formatCurrency(effective)}
																</Typography>
															</Stack>
														) : (
															formatCurrency(segment.interest)
														)}
													</TableCell>
													<TableCell align="center">
														<Stack direction="row" spacing={0.5} justifyContent="center">
															<Tooltip title="Editar">
																<IconButton
																	size="small"
																	color="primary"
																	onClick={() => handleStartEdit(segment)}
																	disabled={disabled || segment.isExtension}
																>
																	<Edit2 size={18} />
																</IconButton>
															</Tooltip>
															<Tooltip title="Eliminar">
																<IconButton
																	size="small"
																	color="error"
																	onClick={() => handleDeleteSegment(segment.id)}
																	disabled={disabled || segment.isExtension}
																>
																	<Trash size={18} />
																</IconButton>
															</Tooltip>
														</Stack>
													</TableCell>
												</>
											)}
										</TableRow>
										{cmp?.disponible && (
											<TableRow sx={{ bgcolor: theme.palette.mode === "dark" ? "grey.900" : "grey.50" }}>
												<TableCell />
												<TableCell colSpan={6}>
													<Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
														<Chip
															size="small"
															label={`Art. 55 Ley 27.802 · ${etiquetaTope(cmp)}`}
															color="info"
															variant="light"
															sx={{ borderRadius: 1 }}
														/>
														{clampLabel ? (
															<Chip
																size="small"
																label={clampLabel}
																color={effective === cmp.techo?.monto ? "warning" : "success"}
																variant="light"
																sx={{ borderRadius: 1 }}
															/>
														) : (
															<Chip size="small" label="Dentro del rango" color="success" variant="light" sx={{ borderRadius: 1 }} />
														)}
														{cmp.componentes && (
															<Tooltip title={detalleTope(cmp)}>
																<Typography variant="caption" color="text.secondary" sx={{ cursor: "help" }}>
																	ⓘ Detalle del cálculo
																</Typography>
															</Tooltip>
														)}
													</Stack>
												</TableCell>
												<TableCell />
											</TableRow>
										)}
										{cmp && !cmp.disponible && cmp.motivo && (
											<TableRow>
												<TableCell />
												<TableCell colSpan={7}>
													<Typography variant="caption" color="warning.main">
														Tope y piso del art. 55 no disponibles: {cmp.motivo}
													</Typography>
												</TableCell>
											</TableRow>
										)}
									</React.Fragment>
								);
							})}

							{/* Fila de totales */}
							<TableRow sx={{ bgcolor: "action.selected" }}>
								<TableCell colSpan={4}>
									<Typography fontWeight="bold">TOTALES</Typography>
								</TableCell>
								<TableCell align="right">
									<Typography fontWeight="bold">{formatCurrency(capital)}</Typography>
								</TableCell>
								<TableCell align="right">-</TableCell>
								<TableCell align="right">
									<Typography fontWeight="bold" color="success.main">
										{formatCurrency(totalInterest)}
									</Typography>
								</TableCell>
								<TableCell />
							</TableRow>

							{/* Fila de monto final */}
							<TableRow sx={{ bgcolor: "primary.lighter" }}>
								<TableCell colSpan={6}>
									<Typography fontWeight="bold">MONTO FINAL (Capital + Intereses)</Typography>
								</TableCell>
								<TableCell align="right">
									<Typography fontWeight="bold" color="primary.main" fontSize="1.1rem">
										{formatCurrency(finalAmount)}
									</Typography>
								</TableCell>
								<TableCell />
							</TableRow>
						</TableBody>
					</Table>
				</TableContainer>
			)}

			{/* Formulario para agregar nuevo tramo */}
			<Collapse in={isAddingNew}>
				<Card sx={{ mb: 2, p: 2, bgcolor: "background.default" }}>
					{/* Error visible dentro del card para que el usuario lo vea
					    sin scrollear cuando el form está abierto */}
					{error && (
						<Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
							{error}
						</Alert>
					)}
					<Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
						<Typography variant="subtitle2">Nuevo Tramo</Typography>
						<ToggleButtonGroup
							value={newSegment.interestType || "indexed"}
							exclusive
							onChange={(_e, value) => {
								if (value !== null) {
									setNewSegment({
										...newSegment,
										interestType: value as InterestType,
										rate: value === "simple" ? "" : newSegment.rate,
										simpleRate: value === "indexed" ? undefined : newSegment.simpleRate,
									});
								}
							}}
							size="small"
						>
							<ToggleButton value="indexed" sx={{ px: 2 }}>
								Tasa Indexada
							</ToggleButton>
							<ToggleButton value="simple" sx={{ px: 2 }}>
								Interés Simple
							</ToggleButton>
						</ToggleButtonGroup>
					</Stack>

					<Grid container spacing={1} alignItems="center">
						<Grid item xs={6} sm={2}>
							<LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="es" localeText={datePickerLocaleText}>
								<DatePicker
									label="Fecha Inicio"
									value={newSegment.startDate ? dayjs(newSegment.startDate, "DD/MM/YYYY") : null}
									onChange={(date: Dayjs | null) =>
										setNewSegment({
											...newSegment,
											startDate: date?.format("DD/MM/YYYY") || "",
										})
									}
									format="DD/MM/YYYY"
									minDate={segmentMinDate}
									slotProps={{
										textField: { size: "small", fullWidth: true },
									}}
								/>
							</LocalizationProvider>
						</Grid>
						<Grid item xs={6} sm={2}>
							<LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="es" localeText={datePickerLocaleText}>
								<DatePicker
									label="Fecha Fin"
									value={newSegment.endDate ? dayjs(newSegment.endDate, "DD/MM/YYYY") : null}
									onChange={(date: Dayjs | null) =>
										setNewSegment({
											...newSegment,
											endDate: date?.format("DD/MM/YYYY") || "",
										})
									}
									format="DD/MM/YYYY"
									minDate={newSegment.startDate ? dayjs(newSegment.startDate, "DD/MM/YYYY") : segmentMinDate}
									slotProps={{
										textField: { size: "small", fullWidth: true },
									}}
								/>
							</LocalizationProvider>
						</Grid>

						{newSegment.interestType === "simple" ? (
							<>
								<Grid item xs={4} sm={1.5}>
									<TextField
										label="Tasa"
										size="small"
										fullWidth
										type="number"
										value={newSegment.simpleRate ?? ""}
										onChange={(e) =>
											setNewSegment({
												...newSegment,
												simpleRate: e.target.value ? parseFloat(e.target.value) : undefined,
											})
										}
										InputProps={{
											endAdornment: <InputAdornment position="end">%</InputAdornment>,
										}}
										inputProps={{ min: 0, step: 0.01 }}
									/>
								</Grid>
								<Grid item xs={4} sm={1.5}>
									<TextField
										select
										label="Período"
										size="small"
										fullWidth
										value={newSegment.ratePeriod || "annual"}
										onChange={(e) =>
											setNewSegment({
												...newSegment,
												ratePeriod: e.target.value as RatePeriod,
											})
										}
									>
										{RATE_PERIODS.map((period) => (
											<MenuItem key={period.value} value={period.value}>
												{period.label}
											</MenuItem>
										))}
									</TextField>
								</Grid>
								<Grid item xs={4} sm={2}>
									<TextField
										select
										label="Capitalización"
										size="small"
										fullWidth
										value={newSegment.capitalizationFrequency || "none"}
										onChange={(e) =>
											setNewSegment({
												...newSegment,
												capitalizationFrequency: e.target.value as CapitalizationFrequency,
											})
										}
									>
										{CAPITALIZATION_OPTIONS.map((cap) => (
											<MenuItem key={cap.value} value={cap.value}>
												{cap.label}
											</MenuItem>
										))}
									</TextField>
								</Grid>
							</>
						) : (
							<>
								<Grid item xs={12} sm={isDailyRate(newSegment.rate) ? 3 : 5}>
									<TextField
										select
										label="Tasa de Interés"
										size="small"
										fullWidth
										value={newSegment.rate || ""}
										onChange={(e) =>
											setNewSegment({
												...newSegment,
												rate: e.target.value,
												// si cambia a una tasa que no soporta CER, limpiar el flag
												cerComparisonEnabled: supportsCERComparison(e.target.value) ? newSegment.cerComparisonEnabled : false,
												// la capitalización dentro del tramo solo aplica a series de interés diario
												capitalizationFrequency: isDailyRate(e.target.value) ? newSegment.capitalizationFrequency : "none",
											})
										}
									>
										{availableRates.map((rate) => (
											<MenuItem key={rate.value} value={rate.value}>
												{rate.label}
												{rate.vigente === false ? " (no vigente)" : ""}
											</MenuItem>
										))}
									</TextField>
								</Grid>
								{isDailyRate(newSegment.rate) && (
									<Grid item xs={12} sm={2}>
										<TextField
											select
											label="Capitalización"
											size="small"
											fullWidth
											value={newSegment.capitalizationFrequency || "none"}
											onChange={(e) =>
												setNewSegment({
													...newSegment,
													capitalizationFrequency: e.target.value as CapitalizationFrequency,
												})
											}
										>
											<MenuItem value="none">Sin capitalización</MenuItem>
											<MenuItem value="annual">Anual (art. 770 CCyC)</MenuItem>
										</TextField>
									</Grid>
								)}
								{isDailyRate(newSegment.rate) && newSegment.capitalizationFrequency === "annual" && (
									<Grid item xs={12} sm={4}>
										<LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="es" localeText={datePickerLocaleText}>
											<DatePicker
												label="Primera capitalización (opcional)"
												value={newSegment.firstCapitalizationDate ? dayjs(newSegment.firstCapitalizationDate, "DD/MM/YYYY") : null}
												onChange={(date: Dayjs | null) =>
													setNewSegment({ ...newSegment, firstCapitalizationDate: date?.format("DD/MM/YYYY") || undefined })
												}
												format="DD/MM/YYYY"
												minDate={newSegment.startDate ? dayjs(newSegment.startDate, "DD/MM/YYYY").add(1, "day") : undefined}
												maxDate={newSegment.endDate ? dayjs(newSegment.endDate, "DD/MM/YYYY") : undefined}
												slotProps={{ textField: { size: "small", fullWidth: true } }}
											/>
										</LocalizationProvider>
									</Grid>
								)}
							</>
						)}

						<Grid item xs={12} sm={3}>
							<Stack direction="row" spacing={1} justifyContent="flex-end">
								{isCalculating === "new" ? (
									<CircularProgress size={24} />
								) : (
									<>
										<Button
											type="button"
											variant="contained"
											size="small"
											onClick={handleSaveNewSegment}
											startIcon={<Calculator size={16} />}
										>
											Agregar
										</Button>
										<Button type="button" variant="outlined" size="small" color="error" onClick={handleCancelNew}>
											Cancelar
										</Button>
									</>
								)}
							</Stack>
						</Grid>
					</Grid>

					{/* Tope y piso del art. 55: solo aparece cuando la tasa elegida es la pasiva BCRA Ley 27.802 */}
					{newSegment.interestType !== "simple" && supportsCERComparison(newSegment.rate) && (
						<Box
							sx={{
								mt: 1.5,
								p: 1.5,
								border: 1,
								borderColor: newSegment.cerComparisonEnabled ? "info.main" : "divider",
								borderRadius: 1,
								bgcolor: newSegment.cerComparisonEnabled ? (theme.palette.mode === "dark" ? "info.darker" : "info.lighter") : "transparent",
								transition: "all 0.2s",
							}}
						>
							<FormControlLabel
								control={
									<Checkbox
										checked={!!newSegment.cerComparisonEnabled}
										onChange={(e) => setNewSegment({ ...newSegment, cerComparisonEnabled: e.target.checked })}
										color="info"
									/>
								}
								label={
									<Stack>
										<Typography variant="body2" fontWeight={600} color="info.main">
											Aplicar tope y piso del art. 55 (Ley 27.802)
										</Typography>
										<Typography variant="caption" color="text.secondary">
											Techo: capital actualizado más 3 % anual. Piso: 67 % del techo. El interés efectivo del tramo se acota al rango.
										</Typography>
									</Stack>
								}
							/>
							{newSegment.cerComparisonEnabled && (
								<TextField
									select
									fullWidth
									size="small"
									label="Índice del tope"
									value={newSegment.topeCriterion || "ipc"}
									onChange={(e) => setNewSegment({ ...newSegment, topeCriterion: e.target.value as CriterioTopeArt55 })}
									helperText="La ley nombra el IPC del INDEC; la calculadora del BCRA usa CER. El IPC se publica desde mayo de 2016."
									sx={{ mt: 1 }}
								>
									{TOPE_ART55_OPCIONES.map((o) => (
										<MenuItem key={o.value} value={o.value}>
											{o.label}
										</MenuItem>
									))}
								</TextField>
							)}
						</Box>
					)}

					{newSegment.interestType !== "simple" && describirSerie(rateInfo(newSegment.rate)) && (
						<Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
							{describirSerie(rateInfo(newSegment.rate))}
						</Typography>
					)}

					{newSegment.interestType !== "simple" && newSegment.capitalizationFrequency === "annual" && (
						<Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
							Los intereses se capitalizan cada 365 días (criterio de las calculadoras del CPACF), desde la primera capitalización indicada
							(por ejemplo, la notificación de la demanda) o, si no la indicás, desde el inicio del tramo.
						</Typography>
					)}

					{newSegment.interestType !== "simple" && rateInfo(newSegment.rate)?.vigente === false && (
						<Alert severity="warning" sx={{ mt: 1.5 }}>
							{rateInfo(newSegment.rate)?.avisoVigencia || "Esta tasa no está vigente."}
						</Alert>
					)}

					{/* Mostrar información adicional del capital */}
					{(newSegment.rate || newSegment.interestType === "simple") && (
						<Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
							Capital para este tramo: {formatCurrency(getCapitalForSegment(segments.length))}
							{capitalizeInterest && segments.length > 0 && " (capitalizado)"}
							{newSegment.interestType === "simple" &&
								newSegment.startDate &&
								newSegment.endDate &&
								` | Días: ${calculateDaysBetween(newSegment.startDate, newSegment.endDate)}`}
						</Typography>
					)}
				</Card>
			</Collapse>

			{/* Botón agregar tramo */}
			{!isAddingNew && (
				<Button
					variant="outlined"
					startIcon={<Add />}
					onClick={handleAddSegment}
					disabled={disabled || segments.length >= MAX_SEGMENTS}
					fullWidth
				>
					{segments.length === 0 ? "Agregar primer tramo" : "Agregar otro tramo"}
				</Button>
			)}

			{/* Mensaje de límite */}
			{segments.length >= MAX_SEGMENTS && (
				<Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block", textAlign: "center" }}>
					Se ha alcanzado el límite máximo de {MAX_SEGMENTS} tramos
				</Typography>
			)}

			{/* Información cuando no hay tramos */}
			{segments.length === 0 && !isAddingNew && (
				<Typography variant="body2" color="text.secondary" sx={{ mt: 2, textAlign: "center" }}>
					No hay tramos de intereses. Haga clic en el botón para agregar el primer tramo.
				</Typography>
			)}
		</Box>
	);
};

export default InterestSegmentsManager;
