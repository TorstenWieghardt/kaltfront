# Kaltfront

Kleiner 3D-Shooter im Browser: allein gegen Bots oder online mit Freunden, am PC und am Handy.

Spielen: https://torstenwieghardt.github.io/kaltfront/

- `js/map.js` Karte, `js/sim.js` Regeln und Bots, `js/main.js` Steuerung und Anzeigen
- Optik: `js/view.js` Bild und Effekte, `js/world.js` Dorf, `js/haus.js` begehbare Häuser, `js/deko.js` Autos, Möbel, Kleinteile, `js/soldat.js` Soldaten und Hände (Figuren in `figuren/`), `js/guns.js` Waffen, `js/mat.js` Oberflächen, `js/art.js` Effektbilder; `js/audio.js` Ton
- `js/net.js` Online-Spiel (der Gastgeber rechnet), `js/rtc.js` direkte Verbindung zwischen den Browsern
- Kein Build nötig. Lokal starten: `python3 -m http.server` im Ordner

Enthält three.js und PeerJS (MIT) sowie die Schriften Barlow Condensed und Big Shoulders Display (OFL).
Herkunft der Fototexturen (`tex/`) und Geräusche (`snd/`): siehe [CREDITS.md](CREDITS.md).
