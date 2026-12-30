import {useLayoutEffect,useRef} from 'react'
import {spots} from './roll'

type V=[number,number,number]
type P=[number,number]
const quarter=Math.PI/2
// Outward normals of opposite faces always sum to zero. Each local frame has
// its own two tangent vectors for drawing the inset pips in perspective.
const X:V=[1,0,0],Y:V=[0,1,0],Z:V=[0,0,1]
const neg=([x,y,z]:V):V=>[-x,-y,-z]
const sides:[V,V,V][]=[[Z,X,Y],[neg(Y),X,Z],[X,neg(Z),Y],[neg(X),Z,Y],[Y,X,neg(Z)],[neg(Z),neg(X),Y]]
const faceRotations:P[]=[[0,0],[-1,0],[0,-1],[0,1],[1,0],[2,0]]
function rotation(rx:number,ry:number,rz:number){
  const a=Math.sin(rx),b=Math.cos(rx),c=Math.sin(ry),d=Math.cos(ry),e=Math.sin(rz),f=Math.cos(rz)
  return ([x,y,z]:V):V=>{
    const tx=d*x+c*z,ty=a*c*x+b*y-a*d*z
    return [tx*f-ty*e,tx*e+ty*f,-b*c*x+a*y+b*d*z]
  }
}
export function frontFace(value:number){
  const [a,b]=faceRotations[value-1],rotate=rotation(a*quarter,b*quarter,0)
  return sides.findIndex(([n])=>rotate(n)[2]>.999)+1
}
function rounded(ctx:CanvasRenderingContext2D,points:P[],round:number){
  const lerp=([x,y]:P,[a,b]:P):P=>[x+round*(a-x),y+round*(b-y)]
  const n=points.length
  ctx.beginPath();ctx.moveTo(...lerp(points[0],points[n-1]))
  for(let i=0;i<n;i++){
    const p=points[i],next=points[(i+1)%n]
    ctx.quadraticCurveTo(...p,...lerp(p,next));ctx.lineTo(...lerp(next,p))
  }
  ctx.closePath()
}
const corners:P[]=[[-1,-1],[1,-1],[1,1],[-1,1]]
function cube(ctx:CanvasRenderingContext2D,edge:number,rx:number,ry:number,rz:number){
  const rotate=rotation(rx,ry,rz)
  const visible=sides.map(([n,u,v],i)=>({n:rotate(n),u:rotate(u),v:rotate(v),value:i+1})).filter(f=>f.n[2]>.001).sort((a,b)=>a.n[2]-b.n[2])
  const scale=edge/2
  ctx.save();ctx.scale(scale,scale)
  const hull:P[]=[]
  for(const {n,u,v} of visible)for(const [x,y] of corners){
    const point:P=[n[0]+x*u[0]+y*v[0],n[1]+x*u[1]+y*v[1]]
    if(Math.hypot(...point)>.98&&!hull.some(([a,b])=>Math.abs(a-point[0])+Math.abs(b-point[1])<.001))hull.push(point)
  }
  hull.sort((a,b)=>Math.atan2(a[1],a[0])-Math.atan2(b[1],b[0]))
  rounded(ctx,hull,.16);ctx.fillStyle='#c4a37a';ctx.fill()
  for(const {n,u,v,value} of visible){
    ctx.save();ctx.transform(u[0],u[1],v[0],v[1],n[0],n[1])
    const brightness=Math.max(0,Math.min(1,.22+n[2]*.82-n[1]*.28-n[0]*.14))
    const color=(light:number)=>`hsl(41 62% ${light}%)`
    const ivory=ctx.createLinearGradient(-.8,-1,.7,1)
    ivory.addColorStop(0,color(74+brightness*26));ivory.addColorStop(.6,color(63+brightness*34));ivory.addColorStop(1,color(53+brightness*37))
    rounded(ctx,corners,.25);ctx.fillStyle=ivory;ctx.fill();ctx.strokeStyle='rgba(126,82,39,.26)';ctx.lineWidth=.032;ctx.stroke()
    ctx.save();ctx.scale(.94,.94);rounded(ctx,corners,.25);ctx.strokeStyle='rgba(255,255,255,.60)';ctx.lineWidth=.042;ctx.stroke();ctx.restore()
    if(n[2]>.045)for(const index of spots[value-1]){
      const x=(index%3-1)*.56,y=(Math.floor(index/3)-1)*.56,r=value===1?.35:.172
      ctx.beginPath();ctx.arc(x,y+.025,r+.018,0,Math.PI*2);ctx.fillStyle='rgba(255,255,255,.83)';ctx.fill()
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2)
      const red=value===1||value===4,gloss=ctx.createLinearGradient(x,y-r,x,y+r)
      gloss.addColorStop(0,red?'#8d1e14':'#081728');gloss.addColorStop(.65,red?'#d63821':'#193348');gloss.addColorStop(1,red?'#ff6642':'#476076')
      ctx.fillStyle=gloss;ctx.fill()
    }
    ctx.restore()
  }
  ctx.restore()
}
export function layout(n:number,width:number,height:number){
  let columns=1,best=0
  for(let k=1;k<=n;k++){
    const candidate=Math.min(width/(k+.18),height/(Math.ceil(n/k)+.2),n===1?154:114)
    if(candidate>best){columns=k;best=candidate}
  }
  const rows=Math.ceil(n/columns),edge=best*.7
  return Array.from({length:n},(_,i)=>{
    const row=Math.floor(i/columns),count=Math.min(columns,n-row*columns)
    return {x:width/2+(i%columns-(count-1)/2)*best,y:height/2+(row-(rows-1)/2)*best,edge}
  })
}
// Keep the pips distinguishable. A smaller tray switches to totals without
// changing the sampled values, including when the device rotates.
export function canShowDice(n:number,width:number,height:number){
  return n>0&&layout(n,width,height)[0].edge>=23
}
// A falling die loses energy on each bounce. The final orientation is fixed
// by the sampled result, regardless of screen size or dropped animation frames.
function hop(t:number){
  const start=t<.57?0:t<.85?.57:.85,end=t<.57?.57:t<.85?.85:1
  const local=(t-start)/(end-start)
  return 4*local*(1-local)*Math.pow((end-start)/.57,2)
}
export function DiceScene({values,rolling}:{values:readonly number[];rolling:boolean}){
  const canvas=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const el=canvas.current!,ctx=el.getContext('2d')
    if(!ctx)return
    const dpr=Math.min(2.5,window.devicePixelRatio||1),start=performance.now()
    let frame=0
    const motion=values.map((value,i)=>({value,sign:i%2?1:-1,angle:((i*7+value*11)%17-8)*.017,delay:(i*31)%106}))
    function draw(now:number){
      if(!ctx)return
      const w=el.clientWidth,h=el.clientHeight
      if(!w||!h)return
      const size=[Math.round(w*dpr),Math.round(h*dpr)]
      if(el.width!==size[0]||el.height!==size[1]){el.width=size[0];el.height=size[1]}
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h)
      const places=layout(values.length,w,h)
      motion.forEach(({value,sign,angle,delay},i)=>{
        const {x,y,edge}=places[i],t=rolling?Math.max(0,Math.min(1,(now-start-delay)/730)):1
        const lift=hop(t),v=(1-t)**2,turn=v*(2+(i%3)*.35)*Math.PI,drift=v*Math.sin(t*Math.PI*3)*edge*.46
        const [ax,ay]=faceRotations[value-1]
        ctx.save();ctx.translate(x+drift*sign,y+edge*.34)
        ctx.beginPath();ctx.ellipse(0,0,edge*.68,edge*.26,0,0,2*Math.PI)
        ctx.fillStyle=`rgba(3,29,26,${.4-.26*lift})`;ctx.fill()
        ctx.translate(0,-edge*(.34+.39*lift));ctx.scale(1+.13*lift,1+.13*lift)
        cube(ctx,edge,ax*quarter+.115+turn*sign,ay*quarter-.092+turn*.84,angle+turn*.35*sign)
        ctx.restore()
      })
      if(rolling&&now-start<850)frame=requestAnimationFrame(draw)
    }
    draw(start)
    const observer=new ResizeObserver(()=>{cancelAnimationFrame(frame);draw(performance.now())})
    observer.observe(el)
    return ()=>{observer.disconnect();cancelAnimationFrame(frame)}
  },[values,rolling])
  return <canvas ref={canvas} className="dice-scene" aria-hidden="true"/>
}
