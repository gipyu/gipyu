// A continuous virtual strip-light studio. All highlights track the view,
// including the coarse, curved facets of the aluminium and fan blades.
varying vec3 viewPosition;
varying vec3 viewNormal;
varying vec3 modelPoint;
uniform vec3 paint;
uniform float gloss;
uniform float brightness;
uniform float brush;
uniform float mode;
uniform float focus;
uniform float live;

float strip(float v,float width){
  float a=v/width;
  return exp(-a*a);
}
float hash(vec2 a){
  vec3 p=fract(a.xyx*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
void main(){
  vec3 n=normalize(viewNormal);
  if(!gl_FrontFacing)n=-n;
  vec3 v=normalize(-viewPosition);
  vec3 r=reflect(-v,n);
  vec3 q=modelPoint;
  float nv=max(.0,dot(n,v));
  float fres=pow(1.-nv,3.);
  float top=clamp(n.y*.7+.43,0.,1.);
  float diffuse=.17+.6*max(0.,dot(n,normalize(vec3(-.47,.88,.62))))+.22*top;
  vec3 p=r+viewPosition*vec3(.083,.084,0.);
  float blur=.01+.26*(1.-gloss);
  float light=0.;
  // Long studio flags, one cold reflector on the far edge.
  light+=.55*strip(p.y-.57+p.x*.33,blur+.23);
  light+=.76*strip(p.x+.64-p.y*.26,blur+.082);
  light+=.55*strip(p.y+.81-p.x*.14,blur+.037);
  light+=.98*strip(p.x+.27+p.y*.6,blur+.042);
  light+=.36*strip(p.x-.47+p.y*.74,blur+.095);
  light+=.63*strip(p.x-.87-p.y*.33,blur+.08);
  light+=.83*strip(r.z+.46,blur+.075);
  light+=.19*strip(r.z-.05,blur+.29);
  float edge=strip(p.x-.8+p.y*.3,blur+.16);
  float lines=hash(vec2(floor(q.x*27.),floor(q.y*1355.)))-.5;
  float noise=hash(gl_FragCoord.xy)-.5;
  vec3 ink=paint*(diffuse+brightness*.16);
  vec3 metal=vec3(.92,.952,1.)*light*brightness;
  vec3 col=ink+metal*(.76+.4*fres);
  col+=vec3(.18,.215,.26)*fres*(.38+gloss);
  col+=vec3(.00,.25,.26)*edge*(.1+.5*fres);
  col+=vec3(noise*.52+lines*.48)*brush;
  if(mode==1.){ // milled steel lettering
    float flag=strip(q.x*.53+q.y*1.37+n.x*.6+.46,.31);
    col=vec3(.86,.9,.955)*(.31+.48*diffuse+.28*flag+.15*light)+.09*lines;
    col=mix(col,vec3(.62,.65,.68)*light,smoothstep(.32,.9,1.-nv));
  }
  if(mode==2.){ // blue-green ceramic
    col=vec3(.018,.93,.92)*(.86+.14*live)+.14*vec3(light);
  }
  #ifdef TWIN
  if(mode==3.){ // Sculpted vanes under the two light guides.
    float radial=length(q.xy);
    float cavity=smoothstep(.28,.54,radial)*(1.-smoothstep(.89,1.,radial));
    float vane = clamp((q.z-.289)*10.,.0,1.);
    col*=.16+(.14+.68*vane)*cavity;
    col+=vec3(.7,.82,.94)*(.24*strip(p.y*.38+p.x-.55,.084)+.16*strip(p.x+.12-p.y*.58,.22))*cavity;
    col+=vec3(.005,.23,.235)*smoothstep(.79,1.,radial)*(.42+.44*live);
  }
  if(mode==7.){ // Bead-blasted titanium, lit with a softbox and narrow strip.
    float soft=strip(q.x*.55+q.y*.95+p.x*.66-.34,.7);
    float line=strip(q.x*.77+q.y*1.38+p.x*1.32-.56,.18);
    float bounce = strip(q.y-.52*q.x+p.y*.64-.51,.39);
    col = col*.75+vec3(.89,.932,1.)*(.073+.32*soft+.26*line+.19*bounce);
    col+=vec3(.028*lines+.013*noise);
  }
  if(mode==8.) col=col*vec3(1.18,.73,.47)+vec3(.19,.062,.03);
  if(mode==0.&&q.z>.18&&q.z<.54){
    float spill = strip(length(vec2(abs(q.x)-1.265,q.y))-1.017,.048);
    col+=vec3(.0,.25,.266)*spill*(.78+.22*live);
  }
  #else
  if(mode==3.){ // impeller
    float rim=smoothstep(.76,1.,length(q.xy));
    col*=.9-.51*rim;
    col+=.24*vec3(.85,.92,1.)*strip(p.y*.61+p.x-.46,.096)*(1.-rim*.73);
  }
  #endif
  if(mode==4.){ // radial milling
    vec2 direction=normalize(q.xy+vec2(.0001));
    float sheen=pow(abs(dot(direction,normalize(vec2(-.46,.95)+n.xy*.28))),7.);
    float radius=length(q.xy);
    col=col*.62+.36*sheen+vec3(.028*cos(radius*950.));
  }
  if(mode==5.){col=vec3(.11,.96,.92)*(.74+.26*live);}
  if(mode==6.){col=col*vec3(1.1,.94,.67)+vec3(.23,.154,.058);}
  #ifndef TWIN
  if(mode==0.&&brightness<.1&&q.z>.18){
    // Faint turquoise bounce on the milled inner edges.
    float spill = strip(length(q.xy-vec2(1.265,.0))-1.087,.048);
    col+=vec3(.0,.098,.102)*spill;
  }
  #endif
  col*=focus;
  gl_FragColor=vec4(clamp(col,0.,1.),1.);
}
