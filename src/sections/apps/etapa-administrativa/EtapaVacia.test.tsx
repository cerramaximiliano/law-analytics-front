/** Estado vacío de Etapa administrativa: qué ofrece según la cuenta tenga el pack, pueda comprarlo o la venta esté cerrada. */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import EtapaVacia from "./EtapaVacia";
import type { AnsesPack } from "api/anses";

const addons = vi.hoisted(() => ({ lista: [] as any[] }));
vi.mock("hooks/usePublicAddons", () => ({ usePublicAddons: () => ({ addons: addons.lista, loading: false }) }));

const pack = (p: Partial<AnsesPack>): AnsesPack =>
	({ activo: false, maxClientes: 0, usados: 0, disponibles: 0, clientesPorBloque: 10, enVenta: true, ...p } as AnsesPack);
const enVenta = [{ key: "previsional_pack", available: true, priceMonthly: 19, currency: "USD", block: { clientesAnses: 10 } }];
const ver = (p: AnsesPack | null, onAgregar = vi.fn()) =>
	render(
		<MemoryRouter>
			<EtapaVacia pack={p} onAgregar={onAgregar} />
		</MemoryRouter>,
	);

describe("EtapaVacia", () => {
	it("sin el pack y con la venta abierta, lo ofrece con su precio y lleva a Suscripción", () => {
		addons.lista = enVenta;
		ver(pack({}));
		const tarjeta = screen.getByTestId("etapa-vacia-pack");
		expect(tarjeta.textContent).toMatch(/19/);
		expect(tarjeta.textContent).toMatch(/10 clientes por bloque/);
		expect(screen.getByTestId("etapa-vacia-ver-pack").getAttribute("href")).toBe("/apps/profiles/account/subscription");
		expect(screen.queryByTestId("etapa-vacia-vincular")).toBeNull();
	});
	it("con el pack, invita a vincular un cliente y dice cuántos lugares quedan", () => {
		addons.lista = enVenta;
		const onAgregar = vi.fn();
		ver(pack({ activo: true, disponibles: 1 }), onAgregar);
		expect(screen.getByTestId("etapa-vacia-pack").textContent).toMatch(/1 lugar disponible/);
		fireEvent.click(screen.getByTestId("etapa-vacia-vincular"));
		expect(onAgregar).toHaveBeenCalledWith("anses");
		expect(screen.queryByTestId("etapa-vacia-ver-pack")).toBeNull();
	});
	it("con la venta cerrada no muestra precio ni botón de compra", () => {
		addons.lista = [];
		ver(null);
		expect(screen.getByTestId("etapa-vacia-pack").textContent).toMatch(/disponible pronto/);
		expect(screen.queryByTestId("etapa-vacia-ver-pack")).toBeNull();
	});
	it("la carga manual siempre está", () => {
		addons.lista = [];
		const onAgregar = vi.fn();
		ver(null, onAgregar);
		fireEvent.click(screen.getByTestId("etapa-vacia-cargar"));
		expect(onAgregar).toHaveBeenCalledWith("manual");
	});
});
