import { Wallet } from "lucide-react";

/** Marca do app: ícone em degradê roxo→verde-água + nome. */
export function Marca({ compacta = false }: { compacta?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-brand-purple to-brand-teal text-white shadow-lg shadow-brand-teal/10">
        <Wallet className="size-[18px]" aria-hidden />
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-bold leading-tight">Finanças da casa</p>
        {!compacta && <p className="text-[11px] leading-tight text-muted-foreground">Gestão financeira</p>}
      </div>
    </div>
  );
}
