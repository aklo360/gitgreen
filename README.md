# Git Green

Paint your GitHub contribution graph. Git Green writes backdated commits into a repo of your own, so your graph shows your name, a whole year of green, a gradient or a wave.

![The four modes on one real graph: text, max, gradient, wave](docs/modes.png)

## Use

You need Node 22.2 or later, git, and the GitHub CLI signed in as you (`gh auth login`).

```sh
npx github:aklo360/gitgreen plan --mode text --text YOURNAME --repo ~/gitgreen-canvas
```

`plan` reads your graph and writes `gitgreen-preview.png` into that folder: your graph now, and below it your graph after. It prints how many commits it would add. Nothing goes to GitHub.

When the preview looks right:

```sh
npx github:aklo360/gitgreen paint --mode text --text YOURNAME --repo ~/gitgreen-canvas
gh repo create gitgreen-canvas --private --source ~/gitgreen-canvas --remote origin
git -C ~/gitgreen-canvas push -f origin main
```

GitHub can take a while to show new contributions, from minutes to a day.

## Modes

| Mode | What it draws |
|---|---|
| `text` | Your word in the brightest green on a light-green year. A to Z, 0 to 9 and spaces, up to 8 characters. |
| `max` | Every day in the brightest green. |
| `gradient` | Light to bright, left to right. |
| `wave` | Diagonal waves through the four greens. |

## How it works

- GitHub shades each day in four equal steps, up to a busy day for you. GitHub doesn't document this; Git Green reads it off a real graph, where a few outlier days didn't set the scale. So the brightest cells get four times your busiest real day, which keeps your real days in the lightest step on that model.
- The commits go to a separate canvas repo. A private repo works if your profile shows private contributions (the Contribution settings menu above your graph).
- Each commit is dated noon UTC and authored with your GitHub noreply address, so it counts toward your graph.
- Git Green owns the canvas repo's history and rebuilds it on every run, with fixed dates, text and author. Run it twice and you get the same commits, so the second push changes nothing.
- The graph scrolls one column a week, so a word drifts left. Run `paint` and push again to re-centre it; the force-push replaces the old canvas.
- Your yearly total goes up by every commit Git Green adds, and `plan` prints that number first. Busy accounts need a lot of commits: on a graph whose busiest day was 173, the word AKLO took 41,047.

## License

MIT
