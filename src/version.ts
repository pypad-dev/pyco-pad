/** The release this page came from, from the version.json beside it (written by each release), or "not known" for a copy that has none (a development one). */
export async function readVersion(url = 'version.json'): Promise<string> {
  try {
    const response = await fetch(url);
    const { version } = await response.json();
    return typeof version === 'string' && version ? version : 'not known';
  } catch {
    return 'not known';
  }
}
