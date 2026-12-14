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
