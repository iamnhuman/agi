#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform vec2 resolution, origin, pointer;
uniform float phase, focus;

// A twisted strip of ruled metal. The changing cross section drives both the
// engraved grooves and their reflections, so they follow the same surface.
void main() {
  vec2 p = (uv - 0.5) * vec2(resolution.x / resolution.y, 1.0) * 2.0;
  p += sin(origin * vec2(0.0008, 0.0011)) * vec2(0.45, -0.21);
  float bend = 1.9 * p.x - 0.66 + 0.32 * sin(phase);
  float swell = 1.12 * p.x + 0.74 * phase;
  float curve = 0.43 * sin(bend) + 0.19 * p.x + 0.075 * sin(swell);
  float slope = 0.817 * cos(bend) + 0.19 + 0.084 * cos(swell);
  float twist = 1.48 * p.x + 0.48 + 0.31 * sin(0.83 * phase - 0.55 * p.x);
  // Project an elliptical cross-section. Its silhouette has a continuous tangent at the narrowest turn.
  float halfWidth = length(vec2(0.327 * cos(twist), 0.074 * sin(twist)));
  float s = (p.y - curve) / halfWidth;
  float mask = 1.0 - smoothstep(1.0 - fwidth(s), 1.0 + fwidth(s), abs(s));
  float face = clamp(s, -0.999, 0.999);
  vec3 normal = normalize(vec3(-slope * face + 0.32 * sin(twist), face, sqrt(1.0 - face * face)));
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), normal);
  vec2 light = (pointer / resolution - 0.5) * vec2(0.34, -0.24);
  light += vec2(0.14, 0.11) * sin(1.7 * p.x - 1.4 * phase);
  float boxDistance = 2.8 * (r.y - 0.54 * r.x - 0.21 - light.y);
  float bladeDistance = 11.0 * (r.x + r.y * 0.29 + 0.31 - light.x);
  float softbox = exp(-boxDistance * boxDistance);
  float blade = exp(-bladeDistance * bladeDistance);
  float grooves = asin(face) * 20.0 + twist * 4.5;
  float ruling = cos(grooves * 6.28318) * (1.0 - smoothstep(0.22, 0.86, fwidth(grooves)));
  vec3 spectrum = 0.54 + 0.46 * cos(vec3(0.28, 2.0, 4.0) + 3.2 * r.y + 1.65 * twist + phase * 0.34);
  vec3 metal = vec3(0.075, 0.091, 0.126) + softbox * mix(vec3(0.58, 0.65, 0.78), spectrum, 0.38);
  metal += blade * vec3(0.52, 0.55, 0.63) + ruling * (0.024 + 0.10 * softbox);
  metal += smoothstep(0.96, 1.0, abs(s)) * vec3(0.30, 0.36, 0.48);
  float halo = exp(-3.5 * abs(p.y - curve + 0.10));
  vec3 ground = mix(vec3(0.026, 0.030, 0.040), vec3(0.082, 0.098, 0.132), halo);
  vec3 scene = mix(ground, metal * 0.88, mask);
  scene *= 1.0 - 0.40 * focus;
  color = vec4(scene, 1.0);
}
