import { NextFunction, Request, Response } from 'express';
import { ApiException } from '../models/DomainModels';
import { CenarioService } from '../services/CenarioService';

/** Endpoints /api/cenarios/* (CRUD, coleta, georreferenciamento, duplicação). */
export class CenarioController {
  constructor(private readonly service: CenarioService) {}

  private numeroTalhao(req: Request): number {
    const n = Number(req.params.num);
    if (!Number.isInteger(n) || n < 1) throw ApiException.badRequest('Número de talhão inválido.');
    return n;
  }

  listarCenarios = async (_req: Request, res: Response, next: NextFunction) => {
    try { res.json(await this.service.listar()); } catch (e) { next(e); }
  };

  buscarCenario = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(await this.service.buscarComAnalise(String(req.params.id))); } catch (e) { next(e); }
  };

  criarCenario = async (req: Request, res: Response, next: NextFunction) => {
    try { res.status(201).json(await this.service.criarNovoCenario(req.body)); } catch (e) { next(e); }
  };

  atualizarMetadados = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(await this.service.atualizarMetadados(String(req.params.id), req.body ?? {})); } catch (e) { next(e); }
  };

  ativarCenario = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(await this.service.ativar(String(req.params.id))); } catch (e) { next(e); }
  };

  sincronizarColeta = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(await this.service.sincronizarColeta(String(req.params.id), req.body)); } catch (e) { next(e); }
  };

  atualizarCelulaContagem = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(await this.service.atualizarCelula(String(req.params.id), this.numeroTalhao(req), req.body ?? {})); } catch (e) { next(e); }
  };

  atualizarCoordenadaAmostra = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idx = Number(req.params.idx);
      res.json(await this.service.atualizarCoordenada(String(req.params.id), this.numeroTalhao(req), idx, Number(req.body?.lat), Number(req.body?.lng)));
    } catch (e) { next(e); }
  };

  moverRegiaoTalhao = async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await this.service.moverRegiaoDoTalhao(String(req.params.id), this.numeroTalhao(req), Number(req.body?.lat), Number(req.body?.lng)));
    } catch (e) { next(e); }
  };

  duplicarCenario = async (req: Request, res: Response, next: NextFunction) => {
    try { res.status(201).json(await this.service.duplicar(String(req.params.id))); } catch (e) { next(e); }
  };

  excluirCenario = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(await this.service.excluir(String(req.params.id))); } catch (e) { next(e); }
  };
}
