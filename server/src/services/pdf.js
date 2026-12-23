import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const pdfMake = require("pdfmake");

pdfMake.addFonts(require("pdfmake/fonts/Roboto.js"));

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// PDFs may only use the bundled fonts and logo, and uploaded employee files.
const poppins = path.join(serverRoot, "node_modules/@fontsource/poppins/files");
const allowedFolders = [
  poppins,
  path.join(serverRoot, "assets"),
  path.join(serverRoot, "node_modules/pdfmake/fonts"),
  path.resolve("uploads/employees"),
];
pdfMake.setLocalAccessPolicy((file) =>
  allowedFolders.some((folder) => path.resolve(file).startsWith(folder + path.sep))
);
pdfMake.setUrlAccessPolicy(() => false);

// Heading font of the company brochure.
pdfMake.addFonts({
  Poppins: {
    normal: path.join(poppins, "poppins-latin-500-normal.woff"),
    bold: path.join(poppins, "poppins-latin-600-normal.woff"),
  },
});

export const LOGO = path.join(serverRoot, "assets/utkal-group-logo.png");
export const NAVY = "#0B0A8F";
export const ORANGE = "#F57D20";
export const GREEN = "#4CAF3F";

export const renderPdf = (definition) =>
  pdfMake
    .createPdf({
      pageSize: "A4",
      pageMargins: [40, 70, 40, 45],
      defaultStyle: { font: "Roboto", fontSize: 9.5, lineHeight: 1.15 },
      ...definition,
    })
    .getBuffer();
