const PART_BYTES = 4 * 1024 * 1024;

export function splitRecording(blob: Blob) {
  const parts = Math.max(1, Math.ceil(blob.size / PART_BYTES));
  return Array.from({ length: parts }, (_, i) => blob.slice(i * PART_BYTES, (i + 1) * PART_BYTES, blob.type));
}
