import { Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LifeTableService } from '../life-table.service';
import { MapaColetaComponent } from './mapa-coleta.component';
import { SelecaoContextService } from '../selecao-context.service';

/**
 * RF006 — Aba 1: Coleta & Amostras. Gestão de fases do ciclo de vida, seletor de talhões e matriz
 * editável de contagens (fases × amostras), com soma Lx por linha e variação para a fase seguinte.
 */
@Component({
  selector: 'app-coleta-dados',
  imports: [FormsModule, DecimalPipe, MapaColetaComponent],
  template: `
    @if (service.cenarioAtivo(); as c) {
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>Coleta & Amostras</h2>
            <p>{{ c.nome }} · {{ c.culturaNome }} × <em>{{ c.pragaCientifico }}</em></p>
          </div>
          <span class="muted small">{{ service.salvando() ? 'Salvando no PostgreSQL…' : 'Alterações salvas automaticamente' }}</span>
        </div>

        <div class="block">
          <div class="block-title">Fases do ciclo de vida (x)</div>
          <div class="stages-chips">
            @for (f of service.stages(); track f.codigo; let last = $last) {
              <span class="chip-stage">
                {{ f.label }}
                @if (service.stages().length > 2) {
                  <button class="x" title="Remover fase" (click)="removerFase(f.codigo, f.label)">✕</button>
                }
              </span>
              @if (!last) { <span class="arrow">→</span> }
            }
            <span class="add-stage">
              <input class="input" placeholder="Nova fase (ex.: Ninfa 5)" [(ngModel)]="novaFaseLabel" />
              <input class="input code" placeholder="Código (N5)" [(ngModel)]="novaFaseCodigo" />
              <button class="btn btn-sm" (click)="adicionarFase()">+ Adicionar fase</button>
            </span>
          </div>
          <div class="muted small">Novas fases entram antes da fase terminal ({{ service.stages().at(-1)?.label }}).</div>
        </div>

        <div class="block">
          <div class="block-title">Talhões</div>
          <div class="plot-tabs">
            @for (p of service.plots(); track p.numero; let i = $index) {
              <button class="plot-tab" [class.active]="i === service.selectedPlotIndex()" (click)="service.selectedPlotIndex.set(i)">
                {{ p.nome }} <span class="cnt">{{ totalTalhao(i) }}</span>
              </button>
            }
            <button class="plot-tab add" (click)="service.addPlot()">+ Novo Talhão</button>
          </div>
        </div>

        @if (plot(); as p) {
          <div class="grid-head">
            <h3>Matriz de contagens — {{ p.nome }}</h3>
            <div class="muted small">
              {{ p.amostras.length }} amostras · {{ totalTalhao(service.selectedPlotIndex()) }} indivíduos ·
              área: {{ areaNome(p.areaExperimentalId) }}
              <button class="btn btn-sm btn-danger" style="margin-left:8px" (click)="removerTalhao()">Remover talhão</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table samples">
              <thead>
                <tr>
                  <th>Fase (x)</th>
                  @for (a of p.amostras; track a.indice) {
                    <th class="num" [title]="a.lat + ', ' + a.lng">A{{ a.indice + 1 }}<div class="gps">{{ a.lat | number: '1.4-4' }}<br />{{ a.lng | number: '1.4-4' }}</div></th>
                  }
                  <th class="num">Soma (Σ)</th>
                  <th class="num">Lx</th>
                  <th class="num">Δ p/ próxima</th>
                </tr>
              </thead>
              <tbody>
                @for (f of service.stages(); track f.codigo; let i = $index) {
                  <tr>
                    <td><strong>{{ f.codigo }}</strong>&nbsp;<span class="muted">{{ f.label }}</span></td>
                    @for (a of p.amostras; track a.indice) {
                      <td class="num">
                        <input type="number" min="0" step="1" [ngModel]="valor(f.codigo, a.indice)" (change)="editar(f.codigo, a.indice, $event)" />
                      </td>
                    }
                    <td class="num">{{ somaFase(f.codigo) }}</td>
                    <td class="num sum-cell">{{ tabela()?.rows?.[i]?.Lx }}</td>
                    <td class="num" [class.neg]="(variacao()[i] ?? 0) < 0">
                      @if (variacao()[i] !== null) { {{ variacao()[i] | number: '1.1-1' }}% } @else { — }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="muted small nota">
            Soma (Σ) = total da fase nas amostras. Lx = população que alcança a fase
            ({{ service.lxBase() === 'acumulada' ? 'convenção da planilha: Σ da fase x e das fases seguintes' : 'RN010 literal: Σ da fase x' }}).
            A base de cálculo pode ser trocada na Aba 2.
          </p>
        }
      </section>

      <app-mapa-coleta />
    } @else {
      <section class="panel empty">Nenhum cenário ativo. Abra um cenário na Central de Cenários.</section>
    }
  `,
  styles: [`
    .small { font-size:.82rem; }
    .block { margin-bottom:16px; }
    .block-title { font-size:.75rem; font-weight:700; letter-spacing:.06em; text-transform:uppercase; color:var(--tinta-3); margin-bottom:8px; }
    .stages-chips { display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-bottom:6px; }
    .chip-stage { display:inline-flex; align-items:center; gap:4px; background:var(--verde-50); border:1px solid var(--verde-100); color:var(--verde-800); border-radius:999px; padding:4px 10px; font-weight:600; font-size:.84rem; }
    .chip-stage .x { border:none; background:none; color:var(--tinta-3); cursor:pointer; padding:0 2px; }
    .chip-stage .x:hover { color:var(--vermelho); }
    .arrow { color:var(--tinta-3); }
    .add-stage { display:inline-flex; gap:6px; margin-left:10px; }
    .add-stage .input { padding:5px 8px; width:170px; } .add-stage .code { width:100px; }
    .plot-tab .cnt { background:rgba(0,0,0,.08); border-radius:999px; padding:0 7px; margin-left:4px; font-size:.75rem; }
    .plot-tab.active .cnt { background:rgba(255,255,255,.25); }
    .plot-tab.add { border-style:dashed; color:var(--verde-700); }
    .grid-head { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:8px; flex-wrap:wrap; }
    .samples th { vertical-align:bottom; }
    .gps { font-weight:400; font-size:.65rem; opacity:.75; font-family:var(--mono); line-height:1.2; margin-top:2px; }
    .nota { margin:8px 0 0; }
  `],
})
export class ColetaDadosComponent {
  readonly service = inject(LifeTableService);
  private readonly selecao = inject(SelecaoContextService);

  novaFaseLabel = '';
  novaFaseCodigo = '';

  readonly plot = computed(() => this.service.plots()[this.service.selectedPlotIndex()] ?? null);
  readonly tabela = computed(() => this.service.plotLifeTables()[this.service.selectedPlotIndex()] ?? null);
  readonly variacao = computed<(number | null)[]>(() => {
    const rows = this.tabela()?.rows ?? [];
    return rows.map((r, i) => (i < rows.length - 1 && r.Lx > 0 ? (100 * (rows[i + 1].Lx - r.Lx)) / r.Lx : null));
  });

  areaNome(id: string | null): string {
    return this.selecao.areaPorId(id)?.nomeCurto ?? '—';
  }

  valor(codigo: string, indice: number): number {
    return this.plot()?.contagens[codigo]?.[indice] ?? 0;
  }

  somaFase(codigo: string): number {
    return (this.plot()?.contagens[codigo] ?? []).reduce((s, v) => s + v, 0);
  }

  totalTalhao(i: number): number {
    const p = this.service.plots()[i];
    return p ? Object.values(p.contagens).reduce((s, arr) => s + arr.reduce((a, b) => a + b, 0), 0) : 0;
  }

  editar(codigo: string, indice: number, ev: Event): void {
    const v = Number((ev.target as HTMLInputElement).value);
    this.service.updateSampleValue(this.service.selectedPlotIndex(), codigo, indice, v);
  }

  adicionarFase(): void {
    const label = this.novaFaseLabel.trim();
    let codigo = this.novaFaseCodigo.trim();
    if (!label) return;
    if (!codigo) {
      const m = label.match(/(\w)\w*\s*(\d+)?/);
      codigo = m ? `${m[1].toUpperCase()}${m[2] ?? ''}` : label.slice(0, 3);
    }
    this.service.addStage(`${label} (${codigo})`.replace(/\((.*)\) \(\1\)$/, '($1)'), codigo);
    this.novaFaseLabel = '';
    this.novaFaseCodigo = '';
  }

  removerFase(codigo: string, label: string): void {
    if (confirm(`Remover a fase ${label}? As contagens dessa fase serão apagadas em todos os talhões.`)) {
      this.service.removeStage(codigo);
    }
  }

  removerTalhao(): void {
    const p = this.plot();
    if (p && confirm(`Remover ${p.nome} e todas as suas amostras e contagens?`)) {
      this.service.removePlot(this.service.selectedPlotIndex());
    }
  }
}
