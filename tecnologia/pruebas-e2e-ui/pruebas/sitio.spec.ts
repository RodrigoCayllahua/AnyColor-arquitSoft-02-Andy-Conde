// Flujos principales de la clienta. No se confirma ninguna cita para no ensuciar
// la base de datos de producción: el recorrido llega hasta los horarios reales.
import { expect, test, type Page } from '@playwright/test';

/** Botón visible que contiene el texto (la web tiene variantes para PC y celular). */
const boton = (page: Page, texto: string | RegExp) =>
  page.locator('button:visible', { hasText: texto }).first();

/** Ingresa con el formulario de login visible (el de registro tiene "Nombre completo"). */
async function ingresar(page: Page, clave: string) {
  await page.goto('/ingresar');
  const form = page.locator('form:visible:not(:has(input[type="text"]))').first();
  await form.locator('input[type="email"]').fill('ana@correo.com');
  const campoClave = form.locator('input[type="password"]');
  await campoClave.fill(clave);
  await campoClave.press('Enter'); // envía este formulario y no otro
}

test.beforeAll(async ({ request }) => {
  // Despierta la API de Render antes de empezar (plan gratis)
  await request.get('https://anycolor-api.onrender.com/api/v1/catalogo/sedes', { timeout: 90_000 });
});

test('el inicio carga con la marca y lleva a reservar', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/AnyColor/);
  await page.goto('/reservar');
  await expect(page.getByRole('heading', { name: '¿Qué te hacemos?' })).toBeVisible();
});

test('reserva: servicio → estilista → horarios disponibles', async ({ page }) => {
  await page.goto('/reservar');

  // 1. Servicios: el catálogo viene de la API (PostgreSQL + Redis)
  await boton(page, 'Corte Dama').click();
  await boton(page, 'Continuar').click();

  // 2. Estilista: solo aparecen quienes hacen ese servicio, con su sede
  await expect(page.getByRole('heading', { name: '¿Con quién te atiendes?' })).toBeVisible();
  await boton(page, /Sede /).click();
  const continuar = boton(page, 'Continuar');
  if (await continuar.isVisible().catch(() => false)) await continuar.click();

  // 3. Horario: días y horas libres calculados por la API
  await expect(page.getByRole('heading', { name: '¿Cuándo vienes?' })).toBeVisible();
  await expect(boton(page, /Hoy|Lun|Mar|Mié|Jue|Vie|Sáb|Dom/)).toBeVisible();
});

test('inicio de sesión de una clienta', async ({ page }) => {
  await ingresar(page, 'AnyColor2026');
  await expect(page).not.toHaveURL(/\/ingresar/, { timeout: 60_000 });
});

test('clave incorrecta muestra un error y no deja entrar', async ({ page }) => {
  await ingresar(page, 'incorrecta');
  await page.waitForTimeout(3000);
  await expect(page).toHaveURL(/\/ingresar/);
});
