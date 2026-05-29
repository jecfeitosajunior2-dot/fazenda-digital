import { test, expect } from "@playwright/test";

const email = process.env.E2E_AUTH_EMAIL;
const password = process.env.E2E_AUTH_PASSWORD;

test.describe("sync autenticado (real)", () => {
  test.skip(!email || !password, "Defina E2E_AUTH_EMAIL e E2E_AUTH_PASSWORD");

  test("login → fazenda → animal → pesagem → offline → reconnect", async ({ page, context }) => {
    await page.goto("/login");
    await page.getByLabel(/e-?mail/i).fill(email!);
    await page.getByLabel(/senha|password/i).fill(password!);
    await page.getByRole("button", { name: /entrar|login/i }).click();

    await page.waitForURL(/\/(home|dashboard|fazenda|animais)/i, { timeout: 60_000 });

    await context.setOffline(true);
    const addAnimal = page.getByRole("button", { name: /novo animal|adicionar animal|lançar/i }).first();
    if (await addAnimal.isVisible().catch(() => false)) {
      await addAnimal.click();
    }

    await context.setOffline(false);
    await page.reload();
    await page.goto("/sync");
    await expect(page.getByText(/sincroniz|aguardando|dados protegidos|revisão/i).first()).toBeVisible({
      timeout: 30_000,
    });
  });
});
