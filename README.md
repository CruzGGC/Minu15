# Minu15 - Cidade em 15 Minutos

O Minu15 é uma aplicação web para visualizar e analisar a acessibilidade urbana em Portugal segundo o conceito de "Cidade de 15 Minutos": um modelo de cidade onde cada pessoa chega a todas as necessidades básicas em 15 minutos a pé ou de bicicleta.

## Ferramentas

- **Mapa** (`/mapa`): clique num ponto (ou pesquise uma localidade) para ver a área acessível a pé, de bicicleta ou de carro em 5–30 minutos, os serviços dentro dela e uma pontuação de acessibilidade com pesos à sua escolha.
- **Localizador Ideal** (`/localizador`): escolha os serviços que lhe importam e a sua importância; a aplicação mostra num mapa de calor as zonas que melhor os satisfazem e lista as melhores.
- **Censos** (`/censos`): explore os Censos 2011 e 2021 de qualquer distrito, município ou freguesia, com o limite no mapa e um relatório completo com gráficos.

Os serviços estão organizados em 6 categorias e 21 tipos: saúde, educação, comércio e serviços, segurança e serviços de emergência, administração pública, e cultura e lazer.

## Arquitetura

```
┌──────────────────────┐    ┌──────────────────────────┐    ┌───────────────────────┐
│  Browser             │    │  SvelteKit (Node)        │    │  Serviços externos    │
│  Svelte 5 + MapLibre │◄──►│  páginas + rotas /api/*  │◄──►│  OpenRouteService     │
│  (mapa, painéis)     │    │  chaves só no servidor   │    │  GeoAPI.pt, Photon    │
└──────────────────────┘    └────────────┬─────────────┘    └───────────────────────┘
                                         │
                                         ▼
                             ┌──────────────────────────┐
                             │  PostgreSQL + PostGIS    │
                             │  POIs do OpenStreetMap   │
                             │  + cache das APIs        │
                             └──────────────────────────┘
```

- `src/lib/poi.ts`: tipos de POI, filtros de etiquetas OSM, pesos e fórmula de pontuação (módulo único partilhado por servidor e cliente).
- `src/lib/server/`: acesso à base de dados, cache (`api_cache`) e cliente da GeoAPI.pt.
- `src/routes/api/`: `isocrona`, `pesquisa`, `pois`, `estatisticas`, `localizador` e o proxy `geoapi`.
- `src/routes/{mapa,localizador,censos}/`: as três ferramentas; `src/routes/+page.svelte` é a página inicial.
- O Localizador calcula a grelha em SQL (PostGIS, vizinho mais próximo por KNN).
- As respostas da OpenRouteService e da GeoAPI.pt ficam 30 dias na tabela `api_cache`; se o serviço falhar, é usada a cópia antiga.

### Pontuação de acessibilidade

Para cada tipo de serviço escolhido, contam até 3 ocorrências dentro da área, multiplicadas pelo peso (1–10). Esse valor vale 80 % da pontuação. Os outros 20 % vêm da diversidade, ou seja, das categorias presentes de entre as 6. A pontuação é depois ajustada ao tempo escolhido e penalizada (×0,8) quando faltam serviços essenciais: saúde, alimentação ou ensino. O resultado vai de 0 a 100.

## Instalação

Pré-requisitos: Docker, Node 22 ou mais recente e cerca de 4 GB de disco para os dados do OpenStreetMap.

```sh
cp .env.example .env          # preencha ORS_API_KEY (chave gratuita em https://openrouteservice.org)
docker compose up -d db       # PostgreSQL + PostGIS em localhost:5432
npm ci
npm run osm:import            # descarrega Portugal (Geofabrik) e importa para o PostGIS
npm run dev                   # http://localhost:5173
```

A importação demora alguns minutos. Para atualizar os dados, volte a correr `npm run osm:import`.

`npm run cache:clear` esvazia a cache das APIs externas.

### Execução tipo produção

```sh
docker compose up --build     # app em http://localhost:3000
```

## Testes

```sh
npm run check                 # tipos (svelte-check)
npm test                      # testes unitários
npm run test:db               # testes com PostGIS; precisa da base minu15_test:
                              #   docker compose exec db createdb -U postgres minu15_test
npm run test:e2e              # Playwright (usa a base minu15_test)
```

## Resolução de problemas

- **As isócronas não aparecem**: confirme `ORS_API_KEY` em `.env`. A chave gratuita tem limite diário de pedidos.
- **Não aparecem POIs nem pontuação**: a importação OSM não foi feita; corra `npm run osm:import`.
- **Censos sem resposta**: a GeoAPI.pt pode estar em baixo. Os dados já consultados continuam a vir da cache.

## Agradecimentos

- GeoAPI.pt pelos dados geográficos e dos Censos de Portugal
- OpenStreetMap e Geofabrik pelos dados de POIs
- OpenFreeMap pelo mapa base e Photon (Komoot) pela pesquisa
- Instituto Nacional de Estatística pelos dados demográficos
