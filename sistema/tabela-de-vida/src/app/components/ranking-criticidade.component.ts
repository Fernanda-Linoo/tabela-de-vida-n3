import { Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { LifeTableService } from '../life-table.service';
import { RankingCriterion, lifeTableMath } from '../life-table.math';

interface CriterioInfo {
  id: RankingCriterion;
  titulo: string;
  sub: string;
  medida: string;
}

/**
 * Aba 7 — RF017: pódio dos 3 estágios mais críticos e tabela hierárquica completa.
 *          RF018: alternância reativa entre 4 critérios (Podoler & Rogers + Varley & Gradwell, MIx, 1/Sx, R²/F).
 */
@Component({
  selector: 'app-ranking-criticidade',
  imports: [DecimalPipe],
  template: `
    @if (service.cenarioAtivo(); as c) {
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>Ranking de criticidade dos estágios</h2>
            <p>{{ c.pragaNome }} (<em>{{ c.pragaCientifico }}</em>) em {{ c.culturaNome }} · escolha o critério de classificação</p>
          </div>
        </div>

        <div class="criteria">
          @for (cr of criterios; track cr.id) {
            <button class="criterion-card" [class.active]="cr.id === selectedCriterion()" (click)="selectCriterion(cr.id)">
              <strong>{{ cr.titulo }}</strong>
              <span>{{ cr.sub }}</span>
            </button>
          }
        </div>

        <div class="podium-grid">
          @for (p of podio(); track p.codigo) {
            <div class="podium-card" [class]="'pos' + p.posicao">
              <div class="pc-pos">{{ p.posicao }}º</div>
              <div class="pc-nome">{{ p.label }}</div>
              <div class="pc-val">{{ criterioAtual().medida }} = {{ valorFmt(p.valorCriterio) }}</div>
              <div class="pc-bar"><div [style.width.%]="p.score"></div></div>
              <div class="pc-score">índice relativo {{ p.score | number: '1.0-0' }}%</div>
              <p class="pc-just">{{ p.justificativa }}</p>
            </div>
          }
        </div>

        <div class="recommendation-box">
          <strong>Recomendação de MIP.</strong> {{ recomendacao() }}
        </div>
      </section>

      <section class="panel">
        <h2>Classificação hierárquica completa</h2>
        <div class="table-wrap" style="margin-top: 12px">
          <table class="data-table">
            <thead>
              <tr>
                <th>Posição</th><th>Fase</th><th>Score</th><th class="num">bi</th><th class="num">r</th>
                <th class="num">R²</th><th class="num">F</th><th class="num">MIx</th><th class="num">100qx</th><th class="num">1/Sx</th><th>Justificativa</th>
              </tr>
            </thead>
            <tbody>
              @for (r of rankedStages(); track r.codigo) {
                <tr [class.top]="r.posicao === 1">
                  <td><span class="pos-badge" [class]="'pb' + (r.posicao <= 3 ? r.posicao : 'n')">{{ r.posicao }}º</span></td>
                  <td><strong>{{ r.codigo }}</strong>&nbsp;<span class="muted">{{ r.label }}</span></td>
                  <td>
                    <div class="score-cell">
                      <div class="mini-bar"><div [style.width.%]="r.score"></div></div>
                      <span class="num">{{ r.score | number: '1.0-0' }}%</span>
                    </div>
                  </td>
                  <td class="num" [class.hl]="selectedCriterion() === 'podoler'">{{ r.bi | number: '1.4-4' }}</td>
                  <td class="num" [class.neg]="r.r < 0">{{ r.r | number: '1.4-4' }}</td>
                  <td class="num" [class.hl]="selectedCriterion() === 'r2'">{{ r.R2 | number: '1.4-4' }}</td>
                  <td class="num">{{ r.F === null ? '—' : (r.F | number: '1.3-3') }}</td>
                  <td class="num" [class.hl]="selectedCriterion() === 'mi'">{{ r.MIx | number: '1.2-2' }}</td>
                  <td class="num">{{ r.qx100 | number: '1.2-2' }}</td>
                  <td class="num" [class.hl]="selectedCriterion() === 'potencial'">{{ r.potencial === null ? '∞' : (r.potencial | number: '1.2-2') }}</td>
                  <td class="just">{{ r.justificativa }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="formula-box">
          <strong>Critérios.</strong>
          <code>Podoler & Rogers</code>: maior inclinação bi de kx sobre Ktotal (desempate por |r|, Varley & Gradwell).
          <code>MIx</code>: indivíduos a mais que chegariam a adulto sem a mortalidade da fase (Tabela Média).
          <code>1/Sx</code>: quantas vezes a população adulta cresceria se a mortalidade da fase fosse zerada.
          <code>R² / F</code>: quanto da variação de Ktotal a regressão da fase explica (ANOVA da Aba 5).
          O índice relativo divide o valor de cada fase pelo maior valor do critério.
        </div>
      </section>
    } @else {
      <section class="panel empty">Nenhum cenário ativo.</section>
    }
  `,
  styles: [`
    .criteria { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; margin-bottom: 18px; }
    .criterion-card { text-align: left; border: 1px solid var(--linha); background: #fff; border-radius: 10px; padding: 12px 14px; cursor: pointer;
      display: flex; flex-direction: column; gap: 4px; font: inherit; color: var(--tinta); min-height: 64px; }
    .criterion-card span { font-size: 0.8rem; color: var(--tinta-2); }
    .criterion-card:hover { border-color: var(--verde-500); }
    .criterion-card.active { background: var(--verde-700); border-color: var(--verde-700); color: #fff; }
    .criterion-card.active span { color: #dcefe5; }
    .criterion-card:focus-visible { outline: 3px solid var(--ouro); outline-offset: 2px; }
    .podium-grid { display: grid; grid-template-columns: 1fr 1.15fr 1fr; gap: 14px; align-items: end; }
    @media (max-width: 900px) { .podium-grid { grid-template-columns: minmax(0, 1fr); } }
    .podium-card { border-radius: 12px; padding: 16px; border: 1px solid var(--linha); background: #fff; }
    .podium-card.pos1 { order: 2; background: linear-gradient(160deg, #fff8df, #fbecc0); border-color: #e2c15a; padding-top: 26px; }
    .podium-card.pos2 { order: 1; background: #f4f6f5; }
    .podium-card.pos3 { order: 3; background: #f8f1ea; }
    @media (max-width: 900px) { .podium-card.pos1, .podium-card.pos2, .podium-card.pos3 { order: 0; } }
    .pc-pos { font-size: 1.9rem; font-weight: 800; color: var(--verde-900); line-height: 1; }
    .pos1 .pc-pos { color: #9a6c00; font-size: 2.4rem; }
    .pc-nome { font-size: 1.15rem; font-weight: 700; margin-top: 6px; }
    .pc-val { font-family: var(--mono); font-size: 0.85rem; color: var(--tinta-2); margin-top: 2px; }
    .pc-bar { height: 8px; background: rgba(0,0,0,0.07); border-radius: 4px; margin-top: 10px; overflow: hidden; }
    .pc-bar div { height: 100%; background: var(--verde-600); border-radius: 4px; }
    .pos1 .pc-bar div { background: #c58f0b; }
    .pc-score { font-size: 0.78rem; color: var(--tinta-3); margin-top: 4px; }
    .pc-just { font-size: 0.82rem; color: var(--tinta-2); margin: 8px 0 0; }
    .recommendation-box { margin-top: 16px; border-left: 4px solid var(--verde-600); background: var(--verde-50); border-radius: 8px; padding: 12px 16px; font-size: 0.9rem; }
    .score-cell { display: flex; align-items: center; gap: 8px; min-width: 130px; }
    .mini-bar { flex: 1; height: 7px; background: #edf1ee; border-radius: 4px; overflow: hidden; }
    .mini-bar div { height: 100%; background: var(--verde-600); }
    .pos-badge { display: inline-block; min-width: 34px; text-align: center; border-radius: 999px; padding: 2px 8px; font-weight: 800; font-size: 0.8rem; background: #eef1ef; }
    .pb1 { background: #f5d36b; color: #5c4100; }
    .pb2 { background: #d9dfdc; }
    .pb3 { background: #ecd2b8; color: #6b3f12; }
    td.hl { background: #fdf7e3 !important; font-weight: 700; }
    td.just { white-space: normal; min-width: 260px; font-size: 0.82rem; color: var(--tinta-2); }
    tr.top td { border-top: 2px solid #e2c15a; }
  `],
})
export class RankingCriticidadeComponent {
  readonly service = inject(LifeTableService);

  readonly criterios: CriterioInfo[] = [
    { id: 'podoler', titulo: 'Podoler & Rogers + Varley & Gradwell', sub: 'maior bi, desempate por r', medida: 'bi' },
    { id: 'mi', titulo: 'Mortalidade Indispensável', sub: 'maior MIx', medida: 'MIx' },
    { id: 'potencial', titulo: 'Potencial de aumento', sub: '1/Sx e 100qx', medida: '1/Sx' },
    { id: 'r2', titulo: 'Coeficiente de determinação', sub: 'maior R² e F da ANOVA', medida: 'R²' },
  ];

  readonly selectedCriterion = signal<RankingCriterion>('podoler');
  readonly criterioAtual = computed(() => this.criterios.find((c) => c.id === this.selectedCriterion())!);

  readonly rankedStages = computed(() =>
    lifeTableMath.computeRanking(
      { criticalStages: this.service.criticalStageAnalysis(), mean: this.service.meanLifeTable() },
      this.selectedCriterion(),
    ),
  );
  readonly podio = computed(() => this.rankedStages().slice(0, 3));

  readonly recomendacao = computed(() => {
    const [p1, p2] = this.rankedStages();
    if (!p1) return 'Sem fases imaturas suficientes para classificar.';
    const crit = this.criterioAtual().titulo;
    const base = `Pelo critério ${crit}, a fase ${p1.label} é a prioridade de manejo`;
    const seg = p2 ? `, seguida de ${p2.label}` : '';
    const acao =
      this.selectedCriterion() === 'mi' || this.selectedCriterion() === 'potencial'
        ? 'A mortalidade dessa fase é a que mais segura a praga: preserve e reforce os fatores que atuam nela (inimigos naturais, controle biológico, momento de aplicação), porque perdê-la elevaria mais a população adulta.'
        : 'Concentre o monitoramento e as amostragens de tomada de decisão nessa fase, pois é ela que regula as oscilações da população entre os talhões.';
    return `${base}${seg}. ${acao}`;
  });

  selectCriterion(c: RankingCriterion): void {
    this.selectedCriterion.set(c);
  }

  valorFmt(v: number): string {
    if (!Number.isFinite(v)) return '∞';
    return this.selectedCriterion() === 'mi' || this.selectedCriterion() === 'potencial' ? v.toFixed(2) : v.toFixed(4);
  }
}
