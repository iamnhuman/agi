#version 300 es
precision highp float;
precision highp int;
in vec3 ink;
in float pathT, phase, light, depthCue, highlight, packet;
uniform vec3 weights;
uniform float time, reveal;
uniform int layer;
out vec4 color;
void main() {
  vec3 pigment=ink;
  float alpha;
  float arrival=mix(.20,1.,smoothstep(phase*.28,phase*.28+.70,reveal));
  if (layer<=1) {
    float cycle=fract(pathT*1.48-time*(.26+.10*phase)+phase*3.);
    float trail=exp(-min(cycle,1.-cycle)*14.);
    float outside=1.-smoothstep(.43,.82,pathT);
    float fibre=dot(weights,vec3(.038+.16*outside,.028,.20));
    alpha=layer==0 ? fibre+trail*(.20+weights.z*.19) : dot(weights,vec3(.29,.16,.052));
    alpha+=highlight*.58;
    pigment=mix(ink,vec3(.96,.97,1.),trail*.35+highlight*.34);
  } else {
    vec2 p=2.*gl_PointCoord-1.;
    float d=dot(p,p);
    if (d>1.) discard;
    if (layer==2) {
      float scatter=fract(phase*35.81+pathT*76.17);
      float core=exp(-d*9.);
      alpha=(.055+.37*scatter*scatter+.93*packet)*(.65*core+.26*exp(-d*3.));
      alpha*=dot(weights,vec3(1.15,.44,1.02));
      pigment=mix(ink,vec3(.95,1.,1.),packet*core*.82);
    } else {
      float core=exp(-d*48.);
      float halo=exp(-d*7.);
      alpha=core+.30*halo+.34*highlight*exp(-abs(sqrt(d)-.65)*22.);
      pigment=mix(ink,vec3(.98,.99,1.),.81*core+highlight*.13);
    }
  }
  color=vec4(pigment,clamp(alpha*depthCue*light*arrival,0.,1.));
}
