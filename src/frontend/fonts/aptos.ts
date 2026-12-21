import { readFile } from "node:fs/promises";

async function optionalFont(path: string) {
  try {
    return await readFile(path, "base64");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

const regular = optionalFont("src/frontend/fonts/aptos/Aptos-Regular.woff2");
const semiBold = optionalFont("src/frontend/fonts/aptos/Aptos-SemiBold.woff2");

export async function aptosStyles(invoice = false) {
  const faces = [
    {
      weight: 400,
      local: 'local("Aptos"), local("Aptos Regular")',
      data: await regular,
    },
    { weight: 600, local: 'local("Aptos SemiBold")', data: await semiBold },
  ];
  return faces
    .filter(({ weight }) => !invoice || weight === 400)
    .map(({ weight, local, data }) => {
      const source = data
        ? `, url(data:font/woff2;base64,${data}) format("woff2")`
        : "";
      return `@font-face { font-family: RentalAptos; font-weight: ${weight}; font-display: block; src: ${local}${source}; }`;
    })
    .join("\n");
}
