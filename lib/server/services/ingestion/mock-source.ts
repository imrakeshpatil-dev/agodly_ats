import JSZip from "jszip";
import type { DriveFile } from "../drive/drive-client";

export const mockFolders = [
  { folderId: "mock-inbox-one", ownerUserId: "mock-recruiter-a" },
  { folderId: "mock-inbox-two", ownerUserId: "mock-recruiter-b" }
];

export interface InboxFile extends DriveFile {
  version: string;
  folderId: string;
  uploadedByUserId: string;
  uploadedAt: string;
  bytes: Buffer;
}

export type InboxSource = (target?: string) => Promise<InboxFile[]>;
const wordMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const uploadedAt = "2026-12-01T09:00:00.000Z";

// Fixed ZIP member times keep file checksums stable between preview and approval.
export async function syntheticDocx(lines: string[]) {
  const zip = new JSZip();
  const options = { date: new Date(uploadedAt), createFolders: false };
  const sections = lines.map((line) => {
    const text = line.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    return `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;
  });
  zip.file("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>', options);
  zip.file("word/document.xml", `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${sections.join("")}</w:body></w:document>`, options);
  return zip.generateAsync({ type: "nodebuffer" });
}

// A one-page ASCII fixture with a real text layer, read by the normal PDF parser.
export function syntheticPdf(lines: string[]) {
  const stream = ["BT /F1 11 Tf 48 750 Td", ...lines.map((line) =>
    `(${line.replace(/[()\\]/g, "\\$&")}) Tj 0 -19 Td`), "ET"].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((body, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += "xref\n0 6\n0000000000 65535 f \n";
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  return Buffer.from(pdf + `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, "ascii");
}

const first = [
  "Avery Sample", "avery@example.test", "+1 202-555-0101", "Designation: Oracle Fusion Consultant",
  "Total experience: 9 years", "Current company: Example ERP Labs", "Location: Pune",
  "Skills: Oracle Fusion, VBCS, Redwood, OIC", "Project: Implemented supplier onboarding using VBCS and OIC.",
  "Education: BSc Computer Science", "Certification: Example ERP Certificate", "Notice period: 30 days"
];
const second = [
  "Morgan Example", "morgan@example.test", "+1 202-555-0102", "Designation: Data Engineer",
  "Total experience: 7 years", "Current company: Example Data Systems", "Location: Hyderabad",
  "Skills: Microsoft Fabric, Python, Snowflake", "Project: Built lakehouse pipelines for order analytics."
];
export const mockInbox: InboxSource = async () => {
  const doc = await syntheticDocx(first);
  const item = (id: string, index: number, bytes: Buffer, ext = "docx", version = "1"): InboxFile => ({
    id: "mock-" + id, name: id + "." + ext, version, bytes, size: String(bytes.length), uploadedAt,
    uploadedByUserId: mockFolders[index].ownerUserId, folderId: mockFolders[index].folderId,
    mimeType: ext === "pdf" ? "application/pdf" : ext === "doc" ? "application/msword" : wordMime
  });
  const files = [
    item("fusion", 0, doc),
    item("fabric", 1, syntheticPdf(second), "pdf"),
    item("copy", 1, doc),
    item("revision", 1, await syntheticDocx([...first, "Project: Added invoice automation."]), "docx", "2"),
    item("similar", 0, await syntheticDocx(second.map((line, i) => i === 1 ? "other@example.test" : i === 2 ? "+1 202-555-0105" : line))),
    item("no-contact", 0, await syntheticDocx(["Terry Fixture", ...second.slice(3)])),
    item("scan", 1, syntheticPdf([]), "pdf"),
    item("legacy", 0, Buffer.from("Synthetic legacy document"), "doc")
  ];
  return files.map((file, i) => ({ ...file, uploadedAt:new Date(Date.parse(uploadedAt) + i * 1000).toISOString() }));
};
