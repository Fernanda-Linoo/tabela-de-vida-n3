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
}

export interface CompleteAnalysis {
  plots: PlotLifeTable[];
  mean: MeanLifeTable;
  criticalStages: CriticalStageResult[];
  estagioCritico: CriticalStageResult | null;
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

  /** Coeficiente angular (b) e correlação (r) de y sobre x. */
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

  /** Critério de Podoler & Rogers: regressão de kx sobre Ktotal entre os talhões. */
  computeCriticalStages(tables: PlotLifeTable[], stages: StageInput[]): CriticalStageResult[] {
    const K = tables.map((t) => t.Ktotal);
    return stages.slice(0, -1).map((s, i) => {
      const k = tables.map((t) => t.rows[i]?.kx ?? 0);
      const { b, r } = this.regressao(K, k);
      return { codigo: s.codigo, label: s.label, bi: b, r, mediaK: k.reduce((a, v) => a + v, 0) / (k.length || 1) };
    });
  }

  computeCompleteAnalysis(plots: PlotInput[], stages: StageInput[], opts: CalcOptions = {}): CompleteAnalysis {
    const tables = plots.map((p) => this.computeLifeTableForPlot(p, stages, opts));
    const mean = this.computeMeanLifeTable(plots, stages, opts);
    const criticalStages = this.computeCriticalStages(tables, stages);
    const estagioCritico = criticalStages.length
      ? criticalStages.reduce((best, c) => (c.bi > best.bi ? c : best), criticalStages[0])
      : null;
    return { plots: tables, mean, criticalStages, estagioCritico };
  }
}

/** Instância única usada pelos sinais computados do frontend. */
export const lifeTableMath = new LifeTableMathEngine();
