#!/usr/bin/env python3
"""Generate flat garment/model illustrations for Fit Check.

All artwork is drawn here with PIL: no photographs, no real people, no
third-party assets. The built-in 'model' is a plain silhouette used for the
mock preview; live try-ons require the shopper's own consented photo.
"""
from PIL import Image, ImageDraw
import os

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "assets")
os.makedirs(OUT, exist_ok=True)
W, H = 600, 750
BG = (247, 244, 239)


def canvas():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.ellipse([70, 660, 530, 710], fill=(231, 224, 213))
    return img, d


def jacket():
    img, d = canvas()
    c, a = (59, 91, 219), (43, 58, 103)
    d.polygon([(200, 150), (120, 210), (90, 470), (165, 485), (185, 300)], fill=c)   # left sleeve
    d.polygon([(400, 150), (480, 210), (510, 470), (435, 485), (415, 300)], fill=c)  # right sleeve
    d.rounded_rectangle([185, 140, 415, 520], 24, fill=c)
    d.polygon([(255, 140), (345, 140), (300, 250)], fill=BG)
    d.line([(300, 250), (300, 520)], fill=a, width=6)
    for y in range(285, 510, 55):
        d.ellipse([290, y, 310, y + 20], fill=(240, 200, 90))
    d.rounded_rectangle([205, 360, 270, 435], 10, outline=a, width=5)
    d.rounded_rectangle([330, 360, 395, 435], 10, outline=a, width=5)
    d.rectangle([185, 480, 415, 520], fill=a)
    img.save(f"{OUT}/denim-jacket.png")


def dress():
    img, d = canvas()
    c, a = (232, 89, 12), (166, 61, 6)
    d.polygon([(240, 130), (360, 130), (335, 320), (430, 640), (170, 640), (265, 320)], fill=c)
    d.rectangle([262, 305, 338, 335], fill=a)
    d.ellipse([282, 310, 318, 332], fill=(240, 200, 90))
    for x in range(210, 400, 38):
        d.line([(x, 360), (x - 18, 625)], fill=a, width=4)
    img.save(f"{OUT}/linen-dress.png")


def sweater():
    img, d = canvas()
    c, a = (47, 158, 68), (30, 107, 46)
    d.polygon([(205, 165), (115, 230), (95, 520), (170, 530), (190, 320)], fill=c)
    d.polygon([(395, 165), (485, 230), (505, 520), (430, 530), (410, 320)], fill=c)
    d.rounded_rectangle([190, 150, 410, 560], 26, fill=c)
    d.arc([245, 120, 355, 205], 0, 180, fill=a, width=14)
    for x in range(215, 400, 26):
        d.line([(x, 200), (x, 505)], fill=a, width=4)
    d.rectangle([190, 505, 410, 560], fill=a)
    img.save(f"{OUT}/knit-sweater.png")


def trousers():
    img, d = canvas()
    c, a = (112, 72, 232), (74, 45, 153)
    d.polygon([(205, 140), (300, 140), (285, 660), (175, 660)], fill=c)
    d.polygon([(300, 140), (395, 140), (425, 660), (315, 660)], fill=c)
    d.rectangle([205, 140, 395, 195], fill=a)
    d.ellipse([288, 155, 312, 179], fill=(240, 200, 90))
    d.line([(300, 195), (300, 330)], fill=a, width=5)
    img.save(f"{OUT}/tailored-trousers.png")


def model():
    img, d = canvas()
    skin, top, bottom = (222, 184, 150), (206, 212, 218), (90, 98, 110)
    d.ellipse([255, 60, 345, 165], fill=skin)                       # head (no facial features)
    d.rectangle([282, 150, 318, 195], fill=skin)
    d.polygon([(215, 200), (385, 200), (365, 430), (235, 430)], fill=top)
    d.polygon([(215, 210), (160, 470), (205, 485), (238, 300)], fill=skin)  # arms
    d.polygon([(385, 210), (440, 470), (395, 485), (362, 300)], fill=skin)
    d.polygon([(235, 430), (298, 430), (292, 680), (240, 680)], fill=bottom)
    d.polygon([(302, 430), (365, 430), (360, 680), (308, 680)], fill=bottom)
    img.save(f"{OUT}/model-silhouette.png")


if __name__ == "__main__":
    jacket(); dress(); sweater(); trousers(); model()
    print("assets written to", os.path.normpath(OUT))
