import { PoolClient } from 'pg';
import { DatabaseConnection } from '../config/DatabaseConnection';
import {
  AtualizarCenarioMetadadosDTO,
  CenarioAnaliticoModel,
  FaseModel,
  TalhaoModel,
} from '../models/DomainModels';

type Executor = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };

/** Leitura e escrita relacional dos cenários analíticos e de toda a sua coleta. */
export class CenarioRepository {
  constructor(private readonly db: DatabaseConnection) {}

  private fmt(d: Date | string): string {
    const dt = d instanceof Date ? d : new Date(d);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())} ${p(dt.getHours())}:${p(dt.getMinutes())}`;
  }

  /** Monta os cenários completos (fases, talhões, amostras e contagens). */
  private async carregar(where: string, params: unknown[]): Promise<CenarioAnaliticoModel[]> {
    const cen = await this.db.query(
      `SELECT c.*, cu.nome AS cultura_nome, cu.nome_cientifico AS cultura_cientifico,
              p.nome_comum AS praga_nome, p.nome_cientifico AS praga_cientifico, p.ordem AS praga_ordem
         FROM cenarios_analiticos c
         JOIN culturas cu ON cu.id = c.cultura_id
         JOIN pragas p ON p.id = c.praga_id
        ${where}
        ORDER BY c.criado_em DESC`,
      params,
    );
    if (cen.rows.length === 0) return [];
    const ids = cen.rows.map((r) => r.id);

    const fases = await this.db.query(
      'SELECT * FROM cenario_fases WHERE cenario_id = ANY($1) ORDER BY cenario_id, ordem',
      [ids],
    );
    const talhoes = await this.db.query(
      'SELECT * FROM talhoes WHERE cenario_id = ANY($1) ORDER BY cenario_id, numero_talhao',
      [ids],
    );
    const talhaoIds = talhoes.rows.map((t) => t.id);
    const amostras = await this.db.query(
      'SELECT * FROM amostras_coleta WHERE talhao_id = ANY($1) ORDER BY talhao_id, indice_amostra',
      [talhaoIds],
    );
    const contagens = await this.db.query(
      'SELECT talhao_id, indice_amostra, codigo_fase, quantidade FROM contagens_fase WHERE talhao_id = ANY($1)',
      [talhaoIds],
    );

    const fasesPorCenario = new Map<string, FaseModel[]>();
    for (const f of fases.rows) {
      const l = fasesPorCenario.get(f.cenario_id) ?? [];
      l.push({
        codigo: f.codigo_fase,
        label: f.label,
        ordem: f.ordem,
        isInitial: f.is_initial,
        isTerminal: f.is_terminal,
        isNymph: f.is_nymph,
      });
      fasesPorCenario.set(f.cenario_id, l);
    }

    const amostrasPorTalhao = new Map<number, any[]>();
    for (const a of amostras.rows) {
      const l = amostrasPorTalhao.get(a.talhao_id) ?? [];
      l.push(a);
      amostrasPorTalhao.set(a.talhao_id, l);
    }
    const contPorTalhao = new Map<number, any[]>();
    for (const c of contagens.rows) {
      const l = contPorTalhao.get(c.talhao_id) ?? [];
      l.push(c);
      contPorTalhao.set(c.talhao_id, l);
    }

    const talhoesPorCenario = new Map<string, TalhaoModel[]>();
    for (const t of talhoes.rows) {
      const cenRow = cen.rows.find((c) => c.id === t.cenario_id);
      const fasesCen = fasesPorCenario.get(t.cenario_id) ?? [];
      const ams = amostrasPorTalhao.get(t.id) ?? [];
      const nAmostras = Math.max(ams.length, cenRow?.num_amostras_por_talhao ?? 0);
      const mapa: Record<string, number[]> = {};
      for (const f of fasesCen) mapa[f.codigo] = new Array(nAmostras).fill(0);
      for (const c of contPorTalhao.get(t.id) ?? []) {
        if (!mapa[c.codigo_fase]) mapa[c.codigo_fase] = new Array(nAmostras).fill(0);
        if (c.indice_amostra < nAmostras) mapa[c.codigo_fase][c.indice_amostra] = Number(c.quantidade);
      }
      const l = talhoesPorCenario.get(t.cenario_id) ?? [];
      l.push({
        numero: t.numero_talhao,
        nome: t.nome,
        areaExperimentalId: t.area_experimental_id,
        amostras: ams.map((a) => ({
          indice: a.indice_amostra,
          lat: Number(a.latitude),
          lng: Number(a.longitude),
          dataHora: a.data_hora_coleta,
          observacao: a.observacao,
        })),
        contagens: mapa,
      });
      talhoesPorCenario.set(t.cenario_id, l);
    }

    return cen.rows.map((c) => ({
      id: c.id,
      nome: c.nome,
      usuarioId: c.usuario_id,
      usuarioNome: c.usuario_nome,
      culturaId: c.cultura_id,
      culturaNome: c.cultura_nome,
      culturaCientifico: c.cultura_cientifico,
      pragaId: c.praga_id,
      pragaNome: c.praga_nome,
      pragaCientifico: c.praga_cientifico,
      pragaOrdem: c.praga_ordem,
      areaExperimentalId: c.area_experimental_id,
      numTalhoes: c.num_talhoes,
      numAmostrasPorTalhao: c.num_amostras_por_talhao,
      observacoes: c.observacoes,
      ativo: c.ativo,
      usar100rxPlanilha: c.usar_100rx_planilha ?? false,
      criadoEm: this.fmt(c.criado_em),
      atualizadoEm: this.fmt(c.atualizado_em),
      fases: fasesPorCenario.get(c.id) ?? [],
      talhoes: talhoesPorCenario.get(c.id) ?? [],
    }));
  }

  async listarTodosCenariosCompletos(): Promise<CenarioAnaliticoModel[]> {
    return this.carregar('', []);
  }

  async buscarCenarioPorId(id: string): Promise<CenarioAnaliticoModel | null> {
    const r = await this.carregar('WHERE c.id = $1', [id]);
    return r[0] ?? null;
  }

  async contarCenarios(): Promise<number> {
    const r = await this.db.query<{ n: string }>('SELECT COUNT(*) AS n FROM cenarios_analiticos');
    return Number(r.rows[0].n);
  }

  /** Grava fases, talhões, amostras e contagens (usado na criação, sincronização e duplicação). */
  private async gravarEstrutura(ex: Executor, cenarioId: string, fases: FaseModel[], talhoes: TalhaoModel[]): Promise<void> {
    for (const [i, f] of fases.entries()) {
      await ex.query(
        `INSERT INTO cenario_fases (cenario_id, codigo_fase, label, ordem, is_initial, is_terminal, is_nymph)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [cenarioId, f.codigo, f.label, i + 1, i === 0, i === fases.length - 1, f.isNymph ?? false],
      );
    }
    for (const t of talhoes) {
      const ins = await ex.query(
        `INSERT INTO talhoes (cenario_id, numero_talhao, nome, area_experimental_id)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [cenarioId, t.numero, t.nome, t.areaExperimentalId],
      );
      const talhaoId = ins.rows[0].id as number;
      if (t.amostras.length) {
        const vals: unknown[] = [];
        const rows = t.amostras.map((a) => {
          const b = vals.length;
          vals.push(talhaoId, a.indice, a.lat.toFixed(6), a.lng.toFixed(6), a.dataHora, a.observacao);
          return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6})`;
        });
        await ex.query(
          `INSERT INTO amostras_coleta (talhao_id, indice_amostra, latitude, longitude, data_hora_coleta, observacao)
           VALUES ${rows.join(',')}`,
          vals,
        );
      }
      const valores: unknown[] = [];
      const linhas: string[] = [];
      for (const f of fases) {
        const arr = t.contagens[f.codigo] ?? [];
        for (let j = 0; j < t.amostras.length; j++) {
          const base = valores.length;
          valores.push(talhaoId, j, f.codigo, Math.max(0, Number(arr[j] ?? 0)));
          linhas.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`);
        }
      }
      if (linhas.length) {
        await ex.query(
          `INSERT INTO contagens_fase (talhao_id, indice_amostra, codigo_fase, quantidade) VALUES ${linhas.join(',')}`,
          valores,
        );
      }
    }
  }

  async criarCenario(c: Omit<CenarioAnaliticoModel, 'criadoEm' | 'atualizadoEm' | 'culturaNome' | 'culturaCientifico' | 'pragaNome' | 'pragaCientifico' | 'pragaOrdem'>): Promise<void> {
    await this.db.withTransaction(async (cli) => {
      await cli.query(
        `INSERT INTO cenarios_analiticos (id, nome, usuario_id, usuario_nome, cultura_id, praga_id, area_experimental_id,
           num_talhoes, num_amostras_por_talhao, observacoes, ativo, usar_100rx_planilha)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, FALSE, $11)`,
        [c.id, c.nome, c.usuarioId, c.usuarioNome, c.culturaId, c.pragaId, c.areaExperimentalId,
          c.numTalhoes, c.numAmostrasPorTalhao, c.observacoes, c.usar100rxPlanilha],
      );
      await this.gravarEstrutura(cli, c.id, c.fases, c.talhoes);
    });
  }

  async atualizarMetadados(id: string, dto: AtualizarCenarioMetadadosDTO): Promise<void> {
    const sets: string[] = [];
    const vals: unknown[] = [];
    const add = (col: string, v: unknown) => {
      vals.push(v);
      sets.push(`${col} = $${vals.length}`);
    };
    if (dto.nome !== undefined) add('nome', dto.nome);
    if (dto.usuarioNome !== undefined) add('usuario_nome', dto.usuarioNome);
    if (dto.criadoEm !== undefined) add('criado_em', dto.criadoEm);
    if (dto.observacoes !== undefined) add('observacoes', dto.observacoes);
    if (dto.usar100rxPlanilha !== undefined) add('usar_100rx_planilha', dto.usar100rxPlanilha);
    sets.push('atualizado_em = CURRENT_TIMESTAMP');
    vals.push(id);
    await this.db.query(`UPDATE cenarios_analiticos SET ${sets.join(', ')} WHERE id = $${vals.length}`, vals);
  }

  async ativarCenario(id: string): Promise<void> {
    await this.db.withTransaction(async (cli) => {
      await cli.query('UPDATE cenarios_analiticos SET ativo = FALSE WHERE ativo = TRUE');
      await cli.query('UPDATE cenarios_analiticos SET ativo = TRUE WHERE id = $1', [id]);
    });
  }

  /** Substitui integralmente fases e talhões (com amostras e contagens) em uma transação. */
  async substituirTalhoesEFases(id: string, fases: FaseModel[], talhoes: TalhaoModel[]): Promise<void> {
    await this.db.withTransaction(async (cli) => {
      await cli.query('DELETE FROM talhoes WHERE cenario_id = $1', [id]);
      await cli.query('DELETE FROM cenario_fases WHERE cenario_id = $1', [id]);
      await this.gravarEstrutura(cli, id, fases, talhoes);
      const nAmostras = Math.max(1, ...talhoes.map((t) => t.amostras.length));
      await cli.query(
        `UPDATE cenarios_analiticos SET num_talhoes = $2, num_amostras_por_talhao = $3, atualizado_em = CURRENT_TIMESTAMP
          WHERE id = $1`,
        [id, Math.max(2, talhoes.length), Math.min(100, nAmostras)],
      );
    });
  }

  async atualizarValorAmostra(id: string, numeroTalhao: number, codigoFase: string, indice: number, qtd: number): Promise<boolean> {
    return this.db.withTransaction(async (cli) => {
      const t = await cli.query('SELECT id FROM talhoes WHERE cenario_id = $1 AND numero_talhao = $2', [id, numeroTalhao]);
      if (!t.rows[0]) return false;
      await cli.query(
        `INSERT INTO contagens_fase (talhao_id, indice_amostra, codigo_fase, quantidade) VALUES ($1, $2, $3, $4)
         ON CONFLICT (talhao_id, indice_amostra, codigo_fase) DO UPDATE SET quantidade = EXCLUDED.quantidade`,
        [t.rows[0].id, indice, codigoFase, qtd],
      );
      await cli.query('UPDATE cenarios_analiticos SET atualizado_em = CURRENT_TIMESTAMP WHERE id = $1', [id]);
      return true;
    });
  }

  async atualizarCoordenadaAmostra(id: string, numeroTalhao: number, indice: number, lat: number, lng: number): Promise<boolean> {
    const r = await this.db.query(
      `UPDATE amostras_coleta a SET latitude = $4, longitude = $5
         FROM talhoes t
        WHERE a.talhao_id = t.id AND t.cenario_id = $1 AND t.numero_talhao = $2 AND a.indice_amostra = $3`,
      [id, numeroTalhao, indice, lat.toFixed(6), lng.toFixed(6)],
    );
    return (r.rowCount ?? 0) > 0;
  }

  /** Translada as amostras de um talhão e associa a nova área experimental. */
  async moverRegiaoTalhao(
    id: string,
    numeroTalhao: number,
    novasCoordenadas: { indice: number; lat: number; lng: number }[],
    areaId: string | null,
  ): Promise<void> {
    await this.db.withTransaction(async (cli) => {
      const t = await cli.query('SELECT id FROM talhoes WHERE cenario_id = $1 AND numero_talhao = $2', [id, numeroTalhao]);
      const talhaoId = t.rows[0].id;
      for (const c of novasCoordenadas) {
        await cli.query(
          'UPDATE amostras_coleta SET latitude = $3, longitude = $4 WHERE talhao_id = $1 AND indice_amostra = $2',
          [talhaoId, c.indice, c.lat.toFixed(6), c.lng.toFixed(6)],
        );
      }
      await cli.query('UPDATE talhoes SET area_experimental_id = $2 WHERE id = $1', [talhaoId, areaId]);
      await cli.query('UPDATE cenarios_analiticos SET atualizado_em = CURRENT_TIMESTAMP WHERE id = $1', [id]);
    });
  }

  /** Clona metadados, fases, talhões, amostras e contagens em uma única transação. */
  async duplicarCenario(origem: CenarioAnaliticoModel, novoId: string): Promise<void> {
    await this.db.withTransaction(async (cli) => {
      await cli.query(
        `INSERT INTO cenarios_analiticos (id, nome, usuario_id, usuario_nome, cultura_id, praga_id, area_experimental_id,
           num_talhoes, num_amostras_por_talhao, observacoes, ativo, usar_100rx_planilha)
         SELECT $2, nome || ' (Cópia)', usuario_id, usuario_nome, cultura_id, praga_id, area_experimental_id,
                num_talhoes, num_amostras_por_talhao, observacoes, FALSE, usar_100rx_planilha
           FROM cenarios_analiticos WHERE id = $1`,
        [origem.id, novoId],
      );
      await this.gravarEstrutura(cli, novoId, origem.fases, origem.talhoes);
    });
  }

  async excluirCenario(id: string): Promise<boolean> {
    return this.db.withTransaction(async (cli) => {
      const r = await cli.query('DELETE FROM cenarios_analiticos WHERE id = $1 RETURNING ativo', [id]);
      if (!r.rows[0]) return false;
      if (r.rows[0].ativo) {
        // Mantém sempre um cenário ativo (o mais recente restante)
        await cli.query(
          `UPDATE cenarios_analiticos SET ativo = TRUE
            WHERE id = (SELECT id FROM cenarios_analiticos ORDER BY criado_em DESC LIMIT 1)`,
        );
      }
      return true;
    });
  }
}
