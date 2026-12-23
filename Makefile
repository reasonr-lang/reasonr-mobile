.PHONY: check api-diff

# The runtime's and the catalog's types, their API reports (etc/*.api.md,
# compiler plan 0056: npm run api -- --local writes them) and tests; the
# mobile driver's (Go, no device: the template's tests on an emulator are
# the release's).
check:
	npm ci --no-audit --no-fund
	npm run typecheck
	npm run api
	npm test
	cd driver && go vet ./... && go test ./...

# The Go API changes since the last release (compiler plan 0056, F3): an
# incompatible one fails unless a commit says why (Breaks-API: <why>).
api-diff:
	ci/api-diff.sh driver

# The stages of continuous delivery (reasonr-release): commit — the fast
# checks, no service, run before every commit by .githooks/pre-commit
# (git config core.hooksPath .githooks) and first in a release, every
# repository at once; acceptance — the slower checks, against the
# services (REASONR_TEST_*), after it.
.PHONY: commit acceptance
commit: check
# The template's tests on an Android emulator (the AVD ANDROID_AVD, Appium
# by reasonrd mobile install): a release runs them when the runtime, the
# app or the driver changed.
acceptance:
android:
	ci/android.sh
