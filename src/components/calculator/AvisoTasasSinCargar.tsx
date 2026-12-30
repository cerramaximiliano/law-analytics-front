import { Alert, Button } from "@mui/material";
import { useSelector, dispatch } from "store";
import { getInterestRates } from "store/reducers/interestRates";

/**
 * Aviso cuando la lista de tasas no se pudo cargar (30/12/2026, reporte de Estudio FS Abogados: el selector de tasas
 * abría un menú en blanco). Dice qué pasó y deja reintentar sin recargar la página. Sin error, no dibuja nada.
 */
export default function AvisoTasasSinCargar() {
	const userId = useSelector((state: any) => state.auth?.user?._id);
	const { rates, isLoading, error } = useSelector((state: any) => state.interestRates);
	if (isLoading || !error || (rates || []).length > 0) return null;
	return (
		<Alert
			severity="warning"
			data-testid="aviso-tasas-sin-cargar"
			sx={{ mb: 2 }}
			action={
				<Button color="inherit" size="small" disabled={!userId} onClick={() => dispatch(getInterestRates(userId, true))}>
					Reintentar
				</Button>
			}
		>
			No se pudieron cargar las tasas de interés, por eso el selector de tasas aparece vacío. Tocá «Reintentar».
		</Alert>
	);
}
