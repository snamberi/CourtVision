import { drawClassicBeard, drawClassicHair } from './arcadeHair';
import { coversCrown, drawArcadeEyewear, drawClassicHeadwear, PLAYER_INK } from './arcadeFace';
import { mix, type playerTraits } from './playerSprite';
import { pixelShape } from './pixelShapes';
import type { WardrobeRect as Rect } from './wardrobeFit';

type Traits = ReturnType<typeof playerTraits>;
const IVORY = '#fbeaca';

/** The eyes share a gaze; the far eye is narrower around the turning brow. */
function drawEyes(r: Rect, traits: Traits, lip: string, eyeColor?: number) {
  const focused = traits.eyeStyle === 'focused', relaxed = traits.eyeStyle === 'relaxed';
  const top = relaxed ? 30 : 29;
  const height = traits.eyeStyle === 'wide' ? 7 : relaxed ? 4 : 6;
  const iris = eyeColor == null ? PLAYER_INK : mix(PLAYER_INK, traits.eyeColor, .73);
  pixelShape(r, lip, [[42,26],[44,24],[49,24],[52,focused ? 28 : 26],[51,28],[47,26],[43,27]]);
  pixelShape(r, lip, [[58,26],[61,24],[65,24],[65,26],[62,26],[58,28]]);
  for (const [x, width] of [[43, 9], [58, 7]] as const) {
    const right = x + width;
    pixelShape(r, IVORY, [[x,top+2],[x+2,top],[right-1,top],[right,top+2],
      [right-1,top+height],[x+2,top+height],[x,top+height-2]]);
    r(x+1, top, width-2, 1, PLAYER_INK);
    r(right-4, top+1, 4, height-2, PLAYER_INK);
    if (!relaxed) r(right-4, top+height-1, 3, 1, lip);
    r(right-3, top+2, 2, Math.max(1,height-3), iris);
    if (!relaxed) r(right-3, top+1, 1, 1, '#fff5dc');
  }
}

export function drawPlayerHead(r: Rect, traits: Traits, age?: number, eyeColor?: number) {
  const { skin, hair, hairStyle, beardStyle, hatStyle } = traits;
  const shadow = mix(skin, '#442329', .39), light = mix(skin, '#ffe2af', .23);
  const lip = mix(skin, PLAYER_INK, .69), hairLight = mix(hair, '#77606b', .34);

  // One skull under every cut. The silhouette turns at the cheekbone, then tapers into the chin.
  pixelShape(r, skin, [[33,26],[35,19],[39,14],[45,11],[54,11],[60,13],[64,17],
    [66,23],[66,30],[65,33],[66,36],[64,40],[60,43],[56,45],[48,45],
    [42,43],[38,39],[36,36],[33,33]]);
  pixelShape(r, shadow, [[63,17],[66,23],[66,30],[65,33],[66,36],[64,40],
    [60,43],[56,45],[48,45],[43,43],[49,43],[55,43],[61,40],[63,37],[64,32],[64,24]]);
  pixelShape(r, skin, [[38,31],[36,29],[33,29],[31,31],[31,35],[33,38],[36,38],[39,36]]);
  r(33,32,3,1,shadow); r(35,33,1,2,shadow); r(32,31,2,1,light);

  const covered = coversCrown(hatStyle);
  const cut = covered && hairStyle !== 'bald' ? 'lowFade' : hairStyle;
  const fade = mix(hair, skin, .56);
  drawClassicHair(r, cut, hair, hairLight, fade);
  if (covered && cut !== hairStyle) {
    drawClassicHair((x,y,w,h,color) => {
      const top = Math.max(y,26);
      if (y+h>top) r(x,top,w,y+h-top,color);
    }, hairStyle,hair,hairLight,fade);
  }
  if (cut !== 'bald' && age != null && age >= 36) r(36,23,2,3,age >= 43 ? '#c6bec4' : '#a79caa');
  drawEyes(r, traits, lip, eyeColor);
  r(57,33,1,3,shadow); r(55,36,2,1,shadow);
  if (traits.expression === 'grin') {
    r(50,39,10,2,lip); r(51,39,8,1,IVORY); r(52,41,6,1,lip);
  } else if (traits.expression === 'smile') {
    r(50,39,2,1,lip); r(52,40,5,1,lip); r(57,39,2,1,lip);
  } else {
    r(51,40,7,1,lip); r(traits.expression === 'determined' ? 50 : 58,39,2,1,lip);
  }
  drawClassicBeard(r, beardStyle, hair, hairLight, mix(hair,skin,beardStyle==='stubbleLight' ? .5 : .32));
  if (traits.goggles) drawArcadeEyewear(r,'goggles');
  if (hatStyle) drawClassicHeadwear(r,hatStyle,traits.hatColor,hair);
}
