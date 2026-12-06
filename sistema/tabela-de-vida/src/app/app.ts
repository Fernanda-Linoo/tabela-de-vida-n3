import { Component, inject, signal } from '@angular/core';
import { AbaId, LifeTableService } from './life-table.service';
import { SelecaoContextService } from './selecao-context.service';
import { TelaInicialSelecaoComponent } from './components/tela-inicial-selecao.component';
import { CenariosAnaliticosComponent } from './components/cenarios-analiticos.component';
import { ColetaDadosComponent } from './components/coleta-dados.component';
import { ImportarModalComponent } from './components/importar-modal.component';
import { TabelaVidaComponent } from './components/tabela-vida.component';
import { TabelaMediaComponent } from './components/tabela-media.component';
import { MatrizKComponent } from './components/matriz-k.component';
import { CorrelacaoRegressaoComponent } from './components/correlacao-regressao.component';
import { GraficosEstagioCriticoComponent } from './components/graficos-estagio-critico.component';
import { RankingCriticidadeComponent } from './components/ranking-criticidade.component';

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
    MatrizKComponent,
    CorrelacaoRegressaoComponent,
    GraficosEstagioCriticoComponent,
    RankingCriticidadeComponent,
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
    { id: 4, label: '4. Matriz de k' },
    { id: 5, label: '5. Correlação & ANOVA' },
    { id: 6, label: '6. Gráficos do Estágio Crítico' },
    { id: 7, label: '7. Ranking de Criticidade' },
  ];

  constructor() {
    this.selecao.carregarCatalogos();
    this.service.carregarCenariosDoBackend();
  }

  abrirAssistente(): void {
    this.selecao.selecionarCultura(null);
    this.mostrarAssistente.set(true);
  }
}
