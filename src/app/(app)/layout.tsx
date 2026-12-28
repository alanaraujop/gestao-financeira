import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { AlternarTema, MenuLateral, MenuTopo, TituloTopo } from "@/components/navegacao";
import { Marca } from "@/components/marca";
import { sair } from "@/app/login/acoes";

export default function LayoutApp({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-svh">
      {/* barra lateral (telas largas) */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-border-subtle bg-surface-container lg:flex">
        <div className="px-4 pb-4 pt-5">
          <Marca />
        </div>
        <div className="flex-1 overflow-y-auto px-3">
          <Suspense fallback={null}>
            <MenuLateral />
          </Suspense>
        </div>
        <div className="space-y-0.5 border-t border-border-subtle p-3">
          <AlternarTema />
          <form action={sair}>
            <button className="flex w-full items-center gap-2.5 rounded-lg p-2 text-sm text-muted-foreground transition hover:bg-negativo/10 hover:text-negativo">
              <LogOut className="size-4 shrink-0" aria-hidden />
              <span>Sair</span>
            </button>
          </form>
          <div className="mt-2 flex items-center gap-3 border-t border-border-subtle px-2 pt-3">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-brand-purple to-brand-teal text-xs font-bold text-white">
              C
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight">Casa</p>
              <p className="text-[11px] leading-tight text-muted-foreground">Finanças da família</p>
            </div>
          </div>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-10 border-b border-border-subtle bg-surface-container/90 px-4 backdrop-blur-xl">
          <div className="flex h-14 items-center justify-between gap-2">
            <div className="lg:hidden">
              <Marca compacta />
            </div>
            <div className="hidden lg:block">
              <Suspense fallback={null}>
                <TituloTopo />
              </Suspense>
            </div>
            <div className="flex items-center gap-1 lg:hidden">
              <AlternarTema compacto />
              <form action={sair}>
                <button aria-label="Sair" title="Sair" className="rounded-lg p-2 text-muted-foreground hover:bg-negativo/10 hover:text-negativo">
                  <LogOut className="size-4" aria-hidden />
                </button>
              </form>
            </div>
          </div>
          <div className="lg:hidden">
            <Suspense fallback={<div className="h-11" />}>
              <MenuTopo />
            </Suspense>
          </div>
        </header>
        <main className="mx-auto max-w-[1380px] p-4 pb-16 md:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
