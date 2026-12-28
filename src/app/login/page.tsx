import { Formulario } from "@/components/formulario";
import { Marca } from "@/components/marca";
import { Botao, Campo } from "@/components/ui";
import { entrar } from "./acoes";

export default function Login() {
  return (
    <main className="flex min-h-svh w-full">
      <div className="relative z-10 flex w-full flex-col justify-center px-8 sm:px-16 lg:w-[45%] lg:px-24 xl:w-[40%]">
        <div className="mx-auto w-full max-w-[380px]">
          <div className="mb-10">
            <Marca />
          </div>
          <h1 className="mb-2 font-display text-3xl font-bold tracking-tight">Entrar</h1>
          <p className="mb-8 text-sm text-muted-foreground">Orçamento, cartões e projeção das finanças da casa.</p>
          <Formulario acao={entrar} limparAoSalvar={false} className="flex flex-col gap-5">
            <Campo rotulo="E-mail" name="email" type="email" autoComplete="username" required />
            <Campo rotulo="Senha" name="senha" type="password" autoComplete="current-password" required />
            <Botao type="submit" className="mt-2 h-12 w-full">Entrar</Botao>
          </Formulario>
        </div>
      </div>

      {/* painel visual (telas largas) */}
      <div className="relative hidden flex-1 overflow-hidden bg-surface-container lg:block" aria-hidden>
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgb(127_127_127/0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgb(127_127_127/0.06)_1px,transparent_1px)] bg-size-[64px_64px]" />
        <div className="absolute left-[-10%] top-[-10%] h-1/2 w-1/2 rounded-full bg-brand-purple opacity-20 blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] h-1/2 w-1/2 rounded-full bg-brand-teal opacity-20 blur-[120px]" />
        <div className="absolute left-1/2 top-1/2 w-full max-w-md -translate-x-1/2 -translate-y-1/2 px-8">
          <div className="rounded-2xl border border-border-subtle bg-surface-dark/60 p-8 shadow-2xl backdrop-blur-2xl">
            <p className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">Sobra prevista</p>
            <p className="mt-2 font-display text-4xl font-bold">Mês a mês</p>
            <div className="mt-8 flex h-28 items-end gap-2">
              {[40, 55, 35, 70, 60, 85, 75, 95].map((h, i) => (
                <div key={i} className="flex-1 rounded-t-md bg-brand-teal/80" style={{ height: `${h}%` }} />
              ))}
            </div>
            <p className="mt-6 text-sm text-muted-foreground">Fixos, variáveis, faturas e investimentos numa só projeção.</p>
          </div>
        </div>
      </div>
    </main>
  );
}
