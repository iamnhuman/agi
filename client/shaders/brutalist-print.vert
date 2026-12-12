#version 300 es
precision highp float;
layout(location=0) in vec2 corner;
uniform vec2 quad[4], resolution, flow, pointer;
uniform float light;
out vec2 uv, toLight;
void main() {
  uv = corner;
  vec2 p = mix(mix(quad[0], quad[1], uv.x), mix(quad[3], quad[2], uv.x), uv.y);
  // Interior vertices bow under inertia. The perimeter stays on the hit polygon.
  vec2 inner = clamp(uv, 0.0, 1.0);
  float flex = sin(3.14159 * inner.x) * sin(3.14159 * inner.y);
  float span = max(1.0, length(quad[1] - quad[0]));
  toLight = (pointer - p) / span;
  p += (pointer - p) * (0.075 * light * flex / (1.0 + 5.0 * dot(toLight, toLight)));
  p -= flow * flex * min(28.0, span * 0.12);
  gl_Position = vec4(p / resolution * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}
