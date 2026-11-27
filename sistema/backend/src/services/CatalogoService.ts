import { CatalogoRepository } from '../repositories/CatalogoRepository';
import { ApiException, AreaExperimentalModel, CulturaModel, PragaModel, UsuarioModel } from '../models/DomainModels';

/** Regras de negócio e validações sobre os catálogos agronômicos e as estações da UniRV. */
export class CatalogoService {
  constructor(private readonly repo: CatalogoRepository) {}

  listarCulturas(): Promise<CulturaModel[]> {
    return this.repo.listarCulturasComPragas();
  }

  async buscarCultura(id: string): Promise<CulturaModel> {
    const c = await this.repo.buscarCulturaPorId(id);
    if (!c) throw ApiException.notFound(`Cultura '${id}' não encontrada.`);
    return c;
  }

  async buscarPraga(id: string): Promise<PragaModel> {
    const p = await this.repo.buscarPragaPorId(id);
    if (!p) throw ApiException.notFound(`Praga '${id}' não encontrada.`);
    return p;
  }

  listarAreasUnirv(): Promise<AreaExperimentalModel[]> {
    return this.repo.listarAreasExperimentais();
  }

  listarUsuarios(): Promise<UsuarioModel[]> {
    return this.repo.listarUsuarios();
  }
}
