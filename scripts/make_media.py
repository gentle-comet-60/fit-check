#!/usr/bin/env python3
"""Render screenshots and demo slides for Fit Check with PIL.

No headless browser is available in this environment, so these are faithful
renderings of the app's screens using the app's own assets and real numbers
computed by src/fit.js (dress size S = 77/High, size M = 17/Low for the
sample profile). Mock previews are labelled as mock, exactly as in the app.
"""
from PIL import Image, ImageDraw, ImageFont
import os, textwrap

ROOT = os.path.join(os.path.dirname(__file__), "..")
ASSETS = os.path.join(ROOT, "public", "assets")
SHOTS = os.path.join(ROOT, "screenshots")
SLIDES = os.path.join(ROOT, "demo-slides")
os.makedirs(SHOTS, exist_ok=True)
os.makedirs(SLIDES, exist_ok=True)

BG, INK, MUTED, ACCENT, CARD, LINE = (247,244,239),(33,37,41),(92,99,106),(59,91,219),(255,255,255),(226,221,210)
F = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
def font(size, bold=False): return ImageFont.truetype(FB if bold else F, size)
def wrap(d, text, xy, fnt, width, fill=INK, leading=6):
    x, y = xy
    for line in textwrap.wrap(text, width=width):
        d.text((x, y), line, font=fnt, fill=fill)
        y += fnt.size + leading
    return y

def header(d, w, subtitle):
    d.text((48, 36), "Fit Check", font=font(46, True), fill=INK)
    d.text((50, 96), subtitle, font=font(21), fill=MUTED)

def banner(d, x, y, w, text, fill=(255,243,205), outline=(230,198,92)):
    d.rounded_rectangle([x, y, x+w, y+52], 10, fill=fill, outline=outline, width=2)
    d.text((x+16, y+14), text, font=font(19), fill=INK)

# ---- screenshot 1: pick a garment ----
def shot1():
    img = Image.new("RGB", (1280, 800), BG); d = ImageDraw.Draw(img)
    header(d, 1280, "See the garment on you, then check the numbers before you order.")
    banner(d, 48, 140, 1184, "Mock mode: no Clothsy API key configured - previews are labelled mock fixtures.")
    d.text((48, 222), "1. Pick a garment", font=font(28, True), fill=INK)
    items = [("denim-jacket","Cropped denim jacket","outerwear - regular fit",True),
             ("linen-dress","Linen summer dress","dress - relaxed fit",False),
             ("knit-sweater","Ribbed knit sweater","knitwear - slim fit",False),
             ("tailored-trousers","Tailored wide-leg trousers","trousers - final sale",False)]
    for i,(gid,title,tag,sel) in enumerate(items):
        x = 48 + i*302
        d.rounded_rectangle([x,272,x+282,712],14,fill=CARD,outline=ACCENT if sel else LINE,width=4 if sel else 2)
        art = Image.open(f"{ASSETS}/{gid}.png").resize((250,312))
        img.paste(art,(x+16,288))
        wrap(d,title,(x+16,616),font(20,True),24)
        d.text((x+16,672),tag,font=font(16),fill=MUTED)
    img.save(f"{SHOTS}/01-pick-a-garment.png")

# ---- screenshot 2: photo + consent + measurements ----
def shot2():
    img = Image.new("RGB", (1280, 800), BG); d = ImageDraw.Draw(img)
    header(d, 1280, "Your photo, your measurements, your size.")
    d.text((48, 150), "2. Your photo (or the illustrated model)", font=font(28, True), fill=INK)
    art = Image.open(f"{ASSETS}/model-silhouette.png").resize((280,350))
    img.paste(art,(48,205))
    d.rounded_rectangle([48,205,328,555],14,outline=LINE,width=2)
    d.text((48,568),"Illustrated model - no real person",font=font(16),fill=MUTED)
    x=380
    wrap(d,"Upload a full-length photo of yourself (JPEG/PNG, max 4 MB)",(x,215),font(21),52)
    d.rounded_rectangle([x,262,x+520,316],10,fill=CARD,outline=LINE,width=2)
    d.text((x+16,276),"Choose file",font=font(19),fill=MUTED)
    d.rounded_rectangle([x,336,x+820,452],10,fill=CARD,outline=LINE,width=2)
    d.rectangle([x+18,356,x+42,380],outline=ACCENT,width=3)
    d.line([(x+22,368),(x+29,377),(x+39,359)],fill=ACCENT,width=4)
    wrap(d,"I confirm this photo shows an adult who agreed to it being used for a virtual try-on, and I have the right to use it. (Required - the Clothsy API rejects try-ons without consent.)",(x+58,352),font(19),58)
    d.text((x,482),"3. Measurements: height 168 cm - chest 92 cm - waist 76 cm",font=font(21),fill=INK)
    d.text((x,524),"Usual size M - regular fit - size to try: S",font=font(21),fill=INK)
    d.rounded_rectangle([x,580,x+250,646],12,fill=ACCENT)
    d.text((x+34,598),"Run Fit Check",font=font(24,True),fill=(255,255,255))
    img.save(f"{SHOTS}/02-photo-consent-measurements.png")

# ---- screenshot 3: result with explainable risk ----
def shot3():
    img = Image.new("RGB", (1280, 800), BG); d = ImageDraw.Draw(img)
    header(d, 1280, "Your Fit Check - linen summer dress, size S")
    banner(d, 48, 140, 1184, "Mock preview - not a Clothsy result. The fit assessment is computed for real.")
    # mock preview panel
    d.rounded_rectangle([48,222,368,742],14,fill=CARD,outline=LINE,width=2)
    art = Image.open(f"{ASSETS}/model-silhouette.png").resize((240,300))
    img.paste(art,(88,262))
    d.rounded_rectangle([68,238,348,278],8,fill=INK)
    d.text((84,247),"MOCK PREVIEW",font=font(19,True),fill=(255,255,255))
    d.text((78,690),"Linen summer dress - size S",font=font(18),fill=MUTED)
    x=410
    d.text((x,222),"Returns risk: High (77/100)",font=font(32,True),fill=(201,42,42))
    d.rounded_rectangle([x,272,x+760,296],8,fill=(233,228,216))
    d.rounded_rectangle([x,272,x+585,296],8,fill=(224,49,49))
    d.text((x,310),"Try size M instead, or check the measurements before ordering.",font=font(20),fill=INK)
    reasons=["baseline return rate for online apparel (+10)",
             "negative ease (-0.2 cm): garment is smaller than the body (+35)",
             "one size away from the recommended M (+12)",
             "differs from your usual size M (+8)",
             "low-stretch fabric: no give during wear (+12)"]
    y=356
    for r in reasons:
        d.text((x+8,y),"- "+r,font=font(19),fill=INK); y+=32
    y+=14
    d.text((x,y),"Every size, side by side",font=font(24,True),fill=INK); y+=44
    rows=[("XS","90","High"),("S","77","High"),("M (recommended)","17","Low"),("L","25","Low"),("XL","58","High")]
    for size,score,band in rows:
        fill=(231,245,233) if "recommended" in size else CARD
        d.rectangle([x,y,x+760,y+38],fill=fill,outline=LINE)
        d.text((x+14,y+8),size,font=font(19),fill=INK)
        d.text((x+430,y+8),score+"/100",font=font(19),fill=INK)
        d.text((x+600,y+8),band,font=font(19),fill=INK)
        y+=38
    img.save(f"{SHOTS}/03-result-returns-risk.png")

# ---- demo slides (1280x720, caption bar at bottom) ----
SLIDE_TEXT = [
 ("Fit Check", "Try it on. Check the fit. Skip the return.",
  "Online shoppers cannot tell how a garment will fit, so it comes back. Fit Check pairs a Clothsy virtual try-on with the numbers behind the size."),
 ("1. Pick a garment", "Four garments, each with a real size chart.",
  "Every garment carries finished measurements, fabric stretch and fit type - the data a size decision actually needs."),
 ("2. Photo and consent", "Your consented photo, or the illustrated model.",
  "Consent is required before anything runs. The Clothsy API rejects try-ons without it, and so do we."),
 ("3. The try-on", "Clothsy renders you wearing the garment.",
  "With a server API key, Fit Check uploads your photo and the garment to Clothsy, starts the try-on, and polls for the result. Without a key, it shows a clearly labelled mock preview - never a fake result."),
 ("4. Returns risk, explained", "Size S dress: High risk, 77 out of 100 - and here is why.",
  "Negative ease, one size from the recommendation, low-stretch fabric. Every point carries a reason you can audit and override."),
 ("5. Every size, side by side", "Size M drops the risk to 17. Order with evidence.",
  "Fit Check compares all five sizes at once, so the shopper picks the confident size - and the retailer ships fewer returns."),
]

def slides():
    arts = ["denim-jacket","linen-dress","model-silhouette","linen-dress",None,"knit-sweater"]
    for i,(title,sub,caption) in enumerate(SLIDE_TEXT):
        img = Image.new("RGB",(1280,720),BG); d=ImageDraw.Draw(img)
        d.text((64,54),title,font=font(52,True),fill=INK)
        wrap(d,sub,(66,132),font(28),46,fill=MUTED,leading=8)
        if arts[i]:
            art = Image.open(f"{ASSETS}/{arts[i]}.png").resize((330,412))
            img.paste(art,(860,90))
            d.rounded_rectangle([860,90,1190,502],14,outline=LINE,width=2)
        if i==4:
            rows=[("XS","90 High"),("S","77 High"),("M recommended","17 Low"),("L","25 Low"),("XL","58 High")]
            y=210
            for size,score in rows:
                fill=(231,245,233) if "recommended" in size else CARD
                d.rectangle([64,y,760,y+46],fill=fill,outline=LINE)
                d.text((82,y+10),size,font=font(22),fill=INK)
                d.text((560,y+10),score,font=font(22,True),fill=INK)
                y+=46
        if i==3:
            banner(d,64,300,720,"MOCK PREVIEW - not a Clothsy result")
        d.rectangle([0,560,1280,720],fill=INK)
        wrap(d,caption,(64,584),font(25),88,fill=(255,255,255),leading=8)
        img.save(f"{SLIDES}/slide-{i+1}.png")

if __name__ == "__main__":
    shot1(); shot2(); shot3(); slides()
    print("screenshots and slides written")
