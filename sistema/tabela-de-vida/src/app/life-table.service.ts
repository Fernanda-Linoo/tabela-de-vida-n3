import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api.config';
import {
  CenarioAnalitico,
  CriarCenarioPayload,
  ImportMode,
  MetadadosPayload,
  PlotData,
  SamplePoint,
  StageDef,
} from './life-table.models';
import { CompleteAnalysis, lifeTableMath } from './life-table.math';
import { SelecaoContextService } from './selecao-context.service';

export type AbaId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/**
 * Estado central da aplicação: cenários carregados da API, cenário ativo, talhão selecionado e
 * sinais computados das tabelas de vida. Toda mutação é refletida localmente (sinais) e persistida
 * no PostgreSQL via HttpClient.
 */
@Injectable({ providedIn: 'root' })
export class LifeTableService {
  private readonly http = inject(HttpClient);
  private readonly selecao = inject(SelecaoContextService);

  readonly cenarios = signal<CenarioAnalitico[]>([]);
  readonly carregando = signal(false);
  readonly salvando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly abaAtiva = signal<AbaId>(0);
  readonly selectedPlotIndex = signal(0);
  /** Base de cálculo de Lx: 'acumulada' (planilha dados.xlsx) ou 'soma' (RN010 literal). */
  readonly lxBase = signal<'acumulada' | 'soma'>('acumulada');

  readonly cenarioAtivo = computed(() => this.cenarios().find((c) => c.ativo) ?? this.cenarios()[0] ?? null);
  readonly stages = computed<StageDef[]>(() => this.cenarioAtivo()?.fases ?? []);
  readonly plots = computed<PlotData[]>(() => this.cenarioAtivo()?.talhoes ?? []);
  readonly useSpreadsheet100rx = computed(() => this.cenarioAtivo()?.usar100rxPlanilha ?? false);

  private readonly opts = computed(() => ({ usar100rxPlanilha: this.useSpreadsheet100rx(), lxBase: this.lxBase() }));

  readonly plotLifeTables = computed(() =>
    this.plots().map((p) => lifeTableMath.computeLifeTableForPlot(p, this.stages(), this.opts())),
  );
  readonly meanLifeTable = computed(() => lifeTableMath.computeMeanLifeTable(this.plots(), this.stages(), this.opts()));
  /** RF012 — matriz de kx por talhão com Σ, média, s, EP e %Ktotal. */
  readonly kSummaryStats = computed(() => lifeTableMath.computeKSummaryStats(this.plotLifeTables(), this.stages()));
  /** RF013 — matriz triangular de Pearson e testes t de cada fase vs Ktotal. */
  readonly correlationMatrix = computed(() => lifeTableMath.computeCorrelationMatrix(this.plotLifeTables(), this.stages()));
  /** RF014 — ANOVA da regressão k̂x = a + b·Ktotal para cada fase imatura. */
  readonly anovaResults = computed(() => lifeTableMath.computeAnovaResults(this.plotLifeTables(), this.stages()));
  /** RF015/RF016 — inclinações bi (Podoler & Rogers) e estágio crítico. */
  readonly criticalStageAnalysis = computed(() =>
    lifeTableMath.computeCriticalStages(this.plotLifeTables(), this.stages(), this.anovaResults()),
  );
  readonly criticalStage = computed(() => {
    const cs = this.criticalStageAnalysis();
    return cs.length ? cs.reduce((best, c) => (c.bi > best.bi ? c : best), cs[0]) : null;
  });

  /** Análise completa de qualquer cenário (usada na prévia da Central de Cenários). */
  analisar(c: CenarioAnalitico): CompleteAnalysis {
    return lifeTableMath.computeCompleteAnalysis(c.talhoes, c.fases, {
      usar100rxPlanilha: c.usar100rxPlanilha,
      lxBase: this.lxBase(),
    });
  }

  // ------------------------------------------------------------------ utilitários de estado

  private flash(msg: string): void {
    this.aviso.set(msg);
    setTimeout(() => {
      if (this.aviso() === msg) this.aviso.set(null);
    }, 3500);
  }

  private falha(e: unknown, padrao: string): void {
    const msg = (e as any)?.error?.erro ?? padrao;
    this.erro.set(msg);
    setTimeout(() => {
      if (this.erro() === msg) this.erro.set(null);
    }, 6000);
  }

  private substituir(c: CenarioAnalitico): void {
    this.cenarios.update((lista) => {
      const existe = lista.some((x) => x.id === c.id);
      const nova = existe ? lista.map((x) => (x.id === c.id ? c : x)) : [c, ...lista];
      return c.ativo ? nova.map((x) => (x.id === c.id ? x : { ...x, ativo: false })) : nova;
    });
  }

  private mutarAtivo(fn: (c: CenarioAnalitico) => CenarioAnalitico): CenarioAnalitico | null {
    const atual = this.cenarioAtivo();
    if (!atual) return null;
    const novo = fn(structuredClone(atual));
    this.cenarios.update((lista) => lista.map((x) => (x.id === novo.id ? novo : x)));
    return novo;
  }

  // ------------------------------------------------------------------ cenários

  async carregarCenariosDoBackend(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      this.cenarios.set(await firstValueFrom(this.http.get<CenarioAnalitico[]>(`${API_URL}/cenarios`)));
      this.selectedPlotIndex.set(0);
    } catch (e) {
      this.falha(e, 'Não foi possível carregar os cenários. O backend está rodando em http://localhost:3000?');
    } finally {
      this.carregando.set(false);
    }
  }

  async criarCenario(payload: CriarCenarioPayload): Promise<boolean> {
    this.salvando.set(true);
    try {
      const c = await firstValueFrom(this.http.post<CenarioAnalitico>(`${API_URL}/cenarios`, payload));
      this.substituir(c);
      this.selectedPlotIndex.set(0);
      this.abaAtiva.set(1);
      this.flash(`Cenário "${c.nome}" criado e ativado.`);
      return true;
    } catch (e) {
      this.falha(e, 'Falha ao criar o cenário.');
      return false;
    } finally {
      this.salvando.set(false);
    }
  }

  /** RN003: ativa o cenário e abre a Aba 1 (Coleta & Amostras). */
  async abrirColeta(id: string): Promise<void> {
    try {
      const c = await firstValueFrom(this.http.post<CenarioAnalitico>(`${API_URL}/cenarios/${id}/ativar`, {}));
      this.substituir(c);
      this.selectedPlotIndex.set(0);
      this.abaAtiva.set(1);
    } catch (e) {
      this.falha(e, 'Falha ao ativar o cenário.');
    }
  }

  async atualizarMetadadosCenario(id: string, dto: MetadadosPayload): Promise<boolean> {
    try {
      const c = await firstValueFrom(this.http.put<CenarioAnalitico>(`${API_URL}/cenarios/${id}`, dto));
      this.substituir(c);
      this.flash('Dados do cenário salvos.');
      return true;
    } catch (e) {
      this.falha(e, 'Falha ao salvar os dados do cenário.');
      return false;
    }
  }

  async duplicarCenario(id: string): Promise<void> {
    try {
      const c = await firstValueFrom(this.http.post<CenarioAnalitico>(`${API_URL}/cenarios/${id}/duplicar`, {}));
      this.cenarios.update((l) => [c, ...l]);
      this.flash(`Cenário duplicado: "${c.nome}".`);
    } catch (e) {
      this.falha(e, 'Falha ao duplicar o cenário.');
    }
  }

  async excluirCenario(id: string): Promise<void> {
    try {
      await firstValueFrom(this.http.delete(`${API_URL}/cenarios/${id}`));
      await this.carregarCenariosDoBackend();
      this.flash('Cenário excluído.');
    } catch (e) {
      this.falha(e, 'Falha ao excluir o cenário.');
    }
  }

  async setUseSpreadsheet100rx(valor: boolean): Promise<void> {
    const c = this.cenarioAtivo();
    if (!c) return;
    this.mutarAtivo((x) => ({ ...x, usar100rxPlanilha: valor }));
    await this.atualizarMetadadosCenario(c.id, { usar100rxPlanilha: valor });
  }

  // ------------------------------------------------------------------ coleta (Aba 1)

  /** RN014: atualiza o sinal local e persiste a célula via PATCH. */
  async updateSampleValue(plotIdx: number, codigoFase: string, indice: number, valor: number): Promise<void> {
    const q = Number.isFinite(valor) && valor >= 0 ? Math.round(valor) : 0;
    const c = this.mutarAtivo((x) => {
      const arr = x.talhoes[plotIdx].contagens[codigoFase] ?? new Array(x.talhoes[plotIdx].amostras.length).fill(0);
      arr[indice] = q;
      x.talhoes[plotIdx].contagens[codigoFase] = arr;
      return x;
    });
    if (!c) return;
    try {
      await firstValueFrom(
        this.http.patch(`${API_URL}/cenarios/${c.id}/talhoes/${c.talhoes[plotIdx].numero}/contagem`, {
          codigoFase,
          indiceAmostra: indice,
          quantidade: q,
        }),
      );
    } catch (e) {
      this.falha(e, 'Falha ao salvar a contagem.');
    }
  }

  /** PUT /api/cenarios/:id/coleta com a estrutura completa (fases, talhões, amostras e contagens). */
  async sincronizarCenarioAtivoNoBackend(): Promise<void> {
    const c = this.cenarioAtivo();
    if (!c) return;
    this.salvando.set(true);
    try {
      const novo = await firstValueFrom(
        this.http.put<CenarioAnalitico>(`${API_URL}/cenarios/${c.id}/coleta`, { fases: c.fases, talhoes: c.talhoes }),
      );
      this.substituir(novo);
    } catch (e) {
      this.falha(e, 'Falha ao sincronizar a coleta com o banco.');
      await this.carregarCenariosDoBackend();
    } finally {
      this.salvando.set(false);
    }
  }

  async addStage(label: string, codigo: string): Promise<void> {
    const lbl = label.trim();
    const cod = codigo.trim();
    if (!lbl || !cod) return;
    if (this.stages().some((s) => s.codigo.toLowerCase() === cod.toLowerCase())) {
      this.falha(null, `Já existe uma fase com o código ${cod}.`);
      return;
    }
    this.mutarAtivo((x) => {
      const pos = Math.max(0, x.fases.length - 1); // antes da fase terminal (Adulto)
      x.fases.splice(pos, 0, { codigo: cod, label: lbl, ordem: pos + 1, isInitial: false, isTerminal: false, isNymph: /^N\d/.test(cod) });
      x.fases = x.fases.map((f, i) => ({ ...f, ordem: i + 1, isInitial: i === 0, isTerminal: i === x.fases.length - 1 }));
      for (const t of x.talhoes) t.contagens[cod] = new Array(t.amostras.length).fill(0);
      return x;
    });
    await this.sincronizarCenarioAtivoNoBackend();
    this.flash(`Fase ${lbl} adicionada.`);
  }

  async removeStage(codigo: string): Promise<void> {
    if (this.stages().length <= 2) {
      this.falha(null, 'O ciclo de vida precisa de pelo menos 2 fases.');
      return;
    }
    this.mutarAtivo((x) => {
      x.fases = x.fases.filter((f) => f.codigo !== codigo).map((f, i, arr) => ({ ...f, ordem: i + 1, isInitial: i === 0, isTerminal: i === arr.length - 1 }));
      for (const t of x.talhoes) delete t.contagens[codigo];
      return x;
    });
    await this.sincronizarCenarioAtivoNoBackend();
  }

  private gerarAmostras(base: { lat: number; lng: number }, numero: number, n: number): SamplePoint[] {
    const agora = new Date();
    const p = (v: number) => String(v).padStart(2, '0');
    const dataHora = `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())} ${p(agora.getHours())}:${p(agora.getMinutes())}`;
    return Array.from({ length: n }, (_, idx) => ({
      indice: idx,
      lat: +(base.lat - Math.floor(idx / 5) * 0.00028 + (idx % 2) * 0.00005 - numero * 0.00012).toFixed(6),
      lng: +(base.lng + ((idx % 5) - 2) * 0.00032 + (numero % 3) * 0.00018).toFixed(6),
      dataHora,
      observacao: `Talhão ${numero} — Amostra ${idx + 1}`,
    }));
  }

  private novoTalhao(x: CenarioAnalitico, numero: number, nAmostras: number): PlotData {
    const ref = x.talhoes[x.talhoes.length - 1];
    const area = this.selecao.areaPorId(ref?.areaExperimentalId ?? x.areaExperimentalId) ?? this.selecao.areas()[0];
    const base = area ? { lat: area.latitude, lng: area.longitude } : { lat: -17.785303, lng: -50.964869 };
    return {
      numero,
      nome: `Talhão ${numero}`,
      areaExperimentalId: area?.id ?? null,
      amostras: this.gerarAmostras(base, numero, nAmostras),
      contagens: Object.fromEntries(x.fases.map((f) => [f.codigo, new Array(nAmostras).fill(0)])),
    };
  }

  async addPlot(): Promise<void> {
    this.mutarAtivo((x) => {
      const numero = Math.max(0, ...x.talhoes.map((t) => t.numero)) + 1;
      x.talhoes.push(this.novoTalhao(x, numero, x.numAmostrasPorTalhao));
      return x;
    });
    this.selectedPlotIndex.set(this.plots().length - 1);
    await this.sincronizarCenarioAtivoNoBackend();
    this.flash('Novo talhão adicionado.');
  }

  async removePlot(plotIdx: number): Promise<void> {
    if (this.plots().length <= 2) {
      this.falha(null, 'O cenário precisa de pelo menos 2 talhões (RN009).');
      return;
    }
    this.mutarAtivo((x) => {
      x.talhoes.splice(plotIdx, 1);
      return x;
    });
    this.selectedPlotIndex.set(Math.max(0, plotIdx - 1));
    await this.sincronizarCenarioAtivoNoBackend();
  }

  // ------------------------------------------------------------------ georreferenciamento

  /** RN012: move o talhão para a coordenada clicada (persistido no backend). */
  async movePlotToCoordinates(plotIdx: number, lat: number, lng: number): Promise<void> {
    const c = this.cenarioAtivo();
    if (!c) return;
    try {
      const novo = await firstValueFrom(
        this.http.post<CenarioAnalitico>(`${API_URL}/cenarios/${c.id}/talhoes/${c.talhoes[plotIdx].numero}/mover-regiao`, { lat, lng }),
      );
      this.substituir(novo);
      const area = this.selecao.areaPorId(novo.talhoes[plotIdx]?.areaExperimentalId);
      this.flash(`${novo.talhoes[plotIdx].nome} movido${area ? ' para ' + area.nomeCurto : ''}.`);
    } catch (e) {
      this.falha(e, 'Falha ao mover o talhão.');
    }
  }

  async updateSampleCoord(plotIdx: number, indice: number, lat: number, lng: number): Promise<void> {
    const c = this.mutarAtivo((x) => {
      const a = x.talhoes[plotIdx].amostras.find((s) => s.indice === indice);
      if (a) {
        a.lat = lat;
        a.lng = lng;
      }
      return x;
    });
    if (!c) return;
    try {
      await firstValueFrom(
        this.http.patch(`${API_URL}/cenarios/${c.id}/talhoes/${c.talhoes[plotIdx].numero}/amostras/${indice}`, { lat, lng }),
      );
    } catch (e) {
      this.falha(e, 'Falha ao salvar a coordenada.');
    }
  }

  // ------------------------------------------------------------------ importação TSV (RF009)

  /**
   * Converte texto colado do Excel/LibreOffice/Sheets em blocos de matrizes (fase × amostras).
   * Aceita TAB, ponto-e-vírgula ou espaços; ignora cabeçalhos; separa talhões por "# Talhão N"
   * ou por linha em branco. A primeira coluna pode ser o código/rótulo da fase.
   */
  parseTSV(texto: string): number[][][] {
    const blocos: number[][][] = [];
    let atual: number[][] = [];
    const fechar = () => {
      if (atual.length) blocos.push(atual);
      atual = [];
    };
    for (const bruta of texto.replace(/\r/g, '').split('\n')) {
      const linha = bruta.trim();
      if (!linha) {
        fechar();
        continue;
      }
      if (/^#/.test(linha) || /^talh[aã]o\b/i.test(linha)) {
        fechar();
        continue;
      }
      const celulas = linha.split(/\t|;|\s{1,}/).map((c) => c.trim()).filter((c) => c !== '');
      const numeros = celulas.map((c) => Number(c.replace(',', '.')));
      const inicio = Number.isFinite(numeros[0]) ? 0 : 1;
      const valores = numeros.slice(inicio);
      if (!valores.length || valores.some((v) => !Number.isFinite(v))) continue; // cabeçalho
      atual.push(valores.map((v) => Math.max(0, Math.round(v))));
    }
    fechar();
    return blocos;
  }

  async importFromTSV(texto: string, modo: ImportMode, plotIdx: number): Promise<{ ok: boolean; msg: string }> {
    const blocos = this.parseTSV(texto);
    const c = this.cenarioAtivo();
    if (!c) return { ok: false, msg: 'Nenhum cenário ativo.' };
    if (!blocos.length) return { ok: false, msg: 'Nenhuma matriz numérica reconhecida no texto colado.' };
    const nFases = c.fases.length;
    const ruins = blocos.findIndex((b) => b.length !== nFases);
    if (ruins >= 0) {
      return { ok: false, msg: `O bloco ${ruins + 1} tem ${blocos[ruins].length} linhas, mas o cenário tem ${nFases} fases (${c.fases.map((f) => f.codigo).join(', ')}).` };
    }
    if (modo === 'replace' && blocos.length < 2) {
      return { ok: false, msg: 'Para substituir todos os talhões, cole pelo menos 2 blocos (RN009).' };
    }
    const paraTalhao = (x: CenarioAnalitico, bloco: number[][], numero: number, existente?: PlotData): PlotData => {
      const nAm = Math.max(...bloco.map((l) => l.length));
      const base = existente && existente.amostras.length === nAm ? existente : this.novoTalhao(x, numero, nAm);
      const contagens: Record<string, number[]> = {};
      x.fases.forEach((f, i) => (contagens[f.codigo] = Array.from({ length: nAm }, (_, j) => bloco[i][j] ?? 0)));
      return { ...base, numero, nome: `Talhão ${numero}`, contagens };
    };
    this.mutarAtivo((x) => {
      if (modo === 'replace') {
        const antigos = x.talhoes;
        x.talhoes = [];
        blocos.forEach((b, i) => x.talhoes.push(paraTalhao({ ...x, talhoes: antigos }, b, i + 1, antigos[i])));
      } else if (modo === 'append') {
        let prox = Math.max(0, ...x.talhoes.map((t) => t.numero)) + 1;
        for (const b of blocos) x.talhoes.push(paraTalhao(x, b, prox++));
      } else {
        const alvo = x.talhoes[plotIdx];
        x.talhoes[plotIdx] = paraTalhao(x, blocos[0], alvo.numero, alvo);
      }
      return x;
    });
    await this.sincronizarCenarioAtivoNoBackend();
    const msg =
      modo === 'replace'
        ? `${blocos.length} talhões importados (substituição completa).`
        : modo === 'append'
          ? `${blocos.length} talhão(ões) adicionados ao cenário.`
          : `Contagens importadas no ${this.plots()[plotIdx]?.nome}.`;
    this.flash(msg);
    return { ok: true, msg };
  }
}
