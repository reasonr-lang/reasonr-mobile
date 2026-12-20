// The public API of the npm packages (compiler plan 0056, F3): their
// declarations emitted to .api/dts, then API Extractor's report of each,
// etc/<package>.api.md. `npm run api` fails when a report differs from the
// committed one: an API change is committed with its report, so a review
// and the release plan see it; `npm run api -- --local` writes the reports.
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'

const local = process.argv.includes('--local')
const packages = ['mobile', 'std-mobile']
rmSync('.api', { recursive: true, force: true })
execFileSync('npx', ['tsc', '-p', 'tsconfig.json', '--declaration', '--emitDeclarationOnly', '--noEmit', 'false', '--outDir', '.api/dts'], { stdio: 'inherit' })
// The core's package carries its sources: its declarations are emitted
// apart, as a package (under node_modules), so a report names what it
// re-exports as the core's, not as its own.
mkdirSync('.api', { recursive: true })
writeFileSync('.api/core.tsconfig.json', JSON.stringify({
  compilerOptions: { target: 'ES2022', lib: ['ES2022', 'DOM'], module: 'ESNext', moduleResolution: 'Bundler', jsx: 'react-jsx', strict: true, skipLibCheck: true,
    types: [], declaration: true, emitDeclarationOnly: true, rootDir: '../node_modules/@tycheg/reasonr-core/src', outDir: 'node_modules/@tycheg/reasonr-core' },
  include: ['../node_modules/@tycheg/reasonr-core/src'],
}))
execFileSync('npx', ['tsc', '-p', '.api/core.tsconfig.json'], { stdio: 'inherit' })
writeFileSync('.api/node_modules/@tycheg/reasonr-core/package.json', JSON.stringify({ name: '@tycheg/reasonr-core', types: 'index.d.ts' }))
let failed = false
for (const p of packages) {
  try {
    execFileSync('npx', ['api-extractor', 'run', '-c', `packages/${p}/api-extractor.json`, ...(local ? ['--local'] : [])], { stdio: 'inherit' })
  } catch {
    failed = true
  }
}
if (failed) {
  console.error('the API of a package changed: npm run api -- --local, and commit its etc/*.api.md')
  process.exit(1)
}
