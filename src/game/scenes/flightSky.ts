import type Phaser from "phaser";
import { clamp } from "../../sim/flight";

function ramp(scene: Phaser.Scene, name: string, colors: string[], radial = false) {
  const size = 256;
  const texture = scene.textures.createCanvas(name, radial ? size : 2, size)!;
  const ctx = texture.getContext();
  const gradient = radial
    ? ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
    : ctx.createLinearGradient(0, 0, 0, size);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  texture.refresh();
}

// Bake the large color fields once. Only sprite opacity and position change in flight.
export function createSky(scene: Phaser.Scene) {
  ramp(scene, "air", ["#132846","#21517a","#4485a2","#e19d85","#ffdcab"]);
  ramp(scene, "limb", ["#08142b00","#173c6700","#3476ac55","#54cee6aa","#fed6b9cc"]);
  ramp(scene, "sunlight", ["#fffbdfff","#ffda9077","#ffb26b33","#ffc3950d","#ffb88800"], true);
  const space = scene.add.image(0, 0, "space");
  const air = scene.add.image(0, 0, "air").setOrigin(0);
  const limb = scene.add.image(0, 0, "limb").setOrigin(0);
  const stars = scene.add.graphics();
  const dusk = scene.add.image(0, 0, "dusk").setOrigin(.5, 1);
  const halo = scene.add.image(0, 0, "sunlight");
  const detail = scene.add.graphics();
  const points = Array.from({length: 64}, (_, i) => ({
    u: ((i * 73 + 19) % 1000) / 1000,
    v: ((i * 197 + 41) % 1000) / 1000,
    a: .25 + ((i * 31) % 68) / 100,
  }));

  function paint(w: number, h: number, airFraction: number, alt: number,
    moon: boolean, angle: number, reduced: boolean, scenery: number) {
    const unit = Math.min(w,h);
    const z = Math.max(w / 600, h / 260);
    const drift = reduced ? 0 : Math.sin(angle);
    space.setPosition(w * (.5 + .025 * drift), h / 2).setScale(z * 1.08);
    air.setDisplaySize(w,h).setAlpha(airFraction);
    // The distant scattering fades as the vehicle climbs beyond the atmosphere.
    limb.setDisplaySize(w,h).setAlpha(moon ? 0 : (1-airFraction)*clamp(1-alt/100000,0,1));
    const opacity = clamp(1-airFraction*1.35,0,1);
    stars.clear();
    if (opacity > .02) points.forEach(({u,v,a},i) => {
      const x = Math.round(w*((u+1+drift*.04)%1));
      const y = Math.round(h*v);
      stars.fillStyle(i%3 ? 0xb9e6ff : 0xffdfb1, a*opacity).fillRect(x,y,2,2);
      if (i%9 === 0) {
        stars.fillStyle(0xccedff,.42*opacity).fillRect(x-2,y,6,1).fillRect(x,y-2,1,6);
      }
    });

    const sunX = w * (.23 + drift*.06);
    const sunY = h * (.28 + .05*scenery);
    const r = Math.max(5, unit*(.014 + .019*airFraction));
    halo.setPosition(sunX,sunY).setDisplaySize(r*16,r*16).setAlpha(.55+.42*airFraction);
    detail.clear();
    detail.fillStyle(0xfff6d7,.98).fillCircle(sunX,sunY,r);
    detail.fillStyle(0xffe4b4,.34).fillRect(sunX-2*r,sunY,4*r,1);
    if (moon || reduced || alt > 12500) return;
    // Thin strata move past at different depths, always behind the vehicle.
    for (let i=0;i<18;i++) {
      const offset = alt - (900 + 590*i);
      const y = h*(.48 + offset/3100);
      if (y < 0 || y > h) continue;
      const x = w*((i*.38197+.13)%1) + drift*unit;
      const width = unit*(.12+.05*(i%5));
      const k = Math.sin(Math.PI*y/h)*airFraction*(1-scenery);
      detail.fillStyle(0xe1f4f6,k*.23).fillRect(x-width/2,y,width,3+i%4);
      detail.fillStyle(0xf7f5ec,k*.35).fillRect(x-width*.32,y-3,width*.6,3);
      detail.fillStyle(0xd5eefa,k*.19).fillRect(x-width*.57,y+8,width*.45,2);
    }
  }
  return { dusk, paint };
}
