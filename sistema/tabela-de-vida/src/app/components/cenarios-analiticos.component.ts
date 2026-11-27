import { Component, computed, inject, output, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CenarioAnalitico } from '../life-table.models';
import { LifeTableService } from '../life-table.service';

interface EdicaoForm {
  nome: string;
  usuarioNome: string;
  criadoEm: string;
  observacoes: string;
}

/**
 * RF004–RF005 — Aba 0: Central de Cenários.
 * Cada cenário ocupa uma única linha quando recolhido; ao expandir mostra metadados, prévia de Lx,
 * diagnóstico do estágio crítico (Podoler & Rogers) e ações (editar, duplicar, excluir, abrir coleta).
 */
@Component({
  selector: 'app-cenarios-analiticos',
  imports: [FormsModule, DecimalPipe],
  template: `
    <section class="panel">
      <div class="panel-head">
        <div>
          <h2>Central de Cenários</h2>
          <p>Marchas analíticas cadastradas no PostgreSQL · {{ service.cenarios().length }} cenário(s)</p>
        </div>
        <div class="toolbar">
          <input class="input search" type="search" [ngModel]="busca()" (ngModelChange)="busca.set($event)" placeholder="Buscar por nome, agrônomo, cultura, praga ou observações…" />
          <button class="btn" (click)="expandirTodos()">Expandir todos</button>
          <button class="btn" (click)="expandidos.set([])">Recolher todos</button>
          <button class="btn btn-primary" (click)="novoCenario.emit()">+ Novo Cenário Analítico</button>
        </div>
      </div>

      @if (service.carregando()) {
        <div class="empty">Carregando cenários…</div>
      } @else if (!cenariosFiltrados().length) {
        <div class="empty">Nenhum cenário encontrado{{ busca() ? ' para "' + busca() + '"' : '' }}.</div>
      }

      <div class="accordion">
        @for (c of cenariosFiltrados(); track c.id) {
          <div class="accordion-item" [class.open]="isExpanded(c.id)" [class.is-ativo]="c.ativo">
            <div class="accordion-summary" (click)="toggle(c.id)">
              <span class="chev">{{ isExpanded(c.id) ? '▾' : '▸' }}</span>
              @if (c.ativo) { <span class="pill pill-ativo">ATIVO</span> }
              <span class="nome" [title]="c.nome">{{ c.nome }}</span>
              <span class="cell"><span class="muted">por</span> {{ c.usuarioNome }}</span>
              <span class="cell">{{ c.culturaNome }}</span>
              <span class="cell">{{ c.pragaNome }}</span>
              <span class="cell"><strong>{{ c.talhoes.length }}</strong> talhões</span>
              <span class="cell"><strong>{{ c.numAmostrasPorTalhao }}</strong> amostras/talhão</span>
              <span class="cell muted mono">{{ c.criadoEm }}</span>
              <button class="btn btn-sm btn-open-coleta" (click)="$event.stopPropagation(); service.abrirColeta(c.id)">Abrir Coleta →</button>
            </div>

            @if (isExpanded(c.id)) {
              <div class="accordion-body">
                @if (editando() === c.id) {
                  <div class="edit-form-box">
                    <label class="field">Nome do cenário <input [(ngModel)]="form.nome" /></label>
                    <label class="field">Criado por <input [(ngModel)]="form.usuarioNome" /></label>
                    <label class="field">Data/hora de criação <input [(ngModel)]="form.criadoEm" placeholder="AAAA-MM-DD HH:MM" /></label>
                    <label class="field wide">Observações técnicas <textarea rows="2" [(ngModel)]="form.observacoes"></textarea></label>
                    <div class="wide row-end">
                      <button class="btn" (click)="editando.set(null)">Cancelar</button>
                      <button class="btn btn-primary" (click)="salvarEdicao(c)">Salvar alterações</button>
                    </div>
                  </div>
                } @else {
                  <div class="meta-grid">
                    <div class="meta-card"><span class="k">Cultura</span><span>{{ c.culturaNome }} <em>({{ c.culturaCientifico }})</em></span></div>
                    <div class="meta-card"><span class="k">Praga-alvo</span><span>{{ c.pragaNome }} <em>({{ c.pragaCientifico }})</em></span><span class="muted">{{ c.pragaOrdem }}</span></div>
                    <div class="meta-card"><span class="k">Responsável</span><span>{{ c.usuarioNome }}</span><span class="muted">criado em {{ c.criadoEm }} · atualizado {{ c.atualizadoEm }}</span></div>
                    <div class="meta-card"><span class="k">Delineamento</span><span>{{ c.talhoes.length }} talhões × {{ c.numAmostrasPorTalhao }} amostras · {{ c.fases.length }} fases</span><span class="muted">{{ codigosFases(c) }}</span></div>
                  </div>
                  @if (c.observacoes) { <p class="obs">{{ c.observacoes }}</p> }
                }

                @let an = service.analisar(c);
                <div class="preview">
                  <div class="preview-head">
                    <h3>Prévia de Lx por talhão e fase</h3>
                    @if (an.estagioCritico; as ec) {
                      <span class="pill pill-ouro">Estágio crítico (Podoler & Rogers): {{ ec.label }} · b = {{ ec.bi | number: '1.4-4' }}</span>
                    }
                  </div>
                  <div class="table-wrap">
                    <table class="data-table">
                      <thead>
                        <tr>
                          <th>Talhão</th>
                          @for (f of c.fases; track f.codigo) { <th class="num">{{ f.codigo }}</th> }
                          <th class="num">K total</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (p of an.plots; track p.numero) {
                          <tr>
                            <td>{{ p.nome }}</td>
                            @for (r of p.rows; track r.codigo) { <td class="num">{{ r.Lx }}</td> }
                            <td class="num">{{ p.Ktotal | number: '1.4-4' }}</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>

                <div class="accordion-actions">
                  <button class="btn" (click)="iniciarEdicao(c)">✎ Editar dados do cenário</button>
                  <button class="btn" (click)="service.duplicarCenario(c.id)">⧉ Duplicar cenário</button>
                  <button class="btn btn-danger" (click)="remover(c)">🗑 Excluir</button>
                  <button class="btn btn-primary" style="margin-left:auto" (click)="service.abrirColeta(c.id)">Abrir coleta deste cenário →</button>
                </div>
              </div>
            }
          </div>
        }
      </div>
    </section>
  `,
  styles: [`
    .toolbar { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
    .search { min-width:320px; }
    .accordion { display:flex; flex-direction:column; gap:6px; }
    .accordion-item { border:1px solid var(--linha); border-radius:10px; background:#fff; overflow:hidden; }
    .accordion-item.is-ativo { border-color:var(--verde-500); box-shadow:inset 3px 0 0 var(--verde-600); }
    .accordion-summary { display:flex; align-items:center; gap:14px; padding:9px 12px; cursor:pointer; white-space:nowrap; overflow:hidden; }
    .accordion-summary:hover { background:var(--verde-50); }
    .chev { color:var(--tinta-3); width:12px; }
    .nome { font-weight:700; color:var(--verde-900); overflow:hidden; text-overflow:ellipsis; flex:1 1 auto; min-width:120px; }
    .cell { font-size:.86rem; color:var(--tinta-2); flex:0 0 auto; }
    .accordion-body { border-top:1px solid var(--linha); padding:16px; background:#fcfdfc; }
    .meta-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:10px; }
    .meta-card { display:flex; flex-direction:column; gap:3px; border:1px solid var(--linha); border-radius:8px; padding:10px 12px; background:#fff; font-size:.88rem; }
    .meta-card .k { font-size:.72rem; font-weight:700; text-transform:uppercase; letter-spacing:.05em; color:var(--tinta-3); }
    .meta-card .muted { font-size:.8rem; }
    .obs { margin:12px 0 0; color:var(--tinta-2); font-size:.88rem; background:#fff; border-left:3px solid var(--terra); padding:8px 12px; border-radius:4px; }
    .preview { margin-top:16px; }
    .preview-head { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:8px; flex-wrap:wrap; }
    .preview .table-wrap { max-height:280px; overflow:auto; }
    .accordion-actions { display:flex; gap:8px; margin-top:16px; flex-wrap:wrap; }
    .edit-form-box { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; background:#fff; border:1px solid var(--verde-500); border-radius:10px; padding:14px; }
    .edit-form-box .wide { grid-column:1 / -1; }
    .row-end { display:flex; justify-content:flex-end; gap:8px; }
    @media (max-width:900px){ .edit-form-box{ grid-template-columns:1fr; } .search{ min-width:200px; } }
  `],
})
export class CenariosAnaliticosComponent {
  readonly service = inject(LifeTableService);
  readonly novoCenario = output<void>();

  readonly busca = signal('');
  readonly expandidos = signal<string[]>([]);
  readonly editando = signal<string | null>(null);
  form: EdicaoForm = { nome: '', usuarioNome: '', criadoEm: '', observacoes: '' };

  readonly cenariosFiltrados = computed(() => this.filtrar());

  private filtrar(): CenarioAnalitico[] {
    const q = this.busca().trim().toLowerCase();
    const lista = this.service.cenarios();
    if (!q) return lista;
    return lista.filter((c) =>
      [c.nome, c.usuarioNome, c.culturaNome, c.pragaNome, c.pragaCientifico, c.observacoes ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }

  codigosFases(c: CenarioAnalitico): string {
    return c.fases.map((f) => f.codigo).join(' → ');
  }

  isExpanded(id: string): boolean {
    return this.expandidos().includes(id);
  }

  toggle(id: string): void {
    this.expandidos.update((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  }

  expandirTodos(): void {
    this.expandidos.set(this.filtrar().map((c) => c.id));
  }

  iniciarEdicao(c: CenarioAnalitico): void {
    this.form = { nome: c.nome, usuarioNome: c.usuarioNome, criadoEm: c.criadoEm, observacoes: c.observacoes ?? '' };
    this.editando.set(c.id);
  }

  async salvarEdicao(c: CenarioAnalitico): Promise<void> {
    const ok = await this.service.atualizarMetadadosCenario(c.id, {
      nome: this.form.nome.trim(),
      usuarioNome: this.form.usuarioNome.trim(),
      criadoEm: this.form.criadoEm.trim(),
      observacoes: this.form.observacoes.trim() || null,
    });
    if (ok) this.editando.set(null);
  }

  async remover(c: CenarioAnalitico): Promise<void> {
    if (this.service.cenarios().length <= 1) {
      this.service.erro.set('Não é possível excluir o único cenário cadastrado.');
      setTimeout(() => this.service.erro.set(null), 4000);
      return;
    }
    if (!confirm(`Excluir o cenário "${c.nome}"? Talhões, amostras e contagens serão removidos do banco.`)) return;
    await this.service.excluirCenario(c.id);
  }
}
