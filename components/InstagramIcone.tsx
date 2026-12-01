// Ícone do Instagram do Coletivo, usado no menu do site (computador e celular).

export const INSTAGRAM_URL = "https://www.instagram.com/autoresindependentes/";

/** Só o desenho do Instagram (herda a cor do texto). */
export function InstagramGlifo({ tamanho = 22 }: { tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Link com o ícone, para o menu do computador. */
export default function InstagramLink() {
  return (
    <a
      href={INSTAGRAM_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Instagram do Autores Independentes do Brasil (abre em outra aba)"
      title="Siga a gente no Instagram"
      className="icone-social"
      style={{ display: "inline-flex", alignItems: "center", color: "#262626" }}
    >
      <InstagramGlifo />
    </a>
  );
}
