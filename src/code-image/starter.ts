// The code the pad opens with at code-image: a Python function that turns code into the element to paste into a question.
// Skulpt's base64 module is not implemented, so the function carries its own few lines of base64.
export function starterCode(): string {
  return `# Code as an image: makes an element that shows your code as a picture, so it cannot
# be selected or copied. Put your code between the triple quotes, press Run, and
# paste the line from the output into the question. The PycoPad script in the
# question draws it. (Screenshots still work.)
# ALT is read aloud by screen readers: leave it empty to say only that it is code.

CODE = """
for val in range(6):
    if val <= 3:
        print("cat")
    elif val == 2:
        print("dog")
"""
ALT = ""

ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"


def base64url(data):
    out = ""
    for i in range(0, len(data), 3):
        chunk = list(data[i:i + 3])
        n = len(chunk)
        chunk += [0] * (3 - n)
        value = (chunk[0] << 16) | (chunk[1] << 8) | chunk[2]
        for k in range(n + 1):
            out += ALPHABET[(value >> (18 - 6 * k)) & 63]
    return out


def percent(text):
    out = ""
    for byte in text.encode("utf-8"):
        c = chr(byte)
        if byte < 128 and (c.isalnum() or c in "-_.~"):
            out += c
        else:
            out += "%%%02X" % byte
    return out


def code_image_html(code, alt=""):
    data = base64url(code.strip("\\n").encode("utf-8"))
    if alt:
        data += "&amp;alt=" + percent(alt)
    return '<div data-code-image="' + data + '">Code, shown as an image by the PycoPad script</div>'


print(code_image_html(CODE, ALT))
print()
print('<div data-code-image="..."> has no iframe at all. The quiz script loads code-images.js (about 3 kB, cached with the rest of the folder) and draws every image on the page itself. There is no page request per image, so nothing needs caching.')
`;
}
