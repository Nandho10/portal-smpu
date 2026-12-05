export interface CimTimestampLike {
  toMillis?: () => number;
  toDate?: () => Date;
  seconds?: number;
}

/**
 * Registro compatível com a coleção legada `censos` no projeto Firebase `censoimobiliario`.
 */
export interface CimRecord {
  id: string;
  responsavel?: string;
  responsavelPreenchimento?: string;
  dataLevantamento?: CimTimestampLike | string | number | null;
  dataLevantamentoInput?: string;
  atualizacaoFeita?: string;
  processo?: string;

  // Inscrição Cadastral
  icFolha?: string;
  icParam?: string;
  icQuadra?: string;
  icLoteCTM?: string;
  icBloco?: string;
  icEconomia?: string;
  icFace?: string;

  // Inscrição Anterior
  iaFolha?: string;
  iaParam?: string;
  iaQuadra?: string;
  iaLoteCTM?: string;
  iaBloco?: string;
  iaEconomia?: string;

  // Identificação & Localização
  proprietario?: string;
  compromissario?: string;
  possuidor?: string;
  enderecoEntrega?: string;
  cepEntrega?: string;
  bairroEntrega?: string;
  cep?: string;
  endereco?: string;
  numero?: string;
  complemento?: string;
  codigoBairro?: string;
  bairroLoteamento?: string;
  quadra?: string;
  lote?: string;
  codEmpreendimento?: string;

  // Terreno & Construção (campos codificados e áreas)
  areaTerreno?: string;
  areaOcupada?: string;
  testadaPrincipal?: string;
  qtdTestadas?: string;
  areaEdificada?: string;
  qtdePavimentos?: string;
  qtdeEdificacoes?: string;
  totalAreaEdificada?: string;
  observacoes?: string;

  [key: string]: unknown;
}
