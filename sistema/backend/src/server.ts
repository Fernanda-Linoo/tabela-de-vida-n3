import 'dotenv/config';
import { AppServer } from './AppServer';

new AppServer().start().catch((err) => {
  console.error('Falha ao iniciar o servidor:', err?.message ?? err);
  console.error('Verifique se o PostgreSQL está rodando e as variáveis PGHOST/PGUSER/PGPASSWORD/PGDATABASE (.env).');
  process.exit(1);
});
