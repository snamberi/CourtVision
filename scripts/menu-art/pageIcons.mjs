import { PixelGrid } from './pixels.mjs';

/* Small coloured pictures for the rows of a page (16 source pixels), in the same inks as the menu sprites. */
const icons = {
  whistle: ['................','.....sss........','....s...s.......','....s...s.......','..kkkkkkkkkkkkk.','.krrrrrrrrcccclk','krrllrrrrrrrrrrk','krrlkkrrrrrkkkk.','krrrkkrrrrrk....','krrrrrrrrruk....','krrrrrrrrruk....','.krrrrrrruk.....','..kuuuuuuk......','...kkkkkk.......','................','................'],
  target: ['................','.....kkkkkk.....','...kkccccccckk..','..kccrrrrrrcck..','..kcrrccccrrck..','.kcrrccccccrrck.','.kcrccrrrrccrck.','.kcrccrkkrccrck.','.kcrccrkkrccrck.','.kcrccrrrrccrck.','.kcrrccccccrrck.','..kcrrccccrrck..','..kccrrrrrrcck..','...kkcccccckk...','.....kkkkkk.....','................'],
  dream: ['................','.......kk.......','......kook......','......kook......','.....kolook.....','.kkkkkolookkkkk.','.kollllloooooowk','..kolloooooowk..','...kooooooowk...','...koooooooowk..','..koooowkoooowk.','..kooowk.kooowk.','..kowkk...kkowk.','..kkk.......kkk.','................','................'],
  swap: ['................','..........k.....','..........kk....','.kkkkkkkkkktk...','.kttttttttttttk.','.kttttttttttttk.','.kkkkkkkkkktk...','..........kk....','.....kk...k.....','....kwk.........','...kwkkkkkkkkkk.','.kwwwwwwwwwwwwk.','.kwwwwwwwwwwwwk.','...kwkkkkkkkkkk.','....kwk.........','.....kk.........'],
  chart: ['................','.kkkkkkkkkkkkkk.','.kddddddddddddk.','.kddddddddddodk.','.kdddddddddokdk.','.kddddddkkookdk.','.kdddoddkokkkdk.','.kddookdkokodkk.','.kdokkokokkodkk.','.kdkdkkokttktdk.','.kdbbkkkkttkttk.','.kdbbkrrkttkttk.','.kdbbkrrkttkttk.','.kkkkkkkkkkkkkk.','................','................'],
  lineup: ['................','.kkkkkkkkkkkkkk.','.kwwwwwwwwwwwwk.','.kwbbbbccbbbbwk.','.kwbbbcrrcbbbwk.','.kwbbbcrrcbbbwk.','.kwbcbccccbcbwk.','.kwbbcbbbbcbbwk.','.kwbbbccccbbbwk.','.kwobbbbbbbbowk.','.kwbbbbbbbbbbwk.','.kwbbbobbobbbwk.','.kwccccccccccwk.','.kwwwwwwwwwwwwk.','.kkkkkkkkkkkkkk.','................'],
  calendar: ['................','...kk......kk...','..kssk....kssk..','.kkssskkkkssskk.','.krrrrrrrrrrrrk.','.krrrrrrrrrrrrk.','.kkkkkkkkkkkkkk.','.kccccccccccckk.','.kckkckkckkcck..','.kccccccccccck..','.kckkckkcoocck..','.kccccccccoock..','.kckkckkccccck..','.kccccccccccck..','.kkkkkkkkkkkkk..','................'],
  owner: ['................','....kkkkkkkk....','...kuuuuuuuuk...','...kurrrrrruk...','...kurrorrouk...','...kurrrrrruk...','...kurrorrouk...','...kurrrrrruk...','.kkkurrrrrrukkk.','.kwkkkkkkkkkkwk.','.kwkrrrrrrrrkwk.','.kkkuuuuuuuukkk.','...kkkkkkkkkk...','......kssk......','....kkksskkk....','...kskk..kksk...'],
  news: ['................','.kkkkkkkkkkkkk..','.klllllllllllkk.','.klkkkkkkkkklkck','.klkkkkkkkkklkck','.klllllllllllkck','.klbbbbbllllkkck','.klbttcblskslkck','.klbtccbllllkkck','.klbcccblskslkck','.klbbbbbllllkkck','.klllllllllllkck','.klsssslssslkkck','.klllllllllllkk.','.kkkkkkkkkkkkk..','................'],
  dial: ['................','....kkkkkkkk....','..kkssssssskkk..','.ksscccccccssk..','.kscccckccccsk..','kscckcckcckccsk.','ksccccckcccccsk.','ksckcccrcccckcsk','ksccccrrrccccsk.','kscccccrcccccsk.','.kscckcccckccsk.','.ksscccccccssk..','..kkssssssskk...','....kkkkkkkk....','................','................'],
  link: ['................','.........kkkk...','........kttttk..','........kttttk..','...kkkkkkttttk..','..kttttkskkkk...','..kttttkkkk.....','..kttttkskkk....','...kkkkkkssk....','........kkkkkk..','.........koooook','.........kooook.','.........kooook.','..........kkkk..','................','................'],
  ball: ['................','.....kkkkkk.....','...kkoookwwkk...','..kolloookwwwk..','..kllooookwwwk..','.kollooookwwwwk.','.koooooookwwwwk.','.kkkkkkkkkkkkkk.','.kowwwwwwkwwwuk.','.kwwwwwwwkwwuuk.','..kwwwwwwkwwuk..','..kwwwwwwkwuuk..','...kkwwwwkuukk..','.....kkkkkk.....','................','................'],
  shelf: ['................','.kkkkkkkkkkkkkk.','.kddkkkkkddkkdk.','.kdkoooookkook..','.kdkoooookkook..','.kddkoookddkkdk.','.kdddkokdddkkdk.','.kddkoookdkttkk.','.kwwwwwwwwwwwwk.','.kkkkkkkkkkkkkk.','.krkbkokddkcckk.','.krkbkokddkcckk.','.krkbkokddkcckk.','.kwwwwwwwwwwwwk.','.kkkkkkkkkkkkkk.','................'],
  jersey: ['................','...kkk....kkk...','..kcck....kcck..','.krcccckkcccrk..','.krccccccccccrk.','.krccccccccccrk.','.kkkcccccccckkk.','...kccbccbcck...','...kccbbcbcck...','...kccbcbbcck...','...kccbccbcck...','...kcccccccck...','...krrrrrrrrk...','...kkkkkkkkkk...','................','................'],
  wheel: ['................','.....kkkkkk.....','...kkrrkcckkk...','..krrrrkccccok..','..krrrrkccoook..','.kbbrrrkcoooook.','.kbbbbrkoootttk.','.kbbbkkkkktttck.','.kkkkkkkkkkkkkk.','.kwwwkkkkkbbbbk.','.kwwwwrkccobbbk.','.kwwrrrkccccbbk.','..krrrrkccccck..','..krrrrkcccckk..','...kkrrkcckkk...','.....kkkkkk.....'],
  globe: ['................','.....kkkkkk.....','...kkttbbttkk...','..kbtttbbbttbk..','..kbbttbbbbttk..','.kbbbttbbbbbbbk.','.kbbbbttbbttbbk.','.kbbbbbttttttbk.','.kbbbbbbtttttbk.','.ktbbbbbttttbbk.','.kttbbbbbttbbbk.','..kttbbbbtbbbk..','..kttbbbbbbbbk..','...kkbbbbbbkk...','.....kkkkkk.....','................'],
  mail: ['................','................','.kkkkkkkkkkkkkk.','kcccccccccccccck','kkccccccccccccdk','kckkccccccccddck','kccckkccccddccck','kcccccokkocccclk','kccccooroocccclk','kccckcoooockccck','kcckccccccccdcck','kckccccccccccdck','kkcccccccccccckk','.kkkkkkkkkkkkkk.','................','................'],
};
export const pageIconNames = Object.keys(icons);

export function pageIcon(name) {
  const g = new PixelGrid(16, 16);
  g.stamp(icons[name].map(row => row.slice(0, 16)), 0, 0);
  return g;
}
