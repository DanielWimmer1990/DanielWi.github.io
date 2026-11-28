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
1. Admins: Daniel Wimmer (dw@padelzone.at) und Markus Krocker (m.krocker@padelzone.at).
2. Registrierung: Name, E-Mail und Passwort (zweimal) eingeben, dann den Link in der Bestätigungs-Mail anklicken.
   Adressen mit **@padelzone.at** sind danach sofort aktiv, alle anderen schaltet ein Admin frei.
   Admins können Mitarbeiter auch direkt mit Startpasswort anlegen (sofort aktiv, ohne Mail).
3. **Wichtig für Bestätigungs-Mails:** Der eingebaute Mailversand von Supabase stellt nur an Mitglieder des
   Supabase-Teams zu. Für alle Mitarbeiter unter *Authentication → Emails → SMTP Settings* eigenes SMTP eintragen
   (z. B. Resend: Host `smtp.resend.com`, Port 465, Benutzer `resend`, Passwort = API-Key).
4. **E-Mail-Benachrichtigung aktivieren:** Konto bei resend.com anlegen, Domain verifizieren und API-Key erzeugen.
   In Supabase unter *Edge Functions → Secrets* setzen:
   - `RESEND_API_KEY` = der API-Key
   - `MAIL_FROM` = z. B. `PADELZONE Mängel <maengel@padelzone.at>`
5. In Supabase unter *Authentication → URL Configuration* die **Site URL** auf die Adresse der App setzen
   (für die Links in den Mails zum Bestätigen und Zurücksetzen).

## Anpassen
- Farben: `styles.css`, oben im Block `:root`
- Courts/Orte und Gewerke: `config.js`
- Standorte: in der App unter Admin → Standorte verwalten
