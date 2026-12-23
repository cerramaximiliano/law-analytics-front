import { describe, it, expect } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import PackClientesLista, { estadoCliente, lugarCliente } from "./PackClientesLista";
import type { PackCliente } from "api/anses";

const c = (extra: Partial<PackCliente>): PackCliente => ({
	tipo: "vinculado",
	folderId: "f1",
	carpeta: "Pérez c/ ANSES",
	estado: "al_dia",
	motivo: null,
	ultimaLectura: "2026-12-20T15:00:00.000Z",
	vinculadoEl: "2026-11-01T15:00:00.000Z",
	lugarHasta: null,
	...extra,
});
const ver = (clientes: PackCliente[]) =>
	render(
		<MemoryRouter>
			<PackClientesLista clientes={clientes} />
		</MemoryRouter>,
	);

describe("lista de clientes del Pack Previsional", () => {
	it("sin clientes no muestra nada", () => {
		const { container } = ver([]);
		expect(container).toBeEmptyDOMElement();
	});

	it("arranca plegada y avisa cuántos hay para revisar", () => {
		ver([c({}), c({ folderId: "f2", carpeta: "Gómez", estado: "atencion", motivo: "clave_rechazada", ultimaLectura: null })]);
		expect(screen.getByRole("button", { name: /Ver clientes · 1 para revisar/ })).toBeInTheDocument();
		expect(screen.queryAllByTestId("pack-cliente")).toHaveLength(0);
	});

	it("al abrirla lista cada cliente con enlace a su carpeta y su estado", () => {
		ver([c({}), c({ folderId: "f2", carpeta: "Gómez", estado: "atencion", motivo: "clave_rechazada", ultimaLectura: null })]);
		fireEvent.click(screen.getByRole("button", { name: /Ver clientes/ }));
		expect(screen.getAllByTestId("pack-cliente")).toHaveLength(2);
		expect(screen.getByRole("link", { name: "Pérez c/ ANSES" })).toHaveAttribute("href", "/apps/folders/details/f1");
		expect(screen.getByText(/Última lectura: 20\/12/)).toBeInTheDocument();
		expect(screen.getByText(/Clave rechazada: hay que actualizarla/)).toBeInTheDocument();
	});

	it("un cliente desvinculado que todavía ocupa su lugar se muestra sin enlace y con la fecha", () => {
		ver([c({ tipo: "retenido", estado: "desvinculado", ultimaLectura: null, lugarHasta: "2027-01-10T15:00:00.000Z" })]);
		fireEvent.click(screen.getByRole("button", { name: /Ver clientes/ }));
		expect(screen.queryByRole("link")).toBeNull();
		expect(screen.getByText(/Desvinculado · Ocupa su lugar hasta el 10\/1/)).toBeInTheDocument();
	});

	it("textos de estado y de lugar", () => {
		expect(estadoCliente(c({ estado: "leyendo", ultimaLectura: null }))).toBe("Leyendo ahora");
		expect(estadoCliente(c({ estado: "pendiente", ultimaLectura: null }))).toBe("Esperando la primera lectura");
		expect(estadoCliente(c({ estado: "pausado", motivo: "carpeta_archivada" }))).toBe("En pausa: la carpeta está archivada");
		expect(lugarCliente(c({}))).toBeNull();
		expect(lugarCliente(c({ lugarHasta: "2027-01-05T15:00:00.000Z" }))).toBe("Si lo desvinculás, el lugar se libera el 5/1");
	});
});
