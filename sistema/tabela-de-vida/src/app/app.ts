import { Component, inject, signal } from '@angular/core';
import { AbaId, LifeTableService } from './life-table.service';
import { SelecaoContextService } from './selecao-context.service';
import { TelaInicialSelecaoComponent } from './components/tela-inicial-selecao.component';
import { CenariosAnaliticosComponent } from './components/cenarios-analiticos.component';
import { ColetaDadosComponent } from './components/coleta-dados.component';
import { ImportarModalComponent } from './components/importar-modal.component';
import { TabelaVidaComponent } from './components/tabela-vida.component';
import { TabelaMediaComponent } from './components/tabela-media.component';

/** Shell da SPA: cabeçalho com o cenário ativo, abas analíticas e modais. */
@Component({
  selector: 'app-root',
  imports: [
    TelaInicialSelecaoComponent,
    CenariosAnaliticosComponent,
    ColetaDadosComponent,
    ImportarModalComponent,
    TabelaVidaComponent,
    TabelaMediaComponent,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly service = inject(LifeTableService);
  readonly selecao = inject(SelecaoContextService);

  readonly mostrarAssistente = signal(false);
  readonly mostrarImportar = signal(false);

  readonly abas: { id: AbaId; label: string }[] = [
    { id: 0, label: '0. Central de Cenários' },
    { id: 1, label: '1. Coleta & Amostras' },
    { id: 2, label: '2. Tabela de Vida por Talhão' },
    { id: 3, label: '3. Tabela Média & MI' },
  ];
  readonly abasFuturas = ['4. Matriz de k', '5. Correlação & ANOVA', '6. Gráficos do Estágio Crítico', '7. Ranking de Criticidade'];

  constructor() {
    this.selecao.carregarCatalogos();
    this.service.carregarCenariosDoBackend();
  }

  abrirAssistente(): void {
    this.selecao.selecionarCultura(null);
    this.mostrarAssistente.set(true);
  }
}
