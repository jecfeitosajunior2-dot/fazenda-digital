import { test, expect } from "@playwright/test";

const email = process.env.E2E_AUTH_EMAIL;
const password = process.env.E2E_AUTH_PASSWORD;

test.describe("peso operacional", () => {
  test.skip(!email || !password, "Defina E2E_AUTH_EMAIL e E2E_AUTH_PASSWORD");

  test("fluxo peso: login → offline → pesagem → sync page", async ({ page, context }) => {
    await page.goto("/login");
    await page.getByLabel(/e-?mail/i).fill(email!);
    await page.getByLabel(/senha|password/i).fill(password!);
    await page.getByRole("button", { name: /entrar|login/i }).click();
    await page.waitForURL(/\/(home|dashboard|menu|rebanho)?/i, { timeout: 60_000 });

    await context.setOffline(true);
    await page.goto("/peso");
    await expect(page.getByText(/Pesagens/i).first()).toBeVisible({ timeout: 15_000 });

    await context.setOffline(false);
    await page.goto("/sync");
    await expect(
      page.getByText(/sincroniz|aguardando|fila|protegidos|revisão/i).first(),
    ).toBeVisible({ timeout: 30_000 });
  });

  test("peso feature flag: rota acessível quando autenticado", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel(/e-?mail/i).fill(email!);
    await page.getByLabel(/senha|password/i).fill(password!);
    await page.getByRole("button", { name: /entrar|login/i }).click();
    await page.waitForURL(/\/(home|dashboard|menu)?/i, { timeout: 60_000 });

    await page.goto("/peso");
    const blocked = page.getByText(/em construção/i);
    const operational = page.getByText(/Nova pesagem/i);
    await expect(operational.or(blocked)).toBeVisible({ timeout: 15_000 });
  });
});
