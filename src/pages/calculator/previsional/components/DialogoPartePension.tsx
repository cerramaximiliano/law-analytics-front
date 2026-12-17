import React, { useEffect, useState } from "react";

// material-ui
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Radio, RadioGroup, Typography } from "@mui/material";

// project-imports
import { ClavePartePension, PartePension, partesDelReparto, RepartoDerechohabientes } from "services/haberCajaService";

const pesos = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2 }).format(n);
const pct = (n: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n);

interface Props {
	open: boolean;
	reparto: RepartoDerechohabientes | null;
	onClose: () => void;
	/** La parte que se lleva al retroactivo. */
	onElegir: (parte: PartePension & { importe: number }) => void;
}

/**
 * Pensión directa con derechohabientes: ANSES liquida un beneficio por cada uno, así que el retroactivo se hace por parte.
 * Pide elegir cuál se lleva (un cónyuge o conviviente, un hijo o el total); no hay opción por defecto.
 */
export default function DialogoPartePension({ open, reparto, onClose, onElegir }: Props) {
	const partes = partesDelReparto(reparto);
	const [clave, setClave] = useState<ClavePartePension | "">("");
	useEffect(() => {
		if (open) setClave("");
	}, [open]);
	const elegida = partes.find((p) => p.clave === clave) || null;
	return (
		<Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth aria-labelledby="parte-pension-titulo">
			<DialogTitle id="parte-pension-titulo">¿Qué parte de la pensión llevás al retroactivo?</DialogTitle>
			<DialogContent>
				<Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
					ANSES liquida un beneficio por cada derechohabiente, con su porcentaje de la misma base. El retroactivo se arma con la serie
					mensual de la parte que elijas y queda anotado cuál fue: hacé un retroactivo por cada parte.
				</Typography>
				<RadioGroup value={clave} onChange={(e) => setClave(e.target.value as ClavePartePension)} aria-label="Parte de la pensión">
					{partes.map((p) => (
						<FormControlLabel
							key={p.clave}
							value={p.clave}
							control={<Radio />}
							label={`${p.etiqueta} — ${pct(p.porcentaje)} % — ${pesos(p.importe)}`}
						/>
					))}
				</RadioGroup>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose} color="secondary">
					Cancelar
				</Button>
				<Button variant="contained" disabled={!elegida} onClick={() => elegida && onElegir(elegida)}>
					Usar esta parte
				</Button>
			</DialogActions>
		</Dialog>
	);
}
