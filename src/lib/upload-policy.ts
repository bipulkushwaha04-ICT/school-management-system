/** Central upload allowlist. Never trust a client-supplied MIME type. */
export const UPLOAD_CONTENT_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export const ALLOWED_UPLOAD_EXTENSIONS = Object.keys(UPLOAD_CONTENT_TYPES);

export function uploadContentType(ext: string): string {
  return UPLOAD_CONTENT_TYPES[ext.toLowerCase()] ?? "application/octet-stream";
}
