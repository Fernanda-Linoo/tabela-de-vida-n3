import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { App } from './app';
import { lifeTableMath } from './life-table.math';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });
});

describe('life-table.math', () => {
  const fases = ['Ov', 'N1', 'N2', 'N3', 'N4', 'Ad'].map((c) => ({ codigo: c, label: c }));
  const talhao1 = {
    numero: 1,
    contagens: {
      Ov: [9, 0, 8, 6, 5, 2, 5, 0, 0, 2],
      N1: [0, 0, 0, 0, 0, 3, 0, 0, 0, 0],
      N2: [0, 0, 2, 0, 0, 0, 1, 1, 0, 0],
      N3: [1, 0, 1, 0, 2, 1, 3, 8, 0, 5],
      N4: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      Ad: [4, 4, 4, 0, 4, 4, 4, 4, 4, 4],
    },
  };

  it('reproduz a planilha dados.xlsx (Talhão 1) com Lx acumulado', () => {
    const t = lifeTableMath.computeLifeTableForPlot(talhao1, fases, { lxBase: 'acumulada' });
    expect(t.rows.map((r) => r.Lx)).toEqual([101, 64, 61, 57, 36, 36]);
    expect(t.rows[0].qx100).toBeCloseTo(36.63366337, 6);
    expect(t.rows[0].kx).toBeCloseTo(0.1981413998, 8);
    expect(t.rows[3].kx).toBeCloseTo(0.1995723549, 8);
  });

  it('usa a soma da fase no modo RN010 literal e protege log(0)', () => {
    const t = lifeTableMath.computeLifeTableForPlot(talhao1, fases, { lxBase: 'soma' });
    expect(t.rows.map((r) => r.Lx)).toEqual([37, 3, 4, 21, 0, 36]);
    expect(t.rows[3].kx).toBe(0); // L(N4) = 0
  });
});

/** RF012–RF018: valores de referência das abas "FASE DE MORTALIDADE", "correlacao", "Ovo" e "N3" do dados.xlsx. */
describe('life-table.math — estatística das Abas 4 a 7', () => {
  const fases = ['Ov', 'N1', 'N2', 'N3', 'N4', 'Ad'].map((c) => ({ codigo: c, label: c }));
  const M = [
    [0.1981413998, 0.02085013897, 0.02945497934, 0.1995723549, 0],
    [0.1909585366, 0.01989482872, 0.0280287236, 0.1870866434, 0.03476210626],
    [0.2082759424, 0.03476210626, 0.0280287236, 0.04042865706, 0.04458213265],
    [0.3010299957, 0.1604110548, 0.07003786661, 0.07058107429, 0],
    [0.115983894, 0.1461280357, 0.08167004645, 0.2863067388, 0.06214790675],
    [0.2952776668, 0.1818435879, 0.1191864077, 0.278753601, 0.04575749056],
    [0.0843208857, 0, 0.03698356625, 0.2218487496, 0.03342375549],
    [0.2621119296, 0.1127042802, 0.05115252245, 0.1014576408, 0.1026623419],
    [0.4600879154, 0.07255066715, 0.1383026982, 0.1627272975, 0],
    [0.4600879154, 0.07255066715, 0.1383026982, 0.1627272975, 0],
  ];
  const tables = M.map((k, i) => ({
    numero: i + 1,
    nome: `Talhão ${i + 1}`,
    L0: 0, adultos: 0, somaDx: 0, estagioMaiorK: null,
    Ktotal: k.reduce((a, b) => a + b, 0),
    rows: [...k.map((v) => ({ kx: v })), { kx: null }],
  })) as any;

  it('RF013 — correlação de Pearson e teste t batem com a planilha', () => {
    const cm = lifeTableMath.computeCorrelationMatrix(tables, fases);
    expect(cm.testes.map((t) => t.r)).toEqual([
      expect.closeTo(0.7004625084, 8), expect.closeTo(0.6945949431, 8), expect.closeTo(0.9366062799, 8),
      expect.closeTo(0.3526989433, 8), expect.closeTo(-0.07517759672, 8),
    ]);
    expect(cm.r[2][0]).toBeCloseTo(0.7860718618, 8);
    expect(cm.testes[2].significancia).toBe('**');
    expect(cm.testes[3].significancia).toBe('ns');
  });

  it('RF014 — ANOVA da regressão de kOv sobre Ktotal', () => {
    const ov = lifeTableMath.computeAnovaResults(tables, fases)[0];
    expect(ov.b).toBeCloseTo(0.4390920721, 8);
    expect(ov.a).toBeCloseTo(-0.01258725861, 8);
    expect(ov.R2ajustado!).toBeCloseTo(0.4269786913, 8);
    expect(ov.regressao.F!).toBeCloseTo(7.706222202, 6);
    expect(ov.regressao.p!).toBeCloseTo(0.02407239125, 7);
    expect(ov.coeficientes[1].icInf!).toBeCloseTo(0.07434239677, 7);
    expect(ov.coeficientes[1].icSup!).toBeCloseTo(0.8038417474, 7);
  });

  it('RF012/RF015 — matriz de k, Σbi = 1 e estágio crítico', () => {
    const ks = lifeTableMath.computeKSummaryStats(tables, fases);
    expect(ks.media[0]).toBeCloseTo(0.25763, 4);
    expect(ks.pctK[ks.pctK.length - 1]).toBeCloseTo(100, 8);
    const cs = lifeTableMath.computeCriticalStages(tables, fases);
    expect(cs.reduce((s, c) => s + c.bi, 0)).toBeCloseTo(1, 9);
    expect(cs.reduce((b, c) => (c.bi > b.bi ? c : b)).codigo).toBe('Ov');
  });
});
