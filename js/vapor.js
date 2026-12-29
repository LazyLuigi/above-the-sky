// The vapour of the sonic boom: a volumetric cloud, marched step by step, lit by the sun and by the flames.
// Its grain is anchored in the air: the aircraft flies through it, the shock plane tears it off and shreds stay behind.
import { clampValue, smoothStep, lerpValue, waveNoise } from './summit.js';
export async function vapor(R, jets) {
  const { THREE, U, renderer, camera, lightweight, mat, addMesh, pixels } = R.O,
    NB = 96,
    LZ = 74;
  const px = await pixels('noise3d.webp'),
    D = new Uint8Array(NB * NB * NB * 4),
    l_ = 12 * NB; // three noises stored slice by slice
  for (let c = 0; c < 3; c++)
    for (let s = 0; s < NB; s++) {
      const i = Math.floor(s / 12),
        j = s % 12;
      for (let y = 0; y < NB; y++) {
        let a = (((c * 8 + i) * NB + y) * l_ + j * NB) * px.stride,
          b = (s * NB + y) * NB * 4 + c;
        for (let x = 0; x < NB; x++, a += px.stride, b += 4) D[b] = px.data[a];
      }
    }
  const tVolumeNoise = new THREE.Data3DTexture(D, NB, NB, NB);
  tVolumeNoise.format = THREE.RGBAFormat;
  tVolumeNoise.type = THREE.UnsignedByteType;
  tVolumeNoise.wrapS = tVolumeNoise.wrapT = tVolumeNoise.wrapR = THREE.RepeatWrapping;
  tVolumeNoise.magFilter = THREE.LinearFilter;
  tVolumeNoise.minFilter = THREE.LinearMipmapLinearFilter;
  tVolumeNoise.generateMipmaps = true;
  tVolumeNoise.needsUpdate = true;

  const renderTarget = (f, useDepth) =>
      new THREE.WebGLRenderTarget(16, 16, {
        type: THREE.HalfFloatType,
        minFilter: f,
        magFilter: f,
        depthBuffer: useDepth,
        stencilBuffer: false,
      }),
    depthTarget = renderTarget(THREE.NearestFilter, true),
    vaporTarget = renderTarget(THREE.LinearFilter, false),
    depthScene = new THREE.Scene(),
    vaporScene = new THREE.Scene();
  /* distance to the skin, so that the vapour passes in front and behind at the right place */
  for (const j of jets) {
    const g = j.body.geometry,
      o = new THREE.Mesh(
        g,
        mat({
          side: THREE.DoubleSide,
          uniforms: { uM: j.w.uM, uLow: { value: g.userData.lo }, uScale: { value: g.userData.sc } },
          vertexShader: `in vec3 position;uniform mat4 uM;uniform vec3 uLow,uScale;out vec3 vP;void main(){vP=(uM*vec4(uLow+position*uScale,1.)).xyz;gl_Position=projectVertex(vP);}`,
          fragmentShader: `in vec3 vP;void main(){o=vec4(length(vP-uEye));}`,
        })
      );
    o.frustumCulled = false;
    j.depthMesh = o;
    depthScene.add(o);
  }

  const G = `precision highp sampler3D;in vec2 vQ;uniform sampler3D tVolumeNoise;uniform sampler2D tSceneDepth;uniform mat4 uInverseModel;uniform vec4 uCloudParams,uRoll;uniform float uMaxRadius;uniform float uSliceAges[9],uShockAge,uJetZ,uNoiseSeed,uJitter,uStretch,uFlame,uFilmTime;uniform int uN,uLightSteps;
const float ZC=7.42,AP=1.25;
vec3 volumeNoise(vec3 p,float l){return textureLod(tVolumeNoise,p,l).rgb;}
float age(float z){float k=clamp(z/9.,0.,7.99);int i=int(k);return mix(uSliceAges[i],uSliceAges[i+1],k-float(i));}
vec2 rotate2D(vec2 q,float a){float c=cos(a),s=sin(a);return vec2(c*q.x-s*q.y,s*q.x+c*q.y);}
// the rim of the cone is not a circle: petals, changing with the air it crosses
float pt(vec2 l,float r,float za){vec2 d=l/max(r,.2);return textureLod(tVolumeNoise,vec3(d*.115+uNoiseSeed*.17,za*.017),0.).r;}
float erode(float k,float e){return clamp((k-e)/max(1.-e,.05),0.,1.);}
// vapour density at a point, in the aircraft's frame (nose towards -z)
float density(vec3 p,bool detailed){
  float z=p.z;vec2 q=p.xy-vec2(0.,.15);if(z<-4.4||z>${LZ.toFixed(1)})return 0.;float r=length(q),k=0.;if(r>13.)return 0.;
  // each slice of air keeps what the aircraft left there as it passed
  float zq=uJetZ-max(z-ZC,0.),oc=smoothstep(uCloudParams.y,uCloudParams.y+34.,zq)*(1.-smoothstep(uCloudParams.z-24.,uCloudParams.z,zq)),oa=smoothstep(uCloudParams.y-34.,uCloudParams.y,zq)*(1.-smoothstep(uCloudParams.z-24.,uCloudParams.z,zq));if(oa<.004)return 0.;
  vec2 l=rotate2D(q,uRoll.x);float za=uJetZ-z,wingVapor=0.;vec3 a=vec3(l,za)+uNoiseSeed*vec3(17.3,9.1,0.);
  float humidity=textureLod(tVolumeNoise,vec3(.37,uNoiseSeed*.31+.11,(uJetZ-max(z,ZC))*.0131),0.).r,Rm=uCloudParams.x*mix(.60,1.14,humidity)*mix(.24,1.,smoothstep(uCloudParams.y,uCloudParams.y+52.,zq))*(1.+.16*exp(-pow((zq-uCloudParams.y-58.)/8.,2.)));      // the air is not equally humid everywhere: the cloud swells and thins
  float pc=smoothstep(ZC-.34,ZC,z+.10*(textureLod(tVolumeNoise,vec3(l*.17,uJetZ*.003),0.).g-.5));      // passing the shock plane: the cone stops where the wake begins
  if(z<ZC+.05){
    float f=(z-AP)/(ZC-AP);if(f>-.25&&r<Rm+2.5){vec3 n=volumeNoise(a*vec3(.17,.17,.17/uStretch),0.);float w=(n.r-.42)*1.9+(n.b-.5)*.9,e=Rm*f*(.86+.28*pt(l,r,uJetZ-ZC))-r+w*smoothstep(.6,7.,r);
      float c=smoothstep(0.,mix(.30,1.0,smoothstep(1.,8.,r)),e)*smoothstep(-.12,.20,f)*mix(.42,1.,smoothstep(3.6,.3,e))*(.10+.90*f*sqrt(max(f,0.)))*(1.-.32*smoothstep(.86,1.,f))*(1.-pc);   // a cone, sharp at the shock plane, lighter towards the tip
      if(detailed&&c>.002){vec3 m=volumeNoise(a*vec3(.52,.52,.52/uStretch),0.);c=erode(c,(1.-(n.g*.55+m.g*.45))*.60);c*=.62+.9*m.b*n.b;}else c*=.62;k+=c;}
    // veil above the wings and the wing root
    float x=abs(p.x),wingMask=smoothstep(6.9,5.4,x)*smoothstep(.9,1.9,x),zb=-.9+.66*(x-1.2);if(wingMask>.01&&p.y>-.2&&p.y<2.6){vec3 n=volumeNoise(a*vec3(.36,.36,.12/uStretch),0.),m=volumeNoise(a*vec3(.85,.85,.30/uStretch),0.);float h=p.y-.20-.17*max(z-zb,0.),c=wingMask*smoothstep(zb,zb+3.1,z)*smoothstep(zb+6.6-.30*x,zb+2.6,z)*exp(-h*h*(h<0.?18.:2.6));wingVapor=1.25*erode(c,(1.-(n.r*.6+m.g*.4))*.74)*(.55+.9*n.b);}
  }
  if(z>ZC-.40){
    float ag=max(age(z)-uShockAge,0.),s=min(ag*1.9,1.8);if(ag<1.7){vec3 g=volumeNoise(a*.062,0.);if(detailed)a+=(volumeNoise(a*.085+3.1,0.)-.5)*vec3(7.,7.,4.5)*s;vec2 l2=a.xy-uNoiseSeed*vec2(17.3,9.1);r=length(l2);float stretch=mix(4.2,1.,smoothstep(.15,1.,s));vec3 n=volumeNoise(a*vec3(.17,.17,.17/stretch),0.);
      float R1=Rm*(.86+.28*pt(l2,r,za)),e=R1*(1.+.08*s)-r+(n.r-.42)*2.2,an=exp(-pow((r-R1*.80)/(R1*.27),2.)),ma=smoothstep(.45,.78,g.r*.42+n.r*.62),cx=length(vec2(max(abs(p.x)-1.,0.),p.y)),c=smoothstep(0.,.9,e)*(.16+.84*an)*(.46*exp(-ag*21.)+.66*ma*exp(-ag*uCloudParams.w))*smoothstep(.7,3.,cx+.8*(n.g-.5))*pc;   // hot gases hollow out the middle
      if(detailed&&c>.002){vec3 m=volumeNoise(a*vec3(.47,.47,.47/mix(2.4,1.,smoothstep(.1,.8,s))),0.);c=erode(c,(1.-(n.g*.5+m.g*.5))*(.50+.26*min(s,1.)));c*=.6+.95*m.b*n.b;}else c*=.55;k+=c;
      // engine wake, which condenses once it has cooled
      float x=abs(p.x),t=z-13.;if(t>0.&&r<5.){vec2 c2=vec2(max(x-1.*exp(-t*.05),0.),p.y-.05);float w=.42+.030*t+.5*(n.b-.5),d=length(c2+(volumeNoise(a*vec3(.31,.31,.2),0.).rg-.5)*(.5+.05*t));k+=.62*smoothstep(0.,7.,t)*smoothstep(w*1.5,w*.3,d)*(.35+1.1*n.g*n.b)*exp(-ag*1.1);}
    }
  }
  return k*oc+wingVapor*oa;}
// afterburner flames: light emitted along the ray, with the shock disks
vec3 flameLight(vec3 p,float c){float d=length(p.xy-vec2(c,0.)),z=p.z-7.55,L=8.6,u=z/L;if(u<0.||u>1.)return vec3(0);float x=volumeNoise(vec3(p.xy*.35+c,z*.16-uFilmTime*7.),0.).g,w=mix(.41,.07,pow(u,.72))*(.90+.22*x),k=(z-.50)/.90,g=fract(k+.5)-.5,lo=g>0.?1.:.62,b=w*(1.-1.35*abs(g)),di=k>-.5?exp(-pow(d/max(b*.80,.03),2.)*1.2)*exp(-g*g*13.*lo)*exp(-u*2.9):0.;   // shock diamonds, paler and paler
  vec3 e=mix(vec3(1.,.56,.26),mix(vec3(.95,.36,.24),vec3(.40,.25,.60),smoothstep(.20,.75,u)),smoothstep(0.,.22,u))*exp(-pow(d/w,2.)*1.1)*(5.2*exp(-u*9.)+1.05*pow(1.-u,1.5))*(.55+.9*x);return e+vec3(1.,.70,.42)*di*8.5*(.8+.4*x);}
void main(){if(uMode==1)discard;vec2 q=vec2(vQ.x,vQ.y*uL.z)/uL.x;q*=1.+uL.y*dot(q,q);vec3 rw=normalize(transpose(mat3(uV))*vec3(q,-1.)),ro=(uInverseModel*vec4(uEye,1.)).xyz,rd=mat3(uInverseModel)*rw;float tp=texelFetch(tSceneDepth,ivec2(gl_FragCoord.xy),0).r;
  float A=max(dot(rd.xy,rd.xy),1e-5),B=dot(ro.xy,rd.xy),C=dot(ro.xy,ro.xy)-uMaxRadius*uMaxRadius,De=B*B-A*C;if(De<0.)discard;De=sqrt(De);float iz=1./(abs(rd.z)<1e-5?1e-5:rd.z),z0=(-4.4-ro.z)*iz,z1=(${LZ.toFixed(1)}-ro.z)*iz,t0=max(max((-B-De)/A,min(z0,z1)),.05),t1=min(min((-B+De)/A,max(z0,z1)),tp);
  float ji=uJitter<0.?fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))-uJitter):fract(h1(vec3(gl_FragCoord.xy,floor(uJitter)))+uJitter),T=1.;vec3 c=vec3(0),ls=normalize(mat3(uInverseModel)*uSunDirection),hy=mat3(uInverseModel)*vec3(0,1,0);
  // the flames, at their depth
  vec3 flameEmission=vec3(0);float tf=1e9;if(uFlame>.01)for(int s=0;s<2;s++){float cx=s==0?-1.01:1.01;vec2 o2=ro.xy-vec2(cx,0.);float b=dot(o2,rd.xy),h=b*b-A*(dot(o2,o2)-.81);if(h<0.)continue;h=sqrt(h);float a0=(7.55-ro.z)*iz,a1=(16.2-ro.z)*iz,ta=max(max((-b-h)/A,min(a0,a1)),.05),tb=min(min((-b+h)/A,max(a0,a1)),tp);if(tb<=ta)continue;float ds=(tb-ta)/12.;vec3 e=vec3(0);for(int i=0;i<12;i++)e+=flameLight(ro+rd*(ta+ds*(float(i)+ji)),cx);flameEmission+=e*ds;tf=min(tf,.5*(ta+tb));}
  // wing-tip vortices: two tight swirls, too thin for the step size
  float tt[2],to[2];for(int s=0;s<2;s++){tt[s]=1e9;to[s]=0.;vec2 e0=vec2(s==0?-6.60:6.60,.06);float t=-dot(ro.xy-e0,rd.xy)/A;for(int i=0;i<2;i++){float z=ro.z+rd.z*t,b=max(z-3.4,0.);vec3 w=volumeNoise(vec3(.21+float(s)*.4,(uJetZ-z)*.021+uNoiseSeed,(uJetZ-z)*.007),0.)-.5;vec2 e=e0*(1.-.0045*min(b,40.))+w.rg*min(b*.018,.9)+.025*vec2(cos(b*2.3),sin(b*2.3))*min(b*.15,1.);t=-dot(ro.xy-e,rd.xy)/A;e0=mix(e0,e,1.);}
    float z=ro.z+rd.z*t,b=z-3.4;if(b<0.||z>${LZ.toFixed(1)}||t<.05||t>tp)continue;float d=length(ro.xy+rd.xy*t-e0),w=.055+.0075*b,n=volumeNoise(vec3(float(s)*.3,.2,(uJetZ-z)*.09),0.).r;to[s]=(1.-exp(-3.2*exp(-d*d/(w*w))*min(.30/w*.18,1.)*min(1./sqrt(A),3.5)))*(.45+.75*n)*smoothstep(0.,.8,b)*exp(-max(age(z)-uShockAge,0.)*1.5)*smoothstep(uCloudParams.y-34.,uCloudParams.y,uJetZ-b)*(1.-smoothstep(uCloudParams.z,uCloudParams.z+30.,uJetZ-b));tt[s]=t;}
  vec3 sunlight=uS*vec3(.86,1.,1.24),skyAbove=sky(vec3(0,1,0))*1.5+vec3(.02,.03,.05),skyBelow=sky(vec3(0,-1,0))*1.15;float mu=dot(rw,uSunDirection),ph=.86+1.1*pow(max(mu,0.),5.);
  if(t1>t0){float dt=(t1-t0)/float(uN);bool flamePending=true,b0=true,b1=true;float od=0.,nl=0.;for(int i=0;i<96;i++){if(i>=uN||T<.012)break;float t=t0+dt*(float(i)+ji);
    if(flamePending&&t>tf){c+=mix(T,1.,.35)*flameEmission*uFlame*1.8;flamePending=false;}if(b0&&t>tt[0]){c+=T*to[0]*(sunlight*.62+skyAbove*.5);T*=1.-to[0];b0=false;}if(b1&&t>tt[1]){c+=T*to[1]*(sunlight*.62+skyAbove*.5);T*=1.-to[1];b1=false;}
    vec3 p=ro+rd*t;float d=density(p,true);if(d<.006)continue;if(T*d*dt>.010||nl<.5){nl=1.;
    od=0.;float s0=0.;for(int k=0;k<5;k++){if(k>=uLightSteps)break;float s1=k==0?.7:k==1?2.:k==2?4.8:k==3?9.5:17.;od+=density(p+ls*mix(s0,s1,.35+.5*ji),false)*(s1-s0);s0=s1;}}
    float s=.80*exp(-od*.95)+.20*exp(-od*.24),ex=d*.62,a=1.-exp(-ex*dt),h=clamp(.5+.5*dot(p-vec3(0.,.15,0.),hy)/7.,0.,1.);
    vec3 L=sunlight*s*ph*1.22*(1.-.30*exp(-d*3.))+mix(skyBelow,skyAbove,h)*(.62+.38*exp(-od*.3))*1.05;L+=vec3(1.,.46,.24)*uFlame*1.5*exp(-(pow(length(p.xy)/2.6,2.)+pow((p.z-9.)/3.6,2.)));c+=T*a*L;T*=1.-a;}
    if(flamePending&&tf<1e8)c+=mix(T,1.,.35)*flameEmission*uFlame*1.8;if(b0){c+=T*to[0]*(sunlight*.62+skyAbove*.5);T*=1.-to[0];}if(b1){c+=T*to[1]*(sunlight*.62+skyAbove*.5);T*=1.-to[1];}}
  else if(tf<1e8)c+=flameEmission*uFlame*1.8;
  o=vec4(c,1.-T);}`;
  const VV = `in vec3 position;out vec2 vQ;void main(){vValid=1.;vQ=position.xy;gl_Position=vec4(position.xy,.5,1.);}`,
    gP = new THREE.PlaneGeometry(2, 2),
    FL = {
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      depthTest: false,
      depthWrite: false,
    },
    uFilmTime = { value: 0 },
    uJitter = { value: 0 },
    uN = { value: lightweight ? 22 : 44 },
    uLightSteps = { value: lightweight ? 2 : 5 },
    uStretch = { value: 2.6 },
    uSmoothing = { value: 2 };
  jets.forEach((j, i) => {
    const u = (j.v = {
        tVolumeNoise: { value: tVolumeNoise },
        tSceneDepth: { value: depthTarget.texture },
        uInverseModel: j.w.uInverseModel,
        uCloudParams: { value: new THREE.Vector4() },
        uRoll: { value: new THREE.Vector4() },
        uSliceAges: { value: new Array(9).fill(0) },
        uShockAge: { value: 0 },
        uJetZ: { value: 0 },
        uNoiseSeed: { value: i + 1 },
        uMaxRadius: { value: 12 },
        uFlame: { value: 0 },
        uJitter,
        uN,
        uLightSteps,
        uStretch,
        uFilmTime,
      }),
      o = new THREE.Mesh(
        gP,
        mat({ backdrop: true, ...FL, uniforms: u, vertexShader: VV, fragmentShader: G })
      );
    o.frustumCulled = false;
    j.vaporMesh = o;
    vaporScene.add(o);
  });
  const compositeMesh = addMesh(
    gP,
    mat({
      backdrop: true,
      ...FL,
      uniforms: {
        tV: { value: vaporTarget.texture },
        tSceneDepth: { value: depthTarget.texture },
        uSmoothing,
      },
      vertexShader: `in vec3 position;out vec2 vQ;void main(){vValid=1.;vQ=position.xy*.5+.5;gl_Position=vec4(position.xy,.5,1.);}`,
      fragmentShader: `in vec2 vQ;uniform sampler2D tV,tSceneDepth;uniform float uSmoothing;void main(){vec4 c=texture(tV,vQ);if(uSmoothing>1.5){vec2 S=vec2(textureSize(tV,0));ivec2 M=ivec2(S)-1;float d0=texelFetch(tSceneDepth,clamp(ivec2(vQ*S),ivec2(0),M),0).r,s=0.;c=vec4(0.);for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 q=vQ+vec2(i,j)/S;float w=float((2-abs(i))*(2-abs(j)))*(abs(texelFetch(tSceneDepth,clamp(ivec2(q*S),ivec2(0),M),0).r-d0)<.6+.04*d0?1.:0.);c+=w*texture(tV,q);s+=w;}c/=s;}else if(uSmoothing>.5){ivec2 M=textureSize(tV,0)-1,c0=min(ivec2(vQ*vec2(M+1)),M);float d0=texelFetch(tSceneDepth,c0,0).r,s=0.;c=vec4(0.);for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ivec2 p=clamp(c0+ivec2(i,j),ivec2(0),M);float w=float((2-abs(i))*(2-abs(j)))*(abs(texelFetch(tSceneDepth,p,0).r-d0)<.6+.04*d0?1.:0.);c+=w*texelFetch(tV,p,0);s+=w;}c/=s;}if(c.a+dot(c.rgb,vec3(1))<.002)discard;o=c;}`,
    }),
    -2.7
  );
  compositeMesh.visible = false;
  const V = {
    ZC: 7.42,
    scaleFactor: lightweight ? 0.4 : 0.5,
    uN,
    uLightSteps,
    uJitter,
    uStretch,
    uSmoothing,
    compositeMesh,
    LZ,
  };
  /* computes the three clouds in a separate image, then lays it over the aircraft */
  let frameIndex = 0;
  V.renderFrame = (T) => {
    if (!V.frozen) uJitter.value = -((++frameIndex * 0.618034) % 1);
    const activeJets = jets.filter((j) => (j.vaporMesh.visible = j.active));
    compositeMesh.visible = activeJets.length > 0;
    if (!activeJets.length) return;
    const w = Math.max(16, Math.round(U.uResolution.value.x * V.scaleFactor)),
      h = Math.max(16, Math.round(U.uResolution.value.y * V.scaleFactor));
    if (vaporTarget.width !== w || vaporTarget.height !== h) {
      vaporTarget.setSize(w, h);
      depthTarget.setSize(w, h);
    }
    activeJets
      .sort((a, b) => b.D - a.D)
      .forEach((j, k) => {
        j.vaporMesh.renderOrder = k;
      });
    for (const j of jets) j.depthMesh.visible = j.body.visible;
    uFilmTime.value = T;
    const col = renderer.getClearColor(new THREE.Color()),
      al = renderer.getClearAlpha();
    renderer.setClearColor(new THREE.Color(6e4, 6e4, 6e4), 1);
    renderer.setRenderTarget(depthTarget);
    renderer.clear();
    renderer.render(depthScene, camera);
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(vaporTarget);
    renderer.clear();
    renderer.render(vaporScene, camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(col, al);
  };
  return (R.vapor = V);
}
