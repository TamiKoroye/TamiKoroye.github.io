shader_type canvas_item;
render_mode unshaded;
// Screen-space fallback for older Compatibility builds. Use ONLY with Environment
// adjustment disabled and a non-HDR (display-referred) canvas; draw below all HUD.
uniform sampler2D screen_tex : hint_screen_texture, repeat_disable, filter_nearest;
uniform sampler2D lut_tex : repeat_disable, filter_linear;
uniform float strength : hint_range(0.0, 1.0) = 1.0;
const float N = 33.0;
vec3 lookup_lut(vec3 c) {
	c = clamp(c, vec3(0.0), vec3(1.0)) * (N - 1.0);
	float b0 = floor(c.b);
	float b1 = min(b0 + 1.0, N - 1.0);
	vec2 uv0 = vec2((b0 * N + c.r + 0.5) / (N * N), (c.g + 0.5) / N);
	vec2 uv1 = vec2((b1 * N + c.r + 0.5) / (N * N), (c.g + 0.5) / N);
	return mix(texture(lut_tex, uv0).rgb, texture(lut_tex, uv1).rgb, fract(c.b));
}
void fragment() {
	vec3 src = texture(screen_tex, SCREEN_UV).rgb;
	COLOR = vec4(mix(src, lookup_lut(src), strength), 1.0);
}
