import 'dotenv/config';
import { DatabaseConnection } from '../config/DatabaseConnection';
import { ApiRouter } from '../routes/ApiRouter';

/** Reaplica o script.sql (DDL + carga inicial) no PostgreSQL configurado. */
async function main(): Promise<void> {
  const db = DatabaseConnection.getInstance();
  await db.executeSqlScript(ApiRouter.SCRIPT_PATH);
  console.log('Banco de dados recriado a partir de database/script.sql.');
  await db.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
