#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 cluster;
layout(location=1) in vec3 cloud;
layout(location=2) in vec3 stream;
layout(location=3) in vec3 pigment;
layout(location=4) in vec4 record;
uniform vec2 resolution, center, yaw, pitch, roll;
uniform vec3 weights, sway;
uniform float scale, density, chosen, isolate, time;
uniform int layer;
out vec3 ink;
out float pathT, phase, light, depthCue, highlight, packet;
void main() {
  vec3 p = cluster*weights.x + cloud*weights.y + stream*weights.z;
  p += sway * sin(vec3(1.7*p.y+.92*p.z, 1.54*p.z-1.22*p.x, 1.38*p.x+1.12*p.y));
  float x = yaw.x*p.x+yaw.y*p.z, z = yaw.x*p.z-yaw.y*p.x;
  float y = pitch.x*p.y-pitch.y*z, depth = pitch.y*p.y+pitch.x*z;
  float perspective = 6.0/(6.0-depth);
  vec2 plane = vec2(roll.x*x-roll.y*y,-(roll.y*x+roll.x*y));
  vec2 screen = center+plane*scale*perspective;
  gl_Position = vec4((screen/resolution*2.0-1.0)*vec2(1.,-1.),0.,1.);
  highlight = float(abs(record.x-chosen)<.3);
  light = isolate<0. || abs(record.w-isolate)<.3 ? 1. : .065;
  depthCue = clamp(.77+.27*depth,.22,1.32);
  pathT=record.y; phase=record.z;
  ink = mix(pigment,pigment.gbr,.065+.09*sin(record.z*6.28+record.y*3.2));
  float cycle = fract(record.y*1.48 - time*(.26+.10*phase) + phase*3.);
  float d = min(cycle,1.-cycle);
  packet = exp(-d*d*610.);
  float size = layer==3 ? 9.5+phase*4.+highlight*14. : 1.45+phase*1.4+packet*6.2;
  gl_PointSize=clamp(size*density*perspective,1.,64.);
}
