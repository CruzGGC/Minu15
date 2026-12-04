import { defineEnvVars } from '@sveltejs/kit/env';

// Standard Schema mínimo: aceita valor em falta e aplica um valor por omissão (evita depender de valibot)
const optional = (fallback: string) => ({
	'~standard': {
		version: 1 as const,
		vendor: 'minu15',
		validate: (value: unknown) => ({
			value: typeof value === 'string' && value !== '' ? value : fallback
		})
	}
});

export const variables = defineEnvVars({
	DATABASE_URL: { schema: optional('postgres://postgres:postgres@localhost:5432/minu15') },
	ORS_API_URL: { schema: optional('https://api.heigit.org/openrouteservice') },
	ORS_API_KEY: { schema: optional('') },
	GEOAPI_URL: { schema: optional('https://json.geoapi.pt') }
});
