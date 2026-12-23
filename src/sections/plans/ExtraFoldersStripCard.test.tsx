import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ExtraFoldersStripCard from "./ExtraFoldersStripCard";

let addons: unknown[] = [];
vi.mock("hooks/usePublicAddons", () => ({ usePublicAddons: () => ({ addons, loading: false }) }));

const addon = (extra: object = {}) => ({
	key: "extra_folders",
	priceMonthly: 9,
	currency: "usd",
	available: true,
	requiredPlans: ["premium"],
	block: { folders: 250, contacts: 250, storage: 100, teamMembers: 2 },
	...extra,
});

describe("Causas adicionales en la franja de /plans", () => {
	beforeEach(() => {
		addons = [];
	});

	it("muestra precio, lo que suma cada bloque y el plan que lo admite", () => {
		addons = [addon()];
		render(<ExtraFoldersStripCard />);
		expect(screen.getByTestId("extra-folders-strip")).toHaveTextContent("9/mes");
		expect(screen.getByText(/\+250 causas, \+250 contactos, \+100 MB y \+2 integrantes por bloque.*Premium/)).toBeInTheDocument();
	});

	it("con la venta cerrada, sin precio o sin el adicional no se muestra", () => {
		for (const lista of [[addon({ available: false })], [addon({ priceMonthly: null })], []]) {
			addons = lista;
			const { container, unmount } = render(<ExtraFoldersStripCard />);
			expect(container).toBeEmptyDOMElement();
			unmount();
		}
	});
});
