/**
 * «Causas adicionales» en la franja de adicionales de /plans. Solo informa: los bloques se eligen al
 * contratar Premium o desde Cuenta → Suscripción. Con la venta cerrada o sin precio no se muestra.
 */

import { FolderAdd } from "iconsax-react";

import { loQueSumaElBloque } from "components/cards/ExtraFoldersPlanNote";
import { usePublicAddons } from "hooks/usePublicAddons";
import { EXTRA_FOLDERS_NAME } from "sections/addons/ExtraFoldersManager";
import type { Plan } from "store/reducers/ApiService";
import AddonStripCard from "sections/plans/AddonStripCard";
import { formatMonthlyPrice } from "utils/mcpBannerCopy";
import { planNamesList } from "utils/planNames";

const ExtraFoldersStripCard = ({ plans }: { plans?: Plan[] }) => {
	const { addons } = usePublicAddons();
	const addon = addons.find((a) => a.key === "extra_folders");
	const price = addon?.available ? formatMonthlyPrice(addon.priceMonthly, addon.currency) : null;
	if (!addon?.block || !price) return null;

	return (
		<AddonStripCard
			dataTestId="extra-folders-strip"
			icon={<FolderAdd size={20} variant="Bulk" />}
			title={addon.displayName || EXTRA_FOLDERS_NAME}
			price={price}
			description={`${loQueSumaElBloque(addon.block)} por bloque. Con el plan ${planNamesList(addon.requiredPlans, plans)}.`}
		/>
	);
};

export default ExtraFoldersStripCard;
