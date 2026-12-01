# Adolfo Zapata · ETAD 130 Portfolio

A static portfolio site (plain HTML/CSS, no build step) for GitHub Pages.

## Structure

```
index.html                  Home: hero, projects, skills
projects/phone-stand.html   Final project case study
assets/css/style.css        All styles (colors match the presentation deck)
assets/js/main.js           Shows a labeled placeholder for any missing image
assets/js/viewer.js         Interactive 3D part viewers (three.js, loaded from jsDelivr)
assets/js/assembly.js       Interactive 3D assembly with joint sliders, drive and fold animations
assets/img/                 Photos and screenshots
assets/models/phone-stand/  STL meshes for the 3D viewers (mm)
```

## Adding images

Drop files in with these exact names and they appear automatically. Until then, each spot shows a dashed placeholder.

| File | Where it shows |
|---|---|
| `assets/img/phone-stand/hero.jpg` | Home hero, featured card, case-study hero |
| `assets/img/phone-stand/inspiration.jpg` | Inspiration (store-bought stand) |
| `assets/img/phone-stand/part-base.png`, `part-hub.png`, `part-lower-arm.png`, `part-upper-arm.png`, `part-cradle.png`, `part-pin.png` | Parts grid (Inventor screenshots) |
| `assets/img/phone-stand/assembly.png` | Assembly |
| `assets/img/phone-stand/exploded.png` | Exploded view (.ipn) |
| `assets/img/phone-stand/drawing-hub.png`, `drawing-upper-arm.png`, `drawing-assembly.png` | Drawings |
| `assets/img/phone-stand/bambu-plates.png` | Bambu Studio sliced plates |
| `assets/img/phone-stand/printed-open.jpg`, `printed-folded.jpg` | Prototype photos |
| `assets/img/project-2.jpg` … `project-4.jpg` | Other project cards |

Keep photos under ~500 KB each (resize to about 1600 px wide).

## Filling in text

Search the HTML for `[` to find every placeholder (measurements, print time, colors, other projects).

## Preview locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.
