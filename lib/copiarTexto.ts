// Copia um texto para a área de transferência no navegador (com alternativa para navegadores antigos).

function copiarViaTextarea(texto: string): boolean {
  const textarea = document.createElement("textarea");
  textarea.value = texto;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  let sucesso = false;
  try {
    sucesso = document.execCommand("copy");
  } catch {
    sucesso = false;
  }
  document.body.removeChild(textarea);
  return sucesso;
}

/** Devolve true se copiou. */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return copiarViaTextarea(texto);
  }
}
