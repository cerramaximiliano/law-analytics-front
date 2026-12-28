import { ReactNode, useCallback, useRef, useState } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from "@mui/material";

export interface PedidoConfirmacion {
	titulo: string;
	texto: ReactNode;
	/** Consecuencias, una por renglón (qué queda fijo, qué se puede variar, qué se guarda). */
	puntos?: string[];
	aceptar?: string;
	cancelar?: string;
}

/**
 * Confirmación antes de un cálculo que usa un caso o que reemplaza el guardado anterior.
 * `const [confirmar, dialogo] = useConfirmacion()`: `await confirmar({...})` devuelve true si la persona acepta; `dialogo`
 * va en el render.
 */
export default function useConfirmacion(): [(p: PedidoConfirmacion) => Promise<boolean>, ReactNode] {
	const [pedido, setPedido] = useState<PedidoConfirmacion | null>(null);
	const resolver = useRef<((ok: boolean) => void) | null>(null);
	const confirmar = useCallback(
		(p: PedidoConfirmacion) =>
			new Promise<boolean>((ok) => {
				resolver.current?.(false);
				resolver.current = ok;
				setPedido(p);
			}),
		[],
	);
	const cerrar = (ok: boolean) => {
		resolver.current?.(ok);
		resolver.current = null;
		setPedido(null);
	};
	const dialogo = (
		<Dialog open={!!pedido} onClose={() => cerrar(false)} maxWidth="xs" fullWidth data-testid="confirmar-caso">
			<DialogTitle>{pedido?.titulo}</DialogTitle>
			<DialogContent>
				<DialogContentText component="div" sx={{ color: "text.primary" }}>
					{pedido?.texto}
					{!!pedido?.puntos?.length && (
						<Box component="ul" sx={{ m: 0, mt: 1.25, pl: 2.5, color: "text.secondary", "& li + li": { mt: 0.5 } }}>
							{pedido.puntos.map((p) => (
								<li key={p}>{p}</li>
							))}
						</Box>
					)}
				</DialogContentText>
			</DialogContent>
			<DialogActions sx={{ px: 3, pb: 2 }}>
				<Button color="secondary" onClick={() => cerrar(false)} sx={{ textTransform: "none" }}>
					{pedido?.cancelar || "Cancelar"}
				</Button>
				<Button variant="contained" onClick={() => cerrar(true)} sx={{ textTransform: "none" }} data-testid="confirmar-caso-aceptar">
					{pedido?.aceptar || "Continuar"}
				</Button>
			</DialogActions>
		</Dialog>
	);
	return [confirmar, dialogo];
}

/** Textos comunes (reglas: la-ads/docs/producto/casos-previsionales-reglas.md §10). */
export const AVISO_SOBRESCRIBE = "Ya hay un cálculo guardado de este caso. Si continuás, se reemplaza por el nuevo.";
