# RewardScope — Website Release

A self-contained static site for GitHub Pages. It merges **robotics** and
**terminal-bench** trajectory visualisations onto a single front page where all
trajectories are clickable.

## What's served

**Robotics (2)** — video synced to multi-reward progress curves:
- `trajectory_1455` — *"Pull out the tissue and put it in the blue bowl"*
- `trajectory_1725` — *"Move the corn over on the plate."*

**Terminal-Bench (4)** — SUCCESS vs FAILED verifier-progress, step-by-step:
- `mcmc-sampling-stan`
- `pytorch-model-cli`
- `protein-assembly`
- `gcode-to-text`

## Layout

```
website_release/
├── index.html              # front page + styles
├── app.js                  # merged React app (no build step — uses React.createElement)
├── .nojekyll               # tell GitHub Pages to serve files verbatim
├── vendor/                 # react, react-dom, chart.js (pinned)
├── viewer_files/           # robotics .mp4 / .json pairs + manifest.json
└── tb_viewer_files/        # terminal-bench .json pairs + manifest.json
```

To add/remove trajectories, edit the corresponding `manifest.json` and drop the
matching asset files alongside it.

## Run locally

```bash
cd website_release
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy to GitHub Pages

Push this folder to your repo, then in **Settings → Pages** point the source at
the branch/folder that contains it. The site is fully static; no build is needed.
