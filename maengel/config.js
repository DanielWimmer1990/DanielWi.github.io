// Öffentliche Verbindungsdaten zum Supabase-Projekt "PADELZONE Mängeldokumentation".
// Der öffentliche anon-Key ist für den Browser gedacht; der Datenschutz läuft über die Zugriffsregeln (RLS) in der Datenbank.
window.PZ_CONFIG = {
  supabaseUrl: "https://svsdkjguafwqaxmewkpp.supabase.co",
  supabaseKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN2c2Rramd1YWZ3cWF4bWV3a3BwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU3ODA3OTQsImV4cCI6MjExMTM1Njc5NH0.ZW1nGsixqGuMlmeWbnKvBfpSVAzEWvqbNeB9eRQtbaU",
  // Öffentlicher Schlüssel für Push-Benachrichtigungen (der private liegt geschützt in Supabase)
  vapidPublic: "BBgLt8mvjASnDV2fp9tAAxMWDC-ptQ9iQY90ww1x9E3zLXj8S170wgohAH-Jt1HFGd2nP1HFZ2LUUJ5ijzzm3V4",
  // Auswahllisten (aus der Excel-Vorlage übernommen)
  courtArten: ["Indoor", "Outdoor"],                                     // Oberkategorie Courts
  orte: ["DC 1", "DC 2", "DC 3", "DC 4", "DC 5", "DC 6", "DC 7", "DC 8", "DC 9", "DC 10", "SC 1", "SC 2", "SC 3", "SC 4"], // Courts
  bereiche: ["Eingang", "Halle", "Umkleiden", "Duschen", "WC", "Gastro"], // weitere Orte
  gewerke: ["Elektriker", "Glaser", "Schlosser", "Installateur", "Kunstrasen / Belag", "Beleuchtung", "Reinigung", "Haustechnik", "Netz / Ausstattung", "IT / Buchungssystem"],
};
