# Releasing Pocketbook

Pull requests into `development` or `feat/ui-rework` run the required **Build and test** check: types, lint, unit tests, migrations against PostgreSQL, the integration suites, a production build and a Docker build. Pushes to either branch run the same checks, except the Docker build.

A change that touches only documentation or repository housekeeping (`*.md`, `docs/`, `LICENSE`, `.gitignore`, `.github/release.yml`) skips those checks and builds no beta image. GitHub counts the skipped check as passed, so the pull request can still be merged. What counts is the files, not the branch name: a `chore/` branch that updates dependencies, the Dockerfile or a workflow runs everything. Release tags always run everything.

## Channels

| Image tag | Built when | Moves |
| --- | --- | --- |
| `beta` | a pull request that can change the app is merged into `feat/ui-rework` | with every such merge |
| `beta-<sha>` | same build, for pinning | never |
| `X.Y.Z` | a `vX.Y.Z` tag is pushed | never |
| `X.Y`, `latest` | same build | with the newest stable release |

While the UI rework is in progress, `beta` follows its branch, `feat/ui-rework`, and merges into `development` build no image. It moves back to `development` when the rework merges. A beta image reports the release it follows, such as `3.5.0-12-g45f55f5` for 12 commits after `v3.5.0`. Betas can carry new migrations, so back up before switching an instance to one.

## Choosing the version

Versions follow semantic versioning, judged by what the owner of an instance experiences rather than by how much code changed. Compare against the previous tag and pick the highest bump that applies:

- **Major** (`v4.0.0`) for a change the owner must act on: a removed or renamed environment variable, a deployment change, a setting that must be configured again, or a breaking `/api/v1` change.
- **Minor** (`v3.6.0`) for a new user-visible feature that keeps existing behaviour, and for any release with a migration.
- **Patch** (`v3.5.1`) for fixes, wording, logging and internal changes.

Migrations are forward-only: going back to an earlier image means restoring a backup. Say so in the pull request that adds one, and add an **Upgrading to X.Y.Z** section to [DEPLOY.md](../DEPLOY.md) when the owner has something to do.

## Publish a release

1. Merge the changes into `development` and check them on the `beta` image. While `beta` follows the UI rework, check a fix for `development` in a local run instead.
2. Tag the merged commit and push the tag:

   ```sh
   git switch development
   git pull --ff-only origin development
   git tag v3.6.0
   git push origin v3.6.0
   ```

3. The **Release** workflow confirms the commit belongs to `development`, runs **Build and test** on it, pushes the image, and only then publishes the GitHub release. A failed build leaves a tag without a release: re-run the workflow, or fix it on `development` and tag the next patch.

The tag is the only place a version is set. `package.json` stays at `0.0.0`, and the Docker build stamps the version in through the `PB_VERSION` build argument, so an app showing `v0.0.0` was built outside these workflows. Do not bump it in a pull request.

A suffix such as `v3.6.0-rc.1` publishes a GitHub prerelease and only the `3.6.0-rc.1` image tag.

To rebuild the image of an existing release, select **Release → Run workflow** and enter its tag. The release itself is left alone.

## Automatic changelog

GitHub generates the changelog from the pull requests merged since the previous release. Their titles become the entries, so write them for users: a plain sentence, without a `feat:`-style prefix. `.github/release.yml` groups them by label:

| Label | Section |
| --- | --- |
| `breaking` | Breaking changes |
| `enhancement` | Features |
| `bug` | Fixes |
| `documentation` | Documentation |
| `skip-changelog` | left out |

The **PR policy** check fails a pull request whose branch name, title or labels break these rules.
