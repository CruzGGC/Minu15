-- Idempotente: corre no arranque do contentor e de novo depois da importação OSM (npm run db:init)
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS hstore;

CREATE TABLE IF NOT EXISTS api_cache (
    key text PRIMARY KEY,
    value jsonb NOT NULL,
    expires_at timestamptz NOT NULL
);

-- Índices nas colunas de etiquetas OSM usadas pelos filtros de src/lib/poi.ts (depois da importação)
DO $$
DECLARE
    t text;
    c text;
BEGIN
    FOREACH t IN ARRAY ARRAY['planet_osm_point', 'planet_osm_polygon'] LOOP
        IF to_regclass('public.' || t) IS NOT NULL THEN
            FOREACH c IN ARRAY ARRAY['amenity', 'shop', 'leisure', 'tourism', 'office'] LOOP
                EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I USING btree (%I) WHERE %I IS NOT NULL',
                               'idx_' || t || '_' || c, t, c, c);
            END LOOP;
        END IF;
    END LOOP;
END $$;
