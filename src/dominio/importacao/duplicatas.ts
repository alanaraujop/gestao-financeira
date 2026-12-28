import type { Data } from "../datas";

export interface Existente {
  id: string;
  data: Data;
  valor: number;
  idExterno: string | null;
  previsto?: boolean; // previsto de fixo: o valor real costuma variar um pouco
}

export interface Candidato {
  data: Data;
  valor: number;
  idExterno: string | null;
}

const dias = (a: Data, b: Data) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/**
 * Para cada item importado, o lançamento que provavelmente é o mesmo:
 * mesmo identificador do banco; ou mesmo valor com data até 3 dias de
 * diferença (lançado à mão antes); ou um previsto de fixo com mesmo sinal,
 * até 15% de diferença e 5 dias. Valor exato tem preferência. Cada
 * existente casa com um item só.
 */
export function acharDuplicatas(itens: Candidato[], existentes: Existente[], toleranciaDias = 3): (string | null)[] {
  const usados = new Set<string>();
  const proximoPrevisto = (e: Existente, item: Candidato) =>
    e.previsto === true &&
    Math.sign(e.valor) === Math.sign(item.valor) &&
    Math.abs(e.valor - item.valor) <= Math.abs(e.valor) * 0.15 &&
    dias(e.data, item.data) <= 5;
  const pontuacao = (e: Existente, item: Candidato) => (e.valor === item.valor ? 0 : 100) + dias(e.data, item.data);
  return itens.map((item) => {
    const porId = item.idExterno && existentes.find((e) => e.idExterno === item.idExterno && !usados.has(e.id));
    const achado =
      porId ||
      existentes
        .filter(
          (e) =>
            !usados.has(e.id) &&
            ((e.valor === item.valor && dias(e.data, item.data) <= toleranciaDias) || proximoPrevisto(e, item)),
        )
        .sort((a, b) => pontuacao(a, item) - pontuacao(b, item))[0];
    if (!achado) return null;
    usados.add(achado.id);
    return achado.id;
  });
}
