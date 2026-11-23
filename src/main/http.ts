import { net } from 'electron';

/**
 * All outbound API calls go through Electron's `net` (Chromium network stack)
 * so the system proxy / PAC settings are honoured — Node's fetch ignores them.
 */
export async function apiFetch(
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: string | Uint8Array } = {},
): Promise<Response> {
  const request: any = {
    method: init.method ?? 'GET',
    headers: init.headers ?? {},
  };
  if (init.body !== undefined) {
    request.body = typeof init.body === 'string' ? init.body : new Uint8Array(init.body);
  }
  return net.fetch(url, request);
}

export function buildMultipart(
  fields: Array<{ name: string; value?: string; file?: { name: string; type: string; data: Buffer } }>,
): { body: Buffer; contentType: string } {
  const boundary = '----TypeEcho' + Math.random().toString(16).slice(2);
  const parts: Buffer[] = [];
  for (const f of fields) {
    parts.push(Buffer.from(`--${boundary}\r\n`));
    if (f.file) {
      parts.push(
        Buffer.from(
          `Content-Disposition: form-data; name="${f.name}"; filename="${f.file.name}"\r\n` +
            `Content-Type: ${f.file.type}\r\n\r\n`,
        ),
      );
      parts.push(f.file.data);
      parts.push(Buffer.from('\r\n'));
    } else {
      parts.push(Buffer.from(`Content-Disposition: form-data; name="${f.name}"\r\n\r\n${f.value ?? ''}\r\n`));
    }
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` };
}
