# Start Git in the extracted folder

The ZIP excludes Git history. If you are already inside an existing repository, use its normal branch workflow. In a new extracted project folder, run the following.

```sh
git init -b main
git add .
git status --short
```

Check that only source files, documentation, assets and setup scripts are staged. The ignore file excludes local databases, .env, dependencies, generated frontend builds and virtual environments. The blank .env.example belongs in Git.

```sh
git commit -m "Build RankRush product listings, independent approval and referrals"
```

## Prompt for a coding assistant

Read README.md, PRODUCT.md, ARCHITECTURE.md, VERIFICATION.md and TESTING.md. Inspect Git status and preserve existing work. Initialize Git on main only if the extracted folder is outside any repository. Run tests on an isolated database and rebuild the frontend if needed. Check staged files for credentials, private data and generated builds. Commit the tested project locally. Do not create a remote or push.
