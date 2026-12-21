/*
 * Textos do "?" do Time em Campo (dono 11/12): função por função, em português simples, para quem está em campo.
 * Partem dos textos aprovados do app de hoje (src/lib/ajuda.ts) e explicam o que o app novo tem a mais.
 * t = título do balão; p = a frase; itens = um por botão, quando um "?" explica uma fileira de botões.
 */
export type TextoAjuda = { t?: string; p: string; itens?: [string, string][] }

export const AJUDA = {
  // ------------------------------------------------ entrada
  convite: {
    t: 'Acesso por convite',
    p: 'Só entra quem recebeu um convite do ADM da sua secretaria. Use o e-mail e a senha que você criou pelo convite. Esqueceu a senha? Toque em "Esqueci a senha" e mandamos um link para criar outra.',
  },
  'codigo-entrada': {
    t: 'Código de segurança',
    p: 'É a segunda etapa da entrada, para ninguém usar a sua senha. O código chega pelo WhatsApp ou aparece no app autenticador (Google Authenticator, Microsoft Authenticator ou outro), conforme o que você ligou no Nosso Time. O do WhatsApp vale só uma vez; não chegou? Espere o tempo e toque em "Reenviar código".',
  },

  // ------------------------------------------------ início
  inicio: {
    t: 'Início',
    p: 'O resumo das suas secretarias. Tudo o que você faz fica salvo no celular e vai para a nuvem quando tem internet.',
    itens: [
      ['Rascunhos', 'O botão no topo mostra as vistorias começadas e ainda não concluídas.'],
      ['Início', 'Esta tela.'],
      ['Vistorias', 'O histórico das visitas, com busca.'],
      ['Painel', 'Ranking, o que pede ação e o boletim.'],
      ['Mais', 'Aparência deste celular, ajustes e sair.'],
    ],
  },
  conformidade: {
    t: 'Conformidade',
    p: 'Quantas vistorias saíram Bom, de cada 100. A seta mostra quanto subiu ou desceu nos últimos 7 dias. Críticas são as que saíram Péssimo e pedem ação.',
  },
  secretarias: {
    t: 'Secretarias',
    p: 'Cada secretaria em que você tem acesso é uma pasta. Toque para começar uma vistoria nela. A barra mostra quantas visitas saíram Bom, Regular e Péssimo.',
  },
  referencias: {
    t: 'Referências',
    p: 'Os locais que saíram Bom nesta semana. Servem de exemplo para os outros.',
  },
  rascunhos: {
    t: 'Rascunhos',
    p: 'Vistoria começada e não concluída vira rascunho. Fica no celular e na nuvem. Toque para voltar do ambiente em que parou. Apagar pede sua senha de 6 dígitos, e o rascunho fica 30 dias na lixeira.',
  },
  aparencia: {
    t: 'Aparência deste celular',
    p: 'Escolha o visual do app só neste aparelho: Claro, Escuro ou Cor do cliente. As funções são as mesmas nos três. Dá para trocar quando quiser.',
  },

  // ------------------------------------------------ começar a vistoria
  'tipo-visita': {
    t: 'Tipo de visita',
    p: 'Cada tipo já vem com os ambientes e as perguntas certas para ele. O primeiro é o que você mais usa nesta secretaria.',
    itens: [
      ['Qualquer secretaria', 'Tipos que servem para todas as secretarias. Ficam guardados aqui para a lista não ficar grande.'],
      ['Em branco', 'Quando nenhum tipo serve: você monta a sua e ela vira relatório com nota do time, como as outras.'],
    ],
  },


  locais: {
    t: 'Onde vai ser a visita',
    p: 'Escolha o local da lista. Ao lado de cada um aparece a última nota. Reincidente quer dizer que saiu Péssimo duas vezes ou mais em 90 dias.',
    itens: [
      ['Busca', 'Digite o nome, o bairro ou o código. O microfone deixa falar em vez de digitar.'],
      ['Perto de mim', 'Põe primeiro os locais mais próximos de você, pelo GPS.'],
      ['Ponto avulso', 'Para um lugar que não está na lista, como um ponto na rua. Vale o GPS de onde você está.'],
      ['Cadastrar na hora', 'Em visita a estabelecimento, se a busca não achar, segue com o nome digitado e o GPS de agora.'],
    ],
  },
  'ficha-local': {
    t: 'Ficha do local',
    p: 'Os dados do local e as últimas visitas. Reincidente quer dizer que saiu Péssimo duas vezes ou mais em 90 dias. Se houver rascunho aqui, dá para retomar dele.',
  },
  chegada: {
    t: 'Chegada',
    p: 'O app confere pelo GPS se você está no local, num raio de 300 metros, e pede a foto da fachada. Sem a localização ligada a vistoria não abre. Fora do raio ela abre, mas o relatório mostra a distância. A foto ganha um carimbo com data, hora e endereço.',
  },

  pronto: {
    t: 'Chegada registrada',
    p: 'A hora, o lugar e a foto da chegada ficaram guardados. Agora é a coleta: passar por cada ambiente, na ordem da fila, contando como está.',
  },

  // ------------------------------------------------ coleta

  registrar: {
    t: 'Como registrar',
    p: 'Cada ambiente é uma parte do local (sala, cozinha, banheiro). Um áudio ou uma foto já fecha o ambiente. Tudo vai para o ambiente aberto e fica salvo sozinho no celular.',
    itens: [
      ['Foto', 'Câmera de trás, com carimbo de data, hora e endereço.'],
      ['Falar', 'Toque para gravar e toque de novo para parar, ou segure enquanto fala. O que você disse vira texto na hora da nota.'],
      ['Escrever', 'Para o que prefere digitar ou para completar o que falou.'],
      ['Anexar', 'Foto da galeria ou um PDF.'],
      ['Apoio', 'Pede ajuda de outra secretaria para algo que você viu.'],
      ['Apagar e adicionar', 'Tire o ambiente que não existe aqui, ou ponha outro. Apagou sem querer? Toque em Desfazer.'],
    ],
  },
  conferencia: {
    t: 'Conferência',
    p: 'A última parte da visita, depois dos ambientes. Tudo aqui vai no relatório.',
    itens: [
      ['Perguntas', 'As perguntas deste tipo de visita. Responda Sim, Não ou Não se aplica. Dá para mudar a qualquer hora.'],
      ['Apoio', 'Pede a outra secretaria o que é dela (um buraco, uma poda, um poste apagado). Você acompanha: registrado, recebido, resolvido.'],
      ['Nota do time', 'A análise do time ouve os áudios, lê os textos e olha as fotos de cada ambiente e dá Bom, Regular ou Péssimo. A nota dela é a que vale. Só libera quando cada ambiente tem o mínimo.'],
    ],
  },
  'ficha-tecnica': {
    t: 'Ficha técnica',
    p: 'Medidas e dados que este tipo de visita pede. Vão no relatório como você preencher.',
  },
  apoio: {
    t: 'Acionar outra secretaria',
    p: 'Quando o problema é de outra secretaria, peça daqui. O pedido chega na hora ao painel dela e ao secretário da sua, e você acompanha nesta visita.',
    itens: [
      ['Demanda', 'Já vem pronta para cada secretaria. Se não estiver na lista, escreva em Outra demanda.'],
      ['Prioridade', 'Normal, alta ou urgente. Urgente vai para o topo do painel de quem recebe.'],
      ['Prova', 'Fotos com carimbo, um áudio gravado ali e o ponto no mapa vão junto com o pedido.'],
      ['Quem recebe', 'Marque uma pessoa da secretaria de destino. O pedido vai para ela e para o secretário de lá.'],
      ['Andamento', 'Registrado, recebido e resolvido, ou recusado com o motivo. Quem pediu ou quem foi marcado pode dar por resolvido.'],
      ['Quem pode pedir', 'Só quem tem a autoridade de cobrar apoio, dada no Time ADM em Acessos, e o ADM da secretaria. Sem ela, o botão Apoio não aparece.'],
    ],
  },


  // ------------------------------------------------ nota e relatório
  'nota-ia': {
    t: 'Resultado da visita',
    p: 'A nota de cada ambiente é da análise do time. O índice vai de 0 a 100: 0 é tudo bom e quanto mais alto, mais problema. Se você mandar mais coisa num ambiente, a nota dele é refeita.',
  },
  relatorio: {
    t: 'Relatório',
    p: 'O PDF da visita, com fotos, carimbos e a nota do time. Baixar conclui a visita.',
    itens: [
      ['Marca d’água', 'Cada PDF sai com o seu nome, a data e um código para conferir se é verdadeiro.'],
      ['WhatsApp', 'Manda um resumo curto da visita.'],
      ['Copiar', 'Copia o mesmo resumo para colar onde quiser.'],
    ],
  },
  assinatura: {
    t: 'Assinatura do responsável',
    p: 'Opcional. O responsável pelo local assina com o dedo na tela, ou fica só o nome dele. Sai no PDF.',
  },
  'quem-baixou': {
    t: 'Quem já baixou',
    p: 'Cada vez que alguém baixa este relatório fica registrado aqui, com nome, hora e o código de conferência daquele PDF.',
  },
  montar: {
    t: 'Vistoria em branco',
    p: 'Monte em quatro passos o que vai olhar aqui.',
    itens: [
      ['Nome', 'Como a vistoria vai aparecer no relatório.'],
      ['Assuntos', 'As partes que vai olhar, como ambientes. Use as sugestões ou escreva.'],
      ['Ferramentas', 'Como vai registrar: foto, fala, texto ou anexo.'],
      ['Perguntas', 'Opcional. Perguntas de Sim ou Não para conferir no fim.'],
    ],
  },

  // ------------------------------------------------ painel
  panorama: {
    t: 'Panorama',
    p: 'A última nota de cada local: quantos estão Bom, Regular e Péssimo, e quantos já foram vistoriados. Toque nos vistoriados para ver os que faltam. O boletim, no fim da tela, junta tudo num PDF.',
  },
  'pedem-acao': {
    t: 'Pedem ação',
    p: 'Os locais que saíram Regular ou Péssimo, os péssimos primeiro. "Ver todos" mostra o ranking completo, do pior para o melhor. A seta mostra se o local melhorou ou piorou.',
  },
  ocorrencias: {
    t: 'O que mais aparece',
    p: 'Os problemas que a análise do time mais encontrou. Cada local conta uma vez, para um lugar com muitas fotos não pesar mais.',
  },
  'referencia-painel': {
    t: 'Referência',
    p: 'Os locais que saíram Bom. Toque para ver o relatório e usar de exemplo.',
  },
  historico: {
    t: 'Histórico',
    p: 'As vistorias prontas, agrupadas por secretaria, assunto (o tipo de visita) e unidade. Toque num grupo para descer um nível; a trilha no alto leva de volta. Em "Por data" ficam todas, da mais nova para a mais antiga. Busque por local, número, nota ou vistoriador, ou filtre pela nota. Toque numa visita para ver e baixar o relatório.',
  },
  boletim: {
    t: 'Boletim',
    p: 'O resumo da secretaria, ou da rede inteira, num PDF para mandar a quem decide. Também vai por WhatsApp ou como texto copiado.',
  },
  faltam: {
    t: 'Faltam vistoriar',
    p: 'Locais desta secretaria que ainda não têm nenhuma vistoria.',
  },
  calor: {
    t: 'Mapa de calor',
    p: 'Cada quadrado é um local, na cor da última nota: verde é Bom, amarelo Regular e vermelho Péssimo. Quadrado vazio é local ainda sem vistoria. Toque para ver a visita.',
  },

  // ------------------------------------------------ ajustes e acessos
  trabalho: {
    t: 'Ajustes',
    p: 'O que vale para o seu trabalho e para este celular.',
    itens: [
      ['Agenda de revisitas', 'Volte aos locais que saíram Regular ou Péssimo. A revisita pode ser avisada ou surpresa.'],
      ['Alertas', 'Liga os avisos das vistorias neste celular. Se aparecer bloqueado, libere as notificações nos ajustes do celular.'],
      ['Instalar', 'Põe o Time em Campo na tela inicial, como um aplicativo, em tela cheia.'],
      ['Suporte', 'Fale com o Time ADM se algo não funcionar.'],
    ],
  },
  acessos: {
    t: 'Acessos',
    p: 'Só para quem administra. Ninguém vê a senha de ninguém.',
    itens: [
      ['Pessoas', 'Quem tem acesso. Toque para mudar o perfil, as vistorias liberadas, mandar redefinir a senha ou desativar.'],
      ['Convites', 'Links ainda não usados. O anel mostra quanto tempo falta. Revogue se mandou errado.'],
      ['Lixeira', 'O que foi apagado fica 30 dias aqui. Toque em Restaurar para trazer de volta.'],
      ['Brasão', 'O símbolo do órgão que sai nos relatórios. Quem troca é o dono, no Time ADM.'],
    ],
  },
  'convite-novo': {
    t: 'Convite',
    p: 'Gera um link para uma pessoa só, que vale uma vez e vence em 48 ou 72 horas. Antes de gerar, escolha as secretarias e, em cada uma, as vistorias que ela vai poder fazer.',
  },
  'onde-acesso': {
    t: 'Onde tem acesso',
    p: 'Marque as secretarias e, dentro de cada uma, os tipos de vistoria. A pessoa só vê o que estiver marcado.',
  },

} satisfies Record<string, TextoAjuda>

export type ChaveAjuda = keyof typeof AJUDA
