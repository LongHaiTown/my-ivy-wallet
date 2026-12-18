/**
 * Pure TypeScript ZIP + UTF-16 helpers for browser preview (`pnpm dev`)
 * when Tauri Rust commands are unavailable.
 */

export function decodeTextBytes(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return decodeUtf16(bytes.subarray(2), false);
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return decodeUtf16(bytes.subarray(2), true);
  }
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf
  ) {
    return new TextDecoder("utf-8").decode(bytes.subarray(3));
  }

  // Heuristic for UTF-16 without BOM
  if (bytes.length >= 4 && bytes.length % 2 === 0) {
    if (bytes[0] === 0x00 && bytes[1] !== 0x00 && bytes[2] === 0x00) {
      return decodeUtf16(bytes, false);
    }
    if (bytes[0] !== 0x00 && bytes[1] === 0x00 && bytes[3] === 0x00) {
      return decodeUtf16(bytes, true);
    }
  }

  return new TextDecoder("utf-8").decode(bytes);
}

function decodeUtf16(bytes: Uint8Array, littleEndian: boolean): string {
  const usableLen = bytes.length - (bytes.length % 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, usableLen);
  const chunks: string[] = [];
  const batch = 8192;
  let codes: number[] = [];

  for (let i = 0; i < usableLen; i += 2) {
    codes.push(view.getUint16(i, littleEndian));
    if (codes.length >= batch) {
      chunks.push(String.fromCharCode(...codes));
      codes = [];
    }
  }
  if (codes.length > 0) {
    chunks.push(String.fromCharCode(...codes));
  }
  return chunks.join("");
}

export function encodeUtf16BeWithBom(text: string): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(2 + text.length * 2);
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  bytes[0] = 0xfe;
  bytes[1] = 0xff;
  for (let i = 0; i < text.length; i++) {
    view.setUint16(2 + i * 2, text.charCodeAt(i), false);
  }
  return bytes;
}

export async function extractJsonFromZipBytes(
  zipBytes: Uint8Array
): Promise<string> {
  const view = new DataView(
    zipBytes.buffer,
    zipBytes.byteOffset,
    zipBytes.byteLength
  );

  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  const minOffset = Math.max(0, zipBytes.length - 65557);
  for (let i = zipBytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Không tìm thấy cấu trúc ZIP hợp lệ.");
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  let cursor = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > zipBytes.length || view.getUint32(cursor, true) !== 0x02014b50) {
      break;
    }
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const fileNameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    const nameBytes = zipBytes.subarray(cursor + 46, cursor + 46 + fileNameLen);
    const entryName = new TextDecoder("utf-8").decode(nameBytes);
    cursor += 46 + fileNameLen + extraLen + commentLen;

    if (entryName.endsWith("/") || !entryName.toLowerCase().endsWith(".json")) {
      continue;
    }

    if (
      localHeaderOffset + 30 > zipBytes.length ||
      view.getUint32(localHeaderOffset, true) !== 0x04034b50
    ) {
      throw new Error("Header entry trong file ZIP bị lỗi.");
    }

    const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const compressed = zipBytes.subarray(dataStart, dataStart + compressedSize);

    if (method === 0) {
      return decodeTextBytes(compressed);
    }
    if (method === 8) {
      if (typeof DecompressionStream === "undefined") {
        throw new Error(
          "Trình duyệt không hỗ trợ giải nén DEFLATE. Vui lòng chạy qua app desktop Tauri."
        );
      }
      const rawBuffer = compressed.buffer.slice(
        compressed.byteOffset,
        compressed.byteOffset + compressed.byteLength
      ) as ArrayBuffer;
      const stream = new Blob([rawBuffer])
        .stream()
        .pipeThrough(new DecompressionStream("deflate-raw"));
      const decompressed = new Uint8Array(
        await new Response(stream).arrayBuffer()
      );
      return decodeTextBytes(decompressed);
    }
    throw new Error(`Phương thức nén ZIP (${method}) chưa được hỗ trợ.`);
  }

  throw new Error("Không tìm thấy file .json bên trong file ZIP.");
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function createSingleFileZipBytes(
  fileName: string,
  contentBytes: Uint8Array
): Uint8Array<ArrayBuffer> {
  const nameBytes = new TextEncoder().encode(fileName);
  const crc = crc32(contentBytes);
  const size = contentBytes.length;

  const localHeaderSize = 30 + nameBytes.length;
  const cdHeaderSize = 46 + nameBytes.length;
  const eocdSize = 22;
  const totalSize = localHeaderSize + size + cdHeaderSize + eocdSize;

  const buf = new ArrayBuffer(totalSize);
  const out = new Uint8Array(buf);
  const view = new DataView(buf);

  // Local file header (STORE method 0)
  let p = 0;
  view.setUint32(p, 0x04034b50, true);
  view.setUint16(p + 4, 20, true); // version needed
  view.setUint16(p + 6, 0x0800, true); // UTF-8 filename flag
  view.setUint16(p + 8, 0, true); // compression: STORE
  view.setUint16(p + 10, 0, true); // mod time
  view.setUint16(p + 12, 0, true); // mod date
  view.setUint32(p + 14, crc, true);
  view.setUint32(p + 18, size, true);
  view.setUint32(p + 22, size, true);
  view.setUint16(p + 26, nameBytes.length, true);
  view.setUint16(p + 28, 0, true);
  out.set(nameBytes, p + 30);
  p += localHeaderSize;

  out.set(contentBytes, p);
  p += size;

  // Central directory header
  const cdOffset = p;
  view.setUint32(p, 0x02014b50, true);
  view.setUint16(p + 4, 20, true);
  view.setUint16(p + 6, 20, true);
  view.setUint16(p + 8, 0x0800, true);
  view.setUint16(p + 10, 0, true);
  view.setUint16(p + 12, 0, true);
  view.setUint16(p + 14, 0, true);
  view.setUint32(p + 16, crc, true);
  view.setUint32(p + 20, size, true);
  view.setUint32(p + 24, size, true);
  view.setUint16(p + 28, nameBytes.length, true);
  view.setUint16(p + 30, 0, true);
  view.setUint16(p + 32, 0, true);
  view.setUint16(p + 34, 0, true);
  view.setUint16(p + 36, 0, true);
  view.setUint32(p + 38, 0, true);
  view.setUint32(p + 42, 0, true); // local header offset
  out.set(nameBytes, p + 46);
  p += cdHeaderSize;

  // End of central directory
  view.setUint32(p, 0x06054b50, true);
  view.setUint16(p + 4, 0, true);
  view.setUint16(p + 6, 0, true);
  view.setUint16(p + 8, 1, true);
  view.setUint16(p + 10, 1, true);
  view.setUint32(p + 12, cdHeaderSize, true);
  view.setUint32(p + 16, cdOffset, true);
  view.setUint16(p + 20, 0, true);

  return out;
}
