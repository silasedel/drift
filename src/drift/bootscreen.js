// The start screen: the title art full-screen with the logo and a loading bar. The same art stays behind the main
// menu once loading is done (game.js toggles `menu-art` on #ui), so start-up reads as one screen that fills in.
const CSS = `
#ui.menu-art { background-color: #060608; background-size: cover; background-position: center; }
.dw-boot { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: flex-end; padding: 0 clamp(1.5rem, 6vw, 6rem) clamp(2rem, 9vh, 6rem); transition: opacity .45s ease; pointer-events: none; }
.dw-boot.out { opacity: 0; }
.dw-boot-logo { width: min(46rem, 62vw); max-height: 22vh; object-fit: contain; object-position: left center; filter: drop-shadow(0 .4rem 1.6rem rgba(0,0,0,.7)); margin-bottom: clamp(1.2rem, 5vh, 3rem); animation: dwb-in .7s cubic-bezier(.2,.8,.2,1) both; }
.dw-boot-word { font: italic 900 clamp(2.4rem, 8vw, 6rem)/1 "Avenir Next Condensed", "Arial Narrow", Impact, sans-serif; letter-spacing: .02em; color: #fff; text-shadow: 0 .3rem 1.4rem rgba(0,0,0,.8); margin-bottom: clamp(1.2rem, 5vh, 3rem); }
.dw-boot-row { display: flex; align-items: baseline; justify-content: space-between; width: min(46rem, 100%); margin-bottom: .55rem; font: 700 .82rem/1 "Avenir Next Condensed", "Arial Narrow", sans-serif; letter-spacing: .28em; text-transform: uppercase; color: rgba(255,255,255,.72); }
.dw-boot-pct { font: italic 900 2.1rem/1 "Avenir Next Condensed", "Arial Narrow", Impact, sans-serif; letter-spacing: 0; color: #fff; font-variant-numeric: tabular-nums; }
.dw-boot-pct i { font-style: normal; font-size: .9rem; margin-left: .15rem; color: #ff2d55; }
.dw-bar { position: relative; width: min(46rem, 100%); height: .82rem; transform: skewX(-22deg); background: rgba(255,255,255,.09); box-shadow: inset 0 0 0 1px rgba(255,255,255,.16), 0 .5rem 1.6rem rgba(0,0,0,.55); overflow: hidden; }
.dw-bar::after { content: ""; position: absolute; inset: 0; background: repeating-linear-gradient(90deg, transparent 0 calc(5% - 2px), rgba(6,6,8,.85) calc(5% - 2px) 5%); }
.dw-bar-fill { position: absolute; inset: 0; transform-origin: left center; transform: scaleX(0); transition: transform .35s cubic-bezier(.2,.7,.2,1); background: linear-gradient(90deg, #ffffff 0%, #ffd2da 38%, #ff2d55 100%); box-shadow: 0 0 1.4rem rgba(255,45,85,.9), 0 0 .35rem rgba(255,255,255,.9); }
.dw-bar-sheen { position: absolute; top: 0; bottom: 0; width: 22%; left: -25%; background: linear-gradient(90deg, transparent, rgba(255,255,255,.55), transparent); animation: dwb-sheen 1.25s linear infinite; mix-blend-mode: screen; }
.dw-boot-tip { width: min(46rem, 100%); margin-top: 1rem; font: 500 .9rem/1.4 system-ui, sans-serif; color: rgba(255,255,255,.6); min-height: 2.6em; }
.dw-boot-tip b { color: #ff2d55; font-weight: 800; letter-spacing: .2em; margin-right: .7em; font-size: .72rem; }
.dw-boot.done .dw-bar-fill { background: #fff; box-shadow: 0 0 2.2rem rgba(255,255,255,.95); }
.dw-boot.done .dw-bar-sheen { display: none; }
@keyframes dwb-sheen { to { left: 105%; } }
@keyframes dwb-in { from { opacity: 0; transform: translateX(-1.5rem); } }
`;
const artUrl = (f) => new URL('drift/art/' + f, document.baseURI).href;

export class BootScreen {
  constructor(ui) {
    this.ui = ui;
    if (!document.getElementById('dw-boot-css')) { const st = document.createElement('style'); st.id = 'dw-boot-css'; st.textContent = CSS; document.head.appendChild(st); }
    // the art behind the start screen and every menu page that does not show the 3D car
    ui.style.backgroundImage = `linear-gradient(90deg, rgba(6,6,9,.86) 0%, rgba(6,6,9,.5) 46%, rgba(6,6,9,.12) 100%), linear-gradient(0deg, rgba(6,6,9,.8) 0%, rgba(6,6,9,0) 42%), url("${artUrl('title.jpg')}")`;
    this.setArt(true);
    const el = this.el = document.createElement('div'); el.className = 'dw-boot';
    el.innerHTML = `<img class="dw-boot-logo" alt="DRIFT WORLD"><div class="dw-boot-row"><span class="dw-boot-msg">Starting engines</span><span class="dw-boot-pct">0<i>%</i></span></div>
      <div class="dw-bar"><div class="dw-bar-fill"></div><div class="dw-bar-sheen"></div></div><div class="dw-boot-tip"></div>`;
    const img = el.querySelector('img'); img.onerror = () => { const w = document.createElement('div'); w.className = 'dw-boot-word'; w.textContent = 'DRIFT WORLD'; img.replaceWith(w); }; img.src = artUrl('logo.png');
    this.msg = el.querySelector('.dw-boot-msg'); this.pct = el.querySelector('.dw-boot-pct'); this.fill = el.querySelector('.dw-bar-fill'); this.tip = el.querySelector('.dw-boot-tip');
    ui.appendChild(el); this.p = 0;
  }
  setArt(on) { this.ui.classList.toggle('menu-art', !!on); if (this._art === undefined) this._art = this.ui.style.backgroundImage; this.ui.style.backgroundImage = on ? this._art : ''; }   // [qa] the inline art stayed on #ui and hid the 3D view in the garage and in play
  set(p, msg, tip) {
    p = Math.max(this.p, Math.min(1, p || 0)); this.p = p;                 // never runs backwards
    this.fill.style.transform = `scaleX(${p.toFixed(3)})`; this.pct.innerHTML = Math.round(p * 100) + '<i>%</i>';
    if (msg) this.msg.textContent = msg; if (tip) this.tip.innerHTML = '<b>TIP</b>' + tip.replace(/[<>&]/g, '');
  }
  async finish() {
    if (!this.el) return; this.set(1, 'Ready'); this.el.classList.add('done');
    await new Promise((r) => setTimeout(r, 380)); this.el.classList.add('out');
    await new Promise((r) => setTimeout(r, 300)); this.el.remove(); this.el = null;
  }
}
