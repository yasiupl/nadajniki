// Zapisuje dist/sitemap.xml i dist/robots.txt na podstawie dist/data/stations.json.
// Skrypt działa po zbudowaniu aplikacji, bo webpack czyści katalog dist/ (zostaje tylko dist/data/).
import fs from 'node:fs'
import path from 'node:path'
import { sitemapFiles, robotsTxt, SITE_URL } from '../lib/sitemap.mjs'

const DIST = 'dist'
const siteUrl = (process.env.SITE_URL || SITE_URL).replace(/\/+$/, '')
const dataset = JSON.parse(fs.readFileSync(path.join(DIST, 'data', 'stations.json'), 'utf8'))

const files = sitemapFiles(dataset, siteUrl)
for (const file of files) fs.writeFileSync(path.join(DIST, file.name), file.content)
fs.writeFileSync(path.join(DIST, 'robots.txt'), robotsTxt(siteUrl))

const urls = files.reduce((sum, file) => sum + file.urls, 0)
const names = files.map(file => file.name).join(', ')
console.log(`sitemap: ${urls} adresów (wydanie ${dataset.release}), pliki: ${names}, robots.txt -> ${siteUrl}/sitemap.xml`)
