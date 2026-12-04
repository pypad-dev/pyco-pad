import{a as e,i as t,n,r}from"./format-C37ZmLLI.js";var i=`14px Consolas, Monaco, 'Courier New', monospace`,a=22.4,o={background:`#1e1e1e`,plain:`#d4d4d4`,keyword:`#569cd6`,control:`#c586c0`,function:`#dcdcaa`,type:`#4ec9b0`,variable:`#9cdcfe`,string:`#ce9178`,fstring:`#ce9178`,comment:`#6a9955`,number:`#b5cea8`,decorator:`#dcdcaa`};function s(t){let n=new DOMParser().parseFromString(`<body>`+e(t)+`</body>`,`text/html`).body,r=[[]],i=(e,t)=>{if(e.nodeType===Node.TEXT_NODE)(e.textContent??``).split(`
`).forEach((e,n)=>{n>0&&r.push([]),e&&r[r.length-1].push({text:e.replace(/\t/g,`    `),color:t})});else if(e instanceof HTMLElement){let n=[...e.classList].find(e=>e.startsWith(`token-`)),r=n?o[n.slice(6)]??t:t;e.childNodes.forEach(e=>i(e,r))}};return n.childNodes.forEach(e=>i(e,o.plain)),r}function c(e,t){e.font=i;let n=Math.max(0,...t.map(t=>t.reduce((t,n)=>t+e.measureText(n.text).width,0)));return Math.ceil(n+40)}function l(e,t,n,r){e.fillStyle=o.background,e.fillRect(0,0,n,r),e.font=i,e.textBaseline=`top`,t.forEach((t,n)=>{let r=20,i=20+n*a;for(let{text:n,color:a}of t)e.fillStyle=a,e.fillText(n,r,i),r+=e.measureText(n).width})}function u(e,t){let n=e.getContext(`2d`),i=c(n,t),a=r(t.length),o=window.devicePixelRatio||1;e.width=i*o,e.height=a*o,e.style.width=i+`px`,e.style.height=a+`px`,n.scale(o,o),l(n,t,i,a)}function d(e=`./code-image`){return`# Code as an image: shows your code as a picture, so it cannot be selected or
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
IMAGE_PAGE = ${JSON.stringify(e)}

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
`}var f=t(location.hash);if(f===null)location.replace(`./#b=`+n(d(new URL(`code-image`,location.href).href)));else if(f.ok){let e=document.getElementById(`image`);u(e,s(f.code)),e.setAttribute(`role`,`img`),e.setAttribute(`aria-label`,f.alt||`Code, shown as an image`),e.hidden=!1}else{let e=document.getElementById(`message`);e.textContent=`This code image cannot be read.`,e.hidden=!1}window.addEventListener(`hashchange`,()=>location.reload());