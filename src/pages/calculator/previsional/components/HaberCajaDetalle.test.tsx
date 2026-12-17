import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import HaberCajaDetalle from "./HaberCajaDetalle";

const resultado: any = {
	mesParametros: "2005-03",
	mesValuacion: "2005-03",
	W: 2000,
	R: 0,
	PBU: 200,
	pbuDetalle: "2,5 × 80 × (1 + 0/100)",
	PC: 600,
	PAP: 170,
	porcentajes: { pc: 1.5, pap: 0.85 },
	anios: { pbu: 30, N1: 20, N1computados: 20, N2: 10 },
	meses: { antes: { n: 240, m: 0, p: 0 }, despues: { n: 124, m: 0, p: 0 } },
	promedios: { antes: 2000, despues: 2000 },
	topePC: 1600,
	factorMovilidad: 1,
	reglas: [
		{ id: "MES_ACT", nombre: "Mes de actualización", norma: "Res. SSS 6/09", valor: "cesacion" },
		{ id: "TOPE", nombre: "Tope del art. 14", norma: "Res. SSS 6/09 art. 14", valor: false, apartaDeNorma: true },
	],
	avisos: [],
};

describe("HaberCajaDetalle", () => {
	it("muestra la cuenta de cada componente, los servicios y las reglas", () => {
		render(<HaberCajaDetalle resultado={resultado} />);
		expect(within(screen.getByTestId("cuenta-PBU")).getByText("2,5 × 80 × (1 + 0/100)")).toBeInTheDocument();
		expect(within(screen.getByTestId("cuenta-PC")).getByText(/1,5 % × 20 años = 30 % × 2\.000,00 = 600,00/)).toBeInTheDocument();
		expect(within(screen.getByTestId("cuenta-PAP")).getByText(/0,85 % × 10 años/)).toBeInTheDocument();
		const servicios = within(screen.getByRole("table", { name: "Servicios computados" }));
		expect(servicios.getByText("240 meses (20 a)")).toBeInTheDocument();
		expect(servicios.getByText("124 meses (10 a 4 m)")).toBeInTheDocument();
		const reglas = within(screen.getByRole("table", { name: "Reglas aplicadas" }));
		expect(reglas.getByText("Mes de la cesación")).toBeInTheDocument();
		expect(reglas.getByText("Distinto de la norma")).toBeInTheDocument();
	});

	it("no dibuja nada si el resultado no trae el detalle (guardado con una versión anterior)", () => {
		const { container } = render(<HaberCajaDetalle resultado={{ PBU: 1, PC: 1, PAP: 1, avisos: [] } as any} />);
		expect(container).toBeEmptyDOMElement();
	});
});
