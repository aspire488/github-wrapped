export const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
// The glow is one warped noise field. uKind bends its coordinates, uMask says where it lives, and
// because the mask scales the value before the ramp, edges melt through the whole palette into the base.
// The noise is costly and soft, so FIELD draws it at a quarter of the size and FRAG adds everything sharp.
const HASH = `float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}`;
export const FIELD = `precision highp float;
uniform vec2 uRes; uniform float uT,uFlip; uniform int uKind,uMask;
${HASH}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.62+noise(p*1.9+7.3)*.28+noise(p*3.7+3.1)*.1;}
float field(vec2 p,float t){
 float r=length(p),a=atan(p.y,p.x);vec2 w=p*1.25;
 if(uKind==1)w=vec2(cos(a),sin(a))*2.6+vec2(r*.35,-r*.25);
 if(uKind==2)w=p*vec2(2.7,.5)+vec2(.5*sin(p.y*1.6+t*.3),0.);
 if(uKind==3){float s=r*2.1-t*.15;w=mat2(cos(s),sin(s),-sin(s),cos(s))*p*1.3;}
 vec2 q=vec2(fbm(w+vec2(0.,t*.13)),fbm(w+vec2(5.2,1.3)-t*.11));
 float f=fbm(w+2.6*q+vec2(t*.09,-t*.05));
 if(uKind==4)return .5+.5*sin((r+.9*q.x)*9.-t*1.3);
 return smoothstep(.27,.74,f);}

void main(){
 vec2 uv=gl_FragCoord.xy/uRes,q=uv*2.-1.,p=q*uRes/min(uRes.x,uRes.y);
 float f=field(p,uT),h=(uRes.y>uRes.x?q.y:-q.x)*uFlip,wob=noise(p*1.5+uT*.12)-.5,m=0.;
 if(uMask==1)m=smoothstep(-.08,.42,h+wob*.35);
 if(uMask==2)m=smoothstep(.72,1.12,pow(pow(abs(q.x),4.)+pow(abs(q.y),4.),.25)+wob*.3);
 if(uMask==3)m=smoothstep(.84,1.2,pow(pow(abs(q.x),4.)+pow(abs(q.y),4.),.25)+wob*.16);
 gl_FragColor=vec4(f,clamp(m,0.,1.),0.,1.);}`;

export const FRAG = `precision highp float;
uniform vec2 uRes; uniform float uFade,uProg,uCount,uFrame,uFoot;
uniform vec3 uRamp[6]; uniform sampler2D uText,uShadow,uWin,uField;
${HASH}
vec3 ramp(float v){v=clamp(v,0.,.9999)*5.;vec3 c=uRamp[0];
 for(int i=0;i<5;i++)c=mix(c,uRamp[i+1],smoothstep(0.,1.,clamp(v-float(i),0.,1.)));return c;}

void main(){
 vec2 uv=gl_FragCoord.xy/uRes,fm=texture2D(uField,uv).rg;float f=fm.x,m=fm.y;
 if(uFoot>0.)m*=smoothstep(uFoot*.9,uFoot*2.4,gl_FragCoord.y); // quiet behind the controls
 float v=f*m;
 vec3 c=ramp(v);
 c=mix(c,uRamp[0],.8*texture2D(uShadow,uv).a*smoothstep(0.,.3,v));
 float win=texture2D(uWin,uv).a;
 c=mix(c,ramp(.3+.7*f),win);
 float g=hash(floor(gl_FragCoord.xy*1080./min(uRes.x,uRes.y))+mod(uFrame,61.)*17.3)-.5;
 c+=g*(.035+.15*max(v,win*.8));
 vec4 tx=texture2D(uText,uv);
 c=c*(1.-tx.a)+tx.rgb;
 // Between cards the glow floods in from the edges and opens again like an iris, instead of a dip to black.
 float d=length((uv-.5)*uRes/max(uRes.x,uRes.y)),edge=uFade*.9;
 c=mix(c,ramp(.45+.55*f),smoothstep(edge-.25,edge,d));
 float u=min(uRes.x,uRes.y),e=.045*u,x=(gl_FragCoord.x-e)/(uRes.x-2.*e)*uCount,y=uRes.y-gl_FragCoord.y-e;
 if(x>0.&&x<uCount&&y>0.&&y<.0055*u&&fract(x)>.04&&fract(x)<.96){
  float lum=dot(uRamp[0],vec3(.3,.6,.1));
  c=mix(c,vec3(lum>.45?0.:1.),x<uProg?.95:.3);}
 gl_FragColor=vec4(c,1.);}`;
