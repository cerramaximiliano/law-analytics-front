import React, { useMemo } from "react";

// material-ui
import { Box, Chip, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";

// project-imports
import { HaberCajaResultado } from "services/haberCajaService";
import { MARCA_REGLA_DISTINTA, NOTA_REGLAS, aritmeticaComponentes, serviciosComputados, valorDeRegla } from "utils/haberCajaAritmetica";

const pesos = (n: number | null | undefined) =>
	n === null || n === undefined
		? "-"
		: new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2 }).format(n);
const entero = (n: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n);
/** Meses como «25 a 4 m». */
const enAnios = (meses: number) => {
	const m = Math.floor(meses);
	const a = Math.floor(m / 12);
	const resto = m % 12;
	return a ? `${a} a${resto ? ` ${resto} m` : ""}` : `${resto} m`;
};

/**
 * Detalle del cálculo del haber de caja, en el orden del informe de BlueCorp: la cuenta de la PBU, la PC y la PAP, los
 * servicios computados y las reglas aplicadas con su norma. Todo sale de la respuesta del hub; no recalcula.
 */
export default function HaberCajaDetalle({ resultado: r }: { resultado: HaberCajaResultado }) {
	const cuentas = useMemo(() => aritmeticaComponentes(r), [r]);
	const servicios = useMemo(() => serviciosComputados(r), [r]);
	const reglas = r.reglas || [];
	if (!cuentas.length && !servicios.length && !reglas.length) return null;

	return (
		<Box sx={{ mt: 3 }} data-testid="detalle-calculo">
			<Typography variant="h5" sx={{ mb: 0.5 }}>
				Detalle del cálculo
			</Typography>
			<Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
				Cómo se llega a cada componente del haber, con los valores que usó el cálculo.
			</Typography>

			{cuentas.length > 0 && (
				<Stack spacing={1.5}>
					{cuentas.map((c) => (
						<Paper variant="outlined" sx={{ p: 2 }} key={c.componente} data-testid={`cuenta-${c.componente}`}>
							<Stack direction="row" justifyContent="space-between" alignItems="baseline" spacing={2}>
								<Typography variant="subtitle1">{c.componente}</Typography>
								<Typography variant="subtitle1" sx={{ fontVariantNumeric: "tabular-nums" }}>
									{pesos(c.valor)}
								</Typography>
							</Stack>
							<Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
								{c.pasos.map((p, i) => (
									<Typography component="li" variant="body2" key={i} sx={{ fontVariantNumeric: "tabular-nums" }}>
										{p}
									</Typography>
								))}
							</Box>
							{c.nota && (
								<Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.75 }}>
									{c.nota}
								</Typography>
							)}
						</Paper>
					))}
				</Stack>
			)}

			{servicios.length > 0 && (
				<Box sx={{ mt: 2.5 }}>
					<Typography variant="subtitle1" sx={{ mb: 1 }}>
						Servicios computados
					</Typography>
					<TableContainer component={Paper} variant="outlined">
						<Table size="small" aria-label="Servicios computados">
							<TableHead>
								<TableRow>
									<TableCell>Clase</TableCell>
									<TableCell align="right">Antes de 7/1994</TableCell>
									<TableCell align="right">Después de 7/1994</TableCell>
								</TableRow>
							</TableHead>
							<TableBody>
								{servicios.map((f) => (
									<TableRow key={f.clase}>
										<TableCell>{f.clase}</TableCell>
										<TableCell align="right">{f.antes ? `${entero(f.antes)} meses (${enAnios(f.antes)})` : "-"}</TableCell>
										<TableCell align="right">{f.despues ? `${entero(f.despues)} meses (${enAnios(f.despues)})` : "-"}</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</TableContainer>
					{r.anios && (
						<Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
							Años para la PBU: {entero(r.anios.pbu)}. Años para la PC: {entero(r.anios.N1computados ?? r.anios.N1)}
							{r.anios.N1computados !== undefined && r.anios.N1computados !== r.anios.N1
								? ` (de ${entero(r.anios.N1)}; el máximo es 35)`
								: ""}
							. Años para la PAP: {entero(r.anios.N2)}.
						</Typography>
					)}
				</Box>
			)}

			{reglas.length > 0 && (
				<Box sx={{ mt: 2.5 }}>
					<Typography variant="subtitle1" sx={{ mb: 0.5 }}>
						Reglas aplicadas
					</Typography>
					<Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
						{NOTA_REGLAS}
					</Typography>
					<TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 360 }}>
						<Table size="small" stickyHeader aria-label="Reglas aplicadas">
							<TableHead>
								<TableRow>
									<TableCell>Regla</TableCell>
									<TableCell>Norma</TableCell>
									<TableCell>Valor</TableCell>
								</TableRow>
							</TableHead>
							<TableBody>
								{reglas.map((g) => (
									<TableRow key={g.id}>
										<TableCell>{g.nombre}</TableCell>
										<TableCell sx={{ color: "text.secondary" }}>{g.norma}</TableCell>
										<TableCell sx={{ whiteSpace: "nowrap" }}>
											{valorDeRegla(g.valor)}
											{g.apartaDeNorma && <Chip label={MARCA_REGLA_DISTINTA[0].toUpperCase() + MARCA_REGLA_DISTINTA.slice(1)} size="small" color="warning" variant="outlined" sx={{ ml: 1 }} />}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</TableContainer>
				</Box>
			)}
		</Box>
	);
}
