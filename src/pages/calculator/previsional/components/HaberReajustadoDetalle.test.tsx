import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AnalisisPbuDetalle, AutonomosReajustadosDetalle } from "./HaberReajustadoDetalle";
import { analisisMarinati, autonomos } from "./HaberReajustadoDetalle.fixtures";

describe("HaberReajustadoDetalle", () => {
	it("muestra el cuadro del MOPRE, el porcentaje y el resultado del análisis de la PBU", () => {
		render(<AnalisisPbuDetalle analisis={analisisMarinati} />);
		expect(screen.getByText("se reajusta")).toBeInTheDocument();
		const cuadro = screen;
		expect(cuadro.getByText("26,3 %")).toBeInTheDocument();
		expect(cuadro.getByText("51,93934")).toBeInTheDocument();
		expect(cuadro.getByText("16.629,92")).toBeInTheDocument();
		expect(screen.getByText(/según el fallo Marinati/)).toBeInTheDocument();
		expect(screen.getByText("PBU del haber reajustado: 10.491,75")).toBeInTheDocument();
	});

	it("con «No» la demostración se ve igual y aclara que el criterio no reajusta", () => {
		render(
			<AnalisisPbuDetalle analisis={{ ...analisisMarinati, textoCriterio: null, imprimeBlueCorp: false, resultado: "no se reajusta" }} />,
		);
		expect(screen.getByText(/El criterio elegido no reajusta la PBU/)).toBeInTheDocument();
		expect(screen.getByText("no se reajusta")).toBeInTheDocument();
	});

	it("detalla los autónomos reajustados por período y el promedio ponderado", () => {
		render(<AutonomosReajustadosDetalle autonomos={autonomos} />);
		expect(screen.getByText("R 12.496,46")).toBeInTheDocument();
		expect(screen.getByText("Aportes de la ley 18.037 (Volonté)")).toBeInTheDocument();
		expect(screen.getByText("10/1993")).toBeInTheDocument();
		expect(screen.getByText("2008-05".slice(5) + "/2008")).toBeInTheDocument();
		expect(screen.getByText(/Actis Caporale/)).toBeInTheDocument();
		expect(screen.getByText("Meses de moratoria (no se actualizan)")).toBeInTheDocument();
		expect(screen.getByText("01/1990 a 12/1990")).toBeInTheDocument();
	});

	it("sin aportes autónomos no muestra nada", () => {
		const { container } = render(<AutonomosReajustadosDetalle autonomos={{ R: 0 } as any} />);
		expect(container).toBeEmptyDOMElement();
	});
});
