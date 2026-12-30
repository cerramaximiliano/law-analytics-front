import React, { useEffect } from "react";
import {
	Box,
	CircularProgress,
	FormControl,
	FormHelperText,
	InputLabel,
	MenuItem,
	Select,
	Stack,
	Typography,
	Button,
	Checkbox,
	Divider,
	FormControlLabel,
	Grid,
	IconButton,
} from "@mui/material";
import { Add, PercentageCircle, Trash } from "iconsax-react";
import DateInputField from "components/UI/DateInputField";
import NumberField from "components/UI/NumberField";
import { useFormikContext } from "formik";
import { useSelector, dispatch } from "store";
import AvisoTasasSinCargar from "components/calculator/AvisoTasasSinCargar";
import { getInterestRates } from "store/reducers/interestRates";
import { OPCIONES_BONO, TIPOS_PAGO, TRATAMIENTOS_BONO } from "services/previsionalService";

interface FifthFormProps {
	formField: any;
}

export default function FifthForm({ formField }: FifthFormProps) {
	const { tasaInteresSentencia } = formField;

	const { values, setFieldValue, errors, touched } = useFormikContext<any>();
	const userId = useSelector((state: any) => state.auth.user?._id);
	const { rates, isLoading, isInitialized } = useSelector((state: any) => state.interestRates);

	// Cargar tasas si no están en el store
	useEffect(() => {
		if (userId && !isInitialized) {
			dispatch(getInterestRates(userId));
		}
	}, [userId, isInitialized]);

	const hasError = !!(touched[tasaInteresSentencia.name] && errors[tasaInteresSentencia.name]);

	// El retroactivo sólo admite tasas de interés: índice acumulado (pasiva BCRA) o tasa diaria
	// sumada (activas, pasivas, BADLAR, TAMAR, TM20). Los índices de actualización de capital
	// (CER, ICL, UVA, UVI, IPC, RIPTE, inflación mensual) el hub los rechaza con 400 "La tasa X
	// (indexado) no se puede usar en el retroactivo" — un usuario eligió CER y chocó con eso
	// (2026-10-16). Si el listado no trae tipoIndice (server viejo) no se filtra.
	const TIPOS_APLICABLES = ["interesDiario", "porcentajeAcumulado"];
	const tasasAplicables: { label: string; value: string; tipoIndice?: string }[] = rates.some((r: { tipoIndice?: string }) => r.tipoIndice)
		? rates.filter((r: { tipoIndice?: string }) => TIPOS_APLICABLES.includes(r.tipoIndice || ""))
		: rates;
	const seleccionNoAplicable =
		!!values[tasaInteresSentencia.name] && !tasasAplicables.some((r) => r.value === values[tasaInteresSentencia.name]);

	return (
		<>
			<Typography variant="h5" gutterBottom sx={{ mb: 0.5 }}>
				Tasa de Interés de Sentencia
			</Typography>
			<Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
				Seleccione la tasa de interés aplicable a la sentencia para el cálculo retroactivo previsional.
			</Typography>

			<AvisoTasasSinCargar />
			{isLoading && !isInitialized ? (
				<Stack direction="row" spacing={2} alignItems="center" sx={{ py: 4 }}>
					<CircularProgress size={20} />
					<Typography variant="body2" color="text.secondary">
						Cargando tasas disponibles…
					</Typography>
				</Stack>
			) : (
				<Box sx={{ maxWidth: 480 }}>
					<InputLabel sx={{ mb: 0.5 }}>{tasaInteresSentencia.label} *</InputLabel>
					<FormControl fullWidth error={hasError}>
						<Select
							value={values[tasaInteresSentencia.name]}
							onChange={(e) => setFieldValue(tasaInteresSentencia.name, e.target.value)}
							displayEmpty
							startAdornment={
								<Box sx={{ mr: 1, display: "flex", alignItems: "center", color: "text.secondary" }}>
									<PercentageCircle size={18} />
								</Box>
							}
						>
							<MenuItem value="" disabled>
								<Typography color="text.secondary">Seleccione una tasa</Typography>
							</MenuItem>
							{tasasAplicables.map((rate: { label: string; value: string }) => (
								<MenuItem key={rate.value} value={rate.value}>
									{rate.label}
								</MenuItem>
							))}
						</Select>
						{hasError && <FormHelperText>{errors[tasaInteresSentencia.name] as string}</FormHelperText>}
						{seleccionNoAplicable && (
							<FormHelperText error>
								La tasa guardada es un índice de actualización y no se puede usar en el retroactivo. Elegí una tasa de interés.
							</FormHelperText>
						)}
					</FormControl>
				</Box>
			)}

			<Divider sx={{ my: 3 }} />

			<FormControlLabel
				control={<Checkbox checked={values.sac !== false} onChange={(e) => setFieldValue("sac", e.target.checked)} />}
				label="Incluir las diferencias de SAC (junio y diciembre, proporcional en el semestre de inicio)"
			/>

			<Typography variant="h6" sx={{ mt: 3, mb: 0.5 }}>
				Refuerzos previsionales
			</Typography>
			<Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
				Bonos, subsidios y ayudas que el Poder Ejecutivo otorgó algunos meses: pagos únicos entre 2004 y 2016, subsidios desde 12/2019,
				refuerzos de 2022–23 y bonos extraordinarios desde 2024. Cada decreto fija a quién alcanza: a todos, solo al haber mínimo o hasta un
				tope con importe decreciente. No integran el haber ni se mueven con la movilidad. Es la pregunta «¿Considera los Refuerzos
				Previsionales?» de BlueCorp.
			</Typography>
			<Grid container spacing={2} sx={{ maxWidth: 720 }}>
				<Grid item xs={12} sm={6}>
					<InputLabel sx={{ mb: 0.5 }}>¿Considera los refuerzos previsionales?</InputLabel>
					<FormControl fullWidth>
						<Select value={values.bono || "no"} onChange={(e) => setFieldValue("bono", e.target.value)}>
							{OPCIONES_BONO.map((o) => (
								<MenuItem key={o.value} value={o.value}>
									{o.label}
								</MenuItem>
							))}
						</Select>
					</FormControl>
				</Grid>
				{values.bono && values.bono !== "no" && (
					<Grid item xs={12} sm={6}>
						<InputLabel sx={{ mb: 0.5 }}>Cómo se liquidan</InputLabel>
						<FormControl fullWidth>
							<Select value={values.bonoTratamiento || "decreto"} onChange={(e) => setFieldValue("bonoTratamiento", e.target.value)}>
								{TRATAMIENTOS_BONO.map((o) => (
									<MenuItem key={o.value} value={o.value}>
										{o.label}
									</MenuItem>
								))}
							</Select>
						</FormControl>
					</Grid>
				)}
				{values.bono && values.bono !== "no" && (
					<Grid item xs={12}>
						<FormControlLabel
							control={
								<Checkbox
									checked={values.bonoSubsidios2019y2021 !== false}
									onChange={(e) => setFieldValue("bonoSubsidios2019y2021", e.target.checked)}
								/>
							}
							label="Contar los subsidios de 12/2019, 4/2021, 5/2021 y 8/2021"
						/>
						<Typography variant="caption" color="text.secondary" display="block" sx={{ ml: 4 }}>
							Son los subsidios extraordinarios de los decretos 73/2019 (pago de diciembre de 2019), 218/2021 (abril y mayo de 2021) y
							481/2021 (agosto de 2021). Por los decretos corresponden a los haberes que no superan el tope, y figuran en los recibos.
							BlueCorp no los incluye aunque se cuenten los refuerzos: destildá esta opción si necesitás que el resultado coincida con una
							liquidación hecha con ese programa.
						</Typography>
					</Grid>
				)}
			</Grid>

			<Typography variant="h6" sx={{ mt: 3, mb: 0.5 }}>
				Pagos de retroactivo y a cuenta
			</Typography>
			<Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
				En el mes de cada pago se corta la liquidación: lo adeudado hasta ese mes se trae con intereses, el pago se imputa primero a
				intereses y después a capital, y el saldo que queda (capital e intereses impagos) sigue devengando como capital hasta el pago
				siguiente o la fecha de cierre. Las diferencias de los meses posteriores se liquidan aparte.
			</Typography>
			<FormControlLabel
				sx={{ mb: 0.5 }}
				control={
					<Checkbox
						checked={values.capitalizarInteresImpago !== false}
						onChange={(e) => setFieldValue("capitalizarInteresImpago", e.target.checked)}
					/>
				}
				label="Capitalizar el interés que un pago no alcanza a cubrir"
			/>
			<Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 2 }}>
				Art. 770 inc. c del Código Civil y Comercial: procede cuando hay liquidación aprobada, el juez mandó pagar y la demandada quedó en
				mora. Si lo destildás, solo el saldo de capital sigue devengando intereses y el interés impago queda como interés.
			</Typography>
			<Stack spacing={1.5}>
				{(values.pagosACuenta || []).map((p: any, i: number) => (
					<Grid container spacing={2} key={i} alignItems="flex-end">
						<Grid item xs={12} sm={3}>
							<DateInputField name={`pagosACuenta.${i}.fecha`} />
						</Grid>
						<Grid item xs={12} sm={4}>
							<InputLabel sx={{ mb: 0.5 }}>Tipo</InputLabel>
							<FormControl fullWidth>
								<Select value={p?.tipo || "administrativo"} onChange={(e) => setFieldValue(`pagosACuenta.${i}.tipo`, e.target.value)}>
									{TIPOS_PAGO.map((o) => (
										<MenuItem key={o.value} value={o.value}>
											{o.label}
										</MenuItem>
									))}
								</Select>
							</FormControl>
						</Grid>
						<Grid item xs={10} sm={4}>
							<NumberField
								thousandSeparator=","
								allowNegative={false}
								decimalScale={2}
								fixedDecimalScale
								fullWidth
								placeholder="0,00"
								name={`pagosACuenta.${i}.importe`}
								InputProps={{ startAdornment: "$" }}
							/>
						</Grid>
						<Grid item xs={2} sm={1}>
							<IconButton
								color="error"
								onClick={() =>
									setFieldValue(
										"pagosACuenta",
										values.pagosACuenta.filter((__: any, j: number) => j !== i),
									)
								}
							>
								<Trash size={18} />
							</IconButton>
						</Grid>
					</Grid>
				))}
			</Stack>
			<Button
				sx={{ mt: 1.5 }}
				size="small"
				variant="outlined"
				startIcon={<Add size={16} />}
				onClick={() => setFieldValue("pagosACuenta", [...(values.pagosACuenta || []), { fecha: "", importe: "", tipo: "administrativo" }])}
			>
				Agregar pago
			</Button>
		</>
	);
}
