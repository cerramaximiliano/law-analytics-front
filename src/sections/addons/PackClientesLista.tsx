/**
 * Quiénes ocupan los lugares del Pack Previsional: cada cliente vinculado a Mi ANSES con su carpeta, estado y última
 * lectura, y los lugares que siguen ocupados por un cliente ya desvinculado. Va plegada dentro de la tarjeta del pack.
 * Solo la recibe el titular del pack; no muestra CUIL ni datos de la persona, solo el nombre de la carpeta.
 */

import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, Collapse, Link, Stack, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { ArrowDown2, ArrowUp2 } from "iconsax-react";

import type { PackCliente } from "api/anses";

const fecha = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "numeric" }) : null);

const MOTIVO: Record<string, string> = {
	clave_rechazada: "Clave rechazada: hay que actualizarla",
	segundo_factor: "ANSES pide un código adicional",
	validar_contacto: "El titular tiene que validar sus datos en Mi ANSES",
	carpeta_archivada: "En pausa: la carpeta está archivada",
	carpeta_en_papelera: "En pausa: la carpeta está en la papelera",
	sin_carpeta: "En pausa: la carpeta ya no existe",
	sin_pack: "En pausa: sin lugar en el pack",
};

export function estadoCliente(c: PackCliente): string {
	if (c.tipo === "retenido") return "Desvinculado";
	if (c.motivo && MOTIVO[c.motivo]) return MOTIVO[c.motivo];
	if (c.estado === "leyendo") return "Leyendo ahora";
	if (c.estado === "pendiente") return "Esperando la primera lectura";
	const f = fecha(c.ultimaLectura);
	return f ? `Última lectura: ${f}` : "Al día";
}

/** Texto del lugar: hasta cuándo lo ocupa aunque se desvincule. */
export function lugarCliente(c: PackCliente): string | null {
	const f = fecha(c.lugarHasta);
	if (!f) return null;
	return c.tipo === "retenido" ? `Ocupa su lugar hasta el ${f}` : `Si lo desvinculás, el lugar se libera el ${f}`;
}

export default function PackClientesLista({ clientes }: { clientes: PackCliente[] }) {
	const theme = useTheme();
	const [abierta, setAbierta] = useState(false);
	if (!clientes.length) return null;
	const atencion = clientes.filter((c) => c.estado === "atencion").length;
	const color = (c: PackCliente) =>
		c.estado === "atencion" ? theme.palette.warning.main : c.estado === "al_dia" ? theme.palette.success.main : theme.palette.text.disabled;
	return (
		<Box data-testid="pack-clientes">
			<Link
				component="button"
				type="button"
				underline="hover"
				variant="caption"
				onClick={() => setAbierta((v) => !v)}
				aria-expanded={abierta}
				sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, fontWeight: 600 }}
			>
				{abierta ? "Ocultar clientes" : "Ver clientes"}
				{atencion > 0 && !abierta ? ` · ${atencion} para revisar` : ""}
				{abierta ? <ArrowUp2 size={12} /> : <ArrowDown2 size={12} />}
			</Link>
			<Collapse in={abierta} unmountOnExit>
				<Stack
					component="ul"
					spacing={0}
					sx={{ listStyle: "none", m: 0, mt: 0.75, p: 0, maxHeight: 264, overflowY: "auto", borderTop: 1, borderColor: "divider" }}
				>
					{clientes.map((c, i) => {
						const lugar = lugarCliente(c);
						const nombre = c.carpeta || (c.tipo === "retenido" ? "Cliente desvinculado" : "Carpeta sin nombre");
						return (
							<Box
								component="li"
								key={`${c.folderId || "x"}-${i}`}
								data-testid="pack-cliente"
								sx={{ py: 0.75, borderBottom: 1, borderColor: "divider", display: "flex", gap: 1, alignItems: "flex-start", minWidth: 0 }}
							>
								<Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: color(c), mt: "7px", flexShrink: 0 }} />
								<Box sx={{ minWidth: 0, flex: 1 }}>
									{c.folderId && c.carpeta && c.tipo === "vinculado" ? (
										<Link
											component={RouterLink}
											to={`/apps/folders/details/${c.folderId}`}
											underline="hover"
											color="text.primary"
											variant="body2"
											noWrap
											sx={{ display: "block", fontWeight: 500 }}
										>
											{nombre}
										</Link>
									) : (
										<Typography variant="body2" noWrap color={c.tipo === "retenido" ? "text.secondary" : "text.primary"}>
											{nombre}
										</Typography>
									)}
									<Typography variant="caption" color="text.secondary" component="div">
										{estadoCliente(c)}
										{lugar ? ` · ${lugar}` : ""}
									</Typography>
								</Box>
							</Box>
						);
					})}
				</Stack>
			</Collapse>
		</Box>
	);
}
