// Detalle del haber reajustado en pantalla: el análisis del reajuste de la PBU (la demostración del 15 % como la imprime
// BlueCorp) y el detalle de los aportes autónomos reajustados (Volonté por período, posteriores a junio de 1994, moratoria y el
// promedio ponderado). Lo mismo sale en el PDF del reajustado (HaberCajaPDF).
import React from "react";
import {
	Accordion,
	AccordionDetails,
	AccordionSummary,
	Box,
	Chip,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	Typography,
} from "@mui/material";
import { ArrowDown2 } from "iconsax-react";
import type { AnalisisPbu, AutonomosReajustados } from "services/haberReajustadoService";
import type { ReajusteMotorPdf } from "components/calculator/HaberCajaPDF";
import { parrafosConfiscatoriedades } from "utils/confiscatoriedades";

const num = (n: number | null | undefined, dec = 2) =>
	typeof n === "number" && isFinite(n) ? n.toLocaleString("es-AR", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : "-";
const mes = (p?: string | null) => (p && /^\d{4}-\d{2}/.test(p) ? `${p.slice(5, 7)}/${p.slice(0, 4)}` : p || "-");

const TRAMO: Record<string, string> = {
	volonte: "Aportes de la ley 18.037 (Volonté)",
	posteriores: "Aportes posteriores a junio de 1994",
	moratoria: "Meses de moratoria",
};

const Seccion = ({ titulo, chip, children }: { titulo: string; chip?: React.ReactNode; children: React.ReactNode }) => (
	<Accordion disableGutters variant="outlined" sx={{ mt: 1.5, "&:before": { display: "none" } }}>
		<AccordionSummary expandIcon={<ArrowDown2 size={16} />}>
			<Typography variant="subtitle2" sx={{ mr: 1 }}>
				{titulo}
			</Typography>
			{chip}
		</AccordionSummary>
		<AccordionDetails>{children}</AccordionDetails>
	</Accordion>
);

const TablaLarga = ({ cabecera, filas }: { cabecera: string[]; filas: React.ReactNode[] }) => (
	<TableContainer sx={{ maxHeight: 360, mt: 1 }}>
		<Table size="small" stickyHeader>
			<TableHead>
				<TableRow>
					{cabecera.map((c, i) => (
						<TableCell key={c} align={i === 0 ? "left" : "right"}>
							{c}
						</TableCell>
					))}
				</TableRow>
			</TableHead>
			<TableBody>{filas}</TableBody>
		</Table>
	</TableContainer>
);

export const AnalisisPbuDetalle = ({ analisis }: { analisis: AnalisisPbu }) => (
	<Seccion
		titulo="Análisis del reajuste de la PBU"
		chip={
			analisis.resultado ? (
				<Chip size="small" color={analisis.resultado === "se reajusta" ? "success" : "default"} label={analisis.resultado} />
			) : null
		}
	>
		<Typography variant="body2" color="text.secondary">
			{analisis.textoCriterio ||
				(analisis.imprimeBlueCorp === false
					? "El criterio elegido no reajusta la PBU: la demostración se muestra igual, para ver cuánto pesa su reajuste en el haber."
					: "La PBU se reajusta siempre, sin comparar contra el 15 %.")}
		</Typography>
		<Table size="small" sx={{ mt: 1, maxWidth: 520 }} aria-label="Reajuste del MOPRE para la PBU">
			<TableBody>
				{(analisis.lineas || []).map((l) => (
					<TableRow key={l.etiqueta}>
						<TableCell>{l.etiqueta}</TableCell>
						<TableCell align="right">
							{l.tipo === "porcentaje" ? `${num(l.valor * 100, 1)} %` : l.tipo === "coeficiente" ? num(l.valor, 5) : num(l.valor)}
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
		{analisis.textoComparacion && (
			<Typography variant="body2" sx={{ mt: 1.5 }}>
				{analisis.textoComparacion}
			</Typography>
		)}
		{analisis.texto && (
			<Typography variant="body2" sx={{ mt: 1 }}>
				{analisis.texto}
			</Typography>
		)}
		<Typography variant="body2" sx={{ mt: 1, fontWeight: 600 }}>
			PBU del haber reajustado: {num(analisis.pbuAplicada)}
		</Typography>
	</Seccion>
);

export const AutonomosReajustadosDetalle = ({ autonomos }: { autonomos: AutonomosReajustados }) => {
	const v = autonomos.volonte?.filas?.length ? autonomos.volonte : null;
	const p = autonomos.posteriores?.filas?.length || autonomos.posteriores?.tramos?.length ? autonomos.posteriores : null;
	const m = autonomos.moratoria?.filas?.length || autonomos.moratoria?.tramos?.length ? autonomos.moratoria : null;
	const pond = autonomos.ponderado?.tramos?.length ? autonomos.ponderado : null;
	if (!v && !p && !m) return null;
	const tramos = (lista: { desde: string; hasta: string; categoria: string; meses: number; renta: number }[]) =>
		lista.map((t) => (
			<TableRow key={t.desde}>
				<TableCell>
					{mes(t.desde)} a {mes(t.hasta)}
				</TableCell>
				<TableCell align="right">{t.categoria}</TableCell>
				<TableCell align="right">{t.meses}</TableCell>
				<TableCell align="right">{num(t.renta)}</TableCell>
			</TableRow>
		));
	return (
		<Seccion titulo="Detalle de aportes autónomos reajustados" chip={<Chip size="small" label={`R ${num(autonomos.R ?? pond?.R)}`} />}>
			{pond && (
				<>
					<Typography variant="body2" color="text.secondary">
						R es el promedio ponderado por meses de cada tramo: {num(pond.suma)} / {pond.meses} = {num(pond.R)}.
					</Typography>
					<Table size="small" sx={{ mt: 1, maxWidth: 640 }}>
						<TableHead>
							<TableRow>
								<TableCell>Tramo</TableCell>
								<TableCell align="right">Meses</TableCell>
								<TableCell align="right">Promedio</TableCell>
								<TableCell align="right">Producto</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{pond.tramos.map((t) => (
								<TableRow key={t.nombre}>
									<TableCell>{TRAMO[t.nombre] || t.nombre}</TableCell>
									<TableCell align="right">{t.meses}</TableCell>
									<TableCell align="right">{num(t.R)}</TableCell>
									<TableCell align="right">{num(t.producto)}</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</>
			)}
			{v && (
				<Box sx={{ mt: 2 }}>
					<Typography variant="subtitle2">Aportes en relación con el haber mínimo (Volonté)</Typography>
					<Typography variant="body2" color="text.secondary">
						Coeficiente {num(v.coeficiente, 4)} ({num(v.sumaCantidad)} / {v.meses} meses) por el haber mínimo de {num(v.haberMinimo)} = R{" "}
						{num(v.R)}. Los meses en gris quedan fuera del cómputo.
					</Typography>
					<TablaLarga
						cabecera={["Período", "Categoría", "Monto", "Mínimo", "Relación", "Cantidad"]}
						filas={(v.filas || []).map((x) => (
							<TableRow key={x.periodo} sx={x.incluida ? undefined : { "& td": { color: "text.disabled" } }}>
								<TableCell>{mes(x.periodo)}</TableCell>
								<TableCell align="right">{x.categoria}</TableCell>
								<TableCell align="right">{num(x.monto)}</TableCell>
								<TableCell align="right">{num(x.minimo)}</TableCell>
								<TableCell align="right">{num(x.relacion, 4)}</TableCell>
								<TableCell align="right">{num(x.cantidad, 4)}</TableCell>
							</TableRow>
						))}
					/>
				</Box>
			)}
			{p && (
				<Box sx={{ mt: 2 }}>
					<Typography variant="subtitle2">Aportes posteriores a junio de 1994</Typography>
					<Typography variant="body2" color="text.secondary">
						Promedio {num(p.R)} ({num(p.suma)} / {p.meses}).
						{p.actisCaporale
							? ` Actis Caporale: si el actualizado supera la renta de la categoría en la caja por menos del 15 %, se computa la renta de la caja (${
									p.topeadas || 0
							  } meses, en rojo).`
							: ""}
					</Typography>
					{(p.filas || []).length > 0 ? (
						<TablaLarga
							cabecera={["Período", "Categoría", "Monto", "Coeficiente", "Actualizado", "Renta caja", "Computado"]}
							filas={(p.filas || []).map((x) => (
								<TableRow key={x.periodo}>
									<TableCell>{mes(x.periodo)}</TableCell>
									<TableCell align="right">{x.categoria}</TableCell>
									<TableCell align="right">{num(x.monto)}</TableCell>
									<TableCell align="right">{num(x.coeficiente, 4)}</TableCell>
									<TableCell align="right">{num(x.actualizado)}</TableCell>
									<TableCell align="right">{num(x.rentaCaja)}</TableCell>
									<TableCell align="right" sx={x.computado < x.actualizado ? { color: "error.main" } : undefined}>
										{num(x.computado)}
									</TableCell>
								</TableRow>
							))}
						/>
					) : (
						<TablaLarga cabecera={["Período", "Categoría", "Meses", "Renta ANSES"]} filas={tramos(p.tramos || [])} />
					)}
				</Box>
			)}
			{m && (
				<Box sx={{ mt: 2 }}>
					<Typography variant="subtitle2">Meses de moratoria (no se actualizan)</Typography>
					{(m.filas || []).length > 0 ? (
						<TablaLarga
							cabecera={["Período", "Categoría", "Valor", "Origen"]}
							filas={(m.filas || []).map((x) => (
								<TableRow key={x.periodo}>
									<TableCell>{mes(x.periodo)}</TableCell>
									<TableCell align="right">{x.categoria}</TableCell>
									<TableCell align="right">{num(x.valor)}</TableCell>
									<TableCell align="right">{x.origen === "junio1994" ? "renta de junio de 1994" : "renta histórica"}</TableCell>
								</TableRow>
							))}
						/>
					) : (
						<TablaLarga cabecera={["Período", "Categoría", "Meses", "Renta ANSES"]} filas={tramos(m.tramos || [])} />
					)}
				</Box>
			)}
		</Seccion>
	);
};

/** «Análisis de confiscatoriedades», como la hoja de resultados de BlueCorp: va abierto, debajo de la tabla del reajuste. */
export const ConfiscatoriedadesDetalle = ({ reajuste }: { reajuste: ReajusteMotorPdf }) => {
	const parrafos = parrafosConfiscatoriedades(reajuste);
	if (!parrafos.length) return null;
	return (
		<Box sx={{ mt: 2 }} data-testid="confiscatoriedades">
			<Typography variant="subtitle2">Análisis de confiscatoriedades</Typography>
			{parrafos.map((t, i) => (
				<Typography key={i} variant="body2" sx={{ mt: 0.75 }} color={/haber mensual máximo/.test(t) ? "warning.main" : undefined}>
					{t}
				</Typography>
			))}
		</Box>
	);
};
