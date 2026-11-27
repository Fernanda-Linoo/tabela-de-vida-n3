/** Contratos dos cenários analíticos consumidos de /api/cenarios (sem dados mocados). */
export interface StageDef {
  codigo: string;
  label: string;
  ordem: number;
  isInitial: boolean;
  isTerminal: boolean;
  isNymph: boolean;
}

export interface SamplePoint {
  indice: number;
  lat: number;
  lng: number;
  dataHora: string;
  observacao: string | null;
}

export interface PlotData {
  numero: number;
  nome: string;
  areaExperimentalId: string | null;
  amostras: SamplePoint[];
  contagens: Record<string, number[]>;
}

export interface CenarioAnalitico {
  id: string;
  nome: string;
  usuarioId: number | null;
  usuarioNome: string;
  culturaId: string;
  culturaNome: string;
  culturaCientifico: string;
  pragaId: string;
  pragaNome: string;
  pragaCientifico: string;
  pragaOrdem: string | null;
  areaExperimentalId: string | null;
  numTalhoes: number;
  numAmostrasPorTalhao: number;
  observacoes: string | null;
  ativo: boolean;
  usar100rxPlanilha: boolean;
  criadoEm: string;
  atualizadoEm: string;
  fases: StageDef[];
  talhoes: PlotData[];
}

export interface CriarCenarioPayload {
  nome: string;
  usuarioNome: string;
  culturaId: string;
  pragaId: string;
  numTalhoes: number;
  numAmostrasPorTalhao: number;
  modo: 'demo' | 'zerado';
}

export interface MetadadosPayload {
  nome?: string;
  usuarioNome?: string;
  criadoEm?: string;
  observacoes?: string | null;
  usar100rxPlanilha?: boolean;
}

export type ImportMode = 'replace' | 'append' | 'single';

export type { StageLifeRow, PlotLifeTable, MeanLifeTable, CriticalStageResult } from './life-table.math';
