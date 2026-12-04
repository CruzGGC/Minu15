import { defineEnvVars } from '@sveltejs/kit/env';

// Todas opcionais: em falta, usa o valor por omissão
const optional = (fallback: string) => (value: string | undefined) => value || fallback;

export const variables = defineEnvVars({
	DATABASE_URL: { schema: optional('postgres://postgres:postgres@localhost:5432/minu15') },
	ORS_API_URL: { schema: optional('https://api.heigit.org/openrouteservice') },
	ORS_API_KEY: { schema: optional('') },
	GEOAPI_URL: { schema: optional('https://json.geoapi.pt') }
});
