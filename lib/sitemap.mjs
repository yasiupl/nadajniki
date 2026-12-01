// Mapa strony dla wyszukiwarek: strona główna i karta każdej stacji z bieżącego wykazu.
// Adresy kart powstają tak samo jak w przeglądarce (patrz src/js/data.js: stationPath).
// Moduł jest poza scripts/lib/, bo nie należy do potoku danych (patrz scripts/lib/pipeline.mjs).
import { slugify } from '../src/js/format.js'

export const SITE_URL = 'https://nadajniki.yasiu.pl'

// Protokół sitemap dopuszcza 50 000 adresów w jednym pliku. Wykaz ma ich dziś ok. 23 000,
// więc powstaje jeden plik. Po przekroczeniu limitu sitemap.xml staje się indeksem plików sitemap-N.xml.
export const MAX_URLS = 50000

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }
const escapeXml = text => String(text).replace(/[&<>"']/g, char => ESCAPES[char])

// Adresy z pliku stations.json (patrz scripts/build-data.mjs). Operator to [nazwa, adres, kategoria].
export function sitemapUrls({ release, fields, operators, stations }) {
    const field = Object.fromEntries(fields.map((name, index) => [name, index]))
    const urls = [{ loc: '/', lastmod: release }]
    for (const row of stations) {
        const operatorName = operators[row[field.operator]]?.[0] || ''
        const name = row[field.names]?.[0] || ''
        const slug = slugify(`${operatorName} ${name}`)
        urls.push({
            loc: `/stacja/${row[field.id]}${slug ? `-${slug}` : ''}`,
            // Data ostatniej zmiany stacji. Bez historii zmian zostaje data wydania wykazu.
            lastmod: row[field.changed] || row[field.since] || release
        })
    }
    return urls
}

export function sitemapXml(urls, siteUrl) {
    const body = urls.map(({ loc, lastmod }) =>
        `  <url><loc>${escapeXml(siteUrl + loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`).join('\n')
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`
}

export function sitemapIndexXml(names, siteUrl, lastmod) {
    const body = names.map(name =>
        `  <sitemap><loc>${escapeXml(`${siteUrl}/${name}`)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</sitemap>`).join('\n')
    return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</sitemapindex>
`
}

// Pliki do zapisania w dist/: jeden sitemap.xml albo indeks i pliki sitemap-N.xml.
export function sitemapFiles(dataset, siteUrl = SITE_URL, maxUrls = MAX_URLS) {
    const urls = sitemapUrls(dataset)
    if (urls.length <= maxUrls) return [{ name: 'sitemap.xml', content: sitemapXml(urls, siteUrl), urls: urls.length }]

    const parts = []
    for (let start = 0; start < urls.length; start += maxUrls) {
        const chunk = urls.slice(start, start + maxUrls)
        parts.push({ name: `sitemap-${parts.length + 1}.xml`, content: sitemapXml(chunk, siteUrl), urls: chunk.length })
    }
    const index = sitemapIndexXml(parts.map(part => part.name), siteUrl, dataset.release)
    return [...parts, { name: 'sitemap.xml', content: index, urls: 0 }]
}

// Dane w /data/ muszą zostać dostępne: bez nich wyszukiwarka nie zbuduje treści karty stacji.
export function robotsTxt(siteUrl = SITE_URL) {
    return `User-agent: *
Allow: /

Sitemap: ${siteUrl}/sitemap.xml
`
}
