# House of Happiness

A static, single-page portfolio site for House of Happiness.

## Run locally

From the repository root, start a local web server:

```sh
python3 -m http.server 8000 --directory dist
```

Open <http://localhost:8000> in your browser. Serving `dist` over HTTP keeps the video’s HLS playlist and caption files available.

## Project files

The deployable website is in `dist/`. It uses plain HTML, CSS, and JavaScript with no build step.

## GitHub Pages

In the repository settings, open **Pages** and set the deployment source to **GitHub Actions**. The workflow in `.github/workflows/pages.yml` publishes `dist/` on pushes to `main`. It can also be run manually from the Actions tab.
