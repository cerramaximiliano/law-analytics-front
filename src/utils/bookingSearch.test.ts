import { describe, expect, it } from "vitest";
import { bookingHostName, matchesBookingSearch } from "./bookingSearch";

describe("matchesBookingSearch", () => {
	it("no falla con una agenda sin descripción ni anfitrión", () => {
		expect(matchesBookingSearch({ title: "Consulta" }, "")).toBe(true);
		expect(matchesBookingSearch({ title: "Consulta" }, "laboral")).toBe(false);
		expect(matchesBookingSearch({}, "algo")).toBe(false);
	});

	it("busca en título, descripción y nombre del profesional sin distinguir mayúsculas", () => {
		const agenda = { title: "Consulta inicial", description: "Derecho Laboral", hostName: "Ana Pérez" };
		expect(matchesBookingSearch(agenda, "INICIAL")).toBe(true);
		expect(matchesBookingSearch(agenda, "laboral")).toBe(true);
		expect(matchesBookingSearch(agenda, "ana")).toBe(true);
		expect(matchesBookingSearch(agenda, "penal")).toBe(false);
	});

	it("toma el nombre de host.name o de hostName", () => {
		expect(bookingHostName({ host: { name: "Luis" }, hostName: "Otro" })).toBe("Luis");
		expect(bookingHostName({ hostName: "Ana" })).toBe("Ana");
		expect(bookingHostName({})).toBe("");
	});
});
