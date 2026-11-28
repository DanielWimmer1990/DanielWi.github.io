# PADELZONE Mängeldokumentation

Web-App (PWA) zum Erfassen von Mängeln mit Standort, Court/Ort, Beschreibung, Priorität, Gewerk, Fotos und Status.
Kann am Handy auf den Startbildschirm gelegt werden.

## Aufbau
- **Frontend:** statische Dateien in diesem Ordner (GitHub Pages), keine Build-Schritte.
- **Backend:** Supabase-Projekt *PADELZONE Mängeldokumentation* (`svsdkjguafwqaxmewkpp`, Frankfurt)
  - Tabellen: `profiles`, `standorte`, `maengel`, `fotos`, `verlauf`, `standort_freigaben`, `mangel_freigaben`
  - Zugriffsregeln (RLS): Mitarbeiter sehen eigene Mängel, für alle freigegebene, einzeln freigegebene und Mängel ihrer freigegebenen Standorte. Admins sehen und bearbeiten alles.
  - Storage-Bucket `maengel-fotos` (privat, Fotos nur über zeitlich begrenzte Links)
  - Edge Functions: `notify` (E-Mail bei neuem Mangel über Resend), `admin-users` (Benutzer anlegen, Passwort setzen, löschen)

## Erste Schritte
1. Seite öffnen und über **„Zugang beantragen“** registrieren. **Das erste Konto wird automatisch Admin.**
2. Im Admin-Bereich Mitarbeiter mit E-Mail und Startpasswort anlegen. Diese Konten sind sofort aktiv.
   Selbst registrierte Konten müssen von einem Admin freigeschaltet werden.
3. **E-Mail-Benachrichtigung aktivieren:** Konto bei resend.com anlegen, Domain verifizieren und API-Key erzeugen.
   In Supabase unter *Edge Functions → Secrets* setzen:
   - `RESEND_API_KEY` = der API-Key
   - `MAIL_FROM` = z. B. `PADELZONE Mängel <maengel@padelzone.at>`
4. In Supabase unter *Authentication → URL Configuration* die **Site URL** auf die Adresse der App setzen
   (für die Links in den Mails zum Bestätigen und Zurücksetzen).

## Anpassen
- Farben: `styles.css`, oben im Block `:root`
- Courts/Orte und Gewerke: `config.js`
- Standorte: in der App unter Admin → Standorte verwalten
