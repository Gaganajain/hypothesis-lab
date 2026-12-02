const dt = 1/240;
const degrees = 180/Math.PI;

// Integrate the equation of motion. The gate estimates the crossing between samples.
function prepare({angle,length,gravity}) {
  let theta=angle/degrees, velocity=0;
  const angles=[theta], gates=[];
  const accel=a=>-gravity/length*Math.sin(a);
  if(angle===0)return {angles,gates,duration:0};
  const maxSteps=Math.ceil(4*Math.PI*Math.sqrt(length/gravity)*1.4/dt);
  for(let n=1;n<=maxSteps;n++){
    const a1=accel(theta);
    const v2=velocity+a1*dt/2, a2=accel(theta+velocity*dt/2);
    const v3=velocity+a2*dt/2, a3=accel(theta+v2*dt/2);
    const v4=velocity+a3*dt, a4=accel(theta+v3*dt);
    const next=theta+dt*(velocity+2*v2+2*v3+v4)/6;
    velocity+=dt*(a1+2*a2+2*a3+a4)/6;
    if(theta>0 && next<=0)gates.push(((n-1)+theta/(theta-next))*dt);
    angles.push(next);
    theta=next;
    if(gates.length===2)break;
  }
  return {angles,gates,duration:gates.at(-1)??(angles.length-1)*dt};
}

export default {
  name:'Pendulum bench',
  hint:'Pull the brass bob to a marked angle and let go. Slide the copper stop to change the length. The photogate times two centre crossings in the same direction.',
  evidence:'Simulated photogate · ideal pendulum', actionLabel:'Release bob',
  inputs:[
    {key:'angle',label:'Release angle',unit:'°',min:0,max:90,step:.5,value:15},
    {key:'length',label:'Effective length',unit:'m',min:.25,max:1.5,step:.005,value:.5},
    {key:'gravity',label:'Gravity',unit:'m/s²',min:1.62,max:24.79,value:9.78,choices:[
      {value:9.78,label:'Paper · 9.78 m/s²'},{value:9.81,label:'Earth · 9.81 m/s²'},
      {value:1.62,label:'Moon · 1.62 m/s²'},{value:3.71,label:'Mars · 3.71 m/s²'},{value:24.79,label:'Jupiter · 24.79 m/s²'}]}
  ],prepare,duration:(p,motion)=>motion.duration,step:()=>.05,
  sample(p,t,motion){
    const index=Math.min(motion.angles.length-1,Math.max(0,t/dt)),i=Math.floor(index);
    const theta=motion.angles[i]+((motion.angles[i+1]??motion.angles[i])-motion.angles[i])*(index-i);
    const crossings=motion.gates.filter(time=>time<=t+1e-10).length;
    const period=crossings>=2?motion.gates[1]-motion.gates[0]:p.angle===0?'No crossing':'Pending';
    return {theta,crossings,metrics:[
      {label:'Gate period',value:period,unit:typeof period==='number'?'s':'',digits:3},
      {label:'Bob angle',value:theta*degrees,unit:'°',digits:1},
      {label:'Gate crossings',value:crossings,digits:0},
      {label:'Elapsed time',value:t,unit:'s',digits:3}
    ]};
  }
};
