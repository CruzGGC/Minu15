-- Idempotente: corre no arranque do contentor e de novo depois da importação OSM (npm run db:init)
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS hstore;

CREATE TABLE IF NOT EXISTS api_cache (
    key text PRIMARY KEY,
    value jsonb NOT NULL,
    expires_at timestamptz NOT NULL
);

DO $$
BEGIN
    IF to_regclass('public.planet_osm_point') IS NOT NULL THEN
        CREATE INDEX IF NOT EXISTS idx_planet_osm_point_amenity ON planet_osm_point USING btree (amenity);
        CREATE INDEX IF NOT EXISTS idx_planet_osm_point_shop ON planet_osm_point USING btree (shop);
        CREATE INDEX IF NOT EXISTS idx_planet_osm_point_leisure ON planet_osm_point USING btree (leisure);
    END IF;
END $$;
