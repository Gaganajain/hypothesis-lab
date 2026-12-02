export function build(stage) {
  const {THREE}=stage;
  const enamel=0x244d41, steel=0xb6c2b8, brass=0xc49850, dark=0x33443c, wood=0xc2a47a;
  const pivotZ=.16;
  const pivotHeight=p=>1.04+3.5*p.length;
  stage.box(4.42,.18,1.85,wood,0,.11,-.05);
  stage.box(4.34,.13,1.79,enamel,0,.23,-.05);
  for(const x of [-1.91,1.91])for(const z of [-.7,.60]){
    stage.cylinder(.11,.135,.18,dark,x,.045,z);
    stage.cylinder(.056,.056,.019,brass,x,.307,z);
    stage.box(.065,.006,.010,dark,x,.319,z);
  }
  const columns=[],heads=[];
  for(const x of [-1.67,1.67]){
    stage.box(.56,.15,.72,enamel,x,.37,-.40);
    const column=stage.cylinder(.077,.09,1,steel,x,1,-.43);
    columns.push(column);
    stage.cylinder(.135,.16,.24,brass,x,.52,-.43);
    stage.rod([x,.43,-.41],[x+Math.sign(x)*.38,.32,-.83],.055,enamel);
    stage.rod([x,.84,-.43],[x,.36,.03],.045,enamel);
    heads.push(stage.cylinder(.13,.13,.20,enamel,x,0,-.43));
  }
  const top=new THREE.Group();
  stage.root.add(top);
  function onTop(mesh){top.add(mesh);return mesh;}
  onTop(stage.box(3.65,.19,.31,enamel,0,.12,-.42));
  onTop(stage.box(3.56,.037,.33,brass,0,.224,-.42));
  onTop(stage.rod([0,.018,-.51],[0,0,.21],.082,brass));
  // A partial annular protractor lets the string and the graduation marks share a pivot.
  const arcPoints=(r,start,end)=>Array.from({length:73},(_,i)=>{
    const angle=(start+(end-start)*i/72)*Math.PI/180;
    return [r*Math.sin(angle),-r*Math.cos(angle),-.07];
  });
  const protractor=new THREE.Shape();
  const outer=arcPoints(.84,-95,95),inner=arcPoints(.67,95,-95);
  protractor.moveTo(outer[0][0],outer[0][1]);
  for(const [x,y] of [...outer,...inner])protractor.lineTo(x,y);
  protractor.closePath();
  const plate=new THREE.Mesh(new THREE.ExtrudeGeometry(protractor,{depth:.026,bevelEnabled:false}),
    new THREE.MeshStandardMaterial({color:0xe2d4a9,roughness:.58,metalness:.35}));
  plate.position.z=-.115;
  top.add(plate);
  for(const [r,c] of [[.842,brass],[.67,dark]])onTop(stage.line(arcPoints(r,-95,95),c));
  for(let deg=-90;deg<=90;deg+=5){
    const a=deg*Math.PI/180,r=deg%15===0?.71:.763;
    onTop(stage.line([[r*Math.sin(a),-r*Math.cos(a),-.069],[.83*Math.sin(a),-.83*Math.cos(a),-.069]],dark));
    if(deg%30===0)onTop(stage.label(String(Math.abs(deg))+'°',.995*Math.sin(a),-.995*Math.cos(a),-.07,{size:.115}));
  }
  onTop(stage.rod([-.84,0,-.10],[.84,0,-.10],.024,brass));
  onTop(stage.rod([0,-.67,-.10],[0,0,-.10],.018,brass));
  const dial=onTop(stage.cylinder(.135,.135,.085,brass,0,0,pivotZ));
  dial.rotation.x=Math.PI/2;
  onTop(stage.sphere(.05,dark,0,0,pivotZ+.055));

  const arm=new THREE.Group();
  top.add(arm);
  arm.position.z=pivotZ;
  const cord=stage.cylinder(.009,.009,1,0x444539);
  const chuck=stage.cylinder(.042,.036,.115,dark);
  const bob=stage.sphere(.185,brass);
  bob.material=new THREE.MeshStandardMaterial({color:0xd6a34b,metalness:.61,roughness:.28});
  const ring=stage.cylinder(.184,.184,.022,0x7d6035);
  arm.add(cord,chuck,bob,ring);
  const grip={drag(point,p){
    const deg=Math.atan2(point.x,pivotHeight(p)-point.y)*180/Math.PI;
    stage.edit({angle:Math.max(0,Math.min(90,Math.round(deg*2)/2))});
  },end(){stage.run();},tap(){stage.run();}};
  stage.grip(bob,grip);stage.grip(chuck,grip);stage.grip(ring,grip);

  // The two gate posts straddle the bob in depth.
  stage.box(.72,.09,1.0,enamel,0,.353,.11);
  for(const z of [-.21,.52]){
    stage.box(.135,.76,.12,dark,0,.76,z);
    stage.box(.23,.18,.17,brass,0,1.045,z);
  }
  const beam=stage.rod([0,1.045,-.16],[0,1.045,.47],.012,0xc95f34);
  const gateLamp=stage.sphere(.052,0xc65f32,.27,.422,.47);
  stage.label('PHOTOGATE',0,.46,.75,{size:.11});
  const stopY=length=>.68+(length-.25)*1.3;
  stage.rod([1.67,stopY(.25),-.16],[1.67,stopY(1.5),-.16],.036,brass);
  for(let length=.25;length<=1.5;length+=.25){
    stage.rod([1.67,stopY(length),-.15],[1.80,stopY(length),-.15],.012,dark);
  }
  const stop=stage.sphere(.116,0xaf552c,1.67,0,-.10);
  stage.label('LENGTH',1.67,.61,.12,{size:.1});
  stage.grip(stop,{drag(point){
    const length=Math.max(.25,Math.min(1.5,.25+(point.y-.68)/1.3));
    stage.edit({length:Math.round(length*200)/200});
  }});
  let previousLength=-1;
  return (p,t,sample)=>{
    const height=pivotHeight(p),length=3.5*p.length;
    if(p.length!==previousLength){
      previousLength=p.length;
      stop.position.y=stopY(p.length);
      top.position.y=height;
      for(const column of columns){column.scale.y=height-.32;column.position.y=(height+.32)/2;}
      for(const head of heads)head.position.y=height+.065;
      cord.scale.y=length;cord.position.y=-length/2;
      bob.position.y=ring.position.y=-length;
      chuck.position.y=-length+.199;
      const distance=Math.max(1,(height+.7)/3.55);
      stage.view([2.05*distance,(height*.5)+1.39*distance,6.5*distance],[0,height*.48,.02]);
    }
    arm.rotation.z=sample.theta;
    beam.visible=Math.abs(sample.theta)>.08;
    gateLamp.scale.setScalar(sample.crossings?1.22:1);
  };
}
