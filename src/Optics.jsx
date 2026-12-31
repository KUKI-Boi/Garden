import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";

// Keep the focus on nearby plants. Compare depth at each sample to keep distant
// highlights from bleeding across the gardener's silhouette.
export default function Optics() {
  const lens = useMemo(() => {
    const target = new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      depthTexture: new T.DepthTexture(1, 1),
      samples: 2,
    });
    const quad = new T.Scene(),
      view = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const uniforms = {
      picture: { value: target.texture },
      depthMap: { value: target.depthTexture },
      sunUV: { value: new T.Vector3() },
      res: { value: new T.Vector2() },
      planes: { value: new T.Vector2() },
    };
    const material = new T.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 st;
     void main(){ st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `varying vec2 st;
     uniform sampler2D picture,depthMap;
     uniform vec2 res,planes;
     uniform vec3 sunUV;
     float distanceAt(vec2 uv){
       float z=texture2D(depthMap,uv).r;
       return planes.x*planes.y/(planes.y-z*(planes.y-planes.x));
     }
     void main(){
       vec3 center=texture2D(picture,st).rgb;
       float z=distanceAt(st);
       float blur=smoothstep(5.7,28.,z);
       float spread=(.55+blur*2.94)*clamp(res.y/830.,.76,1.5);
       vec3 sum=center;
       float total=1.;
       float shadow=0.;
       vec3 halo=vec3(0.);
       for(int i=0;i<10;i++){
         float t=float(i)*2.399963;
         vec2 axis=vec2(cos(t),sin(t))*sqrt((float(i)+1.)*.1);
         vec2 at=st+axis*spread/res;
         float d=distanceAt(at);
         vec3 sampleColor=texture2D(picture,at).rgb;
         float weight=smoothstep(-.22*z,-.02*z,d-z);
         sum+=sampleColor*weight;total+=weight;
         float diff=z-distanceAt(st+axis*clamp(27./z,2.,11.)/res);
         shadow+=smoothstep(.018,.12,diff)*(1.-smoothstep(.16,.61,diff));
         halo+=max(vec3(0.),min(sampleColor,vec3(4.))-1.35);
       }
       vec3 rgb=mix(center,sum/total,.09+.91*blur);
       rgb*=1.-.077*shadow;
       rgb+=.012*halo;
       vec2 sun=(sunUV.xy-st)*vec2(res.x/res.y,1.);
       float light=exp(-1.19*dot(sun,sun))*sunUV.z;
       float aperture=0.;
       vec3 glow=vec3(0.);
       if(light>.01){
         for(int j=1;j<=12;j++){
           vec2 q=mix(st,sunUV.xy,float(j)*.024);
           float gap=smoothstep(16.,65.,distanceAt(clamp(q,.001,.999)));
           aperture+=gap*(1.-.048*float(j));
           glow+=clamp(texture2D(picture,mix(st,q,.09)).rgb-1.48,0.,3.);
         }
       }
       rgb+=vec3(1.,.68,.34)*light*(.027+.045*aperture)+.008*glow;
       rgb*=mix(vec3(.976,1.,1.041),vec3(1.04,1.01,.98),smoothstep(.17,.93,rgb.g));
       float luminance=dot(rgb,vec3(.2126,.7152,.0722));
       rgb=mix(vec3(luminance),rgb,.91);
       rgb*=mix(vec3(.93,.95,1.),vec3(1.066,1.018,.951),smoothstep(.09,.71,luminance));
       vec2 edge=st-.5;
       rgb*=1.-.46*dot(edge,edge);
       gl_FragColor=vec4(rgb,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`,
    });
    const plane = new T.PlaneGeometry(2, 2);
    quad.add(new T.Mesh(plane, material));
    return {
      target,
      quad,
      view,
      uniforms,
      dispose() {
        target.dispose();
        material.dispose();
        plane.dispose();
      },
    };
  }, []);
  useEffect(() => () => lens.dispose(), [lens]);
  useFrame(({ gl, camera, scene }) => {
    if (
      !gl.extensions.has("EXT_color_buffer_float") ||
      gl.capabilities.maxSamples < 2
    ) {
      gl.render(scene, camera);
      return;
    }
    const { target, quad, view, uniforms: u } = lens;
    const res = gl.getDrawingBufferSize(u.res.value);
    target.setSize(res.x, res.y);
    u.planes.value.set(camera.near, camera.far);
    const sun = u.sunUV.value
      .set(17, 14, -15)
      .normalize()
      .transformDirection(camera.matrixWorldInverse);
    const facing = T.MathUtils.smoothstep(-sun.z, 0.25, 0.78);
    sun
      .applyMatrix4(camera.projectionMatrix)
      .multiplyScalar(0.5)
      .addScalar(0.5);
    sun.z = facing;
    gl.setRenderTarget(target);
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    gl.render(quad, view);
  }, 1);
  return null;
}
