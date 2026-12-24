# Min modelskat

Dansk skatteberegner til freelancemodeller. Kan installeres på telefon og computer og virker uden internet.

- Tallene gemmes kun på din egen enhed.
- Billeder og PDF-filer læses af Claude med din egen API-nøgle, som du indsætter i appen. Læg aldrig nøglen i koden.
- Beregningen er et overslag. Årsopgørelsen fra Skattestyrelsen gælder altid.

Test: `node test/app.test.js` (kræver Playwright). Hæv tallet i `CACHE` i `sw.js`, når filer ændres.
