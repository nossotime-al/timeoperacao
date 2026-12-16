import type { NomeIcone } from './icones'

/*
 * Roteiros novos de vistoria (dono 11/12: "Todas"). Cada um foi conferido numa fonte oficial antes de virar tela;
 * a fonte fica junto do roteiro e vai no relatório. Todos terminam na nota do time e no relatório, como os outros tipos.
 * siglas: em quais secretarias o tipo aparece; 'todas' = em qualquer secretaria (ficam agrupados na escolha do tipo).
 */
export type RoteiroId =
  | 'merenda' | 'transporte'
  | 'medicao' | 'recebimento' | 'drenagem'
  | 'cras' | 'acolhimento' | 'beneficios'
  | 'coleta' | 'descarte'
  | 'farmacia' | 'endemias'
  | 'terceirizado' | 'acessibilidade' | 'incendio'
  | 'visa-alimentos' | 'visa-farmacia' | 'visa-beleza' | 'visa-saude' | 'visa-outro'

export type PerguntaR = { id: string; t: string }
export type CampoFicha =
  | { id: string; rotulo: string; tipo: 'escala'; sufixo: string }
  | { id: string; rotulo: string; tipo: 'texto'; dica: string }
  | { id: string; rotulo: string; tipo: 'opcoes'; opcoes: string[]; ruim?: string[] }

export type Roteiro = {
  id: RoteiroId; nome: string; curto: string; sub: string; icone: NomeIcone; blocos: string; cor: string
  siglas: string[] | 'todas'
  itens: string[]
  conferencia: PerguntaR[]
  ficha?: { titulo: string; campos: CampoFicha[] }
  quem: string[]
  falas: string[]
  fonte: string
  /**
   * Onde a visita acontece (dono 11/12: "vc tá focando tudo em unidade de saúde"):
   *  unidade (padrão)  a lista de unidades da secretaria
   *  ponto             na rua: o ponto pelo GPS vem primeiro, a lista fica como opção
   *  estabelecimento   qualquer estabelecimento da cidade, por nome ou CNPJ, ou cadastrado na hora
   */
  alvo?: 'unidade' | 'ponto' | 'estabelecimento'
  /** Vigilância Sanitária: o tipo de estabelecimento (filtra a lista de estabelecimentos) */
  segmento?: string
}

/** Termo da inspeção sanitária, igual para todo estabelecimento (Lei federal 6.437/1977, art. 13; Decreto municipal 9.991/2025, arts. 5 e 11). */
const TERMO_VISA: { titulo: string; campos: CampoFicha[] } = {
  titulo: 'Termo da inspeção',
  campos: [
    { id: 'licenca', rotulo: 'Alvará ou licença sanitária', tipo: 'opcoes', opcoes: ['Válida e à vista', 'Vencida', 'Não tem'], ruim: ['Vencida', 'Não tem'] },
    { id: 'resultado', rotulo: 'Resultado da inspeção', tipo: 'opcoes', opcoes: ['Satisfatória', 'Com exigências', 'Insatisfatória'], ruim: ['Com exigências', 'Insatisfatória'] },
    { id: 'medida', rotulo: 'Medida aplicada', tipo: 'opcoes', opcoes: ['Nenhuma', 'Orientação com prazo', 'Termo de intimação', 'Auto de infração', 'Interdição'], ruim: ['Auto de infração', 'Interdição'] },
    { id: 'dispositivo', rotulo: 'Norma descumprida', tipo: 'texto', dica: 'Ex.: RDC 216, item 4.3.1' },
    { id: 'prazo', rotulo: 'Prazo para corrigir', tipo: 'texto', dica: 'Ex.: 30 dias' },
    { id: 'termo', rotulo: 'Número do termo ou do auto', tipo: 'texto', dica: 'Ex.: Auto 052/2026' },
  ],
}

export const ROTEIROS: Roteiro[] = [
  // ------------------------------------------------------------------ Educação
  {
    id: 'merenda', nome: 'Alimentação escolar', curto: 'Merenda', sub: 'Entrega, estoque, preparo e merendeiras', icone: 'merenda', blocos: 'pontos da cozinha', cor: '#16A34A',
    siglas: ['SEMED'],
    itens: ['Recebimento das entregas', 'Estoque seco', 'Geladeira e freezer', 'Preparo e higiene', 'Merendeiras', 'Lixo da cozinha'],
    conferencia: [
      { id: 'entrega', t: 'A nota da entrega confere com o que chegou, em embalagem inteira e com validade?' },
      { id: 'chao', t: 'No estoque nada fica direto no chão, e as aberturas de ventilação têm tela?' },
      { id: 'vence', t: 'O que vence primeiro está na frente, para sair primeiro?' },
      { id: 'carne', t: 'Carne crua ou cozida fica na geladeira a 4 °C por no máximo 24 horas?' },
      { id: 'verdura', t: 'Verduras ficam de 15 a 30 minutos em água clorada antes do preparo?' },
      { id: 'merendeira', t: 'Merendeiras de touca, sapato fechado, uniforme limpo, sem adornos e unhas curtas?' },
      { id: 'lixeira', t: 'As lixeiras têm tampa e pedal, ficam fechadas e longe do preparo?' },
    ],
    ficha: {
      titulo: 'Refeição do dia',
      campos: [
        { id: 'servida', rotulo: 'A refeição foi servida', tipo: 'opcoes', opcoes: ['No horário', 'Atrasada', 'Não servida'], ruim: ['Atrasada', 'Não servida'] },
        { id: 'alunos', rotulo: 'Alunos atendidos', tipo: 'texto', dica: 'Ex.: 312 alunos no turno da manhã' },
        { id: 'geladeira', rotulo: 'Temperatura da geladeira', tipo: 'texto', dica: 'Ex.: 3 °C no termômetro' },
      ],
    },
    quem: ['Merendeira', 'Diretor(a)', 'Nutricionista', 'Fornecedor'],
    falas: [
      'Estoque organizado em estrados, longe da parede, com o que vence primeiro na frente.',
      'Caixa de feijão direto no chão e tela da janela rasgada. Precisa de manutenção.',
      'Carne descongelando na pia desde cedo e geladeira a 9 graus. Risco para os alunos.',
      'Merendeiras de touca e uniforme, verduras de molho na água clorada. Tudo em ordem.',
    ],
    fonte: 'Manual de controle de qualidade da alimentação escolar, Secretaria da Educação da Bahia',
  },
  {
    id: 'transporte', nome: 'Transporte escolar', curto: 'Transporte', sub: 'Autorização, veículo e condutor', icone: 'onibus', blocos: 'pontos do veículo', cor: '#CA8A04',
    siglas: ['SEMED'],
    itens: ['Autorização e documentos', 'Faixa e identificação', 'Cintos e lotação', 'Tacógrafo e luzes', 'Condutor'],
    conferencia: [
      { id: 'autorizacao', t: 'A autorização do Detran está afixada dentro do veículo, com a lotação à vista?' },
      { id: 'semestral', t: 'A inspeção semestral de segurança está em dia?' },
      { id: 'faixa', t: 'Tem a faixa de 40 cm com a palavra ESCOLAR nas laterais e na traseira?' },
      { id: 'cinto', t: 'Há um cinto de segurança para cada banco?' },
      { id: 'lotacao', t: 'O número de alunos fica dentro da lotação do fabricante?' },
      { id: 'tacografo', t: 'O registrador de velocidade e tempo está instalado e inviolado?' },
      { id: 'condutor', t: 'O condutor tem mais de 21 anos, CNH D, curso especializado e nenhuma infração grave em 12 meses?' },
    ],
    ficha: {
      titulo: 'Dados do veículo',
      campos: [
        { id: 'placa', rotulo: 'Placa', tipo: 'texto', dica: 'Ex.: QWE-1A23' },
        { id: 'bordo', rotulo: 'Alunos a bordo', tipo: 'texto', dica: 'Ex.: 18 de 20 lugares' },
        { id: 'resultado', rotulo: 'Resultado', tipo: 'opcoes', opcoes: ['Liberado', 'Liberado com ajuste', 'Retirado de circulação'], ruim: ['Liberado com ajuste', 'Retirado de circulação'] },
      ],
    },
    quem: ['Condutor(a)', 'Monitor(a)', 'Diretor(a)', 'Responsável de aluno'],
    falas: [
      'Autorização afixada atrás do motorista, faixa escolar nas laterais e um cinto por banco.',
      'Dois cintos quebrados no fundo do ônibus e luz traseira apagada. Precisa de ajuste.',
      'Van com vinte e quatro alunos para vinte lugares e sem tacógrafo. Risco para as crianças.',
    ],
    fonte: 'Código de Trânsito Brasileiro, artigos 136 a 139',
    alvo: 'ponto',
  },

  // ------------------------------------------------------------------ Infraestrutura
  {
    id: 'medicao', nome: 'Medição para pagamento', curto: 'Medição', sub: 'Quantidade e qualidade medidas em campo', icone: 'regua', blocos: 'itens medidos', cor: '#B45309',
    siglas: ['SEMINFRA'],
    itens: ['Serviços do período', 'Quantitativos em campo', 'Ensaios e testes', 'Notas e documentos'],
    conferencia: [
      { id: 'edital', t: 'Quantidade, qualidade, prazo e modo de execução batem com o edital?' },
      { id: 'campo', t: 'Os quantitativos foram medidos em campo, com memória de cálculo, e não só pela planilha da empresa?' },
      { id: 'ensaios', t: 'Os ensaios e testes que a norma técnica exige foram feitos?' },
      { id: 'metas', t: 'As metas e o nível mínimo de serviço foram cumpridos, sem caso de glosa?' },
      { id: 'registro', t: 'As ocorrências do período estão anotadas no registro da fiscalização?' },
    ],
    ficha: {
      titulo: 'Boletim de medição',
      campos: [
        { id: 'periodo', rotulo: 'Período medido', tipo: 'texto', dica: 'Ex.: 1 a 30 de novembro' },
        { id: 'fisico', rotulo: 'Avanço físico acumulado', tipo: 'escala', sufixo: '%' },
        { id: 'parecer', rotulo: 'Parecer', tipo: 'opcoes', opcoes: ['Atestar', 'Atestar com glosa', 'Não atestar'], ruim: ['Atestar com glosa', 'Não atestar'] },
      ],
    },
    quem: ['Fiscal técnico', 'Engenheiro(a) da empresa', 'Gestor(a) do contrato', 'Encarregado(a)'],
    falas: [
      'Meio-fio medido em campo: 412 metros, igual ao boletim da empresa. Ensaio de compactação entregue.',
      'Planilha da empresa diz 900 metros de calçada, medimos 760. Divergência para glosa.',
      'Sem o ensaio do concreto do lote três. Não dá para atestar esse item agora.',
    ],
    fonte: 'TCU, Licitações e Contratos: fiscalização técnica e recebimento provisório (Lei 14.133/2021)',
  },
  {
    id: 'recebimento', nome: 'Recebimento de obra', curto: 'Recebimento', sub: 'Termo só com tudo conferido', icone: 'selo', blocos: 'pontos da entrega', cor: '#0F766E',
    siglas: ['SEMINFRA'],
    itens: ['Conformidade com o projeto', 'Defeitos e pendências', 'Ensaios e certificações', 'Notas e documentação'],
    conferencia: [
      { id: 'exigencias', t: 'Todas as exigências técnicas do contrato foram cumpridas?' },
      { id: 'corrigido', t: 'As faltas e defeitos notificados foram corrigidos no prazo dado?' },
      { id: 'inmetro', t: 'Se o edital pede, há certificação de organismo acreditado pelo Inmetro?' },
      { id: 'notas', t: 'Notas fiscais e documentos de pagamento conferidos antes do ateste?' },
      { id: 'acesso', t: 'A empresa deu acesso a todo o objeto para a vistoria?' },
    ],
    ficha: {
      titulo: 'Termo de recebimento',
      campos: [
        { id: 'tipo', rotulo: 'Recebimento', tipo: 'opcoes', opcoes: ['Provisório', 'Definitivo'] },
        { id: 'resultado', rotulo: 'Resultado', tipo: 'opcoes', opcoes: ['Recebido', 'Recebido com ressalvas', 'Rejeitado'], ruim: ['Recebido com ressalvas', 'Rejeitado'] },
        { id: 'prazo', rotulo: 'Prazo para corrigir', tipo: 'texto', dica: 'Ex.: 15 dias para refazer as calçadas' },
      ],
    },
    quem: ['Fiscal técnico', 'Gestor(a) do contrato', 'Engenheiro(a) da empresa', 'Comissão de recebimento'],
    falas: [
      'Praça entregue conforme o projeto, bancos e iluminação funcionando, notas conferidas.',
      'Duas pendências da última notificação ainda abertas: pintura do gradil e uma luminária.',
      'Calçada com rachadura em todo o trecho norte e piso tátil faltando. Rejeitar até corrigir.',
    ],
    fonte: 'TCU, Licitações e Contratos: fiscalização técnica e recebimento provisório (Lei 14.133/2021)',
  },
  {
    id: 'drenagem', nome: 'Drenagem antes das chuvas', curto: 'Drenagem', sub: 'Bocas de lobo, grelhas, galerias e canais', icone: 'gota', blocos: 'pontos de drenagem', cor: '#0369A1',
    siglas: ['SEMINFRA'],
    itens: ['Bocas de lobo', 'Grelhas', 'Galerias e tubulação', 'Canal ou córrego', 'Encosta e área de risco'],
    conferencia: [
      { id: 'bocas', t: 'As bocas de lobo do trecho estão limpas, sem lixo nem areia?' },
      { id: 'grelhas', t: 'As grelhas estão inteiras e no lugar?' },
      { id: 'tubulacao', t: 'A tubulação está desobstruída, com a água correndo?' },
      { id: 'corrego', t: 'O canal ou córrego está limpo, com as margens capinadas?' },
      { id: 'lixo', t: 'Não há lixo solto que a chuva possa levar para as galerias?' },
      { id: 'risco', t: 'A área de risco mais próxima já teve vistoria técnica?' },
    ],
    ficha: {
      titulo: 'Situação do trecho',
      campos: [
        { id: 'resultado', rotulo: 'Para a chuva, o trecho está', tipo: 'opcoes', opcoes: ['Pronto', 'Precisa de limpeza', 'Com risco de alagar'], ruim: ['Precisa de limpeza', 'Com risco de alagar'] },
        { id: 'retirado', rotulo: 'Resíduo retirado', tipo: 'texto', dica: 'Ex.: 3 caçambas' },
      ],
    },
    quem: ['Encarregado(a)', 'Morador(a)', 'Defesa Civil', 'Fiscal'],
    falas: [
      'Bocas de lobo da rua limpas nesta semana, grelhas inteiras e água correndo.',
      'Duas grelhas faltando e areia acumulada na boca de lobo da esquina. Precisa de limpeza.',
      'Galeria entupida e canal com entulho até a metade. Risco de alagar com a primeira chuva forte.',
    ],
    fonte: 'Prefeitura de Belo Horizonte, ações do período chuvoso 2026-2027',
    alvo: 'ponto',
  },

  // ------------------------------------------------------------------ Assistência social
  {
    id: 'cras', nome: 'Unidade CRAS', curto: 'CRAS', sub: 'Espaços do PAIF, acesso e equipe', icone: 'cras', blocos: 'espaços', cor: '#9333EA',
    siglas: ['SEMDES'],
    itens: ['Recepção', 'Sala de atendimento', 'Sala de grupos', 'Coordenação e almoxarifado', 'Copa e sanitários'],
    conferencia: [
      { id: 'paif', t: 'O PAIF está sendo ofertado nesta unidade?' },
      { id: 'multiuso', t: 'A sala de grupos comporta as atividades coletivas, de até 30 pessoas?' },
      { id: 'sanitario', t: 'Há ao menos um sanitário acessível?' },
      { id: 'rota', t: 'Há entrada acessível e caminho acessível até o atendimento?' },
      { id: 'equipe', t: 'Assistente social e psicólogo da equipe de referência estão no local?' },
    ],
    ficha: {
      titulo: 'Atendimento do dia',
      campos: [
        { id: 'familias', rotulo: 'Famílias atendidas', tipo: 'texto', dica: 'Ex.: 23 famílias até agora' },
        { id: 'espera', rotulo: 'Espera na recepção', tipo: 'opcoes', opcoes: ['Sem espera', 'Espera razoável', 'Espera longa'], ruim: ['Espera longa'] },
      ],
    },
    quem: ['Coordenação', 'Assistente social', 'Psicólogo(a)', 'Família atendida'],
    falas: [
      'Recepção organizada, sala de grupos com oficina de mães acontecendo. Atendimento fluindo.',
      'Sala de atendimento sem porta, a conversa com a família é ouvida da recepção. Precisa de manutenção.',
      'Sanitário acessível trancado e servindo de depósito. Cadeirante sem banheiro na unidade.',
    ],
    fonte: 'MDS, CRAS: a melhoria da estrutura física para o aprimoramento dos serviços (2009)',
  },
  {
    id: 'acolhimento', nome: 'Acolhimento institucional', curto: 'Acolhimento', sub: 'Capacidade, equipe, prontuários e PIA', icone: 'abrigo', blocos: 'pontos do serviço', cor: '#DB2777',
    siglas: ['SEMDES'],
    itens: ['Documentos do serviço', 'Capacidade e acolhidos', 'Equipe e cuidadores', 'Prontuários e PIA', 'Família e rede'],
    conferencia: [
      { id: 'capacidade', t: 'O número de acolhidos respeita o máximo: 20 no abrigo, 10 na casa-lar?' },
      { id: 'cuidadores', t: 'Há 1 educador ou cuidador para até 10 acolhidos por turno (menos se houver demandas específicas)?' },
      { id: 'tecnica', t: 'A equipe técnica tem 2 profissionais para até 20 acolhidos, com 30 horas semanais?' },
      { id: 'registros', t: 'O serviço tem inscrição no CMDCA e no CMAS, vistoria dos Bombeiros e alvará sanitário?' },
      { id: 'ppp', t: 'O Projeto Político-Pedagógico existe e está em uso?' },
      { id: 'pia', t: 'Cada acolhido tem guia de acolhimento e prontuário com PIA atualizado?' },
      { id: 'permanencia', t: 'Ninguém está acolhido há mais de 18 meses sem justificativa no processo?' },
    ],
    ficha: {
      titulo: 'Números do serviço',
      campos: [
        { id: 'tipo', rotulo: 'Modalidade', tipo: 'opcoes', opcoes: ['Abrigo institucional', 'Casa-lar'] },
        { id: 'acolhidos', rotulo: 'Acolhidos hoje', tipo: 'texto', dica: 'Ex.: 14 acolhidos' },
        { id: 'semvisita', rotulo: 'Sem visita da família', tipo: 'texto', dica: 'Ex.: 3 acolhidos' },
      ],
    },
    quem: ['Coordenação', 'Equipe técnica', 'Cuidador(a)', 'Conselho Tutelar'],
    falas: [
      'Catorze acolhidos para vinte vagas, dois cuidadores no turno e prontuários organizados.',
      'Três prontuários sem o relatório trimestral e PIA de um adolescente desatualizado.',
      'Um cuidador sozinho com dezesseis acolhidos à noite, dois deles bebês. Risco para as crianças.',
    ],
    fonte: 'MPCE, guia de orientações para inspeção nos serviços de acolhimento (2024)',
  },
  {
    id: 'beneficios', nome: 'Benefícios eventuais', curto: 'Benefícios', sub: 'Natalidade, funeral, vulnerabilidade e calamidade', icone: 'caixa', blocos: 'pontos da entrega', cor: '#EA580C',
    siglas: ['SEMDES'],
    itens: ['Critérios à vista', 'Atendimento', 'Estoque dos benefícios', 'Registro das entregas'],
    conferencia: [
      { id: 'criterios', t: 'Os critérios para receber o benefício estão divulgados ao público?' },
      { id: 'contrapartida', t: 'O benefício é entregue sem exigir contrapartida ou contribuição?' },
      { id: 'vexatoria', t: 'O atendimento dispensa comprovações complexas ou vexatórias de pobreza?' },
      { id: 'funeral', t: 'O auxílio por morte cobre urna, velório e sepultamento quando a família precisa?' },
      { id: 'calamidade', t: 'Há atendimento previsto para vítimas de calamidade pública?' },
    ],
    ficha: {
      titulo: 'Entregas do dia',
      campos: [
        { id: 'tipo', rotulo: 'Benefício mais entregue', tipo: 'opcoes', opcoes: ['Natalidade', 'Funeral', 'Vulnerabilidade temporária', 'Calamidade pública'] },
        { id: 'quantas', rotulo: 'Quantas entregas', tipo: 'texto', dica: 'Ex.: 9 cestas e 2 auxílios natalidade' },
      ],
    },
    quem: ['Coordenação', 'Técnico(a) de referência', 'Família atendida', 'Almoxarife'],
    falas: [
      'Critérios afixados na recepção, entregas anotadas por família e estoque conferido.',
      'Estoque de enxoval de natalidade acabando, só cinco kits para o mês. Precisa de reposição.',
      'Família teve o benefício negado por não levar comprovante de renda. Isso não pode ser exigido assim.',
    ],
    fonte: 'Decreto federal 6.307/2007 (benefícios eventuais da assistência social)',
  },

  // ------------------------------------------------------------------ Limpeza urbana
  {
    id: 'coleta', nome: 'Coleta e varrição', curto: 'Coleta', sub: 'Roteiro, horário, equipe e caminhão', icone: 'caminhao', blocos: 'pontos do roteiro', cor: '#65A30D',
    siglas: ['ALURB'],
    itens: ['Roteiro e horário', 'Equipe e EPI', 'Caminhão compactador', 'Varrição e sarjeta', 'Lixo deixado na rua'],
    conferencia: [
      { id: 'horario', t: 'A coleta passou no horário do turno, sem atraso?' },
      { id: 'roteiro', t: 'O caminhão seguiu o itinerário previsto, sem pular rua?' },
      { id: 'epi', t: 'A equipe estava de uniforme e usando os EPI?' },
      { id: 'portas', t: 'O caminhão tem a identificação da empresa e o 0800 de reclamações nas portas?' },
      { id: 'gps', t: 'O rastreamento por GPS do caminhão está funcionando?' },
      { id: 'rua', t: 'O lixo fora dos recipientes foi recolhido, sem nada derramado na rua?' },
      { id: 'varricao', t: 'Passeio e sarjeta foram varridos na frequência do contrato?' },
    ],
    ficha: {
      titulo: 'Turno conferido',
      campos: [
        { id: 'turno', rotulo: 'Turno', tipo: 'opcoes', opcoes: ['Diurno, 7h às 15h20', 'Noturno, 19h às 3h20'] },
        { id: 'placa', rotulo: 'Placa do caminhão', tipo: 'texto', dica: 'Ex.: QWE-1A23' },
        { id: 'resultado', rotulo: 'Serviço', tipo: 'opcoes', opcoes: ['Conforme', 'Com falhas', 'Não executado'], ruim: ['Com falhas', 'Não executado'] },
      ],
    },
    quem: ['Encarregado(a)', 'Motorista', 'Gari', 'Morador(a)'],
    falas: [
      'Coleta passou às 7h40, equipe de uniforme e luvas, rua limpa depois da passagem.',
      'Caminhão sem o 0800 na porta e garis sem luva. Coleta atrasada uma hora.',
      'Três ruas do roteiro sem coleta desde segunda, lixo espalhado e chorume na sarjeta.',
    ],
    fonte: 'Termo de referência da SLUM Maceió para coleta e transporte de resíduos (itens 7.2, 7.16 e 13.1)',
    alvo: 'ponto',
  },

  {
    id: 'descarte', nome: 'Descarte irregular', curto: 'Descarte', sub: 'Entulho, terreno baldio, queima e Ecoponto', icone: 'entulho', blocos: 'pontos do descarte', cor: '#A16207',
    siglas: ['ALURB'],
    itens: ['Ponto de descarte', 'Entulho de obra', 'Terreno baldio', 'Queima e óleo', 'Ecoponto da região'],
    conferencia: [
      { id: 'via', t: 'Calçada, rua, boca de lobo e canal estão sem lixo jogado?' },
      { id: 'contido', t: 'O entulho da obra fica contido no próprio local até ser levado, sem ocupar a via?' },
      { id: 'destino', t: 'A obra comprova que leva o entulho para um local autorizado?' },
      { id: 'terreno', t: 'O terreno baldio está limpo, drenado e com muro ou cerca?' },
      { id: 'queima', t: 'O local está sem queima de lixo a céu aberto?' },
      { id: 'oleo', t: 'A via e a água estão sem óleo, graxa, tinta ou combustível derramado?' },
      { id: 'ecoponto', t: 'A região administrativa tem Ecoponto de entulho funcionando?' },
    ],
    ficha: {
      titulo: 'Ponto conferido',
      campos: [
        { id: 'tipo', rotulo: 'O que foi jogado', tipo: 'opcoes', opcoes: ['Lixo de casa', 'Entulho de obra', 'Óleo ou tinta', 'Nada'] },
        { id: 'volume', rotulo: 'Volume aproximado', tipo: 'texto', dica: 'Ex.: cerca de 2 m³' },
        { id: 'resultado', rotulo: 'Situação', tipo: 'opcoes', opcoes: ['Sem descarte', 'Descarte pequeno', 'Descarte grave'], ruim: ['Descarte pequeno', 'Descarte grave'] },
      ],
    },
    quem: ['Fiscal da ALURB', 'Morador(a)', 'Responsável pela obra', 'Dono(a) do terreno'],
    falas: [
      'Ponto limpo depois do mutirão, calçada e boca de lobo sem lixo.',
      'Entulho de reforma ocupando metade da calçada, sem caçamba. A obra não mostrou para onde leva.',
      'Terreno baldio sem muro, com lixo queimando e chorume descendo para o canal.',
    ],
    fonte: 'Código de Limpeza Urbana de Maceió, Lei municipal 6.933/2019 (arts. 18, 28, 30 e 57)',
    alvo: 'ponto',
  },

  // ------------------------------------------------------------------ Saúde
  {
    id: 'farmacia', nome: 'Farmácia e almoxarifado', curto: 'Farmácia', sub: 'Temperatura, validade, controlados e estoque', icone: 'pilula', blocos: 'pontos do estoque', cor: '#0891B2',
    siglas: ['SMS'],
    itens: ['Recebimento', 'Sala do estoque', 'Geladeira de termolábeis', 'Controlados', 'Registros e inventário'],
    conferencia: [
      { id: 'sala', t: 'A sala fica entre 15 °C e 30 °C, com umidade entre 40% e 70%, medidas por termômetro e higrômetro?' },
      { id: 'geladeira', t: 'A geladeira está entre 2 °C e 8 °C, com registro diário e só medicamentos dentro?' },
      { id: 'pilhas', t: 'Nada direto no chão, longe de parede e teto, e pilhas de até 1,5 m?' },
      { id: 'vence', t: 'O que vence primeiro sai primeiro, separado por lote e validade?' },
      { id: 'validade23', t: 'Os produtos chegam com pelo menos dois terços da validade?' },
      { id: 'controlados', t: 'Controlados em sala ou armário trancado, só com acesso autorizado e livro em dia?' },
      { id: 'inventario', t: 'Entradas e saídas registradas, com contagem por amostra e inventário a cada seis meses?' },
    ],
    ficha: {
      titulo: 'Leitura do estoque',
      campos: [
        { id: 'tsala', rotulo: 'Temperatura da sala', tipo: 'texto', dica: 'Ex.: 26 °C' },
        { id: 'tgeladeira', rotulo: 'Temperatura da geladeira', tipo: 'texto', dica: 'Ex.: 5 °C' },
        { id: 'vencidos', rotulo: 'Vencidos', tipo: 'opcoes', opcoes: ['Nenhum', 'Separados', 'Misturados ao estoque'], ruim: ['Misturados ao estoque'] },
      ],
    },
    quem: ['Farmacêutico(a)', 'Almoxarife', 'Coordenação', 'Auxiliar de farmácia'],
    falas: [
      'Sala a 24 graus, estoque em estrados e o que vence primeiro na frente. Livro de controlados em dia.',
      'Mapa de temperatura da geladeira com falta de registro em três dias. Precisa de manutenção na rotina.',
      'Ar-condicionado parado, termômetro marcando 33 graus e insulina fora da geladeira. Risco de perda.',
    ],
    fonte: 'Prefeitura de São Paulo, manual de almoxarifado da Saúde',
  },
  {
    id: 'endemias', nome: 'Combate à dengue', curto: 'Dengue', sub: 'Imóvel por imóvel: depósitos e focos', icone: 'mosquito', blocos: 'grupos de depósito', cor: '#E11D48',
    siglas: ['SMS'],
    itens: ['Caixas d\'água (A1 e A2)', 'Vasos, ralos e calhas (B e C)', 'Pneus e lixo (D1 e D2)', 'Plantas e ocos (E)'],
    conferencia: [
      { id: 'acesso', t: 'O imóvel foi visitado, sem ficar fechado nem haver recusa?' },
      { id: 'eliminados', t: 'Os criadouros que dava para eliminar foram eliminados na hora?' },
      { id: 'larvicida', t: 'O larvicida ficou só onde o depósito não pôde ser eliminado?' },
      { id: 'orientacao', t: 'Os moradores receberam orientação para manter o imóvel sem criadouros?' },
      { id: 'ciclo', t: 'A visita está dentro do ciclo de 60 dias deste imóvel?' },
    ],
    ficha: {
      titulo: 'Boletim do imóvel',
      campos: [
        { id: 'imovel', rotulo: 'Tipo de imóvel', tipo: 'opcoes', opcoes: ['Residência', 'Comércio', 'Terreno baldio', 'Ponto estratégico'] },
        { id: 'situacao', rotulo: 'Situação', tipo: 'opcoes', opcoes: ['Visitado', 'Fechado: agendar', 'Recusa: acionar a vigilância'], ruim: ['Fechado: agendar', 'Recusa: acionar a vigilância'] },
        { id: 'foco', rotulo: 'Foco', tipo: 'opcoes', opcoes: ['Sem foco', 'Com foco'], ruim: ['Com foco'] },
      ],
    },
    quem: ['Agente de endemias', 'Morador(a)', 'Agente de saúde', 'Responsável do imóvel'],
    falas: [
      'Caixa d água tampada e calhas limpas. Sem foco no imóvel, moradora orientada.',
      'Pratinho de planta com água parada no quintal, eliminado na hora. Ralo do banheiro sem tela.',
      'Pneus acumulados no fundo do terreno com larvas em quatro deles. Foco confirmado.',
    ],
    fonte: 'Ministério da Saúde, Diretrizes nacionais para prevenção e controle das arboviroses urbanas (2025)',
    alvo: 'ponto',
  },

  // ------------------------------------------------------------------ Em qualquer secretaria
  {
    id: 'terceirizado', nome: 'Contrato terceirizado', curto: 'Terceirizado', sub: 'Postos x efetivo, faltas, EPI e pagamentos', icone: 'cracha', blocos: 'pontos do contrato', cor: '#4F46E5',
    siglas: 'todas',
    itens: ['Postos e efetivo', 'Faltas e substituições', 'Equipamentos e EPI', 'Qualidade do serviço', 'Salários e benefícios'],
    conferencia: [
      { id: 'efetivo', t: 'O número de pessoas por função no local bate com o contrato?' },
      { id: 'escala', t: 'Os terceirizados presentes cumprem o horário da escala?' },
      { id: 'cobertura', t: 'Faltas e férias estão cobertas, sem posto vazio?' },
      { id: 'epi', t: 'A empresa fornece os EPI e os equipamentos previstos?' },
      { id: 'preposto', t: 'O preposto da empresa está acessível para receber as correções?' },
      { id: 'pagamentos', t: 'Salário, vale-transporte e vale-alimentação do mês passado foram pagos?' },
    ],
    ficha: {
      titulo: 'Contagem de postos',
      campos: [
        { id: 'previstos', rotulo: 'Postos no contrato', tipo: 'texto', dica: 'Ex.: 12 postos' },
        { id: 'presentes', rotulo: 'Presentes agora', tipo: 'texto', dica: 'Ex.: 10 presentes' },
        { id: 'imr', rotulo: 'Qualidade do mês (IMR)', tipo: 'opcoes', opcoes: ['Dentro da meta', 'Abaixo da meta: cabe glosa'], ruim: ['Abaixo da meta: cabe glosa'] },
      ],
    },
    quem: ['Fiscal do contrato', 'Preposto da empresa', 'Terceirizado(a)', 'Gestor(a) do local'],
    falas: [
      'Doze postos no contrato, doze pessoas presentes e uniformizadas. Preposto atendeu na hora.',
      'Dois postos de limpeza vazios desde segunda, sem substituição. Desconto a apurar.',
      'Vigilantes dizem que o salário de outubro atrasou e o vale-transporte não foi pago.',
    ],
    fonte: 'Ministério da Gestão, manual operacional de gestão e fiscalização contratual (gov.br/compras)',
  },
  {
    id: 'acessibilidade', nome: 'Acessibilidade', curto: 'Acessível', sub: 'Rampa, corrimão, piso tátil e sanitário', icone: 'acesso', blocos: 'pontos de acesso', cor: '#2563EB',
    siglas: 'todas',
    itens: ['Entrada e rampa', 'Corrimãos e patamares', 'Piso tátil e sinalização', 'Sanitário acessível', 'Balcão de atendimento'],
    conferencia: [
      { id: 'rampa', t: 'A rampa tem no máximo 8,33% de inclinação e pelo menos 1,20 m de largura?' },
      { id: 'corrimao', t: 'Há corrimão dos dois lados, em duas alturas: 0,92 m e 0,70 m?' },
      { id: 'patamar', t: 'Há patamar de pelo menos 1,20 m no início e no fim da rampa?' },
      { id: 'tatil', t: 'Há piso tátil de alerta antes e depois da rampa, em cor contrastante?' },
      { id: 'giro', t: 'O sanitário acessível permite girar a cadeira (círculo de 1,50 m) e tem área de transferência de 0,80 m por 1,20 m?' },
      { id: 'balcao', t: 'O atendimento tem um trecho de bancada entre 0,75 m e 0,85 m de altura?' },
    ],
    ficha: {
      titulo: 'Medidas tiradas',
      campos: [
        { id: 'inclinacao', rotulo: 'Inclinação medida', tipo: 'texto', dica: 'Ex.: 9% na rampa da entrada' },
        { id: 'resultado', rotulo: 'O local é', tipo: 'opcoes', opcoes: ['Acessível', 'Acessível com ajustes', 'Sem rota acessível'], ruim: ['Acessível com ajustes', 'Sem rota acessível'] },
      ],
    },
    quem: ['Gestor(a) do local', 'Pessoa com deficiência', 'Servidor(a)', 'Engenheiro(a)'],
    falas: [
      'Rampa da entrada com corrimão nos dois lados e piso tátil no começo e no fim.',
      'Corrimão só de um lado e sem a altura mais baixa. Precisa de manutenção para ficar acessível.',
      'Entrada só por escada, sem rampa, e banheiro acessível servindo de depósito. Cadeirante não entra.',
    ],
    fonte: 'ABNT NBR 9050 (rampas, corrimãos, áreas de giro e de transferência)',
  },
  {
    id: 'incendio', nome: 'Prevenção de incêndio', curto: 'Incêndio', sub: 'Extintores, sinalização, saídas e AVCB', icone: 'chama', blocos: 'pontos de proteção', cor: '#C2410C',
    siglas: 'todas',
    itens: ['Extintores', 'Hidrantes', 'Sinalização', 'Saídas de emergência', 'Auto de vistoria dos Bombeiros'],
    conferencia: [
      { id: 'extintor', t: 'Os extintores estão carregados, lacrados e em perfeito estado, prontos para uso?' },
      { id: 'visivel', t: 'Os extintores ficam em local visível e com acesso livre?' },
      { id: 'hidrante', t: 'Onde há hidrante, o registro fica a 1,20 m do piso e alcança até 30 m do ponto mais distante?' },
      { id: 'sinal', t: 'Saídas, escadas, rampas e corredores têm sinalização fotoluminescente?' },
      { id: 'pavimento', t: 'Em prédio de mais de um andar, cada pavimento está identificado?' },
      { id: 'saida', t: 'As saídas de emergência estão livres e destrancadas?' },
      { id: 'avcb', t: 'O AVCB, ou o Auto de Conformidade do processo simplificado, está válido?' },
    ],
    ficha: {
      titulo: 'Contagem de extintores',
      campos: [
        { id: 'total', rotulo: 'Extintores no prédio', tipo: 'texto', dica: 'Ex.: 8 extintores' },
        { id: 'vencidos', rotulo: 'Vencidos ou sem lacre', tipo: 'texto', dica: 'Ex.: 2 vencidos' },
        { id: 'resultado', rotulo: 'Proteção', tipo: 'opcoes', opcoes: ['Conforme', 'Com pendências', 'Sem proteção'], ruim: ['Com pendências', 'Sem proteção'] },
      ],
    },
    quem: ['Brigadista', 'Gestor(a) do local', 'Vigilante', 'Servidor(a)'],
    falas: [
      'Extintores lacrados e carregados, saídas sinalizadas e AVCB dentro da validade.',
      'Extintor do corredor atrás de cadeiras empilhadas e placa de saída apagada.',
      'Saída de emergência trancada com cadeado e nenhum extintor no pavimento de cima. Risco grave.',
    ],
    fonte: 'Corpo de Bombeiros de Alagoas, Portaria CBMAL 178/2013 (arts. 8, 9, 15, 25, 37, 38, 53, 57 a 60) e Lei estadual 7.456/2013',
  },
  // ------------------------------------------------------------------ Vigilância Sanitária (dono 11/12): qualquer estabelecimento da cidade
  // Escolhe-se primeiro o tipo de estabelecimento; cada um tem o seu roteiro e todos fecham no mesmo termo da inspeção.
  {
    id: 'visa-alimentos', nome: 'Vigilância Sanitária · Alimentação', curto: 'Alimentação', sub: 'Restaurante, lanchonete, padaria e cantina', icone: 'talher', blocos: 'pontos da inspeção', cor: '#0E9384',
    siglas: ['SMS'], alvo: 'estabelecimento', segmento: 'alimentos',
    itens: ['Licença e documentos', 'Manipuladores', 'Cozinha e lavatório', 'Temperatura dos alimentos', 'Pragas, água e lixo'],
    conferencia: [
      { id: 'licenca', t: 'A licença sanitária está válida e à vista?' },
      { id: 'manual', t: 'Há Manual de Boas Práticas e POP assinados, e o responsável tem curso de boas práticas?' },
      { id: 'manipulador', t: 'Os manipuladores estão de uniforme limpo, cabelo protegido e sem adornos?' },
      { id: 'lavatorio', t: 'Há lavatório só para as mãos na área de preparo, com sabonete antisséptico e papel?' },
      { id: 'temperatura', t: 'A comida quente fica acima de 60 °C e a geladeira tem a temperatura registrada?' },
      { id: 'pragas', t: 'Sem sinal de pragas, com controle por empresa especializada e telas nas aberturas?' },
      { id: 'agua', t: 'O reservatório é tampado e foi limpo nos últimos seis meses, com registro?' },
      { id: 'lixo', t: 'As lixeiras da cozinha têm tampa que abre sem usar a mão?' },
    ],
    ficha: TERMO_VISA,
    quem: ['Proprietário(a)', 'Responsável pela cozinha', 'Manipulador(a)', 'Cliente'],
    falas: [
      'Cozinha limpa, equipe de touca e uniforme, geladeira com planilha de temperatura em dia.',
      'Lavatório da cozinha sem papel toalha e lixeira sem tampa. Manual de Boas Práticas desatualizado.',
      'Baratas na despensa, carne descongelando na pia e reservatório sem tampa.',
    ],
    fonte: 'Anvisa RDC 216/2004 (itens 4.1 a 4.12), Decreto municipal 9.991/2025 e Lei federal 6.437/1977',
  },
  {
    id: 'visa-farmacia', nome: 'Vigilância Sanitária · Farmácia e drogaria', curto: 'Drogaria', sub: 'Farmacêutico, controlados, validade e serviços', icone: 'pilula', blocos: 'pontos da inspeção', cor: '#0E9384',
    siglas: ['SMS'], alvo: 'estabelecimento', segmento: 'farmacia',
    itens: ['Licença e cartaz', 'Farmacêutico', 'Estoque e temperatura', 'Controlados', 'Sala de serviços', 'Resíduos'],
    conferencia: [
      { id: 'licenca', t: 'A licença sanitária e a certidão de regularidade estão à vista do público?' },
      { id: 'farmaceutico', t: 'Há farmacêutico, ou o substituto, presente durante todo o horário?' },
      { id: 'geladeira', t: 'A temperatura da geladeira é registrada todos os dias?' },
      { id: 'chao', t: 'Nada fica direto no chão, encostado na parede ou no teto?' },
      { id: 'controlados', t: 'Os controlados ficam trancados, sob guarda do farmacêutico?' },
      { id: 'vencidos', t: 'Vencidos e avariados estão separados da área de venda e identificados?' },
      { id: 'sala', t: 'Pressão, glicemia e furo de orelha são feitos em sala separada, com pia, sabonete e papel?' },
      { id: 'residuos', t: 'Há plano de resíduos (PGRSS) e caixa para perfurocortantes?' },
    ],
    ficha: TERMO_VISA,
    quem: ['Farmacêutico(a)', 'Proprietário(a)', 'Balconista', 'Cliente'],
    falas: [
      'Farmacêutica presente, controlados no armário trancado, geladeira com registro diário.',
      'Sala de serviços sem papel toalha e dois vencidos ainda na prateleira. Ajuste pedido.',
      'Sem farmacêutico no turno da noite e controlados soltos no balcão.',
    ],
    fonte: 'Anvisa RDC 44/2009 (arts. 2, 3, 15, 35 a 38, 73 e 97) e Decreto municipal 9.991/2025',
  },
  {
    id: 'visa-beleza', nome: 'Vigilância Sanitária · Beleza e estética', curto: 'Beleza', sub: 'Salão, barbearia, manicure e estética', icone: 'tesoura', blocos: 'pontos da inspeção', cor: '#0E9384',
    siglas: ['SMS'], alvo: 'estabelecimento', segmento: 'beleza',
    itens: ['Licença', 'Esterilização', 'Descartáveis', 'Higiene das mãos', 'Produtos', 'Resíduos'],
    conferencia: [
      { id: 'licenca', t: 'O termo de licenciamento sanitário está à vista?' },
      { id: 'esteril', t: 'Alicates, tesouras e pinças vão para estufa ou autoclave com termômetro?' },
      { id: 'kit', t: 'Os kits esterilizados têm data e são abertos na frente do cliente?' },
      { id: 'descartavel', t: 'Lâminas, lixas e espátulas são de uso único?' },
      { id: 'toalha', t: 'Toalhas e lençóis são trocados a cada cliente?' },
      { id: 'maos', t: 'Há sabonete líquido e papel toalha para lavar as mãos?' },
      { id: 'produtos', t: 'Os produtos têm registro na Anvisa, estão na validade e sem formol adicionado?' },
      { id: 'perfuro', t: 'As lâminas usadas vão para caixa rígida e as lixeiras têm pedal?' },
    ],
    ficha: TERMO_VISA,
    quem: ['Proprietário(a)', 'Cabeleireiro(a)', 'Manicure', 'Cliente'],
    falas: [
      'Autoclave funcionando, kits com data e abertos na frente da cliente.',
      'Alicates guardados em estufa sem termômetro e toalha reaproveitada. Precisa de ajuste.',
      'Lâminas reaproveitadas e alicates sem esterilização, guardados numa gaveta.',
    ],
    fonte: 'Vigilância Sanitária de Maceió, orientações para salões de beleza, barbearias e estética; Decreto municipal 9.991/2025',
  },
  {
    id: 'visa-saude', nome: 'Vigilância Sanitária · Serviço de saúde', curto: 'Serviço de saúde', sub: 'Clínica, consultório, laboratório e unidade', icone: 'sanitaria', blocos: 'itens de inspeção', cor: '#0E9384',
    siglas: ['SMS'], alvo: 'estabelecimento', segmento: 'saude',
    itens: ['Licença e responsável técnico', 'Estrutura física e manutenção', 'Água, limpeza e controle de pragas', 'Medicamentos e vacinas', 'Esterilização de materiais', 'Resíduos de saúde'],
    conferencia: [
      { id: 'licenca', t: 'A licença sanitária está válida e à vista?' },
      { id: 'rt', t: 'Há responsável técnico identificado, com substituto?' },
      { id: 'frio', t: 'Onde há vacina ou remédio na geladeira, a temperatura é registrada e fica entre 2 °C e 8 °C?' },
      { id: 'validade', t: 'Medicamentos e insumos estão na validade, longe de calor e umidade?' },
      { id: 'pgrss', t: 'Os resíduos são separados por tipo, com plano (PGRSS) e coleta contratada?' },
      { id: 'agua', t: 'Limpeza do reservatório de água e controle de pragas têm comprovante em dia?' },
    ],
    ficha: TERMO_VISA,
    quem: ['Responsável técnico', 'Coordenação', 'Enfermagem', 'Paciente'],
    falas: [
      'Licença à vista, responsável técnico presente, autoclave com registro de cada ciclo.',
      'Geladeira sem planilha de temperatura desde segunda e lixeira de infectante sem tampa.',
      'Perfurocortantes em garrafa pet e sala de esterilização com infiltração.',
    ],
    fonte: 'Anvisa RDC 63/2011, 50/2002, 197/2017 e 222/2018; Decreto municipal 9.991/2025',
  },
  {
    id: 'visa-outro', nome: 'Vigilância Sanitária · Outro estabelecimento', curto: 'Outro', sub: 'Academia, hotel, creche, mercado e outros', icone: 'loja', blocos: 'pontos da inspeção', cor: '#0E9384',
    siglas: ['SMS'], alvo: 'estabelecimento', segmento: 'outro',
    itens: ['Licença e atividade', 'Instalações', 'Limpeza e resíduos', 'Pendências anteriores'],
    conferencia: [
      { id: 'licenca', t: 'A licença sanitária está válida e à vista?' },
      { id: 'atividade', t: 'A atividade que funciona no local é a mesma declarada na licença?' },
      { id: 'acesso', t: 'O responsável deu acesso e as informações pedidas pela fiscalização?' },
      { id: 'limpeza', t: 'As áreas estão limpas, sem acúmulo de lixo e sem sinais de pragas?' },
      { id: 'pendencia', t: 'O que foi apontado na última orientação foi corrigido no prazo de 30 dias?' },
    ],
    ficha: TERMO_VISA,
    quem: ['Proprietário(a)', 'Gerente', 'Funcionário(a)', 'Cliente'],
    falas: [
      'Licença válida e à vista, atividade igual à declarada, pendência da última visita corrigida.',
      'Licença vencida há dois meses e a pendência da última orientação ainda em ajuste.',
      'Funcionando como clínica com licença de baixo risco e o gerente negou acesso à sala dos fundos.',
    ],
    fonte: 'Decreto municipal 9.991/2025 (arts. 5, 11, 23 a 26) e Lei federal 6.437/1977',
  },
]

export const roteiroDe = (id: string) => ROTEIROS.find((r) => r.id === id)
/** Os tipos de estabelecimento da Vigilância Sanitária, na ordem da escolha. */
export const VISA = ROTEIROS.filter((r) => r.segmento)
export const ehRoteiro = (id: string): id is RoteiroId => ROTEIROS.some((r) => r.id === id)
