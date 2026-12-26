import assert from "node:assert/strict";
import { chromium } from "playwright";
const norm = (s) => s.replace(/[\s-]+/g, " ").trim();
const cl = [
  "EPIPEN PEN 0.3 MG/0.3ML 2ML",
  "EPIPEN JR PEN 0.15MG/0.3ML 2ML",
  "EPIPEN PEN 0.3MG/0.3ML 2X2ML",
  "EPIPEN JR PEN 0.15MG/0.3 2X2ML",
  "EPIPEN 29/M 0.3MG/0.3ML 2ML",
  "EPIPEN 29M JR 0.15MG/0.3ML 2ML",
  "EPIPEN INJ 0.3MG/0.3ML",
];
const sp = [
  "EPIPEN JR 2 מזרקים",
  "EPIPEN ADULT 2 מזרקים",
  "EPIPEN CHILD",
  "EPIPEN ADULT",
];
export const catalog = { cl1: cl.slice(0, 4), cl2: cl.slice(4), super: sp };
const tidy = (s) => norm(s).replaceAll("קריית", "קרית");
export function extract(data, city, items) {
  assert(!data.isWsError && data.pharmaciesList?.length);
  const results = data.pharmaciesList.map((r) => {
    assert.equal(tidy(r.cityName), tidy(city));
    const drugs = r.medicationsList.map((m) => {
      const name = norm(m.medicationName);
      const status = { 0: "אין במלאי", 20: "מלאי מצומצם", 30: "קיים במלאי" }[
        m.kodStatusMlay
      ];
      assert(items.includes(name) && status);
      return name + "\n" + status;
    });
    return {
      heading: [
        "",
        "",
        r.pharmacyName,
        [r.streetName, r.house].filter(Boolean).join(" ") + ", " + city,
      ],
      code: r.pharmacyCode,
      point: [r.latCoord, r.longCoord],
      drugs,
    };
  });
  return { city, items, time: new Date().toISOString(), results };
}
async function clalit(p, city, items, reuse) {
  if (!reuse) {
    await p.goto("https://e-services.clalit.co.il/PharmacyStock/", {
      waitUntil: "load",
    });
    await p.waitForTimeout(2500);
    const med = p.locator('input[placeholder*="תרופה"]:visible').first();
    for (const item of items) {
      await p.waitForTimeout(400);
      await med.fill("epipen");
      await p.getByText(item, { exact: true }).click();
    }
    await p.getByText("יישוב", { exact: true }).click();
  }
  const place = p.locator('input[placeholder*="יישוב"]:visible');
  const label = tidy(city);
  await place.click();
  await place.fill("");
  await place.pressSequentially(label.split(" ")[0], { delay: 85 });
  await p.getByText(label, { exact: true }).first().click();
  await p.waitForTimeout(1800);
  const response = p
    .waitForResponse(
      async (r) => {
        if (
          !r.url().startsWith("https://e-services.clalit.co.il/") ||
          !r.headers()["content-type"]?.includes("json")
        )
          return false;
        return Array.isArray(
          (await r.json().catch(() => null))?.pharmaciesList,
        );
      },
      { timeout: 16000 },
    )
    .catch(() => null);
  await p.getByText("בדיקת מלאי", { exact: true }).click();
  const res = await Promise.race([
    response,
    p
      .getByText("משהו השתבש פה")
      .waitFor({ timeout: 17500 })
      .then(() => null)
      .catch(() => null),
  ]);
  assert(res, "No stock response");
  return extract(await res.json(), city, items);
}
async function superpharm(p, city) {
  let branch = city === "תל אביב יפו" ? "קניון השלום עזריאלי" : "auto";
  await p.goto("https://shop.super-pharm.co.il/stock-check", {
    waitUntil: "domcontentloaded",
  });
  const f = p.frameLocator("iframe[src*=spinventoryapp]");
  for (const name of sp) {
    await f.getByPlaceholder(/חיפוש מוצר, תרופה/).fill("epipen");
    await f.getByText(name, { exact: true }).first().click();
  }
  const loc = f.getByPlaceholder("בחירת יישוב");
  const town =
    { "מודיעין מכבים רעות": "מודיעין-מכבים-רעות", "קריית אונו": "קרית אונו" }[
      city
    ] || city;
  await loc.fill(town.split("-")[0].split(" ").slice(0, 2).join(" "));
  const label = norm(city) === "תל אביב יפו" ? "תל אביב - יפו" : town;
  await f.getByText(label, { exact: true }).first().click();
  await f.getByPlaceholder("חיפוש סניף").click();
  if (branch === "auto")
    branch = await f
      .locator(".branches-suggestions-list .suggestion-name")
      .first()
      .innerText();
  await f.getByText(branch, { exact: true }).first().click();
  await f.getByText("בדיקת מלאי", { exact: true }).first().click();
  const cards = f.locator(".store-card");
  await cards.first().waitFor({ timeout: 16000 });
  await p.waitForTimeout(1100);
  const time = new Date().toISOString(),
    results = [];
  for (const card of await cards.all()) {
    const s = await card.innerText();
    const heading = s.split("\n").slice(0, 3);
    let drugs = [];
    if (s.includes("כל הפריטים חסרים במלאי"))
      drugs = sp.map((name) => name + "\nחסר במלאי");
    else {
      if (!s.includes("תרופת מרשם"))
        await card.locator(".status-section").click();
      await p.waitForTimeout(400);
      const lines = (await card.innerText()).split("\n");
      drugs = sp.map(
        (name) =>
          name +
          "\n" +
          (lines.includes(name) ? lines[lines.indexOf(name) + 1] : "לא ידוע"),
      );
    }
    const href = (
      await card
        .locator('a[href*="waze"]')
        .evaluateAll((a) => a.map((x) => x.href))
    )[0];
    const m = href?.replaceAll("}", "").match(/[?&]ll=([0-9.]+),([0-9.]+)/);
    results.push({
      heading,
      drugs,
      point: m ? [Number(m[1]), Number(m[2])] : undefined,
    });
  }
  return { city, branch, time, items: sp, results };
}
export async function browser() {
  const b = await chromium.launch({
    channel: process.env.EPI_CHROME || "chrome",
    headless: false,
  });
  const context = await b.newContext({
    viewport: { width: 1440, height: 1050 },
  });
  const pages = new Map();
  return {
    close: () => b.close(),
    async query(city, key) {
      const existing = pages.get(key);
      const p = existing || (await context.newPage());
      pages.delete(key);
      p.setDefaultTimeout(15000);
      try {
        const result = await (key === "super"
          ? superpharm(p, city)
          : clalit(p, city, catalog[key], !!existing));
        if (key !== "super") {
          await p.waitForTimeout(500);
          if (
            await p.locator('input[placeholder*="יישוב"]:visible').isVisible()
          )
            pages.set(key, p);
        }
        return result;
      } finally {
        if (!pages.has(key)) await p.close();
      }
    },
  };
}
