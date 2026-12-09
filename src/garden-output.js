import {ColorManagement,Matrix3,SRGBColorSpace,Vector3} from 'three';

// Apply the garden's palette in the existing output transform. Linear lighting,
// shadow maps and the intermediate scene buffer keep their original colours.
export const gardenOutput='namsae-garden-srgb';
const srgb=ColorManagement.spaces[SRGBColorSpace];
const chroma=.88;
const [r,g,b]=srgb.luminanceCoefficients.map(weight=>(1-chroma)*weight);
const fromXYZ=new Matrix3().set(
  chroma+r,g,b,
  r,chroma+g,b,
  r,g,chroma+b
).multiply(srgb.fromXYZ);
const toXYZ=fromXYZ.clone().invert();
const primaries=[0,1,2].flatMap(column=>{
  const {x,y,z}=new Vector3().setFromMatrix3Column(toXYZ,column);
  return [x/(x+y+z),y/(x+y+z)];
});

ColorManagement.define({[gardenOutput]:{...srgb,primaries,fromXYZ,toXYZ}});
