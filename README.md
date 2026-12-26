# MC Valuations website

A simple, fast portfolio site for financial modelling projects. It is plain HTML, CSS and JavaScript, so GitHub Pages can host it for free with no build step. GitHub is the back end: every logo, presentation and model lives in this repository, and the site reads its list of projects from `projects.json`.

## How it works

- `index.html` shows a grid of company logos, each with a one-line description.
- Clicking a logo opens `project.html?id=<project-id>`, the detailed overview with download buttons for the presentation and the financial model.
- `projects.json` holds every project. Nothing else needs editing to add one.

## Add a new project

1. Create a folder under `projects/`, for example `projects/acme/`.
2. Put three files in it: the company logo (`logo.png` or `logo.svg`), the presentation (`presentation.pdf` or `.pptx`) and the model (`model.xlsx`).
3. Add an entry to `projects.json`:

```json
{
  "id": "acme",
  "company": "Acme Corp",
  "ticker": "ACME",
  "tagline": "One line that appears under the logo.",
  "logo": "projects/acme/logo.png",
  "sector": "Industrials",
  "date": "2027-01",
  "status": "Complete",
  "summary": "A paragraph describing the valuation.",
  "highlights": ["Key finding one", "Key finding two"],
  "methods": ["DCF", "Trading comps"],
  "presentation": "projects/acme/presentation.pdf",
  "model": "projects/acme/model.xlsx"
}
```

4. Commit and push (or upload the files on github.com with "Add file > Upload files"). The site updates within a minute or two.

Only `id`, `company`, `tagline` and `logo` are required. Leave out `presentation` or `model` and that button is hidden. The button label (PDF, PowerPoint, Excel) comes from the file extension.

Optionally add a `valuation` block (see the WALLIX entry in `projects.json`) to show a low / mid / high value-per-share table against the current share price.

You can edit `projects.json` straight on github.com with the pencil icon, so you never need to install anything.

## On-site previews (slide viewer and model viewer)

Each project page shows the presentation as a swipeable slide show and the Excel model as a sheet-by-sheet viewer (tap a cell to see its formula), with download buttons underneath. These previews are generated files: after adding or changing a project's deck or model, run

```
python3 tools/build_previews.py <project-id>
```

It needs LibreOffice, poppler (`pdftoppm`), Pillow, beautifulsoup4 and openpyxl. It makes a PDF from the .pptx if there isn't one already (drop in your own PDF export to use that instead), renders the slides to `projects/<id>/slides/`, converts the model to `projects/<id>/model.json`, and writes `projects/<id>/preview.json`. Point `presentation` in `projects.json` at the PDF.

## Preview locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000. (Opening `index.html` directly from disk won't load `projects.json`, because browsers block that.)

## Publish with GitHub Pages

In the repository on GitHub, go to Settings > Pages, set Source to "Deploy from a branch", pick `main` and `/ (root)`, and save. The site appears at `https://<your-username>.github.io/<repo-name>/`.

GitHub Pages is free on public repositories. A private repository needs a paid GitHub plan for Pages.

## Browser caching

`index.html` and `project.html` load `assets/style.css?v=…` and `assets/app.js?v=…`. When you change either file, bump the `v=` value in both pages so visitors' browsers fetch the new version instead of a cached old one.
