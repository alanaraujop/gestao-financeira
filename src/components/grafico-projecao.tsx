"use client";

import { useEffect, useRef, useState } from "react";
import { formatarReais, nomeMes } from "@/lib/dinheiro";

export interface PontoProjecao {
  mes: string;
  sobra: number;
  saldoFinal: number;
}

const M = { topo: 12, base: 22, esq: 62, dir: 8 };
// cores do tema (globals.css): mudam sozinhas entre claro e escuro
const COR_POSITIVO = "var(--grafico-positivo)";
const COR_NEGATIVO = "var(--grafico-negativo)";
const TINTA_2 = "var(--muted-foreground)";
const GRADE = "var(--grafico-grade)";
const BASE = "var(--grafico-base)";

/** Passo "redondo" (1, 2, 2,5 ou 5 × 10^n) para cerca de 4 marcas no eixo. */
function passoRedondo(amplitude: number) {
  const bruto = amplitude / 4 || 1;
  const base = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 2.5, 5, 10].map((m) => m * base).find((p) => p >= bruto)!;
}

function escala(valores: number[], A: number) {
  const passo = passoRedondo(Math.max(0, ...valores) - Math.min(0, ...valores));
  const lo = Math.floor(Math.min(0, ...valores) / passo) * passo;
  const hi = Math.ceil(Math.max(0, ...valores) / passo) * passo || passo;
  const y = (v: number) => M.topo + ((hi - v) / (hi - lo)) * (A - M.topo - M.base);
  const marcas: number[] = [];
  for (let m = lo; m <= hi + passo / 2; m += passo) marcas.push(m);
  return { y, marcas };
}

const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const rotuloEixo = (c: number) => `R$ ${compacto.format(c / 100)}`;

function Grafico({ titulo, pontos, valor, tipo, ativo, setAtivo, L }: {
  L: number;
  titulo: string;
  pontos: PontoProjecao[];
  valor: (p: PontoProjecao) => number;
  tipo: "barras" | "linha";
  ativo: number | null;
  setAtivo: (i: number | null) => void;
}) {
  const A = L < 500 ? 170 : 180;
  const vals = pontos.map(valor);
  const { y, marcas } = escala(vals, A);
  const largura = (L - M.esq - M.dir) / pontos.length;
  const x = (i: number) => M.esq + largura * i + largura / 2;
  const caminho = vals.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" ");

  return (
    <figure>
      <figcaption className="mb-1 text-xs font-medium text-muted-foreground">{titulo}</figcaption>
      <svg width={L} height={A} viewBox={`0 0 ${L} ${A}`} className="block" role="img" aria-label={titulo} onMouseLeave={() => setAtivo(null)}>
        {marcas.map((m, i) => (
          <g key={i}>
            <line x1={M.esq} x2={L - M.dir} y1={y(m)} y2={y(m)} stroke={GRADE} strokeWidth={1} />
            <text x={M.esq - 6} y={y(m)} dy="0.32em" textAnchor="end" fontSize={11} fill={TINTA_2}>
              {rotuloEixo(m)}
            </text>
          </g>
        ))}
        <line x1={M.esq} x2={L - M.dir} y1={y(0)} y2={y(0)} stroke={BASE} strokeWidth={1} />

        {tipo === "barras" &&
          vals.map((v, i) => {
            const w = Math.min(28, largura - 6);
            const topo = Math.min(y(v), y(0));
            const alt = Math.max(1, Math.abs(y(v) - y(0)));
            const r = Math.min(4, alt / 2, w / 2);
            // canto arredondado só na ponta do dado, ancorado na linha de base
            const x0 = x(i) - w / 2;
            const d =
              v >= 0
                ? `M${x0},${topo + alt} V${topo + r} Q${x0},${topo} ${x0 + r},${topo} H${x0 + w - r} Q${x0 + w},${topo} ${x0 + w},${topo + r} V${topo + alt} Z`
                : `M${x0},${topo} V${topo + alt - r} Q${x0},${topo + alt} ${x0 + r},${topo + alt} H${x0 + w - r} Q${x0 + w},${topo + alt} ${x0 + w},${topo + alt - r} V${topo} Z`;
            return <path key={i} d={d} fill={v >= 0 ? COR_POSITIVO : COR_NEGATIVO} opacity={ativo === null || ativo === i ? 1 : 0.45} />;
          })}

        {tipo === "linha" && (
          <>
            <path d={caminho} fill="none" stroke={COR_POSITIVO} strokeWidth={2} strokeLinejoin="round" />
            {ativo !== null && (
              <>
                <line x1={x(ativo)} x2={x(ativo)} y1={M.topo} y2={A - M.base} stroke={BASE} strokeWidth={1} />
                <circle cx={x(ativo)} cy={y(vals[ativo])} r={4.5} fill={COR_POSITIVO} stroke="var(--surface-container)" strokeWidth={2} />
              </>
            )}
          </>
        )}

        {pontos.map((p, i) =>
          largura < 30 && i % 2 ? null : (
            <text key={p.mes} x={x(i)} y={A - 6} textAnchor="middle" fontSize={11} fill={TINTA_2}>
              {nomeMes(p.mes, false)}
            </text>
          ),
        )}

        {/* áreas de toque maiores que as marcas */}
        {pontos.map((p, i) => (
          <rect
            key={p.mes}
            x={M.esq + largura * i}
            y={0}
            width={largura}
            height={A}
            fill="transparent"
            onMouseEnter={() => setAtivo(i)}
            onTouchStart={() => setAtivo(i)}
          />
        ))}
      </svg>
    </figure>
  );
}

export function GraficoProjecao({ pontos }: { pontos: PontoProjecao[] }) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const [L, setL] = useState(0);
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // desenha na largura real: o texto do gráfico não encolhe no celular
    const el = caixa.current!;
    const obs = new ResizeObserver(([e]) => setL(Math.floor(e.contentRect.width)));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const p = ativo !== null ? pontos[ativo] : null;
  return (
    <div className="space-y-4" ref={caixa}>
      <div className="h-10 text-sm" aria-live="polite">
        {p ? (
          <p>
            <span className="font-medium">{nomeMes(p.mes)}</span>
            <span className="text-muted-foreground"> · sobra </span>
            <span className="num">{formatarReais(p.sobra)}</span>
            <span className="text-muted-foreground"> · saldo no fim do mês </span>
            <span className="num">{formatarReais(p.saldoFinal)}</span>
          </p>
        ) : (
          <p className="text-muted-foreground">Passe o mouse ou toque num mês para ver os valores.</p>
        )}
      </div>
      {L > 0 && (
        <>
          <Grafico L={L} titulo="Sobra do mês" pontos={pontos} valor={(x) => x.sobra} tipo="barras" ativo={ativo} setAtivo={setAtivo} />
          <Grafico L={L} titulo="Saldo projetado no fim do mês" pontos={pontos} valor={(x) => x.saldoFinal} tipo="linha" ativo={ativo} setAtivo={setAtivo} />
        </>
      )}
    </div>
  );
}
