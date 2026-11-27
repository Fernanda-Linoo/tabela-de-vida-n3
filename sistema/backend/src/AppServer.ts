import express, { Application } from 'express';
import cors from 'cors';
import { Server } from 'http';
import { DatabaseConnection } from './config/DatabaseConnection';
import { ApiRouter } from './routes/ApiRouter';
import { ErrorHandlerMiddleware } from './middlewares/ErrorHandlerMiddleware';

/** Configura o Express (CORS, JSON, logger), monta o ApiRouter e sobe o servidor HTTP. */
export class AppServer {
  public readonly app: Application = express();
  private server: Server | null = null;

  constructor(private readonly port: number = Number(process.env.PORT ?? 3000)) {
    this.configureMiddlewares();
    this.configureRoutes();
  }

  private configureMiddlewares(): void {
    this.app.use(cors({ origin: (process.env.CORS_ORIGIN ?? 'http://localhost:4200').split(',') }));
    this.app.use(express.json({ limit: '5mb' }));
    this.app.use((req, res, next) => {
      const t0 = Date.now();
      res.on('finish', () => console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - t0} ms)`));
      next();
    });
  }

  private configureRoutes(): void {
    this.app.use('/api', new ApiRouter(DatabaseConnection.getInstance()).router);
    this.app.use(ErrorHandlerMiddleware.notFoundHandler);
    this.app.use(ErrorHandlerMiddleware.handle);
  }

  async start(): Promise<void> {
    const db = DatabaseConnection.getInstance();
    const aplicado = await db.ensureSchema(ApiRouter.SCRIPT_PATH);
    if (aplicado) console.log('script.sql aplicado: esquema e carga inicial criados no PostgreSQL.');
    await new Promise<void>((resolve) => {
      this.server = this.app.listen(this.port, () => resolve());
    });
    console.log(`API da Tabela de Vida rodando em http://localhost:${this.port}/api`);
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve) => (this.server ? this.server.close(() => resolve()) : resolve()));
    await DatabaseConnection.getInstance().close();
  }
}
