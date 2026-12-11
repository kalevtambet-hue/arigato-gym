# Vendored Impeccable skill (pinned)

- Source: https://github.com/pbakaus/impeccable
- Commit: bc91dceb9443dfa14e8c2f4b1e50cfeb30a8d382 (2026-12-10)
- Skill version: 4.13.8 (SKILL.md frontmatter); engine 0.1.42 (scripts/VERSION)
- Licence: Apache-2.0 (upstream LICENSE)
- Copied verbatim from upstream `.claude/skills/impeccable/`. Tree digest
  (sha256 of sorted per-file sha256 list, excluding this file): a013a7851e89e90bd560eec74a8cd86e4e277479d8dbe9b34f3bf19b25f0df8b

Install policy for this repo (approved by the owner 2026-12-11):

- Project scope only. No global install.
- **No hooks.** `.claude/settings.json` is not added; `.impeccable/config.json`
  records `"hook": {"consent": "declined"}`, so `impeccable install/update`
  will not offer to add them.
- **Telemetry off** for everyone in the project: `"telemetry": false` in
  `.impeccable/config.json`.
- **Pinned:** `"updateCheck": false`. Do not run `impeccable update`; upgrade
  only by replacing this folder in its own PR.
- Subagents (`.claude/agents/impeccable-*.md`) are not installed; the skill
  then runs those steps inline.
- The engine binary is not committed. On first use `scripts/impeccable`
  downloads `impeccable-<os>-<arch>` for engine 0.1.42 from GitHub releases
  into `~/.impeccable/bin/` and verifies it against
  `scripts/engine-checksums.txt` before running it.
