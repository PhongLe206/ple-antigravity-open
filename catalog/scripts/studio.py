"""Search a design library, generate briefs, process media and publish offline showcases."""
import argparse
import html
import base64
import json
from pathlib import Path
import re
import shutil
import subprocess

THEMES={
 "commerce":["Warm market","Work Sans","Source Serif 4","#FFF8E8","#241813","#943808","oversized product crops, daylight, price near purchase control"],
 "finance":["Ledger","IBM Plex Sans","IBM Plex Mono","#F6F9FC","#102335","#005875","tabular numbers, clear units, measured spacing, comparison bars"],
 "health":["Quiet care","Atkinson Hyperlegible","Lora","#F5FBF8","#142822","#12634D","plain labels, calm portraits, large touch controls"],
 "education":["Notebook","Nunito Sans","Literata","#FFFCF2","#28211B","#773992","chapter progress, short examples, numbered illustrations"],
 "travel":["Horizon","Manrope","Fraunces","#F9F7F2","#172B35","#A33C21","wide establishing shots, location captions, filtered itinerary"],
 "portfolio":["Exhibit","Space Grotesk","Bodoni Moda","#141414","#FAF8F3","#FFBE66","asymmetric image grid, precise typography, editorial captions"],
 "developer":["Console","Inter","JetBrains Mono","#101622","#ECF1FC","#82DECB","code specimens, local navigation, text-first layout"],
 "retail":["Atelier","DM Sans","Cormorant Garamond","#FFF6F7","#331824","#993552","material closeups, soft bounce light, compact product facts"],
 "dashboard":["Signal","Public Sans","Roboto Mono","#F4F7FA","#152436","#124EAB","small multiples, filter summary, annotation above outliers"],
 "restaurant":["Kitchen","Barlow","Bitter","#FFFAED","#261914","#7C341D","menu sections, direct ordering, honest scale, natural light"],
}
SHOTS={
 "product":"three-quarter view, 85 mm perspective, large diffused key from left, contact shadow on a matte plinth",
 "scene":"wide establishing view, 28 mm perspective, layered foreground and backlight, coherent depth",
 "portrait":"eye-level medium framing, overcast window light, unobtrusive background, catchlights",
 "diagram":"orthographic cutaway, consistent strokes, restrained color accents, space for labels",
 "logo":"compact silhouette built from simple geometry, test at favicon scale, monochrome variant",
 "banner":"wide 3:1 frame, subject on right third, clear negative space at left for type",
 "icon":"square optical bounds, rounded joins, two stroke weights, strong negative shapes",
 "mockup":"straight-on camera, accurate scale, neutral materials, uncluttered studio background"
}
THREE={
 "interaction":"Raycaster.setFromCamera → intersectObjects. Normalize pointer against the canvas bounds.",
 "instancing":"InstancedMesh → setMatrixAt → instanceMatrix.needsUpdate. Recompute bounds after edits.",
 "lighting":"HemisphereLight for fill plus a directional key. Fit the shadow camera to the subject.",
 "model":"GLTFLoader.loadAsync → scene.add. Set a progress indicator and handle load failure.",
 "camera":"PerspectiveCamera → update aspect on resize → updateProjectionMatrix.",
 "animation":"AnimationMixer.clipAction → play. Update with elapsed seconds, cap large deltas.",
 "particles":"BufferGeometry with position attribute → PointsMaterial → Points.",
 "textures":"TextureLoader.loadAsync. Mark color textures as sRGB and leave normal maps linear.",
 "performance":"Inspect renderer.info.render.calls and renderer.info.memory. Dispose unused resources.",
 "shader":"ShaderMaterial with uniforms for resolution and time. Reuse the same uniform objects across frames."
}


def brief(theme,shot,subject):
    name,body,heading,bg,fg,accent,notes=THEMES[theme]
    return dict(name=name,body=body,heading=heading,background=bg,text=fg,accent=accent,
                spaces=[4,8,12,16,24,32,48,64],type_scale=[14,16,20,26,34,44],
                prompt=f"{subject}. {SHOTS[shot]}. {notes}. Palette {bg}, {fg}, {accent}.",usage=notes)


def image_data(file):
    from PIL import Image,ImageOps
    import io
    with Image.open(file) as img:
        frame=ImageOps.exif_transpose(img)
        frame.thumbnail((1400,1000))
        buf=io.BytesIO()
        frame.save(buf,"PNG")
        return "data:image/png;base64,"+base64.b64encode(buf.getvalue()).decode()


def showcase(title,images,theme):
    t=brief(theme,"scene",title)
    cards="".join('<figure><img alt="'+html.escape(p.stem)+'" src="'+image_data(p)+'"><figcaption>'+
                  html.escape(p.stem.replace("_"," "))+'</figcaption></figure>' for p in images)
    if not cards:
        raise ValueError("Supply local images")
    return f"""<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>{html.escape(title)}</title><style>
body{{background:{t['background']};color:{t['text']};margin:6vw;font:1rem/1.6 system-ui}}
header{{color:{t['accent']};letter-spacing:.18em;font-weight:700}}h1{{font:600 clamp(2rem,6vw,7rem)/1.05 Georgia}}
main{{display:grid;gap:3vw;grid-template-columns:repeat(auto-fit,minmax(min(100%,28rem),1fr))}}
figure{{margin:0}}figure:first-child{{grid-column:1/-1}}img{{width:100%;display:block}}figcaption{{padding:.7rem 0}}
</style><header>PLE / {len(images):02} WORKS</header><h1>{html.escape(title)}</h1><main>{cards}</main></html>"""


def run():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("task",choices="brief showcase resize cutout video search capture diagram".split())
    cli.add_argument("files",type=Path,nargs="*")
    cli.add_argument("--subject",default="Studio")
    cli.add_argument("--theme",choices=THEMES,default="portfolio")
    cli.add_argument("--shot",choices=SHOTS,default="product")
    cli.add_argument("--output",type=Path)
    cli.add_argument("--width",type=int,default=1200)
    a=cli.parse_args()
    if a.task=="brief":
        return brief(a.theme,a.shot,a.subject)
    if a.task=="search":
        terms=set(re.findall(r"\w+",a.subject.lower()))
        return {k:v for k,v in {**THREE,**THEMES,**SHOTS}.items()
                if any(term in (k+" "+str(v)).lower() for term in terms)}
    if not a.output or not a.files or a.output.exists():
        cli.error("Give source files and a new --output")
    if a.task=="showcase":
        with a.output.open("x",encoding="utf-8") as f:
            f.write(showcase(a.subject,a.files,a.theme))
    else:
        a.output.mkdir()
        for i,p in enumerate(a.files,1):
            dest=a.output/f"{i:03}-{p.stem}.png"
            if a.task=="video":
                subprocess.run(["ffmpeg","-nostdin","-n","-i",str(p.resolve()),"-c:v","libx264","-crf","23",
                                "-c:a","aac","-movflags","+faststart",str(dest.with_suffix(".mp4"))],check=True)
            elif a.task=="diagram":
                import cairosvg
                cairosvg.svg2png(bytestring=p.read_bytes(),write_to=str(dest),output_width=a.width)
            elif a.task=="capture":
                from playwright.sync_api import sync_playwright
                with sync_playwright() as session:
                    browser=session.chromium.launch()
                    page=browser.new_page(viewport={"width":a.width,"height":900},offline=True)
                    page.goto(p.resolve().as_uri())
                    page.screenshot(path=str(dest),full_page=True)
                    for j,section in enumerate(page.locator("section:visible").all()):
                        section.screenshot(path=str(dest.with_name(f"{i:03}-section-{j}.png")))
                    browser.close()
            else:
                from PIL import Image, ImageOps
                with Image.open(p) as img:
                    frame=ImageOps.exif_transpose(img)
                    if a.task=="cutout":
                        from rembg import remove
                        frame=remove(frame)
                    else:
                        frame.thumbnail((a.width,frame.height))
                    frame.save(dest)
    return {"output":str(a.output)}


if __name__=="__main__":
    print(json.dumps(run(),indent=2))
