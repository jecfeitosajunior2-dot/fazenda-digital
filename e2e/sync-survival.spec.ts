import { test, expect } from "@playwright/test";

test.describe("Sobrevivência básica do app", () => {
  test("app abre e exibe tela de autenticação ou menu", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("body")).toBeVisible();
    const hasAuth = await page.getByRole("heading", { name: /entrar|login|fazenda/i }).count();
    const hasContent = await page.locator("main, #root").count();
    expect(hasContent).toBeGreaterThan(0);
    expect(hasAuth + hasContent).toBeGreaterThan(0);
  });

  test("rota /sync carrega central de sincronização", async ({ page }) => {
    await page.goto("/sync");
    await expect(page.getByText(/central de sincronização|sincronização offline/i)).toBeVisible({
      timeout: 15_000,
    });
  });

  test("cold boot: página responde sem tela branca", async ({ page }) => {
    await page.goto("/splash", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#root")).not.toBeEmpty();
  });
});
