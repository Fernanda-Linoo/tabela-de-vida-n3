import { Component, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { LifeTableService } from '../life-table.service';

const PALETA = ['#b5762f', '#2d7a5c', '#3b6fb6', '#b9382f', '#7a4fa3', '#1f8a9a', '#a0812a', '#5d6b2f'];

interface Serie { codigo: string; label: string; cor: string; pontos: string; valores: { x: number; y: number; v: number }[] }

/**
 * Aba 6 — RF015: banner do estágio crítico, barras de bi (Podoler & Rogers) e flutuação de kx vs Ktotal
 *          (Varley & Gradwell) em SVG.
 *          RF016: grade de dispersão (Ktotal, kx) com reta k̂x = a + b·Ktotal e tabela comparativa.
 */
@Component({
  selector: 'app-graficos-estagio-critico',
  imports: [DecimalPipe],
  template: `
    @if (service.cenarioAtivo(); as c) {
      @let ec = service.criticalStage();
      <section class="panel">
        @if (ec) {
          <div class="critical-banner">
            <div class="cb-main">
              <div class="cb-k">Estágio crítico · Podoler & Rogers (maior bi)</div>
              <div class="cb-v">{{ ec.label }}</div>
              <div class="cb-s">{{ c.pragaNome }} (<em>{{ c.pragaCientifico }}</em>) em {{ c.culturaNome }} · {{ c.talhoes.length }} talhões</div>
            </div>
            <div class="cb-stats">
              <div><span>bi</span><strong>{{ ec.bi | number: '1.4-4' }}</strong></div>
              <div><span>R²</span><strong>{{ ec.R2 | number: '1.4-4' }}</strong></div>
              <div><span>r</span><strong>{{ ec.r | number: '1.4-4' }}</strong></div>
              <div><span>F</span><strong>{{ fmt(ec.F) }}</strong></div>
              <div><span>p</span><strong>{{ fmt(ec.p) }} {{ sig(ec.p) }}</strong></div>
            </div>
          </div>
        }

        <div class="charts-2">
          <div class="chart-card">
            <h3>Coeficientes angulares bi <span class="muted">(Σbi = {{ somaBi() | number: '1.4-4' }})</span></h3>
            <div class="slope-bars">
              @for (s of service.criticalStageAnalysis(); track s.codigo; let i = $index) {
                <div class="sb-row" [class.crit]="s.codigo === ec?.codigo">
                  <div class="sb-label">{{ s.label }}</div>
                  <div class="sb-track">
                    <div class="sb-zero" [style.left.%]="zeroPct()"></div>
                    <div class="sb-bar" [style.background]="corDe(i)"
                      [style.left.%]="s.bi >= 0 ? zeroPct() : zeroPct() - largura(s.bi)"
                      [style.width.%]="largura(s.bi)"></div>
                  </div>
                  <div class="sb-val num">{{ s.bi | number: '1.4-4' }}</div>
                </div>
              }
            </div>
            <p class="nota">Cada bi é a inclinação da regressão de kx sobre Ktotal. A fase de maior bi é a que mais contribui para a variação da mortalidade total entre os talhões.</p>
          </div>

          <div class="chart-card">
            <h3>Flutuação de kx e Ktotal por talhão <span class="muted">(Varley & Gradwell)</span></h3>
            <svg class="fluctuation-svg" [attr.viewBox]="'0 0 ' + W + ' ' + H" preserveAspectRatio="xMidYMid meet" role="img"
              aria-label="Curvas de kx de cada fase e de Ktotal ao longo dos talhões">
              @for (t of flut().yTicks; track t.v) {
                <line [attr.x1]="PAD.l" [attr.x2]="W - PAD.r" [attr.y1]="t.y" [attr.y2]="t.y" class="grid" />
                <text [attr.x]="PAD.l - 6" [attr.y]="t.y + 3" class="tick" text-anchor="end">{{ t.v | number: '1.2-2' }}</text>
              }
              @for (t of flut().xTicks; track t.n) {
                <text [attr.x]="t.x" [attr.y]="H - PAD.b + 16" class="tick" text-anchor="middle">T{{ t.n }}</text>
              }
              <line [attr.x1]="PAD.l" [attr.x2]="PAD.l" [attr.y1]="PAD.t" [attr.y2]="H - PAD.b" class="axis" />
              <line [attr.x1]="PAD.l" [attr.x2]="W - PAD.r" [attr.y1]="H - PAD.b" [attr.y2]="H - PAD.b" class="axis" />
              @for (s of flut().series; track s.codigo) {
                <polyline [attr.points]="s.pontos" fill="none" [attr.stroke]="s.cor"
                  [attr.stroke-width]="s.codigo === ec?.codigo ? 3 : 1.6" [attr.opacity]="s.codigo === ec?.codigo ? 1 : 0.8" />
                @for (p of s.valores; track $index) {
                  <circle [attr.cx]="p.x" [attr.cy]="p.y" r="2.6" [attr.fill]="s.cor"><title>{{ s.label }} · T{{ $index + 1 }}: {{ p.v | number: '1.4-4' }}</title></circle>
                }
              }
              <polyline [attr.points]="flut().K.pontos" fill="none" stroke="#12352a" stroke-width="2.4" stroke-dasharray="7 5" />
              @for (p of flut().K.valores; track $index) {
                <circle [attr.cx]="p.x" [attr.cy]="p.y" r="3.2" fill="#12352a"><title>Ktotal · T{{ $index + 1 }}: {{ p.v | number: '1.4-4' }}</title></circle>
              }
              <text [attr.x]="12" [attr.y]="PAD.t + (H - PAD.t - PAD.b) / 2" class="axis-label" text-anchor="middle"
                [attr.transform]="'rotate(-90 12 ' + (PAD.t + (H - PAD.t - PAD.b) / 2) + ')'">k</text>
            </svg>
            <div class="legend">
              <span><i class="dash"></i> Ktotal</span>
              @for (s of flut().series; track s.codigo) {
                <span [class.crit]="s.codigo === ec?.codigo"><i [style.background]="s.cor"></i> {{ s.codigo }}</span>
              }
            </div>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>Dispersão e reta de regressão (kx vs Ktotal)</h2>
            <p>Pontos observados dos talhões e reta de mínimos quadrados k̂x = a + b·Ktotal para cada fase imatura</p>
          </div>
        </div>
        <div class="scatter-grid">
          @for (sp of scatterPlots(); track sp.codigo) {
            <div class="scatter-card" [class.crit]="sp.codigo === ec?.codigo">
              <div class="sc-head">
                <strong>{{ sp.label }}</strong>
                @if (sp.codigo === ec?.codigo) { <span class="pill pill-ouro">ESTÁGIO CRÍTICO</span> }
              </div>
              <svg [attr.viewBox]="'0 0 ' + SW + ' ' + SH" preserveAspectRatio="xMidYMid meet" role="img"
                [attr.aria-label]="'Dispersão de k ' + sp.label + ' contra Ktotal'">
                @for (t of sp.yTicks; track t.v) {
                  <line [attr.x1]="SP.l" [attr.x2]="SW - SP.r" [attr.y1]="t.y" [attr.y2]="t.y" class="grid" />
                  <text [attr.x]="SP.l - 5" [attr.y]="t.y + 3" class="tick" text-anchor="end">{{ t.v | number: '1.2-2' }}</text>
                }
                @for (t of sp.xTicks; track t.v) {
                  <text [attr.x]="t.x" [attr.y]="SH - SP.b + 14" class="tick" text-anchor="middle">{{ t.v | number: '1.2-2' }}</text>
                }
                <line [attr.x1]="SP.l" [attr.x2]="SP.l" [attr.y1]="SP.t" [attr.y2]="SH - SP.b" class="axis" />
                <line [attr.x1]="SP.l" [attr.x2]="SW - SP.r" [attr.y1]="SH - SP.b" [attr.y2]="SH - SP.b" class="axis" />
                <line [attr.x1]="sp.reta.x1" [attr.y1]="sp.reta.y1" [attr.x2]="sp.reta.x2" [attr.y2]="sp.reta.y2" [attr.stroke]="sp.cor" stroke-width="2.2" />
                @for (p of sp.pontos; track $index) {
                  <circle [attr.cx]="p.x" [attr.cy]="p.y" r="3.6" fill="#fff" [attr.stroke]="sp.cor" stroke-width="2">
                    <title>T{{ $index + 1 }}: K = {{ p.K | number: '1.4-4' }}, k = {{ p.k | number: '1.4-4' }}</title>
                  </circle>
                }
                <text [attr.x]="(SW + SP.l - SP.r) / 2" [attr.y]="SH - 4" class="axis-label" text-anchor="middle">Ktotal</text>
              </svg>
              <div class="sc-eq">k̂ = {{ sp.a | number: '1.4-4' }} {{ sp.b < 0 ? '−' : '+' }} {{ abs(sp.b) | number: '1.4-4' }}·K</div>
              <div class="sc-stats">
                <span>b = <strong>{{ sp.b | number: '1.4-4' }}</strong></span>
                <span>R² = <strong>{{ sp.R2 | number: '1.4-4' }}</strong></span>
                <span>r = <strong>{{ sp.r | number: '1.4-4' }}</strong></span>
              </div>
            </div>
          }
        </div>

        <div class="table-wrap" style="margin-top: 16px">
          <table class="data-table">
            <thead>
              <tr>
                <th>Fase</th><th class="num">bi (inclinação)</th><th class="num">ai (interseção)</th>
                <th class="num">r</th><th class="num">R²</th><th class="num">F</th><th class="num">valor-p</th><th class="num">k̄x</th>
              </tr>
            </thead>
            <tbody>
              @for (s of service.criticalStageAnalysis(); track s.codigo) {
                <tr [class.crit-row]="s.codigo === ec?.codigo">
                  <td><strong>{{ s.codigo }}</strong>&nbsp;<span class="muted">{{ s.label }}</span>
                    @if (s.codigo === ec?.codigo) { <span class="pill pill-ouro">Crítico</span> }
                  </td>
                  <td class="num"><strong>{{ s.bi | number: '1.4-4' }}</strong></td>
                  <td class="num">{{ s.ai | number: '1.4-4' }}</td>
                  <td class="num" [class.neg]="s.r < 0">{{ s.r | number: '1.4-4' }}</td>
                  <td class="num">{{ s.R2 | number: '1.4-4' }}</td>
                  <td class="num">{{ fmt(s.F) }}</td>
                  <td class="num">{{ fmt(s.p) }} {{ sig(s.p) }}</td>
                  <td class="num">{{ s.mediaK | number: '1.4-4' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    } @else {
      <section class="panel empty">Nenhum cenário ativo.</section>
    }
  `,
  styles: [`
    .critical-banner { display: flex; justify-content: space-between; gap: 20px; flex-wrap: wrap; align-items: center;
      background: linear-gradient(120deg, var(--verde-900), var(--verde-700)); color: #fff; border-radius: 12px; padding: 18px 22px; margin-bottom: 16px; }
    .cb-k { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.8; font-weight: 700; }
    .cb-v { font-size: 1.7rem; font-weight: 800; margin: 4px 0; color: #ffde59; }
    .cb-s { font-size: 0.85rem; opacity: 0.85; }
    .cb-stats { display: flex; gap: 10px; flex-wrap: wrap; }
    .cb-stats div { background: rgba(255,255,255,0.1); border-radius: 8px; padding: 8px 12px; min-width: 84px; }
    .cb-stats span { display: block; font-size: 0.72rem; opacity: 0.75; font-weight: 700; }
    .cb-stats strong { font-family: var(--mono); font-size: 0.98rem; }
    .charts-2 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr); gap: 16px; }
    @media (max-width: 1100px) { .charts-2 { grid-template-columns: minmax(0, 1fr); } }
    .chart-card { border: 1px solid var(--linha); border-radius: 10px; padding: 14px 16px; background: #fff; }
    .chart-card h3 { margin: 0 0 12px; font-size: 0.98rem; }
    .slope-bars { display: flex; flex-direction: column; gap: 10px; }
    .sb-row { display: grid; grid-template-columns: 92px minmax(0, 1fr) 70px; gap: 10px; align-items: center; font-size: 0.85rem; }
    .sb-row.crit .sb-label { font-weight: 800; color: var(--verde-900); }
    .sb-track { position: relative; height: 18px; background: #f2f5f3; border-radius: 4px; }
    .sb-zero { position: absolute; top: -3px; bottom: -3px; width: 1px; background: var(--tinta-3); }
    .sb-bar { position: absolute; top: 2px; bottom: 2px; border-radius: 3px; }
    .sb-row.crit .sb-track { box-shadow: 0 0 0 2px #e2c15a; }
    .nota { font-size: 0.8rem; color: var(--tinta-2); margin: 12px 0 0; }
    svg { width: 100%; height: auto; display: block; }
    .grid { stroke: #e7ece9; stroke-width: 1; }
    .axis { stroke: #9aa7a0; stroke-width: 1; }
    .tick { font-size: 10px; fill: #7d8b84; font-family: var(--mono); }
    .axis-label { font-size: 11px; fill: #4c5c54; font-weight: 600; }
    .legend { display: flex; gap: 12px; flex-wrap: wrap; font-size: 0.8rem; margin-top: 8px; color: var(--tinta-2); }
    .legend i { display: inline-block; width: 14px; height: 4px; border-radius: 2px; vertical-align: middle; margin-right: 3px; }
    .legend i.dash { background: repeating-linear-gradient(90deg, #12352a 0 6px, transparent 6px 9px); }
    .legend .crit { font-weight: 800; color: var(--verde-900); }
    .scatter-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
    .scatter-card { border: 1px solid var(--linha); border-radius: 10px; padding: 12px; background: #fff; }
    .scatter-card.crit { border: 2px solid #d8a82a; box-shadow: 0 0 0 3px #fbf0cf; }
    .sc-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; gap: 8px; }
    .sc-eq { font-family: var(--mono); font-size: 0.82rem; text-align: center; color: var(--verde-800); margin-top: 4px; }
    .sc-stats { display: flex; justify-content: space-around; font-size: 0.78rem; color: var(--tinta-2); margin-top: 4px; font-family: var(--mono); }
    .crit-row td { background: #fdf7e3 !important; }
  `],
})
export class GraficosEstagioCriticoComponent {
  readonly service = inject(LifeTableService);

  readonly W = 640;
  readonly H = 300;
  readonly PAD = { l: 46, r: 14, t: 14, b: 28 };
  readonly SW = 300;
  readonly SH = 210;
  readonly SP = { l: 40, r: 18, t: 10, b: 30 };

  readonly somaBi = computed(() => this.service.criticalStageAnalysis().reduce((s, c) => s + c.bi, 0));

  private readonly escalaBi = computed(() => {
    const v = this.service.criticalStageAnalysis().map((c) => c.bi);
    const max = Math.max(0, ...v);
    const min = Math.min(0, ...v);
    return { min, max, span: max - min || 1 };
  });
  readonly zeroPct = computed(() => (100 * -this.escalaBi().min) / this.escalaBi().span);

  largura(bi: number): number {
    return (100 * Math.abs(bi)) / this.escalaBi().span;
  }

  corDe(i: number): string {
    return PALETA[i % PALETA.length];
  }

  /** Séries do gráfico de flutuação (eixo X = talhões; eixo Y = k). */
  readonly flut = computed(() => {
    const ks = this.service.kSummaryStats();
    const n = ks.rows.length;
    const todos = ks.rows.flatMap((r) => [...r.k, r.Ktotal]);
    const yMax = this.niceMax(Math.max(0.01, ...todos));
    const yMin = Math.min(0, ...todos);
    const x = (i: number) => this.PAD.l + (n <= 1 ? 0.5 : i / (n - 1)) * (this.W - this.PAD.l - this.PAD.r);
    const y = (v: number) => this.H - this.PAD.b - ((v - yMin) / (yMax - yMin || 1)) * (this.H - this.PAD.t - this.PAD.b);
    const montar = (codigo: string, label: string, cor: string, vals: number[]): Serie => {
      const valores = vals.map((v, i) => ({ x: x(i), y: y(v), v }));
      return { codigo, label, cor, valores, pontos: valores.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') };
    };
    return {
      series: ks.stages.map((s, j) => montar(s.codigo, s.label, this.corDe(j), ks.rows.map((r) => r.k[j]))),
      K: montar('K', 'Ktotal', '#12352a', ks.rows.map((r) => r.Ktotal)),
      yTicks: this.ticks(yMin, yMax).map((v) => ({ v, y: y(v) })),
      xTicks: ks.rows.map((r, i) => ({ n: r.numero, x: x(i) })),
    };
  });

  /** Um gráfico de dispersão por fase imatura (RF016). */
  readonly scatterPlots = computed(() => {
    const ks = this.service.kSummaryStats();
    const crit = this.service.criticalStageAnalysis();
    const K = ks.rows.map((r) => r.Ktotal);
    const xMin0 = Math.min(...K, 0), xMax0 = Math.max(...K, 0.01);
    const xPad = (xMax0 - xMin0) * 0.06 || 0.05;
    const xMin = Math.max(0, xMin0 - xPad), xMax = xMax0 + xPad;
    return ks.stages.map((s, j) => {
      const k = ks.rows.map((r) => r.k[j]);
      const cs = crit[j];
      const yMax = this.niceMax(Math.max(0.01, ...k));
      const yMin = Math.min(0, ...k);
      const px = (v: number) => this.SP.l + ((v - xMin) / (xMax - xMin || 1)) * (this.SW - this.SP.l - this.SP.r);
      const py = (v: number) => this.SH - this.SP.b - ((v - yMin) / (yMax - yMin || 1)) * (this.SH - this.SP.t - this.SP.b);
      const clampY = (v: number) => Math.min(this.SH - this.SP.b, Math.max(this.SP.t, py(v)));
      return {
        codigo: s.codigo, label: s.label, cor: this.corDe(j),
        a: cs?.ai ?? 0, b: cs?.bi ?? 0, R2: cs?.R2 ?? 0, r: cs?.r ?? 0,
        pontos: k.map((v, i) => ({ x: px(K[i]), y: py(v), K: K[i], k: v })),
        reta: { x1: px(xMin), y1: clampY((cs?.ai ?? 0) + (cs?.bi ?? 0) * xMin), x2: px(xMax), y2: clampY((cs?.ai ?? 0) + (cs?.bi ?? 0) * xMax) },
        yTicks: this.ticks(yMin, yMax).map((v) => ({ v, y: py(v) })),
        xTicks: this.ticks(xMin, xMax, 4).map((v) => ({ v, x: px(v) })),
      };
    });
  });

  private niceMax(v: number): number {
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const m = v / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }

  private ticks(min: number, max: number, n = 5): number[] {
    const step = (max - min) / n;
    return Array.from({ length: n + 1 }, (_, i) => +(min + i * step).toFixed(6));
  }

  fmt(v: number | null, casas = 4): string {
    return v === null || !Number.isFinite(v) ? '—' : v.toFixed(casas);
  }

  sig(p: number | null): string {
    return p === null ? '' : p < 0.01 ? '**' : p < 0.05 ? '*' : 'ns';
  }

  abs(v: number): number {
    return Math.abs(v);
  }
}
