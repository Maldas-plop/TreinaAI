
const { spawnSync } = require('node:child_process')
const { copyFileSync, mkdirSync, readdirSync, rmSync } = require('node:fs')
const { join, resolve, sep } = require('node:path')

const raiz = resolve(__dirname, '..')
const destino = join(raiz, 'dist')
const compilacao = spawnSync(process.execPath, [
  require.resolve('typescript/bin/tsc'),
  '--project', join(raiz, 'tsconfig.json'),
], { cwd: raiz, stdio: 'inherit' })

if (compilacao.status !== 0) process.exit(compilacao.status ?? 1)

mkdirSync(destino, { recursive: true })
copyFileSync(join(raiz, 'src', 'schema.graphql'), join(destino, 'schema.graphql'))

// Artefatos anteriores à reorganização do código não fazem parte do build atual.
for (const nome of readdirSync(destino)) {
  if (!['serviços', 'servicos', 'main.d.ts', 'app.module.d.ts'].includes(nome)) continue
  const obsoleto = resolve(destino, nome)
  if (obsoleto.startsWith(destino + sep)) {
    rmSync(obsoleto, { recursive: true, force: true })
  }
}
