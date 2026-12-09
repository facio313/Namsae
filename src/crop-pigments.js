// The early selections retain recognisable foliage and differ in mature
// fruit colour and habit, including the pale 'First Snow' strawberry.
const earlySelections = {
  lettuce: {
    habit: [.91,1.14,.91],
    colors: { '#799c51':'#97716d','#678f4d':'#827e5f','#96b05f':'#b98b7c','#7fa358':'#90975e','#b9be6e':'#b8a87f' },
  },
  eggplant: {
    habit: [.9,1.1,.9],
    colors: { '#544062':'#95759d','#b49dc6':'#c7acce','#786757':'#88805f' },
  },
  corn: {
    habit: [1.03,.85,1.03],
    colors: { '#e1b34e':'#dacb9a','#edc763':'#eee1b5','#e6bc54':'#e3d2a5','#ce9b47':'#bbab7a','#779c55':'#85a568' },
  },
  carrot: {
    habit: [1.11, 0.83, 1.11],
    colors: { '#e98a3f': '#e8ad54', '#638944': '#77984e', '#518143': '#668c49' },
  },
  tomato: {
    habit: [1.09, 0.81, 1.09],
    colors: { '#c7442c': '#da8245', '#e65d36': '#e4974a', '#d99343': '#d8ad58' },
  },
  pea: {
    habit: [1.16, 0.84, 1.16],
    colors: { '#7ca749': '#9ab454', '#92b752': '#adc666', '#ead9dc': '#f6eada' },
  },
  strawberry: {
    habit: [0.88, 1.07, 0.88],
    colors: { '#d54238': '#e4aa9f', '#de8a69': '#d7bc9c', '#f1c36e': '#ae6f53' },
  },
  pumpkin: {
    habit: [1.03, 0.84, 1.03],
    colors: { '#db873c': '#b7ad62', '#d07b32': '#a5a05a', '#e59041': '#c5b971' },
  },
  lavender: {
    habit: [0.85, 1.05, 0.85],
    colors: { '#9a84b6': '#b28fa9', '#a68ac9': '#c69eb7', '#7f76a6': '#967c9b', '#b49dcc': '#cdb0c4' },
  },
};

const heirloomSelections = {
  pea:{habit:[.92,1.12,.94],colors:{'#7ca749':'#704666','#92b752':'#a16b91','#ead9dc':'#be87c3','#658849':'#596c61'}},
  tomato:{habit:[.85,1.09,.9],colors:{'#c7442c':'#e6b429','#e65d36':'#f3cb4c','#d99343':'#b5a540','#89a357':'#81975c'}},
  pumpkin:{habit:[1.1,.88,1.1],colors:{'#db873c':'#6c9c98','#d07b32':'#51827e','#e59041':'#8eb1aa'}},
};

export function cropSelection(cropId,varietyId='standard'){
  if(varietyId==='early')return earlySelections[cropId]??null;
  if(varietyId==='heirloom')return heirloomSelections[cropId]??null;
  return null;
}
