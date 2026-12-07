import QRCode from "qrcode";

const BASE64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function uint8ToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;

    out += BASE64_ALPHABET[(triplet >> 18) & 0x3f];
    out += BASE64_ALPHABET[(triplet >> 12) & 0x3f];
    out += i + 1 < bytes.length ? BASE64_ALPHABET[(triplet >> 6) & 0x3f] : "=";
    out += i + 2 < bytes.length ? BASE64_ALPHABET[triplet & 0x3f] : "=";
  }
  return out;
}

/**
 * Generates a crisp, uncompressed 24-bit BMP data URI for a QR code
 * using pure JavaScript (works in React Native <Image /> without native SVG/Canvas).
 */
export function generateQrBmpDataUri(text: string, targetWidth = 280): string {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const moduleCount = qr.modules.size;
  const margin = 2;
  const totalModules = moduleCount + margin * 2;
  const scale = Math.max(4, Math.floor(targetWidth / totalModules));
  const size = totalModules * scale;

  const rowStride = Math.ceil((size * 3) / 4) * 4;
  const pixelBytes = rowStride * size;
  const fileSize = 54 + pixelBytes;

  const buffer = new Uint8Array(fileSize);
  const view = new DataView(buffer.buffer);

  // BMP File Header (14 bytes)
  buffer[0] = 0x42; // 'B'
  buffer[1] = 0x4d; // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true); // pixel data offset

  // DIB Header (BITMAPINFOHEADER, 40 bytes)
  view.setUint32(14, 40, true);
  view.setInt32(18, size, true);
  view.setInt32(22, size, true); // positive = bottom-up
  view.setUint16(26, 1, true); // planes
  view.setUint16(28, 24, true); // bits per pixel
  view.setUint32(34, pixelBytes, true);

  // Fill white background
  buffer.fill(0xff, 54);

  // Paint dark modules (#0b0d14 -> BGR: 0x14, 0x0d, 0x0b)
  for (let my = 0; my < moduleCount; my++) {
    for (let mx = 0; mx < moduleCount; mx++) {
      if (!qr.modules.get(my, mx)) continue;

      const startX = (mx + margin) * scale;
      const startY = (my + margin) * scale;

      for (let dy = 0; dy < scale; dy++) {
        // BMP bottom-up row index
        const bmpRow = size - 1 - (startY + dy);
        const rowOffset = 54 + bmpRow * rowStride;
        for (let dx = 0; dx < scale; dx++) {
          const px = rowOffset + (startX + dx) * 3;
          buffer[px] = 0x14;
          buffer[px + 1] = 0x0d;
          buffer[px + 2] = 0x0b;
        }
      }
    }
  }

  return `data:image/bmp;base64,${uint8ToBase64(buffer)}`;
}
