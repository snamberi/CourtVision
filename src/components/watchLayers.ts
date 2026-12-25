import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { athleteBitmap } from '../visuals/courtBitmap';
import { rigPoint } from '../visuals/actionSprites';
import { PLAYER_CENTER_X, PLAYER_FEET_Y } from '../visuals/pixelPlayer';
import { ballHeight } from '../visuals/courtPresentation';
import { snapPixel } from '../visuals/watchCamera';
import type { CourtBall } from '../simulation/courtMotion';
import { athleteArt, balls, ballArt, footShadow, type AthleteProps } from './watchArt';

type Pen = CanvasRenderingContext2D;
const ballFrames: HTMLCanvasElement[] = [];

// Bake the same original seam drawings used in SVG exports once per spin angle.
function ballFrame(index:number) {
  if (ballFrames[index]) return ballFrames[index];
  const image=document.createElement('canvas');
  image.width=image.height=22;
  const pen=image.getContext('2d')!;
  for (const {fill,d} of balls[index]) {
    pen.fillStyle=fill;
    pen.fill(new Path2D(d));
  }
  return ballFrames[index]=image;
}

function oval(ctx:Pen,x:number,y:number,rx:number,ry:number,color:string,alpha:number,line=0) {
  ctx.beginPath();
  ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
  ctx.globalAlpha=alpha;
  if (line) {
    ctx.strokeStyle=color;
    ctx.lineWidth=line;
    ctx.stroke();
  } else {
    ctx.fillStyle=color;
    ctx.fill();
  }
  ctx.globalAlpha=1;
}

type Player = AthleteProps & {ring:string};
function shadow(ctx:Pen,{actor,visual,ring}:Player, active:boolean) {
  const {pose,lift,offsetX,scale,scaleX,facing}=visual;
  const {radius,height,shade}=footShadow(visual);
  const x=actor.x+offsetX, y=actor.y;
  oval(ctx,x,y,radius,height,'#351b1a',shade);
  if(lift<3 && !pose.air) {
    for(const side of [-1,1]) {
      const foot=side===-1 ? pose.lF : pose.rF;
      if(pose.plant===undefined ? foot[1]<48 : pose.plant!==side)continue;
      const [px,py]=rigPoint(foot);
      oval(ctx,x+(px-PLAYER_CENTER_X)*scaleX*facing,y+1+(py-PLAYER_FEET_Y)*scale,4,1.4,'#24121a',.42);
    }
  }
  if(active) {
    oval(ctx,x,y,15,6,'#271416',.36,2.6);
    oval(ctx,x,y,15,6,'#fff9d8',1,1.65);
    ctx.fillStyle=ring;
    ctx.fillRect(x-3,y+5,6,2);
  }
}

function paintPlayer(ctx:Pen,player:Player,unit:number) {
  const {actor,hot}=player;
  const art=athleteArt(player);
  const {frameId,pose,look,facing,view,v2,contact,scale,scaleX,originX,originY,top}=art;
  const image=athleteBitmap(frameId,pose,look,facing,view,v2,contact);
  const x=snapPixel(actor.x+art.offsetX,unit),y=snapPixel(actor.y-art.lift,unit);
  ctx.drawImage(image,x-originX*scaleX,y-originY*scale,image.width*scaleX,image.height*scale);
  if(hot) {
    ctx.save();
    ctx.translate(x-4,y+top-9);
    ctx.fillStyle='#ab3013';
    ctx.fill(new Path2D('M3 0H5V2H7V4H8V8H6V9H2V8H0V4H2V5H3Z'));
    ctx.fillStyle='#ffbd39';
    ctx.fill(new Path2D('M4 3H5V5H6V8H2V6H4Z'));
    ctx.restore();
  }
}

interface PaintFrame {
  active:boolean;
  onFailure:()=>void;
  viewport:RefObject<string>;
  pixels:number;
  unit:number;
  compact:boolean;
  players:Player[];
  carrier?:string;
  ball?:CourtBall;
  ballDepth:number;
  rimDepth:number;
}

// Paint in the same depth order as the vector export. A single flush per
// layer keeps the ball behind the near lip during a make, even while seeking.
function paint(back:Pen,front:Pen,frame:PaintFrame) {
  const {players,ball,carrier,unit,rimDepth,ballDepth,compact}=frame;
  if(ball) {
    const height=Math.min(1,ballHeight(ball.z)/74);
    oval(back,ball.x,ball.y,5.6-2*height,1.8,'#321815',.38-height*.24);
  }
  for(const a of players)shadow(back,a,a.actor.id===carrier);
  const drawBall=()=>{
    if(!ball)return;
    const {x,y,scale,frame}=ballArt(ball,unit,compact);
    const ctx=ballDepth<rimDepth ? back : front;
    ctx.drawImage(ballFrame(frame),x-11*scale,y-11*scale,22*scale,22*scale);
  };
  let pending=!!ball;
  for(const a of players) {
    if(pending && ballDepth<a.actor.y){drawBall();pending=false;}
    paintPlayer(a.actor.y<=rimDepth?back:front,a,unit);
  }
  if(pending) drawBall();
}

function surface(canvas:HTMLCanvasElement,view:number[],pixels:number) {
  // Bound the two transparent buffers even on a 4K display or a 3x phone.
  const [x,y,w,h]=view;
  const width=Math.max(1,Math.min(1920,Math.round(pixels||w)));
  const height=Math.round(width*h/w);
  if(canvas.width!==width || canvas.height!==height) {
    canvas.width=width;
    canvas.height=height;
  }
  const ctx=canvas.getContext('2d')!;
  ctx.resetTransform();
  ctx.clearRect(0,0,width,height);
  ctx.imageSmoothingEnabled=false;
  ctx.setTransform(width/w,0,0,height/h,-x*width/w,-y*height/h);
  return ctx;
}

export function useLiveCourt(enabled:boolean) {
  const [failed,setFailed]=useState(false);
  return {active:enabled && !failed && typeof CanvasRenderingContext2D!=='undefined' && typeof Path2D!=='undefined',
    onFailure:()=>setFailed(true)};
}

export function useWatchLayers(frame:PaintFrame) {
  const back=useRef<HTMLCanvasElement>(null), front=useRef<HTMLCanvasElement>(null);
  const hoops=useRef<SVGSVGElement>(null), titles=useRef<SVGSVGElement>(null), refs=useRef<SVGSVGElement>(null);
  const {active}=frame;
  useLayoutEffect(()=>{
    if(!active || !back.current || !front.current)return;
    const camera=frame.viewport.current;
    for (const layer of [refs.current,hoops.current,titles.current]) {
      if(layer && layer.getAttribute('viewBox')!==camera) layer.setAttribute('viewBox',camera);
    }
    const view=camera.split(' ').map(Number);
    try {
      const far=surface(back.current,view,frame.pixels);
      const near=surface(front.current,view,frame.pixels);
      paint(far,near,frame);
    } catch {
      // Sandbox policies, disabled canvas or an exhausted context budget can
      // prevent pixel uploads. Restore the complete vector player layer.
      frame.onFailure();
    }
  });
  return {back,front,hoops,titles,refs};
}
