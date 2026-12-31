// The picture is lit in greys and reds; this turns brightness into navy to sky, and what glows red into the site's
// orange. The same curve made public/lab.webp. For the end of a shader, on the finished colour.
export const GRADE = `vec3 grade(vec3 c){ float l=dot(c,vec3(.3,.59,.11))*1.12, hot=clamp((c.r-max(c.g,c.b))*2.4,0.,1.);
  vec3 a=vec3(.0235,.0392,.1098), b=vec3(.0431,.0706,.1882), m=vec3(.1804,.2588,.4863), s=vec3(.549,.690,.886), w=vec3(.882,.937,1.);
  vec3 g=mix(a,b,clamp(l/.1,0.,1.)); g=mix(g,m,clamp((l-.1)/.24,0.,1.)); g=mix(g,s,clamp((l-.34)/.32,0.,1.)); g=mix(g,w,clamp((l-.66)/.34,0.,1.));
  return mix(g,vec3(1.,.353,.122)*clamp(l*2.+.35,0.,1.)+vec3(.6,.7,.7)*clamp(l*1.2-.55,0.,1.),hot); }`;
