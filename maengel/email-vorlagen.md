# E-Mail-Vorlagen für Supabase (Deutsch)

Einfügen in Supabase → Projekt **PADELZONE Mängeldokumentation** → **Authentication → Emails → Templates**.
Jeweils **Subject** und **Message body** ersetzen und speichern.

---

## 1. Confirm signup (Registrierung bestätigen)

**Subject**

```
PADELZONE Mängelliste – Registrierung bestätigen
```

**Message body**

```html
<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;border:1px solid #e3e3e3;border-radius:12px;overflow:hidden">
  <div style="background:#000000;padding:20px 24px">
    <span style="color:#F08018;font-size:24px;font-weight:bold">padelzone</span>
  </div>
  <div style="padding:24px;color:#111111;font-size:15px;line-height:1.5">
    <h2 style="margin:0 0 12px;font-size:20px">Registrierung PADELZONE Mängelliste</h2>
    <p>Hallo,</p>
    <p>bitte bestätige deine E-Mail-Adresse, um die Registrierung abzuschließen.</p>
    <p style="margin:24px 0">
      <a href="{{ .ConfirmationURL }}" style="background:#F08018;color:#000000;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px;display:inline-block">Registrierung bestätigen</a>
    </p>
    <p style="color:#6b6b6b;font-size:13px">Mit einer @padelzone.at-Adresse kannst du dich danach sofort einloggen. Andere Adressen werden von einem Admin freigeschaltet.</p>
    <p style="color:#6b6b6b;font-size:13px">Falls du dich nicht registriert hast, kannst du diese E-Mail ignorieren.</p>
  </div>
</div>
```

---

## 2. Reset password (Passwort zurücksetzen)

**Subject**

```
PADELZONE Mängelliste – Passwort zurücksetzen
```

**Message body**

```html
<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;border:1px solid #e3e3e3;border-radius:12px;overflow:hidden">
  <div style="background:#000000;padding:20px 24px">
    <span style="color:#F08018;font-size:24px;font-weight:bold">padelzone</span>
  </div>
  <div style="padding:24px;color:#111111;font-size:15px;line-height:1.5">
    <h2 style="margin:0 0 12px;font-size:20px">Passwort zurücksetzen</h2>
    <p>Hallo,</p>
    <p>für dein Konto in der PADELZONE Mängelliste wurde ein neues Passwort angefordert.</p>
    <p style="margin:24px 0">
      <a href="{{ .ConfirmationURL }}" style="background:#F08018;color:#000000;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px;display:inline-block">Neues Passwort festlegen</a>
    </p>
    <p style="color:#6b6b6b;font-size:13px">Falls du das nicht angefordert hast, kannst du diese E-Mail ignorieren – dein Passwort bleibt unverändert.</p>
  </div>
</div>
```

---

## 3. Change email address (E-Mail-Adresse ändern) – optional

**Subject**

```
PADELZONE Mängelliste – neue E-Mail-Adresse bestätigen
```

**Message body**

```html
<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;border:1px solid #e3e3e3;border-radius:12px;overflow:hidden">
  <div style="background:#000000;padding:20px 24px">
    <span style="color:#F08018;font-size:24px;font-weight:bold">padelzone</span>
  </div>
  <div style="padding:24px;color:#111111;font-size:15px;line-height:1.5">
    <h2 style="margin:0 0 12px;font-size:20px">Neue E-Mail-Adresse bestätigen</h2>
    <p>Bitte bestätige die Änderung deiner E-Mail-Adresse von {{ .Email }} auf {{ .NewEmail }}.</p>
    <p style="margin:24px 0">
      <a href="{{ .ConfirmationURL }}" style="background:#F08018;color:#000000;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px;display:inline-block">Änderung bestätigen</a>
    </p>
  </div>
</div>
```

---

## Absendername „Supabase Auth“ ändern

Der Absender „Supabase Auth“ und die Zeile „Opt out of these emails“ kommen vom eingebauten Supabase-Mailversand.
Beides verschwindet, sobald unter **Authentication → Emails → SMTP Settings** ein eigener Mailversand eingetragen ist
(z. B. Resend: Host `smtp.resend.com`, Port `465`, Benutzer `resend`, Passwort = API-Key),
mit **Sender name** `PADELZONE Mängelliste` und **Sender email** z. B. `maengel@padelzone.at`.

## Link-Ziel

Unter **Authentication → URL Configuration** als **Site URL** `https://padelzone-maengel.netlify.app` eintragen,
damit der Bestätigungslink zurück in die App führt.
