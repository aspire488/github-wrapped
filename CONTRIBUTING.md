# Contributing

Thanks for helping improve GitHub Wrapped. Contributions that make the experience clearer, more accessible, more reliable or more delightful are welcome.

## Start here

- For a substantial change, open an issue first and discuss the approach before investing time.
- For small fixes (typos, broken links, focused bug fixes), a pull request is fine.
- Check existing issues and pull requests before starting work to avoid duplicating effort.
- Be respectful and follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Project principles

Please preserve the things that define this project:

- **Story first:** keep the experience understandable and enjoyable, not just visually impressive.
- **Accessibility:** support keyboard navigation, readable contrast, screen readers and reduced-motion preferences.
- **Performance:** keep the browser experience responsive and avoid unnecessary dependencies or heavy assets.
- **Privacy:** do not add account sign-in, visitor profiling, tracking, or storage of personal GitHub data without prior discussion. Never expose private repository data in a public story.
- **Honest data:** distinguish unavailable data from a genuine zero. Do not fabricate stats, profiles, endorsements or product capabilities.
- **Progressive resilience:** optional data or third-party service failures should not break the core story.

## Development setup

Requirements: a current Node.js release and npm.

```sh
git clone https://github.com/aspire488/github-wrapped.git
cd github-wrapped
npm install --ignore-scripts
npm test
npm run dev
```

The development server prints its local URL (currently `http://localhost:4173`).

The project uses Node's built-in test runner. Run `npm test` before submitting changes. If your change affects calculations, parsing, API behavior, accessibility or rendering, add or update focused tests where practical.

## Making changes

1. Create a branch from `main` with a descriptive name, such as `fix/retry-rate-limit` or `docs/setup-guide`.
2. Keep each pull request focused on one concern.
3. Match the existing code style and avoid unrelated formatting or refactoring.
4. Prefer existing browser and platform APIs over adding dependencies.
5. Keep generated assets small and include source files or reproducible steps when appropriate.
6. Never commit access tokens, credentials, private profile data, personal exports or generated data belonging to real users.

## Pull request checklist

Before requesting review:

- [ ] The PR explains the problem and why the change is useful.
- [ ] The change is scoped and has a clear description.
- [ ] `npm test` passes; the result is included in the PR.
- [ ] Tests are added or updated for behavior changes.
- [ ] Keyboard, screen-reader and reduced-motion behavior have been considered for UI changes.
- [ ] The README or other documentation is updated when setup or user-visible behavior changes.
- [ ] No secrets, private data, unrelated generated files or unnecessary dependencies are included.
- [ ] Screenshots or a short recording are included for meaningful visual changes.

## Commit and review expectations

Use clear commit messages that describe the change. Be open to feedback, explain trade-offs, and update the PR when requested. Do not force-push over review feedback without communicating when it changes the review context.

A maintainer may ask for changes, defer a proposal, or close a PR that is out of scope. Opening a PR does not guarantee acceptance.

## Reporting bugs and requesting features

Use the repository's issue templates. Include reproducible steps, expected and actual behavior, browser/device details where relevant, and screenshots or console output when useful. Remove usernames, tokens and other private information from diagnostic material.

## Security issues

Do not publish exploitable vulnerabilities, credentials or sensitive data in a public issue. Follow the instructions in [SECURITY.md](SECURITY.md).
