import { Component, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { LifeTableService } from '../life-table.service';

/** RF011 — Aba 3: Tabela de Vida Média dos talhões e Mortalidade Indispensável (MIx, %MIx). */
@Component({
  selector: 'app-tabela-media',
  imports: [DecimalPipe],
  template: `
    @if (service.cenarioAtivo(); as c) {
      @let m = service.meanLifeTable();
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>Tabela de Vida Média & Mortalidade Indispensável</h2>
            <p>{{ c.nome }} · médias sobre n = {{ m.nTalhoes }} talhões ·
              Lx {{ service.lxBase() === 'acumulada' ? 'acumulado (dados.xlsx)' : 'soma da fase (RN010)' }} ·
              100rx {{ service.useSpreadsheet100rx() ? 'planilha encadeada' : 'padrão ecológico' }}</p>
          </div>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Estágio (x)</th>
                <th class="num">L̄x</th>
                <th class="num">d̄x</th>
                <th class="num">l̄x</th>
                <th class="num">100q̄x</th>
                <th class="num">100r̄x</th>
                <th class="num">S̄x</th>
                <th class="num">k̄x</th>
                <th class="num">MIx</th>
                <th class="num">%MIx</th>
              </tr>
            </thead>
            <tbody>
              @for (r of m.rows; track r.codigo) {
                <tr [class.destaque]="r.codigo === m.estagioMaiorMIx">
                  <td><strong>{{ r.codigo }}</strong>&nbsp;<span class="muted">{{ r.label }}</span>
                    @if (r.codigo === m.estagioMaiorK) { <span class="pill pill-red">Maior k̄</span> }
                    @if (r.codigo === m.estagioMaiorMIx) { <span class="pill pill-ouro">Maior MI</span> }
                  </td>
                  <td class="num">{{ r.Lx | number: '1.2-2' }}</td>
                  <td class="num" [class.neg]="(r.dx ?? 0) < 0">{{ r.dx === null ? '—' : (r.dx | number: '1.2-2') }}</td>
                  <td class="num">{{ r.lx | number: '1.2-2' }}</td>
                  <td class="num" [class.neg]="(r.qx100 ?? 0) < 0">{{ r.qx100 === null ? '—' : (r.qx100 | number: '1.2-2') }}</td>
                  <td class="num">{{ r.rx100 === null ? '—' : (r.rx100 | number: '1.2-2') }}</td>
                  <td class="num">{{ r.Sx === null ? '—' : (r.Sx | number: '1.4-4') }}</td>
                  <td class="num" [class.neg]="(r.kx ?? 0) < 0"><strong>{{ r.kx === null ? '—' : (r.kx | number: '1.4-4') }}</strong></td>
                  <td class="num" [class.neg]="(r.MIx ?? 0) < 0">{{ r.MIx === null ? '—' : (r.MIx | number: '1.4-4') }}</td>
                  <td class="num" [class.neg]="(r.MIxPct ?? 0) < 0">{{ r.MIxPct === null ? '—' : (r.MIxPct | number: '1.2-2') }}</td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr>
                <td>Σ</td>
                <td class="num">L̄0 = {{ m.L0 | number: '1.2-2' }}</td>
                <td class="num">{{ somaDx() | number: '1.2-2' }}</td>
                <td></td><td></td>
                <td class="num">{{ somaRx() | number: '1.2-2' }}</td>
                <td></td>
                <td class="num">K̄ = {{ m.Ktotal | number: '1.4-4' }}</td>
                <td class="num">{{ m.somaMIx | number: '1.4-4' }}</td>
                <td class="num">{{ m.L0 > 0 ? (100 * m.somaMIx / m.L0 | number: '1.2-2') : '—' }}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="summary-grid">
          <div class="summary-card">
            <div class="k">Estágio com maior k̄x</div>
            <div class="v">{{ rotulo(m.estagioMaiorK) }}</div>
            <div class="s">k̄ = {{ valorK(m.estagioMaiorK) | number: '1.4-4' }}</div>
          </div>
          <div class="summary-card">
            <div class="k">Maior mortalidade indispensável</div>
            <div class="v">{{ rotulo(m.estagioMaiorMIx) }}</div>
            <div class="s">MIx = {{ valorMI(m.estagioMaiorMIx) | number: '1.2-2' }} indivíduos</div>
          </div>
          <div class="summary-card">
            <div class="k">Sobrevivência até adulto</div>
            <div class="v">{{ m.sobrevivenciaGlobalPct | number: '1.1-1' }}%</div>
            <div class="s">L̄final / L̄0 = {{ m.Lfinal | number: '1.2-2' }} / {{ m.L0 | number: '1.2-2' }}</div>
          </div>
          <div class="summary-card">
            <div class="k">K̄ total</div>
            <div class="v">{{ m.Ktotal | number: '1.4-4' }}</div>
            <div class="s">mortalidade logarítmica da geração</div>
          </div>
        </div>

        <div class="formula-box">
          <strong>Nota metodológica — Mortalidade Indispensável.</strong>
          As médias <code>L̄x</code> e <code>d̄x</code> são calculadas sobre todos os talhões do cenário; os demais
          indicadores são derivados dessas médias (<code>100q̄x = 100·d̄x/L̄x</code>, <code>k̄x = log L̄x − log L̄x+1</code>…).
          <code>MIx = L̄final · 100q̄x / (100 − 100q̄x)</code> estima quantos indivíduos a mais chegariam à fase adulta
          se a mortalidade do estágio x fosse eliminada, sem compensação nas fases seguintes;
          <code>%MIx = 100 · MIx / L̄0</code>. O estágio com maior MIx é o de maior impacto líquido na regulação da praga.
        </div>
      </section>
    } @else {
      <section class="panel empty">Nenhum cenário ativo.</section>
    }
  `,
  styles: [`.destaque td { background: var(--ambar-50) !important; }`],
})
export class TabelaMediaComponent {
  readonly service = inject(LifeTableService);
  readonly somaDx = computed(() => this.service.meanLifeTable().rows.reduce((s, r) => s + (r.dx ?? 0), 0));
  readonly somaRx = computed(() => this.service.meanLifeTable().rows.reduce((s, r) => s + (r.rx100 ?? 0), 0));

  private linha(codigo: string | null) {
    return this.service.meanLifeTable().rows.find((r) => r.codigo === codigo);
  }
  rotulo(codigo: string | null): string {
    return this.linha(codigo)?.label ?? '—';
  }
  valorK(codigo: string | null): number {
    return this.linha(codigo)?.kx ?? 0;
  }
  valorMI(codigo: string | null): number {
    return this.linha(codigo)?.MIx ?? 0;
  }
}
