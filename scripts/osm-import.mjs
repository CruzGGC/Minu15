// Descarrega o extrato OSM de Portugal (Geofabrik) se faltar e importa-o para o PostGIS com osm2pgsql.
import { createWriteStream, existsSync, mkdirSync, renameSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { execSync } from 'node:child_process';

const URL = 'https://download.geofabrik.de/europe/portugal-latest.osm.pbf';
const DIR = 'data/geofabrik';
const FILE = `${DIR}/portugal-latest.osm.pbf`;

if (!existsSync(FILE)) {
	mkdirSync(DIR, { recursive: true });
	console.log(`A descarregar ${URL} ...`);
	const res = await fetch(URL);
	if (!res.ok || !res.body) throw new Error(`Download falhou: HTTP ${res.status}`);
	const total = Number(res.headers.get('content-length')) || 0;
	let done = 0;
	let lastPct = -1;
	const body = Readable.fromWeb(res.body);
	body.on('data', (chunk) => {
		done += chunk.length;
		const pct = total ? Math.floor((done / total) * 100) : -1;
		if (pct !== lastPct && pct % 5 === 0) {
			lastPct = pct;
			process.stdout.write(`\r${pct}% (${(done / 1e6).toFixed(0)} MB)`);
		}
	});
	// Escreve para um ficheiro temporário para não deixar um .pbf truncado se o download falhar
	await pipeline(body, createWriteStream(`${FILE}.part`));
	renameSync(`${FILE}.part`, FILE);
	console.log('\nDownload concluído.');
}

const run = (cmd) => execSync(cmd, { stdio: 'inherit' });
console.log('A importar com osm2pgsql (pode demorar bastante)...');
run('docker compose --profile tools run --rm osm');
console.log('A criar índices...');
run('npm run db:init');
console.log('Importação concluída.');
