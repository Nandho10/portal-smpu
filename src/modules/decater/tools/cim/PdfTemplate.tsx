import React from 'react';

const selectMappings: Record<string, string[]> = {
  cobranca: ["0-Normal", "1-Isento", "2-Imune", "3-Não Incidente"],
  estadoEdificacao: ["0-Nenhuma", "1-Paralizada/And.", "2-Condenada", "3-Em Demolição", "4-Nat. Temp.", "5-Construído", "6-Especial"],
  forma: ["1-Regular", "2-Irregular"],
  localizacao: ["1-Esquina", "2-Encravado", "3-Meio de Q.", "4-Desvio Ferr."],
  topografia: ["0-Declive/Ac -30%", "1-Declive/Ac +30%"],
  superficie: ["0-Normal", "1-Alagado/Rochoso"],
  usoTerreno: ["0-Nenhum", "1-Estacionam.", "2-Agrícola", "3-Outros", "4-Edificado", "5-Sítio Rec."],
  benfeitorias: ["0-Nenhum", "1-Muro Fecho", "2-Muro Gradil", "3-Muro F./Grad.", "4-Calçada", "5-Muro e Calçada"],
  catProprietario: ["1-Particular", "2-Municipal", "3-Estadual", "4-Federal", "5-Paraestatal"],
  piscina: ["0-Sem", "1-C/ Uma", "2-+/Uma"],
  catOcupacao: ["1-Particular", "2-Municipal", "3-Estadual", "4-Federal", "5-Fundação", "6-Paraestadual"],
  regimeOcupacao: ["1-Própria", "2-Alugada", "3-Cedida", "4-Fechada", "5-Invadida", "6-Vaga"],
  catUso: ["1-Res. Casa", "2-Res. Apto", "3-Cortiço", "4-Industria", "5-Comércio", "6-Saúde/Ensino", "7-Outros Serv.", "8-Religioso", "9-Governo"],
  servicosMun: ["01-Água", "02-Esgoto", "04-Luz", "08-Telefone", "15-Todos", "16-Nenhum"],
  casaAlinhada: ["01-Isolada", "02-Superposta", "03-Conjugada", "04-Geminada"],
  casaRecuada: ["05-Isolada", "06-Superposta", "07-Conjugada", "08-Geminada"],
  apartamentos: ["09-Frente", "10-Fundos"],
  escritorios: ["12-Sala", "13-Fundos"],
  comercio: ["14-C/ Residência", "15-S/ Residência"],
  outros: ["16-Galpão", "17-Telheiro", "18-Indústria", "19-Especial"],
  estadoConservacao: ["1-Nova", "2-Boa", "3-Regular", "4-Má"],
  revExterno: ["1-Sem", "2-Reboco", "3-Massa Fina", "4-Cerâm.Pedra", "5-Esp. Mármore"],
  revInterno: ["1-Sem", "2-Reboco", "3-Massa Fina", "4-Cerâm.Pedra", "5-Esp. Mármore"],
  pintExterna: ["1-Sem", "2-Caiação", "3-Látex", "4-Lát.M.Corrida", "5-Especial"],
  pintInterna: ["1-Sem", "2-Caiação", "3-Látex", "4-Lát.M.Corrida", "5-Especial"],
  piso: ["1-Terra", "2-Tij. Cimento", "3-Assoalho", "4-Taco Cerâm.", "5-Especial"],
  forro: ["1-Sem", "2-Madeira", "3-Chapas", "4-Laje", "5-Decorativo"],
  instEletrica: ["1-Sem", "2-Aparente", "3-Semi Embut.", "4-Embutida", "5-Especial"],
  instSanitaria: ["1-Sem", "2-Externa", "3-Int. Simples", "4-Int. Completa", "5-+ de 1 Interna"],
  estrutura: ["1-Taipa", "2-Madeira", "3-Alvenaria", "4-Concreto", "5-Metálica"],
  cobertura: ["1-T.Francesa", "2-T.Paulista", "3-T.Amianto", "4-Laje", "5-Especial"],
  esquadria: ["1-Mad.Padrão", "2-Mad. Espec.", "3-Ferro", "4-Alumínio", "5-Especial"],
  elevador: ["1-Sem", "2-Com Um", "3-Com Dois", "4-Mais de 2"]
};

const getDesc = (field: string, code: string) => {
  if (!code) return '-';
  const options = selectMappings[field];
  if (!options) return code;
  const match = options.find(opt => {
    // some options use space, some use dash, just check if it starts with the code
    return opt.startsWith(code + " ") || opt.startsWith(code + "-") || opt.startsWith(code);
  });
  return match || code;
};

interface PdfTemplateProps {
  data: any;
}

export const PdfTemplate: React.FC<PdfTemplateProps> = ({ data }) => {
  return (
    <div 
      id="pdf-template" 
      className="bg-white p-1 font-sans text-slate-800" 
      style={{ 
        position: 'absolute', 
        top: 0, 
        left: 0,
        zIndex: -50,
        width: '794px', 
        height: '1123px'
      }}
    >
      
      {/* HEADER */}
      <div className="flex flex-col items-center justify-center mb-1">
        <div className="h-10 overflow-hidden flex items-center justify-center w-full">
          <img
            src="/assets/branding/brasao-pdf.png"
            alt="Brasão"
            width={180}
            height={40}
            className="w-[180px] h-auto object-contain"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        </div>
        <div className="text-center relative z-10">
          <h2 className="text-[12px] font-bold text-slate-800 tracking-wide uppercase">DECATER - DEPARTAMENTO DE CADASTRO TERRITORIAL</h2>
          <h3 className="text-[10px] font-semibold text-slate-600 mt-0 mb-0">Ficha de Atualização Cadastral</h3>
        </div>
      </div>

      <div className="flex space-x-4 mb-0">
        <div className="flex-1">
          <span className="text-[8px] font-bold text-slate-600 ml-1">Levantamento efetuado por:</span>
          <div className="bg-slate-200/50 h-5 rounded border border-slate-300 px-2 flex items-center text-[9px] font-bold">
            {data.responsavel || '-'}
          </div>
        </div>
        <div className="flex-1">
          <span className="text-[8px] font-bold text-slate-600 ml-1">Data de Levantamento:</span>
          <div className="bg-slate-200/50 h-5 rounded border border-slate-300 px-2 flex items-center text-[9px] font-bold">
            {data.dataLevantamentoInput || '-'}
          </div>
        </div>
        <div className="flex-1">
          <span className="text-[8px] font-bold text-slate-600 ml-1">Atualização feita através de:</span>
          <div className="bg-slate-200/50 h-5 rounded border border-slate-300 px-2 flex items-center text-[9px] font-bold">
            {data.atualizacaoFeita || '-'}
          </div>
        </div>
      </div>

      {/* INSCRIÇÕES */}
      <div className="grid grid-cols-2 gap-1 mb-1">
        {/* INSCRIÇÃO CADASTRAL */}
        <div className="border border-slate-300 rounded-lg overflow-hidden bg-white shadow-sm">
          <div className="bg-blue-900 text-white text-[10px] font-bold py-1 px-2">INSCRIÇÃO CADASTRAL</div>
          <div className="grid grid-cols-7 p-1 gap-1">
            <div>
              <span className="block text-[8px] font-bold text-center mb-1 text-slate-600">Folha</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 text-center text-xs font-bold flex items-center justify-center">{data.icFolha || '-'}</div>
            </div>
            <div>
              <span className="block text-[8px] font-bold text-center mb-1 text-slate-600">Param</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 text-center text-xs font-bold flex items-center justify-center">{data.icParam || '-'}</div>
            </div>
            <div>
              <span className="block text-[8px] font-bold text-center mb-1 text-slate-600">Quadra</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 text-center text-xs font-bold flex items-center justify-center">{data.icQuadra || '-'}</div>
            </div>
            <div>
              <span className="block text-[8px] font-bold text-center mb-1 text-slate-600">CTM</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 text-center text-xs font-bold flex items-center justify-center">{data.icLoteCTM || '-'}</div>
            </div>
            <div>
              <span className="block text-[8px] font-bold text-center mb-1 text-slate-600">Bloco</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 text-center text-xs font-bold flex items-center justify-center">{data.icBloco || '-'}</div>
            </div>
            <div>
              <span className="block text-[8px] font-bold text-center mb-1 text-slate-600">Econ</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 text-center text-xs font-bold flex items-center justify-center">{data.icEconomia || '-'}</div>
            </div>
            <div>
              <span className="block text-[8px] font-bold text-center mb-1 text-slate-600">Face</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 text-center text-xs font-bold flex items-center justify-center">{data.icFace || '-'}</div>
            </div>
          </div>
        </div>

        {/* INSCRIÇÃO ANTERIOR */}
        <div className="border border-slate-300 rounded-lg overflow-hidden bg-white shadow-sm">
          <div className="bg-blue-900 text-white text-[10px] font-bold py-1 px-2">INSCRIÇÃO ANTERIOR</div>
          <div className="grid grid-cols-6 p-1 gap-1">
            <div>
              <span className="block text-[8px] font-bold text-center mb-1 text-slate-600">Folha</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 text-center text-xs font-bold flex items-center justify-center">{data.iaFolha || '-'}</div>
            </div>
            <div>
              <span className="block text-[8px] font-bold text-center mb-1 text-slate-600">Param</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 text-center text-xs font-bold flex items-center justify-center">{data.iaParam || '-'}</div>
            </div>
            <div>
              <span className="block text-[8px] font-bold text-center mb-1 text-slate-600">Quadra</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 text-center text-xs font-bold flex items-center justify-center">{data.iaQuadra || '-'}</div>
            </div>
            <div>
              <span className="block text-[8px] font-bold text-center mb-1 text-slate-600">CTM</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 text-center text-xs font-bold flex items-center justify-center">{data.iaLoteCTM || '-'}</div>
            </div>
            <div>
              <span className="block text-[8px] font-bold text-center mb-1 text-slate-600">Bloco</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 text-center text-xs font-bold flex items-center justify-center">{data.iaBloco || '-'}</div>
            </div>
            <div>
              <span className="block text-[8px] font-bold text-center mb-1 text-slate-600">Econ</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 text-center text-xs font-bold flex items-center justify-center">{data.iaEconomia || '-'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* IDENTIFICAÇÃO */}
      <div className="border border-slate-300 rounded-lg overflow-hidden bg-white mb-1 shadow-sm">
        <div className="bg-slate-200 text-slate-700 text-[9px] font-bold py-1 px-2 border-b border-slate-300">IDENTIFICAÇÃO</div>
        <div className="p-1 space-y-1">
          <div className="flex items-center">
            <span className="w-24 text-[10px] font-bold text-right pr-2 text-slate-600">Proprietário</span>
            <div className="flex-1 bg-slate-100 border border-slate-300 rounded h-5 px-2 flex items-center text-[10px] font-bold">{data.proprietario || '-'}</div>
          </div>
          <div className="flex items-center">
            <span className="w-24 text-[10px] font-bold text-right pr-2 text-slate-600">Compromissário</span>
            <div className="flex-1 bg-slate-100 border border-slate-300 rounded h-5 px-2 flex items-center text-[10px] font-bold">{data.compromissario || '-'}</div>
          </div>
          <div className="flex items-center">
            <span className="w-24 text-[10px] font-bold text-right pr-2 text-slate-600">Possuidor</span>
            <div className="flex-1 bg-slate-100 border border-slate-300 rounded h-5 px-2 flex items-center text-[10px] font-bold">{data.possuidor || '-'}</div>
          </div>
        </div>
      </div>

      {/* ENDEREÇO DE ENTREGA */}
      <div className="border border-slate-300 rounded-lg overflow-hidden bg-white mb-1 shadow-sm">
        <div className="bg-slate-200 text-slate-700 text-[9px] font-bold py-1 px-2 border-b border-slate-300">ENDEREÇO DE ENTREGA</div>
        <div className="p-1 space-y-1">
          <div className="flex space-x-2">
            <div className="flex-1">
              <span className="block text-[9px] font-bold mb-1 text-slate-600">Logradouro, Nº/Complemento</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 px-2 flex items-center text-[10px] font-bold">{data.enderecoEntrega || '-'}</div>
            </div>
            <div className="w-1/4">
              <span className="block text-[9px] font-bold mb-1 text-slate-600">CEP</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 px-2 flex items-center text-[10px] font-bold">{data.cepEntrega || '-'}</div>
            </div>
          </div>
          <div className="flex space-x-2">
            <div className="flex-1">
              <span className="block text-[9px] font-bold mb-1 text-slate-600">Bairro / Cidade / Estado</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 px-2 flex items-center text-[10px] font-bold">{data.bairroEntrega || '-'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* LOCAL DO IMÓVEL */}
      <div className="border border-slate-300 rounded-lg overflow-hidden bg-white mb-1 shadow-sm">
        <div className="bg-slate-200 text-slate-700 text-[9px] font-bold py-1 px-2 border-b border-slate-300">LOCAL DO IMÓVEL</div>
        <div className="p-1 space-y-1">
          <div className="flex space-x-2">
            <div className="flex-1">
              <span className="block text-[9px] font-bold mb-1 text-slate-600">Logradouro, Nº/Complemento</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 px-2 flex items-center text-[10px] font-bold">
                {`${data.endereco || ''} ${data.numero || ''} ${data.complemento || ''}`.trim() || '-'}
              </div>
            </div>
            <div className="w-1/4">
              <span className="block text-[9px] font-bold mb-1 text-slate-600">CEP</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 px-2 flex items-center text-[10px] font-bold">{data.cep || '-'}</div>
            </div>
          </div>
          <div className="flex space-x-2">
             <div className="flex-1">
              <span className="block text-[9px] font-bold mb-1 text-slate-600">Bairro / Loteamento</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 px-2 flex items-center text-[10px] font-bold">{data.bairroLoteamento || '-'}</div>
            </div>
            <div className="w-1/4">
              <span className="block text-[9px] font-bold mb-1 text-slate-600">Quadra</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 px-2 flex items-center text-[10px] font-bold">{data.quadra || '-'}</div>
            </div>
             <div className="w-1/4">
              <span className="block text-[9px] font-bold mb-1 text-slate-600">Lote(s)</span>
              <div className="bg-slate-100 border border-slate-300 rounded h-5 px-2 flex items-center text-[10px] font-bold">{data.lote || '-'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* CARACTERÍSTICAS DO TERRENO */}
      <div className="border border-slate-300 rounded-lg overflow-hidden bg-white mb-1 shadow-sm">
        <div className="bg-blue-50 text-blue-900 border-b border-slate-300 text-[9px] font-bold py-1 px-2 text-center tracking-wider">CARACTERÍSTICAS DO TERRENO</div>
        
        <div className="p-1 border-b border-slate-300 bg-slate-50 flex space-x-4">
          <div className="flex items-center space-x-2">
             <span className="text-[10px] font-bold text-slate-600">Área de Terreno</span>
             <div className="bg-white border border-slate-300 rounded h-5 w-24 px-2 flex items-center justify-end text-[10px] font-bold">{data.areaTerreno || '-'}</div>
             <span className="text-[10px] font-bold text-slate-600">M²</span>
          </div>
          <div className="flex items-center space-x-2">
             <span className="text-[10px] font-bold text-slate-600">Área Ocupada</span>
             <div className="bg-white border border-slate-300 rounded h-5 w-24 px-2 flex items-center justify-end text-[10px] font-bold">{data.areaOcupada || '-'}</div>
             <span className="text-[10px] font-bold text-slate-600">M²</span>
          </div>
          <div className="flex items-center space-x-2">
             <span className="text-[10px] font-bold text-slate-600">Testada Princ.</span>
             <div className="bg-white border border-slate-300 rounded h-5 w-24 px-2 flex items-center justify-end text-[10px] font-bold">{data.testadaPrincipal || '-'}</div>
             <span className="text-[10px] font-bold text-slate-600">ML</span>
          </div>
        </div>

        {Number(data.qtdTestadas) > 1 && (
          <div className="p-1 border-b border-slate-300 bg-slate-50 flex flex-wrap gap-x-3 gap-y-1">
             {Number(data.qtdTestadas) >= 2 && data.testada2 && (
               <div className="flex items-center space-x-1">
                 <span className="text-[9px] font-bold text-slate-600">Test. 2:</span>
                 <div className="bg-white border border-slate-300 rounded h-4 px-1 text-[9px] font-bold flex items-center">{data.testada2} (F: {data.face2 || '-'})</div>
               </div>
             )}
             {Number(data.qtdTestadas) >= 3 && data.testada3 && (
               <div className="flex items-center space-x-1">
                 <span className="text-[9px] font-bold text-slate-600">Test. 3:</span>
                 <div className="bg-white border border-slate-300 rounded h-4 px-1 text-[9px] font-bold flex items-center">{data.testada3} (F: {data.face3 || '-'})</div>
               </div>
             )}
             {Number(data.qtdTestadas) >= 4 && data.testada4 && (
               <div className="flex items-center space-x-1">
                 <span className="text-[9px] font-bold text-slate-600">Test. 4:</span>
                 <div className="bg-white border border-slate-300 rounded h-4 px-1 text-[9px] font-bold flex items-center">{data.testada4} (F: {data.face4 || '-'})</div>
               </div>
             )}
             {Number(data.qtdTestadas) >= 5 && data.testada5 && (
               <div className="flex items-center space-x-1">
                 <span className="text-[9px] font-bold text-slate-600">Test. 5:</span>
                 <div className="bg-white border border-slate-300 rounded h-4 px-1 text-[9px] font-bold flex items-center">{data.testada5} (F: {data.face5 || '-'})</div>
               </div>
             )}
          </div>
        )}

        {/* Selected Terreno Properties */}
        <div className="p-1 grid grid-cols-4 gap-1">
          {data.cobranca && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Cód. Cobrança</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('cobranca', data.cobranca)}</span>
             </div>
          )}
          {data.estadoEdificacao && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Est. Edificação</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('estadoEdificacao', data.estadoEdificacao)}</span>
             </div>
          )}
          {data.forma && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Forma</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('forma', data.forma)}</span>
             </div>
          )}
          {data.localizacao && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Localização</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('localizacao', data.localizacao)}</span>
             </div>
          )}
          {data.topografia && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Topografia</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('topografia', data.topografia)}</span>
             </div>
          )}
          {data.superficie && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Superfície</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('superficie', data.superficie)}</span>
             </div>
          )}
          {data.usoTerreno && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Uso</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('usoTerreno', data.usoTerreno)}</span>
             </div>
          )}
          {data.benfeitorias && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Benfeitorias</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('benfeitorias', data.benfeitorias)}</span>
             </div>
          )}
          {data.catProprietario && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Cat. Prop.</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('catProprietario', data.catProprietario)}</span>
             </div>
          )}
        </div>
      </div>

      {/* CARACTERÍSTICAS DA CONSTRUÇÃO */}
      <div className="border border-slate-300 rounded-lg overflow-hidden bg-white shadow-sm mb-1">
        <div className="bg-blue-50 text-blue-900 border-b border-slate-300 text-[9px] font-bold py-1 px-2 text-center tracking-wider">CARACTERÍSTICAS DA CONSTRUÇÃO</div>
        
        <div className="p-1 border-b border-slate-300 bg-slate-50 flex space-x-4">
          <div className="flex items-center space-x-2">
             <span className="text-[10px] font-bold text-slate-600">Área Edificada</span>
             <div className="bg-white border border-slate-300 rounded h-5 w-20 px-2 flex items-center justify-end text-[10px] font-bold">{data.areaEdificada || '-'}</div>
             <span className="text-[10px] font-bold text-slate-600">M²</span>
          </div>
          <div className="flex items-center space-x-2">
             <span className="text-[10px] font-bold text-slate-600">Qtd Pavimentos</span>
             <div className="bg-white border border-slate-300 rounded h-5 w-12 px-2 flex items-center justify-center text-[10px] font-bold">{data.qtdePavimentos || '-'}</div>
          </div>
          <div className="flex items-center space-x-2">
             <span className="text-[10px] font-bold text-slate-600">Qtd Edificações</span>
             <div className="bg-white border border-slate-300 rounded h-5 w-12 px-2 flex items-center justify-center text-[10px] font-bold">{data.qtdeEdificacoes || '-'}</div>
          </div>
          <div className="flex items-center space-x-2">
             <span className="text-[10px] font-bold text-slate-600">Total Área Edificada</span>
             <div className="bg-white border border-slate-300 rounded h-5 w-20 px-2 flex items-center justify-end text-[10px] font-bold">{data.totalAreaEdificada || '-'}</div>
             <span className="text-[10px] font-bold text-slate-600">M²</span>
          </div>
        </div>

        {/* Selected Construção Properties */}
        <div className="p-1 grid grid-cols-4 gap-1">
          {data.piscina && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Piscina</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('piscina', data.piscina)}</span>
             </div>
          )}
          {data.catOcupacao && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Categoria Ocupação</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('catOcupacao', data.catOcupacao)}</span>
             </div>
          )}
          {data.regimeOcupacao && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Regime Ocupação</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('regimeOcupacao', data.regimeOcupacao)}</span>
             </div>
          )}
          {data.catUso && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Categoria de Uso</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('catUso', data.catUso)}</span>
             </div>
          )}
          {data.servicosMun && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Serviços Municipais</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('servicosMun', data.servicosMun)}</span>
             </div>
          )}
          {data.casaAlinhada && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Casa Alinhada</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('casaAlinhada', data.casaAlinhada)}</span>
             </div>
          )}
          {data.casaRecuada && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Casa Recuada</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('casaRecuada', data.casaRecuada)}</span>
             </div>
          )}
          {data.apartamentos && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Apartamentos</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('apartamentos', data.apartamentos)}</span>
             </div>
          )}
          {data.escritorios && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Escritórios</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('escritorios', data.escritorios)}</span>
             </div>
          )}
          {data.comercio && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Comércio</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('comercio', data.comercio)}</span>
             </div>
          )}
          {data.outros && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Outros</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('outros', data.outros)}</span>
             </div>
          )}
          {data.estadoConservacao && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Conservação</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('estadoConservacao', data.estadoConservacao)}</span>
             </div>
          )}
          {data.revExterno && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Revest. Externo</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('revExterno', data.revExterno)}</span>
             </div>
          )}
          {data.revInterno && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Revest. Interno</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('revInterno', data.revInterno)}</span>
             </div>
          )}
          {data.pintExterna && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Pintura Externa</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('pintExterna', data.pintExterna)}</span>
             </div>
          )}
          {data.pintInterna && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Pintura Interna</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('pintInterna', data.pintInterna)}</span>
             </div>
          )}
          {data.piso && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Piso</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('piso', data.piso)}</span>
             </div>
          )}
          {data.forro && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Forro</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('forro', data.forro)}</span>
             </div>
          )}
          {data.instEletrica && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Inst. Elétrica</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('instEletrica', data.instEletrica)}</span>
             </div>
          )}
          {data.instSanitaria && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Inst. Sanitária</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('instSanitaria', data.instSanitaria)}</span>
             </div>
          )}
          {data.estrutura && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Estrutura</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('estrutura', data.estrutura)}</span>
             </div>
          )}
          {data.cobertura && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Cobertura</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('cobertura', data.cobertura)}</span>
             </div>
          )}
          {data.esquadria && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Esquadria</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('esquadria', data.esquadria)}</span>
             </div>
          )}
          {data.elevador && (
             <div className="bg-slate-100 border border-slate-200 rounded p-1">
               <span className="block text-[8px] font-bold text-slate-500 uppercase">Elevador</span>
               <span className="text-[10px] font-bold text-slate-800">{getDesc('elevador', data.elevador)}</span>
             </div>
          )}
        </div>
      </div>

      {/* OBSERVAÇÕES */}
      <div className="border border-slate-300 rounded-lg overflow-hidden bg-white shadow-sm">
        <div className="bg-slate-200 text-slate-700 text-[9px] font-bold py-1 px-2 border-b border-slate-300">OBSERVAÇÕES</div>
        <div className="p-1 text-[10px] min-h-[60px] whitespace-pre-wrap">
          {data.observacoes || '-'}
        </div>
        <div className="border-t border-slate-300 p-1 flex justify-between bg-slate-50">
          <div className="text-[9px] font-bold text-slate-600">
            Responsável: <span className="text-slate-800 font-normal">{data.responsavelPreenchimento || '-'}</span>
          </div>
          <div className="text-[9px] font-bold text-slate-600">
            Atualização através de: <span className="text-slate-800 font-normal">{data.atualizacaoFeita || '-'}</span>
          </div>
        </div>
      </div>
      
    </div>
  );
};
