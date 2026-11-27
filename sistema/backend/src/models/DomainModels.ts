/**
 * Modelos de domínio, DTOs e exceção da API.
 * Os nomes seguem a Seção 5.1 do DERS (UsuarioModel, AreaExperimentalModel, ...).
 */

export interface UsuarioModel {
  id: number;
  nome: string;
  email: string;
  creaRegistro: string | null;
  instituicao: string;
  cargo: string;
}

export interface AreaExperimentalModel {
  id: string;
  nome: string;
  nomeCurto: string;
  descricao: string;
  dmsLat: string;
  dmsLng: string;
  latitude: number;
  longitude: number;
  areaHa: number | null;
}

export interface FaseSugerida {
  codigo: string;
  label: string;
}

export interface PragaModel {
  id: string;
  culturaId: string;
  nomeComum: string;
  nomeCientifico: string;
  ordem: string | null;
  faseCriticaTipica: string | null;
  descricao: string;
  imagem: string;
  fasesSugeridas: FaseSugerida[];
}

export interface CulturaModel {
  id: string;
  nome: string;
  nomeCientifico: string;
  familia: string;
  descricao: string;
  imagem: string;
  pragas: PragaModel[];
}

export interface FaseModel {
  codigo: string;
  label: string;
  ordem: number;
  isInitial: boolean;
  isTerminal: boolean;
  isNymph: boolean;
}

export interface PontoAmostralModel {
  indice: number;
  lat: number;
  lng: number;
  dataHora: string;
  observacao: string | null;
}

export interface TalhaoModel {
  numero: number;
  nome: string;
  areaExperimentalId: string | null;
  amostras: PontoAmostralModel[];
  /** contagens[codigoFase][indiceAmostra] */
  contagens: Record<string, number[]>;
}

export interface CenarioAnaliticoModel {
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
  fases: FaseModel[];
  talhoes: TalhaoModel[];
}

export interface CriarCenarioDTO {
  nome: string;
  usuarioNome: string;
  culturaId: string;
  pragaId: string;
  numTalhoes: number;
  numAmostrasPorTalhao: number;
  areaExperimentalId?: string;
  observacoes?: string;
  modo?: 'demo' | 'zerado';
}

export interface AtualizarCenarioMetadadosDTO {
  nome?: string;
  usuarioNome?: string;
  criadoEm?: string;
  observacoes?: string | null;
  usar100rxPlanilha?: boolean;
}

export interface AtualizarContagensTalhaoDTO {
  codigoFase: string;
  indiceAmostra: number;
  quantidade: number;
}

export interface SincronizarColetaDTO {
  fases: FaseModel[];
  talhoes: TalhaoModel[];
}

export class ApiException extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiException';
  }

  static badRequest(message: string, details?: unknown): ApiException {
    return new ApiException(400, message, details);
  }

  static notFound(message: string): ApiException {
    return new ApiException(404, message);
  }

  static conflict(message: string): ApiException {
    return new ApiException(409, message);
  }
}
