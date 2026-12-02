/**
 * Détection d'appareil à partir du user-agent.
 * Même règles que l'ancien enregistrement serveur (aaf68ebe).
 */

export type DeviceType = "mobile" | "desktop" | "tablet" | "unknown";

export function deviceTypeFromUserAgent(ua: string): DeviceType {
  const n = ua.toLowerCase();
  if (/ipad|tablet|kindle/i.test(n)) return "tablet";
  if (/mobile|iphone|android|webos|blackberry/i.test(n)) return "mobile";
  if (ua.length > 0) return "desktop";
  return "unknown";
}
