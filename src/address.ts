// The pad's address (docs/PROTOCOL.md). Options (`sync=true&rows=8&…`) can follow `?` or follow `#`, and the code can follow `#` as `c=` (compressed, what Share copies) or `b=` (plain
// base64, a code image's link). The part after `?` is part of what a browser keeps a page under, so each set of options is a page of its own; the part after `#` is not, so a page
// that puts its options there (the quiz script does) asks for the same address every time and the browser keeps one copy; options after `?` (a pad opened by hand, older pages) still work.
// Where a key is in both, the one after `#` wins.
export interface PadAddress {
  options: URLSearchParams;
  code: { form: 'b' | 'c'; value: string } | null;
}

export function readAddress(search: string = window.location.search, hash: string = window.location.hash): PadAddress {
  const options = new URLSearchParams(search);
  let code: PadAddress['code'] = null;
  const others: string[] = [];
  for (const part of hash.replace(/^#/, '').split('&')) {
    const at = part.indexOf('=');
    if (at < 0) continue;
    const key = part.slice(0, at);
    const value = part.slice(at + 1);
    // (the code is taken as written: a compressed one holds `+`, which a query reader would turn into a space)
    if (key === 'b' || key === 'c') code = { form: key, value };
    else others.push(part);
  }
  new URLSearchParams(others.join('&')).forEach((value, key) => options.set(key, value));
  return { options, code };
}
