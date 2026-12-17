<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Koinonia

Conventions, architecture et règles de contribution : [CLAUDE.md](CLAUDE.md) (contexte complet) et
[CONTRIBUTING.md](CONTRIBUTING.md) (setup, branches, checklist de PR). Carte de la documentation :
[docs/README.md](docs/README.md).

**Messages de commit et titres de PR** : [Conventional Commits](https://www.conventionalcommits.org/fr/v1.0.0/)
obligatoire, vérifié par le hook `commit-msg` et le job CI `commitlint` (`commitlint.config.mjs`) :
`<type>(<portée>): <sujet>`, types `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`ci`, `chore`, `style`, `revert`. Le type fixe la prochaine version (semantic-release) : `feat` →
mineure, `fix`/`perf`/`chore(deps)` → correctif, `!` ou `BREAKING CHANGE:` → majeure. Ne jamais
modifier la version de `package.json` ni passer `--no-verify`. Détail : CONTRIBUTING.md § 6.
