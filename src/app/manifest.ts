import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Gestão Financeira",
    short_name: "Finanças",
    description: "Orçamento e projeção das finanças da casa",
    start_url: "/lancamentos",
    display: "standalone",
    background_color: "#fafaf9",
    theme_color: "#0f766e",
    lang: "pt-BR",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
