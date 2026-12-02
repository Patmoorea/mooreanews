import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildPageViewInsert,
  claimSessionPath,
  isObviousBotUserAgent,
  readVisitorId,
  SESSION_PATHS_KEY,
  VISITOR_STORAGE_KEY,
} from "./page-view-track";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem(key: string) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key: string, value: string) {
      data[key] = value;
    },
  };
}

const CHROME_MOBILE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

test("écarte les bots évidents et garde un téléphone Cubot", () => {
  assert.equal(isObviousBotUserAgent(""), true);
  assert.equal(isObviousBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), true);
  assert.equal(isObviousBotUserAgent("curl/8.5.0"), true);
  assert.equal(isObviousBotUserAgent(CHROME_MOBILE), false);
  assert.equal(
    isObviousBotUserAgent(
      "Mozilla/5.0 (Linux; Android 12; CUBOT KINGKONG) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36",
    ),
    false,
  );
});

test("réutilise le visitorId et le crée une seule fois", () => {
  const storage = memoryStorage();
  const first = readVisitorId(storage);
  const second = readVisitorId(storage);
  assert.equal(first, second);
  assert.equal(storage.data[VISITOR_STORAGE_KEY], first);
  assert.ok(first.length > 0 && first.length <= 64);
});

test("déduplique un même chemin dans la session", () => {
  const storage = memoryStorage();
  assert.equal(claimSessionPath(storage, "/actualites/maree"), true);
  assert.equal(claimSessionPath(storage, "/actualites/maree"), false);
  assert.equal(claimSessionPath(storage, "/ferry"), true);
  const stored = JSON.parse(storage.data[SESSION_PATHS_KEY]) as string[];
  assert.deepEqual(stored, ["/actualites/maree", "/ferry"]);
});

test("même colonnes que l'ancien recordPageView, sans compter /admin", () => {
  const row = buildPageViewInsert({
    pathname: "/actualites/maree",
    search: "utm_source=facebook&utm_medium=social&utm_campaign=week",
    referrer: "https://facebook.com/moorea",
    visitorId: "visitor-1",
    userAgent: CHROME_MOBILE,
  });
  assert.deepEqual(row, {
    path: "/actualites/maree",
    referrer: 'utm:{"source":"facebook","medium":"social","campaign":"week"}',
    visitor_id: "visitor-1",
    device_type: "mobile",
  });

  assert.equal(
    buildPageViewInsert({
      pathname: "/admin/analytics",
      search: "",
      referrer: "",
      visitorId: "visitor-1",
      userAgent: CHROME_MOBILE,
    }),
    null,
  );

  const direct = buildPageViewInsert({
    pathname: "/",
    search: "",
    referrer: "https://www.google.com/search?q=moorea",
    visitorId: "visitor-1",
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
  });
  assert.equal(direct?.referrer, "https://www.google.com/search?q=moorea");
  assert.equal(direct?.device_type, "desktop");
});

test("reste dans les bornes de la policy RLS", () => {
  const row = buildPageViewInsert({
    pathname: `/${"a".repeat(400)}`,
    search: `utm_source=${"s".repeat(200)}&utm_medium=${"m".repeat(200)}&utm_campaign=${"c".repeat(300)}&utm_content=${"x".repeat(300)}`,
    referrer: `https://example.com/${"r".repeat(2000)}`,
    visitorId: "v".repeat(200),
    userAgent: CHROME_MOBILE,
  });
  assert.ok(row);
  assert.ok(row.path.length < 300);
  assert.ok((row.referrer?.length ?? 0) <= 500);
  assert.ok(row.visitor_id.length <= 64);
  assert.equal(row.device_type, "mobile");
});
