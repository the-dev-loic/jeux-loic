// Démarrage : polices, jeu, son, réseau, défis, interface.
import { Game } from './game.js'; import { UI } from './ui/ui.js'; import { Son } from './audio/son.js'; import { Net } from './net/coop.js'; import { Defis } from './defis/defis.js';
async function boot() {
  try { await Promise.race([Promise.all(['700 50px "Barlow Condensed"', '600 38px "Barlow Condensed"', '40px "Staatliches"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 1800))]); } catch { /* polices de repli */ }
  const game = new Game(document.getElementById('scene')), son = new Son(game), net = new Net(game), defis = new Defis(game), ui = new UI({ game, son, net, defis }); window.hc = { game, son, net, defis, ui }; ui.start();
}
boot();
