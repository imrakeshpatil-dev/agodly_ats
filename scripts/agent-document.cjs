// Single-use, bounded parser for agent documents. No ATS configuration or secrets.
const chunks = [];
let length = 0;
process.stdin.on("data", chunk => {
  length += chunk.length;
  if (length > 10 * 1024 * 1024) process.exit(2);
  chunks.push(chunk);
});
process.stdin.on("end", async () => {
  try {
    const bytes = Buffer.concat(chunks);
    const type = process.argv[2];
    let text;
    if (type === "pdf") {
      const result = await require("pdf-parse")(new Uint8Array(bytes), { max: 101 });
      if (result.numpages > 100) throw Error();
      text = result.text;
    } else if (type === "docx") {
      const zip = await require("jszip").loadAsync(bytes);
      const entries = Object.values(zip.files);
      let expanded = 0;
      if (entries.length > 512 || !zip.file("word/document.xml")) throw Error();
      for (const entry of entries) {
        if (entry.dir) continue;
        const size = entry._data?.uncompressedSize;
        if (!Number.isSafeInteger(size) || size < 0 || (expanded += size) > 24 * 1024 * 1024) throw Error();
      }
      text = (await require("mammoth").extractRawText({buffer: bytes}, {externalFileAccess:false})).value;
    } else throw Error();
    if (typeof text !== "string" || text.length > 60000) throw Error();
    process.stdout.write(text);
  } catch { process.exitCode = 2; }
});
