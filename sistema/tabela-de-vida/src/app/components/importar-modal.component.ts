import { Component, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ImportMode } from '../life-table.models';
import { LifeTableService } from '../life-table.service';

/**
 * RF009 — Modal de importação de matrizes de contagem coladas do Excel / LibreOffice / Google Sheets
 * (TAB, ponto-e-vírgula ou espaços). Após importar, sincroniza via PUT /api/cenarios/:id/coleta.
 */
@Component({
  selector: 'app-importar-modal',
  imports: [FormsModule],
  template: `
    <div class="modal-backdrop" (click)="fechar.emit()">
      <div class="modal" style="width:min(820px,100%)" (click)="$event.stopPropagation()">
        <div class="modal-head">
          <h2>Importar planilha / TSV</h2>
          <button class="btn btn-sm" (click)="fechar.emit()">Fechar ✕</button>
        </div>
        <div class="modal-body">
          <div class="instrucoes">
            <strong>Formato:</strong> uma linha por fase, na ordem do cenário
            (<span class="mono">{{ codigos() }}</span>), e uma coluna por amostra. A primeira coluna pode
            trazer o nome da fase; cabeçalhos são ignorados. Separe talhões com uma linha
            <span class="mono"># Talhão N</span> ou com uma linha em branco.
          </div>

          <div class="modos">
            <label><input type="radio" name="modo" value="replace" [(ngModel)]="modo" /> Substituir todos os talhões</label>
            <label><input type="radio" name="modo" value="append" [(ngModel)]="modo" /> Adicionar como novos talhões</label>
            <label><input type="radio" name="modo" value="single" [(ngModel)]="modo" /> Importar em um talhão específico</label>
            @if (modo === 'single') {
              <select class="input" [(ngModel)]="talhaoAlvo">
                @for (p of service.plots(); track p.numero; let i = $index) { <option [ngValue]="i">{{ p.nome }}</option> }
              </select>
            }
          </div>

          <textarea class="input import-textarea" rows="14" [(ngModel)]="texto"
            placeholder="Cole aqui as células copiadas da planilha…"></textarea>

          @if (mensagem(); as m) {
            <div class="msg" [class.erro]="!m.ok">{{ m.msg }}</div>
          }

          <div class="acoes">
            <button class="btn" (click)="preencherExemplo()">Preencher exemplo de teste</button>
            <button class="btn btn-ghost" (click)="texto = ''">Limpar</button>
            <button class="btn btn-primary" style="margin-left:auto" [disabled]="!texto.trim() || service.salvando()" (click)="importar()">
              Processar e importar
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .instrucoes { background:#fff; border:1px solid var(--linha); border-left:4px solid var(--verde-600); border-radius:8px; padding:10px 14px; font-size:.88rem; color:var(--tinta-2); }
    .modos { display:flex; gap:16px; flex-wrap:wrap; align-items:center; margin:14px 0; font-size:.9rem; }
    .modos label { display:flex; gap:6px; align-items:center; cursor:pointer; }
    .import-textarea { width:100%; font-family:var(--mono); font-size:.82rem; resize:vertical; }
    .msg { margin-top:10px; padding:8px 12px; border-radius:8px; background:var(--verde-100); color:var(--verde-900); }
    .msg.erro { background:var(--vermelho-50); color:var(--vermelho); }
    .acoes { display:flex; gap:8px; margin-top:14px; }
  `],
})
export class ImportarModalComponent {
  readonly service = inject(LifeTableService);
  readonly fechar = output<void>();

  modo: ImportMode = 'replace';
  talhaoAlvo = this.service.selectedPlotIndex();
  texto = '';
  readonly mensagem = signal<{ ok: boolean; msg: string } | null>(null);
  readonly codigos = computed(() => this.service.stages().map((s) => s.codigo).join(', '));

  /** Gera um exemplo coerente com as fases do cenário ativo (2 talhões × amostras atuais). */
  preencherExemplo(): void {
    const fases = this.service.stages();
    const nAm = this.service.plots()[0]?.amostras.length ?? 10;
    const bloco = (semente: number) =>
      fases
        .map((f, i) => {
          const base = Math.max(0, Math.round((fases.length - i) * 1.6));
          const vals = Array.from({ length: nAm }, (_, j) => Math.max(0, base + ((j * 7 + semente * 3 + i * 5) % 5) - 2));
          return [f.codigo, ...vals].join('\t');
        })
        .join('\n');
    const cab = ['Fase', ...Array.from({ length: nAm }, (_, j) => `A${j + 1}`)].join('\t');
    this.texto = `# Talhão 1\n${cab}\n${bloco(1)}\n\n# Talhão 2\n${cab}\n${bloco(2)}`;
    this.mensagem.set(null);
  }

  async importar(): Promise<void> {
    const r = await this.service.importFromTSV(this.texto, this.modo, this.talhaoAlvo);
    this.mensagem.set(r);
    if (r.ok) setTimeout(() => this.fechar.emit(), 900);
  }
}
