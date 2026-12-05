// ============================================================
//  KONFIGURATION – hier kannst du das Spiel anpassen,
//  ohne den restlichen Code anzufassen.
// ============================================================

export const CONFIG = {
  // Titel, der überall angezeigt wird
  title: "Make it Meme – Adi Edition",
  // Name des Geburtstagskinds (für Sprüche und Finale)
  hostName: "Adi",
  // Alter (erscheint auf Startseite und Kuchen). Leer lassen ("") für Spiele ohne Geburtstag
  age: "30",
  // Festliche Startseite mit Girlanden (false = schlicht)
  festive: true,
  festiveTitle: "Happy Birthday",

  // WLAN/Hotspot für den WLAN-QR-Code in der Lobby.
  // Achtung: Diese Datei ist öffentlich auf GitHub sichtbar.
  // Ist ssid leer, gibt es keinen WLAN-Code (dann nur ein QR-Code). In der Lobby kann man ihn trotzdem einrichten.
  wifi: { ssid: "Theresas iPhone", password: "Dankethesi" },
  // false = kein WLAN-Code und kein WLAN-Text, nur der QR-Code zum Spiel
  showWifi: false,
  // true = eigener WLAN-QR-Code neben dem Spiel-Code, false = WLAN-Name und Passwort als Text über dem einen QR-Code
  wifiQr: true,
  // WLAN- und Spiel-Code wechseln sich an derselben Stelle ab (Sekunden)
  qrSwitchSeconds: 8,

  // TURN-Server: nötig, damit Handys auch aus fremdem WLAN oder über mobile Daten
  // mitspielen können. Ohne TURN klappt es meist nur im selben Netz wie der Laptop.
  // Variante A (Metered Open Relay): credentialsUrl mit deinem API-Key eintragen.
  // Variante B (z.B. ExpressTURN): Server mit Benutzername und Passwort unter servers eintragen.
  turn: {
    credentialsUrl: "",
    servers: [
      // { urls: "turn:SERVER:3478", username: "BENUTZER", credential: "PASSWORT" },
    ],
  },

  // Design: "elegant" (schwarz-weiss) oder "girlie" (rosa)
  theme: "elegant",

  // Gruppen-Spiel: zuerst Gruppen bilden, pro Gruppe scannt eine Person.
  // false = alle spielen einzeln mit dem eigenen Handy
  groups: true,

  // Text im Beitritts-Formular
  nameLabel: "Dein Name oder Gruppenname",
  nameLabelGroups: "Name eurer Gruppe",
  namePlaceholderGroups: "z.B. Team Studium",

  // Grenzen
  maxPlayers: 16,
  maxUploadsPerPlayer: 3,
  // Wer bringt die Bilder standardmässig? "players" (Teilnehmende) oder "host" (Spielleitung)
  defaultSource: "players",
  roundOptions: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  defaultRounds: 5,
  timeOptions: [30, 45, 60, 90, 120],
  defaultTime: 60,
  // Bewerten hat kein Zeitlimit. Wer nach so vielen Sekunden noch nicht bewertet hat, bekommt eine Erinnerung
  voteReminderSeconds: 30,
  voteReminderText: "Achtung, das Bier wird warm!",
  // wie lange die Auflösung (wer war's, wie viele Punkte) stehen bleibt
  revealSeconds: 4,

  // Timer-Design: "cake" | "hourglass" | "bar"
  defaultTimer: "cake",
  // Anzahl Kerzen auf dem Kuchen (so viele gehen während einer Runde aus)
  candles: 30,

  // Bewertung: Emoji und Punkte
  votes: [
    { emoji: "😂", label: "Zum Brüllen", points: 3 },
    { emoji: "😄", label: "Lustig", points: 2 },
    { emoji: "😐", label: "Naja", points: 1 },
    { emoji: "🙄", label: "Lätsch", points: 0 },
  ],

  // Sprüche im Wartebereich ({name} = hostName)
  waitingQuotes: [
    "Bitte warten, gleich geht's los… {name} lässt sich ja auch gerne Zeit.",
    "{name} sucht noch seine Schlüssel. Wir warten.",
    "Kurze Pause: {name} erzählt noch eine Geschichte von früher.",
    "Gleich geht's los. Noch schnell ein Stück Kuchen holen?",
    "Laden… langsamer als {name} am Montagmorgen.",
    "Die Kerzen werden gerade gezählt. Es sind erschreckend viele.",
    "Warten ist auch eine Kunst. Frag mal {name}.",
  ],

  // Outfits für die Figur ("Woher kennst du {name}?")
  outfits: [
    { id: "familie", label: "Familie", emoji: "❤️" },
    { id: "fussball", label: "Fussball", emoji: "⚽" },
    { id: "studium", label: "Studium", emoji: "🎓" },
    { id: "arbeit", label: "Arbeit", emoji: "💼" },
    { id: "party", label: "Ausgang", emoji: "🍻" },
    { id: "nachbar", label: "Nachbarschaft", emoji: "🏡" },
    { id: "kindheit", label: "Kindheit", emoji: "🧸" },
    { id: "sonst", label: "Einfach so", emoji: "✨" },
  ],

  // Figur frei gestalten (Hautton, Frisur, Haarfarbe).
  // Für den Geburtstag aus: alle stylen "Adi".
  // Später auf true setzen, dann kann jede Person ihre eigene Figur bauen.
  avatarCustomization: false,
  // So sieht die Standard-Figur (Adi) aus
  defaultLook: { skin: 2, hair: "short", hairColor: 1 },

  // Kurzanleitung "So geht's" (Lobby und Handy-Wartebereich) ein-/ausschalten
  showHowto: true,

  // Überschrift, wenn nach dem Bewerten die Geschichte zum Bild kommt
  storyTitle: "So, jetzt erfahren wir noch etwas mehr über die Hintergründe des Bildes",

  // Texte im Finale
  finaleTitle: "Offizielle Meme-Sieger",
  finaleSubtitle: "Die lustigsten Freunde von {name}",
  finaleCake: "Happy Birthday {name}! 🎉",

  // Datenschutz-Bestätigung beim Hochladen
  consentText:
    "Ich darf diese Fotos teilen und alle Personen darauf sind einverstanden, dass sie im Spiel gezeigt werden.",
  privacyNote:
    "Die Fotos gehen direkt an das Gerät der Spielleitung, werden nur während des Spiels angezeigt und nirgends gespeichert. Schliesst die Spielleitung das Spiel, sind sie weg.",
};

export function fill(text) {
  return text.replaceAll("{name}", CONFIG.hostName);
}
