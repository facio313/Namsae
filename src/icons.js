import {createIcons,Sprout,Map,Settings,BookOpen,VolumeX,Volume2,CircleHelp,MapPin,Leaf,ChevronRight,Expand,X,Sun,Cloud,CloudRain,CloudFog,Trees,Waves,Mountain,Coins,Compass,Check,LockKeyhole,NotebookPen,Droplets,Snowflake,Sunrise,House,Camera} from 'lucide';
const icons={Sprout,Map,Settings,BookOpen,VolumeX,Volume2,CircleHelp,MapPin,Leaf,ChevronRight,Expand,X,Sun,Cloud,CloudRain,CloudFog,Trees,Waves,Mountain,Coins,Compass,Check,LockKeyhole,NotebookPen,Droplets,Snowflake,Sunrise,House,Camera};
export function decorate(root=document){createIcons({icons,root});}
export const icon=id=>'<i data-lucide="'+id+'" aria-hidden="true"></i>';
export const regionIcon={meadow:'trees',coast:'waves',highland:'mountain'};
export const weatherIcon={clear:'sun',cloudy:'cloud',mist:'cloud-fog',rain:'cloud-rain',snow:'snowflake'};
