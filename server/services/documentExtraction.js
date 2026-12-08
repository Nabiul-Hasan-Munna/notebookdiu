import { readFile, stat } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";
import WordExtractor from "word-extractor";
import AdmZip from "adm-zip";
import { XMLParser } from "fast-xml-parser";
import { UPLOAD_DIR } from "../middleware/upload.js";

const MAX_DOCUMENT_SIZE = 50 * 1024 * 1024;

// Maximum representative text retained from one document.
const MAX_EXTRACTED_TEXT_CHARS = 50000;

// Maximum pages/slides sampled from a large document.
const MAX_PDF_SAMPLE_PAGES = 40;
const MAX_PPTX_SAMPLE_SLIDES = 40;

// Maximum combined XML size of selected PPTX slides.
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

/**
 * Select evenly distributed items from a document.
 */
function selectEvenlySpacedItems(items, maximum) {
  if (items.length <= maximum) {
    return items;
  }

  if (maximum <= 1) {
    return [items[0]];
  }

  const selected = [];
  const used = new Set();

  for (let i = 0; i < maximum; i++) {
    const index = Math.round((i * (items.length - 1)) / (maximum - 1));

    if (!used.has(index)) {
      selected.push(items[index]);
      used.add(index);
    }
  }

  return selected;
}

/**
 * Keep representative text from beginning, middle and end.
 *
 * Used for DOC and DOCX where the installed extraction
 * libraries return the document body as a complete string.
 */
function sampleTextEvenly(text, maximum) {
  const source = String(text || "").trim();

  if (!source) {
    return "";
  }

  if (source.length <= maximum) {
    return source;
  }

  const sectionCount = 5;
  const sectionSize = Math.floor(maximum / sectionCount);
  const maxStart = source.length - sectionSize;

  const sections = [];

  for (let i = 0; i < sectionCount; i++) {
    const start = Math.round((i * maxStart) / (sectionCount - 1));

    const section = source.slice(start, start + sectionSize).trim();

    if (section) {
      sections.push(`[Document section ${i + 1}/${sectionCount}]\n${section}`);
    }
  }

  return sections.join("\n\n").slice(0, maximum);
}

/**
 * Validate and bound extracted document text.
 *
 * Large documents are sampled instead of rejected.
 */
function validateExtractedText(text, format) {
  const cleaned = String(text || "").trim();

  if (!cleaned) {
    throw new Error(`${format} contains no extractable text.`);
  }

  return sampleTextEvenly(cleaned, MAX_EXTRACTED_TEXT_CHARS);
}

async function getSafeFile(file) {
  const originalName =
    file.originalname || file.file_name || file.filename || "";

  const extension = extname(originalName).toLowerCase();

  if (!FORMAT_MIME_TYPES[extension]) {
    throw new Error(`Unsupported document format: ${extension || "unknown"}`);
  }

  const mimeType = String(file.mimetype || file.file_type || "").toLowerCase();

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

/**
 * PDF:
 * Extract selected pages only.
 * Never concatenate the entire PDF text.
 */
async function extractPDF(filePath) {
  const buffer = await readFile(filePath);
  const parser = new PDFParse({ data: buffer });

  try {
    const info = await parser.getInfo();
    const totalPages = Number(info.total);

    if (!Number.isInteger(totalPages) || totalPages < 1) {
      throw new Error("PDF contains no readable pages.");
    }

    const allPages = Array.from(
      { length: totalPages },
      (_, index) => index + 1,
    );

    const selectedPages = selectEvenlySpacedItems(
      allPages,
      MAX_PDF_SAMPLE_PAGES,
    );

    const extractedParts = [];
    let remaining = MAX_EXTRACTED_TEXT_CHARS;

    for (const pageNumber of selectedPages) {
      if (remaining <= 0) {
        break;
      }

      // Parse only one selected page at a time.
      const result = await parser.getText({
        partial: [pageNumber],
        pageJoiner: "",
      });

      const pageText =
        result.pages?.find((page) => page.num === pageNumber)?.text ||
        result.pages?.[0]?.text ||
        "";

      if (!pageText.trim()) {
        continue;
      }

      const header = `\n[PDF page ${pageNumber}/${totalPages}]\n`;

      const available = Math.max(0, remaining - header.length);

      if (available <= 0) {
        break;
      }

      const boundedPageText = pageText.trim().slice(0, available);

      extractedParts.push(header + boundedPageText);

      remaining -= header.length + boundedPageText.length;
    }

    console.log(
      `[Document Sampling] PDF: ${selectedPages.length}/${totalPages} pages selected; ${MAX_EXTRACTED_TEXT_CHARS - remaining} characters retained.`,
    );

    return validateExtractedText(extractedParts.join("\n"), "PDF");
  } finally {
    await parser.destroy();
  }
}

/**
 * Legacy DOC extraction.
 */
async function extractDOC(filePath) {
  const extractor = new WordExtractor();
  const document = await extractor.extract(filePath);

  const body = document.getBody();

  return validateExtractedText(body, "DOC");
}

/**
 * DOCX extraction.
 */
async function extractDOCX(filePath) {
  const result = await mammoth.extractRawText({
    path: filePath,
  });

  return validateExtractedText(result.value, "DOCX");
}

/**
 * Collect PPTX XML text without retaining unlimited text.
 */
function collectSlideText(node, state) {
  if (state.remaining <= 0 || !node) {
    return;
  }

  if (Array.isArray(node)) {
    for (const item of node) {
      if (state.remaining <= 0) {
        break;
      }

      collectSlideText(item, state);
    }

    return;
  }

  if (typeof node !== "object") {
    return;
  }

  for (const [key, value] of Object.entries(node)) {
    if (state.remaining <= 0) {
      break;
    }

    if (key === "a:t") {
      const values = Array.isArray(value) ? value : [value];

      for (const item of values) {
        if (state.remaining <= 0) {
          break;
        }

        let text = "";

        if (typeof item === "string" || typeof item === "number") {
          text = String(item);
        } else if (
          item &&
          typeof item === "object" &&
          item["#text"] !== undefined
        ) {
          text = String(item["#text"]);
        }

        if (text) {
          const bounded = text.slice(0, state.remaining);

          state.parts.push(bounded);
          state.remaining -= bounded.length;
        }
      }
    } else {
      collectSlideText(value, state);
    }
  }
}

/**
 * PPTX:
 * Sample evenly distributed slides.
 */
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
        Number(entry.entryName.match(/slide(\d+)\.xml/i)?.[1] || 0);

      return getNumber(a) - getNumber(b);
    });

  if (slideEntries.length === 0) {
    throw new Error("PPTX contains no readable slides.");
  }

  const selectedSlides = selectEvenlySpacedItems(
    slideEntries,
    MAX_PPTX_SAMPLE_SLIDES,
  );

  let totalXmlSize = 0;
  let remaining = MAX_EXTRACTED_TEXT_CHARS;

  const extractedSlides = [];

  for (const entry of selectedSlides) {
    if (remaining <= 0) {
      break;
    }

    totalXmlSize += entry.header.size;

    if (totalXmlSize > MAX_PPTX_XML_SIZE) {
      throw new Error(
        "Selected PPTX slide XML exceeds the extraction size limit.",
      );
    }

    const xml = entry.getData().toString("utf8");
    const parsed = xmlParser.parse(xml);

    const state = {
      parts: [],
      remaining: Math.max(0, remaining - 30),
    };

    collectSlideText(parsed, state);

    const slideText = state.parts.join(" ").trim();

    if (!slideText) {
      continue;
    }

    const slideNumber = Number(
      entry.entryName.match(/slide(\d+)\.xml/i)?.[1] || 0,
    );

    const header = `\n[Slide ${slideNumber}]\n`;
    const available = Math.max(0, remaining - header.length);

    if (available <= 0) {
      break;
    }

    const boundedText = slideText.slice(0, available);

    extractedSlides.push(header + boundedText);

    remaining -= header.length + boundedText.length;
  }

  console.log(
    `[Document Sampling] PPTX: ${selectedSlides.length}/${slideEntries.length} slides selected; ${MAX_EXTRACTED_TEXT_CHARS - remaining} characters retained.`,
  );

  return validateExtractedText(extractedSlides.join("\n"), "PPTX");
}

/**
 * Extract representative readable text from supported documents.
 *
 * Supported: PDF, DOC, DOCX and PPTX.
 *
 * Large documents are sampled rather than rejected
 * solely because their extracted text exceeds 500,000 chars.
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

  console.log(
    `[Document Extraction] ${extension.toUpperCase()}: ${text.length} representative characters extracted.`,
  );

  return {
    format: extension.slice(1).toUpperCase(),
    text,
  };
}
