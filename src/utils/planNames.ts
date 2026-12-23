import type { Plan } from "store/reducers/ApiService";
import { planLabel } from "utils/mcpAddonState";
import { planShortName } from "utils/planCheckoutAddon";

/**
 * «Estándar, Pro o Premium» a partir de los `requiredPlans` de un adicional. Los nombres salen de los
 * planes de la API si se pasan; sin ellos, de los nombres conocidos.
 */
export const planNamesList = (planIds: string[], plans: Plan[] = [], conjunction: "o" | "y" = "o"): string => {
	const names = planIds.map((id) => {
		const plan = plans.find((p) => p.planId === id);
		return plan ? planShortName(plan.displayName) : planLabel(id);
	});
	return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${conjunction} ${names[names.length - 1]}`;
};
