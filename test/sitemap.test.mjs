import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { stationPath } from '../src/js/data.js'
import {
    chunkUrls, escapeXml, robotsTxt, siteUrl, sitemapIndexXml, sitemapXml, stationUrls, writeSitemap
} from '../scripts/build-sitemap.mjs'

const SITE = 'https://nadajniki.yasiu.pl'

const dataset = {
    release: '2026-10-26',
    fields: ['id', 'operator', 'names', 'since', 'changed'],
    operators: [['PKP Polskie Linie Kolejowe S.A.', 'Warszawa Targowa 74', 'railroad'], ['Gmina Iława & Co', 'Iława', '']],
    stations: [
        ['5312bf5fc9', 0, ['Kraków Mydlniki KMD'], '', ''],
        ['a371e5230a', 1, [], '2026-09-25', ''],
        ['c8881ad6c7', 0, ['Wrocław'], '2026-08-25', '2026-10-26']
    ]
}

test('stationUrls gives the home page and one address per station', () => {
    const urls = stationUrls(dataset, SITE)
    assert.equal(urls.length, 4)
    assert.deepEqual(urls[0], { loc: `${SITE}/`, lastmod: '2026-10-26' })
    assert.equal(urls[1].loc, `${SITE}/stacja/5312bf5fc9-pkp-polskie-linie-kolejowe-s-a-krakow-mydlniki-kmd`)
    // Stacja bez nazwy ma w adresie samą nazwę operatora.
    assert.equal(urls[2].loc, `${SITE}/stacja/a371e5230a-gmina-ilawa-co`)
})

test('stationUrls builds the same path as the application', () => {
    const station = { id: '5312bf5fc9', operator: { name: 'PKP Polskie Linie Kolejowe S.A.' }, name: 'Kraków Mydlniki KMD' }
    const urls = stationUrls(dataset, SITE)
    assert.equal(urls[1].loc, `${SITE}${stationPath(station)}`)
})

test('lastmod takes the change date, then the first release, then the current release', () => {
    const urls = stationUrls(dataset, SITE)
    assert.equal(urls[1].lastmod, '2026-10-26', 'bez historii zmian zostaje data wydania')
    assert.equal(urls[2].lastmod, '2026-09-25', 'stacja nowa: data wydania, w którym się pojawiła')
    assert.equal(urls[3].lastmod, '2026-10-26', 'stacja zmieniona: data ostatniej zmiany')
})

test('sitemapXml escapes addresses and skips an empty lastmod', () => {
    const xml = sitemapXml([{ loc: `${SITE}/stacja/1-a&b`, lastmod: '' }, { loc: `${SITE}/`, lastmod: '2026-10-26' }])
    assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset /)
    assert.match(xml, /<loc>https:\/\/nadajniki\.yasiu\.pl\/stacja\/1-a&amp;b<\/loc>\n {4}<\/url>/)
    assert.match(xml, /<lastmod>2026-10-26<\/lastmod>/)
    assert.equal(escapeXml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&apos;&amp;&apos;&lt;/a&gt;')
})

test('chunkUrls splits the map only above the limit', () => {
    const urls = Array.from({ length: 5 }, (value, index) => ({ loc: `${SITE}/stacja/${index}`, lastmod: '' }))
    assert.equal(chunkUrls(urls, 10).length, 1)
    const chunks = chunkUrls(urls, 2)
    assert.deepEqual(chunks.map(chunk => chunk.length), [2, 2, 1])
})

test('sitemapIndexXml lists the map files', () => {
    const xml = sitemapIndexXml(['sitemap-1.xml', 'sitemap-2.xml'], '2026-10-26', SITE)
    assert.match(xml, /<sitemapindex /)
    assert.match(xml, /<loc>https:\/\/nadajniki\.yasiu\.pl\/sitemap-2\.xml<\/loc>/)
})

test('robotsTxt points to the map and leaves the whole site open', () => {
    assert.equal(robotsTxt(SITE), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`)
    assert.equal(siteUrl({ SITE_URL: 'https://podglad.example.com/' }), 'https://podglad.example.com')
    assert.equal(siteUrl({}), SITE)
})

test('writeSitemap writes the files and removes an older map', () => {
    const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'sitemap-'))
    fs.writeFileSync(path.join(dist, 'sitemap-7.xml'), 'stara mapa')
    const single = writeSitemap(dataset, { dist, site: SITE })
    assert.deepEqual(single.files, ['sitemap.xml', 'robots.txt'])
    assert.equal(single.urls, 4)
    assert.equal(fs.existsSync(path.join(dist, 'sitemap-7.xml')), false)
    assert.match(fs.readFileSync(path.join(dist, 'robots.txt'), 'utf8'), /Sitemap: https:\/\/nadajniki\.yasiu\.pl\/sitemap\.xml/)

    const split = writeSitemap(dataset, { dist, site: SITE, maxUrls: 2 })
    assert.deepEqual(split.files, ['sitemap.xml', 'sitemap-1.xml', 'sitemap-2.xml', 'robots.txt'])
    assert.match(fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8'), /<sitemapindex /)
    fs.rmSync(dist, { recursive: true, force: true })
})
