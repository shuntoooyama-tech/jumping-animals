import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js';

const root = document.querySelector('#game');
const socket = io();
const scene = new THREE.Scene();
scene.background = new THREE.Color('#b7dced');
scene.fog = new THREE.Fog('#b7dced', 24, 75);
const camera = new THREE.PerspectiveCamera(57, innerWidth / innerHeight, 0.1, 120);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
root.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight('#f1fbff', '#637d8e', 2.1));
const sun = new THREE.DirectionalLight('#fff2d2', 3.1);
sun.position.set(-8, 17, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -35; sun.shadow.camera.right = 35; sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30; scene.add(sun);

const mat = (color, roughness = .8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const mats = {
  island: mat('#e8b56f'), islandSide: mat('#b87853'), grass: mat('#6ba98b'), stone: mat('#e7f0e8'),
  accent: mat('#55d6be', .35, { emissive: '#1c715f', emissiveIntensity: .27 }),
  switch: mat('#ffcc68', .35, { emissive: '#c77913', emissiveIntensity: .5 }),
  bridge: mat('#73dbc8', .45, { transparent: true, opacity: .78, emissive: '#2b9a86', emissiveIntensity: .35 }),
  wind: mat('#b0edff', .35, { transparent: true, opacity: .24, emissive: '#68d8ff', emissiveIntensity: .35 }),
  cloud: mat('#fffaf0', 1)
};
function box(name, x, y, z, w, h, d, material, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.name = name; mesh.position.set(x, y, z); mesh.castShadow = options.castShadow ?? true; mesh.receiveShadow = true; scene.add(mesh); return mesh;
}
const platforms = [];
function platform(name, x, z, w, d, top = 0, material = mats.island) {
  const p = box(name, x, top - .42, z, w, .84, d, material); p.userData.top = top; p.userData.width = w; p.userData.depth = d; platforms.push(p); return p;
}

// The route: the start island, a raised rest island, the wind valley and the goal island.
platform('start island', 0, 5, 15, 13, 0);
platform('high island', 10, -3.5, 4.6, 4.6, 2.4);
platform('far island', 21.7, -5, 8, 12, 0);
platform('goal island', 32.5, -6, 8, 8, 0);
for (const [x, z, w, d, top] of [[0,5,15,13,0],[10,-3.5,4.6,4.6,2.4],[21.7,-5,8,12,0],[32.5,-6,8,8,0]]) {
  box('grass top', x, top + .025, z, w - .3, .08, d - .3, mats.grass, { castShadow:false });
  for (let i=0;i<4;i++) box('island rock layer', x, top - .4 - i*.11, z, w - .15, .045, d - .15, i%2 ? mats.islandSide : mats.island, {castShadow:false});
}

// Two-player pressure plate on the start island.
const weightBase = box('weight switch base', -4.5, .13, 5, 2.1, .26, 2.1, mats.stone);
const weightTop = new THREE.Mesh(new THREE.CylinderGeometry(.72,.72,.13,32), mats.switch); weightTop.position.set(-4.5,.33,5); scene.add(weightTop);
const weightRing = new THREE.Mesh(new THREE.TorusGeometry(.96,.06,8,40), mats.switch); weightRing.rotation.x=Math.PI/2; weightRing.position.set(-4.5,.42,5); scene.add(weightRing);
// The three stepping stones exist physically only while their shared timer is active.
const timedPads = [
  platform('timed stepping stone', 7.1, -.35, 1.5, 1.5, .35, mats.accent),
  platform('timed stepping stone', 8.25, -1.9, 1.5, 1.5, 1.05, mats.accent),
  platform('timed stepping stone', 9.35, -3.15, 1.5, 1.5, 1.75, mats.accent)
];
timedPads.forEach(p=>{p.visible=false;p.userData.timed=true});

// A lever moves this platform across part of the valley.
const leverBase = box('lever base', 9.2, 2.57, -2.8, .62, .25, .62, mats.stone);
const leverArm = new THREE.Mesh(new THREE.BoxGeometry(.11,.78,.11), mats.switch); leverArm.position.set(9.2,3.02,-2.8); leverArm.rotation.z=-.35; scene.add(leverArm);
const movingPlatform = platform('moving platform', 13.15, -4.1, 2.6, 1.8, 1.2, mats.accent);
movingPlatform.userData.moving = true;

// Tall translucent wind ribbons make the crosswind visible.
const windRibbons=[];
for(let i=0;i<6;i++){
  const ribbon=new THREE.Mesh(new THREE.TorusGeometry(1.25,.045,8,28),mats.wind);
  ribbon.rotation.y=Math.PI/2; ribbon.position.set(12.5+i*.85,1.3+(i%2)*.7,-4.2+(i%3)*.38); ribbon.scale.set(1,.62,1); scene.add(ribbon); windRibbons.push(ribbon);
}
// The synchronized player bridge and the far switch bridge are separate.
const energyBridge=[];
for(let i=0;i<8;i++){const p=box('light bridge piece',11.25+i*1.08,.05,-4.15,.88,.18,1.5,mats.bridge);p.visible=false;energyBridge.push(p)}
const finalBridge=[];
for(let i=0;i<6;i++){const p=box('goal bridge piece',25.3+i*1.12,.05,-6,1,.18,1.7,mats.bridge);p.visible=false;finalBridge.push(p)}
const finalSwitchBase=box('final switch base',21.3,.12,-6.2,1.6,.24,1.6,mats.stone);
const finalSwitch=new THREE.Mesh(new THREE.CylinderGeometry(.52,.52,.12,32),mats.switch); finalSwitch.position.set(21.3,.32,-6.2); scene.add(finalSwitch);
const finalRing=new THREE.Mesh(new THREE.TorusGeometry(.72,.055,8,40),mats.switch); finalRing.rotation.x=Math.PI/2; finalRing.position.set(21.3,.4,-6.2); scene.add(finalRing);
const goalMarker=new THREE.Mesh(new THREE.TorusGeometry(1.15,.1,10,44),mats.accent);goalMarker.rotation.x=Math.PI/2;goalMarker.position.set(32.5,.2,-6);scene.add(goalMarker);
const goalBeam=new THREE.Mesh(new THREE.CylinderGeometry(.4,.75,3.4,24,1,true),new THREE.MeshBasicMaterial({color:'#8ffff0',transparent:true,opacity:.16,side:THREE.DoubleSide}));goalBeam.position.set(32.5,1.7,-6);scene.add(goalBeam);

for(let i=0;i<10;i++){
  const x=((i*17)%39)-18,z=-17-(i%4)*8,y=4+(i%3)*2,c=new THREE.Group();
  for(let j=0;j<3;j++){const puff=new THREE.Mesh(new THREE.SphereGeometry(1.25-j*.12,16,12),mats.cloud);puff.position.set(j*.8,Math.sin(j)*.18,0);puff.scale.set(1.5,.64,.8);c.add(puff)}
  c.position.set(x,y,z);scene.add(c);
}
for(let i=0;i<13;i++){const rock=box('floating rock',-15+(i*13)%34,-4-(i%3),-18-(i%5)*8,1+(i%2),.8,1,mats.islandSide);rock.rotation.set(.15*i,.35*i,.08*i)}

const bodyGeo=new THREE.CapsuleGeometry(.36,.58,5,10);
const players=new Map(); let myId=null; let bridgeActive=false; let finalBridgeActive=false;
let cameraMode=2;
const cameraNames=['一人称','正面視点','三人称'];
let cameraYaw=0,cameraYawTarget=0,cameraPitch=.24,cameraPitchTarget=.24,ignoreNextMouseMove=false;
let currentStage=1, timedPadsUntil=0, movingPlatformActive=false, movingPlatformX=13.15, stageLocked=false;
function makePlayer(data,local=false){
  if(players.has(data.id))return players.get(data.id);
  const color=new THREE.Color(data.color||'#ff7795');
  const body=new THREE.Mesh(bodyGeo,mat(color,.5,{emissive:color,emissiveIntensity:.06}));body.castShadow=true;
  const head=new THREE.Mesh(new THREE.SphereGeometry(.24,16,12),mat('#ffe0c2'));head.position.y=.61;body.add(head);
  const eyeWhite=mat('#ffffff',.35),eyeDark=mat('#26313a',.3);
  for(const side of [-1,1]){const white=new THREE.Mesh(new THREE.SphereGeometry(.065,12,10),eyeWhite);white.position.set(side*.095,.67,.205);head.add(white);const pupil=new THREE.Mesh(new THREE.SphereGeometry(.033,10,8),eyeDark);pupil.position.set(side*.095,.67,.257);head.add(pupil)}
  const nose=new THREE.Mesh(new THREE.SphereGeometry(.052,10,8),mat('#f2b89c'));nose.position.set(0,.57,.235);head.add(nose);
  const scarf=new THREE.Mesh(new THREE.TorusGeometry(.31,.07,8,18),mat(color,.45));scarf.position.y=.2;scarf.rotation.x=Math.PI/2;body.add(scarf);
  const marker=new THREE.Mesh(new THREE.ConeGeometry(.12,.26,3),mat('#ffffff'));marker.position.set(0,1.22,0);marker.rotation.x=Math.PI/2;body.add(marker);
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(.49,24),new THREE.MeshBasicMaterial({color:'#293b44',transparent:true,opacity:.22}));shadow.rotation.x=-Math.PI/2;shadow.position.y=-.85;body.add(shadow);
  const p={id:data.id,name:data.name||'プレイヤー',color:data.color||'#55d6be',mesh:body,target:new THREE.Vector3(data.x??0,data.y??.9,data.z??5),yaw:data.yaw||0,frozen:Boolean(data.frozen),grounded:data.grounded!==false,local};
  body.position.copy(p.target);scene.add(body);players.set(p.id,p);return p;
}
const state={pos:new THREE.Vector3(0,.9,5),vel:new THREE.Vector3(),yaw:Math.PI,onGround:true,onMovingPlatform:false,frozen:false,fallen:false,started:false};
const keys=new Set(); let eDown=false,gDown=false;
window.addEventListener('keydown',e=>{
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
  keys.add(e.code);
  if(e.code==='KeyF'&&state.started&&!e.repeat)freezePlayer();
  if(e.code==='KeyR'&&state.started&&!e.repeat)respawn();
  if(e.code==='KeyE'&&state.started&&!e.repeat)pullLever();
  if(e.code==='KeyG'&&state.started&&!e.repeat)requestRescue();
  if(e.code==='KeyQ'&&state.started&&!e.repeat)cycleCamera();
});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>keys.clear());
function showToast(message){const el=document.querySelector('#toast');el.textContent=message;el.classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>el.classList.remove('show'),2300)}
function freezePlayer(){
  if(state.fallen)return;
  if(state.frozen){state.frozen=false;showToast('空中足場を解除したよ');return}
  if(state.onGround){showToast('ジャンプ中にFで足場になれるよ');return}
  state.frozen=true;state.vel.set(0,0,0);showToast('空中で停止！ 仲間の足場になったよ');
}
function respawn(){state.pos.set(0,.9,5);state.vel.set(0,0,0);state.yaw=Math.PI;state.onGround=true;state.frozen=false;state.onMovingPlatform=false;state.fallen=false;showToast('スタート地点に戻ったよ')}
function pullLever(){
  if(Math.hypot(state.pos.x-9.2,state.pos.z+2.8)>2.5||state.pos.y>4.3){showToast('レバーの近くでEを押してね');return}
  socket.emit('lever-pulled');
}
function requestRescue(){
  const target=[...players.values()].find(p=>!p.local&&p.target.y<-3.5);
  if(!target){showToast('助けを待つ仲間はいないよ');return}
  socket.emit('rescue-request',target.id);showToast(`${target.name} に救助ロープを投げたよ`);
}
function cycleCamera(){
  cameraMode=(cameraMode+1)%3;
  if(cameraMode<2)state.yaw=Math.PI-cameraYawTarget;
  document.querySelector('#camera-label').textContent=cameraNames[cameraMode];
  showToast(`視点を${cameraNames[cameraMode]}に切り替えたよ`);
}
renderer.domElement.addEventListener('click',()=>{
  if(state.started&&document.pointerLockElement!==renderer.domElement)renderer.domElement.requestPointerLock();
});
document.addEventListener('pointerlockchange',()=>{ignoreNextMouseMove=document.pointerLockElement===renderer.domElement;});
document.addEventListener('mousemove',e=>{
  if(!state.started||document.pointerLockElement!==renderer.domElement)return;
  if(ignoreNextMouseMove){ignoreNextMouseMove=false;return}
  // Browsers can report a very large first delta after pointer lock; cap each input step.
  const dx=THREE.MathUtils.clamp(e.movementX,-80,80),dy=THREE.MathUtils.clamp(e.movementY,-80,80);
  cameraYawTarget=Math.atan2(Math.sin(cameraYawTarget+dx*.0025),Math.cos(cameraYawTarget+dx*.0025));
  cameraPitchTarget=THREE.MathUtils.clamp(cameraPitchTarget-dy*.002,-.75,.85);
});
const clock=new THREE.Clock();let sendTimer=0;let weightSent=false;let finalTouch=false;let platformProgress=0;
function inside(x,z,cx,cz,rx,rz){return Math.abs(x-cx)<rx&&Math.abs(z-cz)<rz}
function collideGround(previousY){
  state.onGround=false;state.onMovingPlatform=false;
  for(const p of platforms){
    if(p.userData.timed&&Date.now()>timedPadsUntil)continue;
    const top=p.userData.top,w=p.userData.width,d=p.userData.depth;
    if(state.pos.x>p.position.x-w/2-.35&&state.pos.x<p.position.x+w/2+.35&&state.pos.z>p.position.z-d/2-.35&&state.pos.z<p.position.z+d/2+.35&&state.pos.y<=top+.91&&previousY>=top+.88&&state.vel.y<=0){
      state.pos.y=top+.9;state.vel.y=0;state.onGround=true;state.frozen=false;
      if(p.userData.moving)state.onMovingPlatform=true;
    }
  }
  for(const other of players.values())if(!other.local&&other.frozen){const q=other.mesh.position;if(Math.abs(state.pos.x-q.x)<.66&&Math.abs(state.pos.z-q.z)<.66&&state.pos.y<=q.y+1.03&&previousY>=q.y+.84&&state.vel.y<=0){state.pos.y=q.y+.9;state.vel.y=0;state.onGround=true;state.frozen=false}}
}
function setStageUI(stage){
  currentStage=stage;
  document.querySelector('.mission-number').textContent=`${String(stage).padStart(2,'0')} / 50`;
  document.querySelector('#mission-status').textContent=`${String(stage).padStart(2,'0')} / 50`;
  document.querySelector('#mission-state').textContent='仲間と仕掛けを突破しよう';
  document.querySelector('#progress-fill').style.width=`${Math.max(3,stage*2)}%`;
  const sky=['#b7dced','#d1c5ed','#bddcce','#f0d2aa','#b6c6ea'][Math.floor((stage-1)/10)%5];
  scene.background.set(sky);scene.fog.color.set(sky);
  document.querySelector('#objective-chip').innerHTML='<span class="objective-icon">◎</span><span>仲間と協力して<b>ゴール</b>へ進もう</span>';
}
function updateTimedPads(){const active=Date.now()<timedPadsUntil;for(const p of timedPads)p.visible=active;return active}
function showPieces(pieces){pieces.forEach((piece,i)=>{piece.visible=true;piece.scale.y=.01;setTimeout(()=>{const start=performance.now(),rise=()=>{const t=Math.min((performance.now()-start)/360,1);piece.scale.y=.01+.99*t;if(t<1)requestAnimationFrame(rise)};rise()},i*70)})}
function openEnergyBridge(announce=true){if(bridgeActive)return;bridgeActive=true;showPieces(energyBridge);document.querySelector('#mission-state').textContent='光の橋を渡ろう';document.querySelector('#objective-chip').innerHTML='<span class="objective-icon">✦</span><span><b>光の橋が出現！</b> 向こう岸のスイッチへ</span>';if(announce)showToast('息ぴったり！ 光の橋が伸びたよ')}
function openFinalBridge(announce=true){if(finalBridgeActive)return;finalBridgeActive=true;showPieces(finalBridge);document.querySelector('#mission-state').textContent='全員でゴールに集合！';document.querySelector('#objective-chip').innerHTML='<span class="objective-icon">✦</span><span><b>ゴールへの橋が出現！</b> 全員で集まろう</span>';if(announce)showToast('スイッチ起動！ ゴールへの橋が出現したよ')}
function resetCourse(){
  state.pos.set(0,.9,5);state.vel.set(0,0,0);state.yaw=Math.PI;state.onGround=true;state.onMovingPlatform=false;state.frozen=false;state.fallen=false;
  timedPadsUntil=0;timedPads.forEach(p=>p.visible=false);bridgeActive=false;finalBridgeActive=false;energyBridge.forEach(p=>p.visible=false);finalBridge.forEach(p=>p.visible=false);
  movingPlatformActive=false;platformProgress=0;movingPlatformX=13.15;movingPlatform.position.x=movingPlatformX;movingPlatform.position.y=.78;stageLocked=false;weightSent=false;finalTouch=false;
  setStageUI(currentStage);showToast(currentStage===50?'最終ステージ！ ゴールを目指そう':`ステージ ${currentStage} スタート！`);
}
function tick(dt){
  const time=performance.now();
  const cameraBlend=Math.min(1,dt*10);
  const yawDifference=Math.atan2(Math.sin(cameraYawTarget-cameraYaw),Math.cos(cameraYawTarget-cameraYaw));
  cameraYaw=Math.atan2(Math.sin(cameraYaw+yawDifference*cameraBlend),Math.cos(cameraYaw+yawDifference*cameraBlend));
  cameraPitch+=(cameraPitchTarget-cameraPitch)*cameraBlend;
  const mouseAiming=document.pointerLockElement===renderer.domElement;
  if(state.started&&(cameraMode<2||mouseAiming))state.yaw=Math.PI-cameraYaw;
  if(state.started&&!state.fallen){
    const forward=keys.has('KeyW')||keys.has('ArrowUp'),back=keys.has('KeyS')||keys.has('ArrowDown'),left=keys.has('KeyA')||keys.has('ArrowLeft'),right=keys.has('KeyD')||keys.has('ArrowRight');
    const side=(right?1:0)-(left?1:0),advance=(forward?1:0)-(back?1:0);
    const moveX=Math.sin(cameraYaw)*advance+Math.cos(cameraYaw)*side;
    const moveZ=-Math.cos(cameraYaw)*advance+Math.sin(cameraYaw)*side;
    const len=Math.hypot(moveX,moveZ)||1,speed=5.3;
    if(side||advance){state.pos.x+=moveX/len*speed*dt;state.pos.z+=moveZ/len*speed*dt;if(!mouseAiming&&cameraMode===2)state.yaw=Math.atan2(moveX,moveZ)}
    if(keys.has('Space')&&state.onGround){state.vel.y=8.3;state.onGround=false;state.onMovingPlatform=false;keys.delete('Space')}
    if(!state.frozen){const prev=state.pos.y;state.vel.y-=19*dt;state.pos.y+=state.vel.y*dt;collideGround(prev)}
    // Crosswind pushes toward the start unless a frozen teammate stands between the wind and the player.
    if(state.pos.x>12&&state.pos.x<17.7&&state.pos.z>-7.5&&state.pos.z<-.8&&!state.frozen&&!state.onGround){
      const shielded=[...players.values()].some(p=>!p.local&&p.frozen&&p.mesh.position.x>state.pos.x&&p.mesh.position.x-state.pos.x<2.7&&Math.abs(p.mesh.position.z-state.pos.z)<1.6);
      if(!shielded)state.pos.x-=Math.min(5.2,2.1+currentStage*.045)*dt;
    }
    if(state.pos.y < -3.7){state.pos.y=-4.5;state.vel.set(0,0,0);state.frozen=false;state.fallen=true;socket.emit('move',{x:state.pos.x,y:state.pos.y,z:state.pos.z,yaw:state.yaw,frozen:false,grounded:false});showToast('落下！ 仲間にGで助けてもらうかRで戻ろう')}
    const me=players.get(myId);if(me){me.mesh.position.copy(state.pos);me.mesh.rotation.y=state.yaw;me.frozen=state.frozen}
    if(inside(state.pos.x,state.pos.z,-4.5,5,1.1,1.1)&&players.size>=2&&!weightSent){weightSent=true;showToast('2人でスイッチを踏んだ！ 足場が出現！')}
    if(inside(state.pos.x,state.pos.z,21.3,-6.2,1.2,1.2)&&!finalTouch){finalTouch=true;showToast('ゴールスイッチを押したよ！');}
    if(state.pos.x>29.5&&state.pos.x<33.5&&state.pos.z>-8.5&&state.pos.z<-3&&state.pos.y<2.5)socket.emit('goal-check');
    sendTimer+=dt;if(sendTimer>.06&&socket.connected){sendTimer=0;socket.emit('move',{x:state.pos.x,y:state.pos.y,z:state.pos.z,yaw:state.yaw,frozen:state.frozen,grounded:state.onGround})}
  }
  // E toggles the ferry; interpolation keeps the ride smooth and carries a player standing on it.
  const platformOldX=movingPlatformX;
  if(movingPlatformActive)platformProgress=Math.min(platformProgress+dt*.55,1);else platformProgress=Math.max(platformProgress-dt*.55,0);
  movingPlatformX=13.15+platformProgress*3.8;movingPlatform.position.x=movingPlatformX;
  if(state.started&&state.onGround&&state.onMovingPlatform&&!state.frozen)state.pos.x+=movingPlatformX-platformOldX;
  movingPlatform.position.y=.78+Math.sin(time*.002)*.09;
  updateTimedPads();
  for(const p of players.values())if(!p.local){p.mesh.position.lerp(p.target,Math.min(1,dt*12));p.mesh.rotation.y=p.yaw;const pulse=p.frozen?1+Math.sin(time*.006)*.045:1;p.mesh.scale.set(1,pulse,1)}
  weightTop.position.y=.33+Math.sin(time*.002)*.035;weightRing.rotation.z=time*.00045;finalSwitch.position.y=.32+Math.sin(time*.002)*.045;finalRing.rotation.z=time*.00045;goalMarker.rotation.z=time*.0005;goalBeam.material.opacity=.13+Math.sin(time*.003)*.06;
  windRibbons.forEach((r,i)=>{r.position.x=12.5+i*.85+Math.sin(time*.0015+i)*.18;r.rotation.z=Math.sin(time*.001+i)*.18});
  if(state.started){
    const forward=new THREE.Vector3(Math.sin(cameraYaw),0,-Math.cos(cameraYaw));
    let cameraTarget,lookTarget;
    if(cameraMode===0){
      cameraTarget=state.pos.clone().add(new THREE.Vector3(0,.58,0));
      lookTarget=cameraTarget.clone().add(forward.clone().multiplyScalar(Math.cos(cameraPitch)*9)).add(new THREE.Vector3(0,Math.sin(cameraPitch)*9,0));
    }else if(cameraMode===1){
      cameraTarget=state.pos.clone().add(forward.clone().multiplyScalar(5.4*Math.cos(cameraPitch))).add(new THREE.Vector3(0,Math.max(.8,2.2+Math.sin(cameraPitch)*3.5),0));
      lookTarget=state.pos.clone().add(new THREE.Vector3(0,.35,0));
    }else{
      cameraTarget=state.pos.clone().add(forward.clone().multiplyScalar(-7.8*Math.cos(cameraPitch))).add(new THREE.Vector3(0,Math.max(1.4,2.4+Math.sin(cameraPitch)*7.2),0));
      lookTarget=state.pos.clone().add(forward.clone().multiplyScalar(1.3)).add(new THREE.Vector3(0,.35,0));
    }
    camera.position.lerp(cameraTarget,Math.min(1,dt*(cameraMode===0?6:3.5)));
    camera.lookAt(lookTarget);
    const me=players.get(myId);if(me)me.mesh.visible=cameraMode!==0;
  }
  document.querySelector('#camera-label').textContent=cameraNames[cameraMode];
  const me=players.get(myId);if(me){document.querySelector('#player-state').textContent=state.fallen?'救助待ち':state.frozen?'空中で足場中':state.onGround?'冒険中':'ジャンプ中';document.querySelector('#player-count').textContent=`${players.size} 人`}
  document.querySelector('#mission-state').title=`ステージ ${currentStage} / 50`;
}
function animate(){requestAnimationFrame(animate);tick(Math.min(clock.getDelta(),.05));renderer.render(scene,camera)}
function resize(){renderer.setSize(root.clientWidth,root.clientHeight);camera.aspect=root.clientWidth/root.clientHeight;camera.updateProjectionMatrix()}window.addEventListener('resize',resize);resize();animate();

socket.on('connect',()=>{document.querySelector('#connection').textContent='オンライン';document.querySelector('.live-dot').style.background='#55d6be'});
socket.on('disconnect',()=>{document.querySelector('#connection').textContent='再接続中…';document.querySelector('.live-dot').style.background='#ffc05f'});
socket.on('welcome',data=>{
  myId=data.id;data.players.forEach(p=>makePlayer(p,p.id===myId));const me=players.get(myId);
  document.querySelector('#player-name').textContent=me.name;document.querySelector('#player-avatar').style.background=me.color;document.querySelector('#player-count').textContent=`${players.size} 人`;
  currentStage=data.stage||1;setStageUI(currentStage);timedPadsUntil=data.timedPadsUntil||0;updateTimedPads();
  movingPlatformActive=Boolean(data.movingPlatformActive);if(data.energyBridgeOpen)openEnergyBridge(false);if(data.finalBridgeOpen)openFinalBridge(false);
});
socket.on('player-joined',data=>{makePlayer(data);document.querySelector('#player-count').textContent=`${players.size} 人`;showToast(`${data.name} が参加したよ`)});
socket.on('player-moved',data=>{if(data.id===myId)return;const p=players.get(data.id)||makePlayer(data);p.target.set(data.x,data.y,data.z);p.yaw=data.yaw;p.frozen=data.frozen;p.grounded=data.grounded});
socket.on('player-left',id=>{const p=players.get(id);if(p){scene.remove(p.mesh);players.delete(id);document.querySelector('#player-count').textContent=`${players.size} 人`;showToast('仲間が退出したよ')}});
socket.on('timed-pads',data=>{timedPadsUntil=data.until;updateTimedPads();showToast('時間限定の足場が出現！急いで渡ろう')});
socket.on('energy-bridge',()=>openEnergyBridge());
socket.on('final-bridge',()=>openFinalBridge());
socket.on('lever-state',data=>{movingPlatformActive=data.active;leverArm.rotation.z=data.active?-.8:-.35;showToast(data.active?'動く足場が出発！':'動く足場が戻ってくるよ')});
socket.on('player-rescued',data=>{const p=players.get(data.id);if(!p)return;p.target.set(data.x,data.y,data.z);p.frozen=false;if(data.id===myId){state.pos.set(data.x,data.y,data.z);state.vel.set(0,0,0);state.fallen=false;state.frozen=false;state.onGround=false;showToast('仲間のロープで助かった！')}});
socket.on('stage-start',data=>{currentStage=data.stage;for(const d of data.players){const p=players.get(d.id)||makePlayer(d,d.id===myId);p.target.set(d.x,d.y,d.z);p.frozen=false;if(d.id!==myId)p.mesh.position.copy(p.target)}resetCourse()});
socket.on('campaign-complete',()=>{stageLocked=true;showToast('50ステージ制覇！みんなでクリア！');document.querySelector('#mission-state').textContent='50ステージ制覇！';document.querySelector('#objective-chip').innerHTML='<span class="objective-icon">★</span><span><b>全50ステージクリア！</b> おめでとう！</span>'});
document.querySelector('#play-button').addEventListener('click',()=>{state.started=true;document.querySelector('#start-overlay').classList.add('hidden');showToast('仲間と協力して進もう！')});
document.querySelector('#help-button').addEventListener('click',()=>document.querySelector('#help-overlay').hidden=false);
document.querySelector('#close-help').addEventListener('click',()=>document.querySelector('#help-overlay').hidden=true);
document.querySelector('#start-button').addEventListener('click',()=>document.querySelector('#help-overlay').hidden=true);
