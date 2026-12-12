(() => {
  'use strict';
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);
  const WORLD = { w: 2400, h: 1800 };
  const BOT_COUNT = 100, FOOD_COUNT = 420, SEGMENT_GAP = 10;
  const COLORS = ['#ff657a','#ffbd59','#a78bfa','#55a8ff','#ff78c7','#f2f5fa','#9de36b','#ff895d','#54d7dc','#c7a5ff','#e6d75b','#f06c6c','#70a5ff','#8de0b3'];
  let viewW=900, viewH=600, dpr=1, camera={x:0,y:0}, mouse={x:450,y:300}, pointerActive=false;
  let snakes=[], foods=[], player=null, running=false, paused=false, gameOver=false, lastTime=0, boost=false, kills=0, level=1, toastTimer=0;
  const rand=(a,b)=>a+Math.random()*(b-a);
  const dist2=(a,b)=>{const x=a.x-b.x,y=a.y-b.y;return x*x+y*y};
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function resize(){
    const r=canvas.getBoundingClientRect(); dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.max(1,Math.round(r.width*dpr));canvas.height=Math.max(1,Math.round(r.height*dpr));
    viewW=r.width;viewH=r.height;ctx.setTransform(dpr,0,0,dpr,0,0);
    mouse.x=viewW/2;mouse.y=viewH/2;
  }
  function makeFood(x=rand(40,WORLD.w-40),y=rand(40,WORLD.h-40),value=1){
    return {x,y,r:rand(3,5),value,color:COLORS[Math.floor(Math.random()*COLORS.length)]};
  }
  function makeSnake(name,isPlayer=false,index=0){
    const x=isPlayer?WORLD.w/2:rand(100,WORLD.w-100), y=isPlayer?WORLD.h/2:rand(100,WORLD.h-100);
    const angle=rand(0,Math.PI*2), color=isPlayer?'#48f0bf':COLORS[index%COLORS.length];
    const count=isPlayer?8:Math.floor(rand(5,10));
    const body=[];
    for(let i=0;i<count;i++)body.push({x:x-Math.cos(angle)*i*SEGMENT_GAP,y:y-Math.sin(angle)*i*SEGMENT_GAP});
    return {name,isPlayer,x,y,angle,targetAngle:angle,speed:isPlayer?2.25:rand(1.45,2.05),baseSpeed:isPlayer?2.25:rand(1.45,2.05),body,color,alive:true,score:count,aiTimer:0,boosting:false};
  }
  function reset(){
    snakes=[];foods=[];kills=0;level=1;gameOver=false;paused=false;running=true;boost=false;
    player=makeSnake('SIZ',true);snakes.push(player);
    for(let i=0;i<BOT_COUNT;i++)snakes.push(makeSnake('BOT '+String(i+1).padStart(3,'0'),false,i));
    for(let i=0;i<FOOD_COUNT;i++)foods.push(makeFood());
    $('overlay').classList.remove('show');$('pauseBtn').textContent='Ⅱ';
    updateHud();lastTime=performance.now();
  }
  function angleDiff(a,b){let d=(b-a+Math.PI)%(Math.PI*2);if(d<0)d+=Math.PI*2;return d-Math.PI;}
  function nearestFood(s){
    let best=null,bd=Infinity;
    for(const f of foods){const d=dist2(s,f);if(d<bd){bd=d;best=f}}
    return best;
  }
  function botThink(s,dt){
    s.aiTimer-=dt;
    if(s.aiTimer>0)return;
    s.aiTimer=rand(150,360);
    const food=nearestFood(s);
    let target=food?Math.atan2(food.y-s.y,food.x-s.x):rand(0,Math.PI*2);
    // Nudge away from the arena boundaries.
    const margin=260;
    if(s.x<margin)target=0;if(s.x>WORLD.w-margin)target=Math.PI;
    if(s.y<margin)target=Math.PI/2;if(s.y>WORLD.h-margin)target=-Math.PI/2;
    // Avoid nearby snake bodies.
    let threat=null,td=150*150;
    for(const other of snakes){if(!other.alive||other===s)continue;for(let i=0;i<other.body.length;i+=3){const d=dist2(s,other.body[i]);if(d<td){td=d;threat=other.body[i]}}}
    if(threat && td<115*115){const away=Math.atan2(s.y-threat.y,s.x-threat.x);target=away*.78+target*.22;}
    s.targetAngle=target;
  }
  function updateSnake(s,dt){
    if(!s.alive)return;
    if(!s.isPlayer)botThink(s,dt);
    const turn= s.isPlayer ? 0.105 : 0.075;
    s.angle+=clamp(angleDiff(s.angle,s.targetAngle),-turn*dt/16.67,turn*dt/16.67);
    const boosting=s.isPlayer?boost:(s.score>8&&Math.random()<.004);
    s.boosting=boosting;
    s.speed=s.baseSpeed*(boosting?1.45:1);
    if(boosting && s.body.length>5 && Math.random()<.08){
      s.body.pop();s.score=Math.max(5,s.score-1);
    }
    const step=s.speed*dt/16.67;
    s.x=clamp(s.x+Math.cos(s.angle)*step,12,WORLD.w-12);
    s.y=clamp(s.y+Math.sin(s.angle)*step,12,WORLD.h-12);
    s.body.unshift({x:s.x,y:s.y});
    const desired=Math.max(5,s.score);
    while(s.body.length>desired)s.body.pop();
  }
  function die(s,killer){
    if(!s.alive)return;
    s.alive=false;
    for(let i=0;i<s.body.length;i+=2)foods.push({x:s.body[i].x,y:s.body[i].y,r:5,value:1,color:s.color});
    if(s.isPlayer){
      gameOver=true;running=false;
      showOverlay('O‘YIN TUGADI',`Siz ${kills} ta botni yengdingiz. Darajangiz: ${level}. Yana bir bor urinib ko‘ring!`,'QAYTA BOSHLASH');
    }else if(killer===player){
      kills++;level=1+Math.floor(kills/3);
      player.score+=3;showToast(`BOT YO‘Q QILINDI!  DARAJA ${level}`);
    }
  }
  function collisions(){
    // Food pickup
    for(const s of snakes){if(!s.alive)continue;for(let i=foods.length-1;i>=0;i--){const f=foods[i];const rr=11+f.r;if(dist2(s,f)<rr*rr){s.score+=f.value;foods.splice(i,1);}}}
    // Walls
    for(const s of snakes){if(s.alive&&(s.x<15||s.x>WORLD.w-15||s.y<15||s.y>WORLD.h-15))die(s,null);}
    // Heads and body collisions. A small head-to-head clash removes the shorter snake.
    const alive=snakes.filter(s=>s.alive);
    for(let a=0;a<alive.length;a++){
      const s=alive[a];if(!s.alive)continue;
      for(let b=a+1;b<alive.length;b++){
        const o=alive[b];if(!o.alive)continue;
        if(dist2(s,o)<100){if(s.score>=o.score)die(o,s);else die(s,o);}
      }
    }
    for(const s of alive){if(!s.alive)continue;
      for(const o of alive){if(!o.alive)continue;
        for(let i=7;i<o.body.length;i+=3){if(s===o&&i<10)continue;const p=o.body[i];if(dist2(s,p)<48){die(s,o);break;}}
        if(!s.alive)break;
      }
    }
    while(foods.length<FOOD_COUNT)foods.push(makeFood());
  }
  function updateHud(){
    $('level').textContent=level;$('length').textContent=player?player.score:8;$('kills').textContent=kills;
    $('bots').textContent=Math.max(0,snakes.filter(s=>!s.isPlayer&&s.alive).length);
    const top=snakes.filter(s=>s.alive).sort((a,b)=>b.score-a.score).slice(0,5);
    $('leaderboard').innerHTML=top.map((s,i)=>`<li class="${s.isPlayer?'me':''}"><span>${i+1}.</span>${s.isPlayer?'SIZ':s.name}<strong>${s.score}</strong></li>`).join('');
  }
  function showOverlay(title,desc,button){$('modalTitle').textContent=title;$('modalText').textContent=desc;$('startBtn').innerHTML=button+' <span>→</span>';$('overlay').classList.add('show');}
  function showToast(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),1500);}
  function drawGrid(){
    ctx.fillStyle='#0d1b27';ctx.fillRect(0,0,viewW,viewH);
    const grid=60,ox=-camera.x%grid,oy=-camera.y%grid;
    ctx.strokeStyle='#1b3040';ctx.lineWidth=1;ctx.beginPath();
    for(let x=ox;x<viewW;x+=grid){ctx.moveTo(x,0);ctx.lineTo(x,viewH)}
    for(let y=oy;y<viewH;y+=grid){ctx.moveTo(0,y);ctx.lineTo(viewW,y)}ctx.stroke();
    ctx.strokeStyle='#48f0bf55';ctx.lineWidth=5;ctx.strokeRect(-camera.x,-camera.y,WORLD.w,WORLD.h);
  }
  function drawFood(f){
    const x=f.x-camera.x,y=f.y-camera.y;if(x<-15||x>viewW+15||y<-15||y>viewH+15)return;
    ctx.globalAlpha=.2;ctx.fillStyle=f.color;ctx.beginPath();ctx.arc(x,y,f.r*2.4,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
    ctx.fillStyle=f.color;ctx.beginPath();ctx.arc(x,y,f.r,0,Math.PI*2);ctx.fill();
  }
  function drawSnake(s){
    if(!s.alive)return;
    const visible=s.body;
    for(let i=visible.length-1;i>=0;i--){
      const p=visible[i],x=p.x-camera.x,y=p.y-camera.y,r=i===0?9:Math.max(4,8-i*.002);
      if(x<-20||x>viewW+20||y<-20||y>viewH+20)continue;
      ctx.fillStyle=s.color;ctx.globalAlpha=i===0?1:.94;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
      if(i===0){
        ctx.globalAlpha=1;ctx.fillStyle='#07131b';
        const ex=x+Math.cos(s.angle+Math.PI/2)*3,ey=y+Math.sin(s.angle+Math.PI/2)*3;
        ctx.beginPath();ctx.arc(x+Math.cos(s.angle)*4+Math.cos(s.angle+Math.PI/2)*3,y+Math.sin(s.angle)*4+Math.sin(s.angle+Math.PI/2)*3,2,0,Math.PI*2);ctx.arc(x+Math.cos(s.angle)*4-Math.cos(s.angle+Math.PI/2)*3,y+Math.sin(s.angle)*4-Math.sin(s.angle+Math.PI/2)*3,2,0,Math.PI*2);ctx.fill();
        if(s.isPlayer){ctx.strokeStyle='#dffff5';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,11,0,Math.PI*2);ctx.stroke();}
      }
    }
    ctx.globalAlpha=1;
    if(s.isPlayer){ctx.font='bold 10px Inter';ctx.textAlign='center';ctx.fillStyle='#dffff5';ctx.fillText('SIZ',s.x-camera.x,s.y-camera.y-17);}
  }
  function render(){
    if(!player)return;
    camera.x=clamp(player.x-viewW/2,0,WORLD.w-viewW);camera.y=clamp(player.y-viewH/2,0,WORLD.h-viewH);
    drawGrid();for(const f of foods)drawFood(f);
    for(const s of snakes)drawSnake(s);
  }
  function tick(now){
    const dt=Math.min(34,now-lastTime||16.67);lastTime=now;
    if(running&&!paused){for(const s of snakes)updateSnake(s,dt);collisions();updateHud();}
    render();requestAnimationFrame(tick);
  }
  function setTarget(clientX,clientY){
    const r=canvas.getBoundingClientRect();mouse.x=clientX-r.left;mouse.y=clientY-r.top;pointerActive=true;
    if(player&&running){const dx=mouse.x-viewW/2,dy=mouse.y-viewH/2;if(Math.hypot(dx,dy)>8)player.targetAngle=Math.atan2(dy,dx);}
  }
  canvas.addEventListener('pointermove',e=>setTarget(e.clientX,e.clientY));
  canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture?.(e.pointerId);setTarget(e.clientX,e.clientY);});
  window.addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();boost=true;}if(e.key==='Escape')togglePause();});
  window.addEventListener('keyup',e=>{if(e.code==='Space')boost=false;});
  const boostBtn=$('boostBtn');
  ['pointerdown'].forEach(ev=>boostBtn.addEventListener(ev,e=>{e.preventDefault();boost=true;boostBtn.setPointerCapture?.(e.pointerId)}));
  ['pointerup','pointercancel','lostpointercapture'].forEach(ev=>boostBtn.addEventListener(ev,()=>boost=false));
  function togglePause(){
    if(!running||gameOver)return;
    paused=!paused;$('pauseBtn').textContent=paused?'▶':'Ⅱ';
    if(paused)showOverlay('PAUZA','O‘yinni davom ettirish uchun tugmani bosing.','DAVOM ETISH');
    else $('overlay').classList.remove('show');
  }
  $('pauseBtn').addEventListener('click',togglePause);
  $('startBtn').addEventListener('click',()=>{
    if(paused&&!gameOver){paused=false;$('overlay').classList.remove('show');$('pauseBtn').textContent='Ⅱ';return;}
    reset();
  });
  window.addEventListener('resize',resize);
  resize();reset();showOverlay('ILON','100 ta botga qarshi kurashing! Sichqonchani harakatlantirib iloningizni boshqaring. Ozuqa yeng, kattalashing va raqiblarni yo‘q qiling.','O‘YINNI BOSHLASH');
  requestAnimationFrame(tick);
})();