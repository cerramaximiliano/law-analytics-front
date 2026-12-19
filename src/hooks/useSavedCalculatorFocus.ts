import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { enqueueSnackbar } from "notistack";
import { SAVED_PARAM } from "utils/calculatorLinks";

export const AVISO_CALCULO_NO_ENCONTRADO =
	"No encontramos ese cálculo entre los guardados: puede haberse eliminado o archivado, o ser de otro integrante del equipo.";

/**
 * Lista «Guardados» abierta con `?saved=<id>` (desde la carpeta u otro enlace): cuando el listado terminó de cargar,
 * llama a `onFocus(id)` para desplegarlo, o avisa si no está. Quita el parámetro de la URL una vez resuelto.
 * `ready` tiene que ser el fin de la carga propia de la lista: el store puede traer, mientras tanto, los cálculos de la
 * carpeta de la que se vino.
 * @returns el id enfocado (para que la tabla vaya a su página y lo centre), o null.
 */
export function useSavedCalculatorFocus({
	ids,
	ready,
	onFocus,
}: {
	ids: string[];
	ready: boolean;
	onFocus?: (id: string) => void;
}): string | null {
	const [searchParams, setSearchParams] = useSearchParams();
	const [pedido] = useState(() => searchParams.get(SAVED_PARAM));
	const [focusId, setFocusId] = useState<string | null>(null);
	const resuelto = useRef(false);

	useEffect(() => {
		if (!pedido || resuelto.current || !ready) return;
		resuelto.current = true;
		const next = new URLSearchParams(searchParams);
		next.delete(SAVED_PARAM);
		setSearchParams(next, { replace: true });
		if (ids.includes(pedido)) {
			onFocus?.(pedido);
			setFocusId(pedido);
		} else {
			enqueueSnackbar(AVISO_CALCULO_NO_ENCONTRADO, { variant: "warning" });
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [pedido, ready, ids]);

	return focusId;
}

/** true si la página se abrió para mostrar un cálculo guardado (`?saved=`): arranca en la pestaña «Guardados». */
export const pideCalculoGuardado = (searchParams: URLSearchParams): boolean => !!searchParams.get(SAVED_PARAM);

/**
 * Dentro de una tabla react-table paginada: lleva a la página de la fila enfocada y la centra en pantalla.
 * La fila tiene que tener `data-calc-id={row.original._id}`. `onRow` permite además expandirla (tablas con useExpanded).
 */
export function useScrollToFocusedRow(
	focusId: string | null | undefined,
	rows: Array<{ original: any }>,
	pageSize: number,
	gotoPage: (page: number) => void,
	onRow?: (row: any) => void,
) {
	const hecho = useRef<string | null>(null);
	useEffect(() => {
		if (!focusId || hecho.current === focusId) return;
		const i = rows.findIndex((r) => String(r.original?._id) === focusId);
		if (i < 0) return;
		hecho.current = focusId;
		gotoPage(Math.floor(i / Math.max(1, pageSize)));
		onRow?.(rows[i]);
		// sin cleanup: un re-render de la tabla no tiene que cancelar el scroll (la fila puede no existir ya: no pasa nada)
		window.setTimeout(() => {
			document.querySelector(`[data-calc-id="${CSS.escape(focusId)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
		}, 350);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [focusId, rows.length]);
}
