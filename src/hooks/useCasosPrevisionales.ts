import { useCallback, useEffect, useRef, useState } from "react";

import { getPrevisionalPack, type CasosSueltos } from "api/anses";

/**
 * Casos de liquidación previsional sueltos de la cuenta (venta por caso). `acceso` dice si puede calcular con ellos aunque
 * su plan no incluya los cálculos; `packActivo`, si además tiene el Pack Previsional. Ante un error no informa nada
 * (decide el hub al calcular). `refrescar` vuelve a consultar, por ejemplo después de un cálculo.
 */
export interface EstadoCasos {
	casos: CasosSueltos | null;
	packActivo: boolean;
	acceso: boolean;
	cargado: boolean;
	refrescar: () => void;
}

export default function useCasosPrevisionales(): EstadoCasos {
	const [casos, setCasos] = useState<CasosSueltos | null>(null);
	const [packActivo, setPackActivo] = useState(false);
	const [cargado, setCargado] = useState(false);
	const vivo = useRef(true);

	const refrescar = useCallback(() => {
		Promise.resolve()
			.then(() => getPrevisionalPack())
			.then((p) => {
				if (!vivo.current) return;
				setCasos(p?.creditos || null);
				setPackActivo(!!p?.activo);
			})
			.catch(() => undefined)
			.finally(() => vivo.current && setCargado(true));
	}, []);

	useEffect(() => {
		vivo.current = true;
		refrescar();
		return () => {
			vivo.current = false;
		};
	}, [refrescar]);

	return { casos, packActivo, acceso: !!casos?.acceso, cargado, refrescar };
}
