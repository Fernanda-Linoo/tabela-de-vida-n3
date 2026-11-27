import { DatabaseConnection } from '../config/DatabaseConnection';
import { AreaExperimentalModel, CulturaModel, PragaModel, UsuarioModel } from '../models/DomainModels';

/** Consultas parametrizadas sobre culturas, pragas, áreas experimentais e usuários. */
export class CatalogoRepository {
  constructor(private readonly db: DatabaseConnection) {}

  private mapPraga(r: any): PragaModel {
    return {
      id: r.id,
      culturaId: r.cultura_id,
      nomeComum: r.nome_comum,
      nomeCientifico: r.nome_cientifico,
      ordem: r.ordem,
      faseCriticaTipica: r.fase_critica_tipica,
      descricao: r.descricao,
      imagem: r.imagem,
      fasesSugeridas: Array.isArray(r.fases_sugeridas) ? r.fases_sugeridas : [],
    };
  }

  private mapCultura(r: any, pragas: PragaModel[]): CulturaModel {
    return {
      id: r.id,
      nome: r.nome,
      nomeCientifico: r.nome_cientifico,
      familia: r.familia,
      descricao: r.descricao,
      imagem: r.imagem,
      pragas,
    };
  }

  async listarCulturasComPragas(): Promise<CulturaModel[]> {
    const culturas = await this.db.query('SELECT * FROM culturas ORDER BY nome');
    const pragas = await this.db.query('SELECT * FROM pragas ORDER BY nome_comum');
    const porCultura = new Map<string, PragaModel[]>();
    for (const p of pragas.rows) {
      const lista = porCultura.get(p.cultura_id) ?? [];
      lista.push(this.mapPraga(p));
      porCultura.set(p.cultura_id, lista);
    }
    return culturas.rows.map((c) => this.mapCultura(c, porCultura.get(c.id) ?? []));
  }

  async buscarCulturaPorId(id: string): Promise<CulturaModel | null> {
    const c = await this.db.query('SELECT * FROM culturas WHERE id = $1', [id]);
    if (!c.rows[0]) return null;
    const p = await this.db.query('SELECT * FROM pragas WHERE cultura_id = $1 ORDER BY nome_comum', [id]);
    return this.mapCultura(c.rows[0], p.rows.map((r) => this.mapPraga(r)));
  }

  async buscarPragaPorId(id: string): Promise<PragaModel | null> {
    const r = await this.db.query('SELECT * FROM pragas WHERE id = $1', [id]);
    return r.rows[0] ? this.mapPraga(r.rows[0]) : null;
  }

  async listarAreasExperimentais(): Promise<AreaExperimentalModel[]> {
    const r = await this.db.query('SELECT * FROM areas_experimentais ORDER BY nome');
    return r.rows.map((a) => ({
      id: a.id,
      nome: a.nome,
      nomeCurto: a.nome_curto,
      descricao: a.descricao,
      dmsLat: a.dms_lat,
      dmsLng: a.dms_lng,
      latitude: Number(a.latitude),
      longitude: Number(a.longitude),
      areaHa: a.area_ha === null ? null : Number(a.area_ha),
    }));
  }

  async listarUsuarios(): Promise<UsuarioModel[]> {
    const r = await this.db.query('SELECT * FROM usuarios ORDER BY id');
    return r.rows.map((u) => ({
      id: u.id,
      nome: u.nome,
      email: u.email,
      creaRegistro: u.crea_registro,
      instituicao: u.instituicao,
      cargo: u.cargo,
    }));
  }

  async buscarUsuarioPorNome(nome: string): Promise<UsuarioModel | null> {
    const r = await this.db.query('SELECT * FROM usuarios WHERE lower(nome) = lower($1) LIMIT 1', [nome]);
    const u = r.rows[0];
    return u
      ? { id: u.id, nome: u.nome, email: u.email, creaRegistro: u.crea_registro, instituicao: u.instituicao, cargo: u.cargo }
      : null;
  }
}
