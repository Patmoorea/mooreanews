/**
 * Nom public d'un navire Aremiti.
 * Même règle que le site officiel : `vessel.includes("Aremiti 6")`
 * donne Aremiti 6, tout autre libellé non vide donne Aremiti 5.
 * Sans champ `vessel`, on ne devine pas le navire.
 */
export function aremitiShipName(
  vessel: string | null | undefined,
): "Aremiti 5" | "Aremiti 6" | null {
  if (typeof vessel !== "string") return null;
  const text = vessel.trim();
  if (!text) return null;
  return text.includes("Aremiti 6") ? "Aremiti 6" : "Aremiti 5";
}
