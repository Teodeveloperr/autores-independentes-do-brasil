// Gerado a partir de "EDITAL AUTORES DO BRASIL.docx" (Edital nº 01/2027). Ajustes feitos no texto original, por decisão da organização:
// encerramento das inscrições em 23/03/2027 (o cronograma dizia 23/02) e numeração 15.x na seção 15 (o original dizia 16.x).
export type BlocoEdital = { tipo: "p" | "li"; texto: string };
export type SecaoEdital = { numero: string; titulo: string; blocos: BlocoEdital[] };

export const EDITAL_PREMIO_NACIONAL_TITULOS = [
  "EDITAL Nº 01/2027",
  "1º PRÊMIO DE LITERATURA NACIONAL INDEPENDENTE",
  "AUTORES INDEPENDENTES DO BRASIL",
  "REGULAMENTO OFICIAL"
];

export const EDITAL_PREMIO_NACIONAL: SecaoEdital[] = [
  {
    "numero": "1",
    "titulo": "DA APRESENTAÇÃO",
    "blocos": [
      {
        "tipo": "p",
        "texto": "O Coletivo Autores Independentes do Brasil, por meio da iniciativa Autores do Brasil, torna público o presente edital de abertura das inscrições para o 1º Prêmio de Literatura Nacional Independente – 2027, destinado à identificação, ao reconhecimento, à valorização e à publicação de novos talentos da literatura brasileira."
      },
      {
        "tipo": "p",
        "texto": "A iniciativa tem como propósito oferecer oportunidades concretas para que escritores independentes possam transformar seus manuscritos inéditos em livros publicados, ampliando sua participação no cenário literário nacional."
      },
      {
        "tipo": "p",
        "texto": "O prêmio contemplará cinco projetos literários, selecionados por meio de avaliação técnica e literária realizada por comissão julgadora, considerando a originalidade, a qualidade textual, a criatividade, a relevância temática e o potencial literário das obras apresentadas."
      },
      {
        "tipo": "p",
        "texto": "Os cinco autores contemplados receberão suporte editorial integral, publicação de seus livros pelo Selo Editorial Autores Independentes do Brasil, impressão de 100 exemplares e oportunidade de lançamento oficial durante a Bienal do Livro Rio 2027, além de auxílio financeiro para custear as despesas de participação presencial, conforme os limites estabelecidos neste regulamento."
      }
    ]
  },
  {
    "numero": "2",
    "titulo": "DA JUSTIFICATIVA",
    "blocos": [
      {
        "tipo": "p",
        "texto": "A produção literária independente representa uma importante força de renovação da literatura brasileira. Entretanto, muitos escritores possuem projetos literários consistentes, mas encontram dificuldades para acessar serviços editoriais profissionais, viabilizar a publicação de seus livros e alcançar espaços de divulgação e circulação literária."
      },
      {
        "tipo": "p",
        "texto": "Nesse contexto, o 1º Prêmio de Literatura Nacional Independente surge como uma iniciativa de incentivo à criação, democratização do acesso à publicação e fortalecimento da produção literária nacional."
      },
      {
        "tipo": "p",
        "texto": "Mais do que reconhecer uma obra, o prêmio pretende criar condições para que novos autores ingressem no universo editorial, tenham suas produções valorizadas e possam apresentar seus trabalhos em um dos mais importantes eventos literários do país."
      },
      {
        "tipo": "p",
        "texto": "A iniciativa reafirma o compromisso dos Autores Independentes do Brasil com a valorização da autoria nacional, a diversidade literária, a democratização do livro e a construção de oportunidades para escritores de diferentes regiões e trajetórias."
      }
    ]
  },
  {
    "numero": "3",
    "titulo": "DOS OBJETIVOS",
    "blocos": [
      {
        "tipo": "li",
        "texto": "São objetivos do prêmio:"
      },
      {
        "tipo": "p",
        "texto": "I – Incentivar a criação literária e a produção de obras inéditas no Brasil."
      },
      {
        "tipo": "p",
        "texto": "II – Identificar e reconhecer novos talentos da literatura nacional."
      },
      {
        "tipo": "p",
        "texto": "III – Democratizar o acesso aos serviços profissionais de produção editorial e publicação de livros."
      },
      {
        "tipo": "p",
        "texto": "IV – Oferecer oportunidades concretas para escritores independentes que encontram dificuldades de acesso ao mercado editorial."
      },
      {
        "tipo": "p",
        "texto": "V – Valorizar a diversidade de gêneros, linguagens, estilos, narrativas e expressões literárias."
      },
      {
        "tipo": "p",
        "texto": "VI – Estimular a produção de obras que contribuam para a cultura, a educação, a reflexão social e a formação de leitores."
      },
      {
        "tipo": "p",
        "texto": "VII – Promover a circulação de novos autores em eventos literários de abrangência nacional."
      },
      {
        "tipo": "p",
        "texto": "VIII – Fortalecer a literatura independente e ampliar a representatividade de escritores brasileiros no cenário editorial."
      }
    ]
  },
  {
    "numero": "4",
    "titulo": "DO PÚBLICO PARTICIPANTE E DAS CATEGORIAS",
    "blocos": [
      {
        "tipo": "p",
        "texto": "4.1. Poderão participar escritores brasileiros que apresentem manuscritos literários inéditos, independentemente de experiência anterior com publicação de livros."
      },
      {
        "tipo": "p",
        "texto": "4.2. O prêmio será aberto a todas as categorias e gêneros literários, não havendo limitação quanto à temática, estilo ou formato narrativo, desde que a proposta corresponda a uma obra literária."
      },
      {
        "tipo": "p",
        "texto": "4.3. Poderão ser inscritos manuscritos nas seguintes modalidades, entre outras:"
      },
      {
        "tipo": "li",
        "texto": "Romance;"
      },
      {
        "tipo": "li",
        "texto": "Conto;"
      },
      {
        "tipo": "li",
        "texto": "Crônica;"
      },
      {
        "tipo": "li",
        "texto": "Poesia;"
      },
      {
        "tipo": "li",
        "texto": "Literatura infantil;"
      },
      {
        "tipo": "li",
        "texto": "Literatura juvenil;"
      },
      {
        "tipo": "li",
        "texto": "Literatura fantástica;"
      },
      {
        "tipo": "li",
        "texto": "Ficção científica;"
      },
      {
        "tipo": "li",
        "texto": "Suspense e mistério;"
      },
      {
        "tipo": "li",
        "texto": "Literatura policial;"
      },
      {
        "tipo": "li",
        "texto": "Biografia e autobiografia;"
      },
      {
        "tipo": "li",
        "texto": "Memórias e relatos;"
      },
      {
        "tipo": "li",
        "texto": "Não ficção literária;"
      },
      {
        "tipo": "li",
        "texto": "Literatura de temática social;"
      },
      {
        "tipo": "li",
        "texto": "Literatura de matriz africana e indígena;"
      },
      {
        "tipo": "li",
        "texto": "Outras expressões e gêneros literários."
      },
      {
        "tipo": "p",
        "texto": "4.4. As modalidades acima possuem caráter exemplificativo, sendo permitida a inscrição de obras pertencentes a outros gêneros literários."
      },
      {
        "tipo": "p",
        "texto": "4.5. Serão selecionados cinco manuscritos no total, considerando a classificação geral da avaliação, independentemente da categoria literária."
      },
      {
        "tipo": "p",
        "texto": "4.6. Não haverá obrigatoriedade de contemplar uma quantidade específica de autores por categoria."
      }
    ]
  },
  {
    "numero": "5",
    "titulo": "DOS REQUISITOS DE PARTICIPAÇÃO E DO INEDITISMO",
    "blocos": [
      {
        "tipo": "p",
        "texto": "5.1. Para participar do prêmio, o candidato deverá:"
      },
      {
        "tipo": "p",
        "texto": "I – Ser o autor ou um dos autores legítimos do manuscrito apresentado."
      },
      {
        "tipo": "p",
        "texto": "II – Apresentar uma obra integralmente inédita."
      },
      {
        "tipo": "p",
        "texto": "III – Garantir a originalidade do conteúdo e o respeito aos direitos autorais de terceiros."
      },
      {
        "tipo": "p",
        "texto": "IV – Encaminhar o manuscrito completo, em formato digital, conforme as orientações da organização."
      },
      {
        "tipo": "p",
        "texto": "V – Preencher corretamente a ficha de inscrição disponibilizada pela plataforma Autores do Brasil."
      },
      {
        "tipo": "p",
        "texto": "VI – Concordar com as disposições deste regulamento."
      },
      {
        "tipo": "p",
        "texto": "5.2. Será considerado inédito o manuscrito que ainda não tenha sido publicado integralmente em formato físico ou digital, por editora, publicação independente, autopublicação ou qualquer outro meio de disponibilização pública da obra."
      },
      {
        "tipo": "p",
        "texto": "5.3. Não serão aceitos livros já publicados, reedições, republicações ou obras anteriormente comercializadas."
      },
      {
        "tipo": "p",
        "texto": "5.4. Textos anteriormente divulgados de forma isolada, como poemas, contos ou fragmentos, poderão ser aceitos, desde que não configurem publicação anterior da obra integral inscrita."
      },
      {
        "tipo": "p",
        "texto": "5.5. A organização poderá solicitar documentos ou esclarecimentos para comprovação da autoria e da condição de ineditismo do manuscrito."
      },
      {
        "tipo": "p",
        "texto": "5.6. Cada inscrição deverá corresponder a um único manuscrito."
      }
    ]
  },
  {
    "numero": "6",
    "titulo": "DAS INSCRIÇÕES E DA TAXA DE PARTICIPAÇÃO",
    "blocos": [
      {
        "tipo": "p",
        "texto": "6.1. As inscrições estarão abertas no período de 14 de dezembro de 2026 a 23 de março de 2027."
      },
      {
        "tipo": "p",
        "texto": "6.2. As inscrições serão realizadas exclusivamente pela plataforma oficial Autores do Brasil, por meio de formulário próprio."
      },
      {
        "tipo": "p",
        "texto": "6.3. O valor da inscrição será de R$ 99,00 (noventa e nove reais) por manuscrito inscrito."
      },
      {
        "tipo": "p",
        "texto": "6.4. O pagamento será realizado conforme as modalidades disponibilizadas pela plataforma oficial no momento da inscrição."
      },
      {
        "tipo": "p",
        "texto": "6.5. Para efetivar sua participação, o candidato deverá encaminhar:"
      },
      {
        "tipo": "p",
        "texto": "I – Ficha de inscrição devidamente preenchida."
      },
      {
        "tipo": "p",
        "texto": "II – Manuscrito completo em formato PDF ou DOCX."
      },
      {
        "tipo": "p",
        "texto": "III – Sinopse da obra."
      },
      {
        "tipo": "p",
        "texto": "IV – Breve apresentação biográfica do autor."
      },
      {
        "tipo": "p",
        "texto": "V – Declaração de autoria e ineditismo."
      },
      {
        "tipo": "p",
        "texto": "6.6. O manuscrito deverá apresentar extensão mínima de 120.000 (cento e vinte mil) caracteres e máxima de 600.000 (seiscentos mil) caracteres."
      },
      {
        "tipo": "p",
        "texto": "6.7. A inscrição somente será considerada efetivada após o preenchimento correto da ficha, o envio dos documentos obrigatórios e a confirmação do pagamento."
      },
      {
        "tipo": "p",
        "texto": "6.8. A taxa de inscrição corresponde à participação de um manuscrito no prêmio, não sendo permitida sua utilização para inscrição de obras adicionais."
      },
      {
        "tipo": "p",
        "texto": "6.9. O pagamento da inscrição não garante a contemplação, sendo a seleção realizada exclusivamente mediante avaliação dos manuscritos pela comissão julgadora."
      },
      {
        "tipo": "p",
        "texto": "6.10. A taxa de inscrição não será reembolsada em caso de desistência voluntária ou desclassificação decorrente do descumprimento das regras deste edital, ressalvadas as hipóteses legais aplicáveis."
      }
    ]
  },
  {
    "numero": "7",
    "titulo": "DOS CRITÉRIOS DE AVALIAÇÃO",
    "blocos": [
      {
        "tipo": "p",
        "texto": "7.1. Os manuscritos serão avaliados por uma comissão julgadora constituída por profissionais com experiência nas áreas de literatura, produção editorial, crítica literária, educação e cultura."
      },
      {
        "tipo": "p",
        "texto": "7.2. A avaliação será realizada mediante critérios técnicos e literários, respeitando as características próprias de cada gênero."
      },
      {
        "tipo": "p",
        "texto": "7.3. Serão considerados os seguintes critérios:"
      },
      {
        "tipo": "p",
        "texto": "I – Originalidade e criatividade: 25 pontos"
      },
      {
        "tipo": "li",
        "texto": "Originalidade da proposta literária;"
      },
      {
        "tipo": "li",
        "texto": "Criatividade na construção da narrativa ou composição textual;"
      },
      {
        "tipo": "p",
        "texto": "Capacidade de apresentar perspectivas e abordagens próprias."
      },
      {
        "tipo": "p",
        "texto": "II – Qualidade da escrita e domínio da linguagem: 20 pontos"
      },
      {
        "tipo": "li",
        "texto": "Clareza e consistência textual;"
      },
      {
        "tipo": "li",
        "texto": "Domínio da linguagem e dos recursos expressivos;"
      },
      {
        "tipo": "p",
        "texto": "Coerência e qualidade da construção literária."
      },
      {
        "tipo": "p",
        "texto": "III – Estrutura e desenvolvimento da obra: 20 pontos"
      },
      {
        "tipo": "li",
        "texto": "Organização e desenvolvimento do manuscrito;"
      },
      {
        "tipo": "li",
        "texto": "Coesão e progressão das ideias ou da narrativa;"
      },
      {
        "tipo": "p",
        "texto": "Consistência dos personagens, argumentos, temas ou elementos estruturais, conforme o gênero."
      },
      {
        "tipo": "p",
        "texto": "IV – Relevância temática e contribuição cultural: 20 pontos"
      },
      {
        "tipo": "li",
        "texto": "Relevância do tema abordado;"
      },
      {
        "tipo": "p",
        "texto": "Potencial de reflexão, sensibilização ou contribuição social e cultural;"
      },
      {
        "tipo": "p",
        "texto": "Capacidade de dialogar com diferentes públicos e experiências humanas."
      },
      {
        "tipo": "p",
        "texto": "V – Potencial literário e editorial: 15 pontos"
      },
      {
        "tipo": "li",
        "texto": "Capacidade de despertar o interesse dos leitores;"
      },
      {
        "tipo": "li",
        "texto": "Potencial de circulação e inserção no mercado editorial;"
      },
      {
        "tipo": "p",
        "texto": "Adequação da proposta ao público leitor pretendido."
      },
      {
        "tipo": "p",
        "texto": "PONTUAÇÃO MÁXIMA: 100 PONTOS."
      },
      {
        "tipo": "p",
        "texto": "7.4. A comissão julgadora deverá considerar as particularidades de cada gênero literário, evitando a aplicação de parâmetros exclusivos de um único formato de escrita."
      },
      {
        "tipo": "p",
        "texto": "7.5. Serão classificados os cinco manuscritos que obtiverem as maiores pontuações, respeitada a nota mínima de 70 pontos."
      },
      {
        "tipo": "p",
        "texto": "7.6. Em caso de empate, serão considerados, sucessivamente, os seguintes critérios:"
      },
      {
        "tipo": "p",
        "texto": "I – Maior pontuação em originalidade e criatividade."
      },
      {
        "tipo": "p",
        "texto": "II – Maior pontuação em qualidade da escrita e domínio da linguagem."
      },
      {
        "tipo": "p",
        "texto": "III – Maior pontuação em estrutura e desenvolvimento da obra."
      },
      {
        "tipo": "p",
        "texto": "IV – Decisão fundamentada da comissão julgadora."
      },
      {
        "tipo": "p",
        "texto": "7.7. A comissão julgadora terá autonomia técnica para avaliar os trabalhos, sendo suas decisões fundamentadas nos critérios deste regulamento."
      },
      {
        "tipo": "p",
        "texto": "7.8. A organização poderá não preencher todas as vagas caso os manuscritos apresentados não alcancem a pontuação mínima estabelecida."
      }
    ]
  },
  {
    "numero": "8",
    "titulo": "DA PREMIAÇÃO",
    "blocos": [
      {
        "tipo": "p",
        "texto": "8.1. Serão contemplados cinco autores, independentemente da categoria literária em que seus manuscritos estejam inscritos."
      },
      {
        "tipo": "p",
        "texto": "8.2. Cada autor selecionado receberá os seguintes benefícios:"
      },
      {
        "tipo": "p",
        "texto": "I – SERVIÇOS EDITORIAIS COMPLETOS"
      },
      {
        "tipo": "li",
        "texto": "Leitura e avaliação editorial do manuscrito;"
      },
      {
        "tipo": "li",
        "texto": "Preparação e revisão textual;"
      },
      {
        "tipo": "li",
        "texto": "Revisão ortográfica e gramatical;"
      },
      {
        "tipo": "li",
        "texto": "Projeto gráfico e diagramação;"
      },
      {
        "tipo": "li",
        "texto": "Desenvolvimento ou adequação do projeto de capa;"
      },
      {
        "tipo": "li",
        "texto": "ISBN;"
      },
      {
        "tipo": "li",
        "texto": "Ficha catalográfica;"
      },
      {
        "tipo": "p",
        "texto": "Preparação dos arquivos finais para impressão."
      },
      {
        "tipo": "p",
        "texto": "II – PUBLICAÇÃO E IMPRESSÃO"
      },
      {
        "tipo": "p",
        "texto": "Publicação da obra pelo Selo Editorial Autores Independentes do Brasil;"
      },
      {
        "tipo": "li",
        "texto": "Impressão de 100 (cem) exemplares por autor contemplado;"
      },
      {
        "tipo": "p",
        "texto": "Produção editorial realizada sob acompanhamento da equipe responsável pelos Autores Independentes do Brasil."
      },
      {
        "tipo": "p",
        "texto": "III – LANÇAMENTO NA BIENAL DO LIVRO RIO 2027"
      },
      {
        "tipo": "p",
        "texto": "Participação no lançamento oficial da obra durante a Bienal do Livro Rio 2027;"
      },
      {
        "tipo": "li",
        "texto": "Espaço destinado à apresentação e divulgação do livro;"
      },
      {
        "tipo": "p",
        "texto": "Participação na programação de lançamento organizada pelos Autores Independentes do Brasil;"
      },
      {
        "tipo": "p",
        "texto": "Divulgação institucional dos autores e das obras contempladas."
      },
      {
        "tipo": "p",
        "texto": "IV – AUXÍLIO PARA PARTICIPAÇÃO PRESENCIAL"
      },
      {
        "tipo": "p",
        "texto": "A organização disponibilizará auxílio financeiro de até R$ 3.000,00 (três mil reais) por autor contemplado, destinado ao custeio das seguintes despesas:"
      },
      {
        "tipo": "li",
        "texto": "Hospedagem;"
      },
      {
        "tipo": "li",
        "texto": "Alimentação;"
      },
      {
        "tipo": "li",
        "texto": "Deslocamento."
      },
      {
        "tipo": "p",
        "texto": "8.3. O limite de R$ 3.000,00 será individual para cada um dos cinco contemplados, totalizando uma previsão de até R$ 15.000,00 para essa finalidade."
      },
      {
        "tipo": "p",
        "texto": "8.4. O auxílio será destinado exclusivamente às despesas relacionadas à participação do autor no lançamento de sua obra durante a Bienal do Livro Rio 2027."
      },
      {
        "tipo": "p",
        "texto": "8.5. A forma de disponibilização do auxílio, mediante pagamento direto ou reembolso de despesas comprovadas, será definida e comunicada previamente aos contemplados."
      },
      {
        "tipo": "p",
        "texto": "8.6. A utilização dos recursos deverá observar as orientações, os procedimentos de comprovação e os limites estabelecidos pela organização."
      },
      {
        "tipo": "p",
        "texto": "8.7. Os benefícios são individuais e vinculados ao autor inscrito e ao manuscrito selecionado, não sendo permitida sua transferência a terceiros."
      },
      {
        "tipo": "p",
        "texto": "8.8. Os serviços editoriais serão realizados pela equipe responsável pela produção dos livros, observando as necessidades técnicas de cada manuscrito e o cronograma editorial estabelecido."
      }
    ]
  },
  {
    "numero": "9",
    "titulo": "DAS OBRAS COM COAUTORIA",
    "blocos": [
      {
        "tipo": "p",
        "texto": "9.1. Serão aceitos manuscritos produzidos individualmente ou em regime de coautoria, desde que respeitados os requisitos de ineditismo e autoria estabelecidos neste edital."
      },
      {
        "tipo": "p",
        "texto": "9.2. Nos casos de obras com dois ou mais autores, a inscrição deverá ser realizada por apenas um dos integrantes, que será identificado como responsável pela inscrição do projeto."
      },
      {
        "tipo": "p",
        "texto": "9.3. Caso o manuscrito seja selecionado, somente a pessoa responsável pela inscrição será considerada contemplada e beneficiária da premiação, incluindo os serviços editoriais, o auxílio para participação presencial e os demais benefícios individuais previstos neste regulamento."
      },
      {
        "tipo": "p",
        "texto": "9.4. A condição de contemplado não será automaticamente estendida aos demais coautores, não havendo multiplicação dos benefícios em razão da quantidade de autores envolvidos na obra."
      },
      {
        "tipo": "p",
        "texto": "9.5. A identificação dos coautores e o reconhecimento de sua participação deverão constar nos créditos e elementos editoriais da publicação, respeitados os direitos autorais de cada participante."
      },
      {
        "tipo": "p",
        "texto": "9.6. O responsável pela inscrição deverá declarar que possui autorização dos demais coautores para submeter o manuscrito ao prêmio e viabilizar sua publicação nas condições estabelecidas neste edital."
      }
    ]
  },
  {
    "numero": "10",
    "titulo": "DOS DIREITOS AUTORAIS E DO SELO EDITORIAL",
    "blocos": [
      {
        "tipo": "p",
        "texto": "10.1. Os direitos autorais, patrimoniais e morais da obra permanecerão integralmente pertencentes ao respectivo autor ou aos coautores, conforme a titularidade dos direitos sobre o manuscrito."
      },
      {
        "tipo": "p",
        "texto": "10.2. A contemplação no prêmio não implica cessão, transferência ou perda dos direitos autorais da obra em favor dos Autores Independentes do Brasil ou de qualquer outra instituição."
      },
      {
        "tipo": "p",
        "texto": "10.3. Os livros contemplados serão publicados pelo Selo Editorial Autores Independentes do Brasil, responsável pela identificação editorial das publicações realizadas no âmbito deste prêmio."
      },
      {
        "tipo": "p",
        "texto": "10.4. Para viabilizar a publicação, os autores contemplados deverão formalizar instrumento contratual específico, estabelecendo as condições de produção editorial, impressão, publicação, divulgação e utilização do selo editorial."
      },
      {
        "tipo": "p",
        "texto": "10.5. A autorização concedida à organização para publicação e divulgação da obra ficará restrita às finalidades e condições estabelecidas no instrumento contratual, sem transferência da titularidade dos direitos autorais."
      },
      {
        "tipo": "p",
        "texto": "10.6. Os autores permanecerão livres para exercer seus direitos autorais, observadas as condições específicas do contrato de publicação firmado para a realização do projeto."
      },
      {
        "tipo": "p",
        "texto": "10.7. A organização não poderá comercializar, licenciar ou ceder direitos de exploração da obra sem autorização expressa do respectivo titular, formalizada em instrumento próprio."
      },
      {
        "tipo": "p",
        "texto": "10.8. Os 100 exemplares impressos serão destinados ao autor contemplado, conforme as condições estabelecidas pela organização e pelo contrato editorial."
      }
    ]
  },
  {
    "numero": "11",
    "titulo": "DA COMISSÃO JULGADORA E DA TRANSPARÊNCIA",
    "blocos": [
      {
        "tipo": "p",
        "texto": "11.1. A comissão julgadora será composta por profissionais convidados pela organização, com reconhecida experiência ou atuação nas áreas relacionadas à produção literária e editorial."
      },
      {
        "tipo": "p",
        "texto": "11.2. Os integrantes da comissão deverão declarar eventual conflito de interesses em relação aos manuscritos avaliados."
      },
      {
        "tipo": "p",
        "texto": "11.3. Não poderão participar da avaliação de determinada obra pessoas que possuam vínculo pessoal, profissional ou interesse direto que comprometa a imparcialidade do julgamento."
      },
      {
        "tipo": "p",
        "texto": "11.4. A avaliação será realizada com base nos critérios e na pontuação estabelecidos neste edital."
      },
      {
        "tipo": "p",
        "texto": "11.5. A identificação dos integrantes da comissão julgadora será divulgada pelos canais oficiais da organização, observadas as condições de funcionamento do processo avaliativo."
      }
    ]
  },
  {
    "numero": "12",
    "titulo": "DO CRONOGRAMA",
    "blocos": [
      {
        "tipo": "li",
        "texto": "Publicação do edital: 14/12/2026."
      },
      {
        "tipo": "li",
        "texto": "Abertura das inscrições: 14/12/2026."
      },
      {
        "tipo": "li",
        "texto": "Encerramento das inscrições: 23/03/2027."
      },
      {
        "tipo": "p",
        "texto": "Análise dos manuscritos: após o encerramento das inscrições, conforme cronograma da comissão julgadora."
      },
      {
        "tipo": "p",
        "texto": "Divulgação do resultado preliminar: a ser comunicada oficialmente."
      },
      {
        "tipo": "p",
        "texto": "Período para apresentação de recursos: a ser comunicado oficialmente."
      },
      {
        "tipo": "li",
        "texto": "Divulgação do resultado final: 07/04/2027."
      },
      {
        "tipo": "p",
        "texto": "Início dos serviços editoriais: conforme cronograma de produção."
      },
      {
        "tipo": "p",
        "texto": "Finalização e impressão dos livros: conforme cronograma editorial."
      },
      {
        "tipo": "p",
        "texto": "Lançamento oficial: durante a Bienal do Livro Rio 2027, em datas e horários acordados entre a organização e cada autor contemplado."
      }
    ]
  },
  {
    "numero": "13",
    "titulo": "DO LANÇAMENTO E DA PARTICIPAÇÃO NA BIENAL DO LIVRO RIO 2027",
    "blocos": [
      {
        "tipo": "p",
        "texto": "13.1. Os cinco livros contemplados serão apresentados oficialmente durante a programação da Bienal do Livro Rio 2027."
      },
      {
        "tipo": "p",
        "texto": "13.2. A cerimônia de lançamento de cada obra acontecerá nas dependências da Bienal, em datas e horários previamente definidos em comum acordo entre a organização dos Autores Independentes do Brasil e o respectivo autor contemplado."
      },
      {
        "tipo": "p",
        "texto": "13.3. A organização será responsável pelo planejamento e pela coordenação da programação de lançamento, observando a disponibilidade dos espaços e a programação oficial do evento."
      },
      {
        "tipo": "p",
        "texto": "13.4. Os autores deverão cumprir as orientações e os horários estabelecidos para suas respectivas atividades."
      },
      {
        "tipo": "p",
        "texto": "13.5. A participação presencial dos autores será viabilizada pelo auxílio financeiro previsto na cláusula 8 deste regulamento, respeitando o limite individual de R$ 3.000,00."
      }
    ]
  },
  {
    "numero": "14",
    "titulo": "DAS RESPONSABILIDADES DOS CONTEMPLADOS",
    "blocos": [
      {
        "tipo": "p",
        "texto": "São responsabilidades dos autores selecionados:"
      },
      {
        "tipo": "p",
        "texto": "I – Garantir a autoria e o ineditismo da obra."
      },
      {
        "tipo": "p",
        "texto": "II – Fornecer os documentos e informações solicitados pela organização."
      },
      {
        "tipo": "p",
        "texto": "III – Participar das etapas de preparação editorial e aprovação dos arquivos finais."
      },
      {
        "tipo": "p",
        "texto": "IV – Cumprir os prazos estabelecidos no cronograma de produção."
      },
      {
        "tipo": "p",
        "texto": "V – Colaborar com as atividades de divulgação e lançamento da obra."
      },
      {
        "tipo": "p",
        "texto": "VI – Comparecer ao lançamento presencial na Bienal do Livro Rio 2027, conforme as condições de participação estabelecidas."
      },
      {
        "tipo": "p",
        "texto": "VII – Apresentar os documentos e comprovantes necessários para utilização do auxílio de despesas, quando solicitado."
      },
      {
        "tipo": "p",
        "texto": "VIII – Cumprir as condições estabelecidas no contrato editorial."
      }
    ]
  },
  {
    "numero": "15",
    "titulo": "DAS DISPOSIÇÕES GERAIS",
    "blocos": [
      {
        "tipo": "p",
        "texto": "15.1. A inscrição no 1º Prêmio de Literatura Nacional Independente implica conhecimento e aceitação integral das disposições deste edital."
      },
      {
        "tipo": "p",
        "texto": "15.2. A inscrição não garante a contemplação, sendo a seleção realizada exclusivamente com base nos critérios de avaliação estabelecidos."
      },
      {
        "tipo": "p",
        "texto": "15.3. A organização não se responsabilizará por inscrições incompletas, arquivos corrompidos ou documentos enviados fora do prazo."
      },
      {
        "tipo": "p",
        "texto": "15.4. Os casos de plágio, fraude ou violação de direitos autorais poderão resultar na desclassificação do participante, inclusive após a divulgação do resultado."
      },
      {
        "tipo": "p",
        "texto": "15.5. A organização reserva-se o direito de solicitar esclarecimentos e documentos complementares durante qualquer etapa do processo."
      },
      {
        "tipo": "p",
        "texto": "15.6. Os casos omissos serão analisados e resolvidos pela organização, respeitando os princípios de transparência, isonomia e boa-fé."
      },
      {
        "tipo": "p",
        "texto": "15.7. Eventuais alterações neste regulamento serão divulgadas oficialmente pelos canais de comunicação dos Autores Independentes do Brasil."
      },
      {
        "tipo": "p",
        "texto": "15.8. A realização dos lançamentos está vinculada à programação e às condições operacionais da Bienal do Livro Rio 2027."
      }
    ]
  }
];
