// Substitui $app/env/private nos testes Vitest: lê process.env no momento do teste (test.env do projeto).
export const DATABASE_URL = process.env.DATABASE_URL ?? '';
export const ORS_API_URL = process.env.ORS_API_URL ?? 'https://ors.test';
export const ORS_API_KEY = process.env.ORS_API_KEY ?? 'test-key';
export const GEOAPI_URL = process.env.GEOAPI_URL ?? 'https://geoapi.test';
