import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // typedRoutes disabled: reavaliado — ainda quebra com href genérico (LinkButton)
  // e alvos dinâmicos de redirect(). Exigiria tornar componentes de link
  // genéricos sobre Route<T> em vários arquivos; não compensa agora.
};

export default nextConfig;
