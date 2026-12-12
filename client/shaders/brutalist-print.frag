#version 300 es
precision highp float;
in vec2 uv, toLight;
out vec4 color;
uniform sampler2D poster;
uniform float light, shade, motion;
float outline(vec2 coord, vec2 size) {
  float radius = 0.052;
  vec2 q = abs((coord - 0.5) * size) - (size * 0.5 - radius);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}
void main() {
  vec2 size = vec2(textureSize(poster, 0));
  size /= size.x;
  float edge = outline(uv, size);
  float aa = max(0.0004, fwidth(edge));
  float coverage = 1.0 - smoothstep(-aa * 0.55, aa * 0.55, edge);
  float shadow = 0.43 * (1.0 - smoothstep(0.0, 0.055, outline(uv - vec2(.008,.014), size)));
  vec3 rgb = texture(poster, uv).rgb;
  float rim = 1.0 - smoothstep(0.0, 1.05 * aa, -edge);
  float strip = (toLight.x + 0.35 * toLight.y + 0.12) * 5.0;
  float glint = exp(-strip * strip);
  rgb = rgb * shade + glint * (0.065 * light + 0.05 * motion) * vec3(0.78, 0.88, 1.0);
  rgb = mix(rgb, vec3(0.88, 0.89, 0.93), rim * (0.17 + 0.30 * light));
  float alpha = coverage + (1.0 - coverage) * shadow;
  color = vec4(mix(vec3(0.012, 0.013, 0.021), rgb, coverage / max(0.0001, alpha)), alpha);
}
