/**
 * Pack Previsional (adicional `previsional_pack`). Desde el 17/12/2026 el hub exige el pack para calcular y
 * guardar el haber de caja y el haber reajustado, y para el retroactivo de quien no lo conserva con su plan.
 * Sin él responde 403 { success: false, upgradeRequired: true, addon: "previsional_pack", message }.
 * El pack ya incluye el requisito de plan pago: un usuario sin plan recibe la misma respuesta.
 */
export const ADDON_PACK_PREVISIONAL = "previsional_pack";

// Misma ruta que RUTA_PACK de la vista de la carpeta (Mi ANSES); se unifican al mergear esa rama.
export const RUTA_PACK = "/apps/profiles/account/subscription";

/** ¿El rechazo del hub pide el Pack Previsional (y no un plan)? Acepta el cuerpo o el error de axios. */
export const esFaltaDePack = (respuesta: any): boolean => (respuesta?.response?.data?.addon ?? respuesta?.addon) === ADDON_PACK_PREVISIONAL;

export const MENSAJE_PACK = "Esta función es parte del Pack Previsional";
