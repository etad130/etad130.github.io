# Adolfo Zapata · ETAD 130 Final Project Portfolio

A static portfolio site (plain HTML/CSS, no build step) for GitHub Pages, documenting the ETAD 130 final project: a foldable desk phone stand designed in Autodesk Inventor and printed on a Bambu P1S.

Live site: https://etad130.github.io

## Structure

```
index.html                  Home: project overview, what's documented, skills
projects/phone-stand.html   Full case study: purpose, inspiration, design journey, parts,
                            modeling, assembly, exploded view, drawings, printing, prototype,
                            dimension analysis, waste & cost, limitations and lessons learned
assets/css/style.css        All styles (colors match the presentation deck)
assets/js/main.js           Shows a labeled placeholder for any missing image
assets/js/viewer.js         Interactive 3D part viewers (three.js, loaded from jsDelivr)
assets/js/assembly.js       Interactive 3D assembly with joint sliders, drive and fold animations
assets/img/phone-stand/     Photos, Inventor screenshots, drawings, Bambu Studio screenshots
assets/models/phone-stand/  STL meshes for the 3D viewers (mm)
assets/docs/                PDF drawings (parts, assembly, exploded view)
```

## Preview locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.
