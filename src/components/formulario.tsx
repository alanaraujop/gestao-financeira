"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";

export type EstadoAcao = { erro?: string; ok?: number } | undefined;

/**
 * Formulário ligado a uma Server Action. Envia por onSubmit (e não por `action`)
 * para o React não limpar os campos sozinho: em caso de erro, o que foi
 * digitado fica; só limpa depois de salvar, se `limparAoSalvar`.
 */
export function Formulario({ acao, children, className = "", limparAoSalvar = true }: {
  acao: (estado: EstadoAcao, dados: FormData) => Promise<EstadoAcao>;
  children: ReactNode;
  className?: string;
  limparAoSalvar?: boolean;
}) {
  const [estado, executar, pendente] = useActionState(acao, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok && limparAoSalvar) ref.current?.reset();
  }, [estado, limparAoSalvar]);
  return (
    <form
      ref={ref}
      className={className}
      aria-busy={pendente}
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        startTransition(() => executar(dados));
      }}
    >
      <fieldset disabled={pendente} className="contents">
        {children}
      </fieldset>
      {estado?.erro && <p className="mt-2 text-sm text-negativo" role="alert">{estado.erro}</p>}
    </form>
  );
}
