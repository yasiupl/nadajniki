import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { bipLinks, releaseDate } from '../scripts/lib/sources.mjs'
import { pipelineHash, pipelineFiles } from '../scripts/lib/pipeline.mjs'
import { decideData } from '../lib/data-reuse.mjs'

test('bipLinks and releaseDate read the release date from the BIP page', () => {
    const html = `<a href="/download/gfx/bip/pl/x/dc_-_stan_na_2026-09-25.xlsx" title="dc">DC</a>
        <a href="/download/gfx/bip/pl/x/obi_-_stan_na_2026-09-25.xlsx">OBI</a>
        <a href="/download/gfx/bip/pl/x/obi_-_stan_na_2026-09-25.xlsx">OBI again</a>
        <a href="/download/gfx/bip/pl/x/_legenda_do_wykazu_rrl.pdf">PDF</a>`
    const links = bipLinks(html)
    assert.equal(links.length, 2)
    assert.equal(links.map(releaseDate).sort().pop(), '2026-09-25')
    assert.equal(releaseDate('DC_2026-08-25.xlsx'), '2026-08-25')
})

test('pipelineHash covers the data scripts and ignores line endings', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pipeline-'))
    fs.mkdirSync(path.join(root, 'scripts', 'lib'), { recursive: true })
    const write = (file, text) => fs.writeFileSync(path.join(root, file), text)
    write('scripts/fetch-data.mjs', 'a\nb\n')
    write('scripts/build-data.mjs', 'c\n')
    write('scripts/lib/stations.mjs', 'd\n')
    assert.deepEqual(pipelineFiles(root), ['scripts/build-data.mjs', 'scripts/fetch-data.mjs', 'scripts/lib/stations.mjs'])
    const hash = pipelineHash(root)
    assert.match(hash, /^[0-9a-f]{12}$/)
    write('scripts/fetch-data.mjs', 'a\r\nb\r\n')
    assert.equal(pipelineHash(root), hash, 'CRLF and LF give the same hash')
    write('scripts/lib/stations.mjs', 'changed\n')
    assert.notEqual(pipelineHash(root), hash, 'a change in the pipeline changes the hash')
    fs.rmSync(root, { recursive: true, force: true })
})

test('decideData reuses site data in branch previews and rebuilds in production', async () => {
    const now = Date.UTC(2026, 11, 1)
    const manifest = { release: '2026-10-26', pipeline: 'abc123', generated: now - 36 * 86400000 }
    const newer = async () => '2026-11-25'
    const same = async () => '2026-10-26'
    const broken = async () => { throw new Error('HTTP 503') }
    const decide = overrides => decideData({ pipeline: 'abc123', manifest, latestRelease: newer, now, ...overrides })

    // Podgląd gałęzi nie pyta BIP UKE i kopiuje nawet stare dane.
    const preview = await decide({ isPreview: true, latestRelease: async () => assert.fail('preview should not ask BIP') })
    assert.equal(preview.reuse, true)
    assert.match(preview.reason, /wydanie 2026-10-26, 36 dni/)
    assert.equal((await decide({ isPreview: true, latestRelease: broken })).reuse, true)

    // Produkcja buduje dane od nowa, gdy BIP UKE ma nowsze wydanie albo nie działa.
    assert.equal((await decide({})).reuse, false)
    assert.equal((await decide({ latestRelease: same })).reuse, true)
    assert.equal((await decide({ latestRelease: broken })).reuse, false)

    // Tryby i format danych są ważniejsze niż podgląd gałęzi.
    assert.equal((await decide({ isPreview: true, mode: 'full' })).reuse, false)
    assert.equal((await decide({ isPreview: true, pipeline: 'zmiana' })).reuse, false)
    assert.equal((await decide({ isPreview: true, manifest: null, manifestError: 'HTTP 404' })).reuse, false)
    assert.equal((await decide({ mode: 'reuse' })).reuse, true)
})
