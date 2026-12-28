import type { ComponentProps, ReactNode } from "react";
import { formatarReais } from "@/lib/dinheiro";

/** Título da página: sobretítulo em caixa alta + título em Ubuntu. */
export function CabecalhoPagina({ sobretitulo, titulo, descricao, acoes }: {
  sobretitulo: string;
  titulo: ReactNode;
  descricao?: ReactNode;
  acoes?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p className="mb-1 text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">{sobretitulo}</p>
        <h1 className="font-display text-3xl font-bold text-foreground">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm text-muted-foreground">{descricao}</p>}
      </div>
      {acoes && <div className="flex shrink-0 items-center gap-2">{acoes}</div>}
    </div>
  );
}

export function Cartao({ titulo, acao, children, className = "" }: {
  titulo?: ReactNode;
  acao?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-border-subtle bg-surface-container p-5 ${className}`}>
      {(titulo || acao) && (
        <header className="mb-4 flex items-center justify-between gap-2">
          {titulo && <h2 className="font-display text-base font-semibold leading-tight text-foreground">{titulo}</h2>}
          {acao}
        </header>
      )}
      {children}
    </section>
  );
}

/** Número de destaque (cartões de resumo). */
export function Indicador({ rotulo, children, detalhe }: { rotulo: string; children: ReactNode; detalhe?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-border-subtle bg-surface-container p-5">
      <p className="text-xs font-medium text-muted-foreground">{rotulo}</p>
      <div className="font-display text-xl font-bold leading-none text-foreground sm:text-3xl">{children}</div>
      {detalhe && <div className="text-xs text-muted-foreground">{detalhe}</div>}
    </div>
  );
}

export function Valor({ centavos, sinal = false, className = "" }: {
  centavos: number;
  sinal?: boolean;
  className?: string;
}) {
  const cor = sinal ? (centavos < 0 ? "text-negativo" : "text-positivo") : "";
  return <span className={`num ${cor} ${className}`}>{formatarReais(centavos)}</span>;
}

/** Etiqueta de estado (previsto, aberta, vencida...). */
export function Etiqueta({ tom = "neutro", children, className = "" }: {
  tom?: "neutro" | "info" | "alerta" | "negativo" | "positivo" | "marca";
  children: ReactNode;
  className?: string;
}) {
  const tons = {
    neutro: "border-border-subtle bg-surface-variant text-muted-foreground",
    info: "border-info/20 bg-info/10 text-info",
    alerta: "border-alerta/20 bg-alerta/10 text-alerta",
    negativo: "border-negativo/20 bg-negativo/10 text-negativo",
    positivo: "border-positivo/20 bg-positivo/10 text-positivo",
    marca: "border-brand-teal/20 bg-brand-teal/10 text-destaque",
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${tons[tom]} ${className}`}>
      {children}
    </span>
  );
}

/** Caixa de aviso dentro de um cartão. */
export function Aviso({ tom = "alerta", children, className = "" }: {
  tom?: "alerta" | "positivo" | "info";
  children: ReactNode;
  className?: string;
}) {
  const tons = {
    alerta: "border-alerta/20 bg-alerta/10",
    positivo: "border-positivo/20 bg-positivo/10",
    info: "border-info/20 bg-info/10",
  };
  return <div className={`rounded-xl border px-3 py-2 text-sm text-foreground ${tons[tom]} ${className}`}>{children}</div>;
}

export function Rotulo({ children }: { children: ReactNode }) {
  return <span className="mb-1.5 block text-xs font-semibold text-muted-foreground">{children}</span>;
}

/** Classe dos campos; exportada para os selects compactos das tabelas. */
export const estiloCampo =
  "w-full rounded-xl border border-borda-campo bg-campo px-3.5 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/60 focus:border-brand-teal/60 focus:ring-4 focus:ring-brand-teal/10 disabled:opacity-50";

export const estiloCampoCompacto =
  "rounded-lg border border-borda-campo bg-campo px-2 py-1 text-xs text-foreground outline-none transition focus:border-brand-teal/60 focus:ring-2 focus:ring-brand-teal/10";

export function Campo({ rotulo, className = "", ...props }: ComponentProps<"input"> & { rotulo: string }) {
  return (
    <label className={`block ${className}`}>
      <Rotulo>{rotulo}</Rotulo>
      <input className={estiloCampo} {...props} />
    </label>
  );
}

export function Selecao({ rotulo, className = "", children, ...props }: ComponentProps<"select"> & {
  rotulo: string;
}) {
  return (
    <label className={`block ${className}`}>
      <Rotulo>{rotulo}</Rotulo>
      <select className={estiloCampo} {...props}>
        {children}
      </select>
    </label>
  );
}

export function Botao({ variante = "primario", className = "", ...props }: ComponentProps<"button"> & {
  variante?: "primario" | "secundario" | "perigo" | "link";
}) {
  const estilos = {
    primario: "rounded-xl bg-brand-teal px-5 py-2.5 font-bold text-on-brand shadow-lg shadow-brand-teal/10 hover:bg-brand-teal/90 active:scale-[0.98]",
    secundario: "rounded-xl border border-borda-campo bg-transparent px-5 py-2.5 font-bold text-foreground hover:bg-surface-variant active:scale-[0.98]",
    perigo: "rounded-lg px-2 py-1 font-semibold text-negativo hover:bg-negativo/10",
    link: "rounded-lg px-1 font-semibold text-destaque underline-offset-4 hover:underline",
  };
  return (
    <button
      className={`text-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal disabled:pointer-events-none disabled:opacity-50 ${estilos[variante]} ${className}`}
      {...props}
    />
  );
}

/** Abas de escolha (ex.: despesa / receita). */
export const estiloAba = (ativa: boolean) =>
  `flex-1 rounded-lg px-3 py-1.5 text-center text-sm font-semibold transition ${
    ativa ? "bg-surface-variant text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
  }`;

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-sm text-muted-foreground">{children}</p>;
}

export function Carregando() {
  return (
    <div className="space-y-4" aria-label="Carregando">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl border border-border-subtle bg-surface-container" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl border border-border-subtle bg-surface-container" />
    </div>
  );
}
