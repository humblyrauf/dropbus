# Contributing to DropBus

Contributions are welcome! DropBus stays fast and laptop-friendly by following a few core principles:

1. **Zero npm dependencies in core:** Keep `core/` and `bridges/` built exclusively on Node.js `>= 18` built-ins.
2. **Sleep-safe by default:** Never assume a persistent network socket or always-on server.
3. **Privacy first:** Never commit personal paths, tokens, chat IDs, or private configs.

## Local Development Workflow

```bash
git clone https://github.com/humblyrauf/dropbus.git
cd dropbus

# Run automated end-to-end smoke test
npm test

# Run privacy & secret scanner
npm run check:privacy
```

## Pull Request Checklist

* [ ] `npm test` passes cleanly.
* [ ] `npm run check:privacy` reports `0` leaks.
* [ ] New config fields or runners are documented in `README.md` or `docs/`.
* [ ] Changes stay compatible with Node.js 18, 20, and 22.
