// A newly emerged 1 cm shoot changes silhouette much sooner than a full
// fruit. Offset the rebuilds between planting sites when a whole bed is sown
// together. The represented age always precedes or equals the saved age.
export function cropVisualAge(growth,seed){
  const g=Math.max(0,Math.min(1,Number(growth)||0));
  if(g===0||g===1)return g;
  const start=g<.30?0:g<.67?.30:.67;
  const interval=g<.30?.015:g<.67?.035:.049;
  return stagger(g,seed,start,interval);
}

// Broad wetland leaves keep unfolding through the bulking stage. Their new
// petioles continue to change the outline of the crown late in the season.
export function mistVisualAge(growth,seed){
  const g=Math.max(0,Math.min(1,Number(growth)||0));
  if(g===0||g===1)return g;
  return g<.80?stagger(g,seed,0,.0175):stagger(g,seed,.80,.033);
}

function stagger(g,seed,start,interval){
  const phase=((seed*0.61803398875)%1+1)%1;
  const mark=Math.floor((g-start)/interval+phase)-phase;
  return Math.max(start,start+mark*interval);
}
