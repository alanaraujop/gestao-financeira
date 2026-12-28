type Cat = { id: string; nome: string; pai_id: string | null; tipo: string };

/** <option>s agrupados: categoria de nível 1 e suas subcategorias. */
export function OpcoesCategoria({ categorias, tipo }: { categorias: Cat[]; tipo: string }) {
  const raizes = categorias.filter((c) => !c.pai_id && c.tipo === tipo);
  return (
    <>
      {raizes.map((r) => {
        const filhas = categorias.filter((c) => c.pai_id === r.id);
        return filhas.length ? (
          <optgroup key={r.id} label={r.nome}>
            <option value={r.id}>{r.nome} (geral)</option>
            {filhas.map((f) => (
              <option key={f.id} value={f.id}>{f.nome}</option>
            ))}
          </optgroup>
        ) : (
          <option key={r.id} value={r.id}>{r.nome}</option>
        );
      })}
    </>
  );
}
