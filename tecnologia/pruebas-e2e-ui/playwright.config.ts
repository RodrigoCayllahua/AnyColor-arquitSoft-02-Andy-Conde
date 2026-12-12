// Pruebas End to End de la interfaz: un navegador real abre la web publicada y la usa
// como lo haría una clienta, en PC y en celular. URL: variable E2E_URL (por defecto producción).
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './pruebas',
  timeout: 90_000, // la API gratis de Render puede tardar en despertar
  expect: { timeout: 30_000 },
  retries: 2,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'reporte' }]],
  use: {
    baseURL: process.env.E2E_URL ?? 'https://anycolor-salon.vercel.app',
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'PC', use: { ...devices['Desktop Chrome'] } },
    { name: 'Celular', use: { ...devices['Pixel 7'] } },
  ],
});
