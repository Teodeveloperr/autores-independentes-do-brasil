// Código de rastreio do pedido de livro físico, informado pelo autor ao marcar "Enviado".
// Usado no navegador (painel do autor) e no servidor, por isso não importa nada de servidor.

/** Formato dos Correios: 2 letras + 9 números + 2 letras (ex.: AA123456789BR). */
const FORMATO_CORREIOS = /^[A-Z]{2}\d{9}[A-Z]{2}$/;
/** Outras transportadoras: letras, números e hífen, de 6 a 30 caracteres. */
const FORMATO_GERAL = /^[A-Z0-9-]{6,30}$/;

/** Tira espaços e deixa em maiúsculas ("aa 123456789 br" vira "AA123456789BR"). */
export function normalizarCodigoRastreio(texto: string): string {
  return String(texto ?? "").replace(/\s+/g, "").toUpperCase();
}

export function ehCodigoCorreios(codigo: string): boolean {
  return FORMATO_CORREIOS.test(codigo);
}

/** Confere o código já normalizado. Devolve a mensagem do problema, ou null se está certo. */
export function validarCodigoRastreio(codigo: string): string | null {
  if (!codigo) return "Informe o código de rastreio do envio.";
  if (FORMATO_CORREIOS.test(codigo) || FORMATO_GERAL.test(codigo)) return null;
  return "Código de rastreio inválido. Nos Correios ele tem 13 caracteres, como AA123456789BR.";
}

/** Página de rastreamento dos Correios (o comprador digita ou cola o código ali). */
export const URL_RASTREIO_CORREIOS = "https://rastreamento.correios.com.br/app/index.php";
