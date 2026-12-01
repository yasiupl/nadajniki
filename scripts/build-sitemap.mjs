// Mapa strony (sitemap.xml) i plik robots.txt. Skrypt czyta plik dist/data/stations.json
// i zapisuje adres strony głównej oraz adres karty każdej stacji z bieżącego wydania wykazu.
// Skrypt działa po zbudowaniu aplikacji, bo webpack czyści katalog dist/ (zostawia tylko dist/data/).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { slugify } from '../src/js/format.js'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const DIST = path.join(root, 'dist')
const DEFAULT_SITE = 'https://nadajniki.yasiu.pl'
// Protokół sitemap dopuszcza 50 000 adresów w jednym pliku. Przy większej liczbie stacji skrypt
// dzieli mapę na pliki sitemap-N.xml, a plik sitemap.xml jest wtedy indeksem tych plików.
const MAX_URLS = 45000

// Adres strony. Podgląd gałęzi może mieć inny adres (zmienna SITE_URL).
export function siteUrl(env = process.env) {
    return (env.SITE_URL || DEFAULT_SITE).replace(/\/+$/, '')
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }
export const escapeXml = text => String(text).replace(/[&<>"']/g, char => ESCAPES[char])

// Adresy do mapy strony: strona główna i karta każdej stacji. Ścieżkę karty buduje ta sama
// reguła co funkcja stationPath() w pliku src/js/data.js, więc adres z mapy strony jest tym
// samym adresem, który aplikacja pokazuje po otwarciu karty.
export function stationUrls(data, site = DEFAULT_SITE) {
    const field = Object.fromEntries((data.fields || []).map((name, index) => [name, index]))
    const operators = data.operators || []
    const release = data.release || ''
    const urls = [{ loc: `${site}/`, lastmod: release }]
    for (const row of data.stations || []) {
        const id = row[field.id]
        if (!id) continue
        const operator = operators[row[field.operator]]
        const name = (row[field.names] || [])[0] || ''
        const slug = slugify(`${operator ? operator[0] : ''} ${name}`.trim())
        urls.push({
            loc: `${site}/stacja/${id}${slug ? `-${slug}` : ''}`,
            // Data wydania, w którym stacja zmieniła się albo pojawiła w wykazie. Bez historii
            // zmian oba pola są puste i zostaje data bieżącego wydania.
            lastmod: row[field.changed] || row[field.since] || release
        })
    }
    return urls
}

export function sitemapXml(urls) {
    const entries = urls.map(({ loc, lastmod }) => {
        const date = lastmod ? `\n        <lastmod>${escapeXml(lastmod)}</lastmod>` : ''
        return `    <url>\n        <loc>${escapeXml(loc)}</loc>${date}\n    </url>`
    })
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`
}

export function sitemapIndexXml(files, lastmod, site = DEFAULT_SITE) {
    const entries = files.map(file => {
        const date = lastmod ? `\n        <lastmod>${escapeXml(lastmod)}</lastmod>` : ''
        return `    <sitemap>\n        <loc>${escapeXml(`${site}/${file}`)}</loc>${date}\n    </sitemap>`
    })
    return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</sitemapindex>\n`
}

// Katalog /data/ zostaje otwarty dla robotów: bez tych plików przeglądarka robota nie zbuduje
// karty stacji, bo całą stronę rysuje JavaScript.
export function robotsTxt(site = DEFAULT_SITE) {
    return `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`
}

export function chunkUrls(urls, size = MAX_URLS) {
    if (urls.length <= size) return [urls]
    const chunks = []
    for (let index = 0; index < urls.length; index += size) chunks.push(urls.slice(index, index + size))
    return chunks
}

// Zapisuje mapę strony i plik robots.txt. Zwraca nazwy zapisanych plików.
export function writeSitemap(data, { dist = DIST, site = siteUrl(), maxUrls = MAX_URLS } = {}) {
    const urls = stationUrls(data, site)
    const chunks = chunkUrls(urls, maxUrls)
    // Mapa z poprzedniego budowania mogła mieć inną liczbę plików.
    for (const file of fs.readdirSync(dist)) {
        if (/^sitemap(-\d+)?\.xml$/.test(file)) fs.rmSync(path.join(dist, file))
    }
    const written = []
    if (chunks.length === 1) {
        fs.writeFileSync(path.join(dist, 'sitemap.xml'), sitemapXml(chunks[0]))
        written.push('sitemap.xml')
    } else {
        const files = chunks.map((chunk, index) => {
            const file = `sitemap-${index + 1}.xml`
            fs.writeFileSync(path.join(dist, file), sitemapXml(chunk))
            return file
        })
        fs.writeFileSync(path.join(dist, 'sitemap.xml'), sitemapIndexXml(files, data.release || '', site))
        written.push('sitemap.xml', ...files)
    }
    fs.writeFileSync(path.join(dist, 'robots.txt'), robotsTxt(site))
    written.push('robots.txt')
    return { files: written, urls: urls.length }
}

function main() {
    const stations = path.join(DIST, 'data', 'stations.json')
    if (!fs.existsSync(stations)) {
        console.error(`Brak pliku ${path.relative(root, stations)}. Najpierw uruchom "npm run data".`)
        process.exitCode = 1
        return
    }
    const site = siteUrl()
    const data = JSON.parse(fs.readFileSync(stations, 'utf8'))
    const { files, urls } = writeSitemap(data, { dist: DIST, site })
    console.log(`Mapa strony: ${urls} adresów, pliki: ${files.join(', ')} (${site}).`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
