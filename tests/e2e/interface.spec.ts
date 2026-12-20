import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { columns } from "../../lib/orders/csv";

const raw = process.env.SELLFLOW_INTERFACE_TEST_FIXTURES;
const fixture = raw ? JSON.parse(raw) as {
  run: string; companyId: string; orderId: string; sessions: Record<string, string>;
} : null;

async function checkAccessibility(page: Page, name: string) {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect.soft(result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })), name).toEqual([]);
}

for (const width of [360, 768, 1440]) {
  test(`pages SellFlow et navigation à ${width} px`, async ({ browser, request, baseURL }) => {
    test.skip(!fixture || !baseURL, "Requires disposable interface fixtures.");
    if (!fixture || !baseURL) return;
    test.setTimeout(240000);
    const { run, companyId, orderId, sessions } = fixture;
    const origin = new URL(baseURL).origin;
    const cookie = new URL(baseURL).protocol === "https:" ? "__Secure-next-auth.session-token" : "next-auth.session-token";
    const home = `/espace/${companyId}`;
    const agent = `/agent/${companyId}`;
    const fileName = `interface-${width}.csv`;
    const imported = await request.post(`/api/companies/${companyId}/orders/imports`, {
      headers: { Origin: origin, Cookie: `${cookie}=${sessions.merchant}` },
      data: { storeId: `${run}-store`, fileName, csv: columns.join(";") + "\n" + ["UI-" + width, "Client"].join(";") },
    });
    expect(imported.status()).toBe(200);
    const batch = await imported.json();
    const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: "light", reducedMotion: "reduce" });
    try {
      const page = await context.newPage();
      const groups: [string | null, string[]][] = [
        [null, ["/", "/connexion", "/invitation", "/confirmation", "/403", "/page-inexistante-sellflow"]],
        ["new", ["/demarrage"]],
        ["merchant", ["/accueil", "/espaces", home, `${home}/pilotage`, `${home}/commandes`, `${home}/commandes/nouvelle`,
          `${home}/commandes/${orderId}`, `${home}/commandes/imports`, `${home}/commandes/imports/${batch.id}`,
          `${home}/livraisons`, `${home}/finances`, `${home}/finances/${orderId}`, `${home}/notifications`, `${home}/messages`,
          `${home}/gestion`, `${home}/boutiques/nouvelle`, `${home}/boutiques/${run}-store`]],
        ["agent", [agent, `${agent}/commandes`, `${agent}/commandes/${orderId}`]],
        ["admin", ["/administration"]],
      ];
      for (const [role, paths] of groups) {
        if (role) await context.addCookies([{ name: cookie, value: sessions[role], url: origin }]);
        for (const path of paths) {
          await test.step(path, async () => {
            const response = await page.goto(origin + path);
            await expect(page.locator("h1").first()).toBeVisible();
            await expect(page.locator(".page-skeleton")).toHaveCount(0);
            await expect(page.getByText("Chargement des indicateurs…", { exact: true })).toHaveCount(0);
            if (path === "/page-inexistante-sellflow") {
              expect(response?.status()).toBe(404);
              await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
            } else {
              expect(response?.status()).toBeLessThan(400);
              await expect(page.getByRole("heading", { name: "Page introuvable" })).toHaveCount(0);
            }
            await expect.poll(async () => page.evaluate(() => document.documentElement.scrollWidth), { message: `Débordement sur ${path}` })
              .toBeLessThanOrEqual(width + 1);
            if (width === 1440) await checkAccessibility(page, path);
          });
        }
      }
      await context.addCookies([{ name: cookie, value: sessions.merchant, url: origin }]);
      await page.goto(origin + home);
      const recentOrders = page.getByRole("region", { name: "Commandes récentes" });
      await expect(recentOrders.getByRole("link", { name: /TEST-AFFECTEE/ })).toHaveAttribute("href", home + "/commandes/" + orderId);
      await expect(recentOrders.getByRole("link", { name: "Voir toutes les commandes" })).toHaveAttribute("href", home + "/commandes");
      await expect(page.getByRole("region", { name: "Notifications" }).getByRole("link", { name: "Voir toutes les notifications" }))
        .toHaveAttribute("href", home + "/notifications");
      await page.getByLabel("Profil", { exact: true }).click();
      await expect(page.getByRole("link", { name: "Changer d’espace" })).toHaveAttribute("href", "/espaces");
      await page.keyboard.press("Escape");
      if (width < 1024) {
        await page.getByRole("button", { name: "Ouvrir le menu" }).click();
        const drawer = page.getByRole("dialog", { name: "Navigation principale" });
        await expect(drawer).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(drawer).toBeHidden();
        await expect(page.getByRole("button", { name: "Ouvrir le menu" })).toBeFocused();
        await page.getByRole("button", { name: "Ouvrir le menu" }).click();
        await drawer.getByRole("link", { name: "Commandes", exact: true }).click();
        await expect(drawer).toBeHidden();
      } else {
        await page.getByRole("button", { name: "Réduire la barre latérale" }).click();
        await expect(page.getByRole("button", { name: "Développer la barre latérale" })).toBeVisible();
        await page.reload();
        await expect(page.getByRole("button", { name: "Développer la barre latérale" })).toBeVisible();
        await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Commandes", exact: true }).click();
      }
      await expect(page.getByRole("heading", { name: "Commandes COD" })).toBeVisible();
      const filters = page.locator(".order-filters-toggle");
      if (width === 360) {
        await expect(filters).toHaveAttribute("aria-expanded", "false");
        await filters.click();
        await expect(page.locator(".order-filter-fields")).toBeVisible();
        await filters.click();
        await expect(page.locator(".order-filter-fields")).toBeHidden();
      } else {
        await expect(filters).toBeHidden();
        await expect(page.locator(".order-filter-fields")).toBeVisible();
      }
      const search = page.getByRole("searchbox", { name: "Rechercher des commandes" });
      await search.fill("TEST-AFFECTEE");
      await search.press("Enter");
      await expect(page.getByRole("link", { name: "TEST-AFFECTEE", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "TEST-NON-AFFECTEE", exact: true })).toHaveCount(0);
      await page.getByRole("button", { name: "Activer le mode sombre" }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      if (width === 1440) {
        await checkAccessibility(page, "Commandes en mode sombre");
        await page.getByRole("link", { name: "TEST-AFFECTEE", exact: true }).click();
        await page.getByLabel("Note d’appel").fill("Vérification du dialogue au clavier.");
        const decision = page.getByRole("button", { name: "Enregistrer la décision" });
        await decision.click();
        const confirmation = page.getByRole("dialog", { name: "Confirmer l’action" });
        await expect(confirmation.getByRole("button", { name: "Annuler" })).toBeFocused();
        await checkAccessibility(page, "Dialogue de confirmation");
        await page.keyboard.press("Escape");
        await expect(confirmation).toBeHidden();
        await expect(decision).toBeFocused();
        await expect(page.getByText("Confirmation · À traiter", { exact: true })).toBeVisible();
      }
      await page.goto(origin + "/administration");
      await expect(page).toHaveURL(origin + "/403");
      await expect(page.getByRole("heading", { name: "Accès refusé" })).toBeVisible();
    } finally { await context.close(); }
  });
}

test("landing photo loads and skip link is keyboard accessible", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Aller au contenu" })).toBeFocused();
  const photo = page.getByRole("img", { name: "Un commerçant prépare un colis dans son atelier." });
  await expect.poll(() => photo.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0), { timeout: 15000 }).toBe(true);
});
