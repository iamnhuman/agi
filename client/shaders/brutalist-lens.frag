#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D scene;
uniform vec2 resolution, pointer, impact, flow;
uniform float radius, strength, pulse;
void main() {
  float speed = min(1.0, length(flow));
  if (strength < 0.001 && pulse <= 0.0 && speed < 0.002) {
    color = texture(scene, uv);
    return;
  }
  vec2 axis = vec2(1.0, -1.0) / resolution;
  vec2 pixel = vec2(uv.x, 1.0 - uv.y) * resolution;
  vec2 delta = pixel - pointer;
  float d = length(delta) / radius;
  vec2 n = delta / max(length(delta), 0.001);
  float dome = (1.0 - smoothstep(0.0, 1.0, d)) * strength;
  float edge = (d - 0.91) * 12.0;
  float lip = exp(-edge * edge) * strength;
  vec2 impulse = pixel - impact;
  float distanceToImpact = length(impulse);
  vec2 radial = impulse / max(distanceToImpact, 0.001);
  float front = (distanceToImpact / radius - (0.3 + 2.5 * (1.0 - pulse))) * 14.0;
  float wave = exp(-front * front) * pulse;
  // Refraction samples the completed scene, including type and the metal below it.
  vec2 sampleAt = uv - delta * axis * 0.41 * dome + radial * axis * (7.0 * wave);
  vec2 separation = n * axis * (2.9 * lip + 0.95 * dome);
  vec3 rgb = vec3(texture(scene, sampleAt + separation).r,
                  texture(scene, sampleAt).g, texture(scene, sampleAt - separation).b);
  float fresnel = lip * (0.12 + 0.60 * pow(abs(dot(n, vec2(-0.64, -0.77))), 5.0));
  rgb += fresnel * mix(vec3(0.27, 0.45, 0.70), vec3(0.88, 0.71, 0.49), n.x * 0.5 + 0.5);
  rgb = mix(rgb, texture(scene, sampleAt + flow * axis * 9.0).rgb, 0.19 * speed);
  rgb += wave * vec3(0.19, 0.28, 0.36);
  color = vec4(rgb, 1.0);
}
