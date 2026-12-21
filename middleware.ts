import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  encryptSession,
  decryptSession,
  INACTIVITY_TIMEOUT_SECONDS,
  type SessionPayload,
  type AdminSessionPayload,
  type EquipeSessionPayload,
} from "@/lib/sessionCore";
import { HINT_AUTOR, HINT_ADMIN } from "@/lib/contaHint";

const AUTHOR_COOKIE = "aib_session";
const ADMIN_COOKIE = "aib_admin_session";
const EQUIPE_COOKIE = "aib_equipe_session";

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: INACTIVITY_TIMEOUT_SECONDS,
};

// Cookie "dica" para o cabeçalho público saber, no navegador, que há sessão (ver lib/contaHint.ts).
const HINT_OPTIONS = { ...COOKIE_OPTIONS, httpOnly: false };

/**
 * Renova a sessão (autor e/ou admin) a cada requisição autenticada, deslizando a janela
 * de expiração 30 minutos para frente. Sem atividade nenhuma nesse período — por exemplo,
 * computador desligado durante a noite — a sessão simplesmente expira.
 */
export async function middleware(request: NextRequest) {
  const response = NextResponse.next();

  const authorToken = request.cookies.get(AUTHOR_COOKIE)?.value;
  const authorPayload = await decryptSession<SessionPayload>(authorToken);
  if (authorPayload?.authorId) {
    const renovado = await encryptSession({ authorId: authorPayload.authorId }, `${INACTIVITY_TIMEOUT_SECONDS}s`);
    response.cookies.set(AUTHOR_COOKIE, renovado, COOKIE_OPTIONS);
    response.cookies.set(HINT_AUTOR, "1", HINT_OPTIONS);
  } else if (request.cookies.has(HINT_AUTOR)) {
    response.cookies.delete(HINT_AUTOR);
  }

  const adminToken = request.cookies.get(ADMIN_COOKIE)?.value;
  const adminPayload = await decryptSession<AdminSessionPayload>(adminToken);
  if (adminPayload?.adminId) {
    const renovado = await encryptSession({ adminId: adminPayload.adminId }, `${INACTIVITY_TIMEOUT_SECONDS}s`);
    response.cookies.set(ADMIN_COOKIE, renovado, COOKIE_OPTIONS);
    response.cookies.set(HINT_ADMIN, "1", HINT_OPTIONS);
  } else if (request.cookies.has(HINT_ADMIN)) {
    response.cookies.delete(HINT_ADMIN);
  }

  const equipeToken = request.cookies.get(EQUIPE_COOKIE)?.value;
  const equipePayload = await decryptSession<EquipeSessionPayload>(equipeToken);
  if (equipePayload?.equipeId) {
    const renovado = await encryptSession({ equipeId: equipePayload.equipeId }, `${INACTIVITY_TIMEOUT_SECONDS}s`);
    response.cookies.set(EQUIPE_COOKIE, renovado, COOKIE_OPTIONS);
  }

  return response;
}

// Só roda para quem tem sessão (ou o cookie "dica"). Visitante sem login não passa pelo middleware,
// o que evita uma execução a mais por página e por pré-carregamento de link.
// Os valores ficam escritos direto aqui porque o Next lê o matcher no build e ignora variáveis.
export const config = {
  matcher: [
    { source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|svg|ico|gif)$).*)", has: [{ type: "cookie", key: "aib_session" }] },
    { source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|svg|ico|gif)$).*)", has: [{ type: "cookie", key: "aib_admin_session" }] },
    { source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|svg|ico|gif)$).*)", has: [{ type: "cookie", key: "aib_equipe_session" }] },
    { source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|svg|ico|gif)$).*)", has: [{ type: "cookie", key: "aib_tem_painel" }] },
    { source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|svg|ico|gif)$).*)", has: [{ type: "cookie", key: "aib_tem_admin" }] },
  ],
};
