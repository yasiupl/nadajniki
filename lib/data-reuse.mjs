// Decyzja skryptu scripts/data.mjs: kopia danych z działającej strony albo pełne budowanie.
// Funkcja jest czysta (pobieranie zostaje w skrypcie), więc sprawdza ją test.
//
// Podgląd gałęzi zawsze kopiuje dane, nawet jeśli BIP UKE ma nowsze wydanie. Pull request zmienia
// interfejs, a nie dane; świeże dane buduje produkcja (cron w dniu przebudowy albo ręczny workflow).
// Format danych musi się zgadzać, więc inny skrót potoku nadal wymusza pełne budowanie.

const DAY_MS = 86400000

export function dataAgeDays(manifest, now = Date.now()) {
    return Math.floor((now - manifest.generated) / DAY_MS)
}

// manifest: plik manifest.json działającej strony albo null, gdy strona go nie ma.
// latestRelease: funkcja, która zwraca najnowsze wydanie w BIP UKE. Skrypt woła ją tylko wtedy,
// gdy decyzja od niej zależy, czyli w produkcji w trybie auto.
export async function decideData({ mode = 'auto', isPreview = false, manifest = null, manifestError = '', pipeline, latestRelease, now = Date.now() }) {
    if (mode === 'full') return { reuse: false, reason: 'DATA_BUILD=full' }
    if (!manifest) return { reuse: false, reason: `brak danych do skopiowania (${manifestError})` }
    if (manifest.pipeline !== pipeline) {
        return { reuse: false, reason: `potok danych jest inny niż na stronie (${manifest.pipeline} / ${pipeline})` }
    }
    if (mode === 'reuse') return { reuse: true, reason: 'DATA_BUILD=reuse', manifest }
    if (isPreview) {
        return { reuse: true, reason: `podgląd gałęzi używa danych ze strony (wydanie ${manifest.release}, ${dataAgeDays(manifest, now)} dni)`, manifest }
    }

    try {
        const latest = await latestRelease()
        if (latest > manifest.release) return { reuse: false, reason: `BIP UKE ma nowe wydanie ${latest} (strona: ${manifest.release})` }
        return { reuse: true, reason: `dane strony są aktualne (wydanie ${manifest.release})`, manifest }
    } catch (error) {
        return { reuse: false, reason: `BIP UKE nie działa (${error.message})` }
    }
}
