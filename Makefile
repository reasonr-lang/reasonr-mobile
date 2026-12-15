.PHONY: check

# The runtime's and the catalog's types and tests; the mobile driver's
# (Go, no device: the template's tests on an emulator are the release's).
check:
	npm ci --no-audit --no-fund
	npm run typecheck
	npm test
	cd driver && go vet ./... && go test ./...
