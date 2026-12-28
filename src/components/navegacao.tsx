"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  CalendarClock,
  CreditCard,
  FileUp,
  LayoutDashboard,
  Moon,
  PiggyBank,
  Sun,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useSyncExternalStore } from "react";

type Item = { href: string; rotulo: string; icone: LucideIcon };

const grupos: { rotulo: string; itens: Item[] }[] = [
  { rotulo: "Visão geral", itens: [{ href: "/", rotulo: "Início", icone: LayoutDashboard }] },
  {
    rotulo: "Dia a dia",
    itens: [
      { href: "/lancamentos", rotulo: "Lançamentos", icone: ArrowLeftRight },
      { href: "/cartoes", rotulo: "Cartões", icone: CreditCard },
      { href: "/importar", rotulo: "Importar", icone: FileUp },
    ],
  },
  {
    rotulo: "Planejamento",
    itens: [
      { href: "/fixos", rotulo: "Fixos e receitas", icone: CalendarClock },
      { href: "/orcamento", rotulo: "Orçamento", icone: PiggyBank },
      { href: "/contas", rotulo: "Contas", icone: Wallet },
    ],
  },
];

const todos = grupos.flatMap((g) => g.itens);
const ativo = (href: string, atual: string) => (href === "/" ? atual === "/" : atual.startsWith(href));

/** Menu da barra lateral (telas largas). */
export function MenuLateral() {
  const atual = usePathname();
  return (
    <nav className="space-y-5">
      {grupos.map((g) => (
        <div key={g.rotulo}>
          <p className="mb-1.5 px-2 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground/80">{g.rotulo}</p>
          <ul className="space-y-0.5">
            {g.itens.map(({ href, rotulo, icone: Icone }) => {
              const sim = ativo(href, atual);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={sim ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-lg p-2 text-sm transition-all active:scale-[0.98] ${
                      sim
                        ? "bg-surface-variant font-semibold text-foreground"
                        : "text-muted-foreground hover:bg-surface-variant hover:text-foreground"
                    }`}
                  >
                    <Icone className={`size-4 shrink-0 ${sim ? "text-brand-teal" : ""}`} aria-hidden />
                    <span className="truncate">{rotulo}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Menu em linha (celular), abaixo do topo. */
export function MenuTopo() {
  const atual = usePathname();
  return (
    <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-3">
      {todos.map(({ href, rotulo, icone: Icone }) => {
        const sim = ativo(href, atual);
        return (
          <Link
            key={href}
            href={href}
            aria-current={sim ? "page" : undefined}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${
              sim ? "bg-surface-variant font-semibold text-foreground" : "text-muted-foreground"
            }`}
          >
            <Icone className={`size-4 ${sim ? "text-brand-teal" : ""}`} aria-hidden />
            {rotulo}
          </Link>
        );
      })}
    </nav>
  );
}

/** Nome da página atual, no topo. */
export function TituloTopo() {
  const atual = usePathname();
  const item = todos.find((i) => ativo(i.href, atual));
  return (
    <span className="select-none text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      {item?.rotulo ?? "Finanças da casa"}
    </span>
  );
}

// --- tema claro/escuro (guardado no navegador; escuro é o padrão) ---
const ouvintes = new Set<() => void>();
const assinar = (f: () => void) => (ouvintes.add(f), () => ouvintes.delete(f));
const ehEscuro = () => document.documentElement.classList.contains("dark");

export function AlternarTema({ compacto = false }: { compacto?: boolean }) {
  const escuro = useSyncExternalStore(assinar, ehEscuro, () => true);
  const trocar = () => {
    const novo = !ehEscuro();
    document.documentElement.classList.toggle("dark", novo);
    try {
      localStorage.setItem("tema", novo ? "escuro" : "claro");
    } catch {}
    ouvintes.forEach((f) => f());
  };
  const Icone = escuro ? Sun : Moon;
  const rotulo = escuro ? "Tema claro" : "Tema escuro";
  return (
    <button
      type="button"
      onClick={trocar}
      aria-label={rotulo}
      title={rotulo}
      className={`flex items-center gap-2.5 rounded-lg p-2 text-sm text-muted-foreground transition hover:bg-surface-variant hover:text-foreground ${compacto ? "" : "w-full"}`}
    >
      <Icone className="size-4 shrink-0" aria-hidden />
      {!compacto && <span>{rotulo}</span>}
    </button>
  );
}
