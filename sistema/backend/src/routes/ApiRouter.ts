import path from 'path';
import { Router } from 'express';
import { DatabaseConnection } from '../config/DatabaseConnection';
import { CatalogoRepository } from '../repositories/CatalogoRepository';
import { CenarioRepository } from '../repositories/CenarioRepository';
import { CatalogoService } from '../services/CatalogoService';
import { CenarioService } from '../services/CenarioService';
import { LifeTableMathEngine } from '../services/LifeTableMathEngine';
import { CatalogoController } from '../controllers/CatalogoController';
import { CenarioController } from '../controllers/CenarioController';
import { AnaliseEcologicaController } from '../controllers/AnaliseEcologicaController';

/** Encadeia Repositórios → Services → Controllers e registra os endpoints sob /api. */
export class ApiRouter {
  public readonly router = Router();
  public static readonly SCRIPT_PATH = path.resolve(__dirname, '..', '..', 'database', 'script.sql');

  constructor(private readonly db: DatabaseConnection) {
    const catalogoRepo = new CatalogoRepository(db);
    const cenarioRepo = new CenarioRepository(db);
    const mathEngine = new LifeTableMathEngine();
    const catalogo = new CatalogoController(new CatalogoService(catalogoRepo));
    const cenarios = new CenarioController(new CenarioService(cenarioRepo, catalogoRepo, mathEngine));
    const analise = new AnaliseEcologicaController(mathEngine);
    this.configureRoutes(catalogo, cenarios, analise);
  }

  private configureRoutes(catalogo: CatalogoController, cenarios: CenarioController, analise: AnaliseEcologicaController): void {
    const r = this.router;
    r.get('/health', async (_req, res) => {
      const ok = await this.db.ping();
      res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'erro', banco: ok ? 'conectado' : 'indisponível', timestamp: new Date().toISOString() });
    });
    r.post('/database/seed', async (_req, res, next) => {
      try {
        await this.db.executeSqlScript(ApiRouter.SCRIPT_PATH);
        res.json({ ok: true, mensagem: 'script.sql reaplicado: carga inicial restaurada.' });
      } catch (e) { next(e); }
    });

    r.get('/catalogo/culturas', catalogo.listarCulturas);
    r.get('/catalogo/culturas/:id', catalogo.buscarCulturaPorId);
    r.get('/catalogo/pragas/:id', catalogo.buscarPragaPorId);
    r.get('/catalogo/areas-unirv', catalogo.listarAreasUnirv);
    r.get('/catalogo/usuarios', catalogo.listarUsuarios);

    r.get('/cenarios', cenarios.listarCenarios);
    r.get('/cenarios/:id', cenarios.buscarCenario);
    r.post('/cenarios', cenarios.criarCenario);
    r.put('/cenarios/:id', cenarios.atualizarMetadados);
    r.post('/cenarios/:id/ativar', cenarios.ativarCenario);
    r.put('/cenarios/:id/coleta', cenarios.sincronizarColeta);
    r.patch('/cenarios/:id/talhoes/:num/contagem', cenarios.atualizarCelulaContagem);
    r.patch('/cenarios/:id/talhoes/:num/amostras/:idx', cenarios.atualizarCoordenadaAmostra);
    r.post('/cenarios/:id/talhoes/:num/mover-regiao', cenarios.moverRegiaoTalhao);
    r.post('/cenarios/:id/duplicar', cenarios.duplicarCenario);
    r.delete('/cenarios/:id', cenarios.excluirCenario);

    r.post('/analise/calcular', analise.calcularTabelaDeVida);
  }
}
