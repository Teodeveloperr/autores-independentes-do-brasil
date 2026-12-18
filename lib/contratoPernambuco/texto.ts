import {
  brlMilhar,
  formatarCep,
  formatarCnpj,
  formatarCpf,
  formatarTelefone,
  type ClausulaContrato,
  type ContratoMontado,
  type DadosContratante,
} from "@/lib/contrato/texto";
import {
  CONTRATADA,
  NOME_EVENTO,
  PACOTES,
  PACOTES_CONTRATO,
  descricaoPagamentoContrato,
  formatarNumeroContrato,
  type FormaPagamentoContrato,
  type PacoteContrato,
} from "./config";

// RASCUNHO para revisão do advogado: texto adaptado do contrato da Bienal do Livro Rio 2027 (cláusulas do
// advogado) para a XVI Bienal Internacional do Livro de Pernambuco. Só entram os fatos informados para Pernambuco (pacotes,
// valores, datas, formas de pagamento); o que ainda não foi definido (local, quantidades de livros,
// prateleiras e credenciais, taxa sobre vendas) ficou de fora. Mudou o texto, mude TEXTO_VERSAO em config.ts.
// A mesma estrutura alimenta a pré-visualização na tela e o PDF, pra os dois nunca ficarem diferentes.

export type DadosContratoTexto = DadosContratante & {
  numero: number | null;
  pacote: PacoteContrato;
  formaPagamento: FormaPagamentoContrato;
  parcelas: number;
  valorCentavos: number;
  /** Desconto do plano de assinatura, em %, quando houver. */
  descontoPercentual?: number;
};

function qualificarContratante(d: DadosContratante): string {
  const endereco = `${d.endereco}, ${d.cidade}/${d.uf}, CEP ${formatarCep(d.cep)}`;
  const contato = `e-mail ${d.email}, telefone ${formatarTelefone(d.telefone)}`;
  if (d.tipoPessoa === "juridica") {
    const rep = d.representanteNome
      ? `, representada por ${d.representanteNome}, inscrito(a) no CPF sob nº ${formatarCpf(d.representanteCpf ?? "")}`
      : "";
    return `${d.nome}, pessoa jurídica de direito privado, inscrita no CNPJ sob nº ${formatarCnpj(d.cpfCnpj)}, com sede em ${endereco}, ${contato}${rep}.`;
  }
  return `${d.nome}, inscrito(a) no CPF sob nº ${formatarCpf(d.cpfCnpj)}, residente e domiciliado(a) em ${endereco}, ${contato}.`;
}

export function montarContrato(d: DadosContratoTexto): ContratoMontado {
  const valor = brlMilhar(d.valorCentavos);
  const numeroTexto = d.numero ? formatarNumeroContrato(d.numero) : "SITE-___/BIENALPE";

  const linhasPacotes = PACOTES_CONTRATO.map(
    (p) => `[${p === d.pacote ? "X" : " "}] PACOTE ${PACOTES[p].nome.toUpperCase()} — ${brlMilhar(PACOTES[p].valorCentavos)}`
  );
  const parcelaTexto = d.parcelas > 1 ? ` (${d.parcelas} parcelas de ${brlMilhar(Math.round(d.valorCentavos / d.parcelas))})` : "";

  const clausulas: ClausulaContrato[] = [
    {
      titulo: "CLÁUSULA 1ª — DO OBJETO",
      paragrafos: [
        "1.1. O presente contrato tem por objeto a participação do CONTRATANTE na estrutura coletiva dos Autores Independentes do Brasil durante a XVI Bienal Internacional do Livro de Pernambuco, no Estado de Pernambuco, no período de 01 a 10 de outubro de 2027.",
        "1.2. A participação compreenderá os serviços, exposição de livros, atividades e demais benefícios correspondentes ao pacote escolhido pelo CONTRATANTE.",
      ],
    },
    {
      titulo: "CLÁUSULA 2ª — DO PACOTE CONTRATADO",
      paragrafos: [
        "2.1. O CONTRATANTE declara que escolheu o seguinte pacote:",
        ...linhasPacotes,
        "PAGAMENTO:",
        descricaoPagamentoContrato(d.formaPagamento, d.parcelas),
        `VALOR: ${valor}${parcelaTexto}${d.descontoPercentual ? ` (${d.descontoPercentual}% DESCONTO)` : ""}`,
        "2.2. O valor indicado corresponde exclusivamente ao investimento de participação no pacote escolhido.",
      ],
    },
    {
      titulo: "CLÁUSULA 3ª — DO PACOTE PREMIUM",
      paragrafos: [
        `3.1. O Pacote Premium possui investimento de ${brlMilhar(PACOTES.premium.valorCentavos)}.`,
        "3.2. O pacote inclui a exposição do livro do CONTRATANTE e a sua presença em todos os dias do evento, de 01 a 10 de outubro de 2027, com acompanhamento contínuo da obra.",
        "3.3. O pagamento poderá ser feito via Pix ou cartão de crédito, este último à vista ou em até 02 (duas) parcelas.",
      ],
    },
    {
      titulo: "CLÁUSULA 4ª — DO PACOTE STANDARD",
      paragrafos: [
        `4.1. O Pacote Standard possui investimento de ${brlMilhar(PACOTES.standard.valorCentavos)}.`,
        "4.2. O pacote inclui a exposição do livro do CONTRATANTE durante todos os dias do evento e a participação presencial do CONTRATANTE por 03 (três) dias de evento, com 06 (seis) horas diárias.",
        "4.3. Os 03 (três) dias de participação serão os escolhidos pelo CONTRATANTE no momento da contratação. As 06 (seis) horas de cada dia serão definidas pela CONTRATADA dentro do horário de funcionamento da Bienal (segunda a sexta-feira, das 9h às 21h; sábados e domingos, das 10h às 21h), observada a programação do estande.",
        "4.4. Sobre as vendas dos livros do CONTRATANTE realizadas no âmbito do Pacote Standard será aplicada taxa administrativa de 20% (vinte por cento) sobre o valor de capa de cada livro vendido, nos termos da cláusula própria deste contrato.",
        "4.5. O pagamento poderá ser feito via Pix ou cartão de crédito, este último à vista ou em até 02 (duas) parcelas.",
      ],
    },
    {
      titulo: "CLÁUSULA 5ª — DO PACOTE SINGLE",
      paragrafos: [
        `5.1. O Pacote Single possui investimento de ${brlMilhar(PACOTES.single.valorCentavos)}.`,
        "5.2. O pacote inclui a exposição do livro do CONTRATANTE durante todos os dias do evento e a participação presencial do CONTRATANTE por 02 (dois) dias de evento.",
        "5.3. Os 02 (dois) dias de participação serão os escolhidos pelo CONTRATANTE no momento da contratação, observada a programação do estande.",
        "5.4. Sobre as vendas dos livros do CONTRATANTE realizadas no âmbito do Pacote Single será aplicada taxa administrativa de 20% (vinte por cento) sobre o valor de capa de cada livro vendido, nos termos da cláusula própria deste contrato.",
        "5.5. O pagamento poderá ser feito via Pix ou cartão de crédito, este último à vista ou em até 02 (duas) parcelas.",
      ],
    },
    {
      titulo: "CLÁUSULA 6ª — DO PACOTE LANÇAMENTO",
      paragrafos: [
        `6.1. O Pacote Lançamento possui investimento de ${brlMilhar(PACOTES.lancamento.valorCentavos)}.`,
        "6.2. O pacote inclui uma sessão de lançamento do livro do CONTRATANTE, com autógrafos, de até 02 (duas) horas de duração, durante o evento.",
        "6.3. O horário do lançamento será o escolhido pelo CONTRATANTE entre os disponíveis, no momento da contratação, observada a disponibilidade da programação.",
        "6.4. O pagamento poderá ser feito somente via Pix ou cartão de crédito à vista, vedado o parcelamento.",
      ],
    },
    {
      titulo: "CLÁUSULA 6ª — DA COMERCIALIZAÇÃO DOS LIVROS",
      paragrafos: [
        "6.1. Os livros disponibilizados pelo CONTRATANTE para exposição e comercialização deverão ser devidamente identificados e relacionados para fins de controle.",
        "6.2. A comercialização será realizada dentro da estrutura dos Autores Independentes do Brasil, observando os procedimentos administrativos e operacionais definidos pela CONTRATADA.",
        "6.3. O CONTRATANTE será responsável pelas informações relativas às suas obras, incluindo título, autoria, preço de venda, ISBN, quantidade disponibilizada e demais informações necessárias.",
        "6.4. O controle das vendas será realizado pela CONTRATADA por meio dos mecanismos administrativos e operacionais disponíveis durante o evento.",
        "6.5. O CONTRATANTE terá direito ao recebimento dos valores correspondentes às vendas efetivamente registradas, descontadas as taxas previstas neste contrato e eventuais valores previamente autorizados.",
      ],
    },
    {
      titulo: "CLÁUSULA 7ª — DA TAXA ADMINISTRATIVA DE 20% SOBRE O VALOR DE CAPA",
      paragrafos: [
        "7.1. Para os participantes dos Pacotes Standard e Single, será aplicada taxa administrativa de 20% (vinte por cento) sobre o valor de capa de cada livro vendido no âmbito da estrutura comercial dos Autores Independentes do Brasil durante a Bienal, ficando a CONTRATADA com esse percentual de cada venda.",
        "7.2. A taxa destina-se à cobertura dos custos de operação do coletivo, incluindo equipe, taxas de máquina de cartão, processamento, administração, controle e gestão das vendas realizadas no estande.",
        "7.3. A título exemplificativo, em uma venda de livro com valor de capa de R$ 50,00, será aplicada a seguinte composição:",
        "Valor de capa: R$ 50,00",
        "Taxa administrativa — 20%: R$ 10,00",
        "Valor destinado ao CONTRATANTE: R$ 40,00",
        "7.4. A taxa será aplicada exclusivamente sobre as vendas efetivamente realizadas e registradas, e seu valor será descontado do montante a ser repassado ao CONTRATANTE.",
        "7.5. A taxa não será cobrada sobre o valor de contratação do pacote e não representa aumento do investimento contratado para participação na Bienal.",
        "7.6. A taxa prevista nesta cláusula não se aplica a outros pacotes.",
        "7.7. O CONTRATANTE declara estar ciente e de acordo com essa condição no momento da contratação dos Pacotes Standard ou Single.",
      ],
    },
    {
      titulo: "CLÁUSULA 7ª — DO REPASSE DAS VENDAS",
      paragrafos: [
        "7.1. O repasse dos valores referentes às vendas realizadas será efetuado após a consolidação e conferência dos registros de comercialização.",
        "7.2. O prazo estimado para o repasse será de até 15 dias úteis após o encerramento da Bienal e a conclusão da conferência financeira.",
        "7.3. Eventuais divergências identificadas na conferência deverão ser comunicadas à CONTRATADA para análise e conciliação.",
      ],
    },
    {
      titulo: "CLÁUSULA 8ª — DAS CONDIÇÕES DE PAGAMENTO DO PACOTE",
      paragrafos: [`8.1. O valor do pacote escolhido será: ${valor}`],
    },
    {
      titulo: "CLÁUSULA 9ª — DA DESISTÊNCIA E CANCELAMENTO",
      paragrafos: [
        "9.1. Em razão dos compromissos financeiros, reservas, estrutura, planejamento, logística, organização e demais custos assumidos para a participação na Bienal, a desistência do CONTRATANTE estará sujeita às seguintes condições:",
        "I — DESISTÊNCIA COM MAIS DE 90 DIAS DE ANTECEDÊNCIA: multa contratual correspondente a 50% (cinquenta por cento) do valor total contratado.",
        "II — DESISTÊNCIA DENTRO DOS 90 DIAS QUE ANTECEDEM O EVENTO: multa contratual correspondente a 100% (cem por cento) do valor total contratado.",
        "9.2. Considerando que o início previsto da Bienal é 01 de outubro de 2027, a regra dos 90 dias será calculada tomando essa data como referência.",
        "9.3. A desistência deverá ser comunicada formalmente por escrito à CONTRATADA.",
        "9.4. Caso o CONTRATANTE tenha realizado pagamentos superiores ao valor da multa aplicável, será apurado eventual saldo remanescente.",
        "9.5. Caso os pagamentos realizados sejam inferiores ao valor da multa aplicável, o CONTRATANTE deverá complementar o valor correspondente.",
        "9.6. A simples ausência do CONTRATANTE durante a Bienal, sem comunicação formal de cancelamento, será considerada desistência e sujeita às condições previstas nesta cláusula.",
      ],
    },
    {
      titulo: "CLÁUSULA 10ª — DAS OBRIGAÇÕES DA CONTRATADA",
      paragrafos: [
        "10.1. São obrigações da CONTRATADA:",
        "a) organizar a participação coletiva;",
        "b) disponibilizar a estrutura correspondente ao pacote contratado;",
        "c) organizar os espaços de exposição;",
        "d) organizar a programação cultural;",
        "e) administrar os horários de lançamento;",
        "f) realizar o controle administrativo das vendas quando aplicável;",
        "g) realizar a prestação de contas das vendas realizadas;",
        "h) efetuar os repasses devidos aos participantes após a conferência dos valores.",
      ],
    },
    {
      titulo: "CLÁUSULA 11ª — DAS OBRIGAÇÕES DO CONTRATANTE",
      paragrafos: [
        "11.1. São obrigações do CONTRATANTE:",
        "a) realizar os pagamentos nas datas estabelecidas;",
        "b) fornecer informações corretas sobre seus livros;",
        "c) entregar os exemplares dentro dos prazos estabelecidos;",
        "d) respeitar as regras da Bienal e do espaço coletivo;",
        "e) cumprir os horários previamente agendados;",
        "f) responsabilizar-se pela regularidade editorial e autoral das obras;",
        "g) fornecer os dados bancários necessários para eventual repasse;",
        "h) informar qualquer alteração cadastral à CONTRATADA.",
      ],
    },
    {
      titulo: "CLÁUSULA 12ª — DA RESPONSABILIDADE SOBRE AS OBRAS",
      paragrafos: [
        "12.1. O CONTRATANTE declara ser responsável pela legitimidade e regularidade das obras disponibilizadas para exposição e comercialização.",
        "12.2. A CONTRATADA não será responsável por questões relacionadas à titularidade, direitos autorais, ISBN, conteúdo, edição, impressão ou regularidade jurídica das obras fornecidas pelo CONTRATANTE.",
        "12.3. Eventuais reclamações de terceiros relacionadas às obras serão de responsabilidade do CONTRATANTE, quando decorrentes de fatos a ele atribuíveis.",
      ],
    },
    {
      titulo: "CLÁUSULA 13ª — DA PROGRAMAÇÃO",
      paragrafos: [
        "13.1. Os horários de lançamento e demais atividades serão previamente organizados pela CONTRATADA.",
        "13.2. A definição dos horários observará a disponibilidade do espaço e a programação geral do estande.",
        "13.3. Eventuais alterações necessárias à organização do evento poderão ser realizadas pela CONTRATADA, mediante comunicação aos participantes.",
        "13.4. O não comparecimento do CONTRATANTE no horário previamente agendado não dará direito automático à restituição ou compensação do período não utilizado.",
      ],
    },
    {
      titulo: "CLÁUSULA 14ª — DA ALTERAÇÃO DA PROGRAMAÇÃO OU DO EVENTO",
      paragrafos: [
        "14.1. Alterações de datas, horários, regras de acesso, programação ou estrutura determinadas pela organização oficial da Bienal serão comunicadas aos participantes tão logo sejam informadas à CONTRATADA.",
        "14.2. A CONTRATADA não será responsabilizada por alterações determinadas exclusivamente pela organização oficial do evento ou por autoridades competentes, desde que não decorram de ação ou omissão comprovadamente atribuível à CONTRATADA.",
      ],
    },
    {
      titulo: "CLÁUSULA 15ª — DO USO DE NOME E MATERIAL DE DIVULGAÇÃO",
      paragrafos: [
        "15.1. O CONTRATANTE autoriza a utilização de seu nome artístico ou profissional, título das obras, imagens de divulgação e demais informações fornecidas para divulgação de sua participação na Bienal.",
        "15.2. A autorização será utilizada para fins institucionais, promocionais e de divulgação relacionados à participação no projeto.",
      ],
    },
    {
      titulo: "CLÁUSULA 16ª — DA AUSÊNCIA DE GARANTIA DE VENDAS",
      paragrafos: [
        "16.1. A contratação de qualquer pacote não garante ao CONTRATANTE quantidade mínima de vendas, faturamento, público, leitores ou resultado comercial.",
        "16.2. A CONTRATADA compromete-se com a disponibilização da estrutura e dos serviços previstos no pacote contratado, não sendo responsável pelo desempenho comercial individual de cada autor.",
      ],
    },
    {
      titulo: "CLÁUSULA 17ª — DA VIGÊNCIA",
      paragrafos: [
        "17.1. O presente contrato entra em vigor na data de sua assinatura e permanecerá válido até o cumprimento integral das obrigações assumidas pelas partes.",
        "17.2. As obrigações financeiras e de prestação de contas permanecerão vigentes até sua completa liquidação.",
      ],
    },
    {
      titulo: "CLÁUSULA 18ª — DAS DISPOSIÇÕES GERAIS",
      paragrafos: [
        "18.1. Qualquer alteração deste contrato deverá ser realizada por escrito.",
        "18.2. A contratação do pacote implica a ciência e concordância do CONTRATANTE com todas as condições estabelecidas neste instrumento.",
      ],
    },
    {
      titulo: "CLÁUSULA 19ª — DO FORO",
      paragrafos: [
        "19.1. Fica eleito o foro da comarca de Eusébio, Estado do Ceará, para dirimir quaisquer dúvidas ou controvérsias decorrentes deste contrato, ressalvados os direitos assegurados pela legislação aplicável.",
      ],
    },
  ];

  // Numera as cláusulas e os parágrafos na ordem em que aparecem (acrescentar uma cláusula não obriga a renumerar à mão).
  clausulas.forEach((c, idx) => {
    const n = idx + 1;
    c.titulo = c.titulo.replace(/CLÁUSULA \d+ª/, `CLÁUSULA ${n}ª`);
    c.paragrafos = c.paragrafos.map((p) => p.replace(/^\d+\.(\d+)\./, `${n}.$1.`));
  });

  return {
    numeroTexto,
    titulo: `CONTRATO DE PARTICIPAÇÃO NA ${NOME_EVENTO.toUpperCase()}`,
    abertura: ["Pelo presente instrumento particular, de um lado:"],
    contratada: `CONTRATADA: ${CONTRATADA.nomeFantasia}, pessoa jurídica de direito privado, inscrita no CNPJ sob nº ${CONTRATADA.cnpj}, com sede na ${CONTRATADA.endereco}, doravante denominada simplesmente CONTRATADA, neste ato representada por ${CONTRATADA.representante};`,
    conectivo: "e, de outro lado:",
    contratante: `CONTRATANTE/PARTICIPANTE: ${qualificarContratante(d)}`,
    preambuloFinal: `têm entre si justo e contratado o presente CONTRATO DE PARTICIPAÇÃO NA ${NOME_EVENTO.toUpperCase()}, mediante as cláusulas e condições seguintes.`,
    clausulas,
    fechamento: "E por estarem de acordo, as partes assinam o presente instrumento.",
    assinaturaContratadaNome: CONTRATADA.razaoSocial,
  };
}
