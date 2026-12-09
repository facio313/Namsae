// Adjacent triangles on a triangular lattice share the samples at their two
// common vertices. Each vertex picks an offset and an orientation within the
// source photograph. Derivatives come from the continuous UVs, including
// across a cell boundary, so changing the camera angle doesn't flash a coarse mip.
export const groundScanGLSL=`
struct SoilSample { vec3 pigment; vec2 tilt; float roughness; };
vec3 fieldSeed(vec2 p){
  vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1137,.1379));
  h+=dot(h,h.yzx+23.73);
  return fract((h.xxy+h.yzz)*h.zyx);
}
void tileScan(inout SoilSample sampleOut,sampler2D albedo,sampler2D shape,vec2 cell,
              vec2 uv,vec2 dx,vec2 dy,float weight,float layer){
  vec3 seed=fieldSeed(cell);
  float turn=floor(seed.z*4.)*1.57079633;
  mat2 spin=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
  vec2 at=spin*uv+seed.xy;
  vec2 gradientScale=vec2(1.);
  if(layer>=0.){
    // Paired photographs have their own wrapped sixteen-pixel aprons.
    // Keep derivatives continuous across repetitions inside each atlas tile.
    float image=layer>=2.?step(layer-2.,seed.x):layer;
    at=(fract(at)*.96+.02+vec2(image,0.))*vec2(.5,1.);
    gradientScale=vec2(.48,.96);
  }
  vec2 ddx=(spin*dx)*gradientScale,ddy=(spin*dy)*gradientScale;
  vec3 photo=textureGrad(albedo,at,ddx,ddy).rgb;
  vec3 relief=textureGrad(shape,at,ddx,ddy).rgb;
  sampleOut.pigment+=weight*photo;
  sampleOut.tilt+=weight*(transpose(spin)*(relief.rg*2.-1.));
  sampleOut.roughness+=weight*relief.b;
}
SoilSample groundLayer(sampler2D albedo,sampler2D shape,vec2 uv,vec2 dx,vec2 dy,float layer){
  vec2 tile=mat2(1.,0.,-.57735027,1.15470054)*uv*.83;
  vec2 corner=floor(tile),local=fract(tile);
  vec3 weights;
  vec2 a,b,c;
  if(local.x+local.y<1.){
    a=corner;b=a+vec2(1.,0.);c=a+vec2(0.,1.);
    weights=vec3(1.-local.x-local.y,local);
  }else{
    a=corner+1.;b=corner+vec2(0.,1.);c=corner+vec2(1.,0.);
    weights=vec3(local.x+local.y-1.,1.-local.x,1.-local.y);
  }
  weights*=weights;
  weights*=weights;
  weights/=dot(weights,vec3(1.));
  SoilSample s=SoilSample(vec3(0.),vec2(0.),0.);
  if(weights.x>.001)tileScan(s,albedo,shape,a,uv,dx,dy,weights.x,layer);
  if(weights.y>.001)tileScan(s,albedo,shape,b,uv,dx,dy,weights.y,layer);
  if(weights.z>.001)tileScan(s,albedo,shape,c,uv,dx,dy,weights.z,layer);
  return s;
}
SoilSample groundScan(sampler2D albedo,sampler2D shape,vec2 uv,vec2 dx,vec2 dy){
  return groundLayer(albedo,shape,uv,dx,dy,-1.);
}
`;
