// Esvazia a cache de respostas das APIs externas (tabela api_cache).
import postgres from 'postgres';

try {
	process.loadEnvFile();
} catch {
	// sem .env: usa as variáveis do ambiente
}
if (!process.env.DATABASE_URL) {
	console.error('DATABASE_URL não definida (ver .env.example)');
	process.exit(1);
}
const sql = postgres(process.env.DATABASE_URL);
await sql`TRUNCATE api_cache`;
await sql.end();
console.log('Cache esvaziada.');
