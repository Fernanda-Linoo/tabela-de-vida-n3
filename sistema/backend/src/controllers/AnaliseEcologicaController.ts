import { NextFunction, Request, Response } from 'express';
import { ApiException } from '../models/DomainModels';
import { LifeTableMathEngine } from '../services/LifeTableMathEngine';

/** POST /api/analise/calcular — executa o LifeTableMathEngine sobre um payload de talhões/fases. */
export class AnaliseEcologicaController {
  constructor(private readonly engine: LifeTableMathEngine) {}

  calcularTabelaDeVida = (req: Request, res: Response, next: NextFunction) => {
    try {
      const { fases, talhoes, usar100rxPlanilha, lxBase } = req.body ?? {};
      if (!Array.isArray(fases) || fases.length < 2) throw ApiException.badRequest('Informe ao menos 2 fases em "fases".');
      if (!Array.isArray(talhoes) || talhoes.length < 1) throw ApiException.badRequest('Informe ao menos 1 talhão em "talhoes".');
      res.json(this.engine.computeCompleteAnalysis(talhoes, fases, { usar100rxPlanilha: !!usar100rxPlanilha, lxBase }));
    } catch (e) { next(e); }
  };
}
