import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";
import { fileURLToPath, URL } from "node:url";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  for (const name of ["VITE_CATALOG_URL", "VITE_API_URL"]) {
    const value = env[name];
    if (!value) throw Error(`Configure ${name}.`);
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw Error(`${name} deve ser uma URL HTTP(S) válida.`);
    }
    if (
      !/^https?:\/\//i.test(value) ||
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      /[?#]/.test(value) ||
      value.trim() !== value
    )
      throw Error(
        `${name} deve ser uma URL HTTP(S) sem credenciais, query ou fragmento.`,
      );
  }
  return {
    plugins: [tailwindcss()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
  };
});
