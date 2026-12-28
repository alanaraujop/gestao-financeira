import { type Data, type Mes, dataNoMes, mesesEntre } from "./datas";

export interface Vigencia {
  aPartirDe: Mes;
  valor: number; // centavos, positivo
}

/** Valor vigente no mês: a vigência mais recente com aPartirDe ≤ mês. */
export function valorVigente(vigencias: Vigencia[], mes: Mes): number | null {
  let escolhida: Vigencia | null = null;
  for (const v of vigencias) {
    if (v.aPartirDe <= mes && (!escolhida || v.aPartirDe > escolhida.aPartirDe)) escolhida = v;
  }
  return escolhida?.valor ?? null;
}

export interface Recorrencia {
  id: string;
  natureza: "despesa" | "receita";
  diaDoMes: number;
  inicioMes: Mes;
  fimMes: Mes | null;
  vigencias: Vigencia[];
}

export interface PrevistoExistente {
  id: string;
  mes: Mes;
  status: "previsto" | "confirmado";
  editadoManualmente: boolean;
  valor: number; // com sinal
  data: Data;
}

export interface PrevistoDesejado {
  mes: Mes;
  data: Data;
  valor: number; // com sinal
}

export interface PlanoRecorrencia {
  criar: PrevistoDesejado[];
  atualizar: (PrevistoDesejado & { id: string })[];
  remover: string[];
}

/**
 * Compara os previstos que deveriam existir na janela [de, ate] com os que existem.
 * Lançamentos confirmados ou editados à mão nunca são tocados.
 */
export function planejarPrevistos(
  rec: Recorrencia,
  de: Mes,
  ate: Mes,
  existentes: PrevistoExistente[],
): PlanoRecorrencia {
  const plano: PlanoRecorrencia = { criar: [], atualizar: [], remover: [] };
  const porMes = new Map(existentes.map((e) => [e.mes, e]));
  const sinal = rec.natureza === "despesa" ? -1 : 1;

  for (const mes of mesesEntre(de, ate)) {
    const ativo = mes >= rec.inicioMes && (rec.fimMes === null || mes <= rec.fimMes);
    const valor = ativo ? valorVigente(rec.vigencias, mes) : null;
    const existente = porMes.get(mes);
    const protegido = existente && (existente.status === "confirmado" || existente.editadoManualmente);

    if (valor === null) {
      if (existente && !protegido) plano.remover.push(existente.id);
      continue;
    }
    const desejado = { mes, data: dataNoMes(mes, rec.diaDoMes), valor: sinal * valor };
    if (!existente) plano.criar.push(desejado);
    else if (!protegido && (existente.valor !== desejado.valor || existente.data !== desejado.data)) {
      plano.atualizar.push({ ...desejado, id: existente.id });
    }
  }
  return plano;
}
