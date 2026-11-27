import { Component, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { LifeTableService } from '../life-table.service';

/** RF010 — Aba 2: Tabela de Vida Ecológica por talhão (Lx, dx, lx, 100qx, 100rx, Sx, kx). */
@Component({
  selector: 'app-tabela-vida',
  imports: [DecimalPipe],
  template: `
    @if (tabela(); as t) {
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>Tabela de Vida por Talhão</h2>
            <p>{{ service.cenarioAtivo()?.nome }} · {{ t.nome }}</p>
          </div>
          <div class="toggles">
            <div class="mode-toggle" title="Convenção de cálculo da mortalidade real (RN015)">
              <span class="lbl">100rx</span>
              <button [class.on]="!service.useSpreadsheet100rx()" (click)="service.setUseSpreadsheet100rx(false)">Padrão ecológico</button>
              <button [class.on]="service.useSpreadsheet100rx()" (click)="service.setUseSpreadsheet100rx(true)">Planilha encadeada</button>
            </div>
            <div class="mode-toggle" title="Como Lx é obtido das contagens">
              <span class="lbl">Lx</span>
              <button [class.on]="service.lxBase() === 'acumulada'" (click)="service.lxBase.set('acumulada')">Acumulado (dados.xlsx)</button>
              <button [class.on]="service.lxBase() === 'soma'" (click)="service.lxBase.set('soma')">Soma da fase (RN010)</button>
            </div>
          </div>
        </div>

        <div class="plot-tabs" style="margin-bottom:14px">
          @for (p of service.plots(); track p.numero; let i = $index) {
            <button class="plot-tab" [class.active]="i === service.selectedPlotIndex()" (click)="service.selectedPlotIndex.set(i)">{{ p.nome }}</button>
          }
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Estágio (x)</th>
                <th class="num">Lx</th>
                <th class="num">dx</th>
                <th class="num">lx</th>
                <th>100qx</th>
                <th class="num">100rx</th>
                <th class="num">Sx</th>
                <th class="num">kx</th>
              </tr>
            </thead>
            <tbody>
              @for (r of t.rows; track r.codigo) {
                <tr>
                  <td><strong>{{ r.codigo }}</strong>&nbsp;<span class="muted">{{ r.label }}</span>
                    @if (t.estagioMaiorK === r.codigo) { <span class="pill pill-red">Maior k</span> }
                  </td>
                  <td class="num">{{ r.Lx | number: '1.0-2' }}</td>
                  <td class="num" [class.neg]="(r.dx ?? 0) < 0">{{ r.dx === null ? '—' : (r.dx | number: '1.0-2') }}</td>
                  <td class="num">{{ r.lx | number: '1.2-2' }}</td>
                  <td>
                    @if (r.qx100 !== null) {
                      <div class="bar-cell">
                        <div class="bar" [style.width.%]="barra(r.qx100)" [class.negbar]="r.qx100 < 0"></div>
                        <span class="num" [class.neg]="r.qx100 < 0">{{ r.qx100 | number: '1.2-2' }}</span>
                      </div>
                    } @else { <span class="muted">—</span> }
                  </td>
                  <td class="num">{{ r.rx100 === null ? '—' : (r.rx100 | number: '1.2-2') }}</td>
                  <td class="num">{{ r.Sx === null ? '—' : (r.Sx | number: '1.4-4') }}</td>
                  <td class="num" [class.neg]="(r.kx ?? 0) < 0"><strong>{{ r.kx === null ? '—' : (r.kx | number: '1.4-4') }}</strong></td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr>
                <td>Totais</td>
                <td class="num">L0 = {{ t.L0 }}</td>
                <td class="num">{{ t.somaDx | number: '1.0-2' }}</td>
                <td></td><td></td>
                <td class="num">{{ somaRx() | number: '1.2-2' }}</td>
                <td></td>
                <td class="num">K = {{ t.Ktotal | number: '1.4-4' }}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="summary-grid">
          <div class="summary-card"><div class="k">Coorte inicial (L0)</div><div class="v">{{ t.L0 }}</div><div class="s">{{ t.rows[0]?.label }}</div></div>
          <div class="summary-card"><div class="k">Sobreviventes adultos</div><div class="v">{{ t.adultos }}</div><div class="s">{{ t.L0 > 0 ? (100 * t.adultos / t.L0 | number: '1.1-1') + '% da coorte' : '—' }}</div></div>
          <div class="summary-card"><div class="k">Σ dx (mortos)</div><div class="v">{{ t.somaDx | number: '1.0-2' }}</div><div class="s">indivíduos nas fases imaturas</div></div>
          <div class="summary-card"><div class="k">K total</div><div class="v">{{ t.Ktotal | number: '1.4-4' }}</div><div class="s">Σ kx = log L0 − log Lfinal</div></div>
        </div>

        <div class="formula-box">
          <strong>Memorial de fórmulas</strong><br />
          <code>dx = Lx − Lx+1</code> · <code>lx = 100·Lx/L0</code> · <code>100qx = 100·dx/Lx</code> ·
          <code>Sx = Lx+1/Lx</code> · <code>kx = log10(Lx) − log10(Lx+1)</code> · <code>K = Σkx</code><br />
          100rx — padrão ecológico: <code>100·dx/L0</code>; planilha encadeada: <code>100·d0/L0</code> na 1ª fase e
          <code>100·dx/Lx−1</code> nas seguintes. Quando Lx ≤ 0 ou Lx+1 ≤ 0, kx = 0 (RN016).<br />
          Lx — <em>acumulado</em>: Σ das contagens da fase x e das seguintes (convenção da planilha dados.xlsx);
          <em>soma da fase</em>: Σ das contagens só da fase x (leitura literal do RN010).
        </div>
      </section>
    } @else {
      <section class="panel empty">Nenhum cenário ativo.</section>
    }
  `,
  styles: [`
    .toggles { display:flex; gap:10px; flex-wrap:wrap; }
    .mode-toggle { display:inline-flex; align-items:center; border:1px solid var(--linha); border-radius:8px; overflow:hidden; background:#fff; }
    .mode-toggle .lbl { padding:6px 10px; font-weight:700; font-size:.8rem; color:var(--tinta-3); border-right:1px solid var(--linha); font-family:var(--mono); }
    .mode-toggle button { border:none; background:none; padding:6px 11px; cursor:pointer; font:inherit; font-size:.84rem; color:var(--tinta-2); }
    .mode-toggle button.on { background:var(--verde-700); color:#fff; }
    .bar-cell { display:flex; align-items:center; gap:8px; min-width:150px; }
    .bar { height:8px; border-radius:4px; background:linear-gradient(90deg,var(--terra),var(--vermelho)); max-width:90px; }
    .bar.negbar { background:var(--tinta-3); }
  `],
})
export class TabelaVidaComponent {
  readonly service = inject(LifeTableService);
  readonly tabela = computed(() => this.service.plotLifeTables()[this.service.selectedPlotIndex()] ?? null);
  readonly somaRx = computed(() => (this.tabela()?.rows ?? []).reduce((s, r) => s + (r.rx100 ?? 0), 0));

  barra(q: number): number {
    return Math.min(100, Math.abs(q));
  }
}
