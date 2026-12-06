import { Component, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { LifeTableService } from '../life-table.service';

/** RF012 — Aba 4: Matriz de kx e Ktotal por talhão com Soma, Média, Desvio Padrão, Erro Padrão e %Ktotal. */
@Component({
  selector: 'app-matriz-k',
  imports: [DecimalPipe],
  template: `
    @if (service.cenarioAtivo(); as c) {
      @let ks = service.kSummaryStats();
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>Matriz de kx & K total por Talhão</h2>
            <p>{{ c.nome }} · {{ ks.rows.length }} talhões × {{ ks.stages.length }} fases imaturas ·
              a célula dourada é a fase de maior mortalidade parcial em cada talhão</p>
          </div>
        </div>

        <div class="table-wrap">
          <table class="data-table kmatrix">
            <thead>
              <tr>
                <th>Talhão</th>
                @for (s of ks.stages; track s.codigo) {
                  <th class="num" [title]="s.label">k {{ s.codigo }}</th>
                }
                <th class="num ktot">K total</th>
              </tr>
            </thead>
            <tbody>
              @for (r of ks.rows; track r.numero) {
                <tr>
                  <td><strong>{{ r.nome }}</strong></td>
                  @for (v of r.k; track $index) {
                    <td class="num" [class.maior]="$index === r.maiorIdx">{{ v | number: '1.4-4' }}</td>
                  }
                  <td class="num ktot"><strong>{{ r.Ktotal | number: '1.4-4' }}</strong></td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr class="summary-row">
                <td>Soma (Σ)</td>
                @for (v of ks.soma; track $index) { <td class="num">{{ v | number: '1.4-4' }}</td> }
              </tr>
              <tr class="summary-row">
                <td>Média (k̄x)</td>
                @for (v of ks.media; track $index) { <td class="num">{{ v | number: '1.4-4' }}</td> }
              </tr>
              <tr class="summary-row">
                <td>Desvio padrão (s)</td>
                @for (v of ks.desvio; track $index) { <td class="num">{{ v | number: '1.4-4' }}</td> }
              </tr>
              <tr class="summary-row">
                <td>Erro padrão (EP = s/√n)</td>
                @for (v of ks.erroPadrao; track $index) { <td class="num">{{ v | number: '1.4-4' }}</td> }
              </tr>
              <tr class="summary-row">
                <td>% de K total</td>
                @for (v of ks.pctK; track $index) { <td class="num">{{ v | number: '1.2-2' }}%</td> }
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="summary-grid">
          <div class="summary-card">
            <div class="k">Menor mortalidade total</div>
            <div class="v">{{ ks.talhaoMenorK?.nome ?? '—' }}</div>
            <div class="s">K = {{ (ks.talhaoMenorK?.Ktotal ?? 0) | number: '1.4-4' }}</div>
          </div>
          <div class="summary-card">
            <div class="k">Maior mortalidade total</div>
            <div class="v">{{ ks.talhaoMaiorK?.nome ?? '—' }}</div>
            <div class="s">K = {{ (ks.talhaoMaiorK?.Ktotal ?? 0) | number: '1.4-4' }}</div>
          </div>
          <div class="summary-card">
            <div class="k">K̄ total (média ± EP)</div>
            <div class="v">{{ ks.media[ks.media.length - 1] | number: '1.4-4' }}</div>
            <div class="s">± {{ ks.erroPadrao[ks.erroPadrao.length - 1] | number: '1.4-4' }} (n = {{ ks.rows.length }})</div>
          </div>
          <div class="summary-card">
            <div class="k">Maior participação em K</div>
            <div class="v">{{ maiorParticipacao().label }}</div>
            <div class="s">{{ maiorParticipacao().pct | number: '1.2-2' }}% de K̄ total</div>
          </div>
        </div>

        <div class="formula-box">
          <strong>Como ler.</strong> Cada linha é um talhão e cada coluna o fator de mortalidade
          <code>kx = log Lx − log Lx+1</code> da fase; <code>K = Σkx</code>. No rodapé, <code>s</code> é o desvio padrão
          amostral (n − 1) entre talhões e <code>EP = s/√n</code>. A linha <code>%K</code> mostra quanto cada fase contribui
          para a mortalidade total média. Esta matriz é a entrada da correlação (Aba 5) e da regressão do estágio crítico (Aba 6).
        </div>
      </section>
    } @else {
      <section class="panel empty">Nenhum cenário ativo.</section>
    }
  `,
  styles: [`
    .kmatrix td.maior { background: #fbf0cf !important; color: #6b4e05; font-weight: 700; box-shadow: inset 0 0 0 1px #e2c15a; }
    .kmatrix .ktot { border-left: 2px solid var(--verde-100); }
    .kmatrix tfoot .summary-row td { font-weight: 600; border-top: 1px solid var(--verde-100); }
    .kmatrix tfoot .summary-row:first-child td { border-top: 2px solid var(--verde-600); }
  `],
})
export class MatrizKComponent {
  readonly service = inject(LifeTableService);

  readonly maiorParticipacao = computed(() => {
    const ks = this.service.kSummaryStats();
    let best = { label: '—', pct: 0 };
    ks.stages.forEach((s, i) => { if (ks.pctK[i] > best.pct) best = { label: s.label, pct: ks.pctK[i] }; });
    return best;
  });
}
