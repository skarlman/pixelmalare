# Pixelmålare

En söt pixel art-målarapp för mobilen, med kattungen **Pixla** som tittar på medan du målar.

**Öppna appen:** https://skarlman.github.io/pixelmalare/

## Funktioner

- Välj rutnätets storlek själv, 1–64 pixlar i bredd och höjd
- Egna färger via hex-kod eller färgväljare, plus en palett med nyanser av varje färg
- Penna med penselstorlek 1–6, sudd, fyll-hink, fyllgummi och pipett
- Ångra och gör om (även Ctrl+Z / Ctrl+Shift+Z)
- Sparas automatiskt i webbläsaren
- Exportera som PNG med genomskinlig bakgrund
- Installerbar som PWA och fungerar offline

## Installera på Android

Öppna länken i Chrome och välj **Installera app** (eller **Lägg till på startskärmen**) i menyn.

## Pixla

Kattungen är en interaktiv pixel art-figur byggd med [anidoodle](https://github.com/alexgreensh/anidoodle).
Källan finns i `src/pixelPal.ts` och sidmallen i `src/page.html`. Bygg om `index.html` så här:

```bash
cp src/pixelPal.ts <anidoodle>/skills/anidoodle/engine/src/canvas-core/
cd <anidoodle>/skills/anidoodle/engine && npm install
node tools/emit-interactive.mjs pixelPal --page <repo>/src/page.html --out <repo>/index.html --no-verify
```

Lägg sedan tillbaka manifest- och service worker-raderna i `<head>` och före `</body>` (se nuvarande `index.html`).
Varje `data-anidoodle`-namn på sidan måste vara unikt.
