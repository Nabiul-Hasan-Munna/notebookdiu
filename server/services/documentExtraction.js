import { readFile, stat } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";
import WordExtractor from "word-extractor";
import AdmZip from "adm-zip";
import { XMLParser } from "fast-xml-parser";
import { UPLOAD_DIR } from "../middleware/upload.js";

const MAX_DOCUMENT_SIZE = 50 * 1024 * 1024;
const MAX_EXTRACTED_TEXT_CHARS = 500000;
const MAX_PPTX_SLIDES = 300;
const MAX_PPTX_XML_SIZE = 20 * 1024 * 1024;

const FORMAT_MIME_TYPES = {
  ".pdf": ["application/pdf"],
  ".doc": ["application/msword"],
  ".docx": [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
  ".pptx": [
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ],
};

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  trimValues: true,
  processEntities: true,
});

function validateExtractedText(text, format) {
  const cleaned = String(text || "").trim();

  if (!cleaned) {
    throw new Error(`${format} contains no extractable text.`);
  }

  if (cleaned.length > MAX_EXTRACTED_TEXT_CHARS) {
    throw new Error(
      `${format} exceeds the ${MAX_EXTRACTED_TEXT_CHARS} character extraction limit.`,
    );
  }

  return cleaned;
}

async function getSafeFile(file) {
  const originalName =
    file.originalname || file.file_name || file.filename || "";

  const extension = extname(originalName).toLowerCase();

  if (!FORMAT_MIME_TYPES[extension]) {
    throw new Error(
      `Unsupported document format: ${extension || "unknown"}`,
    );
  }

  const mimeType = String(
    file.mimetype || file.file_type || "",
  ).toLowerCase();

  if (!FORMAT_MIME_TYPES[extension].includes(mimeType)) {
    throw new Error(
      `Document extension and MIME type do not match: ${extension}`,
    );
  }

  const filename = basename(file.path || "");

  if (!filename) {
    throw new Error("Document attachment path is missing.");
  }

  const safePath = join(UPLOAD_DIR, filename);
  const fileStats = await stat(safePath);

  if (!fileStats.isFile()) {
    throw new Error("Document attachment is not a valid file.");
  }

  if (fileStats.size === 0) {
    throw new Error("Document attachment is empty.");
  }

  if (fileStats.size > MAX_DOCUMENT_SIZE) {
    throw new Error("Document exceeds the 50 MB extraction limit.");
  }

  return {
    extension,
    safePath,
  };
}

async function extractPDF(filePath) {
  const buffer = await readFile(filePath);
  const parser = new PDFParse({ data: buffer });

  try {
    const result = await parser.getText();
    return validateExtractedText(result.text, "PDF");
  } finally {
    await parser.destroy();
  }
}

async function extractDOC(filePath) {
  const extractor = new WordExtractor();
  const document = await extractor.extract(filePath);

  return validateExtractedText(
    document.getBody(),
    "DOC",
  );
}

async function extractDOCX(filePath) {
  const result = await mammoth.extractRawText({
    path: filePath,
  });

  return validateExtractedText(result.value, "DOCX");
}

function collectSlideText(node, output = []) {
  if (Array.isArray(node)) {
    for (const item of node) {
      collectSlideText(item, output);
    }

    return output;
  }

  if (!node || typeof node !== "object") {
    return output;
  }

  for (const [key, value] of Object.entries(node)) {
    if (key === "a:t") {
      const values = Array.isArray(value) ? value : [value];

      for (const item of values) {
        if (typeof item === "string" || typeof item === "number") {
          output.push(String(item));
        } else if (item && typeof item === "object") {
          if (item["#text"] !== undefined) {
            output.push(String(item["#text"]));
          }
        }
      }
    } else {
      collectSlideText(value, output);
    }
  }

  return output;
}

async function extractPPTX(filePath) {
  const zip = new AdmZip(filePath);
  const entries = zip.getEntries();

  const slideEntries = entries
    .filter(
      (entry) =>
        !entry.isDirectory &&
        /^ppt\/slides\/slide\d+\.xml$/i.test(entry.entryName),
    )
    .sort((a, b) => {
      const getNumber = (entry) =>
        Number(
          entry.entryName.match(/slide(\d+)\.xml/i)?.[1] || 0,
        );

      return getNumber(a) - getNumber(b);
    });

  if (slideEntries.length === 0) {
    throw new Error("PPTX contains no readable slides.");
  }

  if (slideEntries.length > MAX_PPTX_SLIDES) {
    throw new Error("PPTX exceeds the 300-slide extraction limit.");
  }

  let totalXmlSize = 0;
  const extractedSlides = [];

  for (const entry of slideEntries) {
    totalXmlSize += entry.header.size;

    if (totalXmlSize > MAX_PPTX_XML_SIZE) {
      throw new Error("PPTX slide XML exceeds the extraction size limit.");
    }

    const xml = entry.getData().toString("utf8");
    const parsed = xmlParser.parse(xml);
    const slideText = collectSlideText(parsed).join(" ").trim();

    if (slideText) {
      extractedSlides.push(
        `Slide ${slideEntries.indexOf(entry) + 1}:\n${slideText}`,
      );
    }
  }

  return validateExtractedText(
    extractedSlides.join("\n\n"),
    "PPTX",
  );
}

/**
 * Extract readable text from supported academic documents.
 *
 * Supported: PDF, DOC, DOCX, PPTX.
 *
 * Unsupported formats, invalid MIME types and extraction
 * failures throw errors. The moderation layer must handle
 * these errors by returning HUMAN_REVIEW.
 */
export async function extractDocumentText(file) {
  if (!file || typeof file !== "object") {
    throw new Error("Invalid document attachment.");
  }

  const { extension, safePath } = await getSafeFile(file);

  let text;

  switch (extension) {
    case ".pdf":
      text = await extractPDF(safePath);
      break;

    case ".doc":
      text = await extractDOC(safePath);
      break;

    case ".docx":
      text = await extractDOCX(safePath);
      break;

    case ".pptx":
      text = await extractPPTX(safePath);
      break;

    default:
      throw new Error("Unsupported document format.");
  }

  return {
    format: extension.slice(1).toUpperCase(),
    text,
  };
}
