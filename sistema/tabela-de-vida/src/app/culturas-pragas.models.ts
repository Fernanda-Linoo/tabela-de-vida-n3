/** Contratos do catálogo agronômico consumidos de /api/catalogo/* (sem dados mocados). */
export interface FaseSugerida {
  codigo: string;
  label: string;
}

export interface PragaInfo {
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

export interface CulturaInfo {
  id: string;
  nome: string;
  nomeCientifico: string;
  familia: string;
  descricao: string;
  imagem: string;
  pragas: PragaInfo[];
}

export interface UnirvExperimentalArea {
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
