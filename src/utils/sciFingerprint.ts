export interface SCIFingerprint {
  type: 'TEXT' | 'FILE';
  hash: string;
  originalName?: string;
  fileIndex?: number;
}

/**
 * Backend-compatible normalization:
 * NFKC -> collapse whitespace -> trim -> lowercase.
 */
export function normalizeSCIText(value = ''): string {
  return String(value)
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

async function sha256(data: BufferSource): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data);

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function createSCIFingerprints(
  title: string,
  content: string,
  files: File[] = []
): Promise<SCIFingerprint[]> {
  const normalizedText = [
    normalizeSCIText(title),
    normalizeSCIText(content)
  ].join('\n');

  const fingerprints: SCIFingerprint[] = [
    {
      type: 'TEXT',
      hash: await sha256(new TextEncoder().encode(normalizedText))
    }
  ];

  for (let index = 0; index < files.length; index++) {
    const file = files[index];

    fingerprints.push({
      type: 'FILE',
      hash: await sha256(await file.arrayBuffer()),
      originalName: file.name,
      fileIndex: index
    });
  }

  return fingerprints;
}
