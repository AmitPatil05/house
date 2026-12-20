export interface ParsedTrackMetadata {
  title: string;
  artist: string;
  artworkUrl: string | null;
}

function readSynchsafeInt(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

function readUint24(view: DataView, offset: number): number {
  return (
    (view.getUint8(offset) << 16) |
    (view.getUint8(offset + 1) << 8) |
    view.getUint8(offset + 2)
  );
}

function decodeTextBytes(bytes: Uint8Array, encoding: number): string {
  try {
    if (encoding === 0) {
      return new TextDecoder('iso-8859-1').decode(bytes);
    }
    if (encoding === 1) {
      // UTF-16 with BOM
      if (bytes.length >= 2) {
        if (bytes[0] === 0xff && bytes[1] === 0xfe) {
          return new TextDecoder('utf-16le').decode(bytes.subarray(2));
        }
        if (bytes[0] === 0xfe && bytes[1] === 0xff) {
          return new TextDecoder('utf-16be').decode(bytes.subarray(2));
        }
      }
      return new TextDecoder('utf-16le').decode(bytes);
    }
    if (encoding === 2) {
      return new TextDecoder('utf-16be').decode(bytes);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function stripNulls(value: string): string {
  return value.replace(/\0+/g, '').trim();
}

function findNullTerminator(bytes: Uint8Array, start: number, doubleByte: boolean): number {
  if (doubleByte) {
    for (let i = start; i + 1 < bytes.length; i += 2) {
      if (bytes[i] === 0 && bytes[i + 1] === 0) return i;
    }
    return -1;
  }
  for (let i = start; i < bytes.length; i++) {
    if (bytes[i] === 0) return i;
  }
  return -1;
}

function parseApicFrame(payload: Uint8Array, isV22: boolean): string | null {
  if (payload.length < 4) return null;
  const encoding = payload[0];
  const isUtf16 = encoding === 1 || encoding === 2;

  let cursor = 1;
  let mimeType = 'image/jpeg';

  if (isV22) {
    // 3-byte image format code: JPG / PNG
    const fmt = String.fromCharCode(payload[1], payload[2], payload[3]).toUpperCase();
    mimeType = fmt === 'PNG' ? 'image/png' : 'image/jpeg';
    cursor = 4;
  } else {
    const mimeEnd = findNullTerminator(payload, cursor, false);
    if (mimeEnd === -1) return null;
    const rawMime = stripNulls(decodeTextBytes(payload.subarray(cursor, mimeEnd), 0));
    if (rawMime) {
      mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    }
    cursor = mimeEnd + 1;
  }

  // Skip picture type byte
  if (cursor >= payload.length) return null;
  cursor += 1;

  // Skip null-terminated description string
  const descEnd = findNullTerminator(payload, cursor, isUtf16);
  if (descEnd === -1) return null;
  cursor = descEnd + (isUtf16 ? 2 : 1);

  if (cursor >= payload.length) return null;
  const imageBytes = payload.slice(cursor);
  if (imageBytes.byteLength < 16) return null;

  const blob = new Blob([imageBytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

export function cleanFilenameToMetadata(filename: string): { title: string; artist: string } {
  const withoutExt = filename.replace(/\.[^/.]+$/, '');
  const cleaned = withoutExt.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();

  const dashMatch = cleaned.split(/\s+[-–—]\s+/);
  if (dashMatch.length >= 2) {
    return {
      artist: dashMatch[0].trim() || 'Local Import',
      title: dashMatch.slice(1).join(' - ').trim() || cleaned,
    };
  }

  return {
    title: cleaned || 'Untitled Track',
    artist: 'Local Import',
  };
}

/**
 * Lightweight zero-dependency ID3v2 parser extracting title, artist, and embedded APIC artwork.
 * Falls back cleanly to the filename when tags are missing or unreadable.
 */
export function parseId3Metadata(buffer: ArrayBuffer, filename: string): ParsedTrackMetadata {
  const fallback = cleanFilenameToMetadata(filename);
  let title = '';
  let artist = '';
  let artworkUrl: string | null = null;

  try {
    const view = new DataView(buffer);
    if (view.byteLength < 10) {
      return { ...fallback, artworkUrl: null };
    }

    const header =
      String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2));
    if (header !== 'ID3') {
      return { ...fallback, artworkUrl: null };
    }

    const majorVersion = view.getUint8(3);
    const flags = view.getUint8(5);
    const tagSize = readSynchsafeInt(view, 6);
    const tagEnd = Math.min(view.byteLength, 10 + tagSize);

    let offset = 10;

    // Skip extended header if present (v2.3 / v2.4)
    if ((flags & 0x40) !== 0 && offset + 4 <= tagEnd) {
      const extSize =
        majorVersion === 4
          ? readSynchsafeInt(view, offset)
          : view.getUint32(offset, false);
      offset += majorVersion === 4 ? extSize : extSize + 4;
    }

    const isV22 = majorVersion === 2;
    const frameHeaderSize = isV22 ? 6 : 10;

    while (offset + frameHeaderSize <= tagEnd) {
      const frameId = isV22
        ? String.fromCharCode(
            view.getUint8(offset),
            view.getUint8(offset + 1),
            view.getUint8(offset + 2)
          )
        : String.fromCharCode(
            view.getUint8(offset),
            view.getUint8(offset + 1),
            view.getUint8(offset + 2),
            view.getUint8(offset + 3)
          );

      // Zero padding marks the end of frames
      if (!/^[A-Z0-9]{3,4}$/.test(frameId)) {
        break;
      }

      const frameSize = isV22
        ? readUint24(view, offset + 3)
        : majorVersion === 4
        ? readSynchsafeInt(view, offset + 4)
        : view.getUint32(offset + 4, false);

      if (frameSize <= 0 || offset + frameHeaderSize + frameSize > tagEnd) {
        break;
      }

      const payloadStart = offset + frameHeaderSize;
      const payload = new Uint8Array(buffer, payloadStart, frameSize);

      if ((frameId === 'TIT2' || frameId === 'TT2') && payload.length > 1) {
        title = stripNulls(decodeTextBytes(payload.subarray(1), payload[0]));
      } else if ((frameId === 'TPE1' || frameId === 'TP1') && payload.length > 1) {
        artist = stripNulls(decodeTextBytes(payload.subarray(1), payload[0]));
      } else if ((frameId === 'APIC' || frameId === 'PIC') && !artworkUrl) {
        artworkUrl = parseApicFrame(payload, isV22);
      }

      offset += frameHeaderSize + frameSize;
    }
  } catch {
    // Gracefully fall back below
  }

  return {
    title: title || fallback.title,
    artist: artist || fallback.artist,
    artworkUrl,
  };
}
