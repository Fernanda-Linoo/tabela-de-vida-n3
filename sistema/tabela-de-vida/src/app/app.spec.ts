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
