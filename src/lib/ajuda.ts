/*
 * Ajuda "?" (dono 07/12, Modelo A): cada cartão e função tem um "?" que abre um balão ao lado explicando.
 * Textos aprovados pelo dono no documento "Textos da ajuda (?)". Mudou lá, muda aqui.
 */
export const AJUDA: Record<string, string> = {
  inicio: 'Aqui ficam os trabalhos que você pode fazer: vistorias e os formulários que o ADM liberou para você. Toque no cartão para começar.',
  'f-insp': 'Começa a vistoria de uma unidade. Primeiro você escolhe a unidade, depois tira a foto de chegada.',
  'f-abrir': 'Abre um pedido de conserto. Diga o que é, onde fica e tire uma foto.',
  'f-res': 'Quando o conserto estiver feito, tire a foto do depois. O relatório mostra o antes e o depois lado a lado.',
  'f-vist': 'Vistorias de obras, serviços e fiscalizações (transporte, contratos). Só aparecem os tipos que o ADM liberou para você.',
  continuar: 'Volta para a vistoria que você deixou pela metade, do ponto em que parou. Nada se perde.',
  'nova-vistoria': 'Começa a vistoria de uma unidade. Primeiro você escolhe a unidade, depois tira a foto de chegada.',
  regiao: 'Mostra só as unidades da região escolhida, para achar mais rápido a que você vai vistoriar.',
  roteiro: 'Lista as unidades que você tem para visitar hoje, na ordem sugerida.',
  chegada: 'Tire uma foto do local com a câmera de trás. O app guarda data, hora e onde você está. Sem a localização ligada a vistoria não abre.',
  fora: 'Aparece quando você está a mais de 300 metros da unidade. A vistoria continua, mas o relatório mostra a distância.',
  ambiente: 'Cada parte da unidade (sala, cozinha, banheiro). Em cada uma, grave um áudio ou tire uma foto contando como está.',
  falar: 'Grave sua voz contando o que viu. A fala vira texto só quando você gerar o relatório.',
  foto: 'Tire fotos do ambiente. Toda foto sai com data, hora e endereço. Da segunda foto em diante, deslize para ver as outras.',
  escrever: 'Se preferir, escreva o que viu ou complete o que falou.',
  observacao: 'Espaço para o que vale para a unidade inteira, por voz ou por escrito.',
  'gerar-relatorio': 'Fecha a vistoria. A análise do time lê os áudios e as fotos e dá a nota de cada ambiente (Bom, Regular ou Péssimo). A nota do time é a que vale.',
  carimbo: 'Mostra quando e onde a foto foi tirada. Foto da galeria aparece marcada como "Foto da galeria".',
  rascunho: 'Enquanto você não gera o relatório, tudo fica salvo como rascunho e não gasta nada.',
  chamados: 'Problemas que precisam de conserto (vazamento, lâmpada, porta). Aqui você vê os abertos e quem está cuidando.',
  'novo-chamado': 'Abre um pedido de conserto. Diga o que é, onde fica e tire uma foto.',
  resolver: 'Quando o conserto estiver feito, tire a foto do depois. O relatório mostra o antes e o depois lado a lado.',
  formularios: 'Trabalhos de campo da sua equipe (ex.: dengue, busca ativa). Cada formulário é separado e só aparece se o ADM liberou.',
  'foto-entrada': 'Como na vistoria: foto do local com GPS antes de começar a preencher.',
  unidades: 'Todas as escolas, postos ou prédios do cliente, com endereço e situação.',
  'add-unidades': 'Coloque unidades novas de três jeitos: lendo um PDF, colando uma lista ou digitando uma por uma.',
  prontuario: 'A história da unidade: todas as vistorias e notas, do mais novo ao mais antigo.',
  mapa: 'Mostra no mapa onde estão as unidades em pior situação (cores mais fortes = mais problemas).',
  ranking: 'Lista as unidades da melhor para a pior nota.',
  pessimos: 'Mostra só os ambientes que receberam Péssimo, para agir primeiro neles.',
  relatorios: 'Baixa o relatório da vistoria, com fotos, carimbos e o brasão do cliente.',
  acessos: 'Para quem administra: convida pessoas e escolhe o que cada uma pode fazer.',
  brasao: 'O símbolo do cliente que sai nos relatórios. É trocado no Time ADM.',
  microfone: 'Se o app não conseguir gravar, toque aqui para ver o passo a passo de como liberar o microfone no seu aparelho.',
  instalar: 'Coloca o Time em Campo na tela inicial do celular, como um aplicativo.',
}
/** Atalhos da tela inicial da inspeção, pelo título. */
export const AJUDA_ATALHO: Record<string, string> = {
  'Nova vistoria': 'nova-vistoria', Ranking: 'ranking', 'Ambientes péssimos': 'pessimos', Relatórios: 'relatorios',
  'Cadastro de escolas': 'unidades', Acessos: 'acessos', 'Mapa de calor': 'mapa',
}
