// Colours Python as VS Code's default themes do (Dark+, Light+ and High Contrast; docs/EDITOR.md), from the same scopes: control keywords (if, for, return, import) one colour,
// definition and operator keywords (def, class, and, in, None) another, function names (where they are defined and called), class names and the built-in types, and every other
// name a variable colour. The colours are the pad's variables (style.css), so a theme only changes those.

/** if, for, return, import and the like: VS Code's "keyword.control". */
const CONTROL = 'if|elif|else|for|while|return|break|continue|pass|raise|try|except|finally|with|yield|await|assert|import|from|as|match|case';
/** def, class, the operators written as words, the constants, self: the other keyword colour. */
const KEYWORDS = 'def|class|lambda|and|or|not|in|is|del|global|nonlocal|async|None|True|False|self';

/** The built-in types, which VS Code colours as class names. */
const TYPES = new Set(
  'bool bytearray bytes classmethod complex dict enumerate filter float frozenset int list map memoryview object property range reversed set slice staticmethod str super tuple type zip'.split(' ')
);
/** The built-in functions, coloured as functions whether or not they are called. */
const BUILTINS = new Set(
  'abs all any ascii bin breakpoint callable chr compile delattr dir divmod eval exec exit format getattr globals hasattr hash help hex id input isinstance issubclass iter len locals max min next oct open ord pow print quit repr round setattr sorted sum vars'.split(' ')
);

// Triple-quoted strings run to the closing quotes or the end of the text; single-quoted
// strings stop at the end of the line so an unclosed quote cannot colour the rest of the file.
const quoted = (q: string) =>
  `${q}${q}${q}[\\s\\S]*?(?:${q}${q}${q}|$)|${q}(?:[^${q}\\\\\\n]|\\\\[\\s\\S])*(?:${q}|(?=\\n|$))`;

const TOKEN = new RegExp(
  [
    '(#[^\\n]*)',
    `((?:\\b[rRbBuUfF]{1,2})?(?:${quoted('"')}|${quoted("'")}))`,
    `\\b(${CONTROL})\\b`,
    `\\b(${KEYWORDS})\\b`,
    '(\\b(?:0[xX][\\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\\d[\\d_]*(?:\\.[\\d_]*)?(?:[eE][+-]?\\d+)?[jJ]?))',
    '(@\\w+)',
    '(\\b[A-Za-z_]\\w*\\b)',
  ].join('|'),
  'g'
);

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const span = (cls: string, s: string) => `<span class="token-${cls}">${escapeHtml(s)}</span>`;

// Splits an f-string into literal text and {expressions}; "{{" and "}}" stay literal.
function fstring(s: string): string {
  let out = '';
  let lit = '';
  const flush = () => {
    if (lit) out += span('fstring', lit);
    lit = '';
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ((c === '{' || c === '}') && s[i + 1] === c) {
      lit += c + c;
      i++;
    } else if (c === '{') {
      let depth = 1;
      let j = i + 1;
      for (; j < s.length && depth > 0; j++) {
        if (s[j] === '{') depth++;
        else if (s[j] === '}') depth--;
      }
      if (depth > 0) {
        lit += s.slice(i);
        break;
      }
      flush();
      out += `<span class="token-plain">{${highlightPython(s.slice(i + 1, j - 1))}}</span>`;
      i = j - 1;
    } else {
      lit += c;
    }
  }
  flush();
  return out;
}

export function highlightPython(code: string): string {
  let out = '';
  let last = 0;
  let after = ''; // the keyword just before: a name after def is a function, after class a class
  for (const m of code.matchAll(TOKEN)) {
    out += escapeHtml(code.slice(last, m.index));
    last = m.index + m[0].length;
    const [text, comment, string, control, keyword, number, decorator, name] = m;
    if (comment) out += span('comment', text);
    else if (string) out += /^[rRbBuU]*[fF]/.test(string) ? fstring(string) : span('string', text);
    else if (control) out += span('control', text);
    else if (keyword) { out += span('keyword', text); after = text; continue; }
    else if (number) out += span('number', text);
    else if (decorator) out += span('decorator', text);
    else if (name) {
      const called = /^\s*\(/.test(code.slice(last));
      const kind = after === 'def' ? 'function' : after === 'class' ? 'type' : TYPES.has(name) ? 'type' : BUILTINS.has(name) || called ? 'function' : 'variable';
      out += span(kind, text);
    }
    after = '';
  }
  return out + escapeHtml(code.slice(last));
}
