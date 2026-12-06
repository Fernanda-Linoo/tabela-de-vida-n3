import { Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { LifeTableService } from '../life-table.service';

/**
 * Aba 5 — RF013: matriz triangular de correlação de Pearson (r) e teste t de cada fase vs Ktotal.
 *          RF014: regressão linear simples k̂x = a + b·Ktotal com ANOVA (F) e coeficientes com IC 95 %.
 */
@Component({
  selector: 'app-correlacao-regressao',
  imports: [DecimalPipe],
  template: `
    @if (service.cenarioAtivo(); as c) {
      @let cm = service.correlationMatrix();
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>Correlação de Pearson (r) e significância</h2>
            <p>{{ c.nome }} · n = {{ cm.n }} talhões · gl = n − 2 = {{ cm.n - 2 }} · teste t bilateral</p>
          </div>
        </div>

        @if (cm.n < 3) {
          <div class="aviso">São necessários pelo menos 3 talhões para testar a significância (gl = n − 2).</div>
        }

        <div class="corr-layout">
          <div class="table-wrap">
            <table class="corr-table">
              <thead>
                <tr>
                  <th></th>
                  @for (l of cm.codigos; track $index) { <th>{{ l === 'K' ? 'K total' : l }}</th> }
                </tr>
              </thead>
              <tbody>
                @for (linha of cm.r; track $index; let i = $index) {
                  <tr>
                    <th>{{ cm.codigos[i] === 'K' ? 'K total' : cm.codigos[i] }}</th>
                    @for (v of linha; track $index; let j = $index) {
                      @if (v === null) {
                        <td class="vazio"></td>
                      } @else {
                        <td [style.background]="cor(v, i === j)" [class.diag]="i === j" [title]="cm.labels[i] + ' × ' + cm.labels[j]">
                          {{ v | number: '1.4-4' }}
                        </td>
                      }
                    }
                  </tr>
                }
              </tbody>
            </table>
            <div class="legenda">
              <span class="sw" style="background: rgba(185,56,47,.55)"></span> r negativo
              <span class="sw" style="background: rgba(45,122,92,.55)"></span> r positivo
              <span class="muted">· intensidade proporcional a |r|</span>
            </div>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Fase × K total</th>
                  <th class="num">r</th>
                  <th class="num">R²</th>
                  <th class="num">t calc</th>
                  <th class="num">gl</th>
                  <th class="num">valor-p</th>
                  <th>Diagnóstico</th>
                </tr>
              </thead>
              <tbody>
                @for (t of cm.testes; track t.codigo) {
                  <tr [class.sig]="t.significancia !== 'ns'">
                    <td><strong>{{ t.codigo }}</strong>&nbsp;<span class="muted">{{ t.label }}</span></td>
                    <td class="num" [class.neg]="t.r < 0">{{ t.r | number: '1.4-4' }}</td>
                    <td class="num">{{ t.R2 | number: '1.4-4' }}</td>
                    <td class="num">{{ t.t === null ? '—' : (t.t | number: '1.4-4') }}</td>
                    <td class="num">{{ t.gl }}</td>
                    <td class="num">{{ t.p === null ? '—' : (t.p | number: '1.4-4') }}</td>
                    <td>
                      @switch (t.significancia) {
                        @case ('**') { <span class="badge b1">Significativo 1% **</span> }
                        @case ('*') { <span class="badge b5">Significativo 5% *</span> }
                        @default { <span class="badge bns">Não significativo ns</span> }
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>ANOVA da regressão linear simples</h2>
            <p>Modelo k̂x = a + b · Ktotal ajustado por mínimos quadrados entre os talhões</p>
          </div>
          <div class="plot-tabs">
            @for (s of service.anovaResults(); track s.codigo; let i = $index) {
              <button class="plot-tab" [class.active]="i === selectedStageIdx()" (click)="selectedStageIdx.set(i)">
                {{ s.label }}
                @if (s.codigo === service.criticalStage()?.codigo) { ★ }
              </button>
            }
          </div>
        </div>

        @if (anova(); as a) {
          <div class="anova-grid">
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th colspan="2">Estatística de regressão — {{ a.label }}</th></tr></thead>
                <tbody>
                  <tr><td>R múltiplo</td><td class="num">{{ a.rMultiplo | number: '1.4-4' }}</td></tr>
                  <tr><td>R²</td><td class="num">{{ a.R2 | number: '1.4-4' }}</td></tr>
                  <tr><td>R² ajustado</td><td class="num">{{ fmt(a.R2ajustado) }}</td></tr>
                  <tr><td>Erro padrão da estimativa</td><td class="num">{{ fmt(a.erroPadraoEstimativa) }}</td></tr>
                  <tr><td>Observações (n)</td><td class="num">{{ a.n }}</td></tr>
                  <tr><td>Equação ajustada</td><td class="num eq">k̂ = {{ a.a | number: '1.4-4' }} {{ a.b < 0 ? '−' : '+' }} {{ abs(a.b) | number: '1.4-4' }}·K</td></tr>
                </tbody>
              </table>
            </div>

            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr><th>ANOVA</th><th class="num">gl</th><th class="num">SQ</th><th class="num">QM</th><th class="num">F</th><th class="num">valor-p</th></tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Regressão</td><td class="num">{{ a.regressao.gl }}</td>
                    <td class="num">{{ a.regressao.sq | number: '1.4-4' }}</td><td class="num">{{ a.regressao.qm | number: '1.4-4' }}</td>
                    <td class="num"><strong>{{ fmt(a.regressao.F) }}</strong></td>
                    <td class="num"><strong>{{ fmt(a.regressao.p) }}</strong> {{ sig(a.regressao.p) }}</td>
                  </tr>
                  <tr>
                    <td>Resíduo</td><td class="num">{{ a.residuo.gl }}</td>
                    <td class="num">{{ a.residuo.sq | number: '1.4-4' }}</td><td class="num">{{ fmt(a.residuo.qm) }}</td><td></td><td></td>
                  </tr>
                  <tr>
                    <td>Total</td><td class="num">{{ a.total.gl }}</td>
                    <td class="num">{{ a.total.sq | number: '1.4-4' }}</td><td></td><td></td><td></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="table-wrap" style="margin-top: 14px">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Coeficiente</th><th class="num">Valor</th><th class="num">Erro padrão</th><th class="num">Stat t</th>
                  <th class="num">valor-p</th><th class="num">IC 95% inferior</th><th class="num">IC 95% superior</th>
                </tr>
              </thead>
              <tbody>
                @for (co of a.coeficientes; track co.nome) {
                  <tr>
                    <td>{{ co.nome }}</td>
                    <td class="num"><strong>{{ co.valor | number: '1.4-4' }}</strong></td>
                    <td class="num">{{ fmt(co.erroPadrao) }}</td>
                    <td class="num">{{ fmt(co.t) }}</td>
                    <td class="num">{{ fmt(co.p) }}</td>
                    <td class="num">{{ fmt(co.icInf) }}</td>
                    <td class="num">{{ fmt(co.icSup) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <div class="formula-box">
            <strong>Leitura.</strong>
            @if ((a.regressao.p ?? 1) < 0.05) {
              A regressão de k{{ a.codigo }} sobre Ktotal é <strong>significativa</strong> (F = {{ fmt(a.regressao.F) }}, p = {{ fmt(a.regressao.p) }}):
              a mortalidade em {{ a.label }} acompanha a variação da mortalidade total entre os talhões.
            } @else {
              A regressão de k{{ a.codigo }} sobre Ktotal <strong>não é significativa</strong> a 5% (F = {{ fmt(a.regressao.F) }}, p = {{ fmt(a.regressao.p) }}).
            }
            A inclinação <code>b = {{ a.b | number: '1.4-4' }}</code> indica que {{ a.b * 100 | number: '1.1-1' }}% da variação de K é explicada por esta fase
            (critério de Podoler & Rogers). <code>F = QMreg/QMres</code> com (1, n − 2) gl; IC 95% = coeficiente ± t(0,975; n − 2)·EP.
          </div>
        }
      </section>
    } @else {
      <section class="panel empty">Nenhum cenário ativo.</section>
    }
  `,
  styles: [`
    .corr-layout { display: grid; grid-template-columns: minmax(0, auto) minmax(0, 1fr); gap: 16px; align-items: start; }
    @media (max-width: 1100px) { .corr-layout { grid-template-columns: minmax(0, 1fr); } }
    .corr-table { border-collapse: collapse; font-family: var(--mono); font-size: 0.82rem; }
    .corr-table th { background: var(--verde-900); color: #fff; padding: 7px 10px; font-weight: 600; font-family: inherit; }
    .corr-table tbody th { background: var(--verde-800); text-align: left; }
    .corr-table td { padding: 7px 10px; text-align: right; border: 1px solid #fff; min-width: 76px; color: var(--tinta); }
    .corr-table td.vazio { background: #f7f9f8; }
    .corr-table td.diag { font-weight: 700; }
    .legenda { display: flex; gap: 8px; align-items: center; font-size: 0.8rem; padding: 8px 10px; color: var(--tinta-2); flex-wrap: wrap; }
    .sw { display: inline-block; width: 14px; height: 14px; border-radius: 3px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 0.75rem; font-weight: 700; }
    .b1 { background: var(--verde-700); color: #fff; }
    .b5 { background: var(--verde-100); color: var(--verde-800); }
    .bns { background: #eef1ef; color: var(--tinta-3); }
    tr.sig td { background: var(--verde-50) !important; }
    .anova-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: 16px; }
    @media (max-width: 1000px) { .anova-grid { grid-template-columns: minmax(0, 1fr); } }
    .eq { white-space: nowrap; }
    .aviso { background: var(--ambar-50); border: 1px solid #ecd9a4; border-radius: 8px; padding: 10px 14px; margin-bottom: 12px; color: #6b4e05; }
  `],
})
export class CorrelacaoRegressaoComponent {
  readonly service = inject(LifeTableService);
  readonly selectedStageIdx = signal(0);

  readonly anova = computed(() => {
    const list = this.service.anovaResults();
    return list[Math.min(this.selectedStageIdx(), list.length - 1)] ?? null;
  });

  constructor() {
    const crit = this.service.criticalStageAnalysis();
    const ec = this.service.criticalStage();
    const idx = ec ? crit.findIndex((c) => c.codigo === ec.codigo) : 0;
    this.selectedStageIdx.set(Math.max(0, idx));
  }

  cor(r: number, diagonal: boolean): string {
    if (diagonal) return 'var(--verde-100)';
    const a = Math.min(1, Math.abs(r)) * 0.6 + 0.05;
    return r >= 0 ? `rgba(45,122,92,${a})` : `rgba(185,56,47,${a})`;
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
