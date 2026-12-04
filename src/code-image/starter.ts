// The code the pad opens with at code-image: Python that turns code into the two forms a question can use, an element the quiz script draws and an iframe of the code-image page.
// Skulpt's base64 module is not implemented, so it carries its own few lines of base64. `imagePage` is the address of the code-image page the iframe form points at.
export function starterCode(imagePage = './code-image'): string {
  return `# Code as an image: shows your code as a picture, so it cannot be selected or
# copied. Put your code between the triple quotes, press Run, and paste the line
# of the option you want from the output into the question. (Screenshots still work.)
# ALT is read aloud by screen readers: leave it empty to say only that it is code.

CODE = """
for val in range(6):
    if val <= 3:
        print("cat")
    elif val == 2:
        print("dog")
"""
ALT = ""
IMAGE_PAGE = ${JSON.stringify(imagePage)}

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




def code_image_iframe(code, alt=""):
    code = code.strip("\\n")
    data = base64url(code.encode("utf-8"))
    if alt:
        data += "&amp;alt=" + percent(alt)
    height = (len(code.split("\\n")) * 224 + 400 + 9) // 10
    return '<iframe src="' + IMAGE_PAGE + '#' + data + '" title="Code (image)" width="100%" height="' + str(height) + '" style="border:0"></iframe>'


print("OPTION 1: an element the quiz script draws (PycoPad version 1.2.0 or later)")
print(code_image_html(CODE, ALT))
print('<div data-code-image="..."> has no iframe at all. The quiz script loads code-images.js (about 3 kB, cached with the rest of the folder) and draws every image on the page itself. There is no page request per image, so nothing needs caching.')
print()
print("OPTION 2: an iframe of the code-image page (any version)")
print(code_image_iframe(CODE, ALT))
print("Every image asks for the same page, so the browser keeps one copy of it; the code is after the # of each address, so each frame draws its own.")
`;
}
