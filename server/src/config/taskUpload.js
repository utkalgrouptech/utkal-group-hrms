import fs from "fs";
import path from "path";
import multer from "multer";
import { HttpError } from "../utils/http.js";

const folder = path.resolve("uploads/tasks");
fs.mkdirSync(folder, { recursive: true });

// Browsers name the type of Office files differently, so the ending decides.
// Files are only ever sent back as a download.
const ENDINGS = [
  ".jpg", ".jpeg", ".png", ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".csv", ".txt",
];
const ending = (file) => path.extname(file.originalname).toLowerCase();

// Files added to a task: pictures, PDF and Office files
export default multer({
  storage: multer.diskStorage({
    destination: folder,
    filename: (req, file, done) => done(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ending(file)}`),
  }),
  fileFilter: (req, file, done) =>
    ENDINGS.includes(ending(file))
      ? done(null, true)
      : done(new HttpError(400, "Only pictures, PDF, Word, Excel, PowerPoint, CSV and text files are allowed")),
  defParamCharset: "utf8", // file names in Hindi or Odia
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});
