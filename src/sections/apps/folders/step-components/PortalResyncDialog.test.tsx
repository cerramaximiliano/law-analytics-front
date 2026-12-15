/**
 * Diálogo «Re-sincronizar»: las carpetas eliminadas se eligen una por una. Con varias en la papelera no
 * viene ninguna marcada (antes venían todas y se restauraban de un clic).
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import PortalResyncDialog, { MAX_FILAS, type ResyncPreview } from "./PortalResyncDialog";

const carpeta = (i: number, extra: Partial<{ archived: boolean }> = {}) => ({
	_id: `f${i}`,
	folderName: `Actor ${i} c/ ANSES s/ reajustes`,
	expediente: `${1000 + i}/2024`,
	archived: false,
	deletedAt: "2026-12-09T12:00:00.000Z",
	...extra,
});

const preview = (n: number, remaining: number | null = 50): ResyncPreview => ({
	syncInProgress: false,
	lastSync: null,
	trashed: { count: n, folders: Array.from({ length: n }, (_, i) => carpeta(i + 1)) },
	removed: { count: 0, folders: [] },
	quota: { remaining },
});

const abrir = (p: ResyncPreview) => {
	const onConfirm = vi.fn();
	render(
		<PortalResyncDialog
			open
			title="Re-sincronizar"
			loading={false}
			submitting={false}
			preview={p}
			onClose={vi.fn()}
			onConfirm={onConfirm}
		/>,
	);
	return onConfirm;
};
const encender = () => fireEvent.click(screen.getByTestId("pjn-resync-restore"));
const confirmar = () => fireEvent.click(screen.getByTestId("pjn-resync-confirm"));

describe("PortalResyncDialog", () => {
	it("sin encender la casilla no restaura nada", () => {
		const onConfirm = abrir(preview(3));
		confirmar();
		expect(onConfirm).toHaveBeenCalledWith({ restoreFolderIds: [], restoreExcluded: [] });
	});

	it("con varias eliminadas no marca ninguna al encender la casilla", () => {
		const onConfirm = abrir(preview(3));
		encender();
		expect(screen.getByTestId("pjn-resync-count").textContent).toContain("Ninguna elegida");
		expect(screen.getByTestId("pjn-resync-confirm").textContent).toBe("Re-sincronizar");
		confirmar();
		expect(onConfirm).toHaveBeenCalledWith({ restoreFolderIds: [], restoreExcluded: [] });
	});

	it("restaura solo las que se marcan", () => {
		const onConfirm = abrir(preview(3));
		encender();
		fireEvent.click(screen.getByText("Actor 2 c/ ANSES s/ reajustes"));
		const fila = screen.getByText("Actor 2 c/ ANSES s/ reajustes").closest("li") as HTMLElement;
		fireEvent.click(fila.querySelector("input[type=checkbox]") as HTMLElement);
		expect(screen.getByTestId("pjn-resync-confirm").textContent).toBe("Re-sincronizar y traer 1");
		confirmar();
		expect(onConfirm).toHaveBeenCalledWith({ restoreFolderIds: ["f2"], restoreExcluded: [] });
	});

	it("con una sola eliminada la deja marcada", () => {
		const onConfirm = abrir(preview(1));
		encender();
		confirmar();
		expect(onConfirm).toHaveBeenCalledWith({ restoreFolderIds: ["f1"], restoreExcluded: [] });
	});

	it("el buscador filtra por expediente y «marcar las que coinciden» no toca el resto", () => {
		const onConfirm = abrir(preview(20));
		encender();
		fireEvent.change(screen.getByTestId("pjn-resync-search"), { target: { value: "1012/2024" } });
		expect(screen.queryByText("Actor 3 c/ ANSES s/ reajustes")).toBeNull();
		expect(screen.getByText("Actor 12 c/ ANSES s/ reajustes")).toBeTruthy();
		fireEvent.click(screen.getByTestId("pjn-resync-all"));
		confirmar();
		expect(onConfirm).toHaveBeenCalledWith({ restoreFolderIds: ["f12"], restoreExcluded: [] });
	});

	it("«marcar las N» sin búsqueda las toma todas y «desmarcar» las suelta", () => {
		const onConfirm = abrir(preview(20));
		encender();
		fireEvent.click(screen.getByTestId("pjn-resync-all"));
		expect(screen.getByTestId("pjn-resync-confirm").textContent).toBe("Re-sincronizar y traer 20");
		fireEvent.click(screen.getByTestId("pjn-resync-none"));
		confirmar();
		expect(onConfirm).toHaveBeenCalledWith({ restoreFolderIds: [], restoreExcluded: [] });
	});

	it("dibuja como mucho MAX_FILAS filas y avisa cuántas hay", () => {
		abrir(preview(MAX_FILAS + 40));
		encender();
		expect(screen.getAllByRole("listitem").length).toBe(MAX_FILAS);
		expect(screen.getByText(new RegExp(`Se muestran ${MAX_FILAS} de ${MAX_FILAS + 40}`))).toBeTruthy();
	});

	it("avisa cuando las elegidas no entran en el cupo", () => {
		abrir(preview(5, 1));
		encender();
		expect(screen.queryByText(/las que no entren vuelven/)).toBeNull();
		fireEvent.click(screen.getByTestId("pjn-resync-all"));
		expect(screen.getByText(/las que no entren vuelven/)).toBeTruthy();
	});
});
