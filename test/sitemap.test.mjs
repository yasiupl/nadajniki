import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sitemapUrls, sitemapFiles, robotsTxt, SITE_URL } from '../lib/sitemap.mjs'
import { stationPath, stationIdFromPath } from '../src/js/data.js'

const dataset = {
    release: '2026-10-26',
    fields: ['id', 'operator', 'names', 'since', 'changed'],
    operators: [['PKP Polskie Linie Kolejowe S.A.', 'Warszawa', 'rail'], ['Gmina Łódź & Co', 'Łódź', 'public']],
    stations: [
        ['c8881ad6c7', 0, ['Kraków Płaszów'], '2020-01-26', '2026-09-25'],
        ['0a1b2c3d4e', 1, [], '', ''],
        ['ffffffffff', 1, ['Żółć <1>'], '2024-03-26', '']
    ]
}

test('sitemapUrls lists the home page and every station with the same path as the app', () => {
    const urls = sitemapUrls(dataset)
    assert.deepEqual(urls, [
        { loc: '/', lastmod: '2026-10-26' },
        { loc: '/stacja/c8881ad6c7-pkp-polskie-linie-kolejowe-s-a-krakow-plaszow', lastmod: '2026-09-25' },
        // Bez nazwy stacji zostaje sam operator; bez historii zmian lastmod to data wydania.
        { loc: '/stacja/0a1b2c3d4e-gmina-lodz-co', lastmod: '2026-10-26' },
        { loc: '/stacja/ffffffffff-gmina-lodz-co-zolc-1', lastmod: '2024-03-26' }
    ])
    // Ten sam adres, który składa aplikacja, i router odczyta z niego identyfikator stacji.
    assert.equal(urls[1].loc, stationPath({ id: 'c8881ad6c7', operator: { name: dataset.operators[0][0] }, name: 'Kraków Płaszów' }))
    for (const { loc } of urls.slice(1)) assert.match(stationIdFromPath(loc), /^[0-9a-f]{10}$/)
})

test('sitemapFiles writes one file below the limit', () => {
    const files = sitemapFiles(dataset, SITE_URL)
    assert.deepEqual(files.map(file => file.name), ['sitemap.xml'])
    const xml = files[0].content
    assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">\n/)
    assert.equal(xml.match(/<url>/g).length, 4)
    assert.ok(xml.includes('<loc>https://nadajniki.yasiu.pl/stacja/c8881ad6c7-pkp-polskie-linie-kolejowe-s-a-krakow-plaszow</loc><lastmod>2026-09-25</lastmod>'))
    assert.ok(xml.endsWith('</urlset>\n'))
})

test('sitemapFiles splits above the limit and adds an index', () => {
    const files = sitemapFiles(dataset, 'https://example.test', 2)
    assert.deepEqual(files.map(file => file.name), ['sitemap-1.xml', 'sitemap-2.xml', 'sitemap.xml'])
    assert.deepEqual(files.map(file => file.urls), [2, 2, 0])
    const index = files.at(-1).content
    assert.ok(index.includes('<sitemapindex'))
    assert.ok(index.includes('<loc>https://example.test/sitemap-1.xml</loc><lastmod>2026-10-26</lastmod>'))
    assert.ok(index.includes('<loc>https://example.test/sitemap-2.xml</loc>'))
})

test('robotsTxt points to the sitemap and leaves /data/ open for rendering', () => {
    const robots = robotsTxt(SITE_URL)
    assert.ok(robots.includes('Sitemap: https://nadajniki.yasiu.pl/sitemap.xml'))
    assert.ok(!robots.includes('Disallow: /data/'))
})
