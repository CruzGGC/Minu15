-- Dados mínimos com a forma das tabelas do osm2pgsql, à volta de (38.7369, -9.1427) em Lisboa.
CREATE TABLE IF NOT EXISTS planet_osm_point (
    osm_id bigint, name text, amenity text, shop text, leisure text, tourism text, office text,
    way geometry(Point, 3857)
);
CREATE TABLE IF NOT EXISTS planet_osm_polygon (
    osm_id bigint, name text, amenity text, shop text, leisure text, tourism text, office text,
    way geometry(Geometry, 3857)
);
CREATE INDEX IF NOT EXISTS planet_osm_point_way_idx ON planet_osm_point USING gist (way);
CREATE INDEX IF NOT EXISTS planet_osm_polygon_way_idx ON planet_osm_polygon USING gist (way);
TRUNCATE planet_osm_point, planet_osm_polygon;

INSERT INTO planet_osm_point (osm_id, name, amenity, shop, leisure, way)
SELECT id, name, amenity, shop, leisure, ST_Transform(ST_SetSRID(ST_MakePoint(-9.1427 + dlng, 38.7369 + dlat), 4326), 3857)
FROM (VALUES
    (1, 'Farmácia Norte', 'pharmacy', NULL, NULL, 0.0018, 0.0),       -- ~200 m N
    (2, 'Farmácia Este', 'pharmacy', NULL, NULL, 0.0, 0.0023),        -- ~200 m E
    (3, 'Escola Básica', 'school', NULL, NULL, -0.0045, 0.0),         -- ~500 m S
    (4, 'Mercearia', NULL, 'supermarket', NULL, 0.0, -0.00345),       -- ~300 m O
    (5, 'Esquadra', 'police', NULL, NULL, 0.0036, 0.0),               -- ~400 m N
    (6, 'Farmácia Longe', 'pharmacy', NULL, NULL, 0.045, 0.0)         -- ~5 km N
) AS v(id, name, amenity, shop, leisure, dlat, dlng);

-- Parque como polígono (~150 m de lado) ~600 m a este
INSERT INTO planet_osm_polygon (osm_id, name, leisure, way)
VALUES (7, 'Jardim', 'park', ST_Transform(ST_MakeEnvelope(-9.1427 + 0.0069 - 0.00086, 38.7369 - 0.000675,
                                                          -9.1427 + 0.0069 + 0.00086, 38.7369 + 0.000675, 4326), 3857));
