import { Component, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CulturaInfo, PragaInfo } from '../culturas-pragas.models';
import { LifeTableService } from '../life-table.service';
import { SelecaoContextService } from '../selecao-context.service';

/**
 * RF001–RF003 — Assistente modal em 3 etapas: Cultura → Praga → Identificação e dimensionamento.
 * Os catálogos vêm de GET /api/catalogo/culturas; a confirmação dispara POST /api/cenarios.
 */
@Component({
  selector: 'app-tela-inicial-selecao',
  imports: [FormsModule],
  template: `
    <div class="modal-backdrop" (click)="fechar.emit()">
      <div class="modal" (click)="$event.stopPropagation()">
        <div class="modal-head">
          <div>
            <h2>Nova marcha analítica</h2>
            <div style="opacity:.8;font-size:.85rem;margin-top:2px">Configure o cenário em 3 etapas</div>
          </div>
          <button class="btn btn-sm" (click)="fechar.emit()">Fechar ✕</button>
        </div>

        <div class="stepper-bar">
          @for (s of passos; track s.n) {
            <div class="step" [class.done]="etapa() > s.n" [class.current]="etapa() === s.n">
              <span class="dot">{{ etapa() > s.n ? '✓' : s.n }}</span>{{ s.label }}
            </div>
          }
        </div>

        <div class="modal-body">
          @if (selecao.carregando()) {
            <div class="empty">Carregando catálogo do banco de dados…</div>
          } @else if (selecao.erro()) {
            <div class="empty" style="color:var(--vermelho)">{{ selecao.erro() }}</div>
          }

          <!-- ============ ETAPA 1: CULTURA ============ -->
          @if (etapa() === 1 && !selecao.carregando()) {
            <p class="lead">Selecione a <strong>cultura agrícola hospedeira</strong>
              ({{ selecao.culturas().length }} culturas · {{ selecao.totalPragas() }} pragas catalogadas no PostgreSQL).</p>
            <div class="grid">
              @for (c of selecao.culturas(); track c.id) {
                <button class="cultura-card" (click)="selecionarCultura(c)">
                  <div class="thumb">
                    <img [src]="c.imagem" [alt]="c.nome" (error)="semImagem($event)" />
                    <span class="thumb-fallback">{{ c.nome.charAt(0) }}</span>
                  </div>
                  <div class="card-body">
                    <div class="card-title">{{ c.nome }}</div>
                    <div class="sci">{{ c.nomeCientifico }}</div>
                    <div class="meta">{{ c.familia }} · <strong>{{ c.pragas.length }}</strong> pragas</div>
                    <p>{{ c.descricao }}</p>
                  </div>
                </button>
              }
            </div>
          }

          <!-- ============ ETAPA 2: PRAGA ============ -->
          @if (etapa() === 2 && cultura(); as c) {
            <div class="cultura-selected">
              <div>
                <span class="muted">Cultura selecionada</span>
                <div><strong>{{ c.nome }}</strong>&nbsp;<span class="sci">{{ c.nomeCientifico }}</span> · {{ c.familia }}</div>
              </div>
              <button class="btn btn-sm" (click)="voltarParaCulturas()">← Trocar cultura</button>
            </div>
            <div class="grid">
              @for (p of c.pragas; track p.id; let i = $index) {
                <button class="praga-card" (click)="selecionarPraga(p)">
                  <div class="thumb small">
                    <img [src]="p.imagem" [alt]="p.nomeComum" (error)="semImagem($event)" />
                    <span class="thumb-fallback">{{ p.nomeComum.charAt(0) }}</span>
                  </div>
                  <div class="card-body">
                    <div class="row-between">
                      <div class="card-title">{{ p.nomeComum }}</div>
                      <span class="pill">{{ (p.ordem ?? '').split(':')[0] }}</span>
                    </div>
                    <div class="sci">{{ p.nomeCientifico }}</div>
                    <div class="meta">{{ p.ordem }} · fase crítica típica: {{ p.faseCriticaTipica }}</div>
                    <p>{{ p.descricao }}</p>
                    <div class="stages">
                      @for (f of p.fasesSugeridas; track f.codigo; let last = $last) {
                        <span class="stage-pill">{{ f.label }}</span>@if (!last) {<span class="arrow">→</span>}
                      }
                    </div>
                  </div>
                </button>
              }
            </div>
          }

          <!-- ============ ETAPA 3: IDENTIFICAÇÃO E DIMENSIONAMENTO ============ -->
          @if (etapa() === 3 && cultura() && praga(); as p) {
            <div class="cultura-selected">
              <div>
                <span class="muted">Cultura · Praga-alvo</span>
                <div><strong>{{ cultura()!.nome }}</strong> · <strong>{{ p.nomeComum }}</strong>&nbsp;<span class="sci">{{ p.nomeCientifico }}</span></div>
              </div>
              <button class="btn btn-sm" (click)="etapa.set(2)">← Trocar praga</button>
            </div>

            <div class="form-grid">
              <label class="field">Nome do cenário analítico *
                <input type="text" [(ngModel)]="nome" placeholder="Ex.: Safra 2026/27 — Talhões Fontes do Saber" />
              </label>
              <label class="field">Criado por / Usuário responsável *
                <input type="text" [(ngModel)]="criadoPor" placeholder="Nome do agrônomo" />
              </label>
            </div>

            <div class="form-grid">
              <div class="stepper-box">
                <div class="lbl">Quantidade de talhões (T)</div>
                <div class="stepper">
                  <button class="btn" (click)="talhoes.set(clamp(talhoes() - 1, 2, 50))">−</button>
                  <input type="number" min="2" max="50" [ngModel]="talhoes()" (ngModelChange)="talhoes.set(clamp($event, 2, 50))" />
                  <button class="btn" (click)="talhoes.set(clamp(talhoes() + 1, 2, 50))">+</button>
                </div>
                <div class="chips">
                  @for (v of [5, 7, 10, 12, 15, 20]; track v) {
                    <button class="chip" [class.on]="talhoes() === v" (click)="talhoes.set(v)">{{ v }}</button>
                  }
                </div>
                <div class="muted small">Entre 2 e 50 — mínimo de 2 para a regressão estatística.</div>
              </div>
              <div class="stepper-box">
                <div class="lbl">Amostras por talhão (A)</div>
                <div class="stepper">
                  <button class="btn" (click)="amostras.set(clamp(amostras() - 1, 1, 100))">−</button>
                  <input type="number" min="1" max="100" [ngModel]="amostras()" (ngModelChange)="amostras.set(clamp($event, 1, 100))" />
                  <button class="btn" (click)="amostras.set(clamp(amostras() + 1, 1, 100))">+</button>
                </div>
                <div class="chips">
                  @for (v of [5, 10, 15, 20, 25, 30]; track v) {
                    <button class="chip" [class.on]="amostras() === v" (click)="amostras.set(v)">{{ v }}</button>
                  }
                </div>
                <div class="muted small">Entre 1 e 100 pontos georreferenciados por talhão.</div>
              </div>
            </div>

            <div class="resumo">
              <div><span class="muted">Fases do ciclo (F)</span><strong>{{ p.fasesSugeridas.length }}</strong></div>
              <div><span class="muted">Pontos amostrais (T × A)</span><strong>{{ talhoes() * amostras() }}</strong></div>
              <div><span class="muted">Células de contagem (T × A × F)</span><strong>{{ talhoes() * amostras() * p.fasesSugeridas.length }}</strong></div>
              <div class="acoes">
                <button class="btn btn-primary btn-confirm" [disabled]="!podeConfirmar() || service.salvando()" (click)="confirmarParametrizacao('demo')">
                  Iniciar com dados experimentais
                </button>
                <button class="btn btn-confirm" [disabled]="!podeConfirmar() || service.salvando()" (click)="confirmarParametrizacao('zerado')">
                  Iniciar com planilha zerada
                </button>
              </div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .stepper-bar { display:flex; gap:8px; padding:12px 22px; background:#fff; border-bottom:1px solid var(--linha); flex-wrap:wrap; }
    .step { display:flex; align-items:center; gap:8px; color:var(--tinta-3); font-weight:600; font-size:.88rem; padding-right:14px; }
    .step .dot { width:24px; height:24px; border-radius:50%; display:grid; place-items:center; background:var(--linha); color:var(--tinta-2); font-size:.8rem; }
    .step.current { color:var(--verde-800); } .step.current .dot { background:var(--verde-700); color:#fff; }
    .step.done .dot { background:var(--verde-100); color:var(--verde-800); }
    .lead { margin:0 0 14px; color:var(--tinta-2); }
    .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); gap:14px; }
    .cultura-card, .praga-card { text-align:left; font:inherit; color:inherit; background:#fff; border:1px solid var(--linha); border-radius:12px; padding:0; cursor:pointer; overflow:hidden; transition:transform .12s, box-shadow .12s, border-color .12s; display:flex; flex-direction:column; }
    .cultura-card:hover, .praga-card:hover { transform:translateY(-2px); box-shadow:var(--sombra); border-color:var(--verde-500); }
    .thumb { position:relative; height:130px; background:linear-gradient(135deg,var(--verde-600),var(--verde-900)); overflow:hidden; }
    .thumb.small { height:110px; }
    .thumb img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; z-index:1; }
    .thumb-fallback { position:absolute; inset:0; display:grid; place-items:center; font-size:2.6rem; font-weight:800; color:rgba(255,255,255,.85); }
    .card-body { padding:12px 14px 14px; }
    .card-title { font-weight:700; font-size:1rem; color:var(--verde-900); }
    .meta { font-size:.8rem; color:var(--tinta-2); margin-top:4px; }
    .card-body p { margin:8px 0 0; font-size:.83rem; color:var(--tinta-2); line-height:1.4; }
    .row-between { display:flex; justify-content:space-between; gap:8px; align-items:flex-start; }
    .stages { margin-top:10px; display:flex; flex-wrap:wrap; gap:4px; align-items:center; }
    .arrow { color:var(--tinta-3); font-size:.75rem; }
    .cultura-selected { display:flex; justify-content:space-between; align-items:center; gap:12px; background:#fff; border:1px solid var(--linha); border-left:4px solid var(--verde-600); border-radius:10px; padding:10px 14px; margin-bottom:16px; }
    .form-grid { display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom:16px; }
    @media (max-width:720px){ .form-grid{ grid-template-columns:1fr; } }
    .stepper-box { background:#fff; border:1px solid var(--linha); border-radius:10px; padding:14px; display:flex; flex-direction:column; gap:10px; }
    .lbl { font-weight:700; color:var(--tinta-2); font-size:.88rem; }
    .stepper { display:flex; gap:6px; } .stepper input { width:90px; text-align:center; font:inherit; font-size:1.1rem; font-weight:700; border:1px solid var(--linha); border-radius:8px; }
    .chips { display:flex; gap:6px; flex-wrap:wrap; }
    .chip { border:1px solid var(--linha); background:#fff; border-radius:999px; padding:3px 11px; cursor:pointer; font:inherit; font-size:.82rem; }
    .chip.on { background:var(--verde-700); color:#fff; border-color:var(--verde-700); }
    .small { font-size:.8rem; }
    .resumo { display:flex; gap:22px; align-items:center; flex-wrap:wrap; background:var(--verde-900); color:#fff; border-radius:12px; padding:14px 18px; }
    .resumo div:not(.acoes) { display:flex; flex-direction:column; } .resumo .muted { color:rgba(255,255,255,.7); font-size:.78rem; }
    .resumo strong { font-size:1.3rem; }
    .acoes { margin-left:auto; display:flex; gap:8px; flex-wrap:wrap; }
  `],
})
export class TelaInicialSelecaoComponent {
  readonly selecao = inject(SelecaoContextService);
  readonly service = inject(LifeTableService);
  readonly fechar = output<void>();

  readonly passos = [
    { n: 1, label: 'Cultura agrícola' },
    { n: 2, label: 'Praga-alvo' },
    { n: 3, label: 'Identificação & amostragem' },
  ];
  readonly etapa = signal(1);
  readonly cultura = this.selecao.culturaSelecionada;
  readonly praga = this.selecao.pragaSelecionada;

  nome = '';
  criadoPor = '';
  readonly talhoes = signal(10);
  readonly amostras = signal(10);

  readonly podeConfirmar = computed(() => !!this.praga() && this.talhoes() >= 2 && this.amostras() >= 1);

  constructor() {
    this.selecao.carregarCatalogos();
  }

  clamp(v: number, min: number, max: number): number {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
  }

  semImagem(ev: Event): void {
    (ev.target as HTMLImageElement).style.display = 'none';
  }

  selecionarCultura(c: CulturaInfo): void {
    this.selecao.selecionarCultura(c);
    this.etapa.set(2);
  }

  voltarParaCulturas(): void {
    this.selecao.selecionarCultura(null);
    this.etapa.set(1);
  }

  selecionarPraga(p: PragaInfo): void {
    this.selecao.selecionarPraga(p);
    if (!this.nome) this.nome = `${this.cultura()?.nome} × ${p.nomeComum} — Safra 2026/27`;
    this.etapa.set(3);
  }

  async confirmarParametrizacao(modo: 'demo' | 'zerado'): Promise<void> {
    const c = this.cultura();
    const p = this.praga();
    if (!c || !p) return;
    if (!this.nome.trim() || !this.criadoPor.trim()) {
      this.service.erro.set('Preencha o nome do cenário e o usuário responsável.');
      setTimeout(() => this.service.erro.set(null), 4000);
      return;
    }
    const ok = await this.service.criarCenario({
      nome: this.nome.trim(),
      usuarioNome: this.criadoPor.trim(),
      culturaId: c.id,
      pragaId: p.id,
      numTalhoes: this.talhoes(),
      numAmostrasPorTalhao: this.amostras(),
      modo,
    });
    if (ok) this.fechar.emit();
  }
}
