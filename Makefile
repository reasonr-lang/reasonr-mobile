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
