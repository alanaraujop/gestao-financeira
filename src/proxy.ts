import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Renova a sessão do Supabase e manda para /login quem não estiver autenticado. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (lista, headers) => {
          lista.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          lista.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
        },
      },
    },
  );

  const { data, error } = await supabase.auth.getClaims();
  const logado = Boolean(data?.claims);
  const naLogin = request.nextUrl.pathname.startsWith("/login");

  // Sessão que não existe mais no servidor (ex.: banco local recriado):
  // apaga os cookies para não tentar renovar de novo a cada página.
  if (!logado && error) {
    for (const c of request.cookies.getAll()) {
      if (c.name.startsWith("sb-")) response.cookies.delete(c.name);
    }
  }

  if (!logado && !naLogin) return redirecionar("/login");
  if (logado && naLogin) return redirecionar("/");
  return response;

  /** Redireciona levando junto os cookies que a renovação gravou ou apagou. */
  function redirecionar(destino: string) {
    const r = NextResponse.redirect(new URL(destino, request.url));
    for (const c of response.cookies.getAll()) r.cookies.set(c);
    return r;
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|ico)$).*)"],
};
