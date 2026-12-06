/**
 * life-table.math.ts — espelho no frontend do LifeTableMathEngine do backend.
 * Os computed() do LifeTableService usam este motor para recalcular as abas instantaneamente
 * a cada edição de célula (RN014), sem esperar a resposta da API.
 *
 * LifeTableMathEngine
 * Motor matemático das Tabelas de Vida Ecológicas (Varley & Gradwell, 1960; Podoler & Rogers, 1975).
 *
 * Fórmulas (DERS, Seção 1.1 e RN010–RN018):
 *   Lx     = Σ contagens das amostras do talhão na fase x            (RN010)
 *   dx     = Lx − Lx+1
 *   lx     = 100 · Lx / L0
 *   100qx  = 100 · dx / Lx
 *   100rx  = 100 · dx / L0                    (padrão ecológico)
 *          = 100 · d0 / L0 ; 100 · dx / Lx−1  (modo planilha encadeada — RN015)
 *   Sx     = Lx+1 / Lx
 *   kx     = log10(Lx) − log10(Lx+1)          (0 quando Lx ≤ 0 ou Lx+1 ≤ 0 — RN016)
 *   K      = Σ kx
 *   MIx    = Lfinal · 100qx / (100 − 100qx) ;  %MIx = 100 · MIx / L0
 *
 * Estatística (RF012–RF018): matriz de kx com média, desvio, EP = s/√n; correlação de Pearson com
 * t = r·√((n−2)/(1−r²)); regressão k̂x = a + b·Ktotal com ANOVA (F de Snedecor) e IC 95 %;
 * estágio crítico pelo maior bi (Podoler & Rogers, Σbi = 1) e ranking por 4 critérios.
 *
 * Base de Lx (lxBase):
 *   'acumulada' (padrão) — convenção da planilha experimental dados.xlsx: a contagem de cada fase
 *       representa os indivíduos que pararam naquela fase, e a população que alcança a fase x é a
 *       soma das contagens da fase x e de todas as seguintes (Lx = Σ_{j≥x} Σ_amostras). Reproduz
 *       exatamente as colunas lx, dx, 100qx e k da planilha do professor.
 *   'soma' — leitura literal do RN010 (Lx = Σ das amostras apenas da fase x).
 */

export interface StageInput {
  codigo: string;
  label: string;
}

export interface PlotInput {
  numero: number;
  nome?: string;
  contagens: Record<string, number[]>;
}

export interface CalcOptions {
  usar100rxPlanilha?: boolean;
  lxBase?: 'soma' | 'acumulada';
}

export interface StageLifeRow {
  codigo: string;
  label: string;
  Lx: number;
  dx: number | null;
  lx: number;
  qx100: number | null;
  rx100: number | null;
  Sx: number | null;
  kx: number | null;
  MIx: number | null;
  MIxPct: number | null;
  terminal: boolean;
}

export interface PlotLifeTable {
  numero: number;
  nome: string;
  rows: StageLifeRow[];
  L0: number;
  adultos: number;
  somaDx: number;
  Ktotal: number;
  estagioMaiorK: string | null;
}

export interface MeanLifeTable {
  nTalhoes: number;
  rows: StageLifeRow[];
  L0: number;
  Lfinal: number;
  Ktotal: number;
  somaMIx: number;
  sobrevivenciaGlobalPct: number;
  estagioMaiorK: string | null;
  estagioMaiorMIx: string | null;
}

export interface CriticalStageResult {
  codigo: string;
  label: string;
  bi: number;
  r: number;
  mediaK: number;
  /** Interseção (a) da reta k̂x = a + b·Ktotal. */
  ai: number;
  R2: number;
  F: number | null;
  p: number | null;
}

/** Linha da matriz de k (Aba 4): um talhão, seus kx por fase imatura e o Ktotal. */
export interface KMatrixRow {
  numero: number;
  nome: string;
  k: number[];
  Ktotal: number;
  /** Índice da fase de maior kx no talhão (destaque dourado), ou -1. */
  maiorIdx: number;
}

/** RF012 — Matriz transposta de kx por talhão com rodapé estatístico. */
export interface KSummaryStats {
  stages: StageInput[];
  rows: KMatrixRow[];
  /** Cada vetor tem uma posição por fase imatura; a última posição é o Ktotal. */
  soma: number[];
  media: number[];
  desvio: number[];
  erroPadrao: number[];
  pctK: number[];
  talhaoMenorK: { numero: number; nome: string; Ktotal: number } | null;
  talhaoMaiorK: { numero: number; nome: string; Ktotal: number } | null;
}

export type Significancia = '**' | '*' | 'ns';

export interface CorrelationTest {
  codigo: string;
  label: string;
  r: number;
  R2: number;
  t: number | null;
  gl: number;
  p: number | null;
  significancia: Significancia;
}

/** RF013 — Matriz triangular inferior de Pearson (fases imaturas + Ktotal) e teste t de cada fase vs Ktotal. */
export interface CorrelationMatrix {
  codigos: string[];
  labels: string[];
  /** r[i][j] preenchido para j ≤ i (triangular inferior); demais posições são null. */
  r: (number | null)[][];
  testes: CorrelationTest[];
  n: number;
}

export interface AnovaCoefficient {
  nome: string;
  valor: number;
  erroPadrao: number | null;
  t: number | null;
  p: number | null;
  icInf: number | null;
  icSup: number | null;
}

/** RF014 — Regressão linear simples com ANOVA completa (equivalente ao "Resumo dos resultados" do Excel). */
export interface AnovaRegressionResult {
  codigo: string;
  label: string;
  xLabel: string;
  yLabel: string;
  n: number;
  rMultiplo: number;
  R2: number;
  R2ajustado: number | null;
  erroPadraoEstimativa: number | null;
  a: number;
  b: number;
  regressao: { gl: number; sq: number; qm: number; F: number | null; p: number | null };
  residuo: { gl: number; sq: number; qm: number | null };
  total: { gl: number; sq: number };
  coeficientes: [AnovaCoefficient, AnovaCoefficient];
}

/** RF017/RF018 — critérios de ordenação do ranking de criticidade. */
export type RankingCriterion = 'podoler' | 'mi' | 'potencial' | 'r2';

export interface RankedStage {
  posicao: number;
  codigo: string;
  label: string;
  /** Índice relativo de criticidade, 0 a 100 %. */
  score: number;
  valorCriterio: number;
  bi: number;
  r: number;
  R2: number;
  F: number | null;
  p: number | null;
  MIx: number;
  MIxPct: number;
  qx100: number;
  Sx: number;
  potencial: number | null;
  justificativa: string;
}

export interface CompleteAnalysis {
  plots: PlotLifeTable[];
  mean: MeanLifeTable;
  criticalStages: CriticalStageResult[];
  estagioCritico: CriticalStageResult | null;
  kSummary: KSummaryStats;
  correlation: CorrelationMatrix;
  anova: AnovaRegressionResult[];
}

export class LifeTableMathEngine {
  private safeLogRatio(a: number, b: number): number {
    return a > 0 && b > 0 ? Math.log10(a) - Math.log10(b) : 0;
  }

  private sum(arr: number[] | undefined): number {
    return (arr ?? []).reduce((s, v) => s + (Number.isFinite(Number(v)) ? Number(v) : 0), 0);
  }

  /** Lx por fase, conforme a base escolhida. */
  computeLx(plot: PlotInput, stages: StageInput[], lxBase: 'soma' | 'acumulada' = 'acumulada'): number[] {
    const somas = stages.map((s) => this.sum(plot.contagens[s.codigo]));
    if (lxBase === 'soma') return somas;
    const acc = new Array<number>(somas.length).fill(0);
    let run = 0;
    for (let i = somas.length - 1; i >= 0; i--) {
      run += somas[i];
      acc[i] = run;
    }
    return acc;
  }

  /** Monta as linhas da tabela de vida a partir de uma série Lx (e opcionalmente dx já calculados). */
  private buildRows(stages: StageInput[], Lx: number[], opts: CalcOptions, dxOverride?: number[]): StageLifeRow[] {
    const n = stages.length;
    const L0 = Lx[0] ?? 0;
    const Lfinal = Lx[n - 1] ?? 0;
    return stages.map((s, i) => {
      const terminal = i === n - 1;
      const L = Lx[i];
      const lx = L0 > 0 ? (100 * L) / L0 : 0;
      if (terminal) {
        return { codigo: s.codigo, label: s.label, Lx: L, dx: null, lx, qx100: null, rx100: null, Sx: null, kx: null, MIx: null, MIxPct: null, terminal };
      }
      const next = Lx[i + 1];
      const dx = dxOverride ? dxOverride[i] : L - next;
      const qx100 = L > 0 ? (100 * dx) / L : 0;
      let rx100: number;
      if (opts.usar100rxPlanilha && i > 0) {
        const prev = Lx[i - 1];
        rx100 = prev > 0 ? (100 * dx) / prev : 0;
      } else {
        rx100 = L0 > 0 ? (100 * dx) / L0 : 0;
      }
      const Sx = L > 0 ? next / L : 0;
      const kx = this.safeLogRatio(L, next);
      const MIx = qx100 < 100 ? (Lfinal * qx100) / (100 - qx100) : 0;
      const MIxPct = L0 > 0 ? (100 * MIx) / L0 : 0;
      return { codigo: s.codigo, label: s.label, Lx: L, dx, lx, qx100, rx100, Sx, kx, MIx, MIxPct, terminal };
    });
  }

  private maiorK(rows: StageLifeRow[]): string | null {
    let best: StageLifeRow | null = null;
    for (const r of rows) if (r.kx !== null && (best === null || r.kx > (best.kx ?? -Infinity))) best = r;
    return best && (best.kx ?? 0) > 0 ? best.codigo : null;
  }

  computeLifeTableForPlot(plot: PlotInput, stages: StageInput[], opts: CalcOptions = {}): PlotLifeTable {
    const Lx = this.computeLx(plot, stages, opts.lxBase ?? 'acumulada');
    const rows = this.buildRows(stages, Lx, opts);
    const imaturos = rows.filter((r) => !r.terminal);
    return {
      numero: plot.numero,
      nome: plot.nome ?? `Talhão ${plot.numero}`,
      rows,
      L0: Lx[0] ?? 0,
      adultos: Lx[Lx.length - 1] ?? 0,
      somaDx: imaturos.reduce((s, r) => s + (r.dx ?? 0), 0),
      Ktotal: imaturos.reduce((s, r) => s + (r.kx ?? 0), 0),
      estagioMaiorK: this.maiorK(rows),
    };
  }

  computeMeanLifeTable(plots: PlotInput[], stages: StageInput[], opts: CalcOptions = {}): MeanLifeTable {
    const n = plots.length || 1;
    const tables = plots.map((p) => this.computeLx(p, stages, opts.lxBase ?? 'acumulada'));
    const Lmean = stages.map((_, i) => tables.reduce((s, t) => s + (t[i] ?? 0), 0) / n);
    const dMean = stages.map((_, i) =>
      i < stages.length - 1 ? tables.reduce((s, t) => s + ((t[i] ?? 0) - (t[i + 1] ?? 0)), 0) / n : 0,
    );
    const rows = this.buildRows(stages, Lmean, opts, dMean);
    const imaturos = rows.filter((r) => !r.terminal);
    let maiorMI: StageLifeRow | null = null;
    for (const r of imaturos) if (maiorMI === null || (r.MIx ?? 0) > (maiorMI.MIx ?? 0)) maiorMI = r;
    const L0 = Lmean[0] ?? 0;
    const Lfinal = Lmean[Lmean.length - 1] ?? 0;
    return {
      nTalhoes: plots.length,
      rows,
      L0,
      Lfinal,
      Ktotal: imaturos.reduce((s, r) => s + (r.kx ?? 0), 0),
      somaMIx: imaturos.reduce((s, r) => s + (r.MIx ?? 0), 0),
      sobrevivenciaGlobalPct: L0 > 0 ? (100 * Lfinal) / L0 : 0,
      estagioMaiorK: this.maiorK(rows),
      estagioMaiorMIx: maiorMI && (maiorMI.MIx ?? 0) > 0 ? maiorMI.codigo : null,
    };
  }

  // ---------------------------------------------------------------------------
  // Distribuições t de Student e F de Snedecor (função beta incompleta regularizada)
  // ---------------------------------------------------------------------------

  private lnGamma(z: number): number {
    const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let x = z;
    let y = z;
    let tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for (const c of g) ser += c / ++y;
    return -tmp + Math.log((2.5066282746310005 * ser) / x);
  }

  private betaCf(a: number, b: number, x: number): number {
    const MAXIT = 300, EPS = 3e-14, FPMIN = 1e-300;
    const qab = a + b, qap = a + 1, qam = a - 1;
    let c = 1;
    let d = 1 - (qab * x) / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= MAXIT; m++) {
      const m2 = 2 * m;
      let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; h *= d * c;
      aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < EPS) break;
    }
    return h;
  }

  /** Função beta incompleta regularizada I_x(a, b). */
  incompleteBeta(x: number, a: number, b: number): number {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(this.lnGamma(a + b) - this.lnGamma(a) - this.lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? (bt * this.betaCf(a, b, x)) / a : 1 - (bt * this.betaCf(b, a, 1 - x)) / b;
  }

  /** Valor-p bilateral do teste t de Student com gl graus de liberdade. */
  tTestPValue(t: number, gl: number): number | null {
    if (!(gl > 0) || !Number.isFinite(t)) return gl > 0 && Math.abs(t) === Infinity ? 0 : null;
    return this.incompleteBeta(gl / (gl + t * t), gl / 2, 0.5);
  }

  /** Valor-p (cauda superior) da razão F com (d1, d2) graus de liberdade. */
  fTestPValue(F: number, d1: number, d2: number): number | null {
    if (!(d1 > 0 && d2 > 0)) return null;
    if (F === Infinity) return 0;
    if (!Number.isFinite(F) || F < 0) return null;
    return this.incompleteBeta(d2 / (d2 + d1 * F), d2 / 2, d1 / 2);
  }

  /** Quantil bicaudal t(1 − α/2; gl) por bisseção (α = 0,05 → IC 95 %). */
  tCritico(gl: number, alfa = 0.05): number | null {
    if (!(gl > 0)) return null;
    let lo = 0, hi = 1000;
    for (let i = 0; i < 200; i++) {
      const mid = (lo + hi) / 2;
      const p = this.tTestPValue(mid, gl) ?? 0;
      if (p > alfa) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  significancia(p: number | null): Significancia {
    if (p === null) return 'ns';
    if (p < 0.01) return '**';
    if (p < 0.05) return '*';
    return 'ns';
  }

  /** Coeficiente angular (b), interseção (a) e correlação (r) de y sobre x. */
  regressao(x: number[], y: number[]): { b: number; a: number; r: number } {
    const n = x.length;
    if (n < 2) return { b: 0, a: 0, r: 0 };
    const mx = x.reduce((s, v) => s + v, 0) / n;
    const my = y.reduce((s, v) => s + v, 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) {
      sxy += (x[i] - mx) * (y[i] - my);
      sxx += (x[i] - mx) ** 2;
      syy += (y[i] - my) ** 2;
    }
    const b = sxx > 0 ? sxy / sxx : 0;
    const r = sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
    return { b, a: my - b * mx, r };
  }

  /** Correlação linear de Pearson entre duas séries. */
  pearson(x: number[], y: number[]): number {
    return this.regressao(x, y).r;
  }

  // ---------------------------------------------------------------------------
  // RF012 — Matriz de kx e Ktotal por talhão
  // ---------------------------------------------------------------------------

  computeKSummaryStats(tables: PlotLifeTable[], stages: StageInput[]): KSummaryStats {
    const imaturos = stages.slice(0, -1);
    const nCols = imaturos.length + 1;
    const rows: KMatrixRow[] = tables.map((t) => {
      const k = imaturos.map((_, i) => t.rows[i]?.kx ?? 0);
      let maiorIdx = -1;
      k.forEach((v, i) => { if (v > 0 && (maiorIdx < 0 || v > k[maiorIdx])) maiorIdx = i; });
      return { numero: t.numero, nome: t.nome, k, Ktotal: t.Ktotal, maiorIdx };
    });
    const col = (j: number) => rows.map((r) => (j < imaturos.length ? r.k[j] : r.Ktotal));
    const n = rows.length;
    const soma: number[] = [], media: number[] = [], desvio: number[] = [], erroPadrao: number[] = [];
    for (let j = 0; j < nCols; j++) {
      const v = col(j);
      const s = v.reduce((a, b) => a + b, 0);
      const m = n ? s / n : 0;
      const dp = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : 0;
      soma.push(s); media.push(m); desvio.push(dp); erroPadrao.push(n > 0 ? dp / Math.sqrt(n) : 0);
    }
    const mK = media[nCols - 1];
    const pctK = media.map((m) => (mK > 0 ? (100 * m) / mK : 0));
    const ordenados = [...rows].sort((a, b) => a.Ktotal - b.Ktotal);
    const resumo = (r?: KMatrixRow) => (r ? { numero: r.numero, nome: r.nome, Ktotal: r.Ktotal } : null);
    return {
      stages: imaturos.map((s) => ({ codigo: s.codigo, label: s.label })),
      rows, soma, media, desvio, erroPadrao, pctK,
      talhaoMenorK: resumo(ordenados[0]),
      talhaoMaiorK: resumo(ordenados[ordenados.length - 1]),
    };
  }

  // ---------------------------------------------------------------------------
  // RF013 — Correlação de Pearson e teste t
  // ---------------------------------------------------------------------------

  computeCorrelationMatrix(tables: PlotLifeTable[], stages: StageInput[]): CorrelationMatrix {
    const imaturos = stages.slice(0, -1);
    const series = [
      ...imaturos.map((_, i) => tables.map((t) => t.rows[i]?.kx ?? 0)),
      tables.map((t) => t.Ktotal),
    ];
    const n = tables.length;
    const r = series.map((si, i) => series.map((sj, j) => (j > i ? null : i === j ? 1 : this.pearson(sj, si))));
    const K = series[series.length - 1];
    const gl = n - 2;
    const testes: CorrelationTest[] = imaturos.map((s, i) => {
      const ri = this.pearson(series[i], K);
      const t = gl > 0 ? (Math.abs(ri) >= 1 ? Math.sign(ri) * Infinity : ri * Math.sqrt(gl / (1 - ri * ri))) : null;
      const p = t === null ? null : this.tTestPValue(t, gl);
      return { codigo: s.codigo, label: s.label, r: ri, R2: ri * ri, t: t !== null && Number.isFinite(t) ? t : null, gl: Math.max(0, gl), p, significancia: this.significancia(p) };
    });
    return { codigos: [...imaturos.map((s) => s.codigo), 'K'], labels: [...imaturos.map((s) => s.label), 'Ktotal'], r, testes, n };
  }

  // ---------------------------------------------------------------------------
  // RF014 — ANOVA da regressão linear simples (k̂x = a + b·Ktotal)
  // ---------------------------------------------------------------------------

  linearRegressionAnova(x: number[], y: number[], xLabel: string, yLabel: string, codigo = yLabel): AnovaRegressionResult {
    const n = x.length;
    const { a, b, r } = this.regressao(x, y);
    const my = n ? y.reduce((s, v) => s + v, 0) / n : 0;
    const mx = n ? x.reduce((s, v) => s + v, 0) / n : 0;
    const sxx = x.reduce((s, v) => s + (v - mx) ** 2, 0);
    const sqTotal = y.reduce((s, v) => s + (v - my) ** 2, 0);
    const sqRes = y.reduce((s, v, i) => s + (v - (a + b * x[i])) ** 2, 0);
    const sqReg = Math.max(0, sqTotal - sqRes);
    const glRes = n - 2;
    const qmRes = glRes > 0 ? sqRes / glRes : null;
    const F = qmRes !== null ? (qmRes > 0 ? sqReg / qmRes : sqReg > 0 ? Infinity : null) : null;
    const pF = F === null ? null : this.fTestPValue(F, 1, glRes);
    const R2 = sqTotal > 0 ? sqReg / sqTotal : 0;
    const R2aj = n - 2 > 0 ? 1 - ((1 - R2) * (n - 1)) / (n - 2) : null;
    const s = qmRes !== null ? Math.sqrt(qmRes) : null;
    const tc = this.tCritico(glRes);
    const coef = (nome: string, valor: number, ep: number | null): AnovaCoefficient => {
      const t = ep !== null && ep > 0 ? valor / ep : null;
      const p = t !== null ? this.tTestPValue(t, glRes) : null;
      return {
        nome, valor, erroPadrao: ep, t, p,
        icInf: ep !== null && tc !== null ? valor - tc * ep : null,
        icSup: ep !== null && tc !== null ? valor + tc * ep : null,
      };
    };
    const epB = s !== null && sxx > 0 ? s / Math.sqrt(sxx) : null;
    const epA = s !== null && sxx > 0 && n > 0 ? s * Math.sqrt(1 / n + (mx * mx) / sxx) : null;
    return {
      codigo, label: yLabel, xLabel, yLabel, n,
      rMultiplo: Math.abs(r), R2, R2ajustado: R2aj, erroPadraoEstimativa: s, a, b,
      regressao: { gl: 1, sq: sqReg, qm: sqReg, F: F !== null && Number.isFinite(F) ? F : null, p: pF },
      residuo: { gl: Math.max(0, glRes), sq: sqRes, qm: qmRes },
      total: { gl: Math.max(0, n - 1), sq: sqTotal },
      coeficientes: [coef('Interseção (a)', a, epA), coef(`Inclinação (b) — ${xLabel}`, b, epB)],
    };
  }

  computeAnovaResults(tables: PlotLifeTable[], stages: StageInput[]): AnovaRegressionResult[] {
    const K = tables.map((t) => t.Ktotal);
    return stages.slice(0, -1).map((s, i) =>
      this.linearRegressionAnova(K, tables.map((t) => t.rows[i]?.kx ?? 0), 'Ktotal', s.label, s.codigo),
    );
  }

  // ---------------------------------------------------------------------------
  // RF015/RF016 — Estágio crítico (Podoler & Rogers; Varley & Gradwell)
  // ---------------------------------------------------------------------------

  /** Critério de Podoler & Rogers: regressão de kx sobre Ktotal entre os talhões (Σ bi = 1). */
  computeCriticalStages(tables: PlotLifeTable[], stages: StageInput[], anova?: AnovaRegressionResult[]): CriticalStageResult[] {
    const reg = anova ?? this.computeAnovaResults(tables, stages);
    return stages.slice(0, -1).map((s, i) => {
      const k = tables.map((t) => t.rows[i]?.kx ?? 0);
      const an = reg[i];
      const r = this.pearson(tables.map((t) => t.Ktotal), k);
      return {
        codigo: s.codigo, label: s.label, bi: an.b, r, ai: an.a, R2: an.R2, F: an.regressao.F, p: an.regressao.p,
        mediaK: k.reduce((a, v) => a + v, 0) / (k.length || 1),
      };
    });
  }

  // ---------------------------------------------------------------------------
  // RF017/RF018 — Ranking multi-critério de criticidade
  // ---------------------------------------------------------------------------

  computeRanking(analysis: Pick<CompleteAnalysis, 'criticalStages' | 'mean'>, criterio: RankingCriterion): RankedStage[] {
    const linhas = analysis.criticalStages.map((c) => {
      const row = analysis.mean.rows.find((r) => r.codigo === c.codigo);
      const Sx = row?.Sx ?? 0;
      const potencial = Sx > 0 ? 1 / Sx : null;
      const valor =
        criterio === 'podoler' ? c.bi
        : criterio === 'mi' ? row?.MIx ?? 0
        : criterio === 'potencial' ? potencial ?? Number.POSITIVE_INFINITY
        : c.R2;
      return { c, row, Sx, potencial, valor };
    });
    const desempate = (x: (typeof linhas)[number]) => (criterio === 'podoler' ? Math.abs(x.c.r) : criterio === 'r2' ? x.c.F ?? 0 : x.c.bi);
    linhas.sort((x, y) => y.valor - x.valor || desempate(y) - desempate(x));
    const finitos = linhas.map((l) => l.valor).filter((v) => Number.isFinite(v));
    const max = Math.max(0, ...finitos);
    const fmt = (v: number | null | undefined, d = 4) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d));
    return linhas.map((l, i) => {
      const score = !Number.isFinite(l.valor) ? 100 : max > 0 ? Math.max(0, (100 * l.valor) / max) : 0;
      const sig = this.significancia(l.c.p);
      const just =
        criterio === 'podoler'
          ? `b = ${fmt(l.c.bi)} (${fmt(100 * l.c.bi, 1)} % da variação de Ktotal) e r = ${fmt(l.c.r)}${sig !== 'ns' ? ` (${sig})` : ' (ns)'}.`
          : criterio === 'mi'
            ? `MIx = ${fmt(l.row?.MIx ?? 0, 2)} indivíduos (${fmt(l.row?.MIxPct ?? 0, 2)} % da coorte) deixariam de morrer sem esta fase de mortalidade.`
            : criterio === 'potencial'
              ? l.potencial === null
                ? 'Sx = 0: mortalidade total na fase; zerá-la liberaria toda a coorte.'
                : `Zerar a mortalidade multiplicaria os adultos por ${fmt(l.potencial, 2)} (100qx = ${fmt(l.row?.qx100 ?? 0, 2)} %).`
              : `R² = ${fmt(l.c.R2)}, F = ${fmt(l.c.F, 3)}, p = ${fmt(l.c.p)} ${sig}.`;
      return {
        posicao: i + 1, codigo: l.c.codigo, label: l.c.label, score, valorCriterio: l.valor,
        bi: l.c.bi, r: l.c.r, R2: l.c.R2, F: l.c.F, p: l.c.p,
        MIx: l.row?.MIx ?? 0, MIxPct: l.row?.MIxPct ?? 0, qx100: l.row?.qx100 ?? 0, Sx: l.Sx, potencial: l.potencial, justificativa: just,
      };
    });
  }

  computeCompleteAnalysis(plots: PlotInput[], stages: StageInput[], opts: CalcOptions = {}): CompleteAnalysis {
    const tables = plots.map((p) => this.computeLifeTableForPlot(p, stages, opts));
    const mean = this.computeMeanLifeTable(plots, stages, opts);
    const anova = this.computeAnovaResults(tables, stages);
    const criticalStages = this.computeCriticalStages(tables, stages, anova);
    const estagioCritico = criticalStages.length
      ? criticalStages.reduce((best, c) => (c.bi > best.bi ? c : best), criticalStages[0])
      : null;
    return {
      plots: tables, mean, criticalStages, estagioCritico,
      kSummary: this.computeKSummaryStats(tables, stages),
      correlation: this.computeCorrelationMatrix(tables, stages),
      anova,
    };
  }
}

/** Instância única usada pelos sinais computados do frontend. */
export const lifeTableMath = new LifeTableMathEngine();
