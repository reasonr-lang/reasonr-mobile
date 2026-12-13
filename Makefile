.PHONY: check

# The runtime's and the catalog's types and tests.
check:
	npm ci --no-audit --no-fund
	npm run typecheck
	npm test
