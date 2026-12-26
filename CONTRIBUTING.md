# Contributing to Clario

Clario is in pre-release and the core is still being shaped, so please open an issue to discuss a change before sending a
large pull request. Bug reports and suggestions are always welcome.

## Set up

Follow **Getting Started** in the [README](README.md): Windows, Python 3.12–3.14, Node.js 20–24 and the Rust toolchain for Tauri.

## Before you open a pull request

Run the same checks as CI:

```powershell
# Backend
cd backend
.venv\Scripts\python -m pytest

# Frontend
cd ..\frontend
npm run typecheck
npm run lint
npm test
npm run e2e
```

Keep changes small and focused, and add or update a test when behaviour changes. Do not commit spreadsheets with real or
confidential data; `sample_files/` is git-ignored on purpose.

## Commit messages and versions

Commit messages follow a short conventional style, for example `fix: ...`, `feat: ...`, `docs: ...`, `chore: ...`.

A release bumps one version everywhere it appears: `desktop/tauri/tauri.conf.json`, `desktop/tauri/Cargo.toml`,
`frontend/package.json`, `frontend/src/app/config.ts`, `backend/pyproject.toml` and `APP_VERSION` in `backend/app/config/constants.py`. The Release
workflow refuses to build when they disagree with the tag. Add an entry to [CHANGELOG.md](CHANGELOG.md) too.

## Reporting security problems

Please follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## License

Clario is proprietary, see [LICENSE](LICENSE). By contributing you agree that Zean Kurt Balboa may use, change and sell your contribution as part of Clario.
