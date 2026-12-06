// Trae del hub el catálogo del paso «Movilidad» (patrones y criterios por período, administrados desde el panel) y lo
// deja vigente. Se pide una vez por sesión de la app; si el hub no responde queda la copia de fábrica y se reintenta la
// próxima vez que se abre el paso.
import { useEffect, useState } from "react";
import { obtenerCatalogoMovilidad } from "services/previsionalService";
import { usarCatalogoDeCriterios } from "./criteriosPorPeriodo";
import { usarCatalogoDePatrones } from "./patronesMovilidad";

let pedido: Promise<boolean> | null = null;

export function cargarCatalogoMovilidad(): Promise<boolean> {
	if (!pedido)
		pedido = obtenerCatalogoMovilidad()
			.then((c) => {
				usarCatalogoDeCriterios(c.criterios);
				usarCatalogoDePatrones(c.patrones);
				return true;
			})
			.catch(() => {
				pedido = null;
				return false;
			});
	return pedido;
}

/** Para tests: olvida el catálogo traído y vuelve al de fábrica. */
export function reiniciarCatalogoMovilidad(): void {
	pedido = null;
	usarCatalogoDeCriterios(null);
	usarCatalogoDePatrones(null);
}

/** Pide el catálogo al montar y vuelve a dibujar cuando llega. Devuelve un número que cambia al llegar. */
export function useCatalogoMovilidad(): number {
	const [version, setVersion] = useState(0);
	useEffect(() => {
		let vivo = true;
		cargarCatalogoMovilidad().then((llego) => {
			if (vivo && llego) setVersion((n) => n + 1);
		});
		return () => {
			vivo = false;
		};
	}, []);
	return version;
}
