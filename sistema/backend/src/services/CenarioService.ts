import { randomUUID } from 'crypto';
import { CatalogoRepository } from '../repositories/CatalogoRepository';
import { CenarioRepository } from '../repositories/CenarioRepository';
import {
  ApiException,
  AreaExperimentalModel,
  AtualizarCenarioMetadadosDTO,
  AtualizarContagensTalhaoDTO,
  CenarioAnaliticoModel,
  CriarCenarioDTO,
  FaseModel,
  PontoAmostralModel,
  SincronizarColetaDTO,
  TalhaoModel,
} from '../models/DomainModels';
import { CompleteAnalysis, LifeTableMathEngine } from './LifeTableMathEngine';

/** Validações de cenários, geração georreferenciada de amostras e regras de integridade. */
export class CenarioService {
  constructor(
    private readonly cenarioRepo: CenarioRepository,
    private readonly catalogoRepo: CatalogoRepository,
    private readonly mathEngine: LifeTableMathEngine,
  ) {}

  private async obter(id: string): Promise<CenarioAnaliticoModel> {
    const c = await this.cenarioRepo.buscarCenarioPorId(id);
    if (!c) throw ApiException.notFound(`Cenário '${id}' não encontrado.`);
    return c;
  }

  private dataHoraAgora(): string {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  /** Gera A pontos amostrais em grade ao redor do centro da área (mesma regra do script.sql). */
  gerarAmostras(area: AreaExperimentalModel, numeroTalhao: number, nAmostras: number): PontoAmostralModel[] {
    const dataHora = this.dataHoraAgora();
    return Array.from({ length: nAmostras }, (_, idx) => ({
      indice: idx,
      lat: +(area.latitude - Math.floor(idx / 5) * 0.00028 + (idx % 2) * 0.00005 - numeroTalhao * 0.00012).toFixed(6),
      lng: +(area.longitude + ((idx % 5) - 2) * 0.00032 + (numeroTalhao % 3) * 0.00018).toFixed(6),
      dataHora,
      observacao: `${area.nomeCurto} — Talhão ${numeroTalhao} — Amostra ${idx + 1}`,
    }));
  }

  /**
   * Gera contagens experimentais realistas para uma coorte (opção "dados demo" do RF003):
   * a coorte inicial de ovos decai fase a fase com sobrevivência aleatória entre 55% e 90%.
   * O valor de cada fase representa os indivíduos encontrados naquela fase em cada amostra.
   */
  private gerarContagensDemo(fases: FaseModel[], nAmostras: number): Record<string, number[]> {
    const mapa: Record<string, number[]> = {};
    let media = 6 + Math.random() * 6;
    for (const f of fases) {
      mapa[f.codigo] = Array.from({ length: nAmostras }, () => {
        const v = media * (0.4 + Math.random() * 1.2);
        return Math.max(0, Math.round(v));
      });
      media *= 0.55 + Math.random() * 0.35;
    }
    return mapa;
  }

  private distanciaKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const R = 6371;
    const toRad = (g: number) => (g * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  private areaMaisProxima(areas: AreaExperimentalModel[], lat: number, lng: number): AreaExperimentalModel | null {
    let best: AreaExperimentalModel | null = null;
    let bestD = Infinity;
    for (const a of areas) {
      const d = this.distanciaKm(lat, lng, a.latitude, a.longitude);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    return best;
  }

  listar(): Promise<CenarioAnaliticoModel[]> {
    return this.cenarioRepo.listarTodosCenariosCompletos();
  }

  async buscarComAnalise(id: string): Promise<CenarioAnaliticoModel & { analise: CompleteAnalysis }> {
    const c = await this.obter(id);
    const analise = this.mathEngine.computeCompleteAnalysis(
      c.talhoes.map((t) => ({ numero: t.numero, nome: t.nome, contagens: t.contagens })),
      c.fases,
      { usar100rxPlanilha: c.usar100rxPlanilha },
    );
    return { ...c, analise };
  }

  async criarNovoCenario(dto: CriarCenarioDTO): Promise<CenarioAnaliticoModel> {
    if (!dto || typeof dto !== 'object') throw ApiException.badRequest('Corpo da requisição inválido.');
    const nome = String(dto.nome ?? '').trim();
    const usuarioNome = String(dto.usuarioNome ?? '').trim();
    const T = Number(dto.numTalhoes);
    const A = Number(dto.numAmostrasPorTalhao);
    if (!nome) throw ApiException.badRequest('Informe o nome do cenário analítico.');
    if (!usuarioNome) throw ApiException.badRequest('Informe o usuário responsável (Criado por).');
    if (!Number.isInteger(T) || T < 2 || T > 50) throw ApiException.badRequest('Quantidade de talhões deve ser um inteiro entre 2 e 50.');
    if (!Number.isInteger(A) || A < 1 || A > 100) throw ApiException.badRequest('Amostras por talhão deve ser um inteiro entre 1 e 100.');

    const praga = await this.catalogoRepo.buscarPragaPorId(String(dto.pragaId));
    if (!praga) throw ApiException.badRequest(`Praga '${dto.pragaId}' inexistente.`);
    if (praga.culturaId !== dto.culturaId) throw ApiException.badRequest('A praga selecionada não pertence à cultura informada.');

    const areas = await this.catalogoRepo.listarAreasExperimentais();
    const areaBase = areas.find((a) => a.id === dto.areaExperimentalId) ?? areas.find((a) => a.id === 'fontes-do-saber') ?? areas[0];
    if (!areaBase) throw ApiException.badRequest('Nenhuma área experimental cadastrada.');

    const fasesSug = praga.fasesSugeridas.length
      ? praga.fasesSugeridas
      : [{ codigo: 'Ov', label: 'Ovo (Ov)' }, { codigo: 'Ad', label: 'Adulto (Ad)' }];
    const fases: FaseModel[] = fasesSug.map((f, i) => ({
      codigo: f.codigo,
      label: f.label,
      ordem: i + 1,
      isInitial: i === 0,
      isTerminal: i === fasesSug.length - 1,
      isNymph: /^N\d/.test(f.codigo),
    }));

    const talhoes: TalhaoModel[] = Array.from({ length: T }, (_, i) => {
      const numero = i + 1;
      const contagens =
        dto.modo === 'zerado'
          ? Object.fromEntries(fases.map((f) => [f.codigo, new Array(A).fill(0)]))
          : this.gerarContagensDemo(fases, A);
      return { numero, nome: `Talhão ${numero}`, areaExperimentalId: areaBase.id, amostras: this.gerarAmostras(areaBase, numero, A), contagens };
    });

    const usuario = await this.catalogoRepo.buscarUsuarioPorNome(usuarioNome);
    const id = `cen-${randomUUID().slice(0, 8)}`;
    await this.cenarioRepo.criarCenario({
      id,
      nome,
      usuarioId: usuario?.id ?? null,
      usuarioNome,
      culturaId: praga.culturaId,
      pragaId: praga.id,
      areaExperimentalId: areaBase.id,
      numTalhoes: T,
      numAmostrasPorTalhao: A,
      observacoes: dto.observacoes?.trim() || null,
      ativo: false,
      usar100rxPlanilha: false,
      fases,
      talhoes,
    });
    await this.cenarioRepo.ativarCenario(id);
    return this.obter(id);
  }

  async atualizarMetadados(id: string, dto: AtualizarCenarioMetadadosDTO): Promise<CenarioAnaliticoModel> {
    await this.obter(id);
    if (dto.nome !== undefined && !String(dto.nome).trim()) throw ApiException.badRequest('O nome do cenário não pode ficar vazio.');
    if (dto.usuarioNome !== undefined && !String(dto.usuarioNome).trim()) throw ApiException.badRequest('O responsável não pode ficar vazio.');
    if (dto.criadoEm !== undefined && Number.isNaN(Date.parse(String(dto.criadoEm).replace(' ', 'T')))) {
      throw ApiException.badRequest('Data/hora de criação inválida (use AAAA-MM-DD HH:MM).');
    }
    await this.cenarioRepo.atualizarMetadados(id, dto);
    return this.obter(id);
  }

  async ativar(id: string): Promise<CenarioAnaliticoModel> {
    await this.obter(id);
    await this.cenarioRepo.ativarCenario(id);
    return this.obter(id);
  }

  async sincronizarColeta(id: string, dto: SincronizarColetaDTO): Promise<CenarioAnaliticoModel> {
    await this.obter(id);
    if (!dto || !Array.isArray(dto.fases) || !Array.isArray(dto.talhoes)) {
      throw ApiException.badRequest('Payload deve conter os arrays "fases" e "talhoes".');
    }
    if (dto.fases.length < 2) throw ApiException.badRequest('O ciclo de vida precisa de pelo menos 2 fases.');
    if (dto.talhoes.length < 2) throw ApiException.badRequest('O cenário precisa de pelo menos 2 talhões (RN009).');
    const codigos = new Set<string>();
    for (const f of dto.fases) {
      if (!f.codigo || !f.label) throw ApiException.badRequest('Cada fase precisa de código e rótulo.');
      if (codigos.has(f.codigo)) throw ApiException.badRequest(`Código de fase duplicado: ${f.codigo}.`);
      codigos.add(f.codigo);
    }
    const numeros = new Set<number>();
    for (const t of dto.talhoes) {
      if (!Number.isInteger(t.numero) || numeros.has(t.numero)) throw ApiException.badRequest('Números de talhão inválidos ou repetidos.');
      numeros.add(t.numero);
      if (!Array.isArray(t.amostras) || t.amostras.length < 1) throw ApiException.badRequest(`Talhão ${t.numero} sem amostras.`);
      for (const arr of Object.values(t.contagens ?? {})) {
        if ((arr ?? []).some((v) => !Number.isFinite(Number(v)) || Number(v) < 0)) {
          throw ApiException.badRequest(`Contagens do Talhão ${t.numero} devem ser números não-negativos.`);
        }
      }
    }
    await this.cenarioRepo.substituirTalhoesEFases(id, dto.fases, dto.talhoes);
    return this.obter(id);
  }

  async atualizarCelula(id: string, numeroTalhao: number, dto: AtualizarContagensTalhaoDTO): Promise<{ ok: true }> {
    const c = await this.obter(id);
    const q = Number(dto?.quantidade);
    const idx = Number(dto?.indiceAmostra);
    if (!Number.isFinite(q) || q < 0) throw ApiException.badRequest('A contagem deve ser um número não-negativo.');
    if (!Number.isInteger(idx) || idx < 0 || idx >= c.numAmostrasPorTalhao) throw ApiException.badRequest('Índice de amostra inválido.');
    if (!c.fases.some((f) => f.codigo === dto.codigoFase)) throw ApiException.badRequest(`Fase '${dto.codigoFase}' não existe no cenário.`);
    const ok = await this.cenarioRepo.atualizarValorAmostra(id, numeroTalhao, dto.codigoFase, idx, q);
    if (!ok) throw ApiException.notFound(`Talhão ${numeroTalhao} não encontrado.`);
    return { ok: true };
  }

  async atualizarCoordenada(id: string, numeroTalhao: number, indice: number, lat: number, lng: number): Promise<{ ok: true }> {
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      throw ApiException.badRequest('Coordenadas WGS84 inválidas.');
    }
    const ok = await this.cenarioRepo.atualizarCoordenadaAmostra(id, numeroTalhao, indice, lat, lng);
    if (!ok) throw ApiException.notFound('Amostra não encontrada.');
    return { ok: true };
  }

  /** RN012: translada todas as amostras do talhão mantendo a dispersão relativa. */
  async moverRegiaoDoTalhao(id: string, numeroTalhao: number, lat: number, lng: number): Promise<CenarioAnaliticoModel> {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw ApiException.badRequest('Informe lat e lng numéricos.');
    const c = await this.obter(id);
    const t = c.talhoes.find((x) => x.numero === numeroTalhao);
    if (!t) throw ApiException.notFound(`Talhão ${numeroTalhao} não encontrado.`);
    if (!t.amostras.length) throw ApiException.badRequest('Talhão sem amostras georreferenciadas.');
    const cLat = t.amostras.reduce((s, a) => s + a.lat, 0) / t.amostras.length;
    const cLng = t.amostras.reduce((s, a) => s + a.lng, 0) / t.amostras.length;
    const dLat = lat - cLat;
    const dLng = lng - cLng;
    const novas = t.amostras.map((a) => ({ indice: a.indice, lat: a.lat + dLat, lng: a.lng + dLng }));
    const areas = await this.catalogoRepo.listarAreasExperimentais();
    const area = this.areaMaisProxima(areas, lat, lng);
    await this.cenarioRepo.moverRegiaoTalhao(id, numeroTalhao, novas, area?.id ?? null);
    return this.obter(id);
  }

  async duplicar(id: string): Promise<CenarioAnaliticoModel> {
    const origem = await this.obter(id);
    const novoId = `cen-${randomUUID().slice(0, 8)}`;
    await this.cenarioRepo.duplicarCenario(origem, novoId);
    return this.obter(novoId);
  }

  /** RN006: impede excluir o último cenário cadastrado. */
  async excluir(id: string): Promise<{ ok: true; id: string }> {
    await this.obter(id);
    if ((await this.cenarioRepo.contarCenarios()) <= 1) {
      throw ApiException.badRequest('Não é possível excluir o único cenário cadastrado (RN006).');
    }
    await this.cenarioRepo.excluirCenario(id);
    return { ok: true, id };
  }
}
