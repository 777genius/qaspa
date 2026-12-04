# Original service Git histories

These self-contained bundles preserve the original upstream commits and author
identities for the three repositories that already had Git history. Local service
changes are captured by the monorepo restoration commits. The pool had no commits;
API and faucet had no separate Git repository.

The host push policy accepts newly published commit ancestry only under the owner
identity. Bundles retain upstream history without rewriting its authors or bypassing
that policy. This is source provenance, not a submodule or runtime dependency.

Verify the SHA-256 values in `manifest.json`, then inspect/restore a history:

```sh
git bundle verify docs/source-history/explorer.bundle
git clone docs/source-history/explorer.bundle /path/to/explorer-history
```

Preserve each component's own license and attribution. The root license does not
relicense third-party source.
