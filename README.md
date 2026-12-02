# Git Green

Paint your GitHub contribution graph. Git Green writes backdated commits into a repo of your own, so your graph shows your name (or any word), a whole year of green, smiley faces, 8-bit aliens and more.

![AKLO painted on a real graph](docs/modes/text.png)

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

Pick one with `--mode`. Each picture is the mode on the same real graph.

| Mode | What it draws |
|---|---|
| `text` | Your word in the brightest green on a light-green year. A to Z, 0 to 9 and spaces, up to 8 characters.<br>![text](docs/modes/text.png) |
| `max` | Every day in the brightest green.<br>![max](docs/modes/max.png) |
| `gradient` | Light to bright, left to right.<br>![gradient](docs/modes/gradient.png) |
| `wave` | Diagonal waves through the four greens.<br>![wave](docs/modes/wave.png) |
| `stripes` | Diagonal stripes stepping through the four greens.<br>![stripes](docs/modes/stripes.png) |
| `checker` | A checkerboard of bright and light days.<br>![checker](docs/modes/checker.png) |
| `random` | Every day a random green. `--seed N` draws another; the same seed gives the same picture.<br>![random](docs/modes/random.png) |
| `pulse` | A heartbeat line across the year.<br>![pulse](docs/modes/pulse.png) |
| `flowers` | A row of little flowers.<br>![flowers](docs/modes/flowers.png) |
| `smileys` | A row of smiley faces.<br>![smileys](docs/modes/smileys.png) |
| `hearts` | A row of hearts.<br>![hearts](docs/modes/hearts.png) |
| `stars` | A row of stars.<br>![stars](docs/modes/stars.png) |
| `diamonds` | A row of diamonds, bright at the edges.<br>![diamonds](docs/modes/diamonds.png) |
| `mix` | Flowers, smileys, hearts, stars and diamonds, side by side.<br>![mix](docs/modes/mix.png) |
| `arcade` | 8-bit sprites: a robot, a rocket, a cat, a coin, a key and a crown.<br>![arcade](docs/modes/arcade.png) |
| `aliens` | A fleet of 8-bit aliens: a cyclops, a saucer and a bug.<br>![aliens](docs/modes/aliens.png) |

## How it works

- GitHub shades each day in four equal steps, up to a busy day for you. GitHub doesn't document this; Git Green reads it off a real graph, where a few outlier days didn't set the scale. So the brightest cells get four times your busiest real day, which keeps your real days in the lightest step on that model.
- The commits go to a separate canvas repo. A private repo works if your profile shows private contributions (the Contribution settings menu above your graph).
- Each commit is dated noon UTC and authored with your GitHub noreply address, so it counts toward your graph.
- Git Green owns the canvas repo's history and rebuilds it on every run, with fixed dates, text and author. Run it twice and you get the same commits, so the second push changes nothing.
- The graph scrolls one column a week, so a word drifts left. To re-centre it, or to switch modes, repaint as below.
- Your yearly total goes up by every commit Git Green adds, and `plan` prints that number first. Busy accounts need a lot of commits: on a graph whose busiest day was 173, the word AKLO took 41,047.

## Repainting

GitHub keeps counting commits that a force-push removed, for a while at least: after one repaint the old picture was still on the graph 40 minutes later. So replace the canvas repo instead of force-pushing over it:

```sh
gh repo delete gitgreen-canvas --yes          # the old picture leaves your graph
# wait until your graph no longer shows it, then:
npx github:aklo360/gitgreen paint --mode MODE --repo ~/gitgreen-canvas
gh repo create gitgreen-canvas --private
git -C ~/gitgreen-canvas push -f origin main
```

If you paint before GitHub has caught up, Git Green stops and says so.

## License

MIT
