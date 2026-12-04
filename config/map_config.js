/**
 * Configuração do Mapa
 * Contém URLs de provedores de tiles e atribuições
 */

// Provedores de tiles
const MAP_TILE_PROVIDERS = {
    // OpenStreetMap (padrão)
    osm: {
        name: 'OSM',
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19
    },
    // Claro (ESRI Light Gray + etiquetas). Os mapas Carto passaram a exigir chave de API.
    positron: {
        name: 'Claro',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        labels: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors',
        maxNativeZoom: 16,
        maxZoom: 19
    },
    // Escuro (ESRI Dark Gray + etiquetas)
    dark_matter: {
        name: 'Escuro',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        labels: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors',
        maxNativeZoom: 16,
        maxZoom: 19
    },
    // OpenTopoMap (topográfico)
    topo: {
        name: 'Topo',
        url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
        attribution: 'Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="http://viewfinderpanoramas.org">SRTM</a> | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a>',
        maxZoom: 17
    },
    // ESRI World Imagery (satélite)
    satellite: {
        name: 'Satélite',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community',
        maxZoom: 19
    },
    // OSM France (substitui o Carto Voyager)
    voyager: {
        name: 'OSM França',
        url: 'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, tiles &copy; OpenStreetMap France',
        maxZoom: 19
    },
    // ESRI World Street Map
    esri_streets: {
        name: 'ESRI Ruas',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN, Esri Japan, METI, Esri China (Hong Kong), Esri (Thailand), TomTom, 2012',
        maxZoom: 19
    },
    // NOVO: ESRI WorldGrayCanvas - Útil para visualização de dados (substituindo watercolor)
    esri_gray: {
        name: 'ESRI Cinza',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        labels: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
        maxNativeZoom: 16,
        maxZoom: 19
    },
    // NOVO: OpenStreetMap HOT - Estilo humanitário, bom para resposta a desastres (substituindo terrain)
    osm_hot: {
        name: 'OSM HOT',
        url: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, Tiles style by <a href="https://www.hotosm.org/" target="_blank">Humanitarian OpenStreetMap Team</a>',
        maxZoom: 19
    }
};

// Definir provedor de tiles padrão
const DEFAULT_TILE_PROVIDER = 'positron';

// Cria a camada do mapa base (com a camada de etiquetas, se o fornecedor tiver uma)
function createTileLayer(provider) {
    const cfg = MAP_TILE_PROVIDERS[provider] || MAP_TILE_PROVIDERS[DEFAULT_TILE_PROVIDER];
    const opts = { attribution: cfg.attribution, maxZoom: cfg.maxZoom, maxNativeZoom: cfg.maxNativeZoom || cfg.maxZoom };
    const layers = [L.tileLayer(cfg.url, opts)];
    if (cfg.labels) {
        layers.push(L.tileLayer(cfg.labels, { maxZoom: opts.maxZoom, maxNativeZoom: opts.maxNativeZoom, pane: 'overlayPane' }));
    }
    return L.layerGroup(layers);
}
