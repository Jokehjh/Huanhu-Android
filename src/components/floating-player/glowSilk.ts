// src/components/floating-player/glowSilk.ts
// 第 32 期《浮光 UI》· 光丝（silk）原片同源绘制代码，MIT（夏夏的AI灵感）。
// 从 xiaxia-motion/xiaxia-motion-library 的 32-glow-player/effect.js 原样搬过来，只改了导出方式：
// 花、光环、轨道、水波、蝶翼五种形态与外围发光微尘都是原版数值，没有重新调过。
// 用法：给一个 canvas 的 2d 上下文，size 取 min(w/2.52, h/2.06)，palette 从 colorMap 取。

const PI = Math.PI;
const TAU = 2 * PI;
const { sin, cos, pow, sqrt, abs } = Math;
const { floor, round, max, min, hypot, atan2 } = Math;

export type SilkPalette = [string, string, string, string, string];

export const colorMap: Record<string, { name: string; rgb: [number, number, number]; colors: SilkPalette; accent: string }> = {
    rose: { name: '玫瑰', rgb: [1, 0.305, 0.684], colors: ['#2b033a', '#a80f67', '#f845a0', '#ff9fc7', '#fff2df'], accent: '#ff76b9' },
    iris: { name: '鸢尾', rgb: [0.58, 0.376, 1], colors: ['#15103a', '#5110b3', '#9b59ff', '#c3baff', '#ecfcff'], accent: '#ae8aff' },
    ice: { name: '冰川', rgb: [0.174, 0.786, 0.94], colors: ['#051f45', '#0d67b3', '#18d3e8', '#a6f7ff', '#edffff'], accent: '#66ddf5' },
    gold: { name: '琥珀', rgb: [1, 0.526, 0.17], colors: ['#401226', '#b33918', '#fe843c', '#ffd5a0', '#fff7d6'], accent: '#ffa964' },
};

function seeded(seed: number) {
    let n = seed >>> 0;
    return () => {
        n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
        return n / 4294967296;
    };
}

export const shapeNames = ['flower', 'halo', 'orbit', 'water', 'butterfly'] as const;
export type SilkShape = (typeof shapeNames)[number];

function silk(ctx, size, palette, shape, frame, detail=1, seed=42){
  const W=ctx.canvas.width,H=ctx.canvas.height;
  ctx.save();
  ctx.translate(W*.5,H*.5);
  ctx.scale(size,size);
  const rand=seeded(seed), t=frame;
  const [shadow,deep,mid,light,shine]=palette;
  function grad(x1,y1,x2,y2,stops) {
    const g=ctx.createLinearGradient(x1,y1,x2,y2);
    for (let i=0;i<stops.length;i++)g.addColorStop(i/(stops.length-1),stops[i]);
    return g;
  }
  function fog(x,y,r,col,alpha) {
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,col);g.addColorStop(.38,col+'67');g.addColorStop(1,col+'00');
    ctx.fillStyle=g;ctx.globalAlpha=alpha;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  function point(x,y,r=1,c=shine,a=1) {
    ctx.fillStyle=c;ctx.globalAlpha=a;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
  }
  function trace(P,N,w,col,alpha,from=0,to=1) {
    ctx.beginPath();
    for(let i=0;i<=N;++i)ctx.lineTo(...P(from+(to-from)*i/N));
    ctx.strokeStyle=col;ctx.lineWidth=w;ctx.globalAlpha=alpha;ctx.stroke();
  }
  ctx.globalCompositeOperation='lighter';ctx.lineJoin='round';ctx.lineCap='round';
  // 外围稀薄的发光微尘
  function dust(n,rx,ry){
    for(let i=0;i<n;i++){
      const a=TAU*rand(),r=.45+rand()*.7;
      const x=cos(a)*rx*r+.025*sin(i+t),y=sin(a)*ry*r+.021*cos(i*3+t);
      const strength=pow(rand(),3);
      const k=.45+.55*sqSin(i+t);
      if(i%12===0) fog(x,y,.028+rand()*.014,mid,.35*k);
      point(x,y,.001+strength*.005,rand()<.4?mid:light,(.18+strength*.75)*k);
    }
  }
  function sqSin(a){const v=sin(a);return v*v}
  function flower(){
    const layers=[
      [6,1.00,.22,.33],
      [5,.714,.76,.55],
      [4,.438,.35,.61]
    ];
    fog(0,0,.98,deep,.27);fog(-.20,-.23,.68,mid,.105);
    ctx.save();
    ctx.rotate(-.12+.045*sin(t*.74));
    ctx.scale(1,.898);
    const detailN=Math.floor(75*detail);
    for(let layer=0;layer<layers.length;layer++){
      const [count,rad,offset,twist]=layers[layer];
      for(let j=0;j<count;j++){
        const ang=TAU*j/count + offset +.05*sin(19*j+layer)+.048*sin(t*.38+layer+.51*j);
        const sx=cos(ang),sy=sin(ang);
        const lean=ang*2.4+layer*.8+t*.74;
        const radius=rad*(.943+.075*sin(j*2+layer+1.2)+.038*sin(t+.37*j));
        const wide=(3.95+.38*cos(j*2)) / count;
        function petal(s,v) {
          const F=ang+v*wide*(.44+.775*s)+twist*(s-1)*1.87+.146*sin(4*s+v*2+lean)*s+.086*sin(6*v+lean+.32)*s*s;
          const fall=.255+.745*sqrt(Math.max(.000001,1-pow(abs(v),2.83)));
          const f=(.983+.056*sin(6.8*v+lean)+.042*sin(3.1*v+ang))*fall;
          const z=sin(PI*.93*s)*(.24+.14*sin(v*4+lean))-.21*v*v*s +.116*cos(lean+3*v)*s*s;
          const r=radius*(s*f+.072*sin(v*5+lean)*s*s*fall);
          const shift=1+.13*z;
          return [r*cos(F)*shift+.09*z*rad*fall,r*sin(F)*shift-.48*z*rad*fall];
        }
        const hue=(cos(ang+1.8)+1)*.5;
        const bright=light;
        const front=grad(-sx*.065,-sy*.065,sx*radius,sy*radius,[shadow,deep,mid,bright,shine]);
        const dye=grad(-sy*radius*.67,sx*radius*.67,sy*radius*.72,-sx*radius*.72,[mid,shadow,deep,light,mid]);
        ctx.globalCompositeOperation='source-over';
        ctx.beginPath();
        for(let k=0;k<=45;k++)ctx.lineTo(...petal(k/45,-1));
        for(let k=1;k<=64;k++)ctx.lineTo(...petal(1,k/32-1));
        for(let k=45;k>=0;k--)ctx.lineTo(...petal(k/45,1));
        ctx.closePath();ctx.fillStyle=dye;ctx.globalAlpha=.195;ctx.fill();
        ctx.globalCompositeOperation='lighter';
        for(let i=0;i<=detailN;i++){
          const k=(i+(rand()-.5)*.7)/detailN;
          const v=.996*Math.sin((k-.5)*PI);
          const glow=.13+.87*pow(.5+.5*cos(v*6+ang*2.4+t*.54),2);
          trace(s=>petal(s,v),32,.0021/detail,front,(.023+.135*glow)*(.65+rand()*.47),.07,1);
        }
        for(let i=0;i<=detailN*1.04;i++){
          const k=(i+(rand()-.5)*.91)/(detailN*1.04);
          const s=1-.95*pow(Math.max(0,1-k),2.05);
          trace(v=>petal(s,sin(v*PI*.5)),60,.0033/detail,dye,.194*(.40+k)*(.64+rand()*.65),-1,1);
        }
        const edge=grad(-sy*radius*.66,sx*radius*.66,sy*radius*.66,-sx*radius*.66,[shadow+'36',light,shine,mid,deep+'21']);
        
        trace(v=>petal(1,sin(v*PI/2)),110,.012,edge,.088,-1,1);
        trace(v=>petal(1,sin(v*PI/2)),120,.0028,edge,.34+hue*.28,-1,1);
        for(let i=0;i<5;i++){
          const v=rand()*1.76-.88;
          const p=petal(.987+rand()*.04,v);
          point(p[0],p[1],rand()*.0052+.0016,shine,.64);
        }
      }
    }
    fog(0,0,.27,mid,.24);
    fog(0,0,.115,light,.27);
    for(let i=0;i<75;i++){
      const a=rand()*TAU, r=rand()*.148;
      const x=cos(a)*r,y=sin(a)*r;
      point(x,y,.0015+rand()*.0055,light,.4+rand()*.56);
    }
    ctx.restore();
  }
  function halo(x,y,r,c,a){
    fog(x,y,r*1.25,c,a*.35);fog(x,y,r*.4,c,a*.67);point(x,y,r*.065,shine,a);
  }
  function orbit(){
    // 行星、环和卫星均绕倾斜的同一轴公转。先绘远面，后绘近面。
    ctx.save();ctx.rotate(-.39+.051*sin(t*.75));
    const R=.662, yaw=t*.213, pitch=.28+.078*sin(.58*t);
    const M=.76+.18*cos(t*.41), glowX=.59*cos(yaw-1.1),glowY=.59*sin(yaw-1.1);
    const count=Math.floor(detail*148);
    function plane(a,r){return [cos(a)*r,sin(a)*pitch*r-.012*r*cos(a+yaw)]}
    const gradRing=grad(-1.18,0,1.21,0,[light,mid,shine,deep,light]);
    function rings(front){
      const offset=front?0:PI;
      for(let j=0;j<count;j++){
        const k=j/count,r=.791+k*.392;
        const v= .066+.92*pow(.5+.5*sin(11.2*k+.55),4)+.32*pow(.5+.5*cos(44*k),2);
        trace(a=>plane(a,r),85,.0025/detail,gradRing, (.032+.19*v)*(.62+.48*rand()),offset,offset+PI);
      }
      for(const r of [.785,.854,1.02,1.205]){
        trace(a=>plane(a,r),126,.003,gradRing,.63,offset,offset+PI);
      }
      for(let i=0;i<210;i++){
        const a=offset+PI*((rand()+t*.059)%1), radius=.79+rand()*.4;
        const p=plane(a,radius+.002*sin(i+t));
        point(...p,.001+.0038*rand(),i%3?light:shine,.3+rand()*.66);
      }
    }
    fog(0,0,1.09,deep,.34);
    fog(glowX,glowY,.48,mid,.25);
    rings(false);
    ctx.save();
    ctx.beginPath();ctx.arc(0,0,R,0,TAU);ctx.clip();ctx.globalCompositeOperation='source-over';
    const g=ctx.createRadialGradient(-.26,.16,.04,0,0,R);
    g.addColorStop(0,'#05020c');g.addColorStop(.52,shadow);g.addColorStop(.86,deep);g.addColorStop(1,mid);
    ctx.globalAlpha=1;ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);
    ctx.globalCompositeOperation='lighter';
    fog(glowX,glowY,.56,light,.77);
    const aurora=grad(-R,-.3,R,.4,[mid,deep,light,shine,deep]);
    const N=Math.round(228*detail);
    for(let i=0;i<=N;i++){
      const p=i/N,lat=(p-.5)*PI;
      const r=R*cos(lat);
      const alpha=.115+.23*pow(.5+.5*cos(21*p+1.1*sin(4*p+t*.45)),2);
      trace(v=>{
        const q=PI*v;
        const x=r*cos(q),z=r*sin(q);
        const v1=.20*sin(6.4*x+lat*4+t*.58)+.086*cos(lat*7.3+7*x+t*.8);
        return [x,R*sin(lat)*.97+z*(.24+v1)];
      },48,.0019/detail,aurora,alpha*(.39+rand()*.52),0,1);
    }
    ctx.rotate(yaw-1.1);
    for(let i=0;i<34;i++){
      const k=i/33;
      trace(a=>[cos(a)*(R-.055*k*k),sin(a)*(R-.055*k*k)],124,.0026,light,(1-k)*.96,-1.8+k*.65,1.76-k*1.1);
    }
    ctx.restore();
    trace(a=>[R*cos(a),R*sin(a)],144,.0055,shine,.74,0,TAU);
    rings(true);
    const glimmer=plane((.45+t*.35)%PI,.875);
    halo(...glimmer,.118,light,.95);
    halo(glowX*1.135,glowY*1.135,.24,mid,M);
    const moon=plane(t*.47-1.1,1.31);
    if(moon[0]*moon[0]+moon[1]*moon[1]>.47||moon[1]>0){
      const [x,y]=moon;
      fog(x,y,.142,mid,.52);
      ctx.globalCompositeOperation='source-over';
      const lunar=ctx.createRadialGradient(x-.013,y+.013,0,x,y,.049);
      lunar.addColorStop(0,shadow);lunar.addColorStop(.61,deep);lunar.addColorStop(1,light);
      point(x,y,.049,lunar,1);
    }
    ctx.restore();
  }
  function water(){
    ctx.save();
    ctx.rotate(-.136+.042*sin(t*.58));
    fog(0,0,1.1,deep,.28);
    const amp=t*.59;
    for(let band=0;band<4;band++){
      const flip=band%2?1:-1;
      const col=grad(-1.28,0,1.28,0,[deep+'00',mid+'a0',band%2?light:deep,band%2?mid:shine,light,mid+'bd',deep+'00']);
      const phase=band*1.21+amp;
      const wave=(a,v)=>{
        const x=(a-.5)*2.6;
        const h=pow(Math.max(0,sin(PI*a)),.76);
        const y=.38*sin(4.35*x+phase+1.7*v)+.27*cos(2.46*x+band+amp*.51)
          +.15*sin(7.11*x+v*3.82-amp+band*.21)+v*.21;
        const curl=.25*cos(phase-x*2.7+3.85*v);
        return [x+curl*h, (.19*flip+.84*y)*h];
      };
      const count=Math.round(162*detail);
      for(let i=0;i<count;i++){
        const k=i/count;
        const v=cos(PI*k)*.52;
        const fade=.63+.34*cos(v*3+band);
        trace(a=>wave(a,v),110,.003/detail,col, (.114+.12*pow(k,2))*fade*(.6+.5*rand()));
      }
      trace(a=>wave(a,.52),156,.009,col,.103);
      trace(a=>wave(a,-.52),156,.0035,col,.49);
      for(let i=0;i<180;i++){
        const u=(rand()+.058*t)%1;
        const [x,y]=wave(u,rand()-.5);
        const jitter=(rand()-.5)*.08;
        const rad=.001+rand()*.003;
        point(x,y+jitter,rad,shine,(.25+rand()*.7)*sin(PI*u));
        if(i%43===1)fog(x,y,.056,mid,.19);
      }
    }
    ctx.restore();
  }
  function butterfly(){
    // 镜像双翼由独立的翼膜、侧脉、鳞粉带和触须组成。
    fog(0,0,1.12,deep,.21);
    ctx.save();ctx.rotate(-.112+.044*cos(.9*t));
    const beat=cos(t*1.68), N=Math.floor(130*detail);
    for(let side of [-1,1]){
      ctx.save();ctx.scale(side*(.969+.048*beat+.038*side*sin(t)),1);
      const vein=grad(.05,.02,1,-.62,[shadow,deep,mid,light,shine]);
      const rim=grad(.15,.79,.77,-.8,[light,mid,deep,light,shine]);
      for(let wing=0;wing<2;wing++){
        const big=wing===1;
        function contour(v){
          const f=sin(PI*v),flute=.035*cos(12*PI*v+.2)*f;
          if(big){
            return [(.105+1.1*pow(f,.64)+.26*v+flute)*(.93+.034*beat),
              -.148-.594*sin(PI*v+.46)+.277*v+.036*cos(11*PI*v)*f];
          }
          return [.16+.644*pow(f,.63)+.085*(1.-v)+flute*.96,
             .125+.514*sin(PI*v-.87)+.193*v+.126*pow(f,2)*cos(v*4.3)+flute];
        }
        function wingAt(v,r){
          const p=contour(v);
          const u=sin(PI*r),fold=.04*sin(v*6.44+r*2.64+t*.43)*u;
          return [.013+r*p[0]-.096*u+fold, .012+r*p[1]+(big?-.105:.104)*u+fold+.032*r*beat];
        }
        const color=big?vein:rim;
        ctx.globalCompositeOperation='source-over';
        ctx.beginPath();ctx.moveTo(0,0);
        for(let i=0;i<=128;i++)ctx.lineTo(...wingAt(i/128,1));
        ctx.closePath();ctx.fillStyle=color;ctx.globalAlpha=.16;ctx.fill();
        ctx.globalCompositeOperation='lighter';
        for(let i=0;i<N;i++){
          const r=.076+.924*sin(i/N*PI*.5);
          const a=pow(.5+.5*sin(r*22),2);
          trace(v=>wingAt(v,r),100,.0036/detail,rim,.08+.097*a);
        }
        for(let i=0;i<N;i++){
          const v=(i+.6*rand())/N;
          const rays=.1+.146*pow(.5+.5*cos(v*38+1.16),3);
          trace(r=>wingAt(v,r),28,.0036/detail,color,rays*(.48+.45*rand()));
        }
        for(let i=0;i<7;i++){
          const v=.061+i*.147;
          trace(r=>wingAt(v,r),38,.0032,rim,.35);
          const spot=wingAt(v,.871);
          fog(...spot,.041,mid,.48);point(...spot,.0098+rand()*.0065,light,.94);
        }
        trace(v=>wingAt(v,1),160,.0047,rim,.94);
        trace(v=>wingAt(v,.953),160,.0023,rim,.49);
        for(let i=0;i<132;i++){
          const p=wingAt(rand(),.76+rand()*.255);
          point(p[0],p[1],.001+.0042*rand(),shine,.15+rand()*.6);
        }
      }
      ctx.restore();
      trace(s=>[side*s*(.04+s*.204),-.125-.31*s-.034*sin(4*s)],32,.005,light,.94);
      halo(.245*side,-.41,.065,light,.9);
    }
    ctx.globalCompositeOperation='source-over';
    ctx.beginPath();ctx.ellipse(0,.048,.031,.231,0,0,TAU);
    ctx.fillStyle=grad(-.036,0,.036,0,[light,shadow,mid,shine]);ctx.globalAlpha=.99;ctx.fill();
    ctx.globalCompositeOperation='lighter';halo(0,-.14,.11,light,1);fog(0,0,.18,mid,.53);
    ctx.restore();
  }
  dust(110,1.17,.91);
  [flower,orbit,water,butterfly][shape]();
  // 统一外框：轨道本身已有一圈琥珀金闭合亮环；花/水波/蝶翼在封面外缘复刻同款——
  // 先铺暗橙衬底（模拟轨道暗球边缘，让金环压在深底上保持饱和、不发灰粉），
  // 再叠外深橙晕 / 主琥珀金环 / 内亮金芯，整圈闭合包裹头像。
  if (shape !== 1) {
    // 复刻轨道暗球边缘：clip 一个略大于封面的圆，铺径向深橙渐变；
    // 封面不透明盖住中心，只在 .63~.662 露出一圈深橙宽边，作为金环的饱和托底。
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, .662, 0, TAU); ctx.clip();
    const ball = ctx.createRadialGradient(0, 0, .12, 0, 0, .662);
    ball.addColorStop(0, shadow); ball.addColorStop(.72, deep); ball.addColorStop(1, mid);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = ball; ctx.globalAlpha = .85;
    ctx.fillRect(-.72, -.72, 1.44, 1.44);
    ctx.restore();
    // 外层深橙晕 + 主琥珀金环 + 内亮金芯，整圈闭合包裹头像。
    trace(a=>[.688*cos(a),.688*sin(a)],144,.008,deep,.55,0,TAU);
    trace(a=>[.662*cos(a),.662*sin(a)],144,.008,mid,.9,0,TAU);
    trace(a=>[.650*cos(a),.650*sin(a)],144,.0026,shine,.9,0,TAU);
  }
  ctx.restore();
}
export { silk };
