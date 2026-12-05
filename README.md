# Make it Meme – Adi Edition

Ein Meme-Partyspiel für den Browser. Auf einem grossen Bildschirm (Laptop am TV oder Beamer) läuft das Spiel, alle anderen machen mit dem Handy mit. Installieren müssen sie nichts, sie scannen einfach den QR-Code.

## Ablauf

1. Die Spielleitung öffnet `host.html` auf dem Laptop. Dort erscheint ein QR-Code.
2. Alle scannen ihn, geben ihren Namen oder Gruppennamen ein und ziehen Adi ein Outfit an (Familie, Fussball, Studium …).
3. Die Spielleitung wählt Anzahl Runden (1–10), Zeit pro Meme, Timer-Design und wer die Bilder bringt:
   - **Spielleitung:** Bilder direkt in der Lobby hochladen. Mit einem Klick aufs Bild kannst du optional die Geschichte dahinter aufschreiben.
   - **Teilnehmende:** Nach dem Start lädt jede Person 1 bis 5 Fotos hoch, optional mit Geschichte. Vorher muss sie bestätigen, dass sie die Fotos teilen darf.
4. Pro Runde erscheint ein Bild. Alle wählen auf dem Handy, wo ihr Text hinkommt (Balken unten, oben + unten oder Sprechblasen, die man setzen, verschieben und am gelben Anfasser grösser ziehen kann) und schreiben, während die 30 Kerzen auf dem Kuchen ausgehen. Sind alle fertig, ist die Runde sofort vorbei.
5. Die Memes werden einzeln gezeigt, auf dem grossen Bildschirm und auf jedem Handy, und bewertet: 😂 3 Punkte, 😄 2, 😐 1, 🙄 0. Das eigene Meme kann man nicht bewerten, man sieht dann „Dein Meme wird gerade bewertet 🤫". Es gibt kein Zeitlimit: Wer nach 30 Sekunden noch nicht bewertet hat, bekommt „Achtung, das Bier wird warm! 🍺". Mit „Trotzdem weiter" geht es auch ohne die Nachzügler weiter.
6. Hat das Bild eine Geschichte, wird sie danach erzählt. Dann kommt die Rangliste und am Schluss die Siegerehrung mit Podest, Geburtstagskuchen und Statistiken.

## Online stellen mit GitHub Pages (gratis)

1. Auf github.com ein neues Repository anlegen, z.B. `meme-spiel` (Public).
2. „Add file → Upload files" wählen und **alle Dateien** dieses Ordners hochladen. Es gibt bewusst keine Unterordner, damit beim Hochladen nichts verloren geht.
3. Im Repository auf **Settings → Pages** gehen, bei „Source" **Deploy from a branch** wählen, Branch `main` und Ordner `/ (root)`, dann **Save**.
4. Nach etwa einer Minute läuft das Spiel unter `https://DEINNAME.github.io/meme-spiel/`.
5. Für die Spielleitung öffnest du `https://DEINNAME.github.io/meme-spiel/host.html`.

## Tipps für den Abend

- **Alle ins gleiche WLAN.** Die Handys verbinden sich direkt mit dem Laptop (WebRTC). Im gleichen WLAN klappt das am zuverlässigsten, über mobile Daten meistens auch.
- **Die Seite der Spielleitung nicht neu laden und nicht schliessen.** Dort liegt der ganze Spielstand. Der Browser fragt sicherheitshalber nach, bevor er die Seite verlässt.
- Den Laptop am Strom lassen und den Energiesparmodus ausschalten.
- Wenn ein Handy kurz die Verbindung verliert (Bildschirm gesperrt, Seite neu geladen), verbindet es sich automatisch wieder und die Person ist wieder dieselbe.
- Die Spielleitung kann selbst mitspielen: einfach zusätzlich mit dem eigenen Handy den QR-Code scannen.
- Tastatur bei der Spielleitung: **Enter** oder **Leertaste** drückt den Weiter-Knopf. Rechts oben gibt es einen Vollbild-Knopf.
- Spielt pro Gruppe nur ein Handy, gibt man einfach den Gruppennamen ein. Einen eigenen Gruppenmodus braucht es nicht.

## Anpassen

Fast alles steht in **`config.js`**:

| Was | Einstellung |
|---|---|
| Titel, Name des Geburtstagskinds | `title`, `hostName` |
| Design | `theme: "elegant"` (schwarz-weiss) oder `"girlie"` (rosa, die Farben stehen in `style.css`) |
| Sprüche im Wartebereich | `waitingQuotes` |
| Outfits / „Woher kennst du …" | `outfits` |
| Figur frei gestalten (Hautton, Frisur, Haarfarbe) | `avatarCustomization: true` |
| Anzahl Kerzen | `candles` |
| Bewertung und Punkte | `votes` |
| Zeiten | `timeOptions`, `voteReminderSeconds`, `revealSeconds` |
| Bier-Erinnerung, Titel der Geschichte | `voteReminderText`, `storyTitle` |
| Festlich (Girlanden, Alter) | `festive`, `festiveTitle`, `age` |
| Max. Fotos pro Person | `maxUploadsPerPlayer` |
| Texte der Siegerehrung, Datenschutz-Hinweis | `finale…`, `consentText`, `privacyNote` |

Neue Timer-Designs kommen in `timers.js`, neue Outfits zeichnest du in `avatar.js` (Objekt `OUTFITS`).

## Datenschutz

Es gibt keinen eigenen Server und keine Datenbank. Fotos und Texte gehen direkt vom Handy an den Laptop der Spielleitung und existieren nur im Arbeitsspeicher dieses Browser-Tabs. Wird der Tab geschlossen, ist alles weg. Nur für den Verbindungsaufbau wird kurz der öffentliche Vermittlungsdienst von PeerJS genutzt. Über ihn laufen keine Bilder.

## Lokal testen (ohne Internet)

Mit `?local=1` läuft alles in einem einzigen Browser, ideal zum Ausprobieren mit mehreren Tabs:

```bash
cd meme-spiel
python3 -m http.server 8000
```

Dann `http://localhost:8000/host.html?local=1` öffnen und den angezeigten Link in weiteren Tabs öffnen, jeweils mit `&fresh` am Ende, damit jeder Tab eine eigene Person ist. Direkt per Doppelklick auf die HTML-Datei geht es nicht, der Browser braucht einen kleinen Webserver.

## Aufbau

```
index.html   Startseite (Spiel leiten / Code eingeben)
host.html    Grosser Bildschirm
play.html    Handy
style.css    Design und Themes
config.js    Alle Einstellungen
host.js      Spielablauf und Zustand (die Spielleitung ist der „Server")
player.js    Handy-Ansichten
net.js       Verbindung (PeerJS bzw. lokaler Testmodus)
meme.js      Meme-Darstellung, Text-Position und Sprechblasen wählen, Bilder verkleinern
timers.js    Kuchen, Sanduhr, Balken
avatar.js    Figur mit Outfits
festive.js   Girlanden und Happy-Birthday-Banner
util.js      Kleine Hilfsfunktionen
```
