/** Why an address cannot be used, as a key under app.connect.errors. */
export type ClinicUrlProblem = 'INVALID_ADDRESS' | 'HTTPS_REQUIRED';

const PRIVATE_HOST = /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[a-z0-9-]+\.local)$/i;

/**
 * Turns what a person types ("cabinet-du-lac.tn", or a page copied from the
 * browser) into the origin of the clinic's server. Plain http is only accepted
 * for a server on the same local network, for trying the app out: medical data
 * never crosses the internet unencrypted.
 */
export function parseClinicUrl(input: string): { url: string } | { problem: ClinicUrlProblem } {
  const text = input.trim();
  // Written by hand rather than with URL, whose support varies between phone engines.
  const m = /^(?:(https?):\/\/)?([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::(\d{1,5}))?(?:[/?#]\S*)?$/i.exec(text);
  if (!m) return { problem: 'INVALID_ADDRESS' };
  const host = m[2]!.toLowerCase();
  const local = PRIVATE_HOST.test(host);
  if (!local && (!host.includes('.') || host.includes('..'))) return { problem: 'INVALID_ADDRESS' };
  if (m[3] && Number(m[3]) > 65535) return { problem: 'INVALID_ADDRESS' };
  const scheme = m[1]?.toLowerCase() ?? (local ? 'http' : 'https');
  if (scheme === 'http' && !local) return { problem: 'HTTPS_REQUIRED' };
  return { url: `${scheme}://${host}${m[3] ? `:${m[3]}` : ''}` };
}
