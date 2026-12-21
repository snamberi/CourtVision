// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { WatchCourt } from '../components/WatchCourt';
import { buildDemoTeam } from '../simulation/presets/samplePlayers';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';
import { simulateGame } from '../simulation/engine/game';
import { courtFrame } from '../simulation/courtMotion';

const home=buildDemoTeam('H','Home'),away=buildDemoTeam('A','Away');
const game=simulateGame({home,away,settings:{...DEFAULT_GAME_SETTINGS,injuriesEnabled:false,seed:44}});
const rosters=[...home.seasons,...away.seasons];
const entry=game.possessionLog.find(e=>e.result==='MAKE')!;
const play=courtFrame(entry,.5,'H','A',4);
const props={home:{teamId:'H',name:'Home'},away:{teamId:'A',name:'Away'},rosters,frame:play};

afterEach(()=>{
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function canvasSupport() {
  vi.stubGlobal('CanvasRenderingContext2D',class {});
  vi.stubGlobal('Path2D',class {});
  const draw=vi.fn();
  const empty=()=>{};
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(function(this:HTMLCanvasElement) {
    return {canvas:this,createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),
      drawImage:(img:HTMLCanvasElement)=>draw(this,img.width),
      putImageData:empty,resetTransform:empty,clearRect:empty,setTransform:empty,beginPath:empty,
      fillRect:empty,ellipse:empty,fill:empty,stroke:empty} as unknown as CanvasRenderingContext2D;
  });
  return draw;
}

describe('live court renderer',()=>{
  it('keeps all ten players on screen and changes ball layers at the rim',()=>{
    const draw=canvasSupport();
    const {container,rerender}=render(<WatchCourt {...props} fast/>);
    const layers=container.querySelectorAll('canvas');
    expect(layers).toHaveLength(2);
    expect(draw.mock.calls.filter(([,width])=>width!==22)).toHaveLength(10);
    expect(draw.mock.calls.filter(([,width])=>width===22)).toHaveLength(1);
    const {hoop}=play;
    const above={...play,net:0,carrier:undefined,ball:{...play.ball,...hoop,z:37}};
    draw.mockClear();
    rerender(<WatchCourt {...props} fast frame={above}/>);
    expect(draw).toHaveBeenCalledWith(layers[1],22);
    draw.mockClear();
    rerender(<WatchCourt {...props} fast sprites="v2" frame={{...above,net:.85}} zoom={1.5}/>);
    expect(draw).toHaveBeenCalledWith(layers[0],22);
    const views=Array.from(container.querySelectorAll('.watch-layers > svg:not(.watch-court)'),el=>el.getAttribute('viewBox'));
    expect(new Set(views).size).toBe(1);
    expect(views[0]?.split(' ')[2]).toBe('656');
    // A recording must contain the players in its serialized SVG.
    rerender(<WatchCourt {...props}/>);
    expect(container.querySelectorAll('canvas')).toHaveLength(0);
    expect(container.querySelectorAll('svg.watch-court .court-player')).toHaveLength(10);
    expect(container.querySelector('svg.watch-court [data-testid=court-ball]')).toBeTruthy();
  });
  it('keeps a complete vector fallback when the browser denies drawing',()=>{
    canvasSupport();
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    const {container}=render(<WatchCourt {...props} fast/>);
    expect(container.querySelectorAll('canvas')).toHaveLength(0);
    expect(container.querySelectorAll('.court-player')).toHaveLength(10);
    expect(container.querySelector('[data-testid=court-ball]')).toBeTruthy();
  });
});
