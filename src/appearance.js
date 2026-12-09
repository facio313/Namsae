export const INTERFACE_THEMES={system:'기기 설정',light:'라이트',dark:'다크'};
const storageKey='namsae.appearance';

export function appearance(onChange, fallback='system'){
  const media=matchMedia('(prefers-color-scheme: dark)');
  let choice=Object.hasOwn(INTERFACE_THEMES,fallback)?fallback:'system';
  try{
    const stored=localStorage.getItem(storageKey);
    if(Object.hasOwn(INTERFACE_THEMES,stored))choice=stored;
  }catch{/* The current tab can still change its appearance without storage. */}
  function apply(){
    const dark=choice==='system'?media.matches:choice==='dark';
    const resolved=dark?'dark':'light';
    document.documentElement.dataset.theme=resolved;
    document.documentElement.style.colorScheme=resolved;
    document.querySelector('meta[name="theme-color"]').content=dark?'#0b241b':'#f8f4ea';
    onChange?.(choice,resolved);
  }
  media.addEventListener('change',apply);
  window.addEventListener('storage',event=>{
    if(event.key!==storageKey)return;
    choice=Object.hasOwn(INTERFACE_THEMES,event.newValue)?event.newValue:'system';
    apply();
  });
  apply();
  return {
    get choice(){return choice;},
    set(value){
      if(!Object.hasOwn(INTERFACE_THEMES,value)||choice===value)return;
      choice=value;
      try{localStorage.setItem(storageKey,value);}catch{/* Session-only preference. */}
      apply();
    }
  };
}
