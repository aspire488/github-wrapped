# Contributing

Thanks for wanting to improve GitHub Wrapped.

## Before opening a pull request

1. Open an issue first for larger changes so the scope can be discussed.
2. Keep changes focused; the project is intentionally dependency-light and runs as a static browser app with an optional Vercel API route.
3. Avoid introducing tracking, account sign-in, or storage of visitor profiles.
4. Preserve the privacy boundary: data from private repositories must never be exposed in the public story.

## Local checks

```sh
npm install --ignore-scripts
npm test
npm run dev
```

Run the test suite before submitting. Include tests when changing calculations, data parsing, or API behavior.

## Pull request checklist

- [ ] Explain the user-facing problem and the proposed change.
- [ ] Keep the PR limited to one concern.
- [ ] Add or update tests for behavior changes.
- [ ] Run `npm test` and report the result.
- [ ] Update the README when user-visible behavior or setup changes.

Please do not include real access tokens, private profile data, or generated user data in commits.
