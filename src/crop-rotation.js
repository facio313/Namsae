// Botanical families are used only for the garden's crop rotation rule.
const families = {
  carrot:'미나리과', tomato:'가지과', pea:'콩과', strawberry:'장미과',
  pumpkin:'박과', lettuce:'국화과', eggplant:'가지과', corn:'벼과', lavender:'꿀풀과'
};

export function rotationBonus(previous,next) {
  if(!Object.hasOwn(families,previous)||!Object.hasOwn(families,next)||families[previous]===families[next])return 0;
  return previous==='pea'?12:6;
}
export function cropFamily(cropId) {
  return Object.hasOwn(families,cropId)?families[cropId]:'';
}
