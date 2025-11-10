// Parameters for the sine hill (we'll draw the path procedurally and compute points from sine function)
const svg = document.getElementById('scene');
const hill = document.getElementById('hill');
const ball = document.getElementById('ball');
const ballGroup = document.getElementById('ballGroup');
const raysGroup = document.getElementById('rays');
const logoOutline = document.querySelector('.logo-outline');
const logoFilled = document.querySelector('.logo-filled');

// Map x from domain to svg coordinates
const viewW = 900, viewH = 360;
const padding = 60;

// New sine domain from -PI/4 to 3PI/4 so peak at PI/4 is centered
const x0 = -Math.PI/4;
const x1 = 3*Math.PI/4;
const domainW = x1 - x0; // π

// amplitude and vertical shift
const amp = 70; // controls height of the wave
const midY = 160; // vertical center for the wave

// create discrete SVG path that follows sin(2x) for a narrower hill
function buildSinePath(){
  const steps = 320;
  const squeeze = 0.5; // <1 compresses sides toward center
  const centerX = viewW/2;
  let d = '';
  for(let i=0;i<=steps;i++){
    const t = i/steps;
    const xv = x0 + t*domainW; // domain x
    let sx = padding + t*(viewW - padding*2);
    // squeeze horizontally toward center
    sx = centerX + (sx - centerX) * squeeze;
    // use sin(2*x) to make the wave narrower (higher frequency)
    const sy = midY - Math.sin(2 * xv)*amp;
    if(i===0) d += `M${sx} ${sy}`;
    else d += ` L${sx} ${sy}`;
  }
  hill.setAttribute('d', d);
}

buildSinePath();

// Path length helper
const pathLength = hill.getTotalLength();

function fractionToX(fraction){
  // fraction 0..1 maps to domain x
  return x0 + fraction*domainW;
}

function pointAtFraction(fraction){
  const clamped = Math.max(0, Math.min(1, fraction));
  const length = clamped * pathLength;
  const p = hill.getPointAtLength(length);
  // tangent
  const delta = 0.5;
  const p2 = hill.getPointAtLength(Math.min(pathLength, length + delta));
  const angle = Math.atan2(p2.y - p.y, p2.x - p.x) * 180 / Math.PI;
  return {x: p.x, y: p.y, angle};
}

// vertical offset increased to 30px (user requested 20-40px)
const gapPx = 30;

function setBall(x,y,angle, scale=1){
  ballGroup.setAttribute('transform', `translate(${x},${y}) rotate(${angle}) scale(${scale})`);
}

// animate ball from left (fraction 0) to peak at x = π/4 (which corresponds to fraction)
function xToFraction(xVal){
  // xVal in domain maps to fraction between 0..1
  return (xVal - x0)/(domainW);
}

const targetX = Math.PI/4; // peak of the chosen domain
const targetFraction = xToFraction(targetX);

// easing
function easeOutQuad(t){return 1 - (1 - t) * (1 - t)}
function easeInOutCubic(t){return t<0.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2}

async function run(){
  // initial off-left position
  const startP = pointAtFraction(0);
  setBall(startP.x - 60, startP.y - gapPx - 10, 0, 1);

  // Single smooth travel to the peak to avoid phase jumps
  const travelDuration = 2200; // ms
  await animateAlong(0, targetFraction, travelDuration, t=>easeInOutCubic(t));

  // ensure exact peak (vertical offset)
  const peak = pointAtFraction(targetFraction);
  const peakBx = peak.x;
  const peakBy = peak.y - gapPx;
  setBall(peakBx, peakBy, 0, 1);

  // enlarge while rotating exactly one full turn
  await enlargeAndRotateOneTurn(1, 1.28, 900);

  // create sun-like rays originating from the exact ball center and rotate them once
  createSunRaysFromBallCenter();
  await rotateRaysOnceFromBallCenter(900);

  // shrink and fade ball, fade rays, reveal logo
  await animateScale(1.28, 1, 400);
  ball.style.transition = 'opacity .6s'; ball.style.opacity = 0;
  raysGroup.style.transition = 'opacity .6s'; raysGroup.style.opacity = 0;
  setTimeout(()=>{logoOutline.classList.add('fade-in');logoFilled.classList.add('fade-in');},300);
}

function animateAlong(fStart, fEnd, duration, easing){
  return new Promise(resolve=>{
    const t0 = performance.now();
    const totalSpins = 2.0; // continuous spins during travel
    function frame(t){
      let p = (t - t0)/duration; if(p>1) p=1;
      const e = easing(p);
      const f = fStart + (fEnd - fStart)*e;
      const pos = pointAtFraction(f);
      // offset vertically by fixed gap (straight up)
      const bx = pos.x;
      const by = pos.y - gapPx;
      // continuous rotation based on overall fraction along the path
      const overallFraction = f; // since we start from 0 in typical use
      const rotation = overallFraction * totalSpins * 360;
      setBall(bx, by, rotation, 1);
      if(p<1) requestAnimationFrame(frame); else resolve();
    }
    requestAnimationFrame(frame);
  });
}

function enlargeAndRotateOneTurn(from, to, dur){
  return new Promise(resolve=>{
    const t0 = performance.now();
    function frame(t){
      let p = (t - t0)/dur; if(p>1) p=1;
      const s = from + (to - from)*easeInOutCubic(p);
      const rot = p*360; // exactly one turn
      // keep ball at peak vertically offset
      const peak = pointAtFraction(targetFraction);
      const bx = peak.x;
      const by = peak.y - gapPx;
      setBall(bx, by, rot, s);
      if(p<1) requestAnimationFrame(frame); else resolve();
    }
    requestAnimationFrame(frame);
  });
}

function animateScale(from,to,dur){
  return new Promise(resolve=>{
    const t0 = performance.now();
    function frame(t){
      let p = (t - t0)/dur; if(p>1) p=1;
      const s = from + (to - from)*easeInOutCubic(p);
      const peak = pointAtFraction(targetFraction);
      const bx = peak.x;
      const by = peak.y - gapPx;
      setBall(bx, by, 0, s);
      if(p<1) requestAnimationFrame(frame); else resolve();
    }
    requestAnimationFrame(frame);
  });
}

// Create sun rays originating exactly from the current ball center (vertical offset)
function createSunRaysFromBallCenter(count = 12){
  while(raysGroup.firstChild) raysGroup.removeChild(raysGroup.firstChild);
  // compute current ball center from peak geometry (ball rests at peak when this is called)
  const peak = pointAtFraction(targetFraction);
  const bx = peak.x;
  const by = peak.y - gapPx;

  // center circle exactly at ball center
  const center = document.createElementNS('http://www.w3.org/2000/svg','circle');
  center.setAttribute('cx', bx);
  center.setAttribute('cy', by);
  center.setAttribute('r', 10);
  center.style.opacity = 0;
  raysGroup.appendChild(center);
  setTimeout(()=>{center.style.opacity = 1;}, 50);

  for(let i=0;i<count;i++){
    const ang = (i/count)*Math.PI*2;
    const x1 = bx + Math.cos(ang)*12; // start slightly offset from center
    const y1 = by + Math.sin(ang)*12;
    const length = 80 + 20*Math.random();
    const x2 = bx + Math.cos(ang)*length;
    const y2 = by + Math.sin(ang)*length;
    const line = document.createElementNS('http://www.w3.org/2000/svg','line');
    line.setAttribute('x1', bx);
    line.setAttribute('y1', by);
    line.setAttribute('x2', bx);
    line.setAttribute('y2', by);
    line.style.opacity = 0;
    raysGroup.appendChild(line);
    setTimeout(()=>{
      line.animate([
        {x2:bx,y2:by,opacity:0},
        {x2:x2,y2:y2,opacity:1}
      ],{duration:400 + Math.random()*300,fill:'forwards',easing:'cubic-bezier(.2,.9,.2,1)'});
      line.style.opacity = 1;
    }, i*30);
  }
}

function rotateRaysOnceFromBallCenter(dur){
  return new Promise(resolve=>{
    raysGroup.style.opacity = 1;
    // center of rotation equals current ball center (vertical offset)
    const peak = pointAtFraction(targetFraction);
    const cx = peak.x;
    const cy = peak.y - gapPx;
    const start = performance.now();
    function frame(t){
      let p = (t - start)/dur; if(p>1) p=1;
      const rot = p*360;
      raysGroup.setAttribute('transform', `translate(${cx},${cy}) rotate(${rot}) translate(${-cx},${-cy})`);
      if(p<1) requestAnimationFrame(frame); else resolve();
    }
    requestAnimationFrame(frame);
  });
}

run();
