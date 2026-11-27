import { NextFunction, Request, Response } from 'express';
import { CatalogoService } from '../services/CatalogoService';

/** Endpoints /api/catalogo/* (culturas, pragas, áreas da UniRV e usuários). */
export class CatalogoController {
  constructor(private readonly service: CatalogoService) {}

  listarCulturas = async (_req: Request, res: Response, next: NextFunction) => {
    try { res.json(await this.service.listarCulturas()); } catch (e) { next(e); }
  };

  buscarCulturaPorId = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(await this.service.buscarCultura(String(req.params.id))); } catch (e) { next(e); }
  };

  buscarPragaPorId = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(await this.service.buscarPraga(String(req.params.id))); } catch (e) { next(e); }
  };

  listarAreasUnirv = async (_req: Request, res: Response, next: NextFunction) => {
    try { res.json(await this.service.listarAreasUnirv()); } catch (e) { next(e); }
  };

  listarUsuarios = async (_req: Request, res: Response, next: NextFunction) => {
    try { res.json(await this.service.listarUsuarios()); } catch (e) { next(e); }
  };
}
