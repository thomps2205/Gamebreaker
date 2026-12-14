# Gamebreaker collaboration rules

Applies to ChatGPT Work, Codex, Claude Code and human contributors. Read PROJECT_HANDOFF.md and ROADMAP.md first. Read CONTRIBUTING.md, docs/BUILDING.md and docs/KNOWN-ISSUES.md before building, plus docs/MODS.md and docs/MODDING.md before content work.

## Scope and coordination

- Preserve the native Windows static recompilation and original 60 Hz behavior. Keep experimental changes opt-in. Compare against a clean, mods-off run before changing behavior.
- Start with git status -sb and git log -1. Work on a development branch. Preserve another contributor's changes. Agree on file ownership before concurrent edits.
- Record base commit, changed files, test commands, observed results, remaining risks and the next concrete test in PROJECT_HANDOFF.md. Separate observations from hypotheses. Never claim gameplay coverage from compilation or a window check.
- Origin is the fork. Upstream currently declines code submissions. Do not publish, push, open a PR, sign releases or run an updater without explicit authorization.

## Protect the installation and the repository

- Work only on independent copies. Never point setup, move, update, save import, mod installation, generated output or test paths at a working release. No links to its data. Use port/tools/run_dev.ps1 from the checkout. Keep experiments under private/.
- Keep game_files, disc images, XBE, lifted C, analysis, compiled game, logs, mods, extracted data, saves, dumps, captures, keys and machine settings local. Never paste them into chats, issues, artifacts or CI. Share code, synthetic fixtures and short sanitized results only.
- Stage named source paths only. Run git diff --cached --name-status, git diff --cached --check and inspect the staged diff before committing. Use git check-ignore -v for new outputs. Ignore rules cannot prevent a forced add or detect renamed game content.
- Verify the retail hash and toolkit pin. Do not weaken either check. Use docs/BUILDING.md for a fresh checkout. This PC uses the portable route in PROJECT_HANDOFF.md.
- Make changes in port/src and port/config. Never edit generated C. Keep toolkit changes as documented patches under port/patches. Re-run the lift after changing wrappers, seeds or toolkit inputs. Rebuild generated launcher HTML from launcher/mockups/src with build.py when editing its sources.
- Keep roster profiles separate. A player slot can carry meaning in an existing save. Use disposable profiles for tests and check recovery before any migration.
