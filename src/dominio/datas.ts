// Datas como strings ISO ("2027-03-15") e meses como "2027-03".
// Evita fuso horário: nada aqui usa horas.

export type Data = string; // YYYY-MM-DD
export type Mes = string; // YYYY-MM

export function mesDe(data: Data): Mes {
  return data.slice(0, 7);
}

export function partes(mes: Mes): [number, number] {
  const [a, m] = mes.split("-").map(Number);
  return [a, m];
}

export function somarMeses(mes: Mes, n: number): Mes {
  const [a, m] = partes(mes);
  const total = a * 12 + (m - 1) + n;
  const ano = Math.floor(total / 12);
  const mm = (total % 12) + 1;
  return `${ano}-${String(mm).padStart(2, "0")}`;
}

export function diasNoMes(mes: Mes): number {
  const [a, m] = partes(mes);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

/** Dia `dia` do mês; se o mês for mais curto, usa o último dia. */
export function dataNoMes(mes: Mes, dia: number): Data {
  const d = Math.min(dia, diasNoMes(mes));
  return `${mes}-${String(d).padStart(2, "0")}`;
}

export function diaDe(data: Data): number {
  return Number(data.slice(8, 10));
}

/** Mesma data n meses depois, ajustando para o fim do mês quando preciso. */
export function somarMesesData(data: Data, n: number): Data {
  return dataNoMes(somarMeses(mesDe(data), n), diaDe(data));
}

export function primeiroDia(mes: Mes): Data {
  return `${mes}-01`;
}

export function mesesEntre(de: Mes, ate: Mes): Mes[] {
  const r: Mes[] = [];
  for (let m = de; m <= ate; m = somarMeses(m, 1)) r.push(m);
  return r;
}
