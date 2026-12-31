/*
 * How the real head coaches look on the sideline: skin tone, a shaved head, a beard, glasses. Names only; anyone not
 * listed gets a plain look. (A coach who was a famous player has his player likeness instead.) Grey hair comes with age.
 */
const names = (s: string) => new Set(s.split(','));
const DARK = names("Al Attles,Randy Ayers,Elgin Baylor,Butch Beard,Bernie Bickerstaff,J.B. Bickerstaff,Chauncey Billups,Tony Brown,Mike Brown,Quinn Buckner,Mack Calvin,M.L. Carr,Butch Carter,Fred Carter,Bill Cartwright,Dwane Casey,Don Chaney,Maurice Cheeks,Doug Christie,Jim Cleamons,Michael Cooper,Tyrone Corbin,Michael Curry,Mel Daniels,Johnny Davis,Larry Drew,Mike Evans,Derek Fisher,David Fizdale,Alvin Gentry,Willie Green,Adrian Griffin,Darvin Ham,Leonard Hamilton,Gar Heard,Lionel Hollins,Bob Hopkins,Melvin Hunt,Lindsey Hunter,Mark Jackson,Stu Jackson,Avery Johnson,Dennis Johnson,Frank Johnson,Magic Johnson,Mitch Johnson,K.C. Jones,Eddie Jordan,Jason Kidd,Bob Lanier,Charles Lee,Gene Littles,Earl Lloyd,Sidney Lowe,John Lucas II,Tyronn Lue,Nate McMillan,Sam Mitchell,Jamahl Mosley,Pete Myers,Kenny Natt,Kevin Ollie,Lloyd Pierce,Terry Porter,Willis Reed,Doc Rivers,Bill Russell,Tom Sanders,Byron Scott,Ray Scott,Brian Shaw,Paul Silas,Stephen Silas,Keith Smart,Isiah Thomas,Reggie Theus,Ed Tapscott,Ime Udoka,Wes Unseld,Wes Unseld Jr.,Jacque Vaughn,Sam Vincent,Darrell Walker,Earl Watson,Lenny Wilkens,Herb Williams,Monty Williams,Mike Woodson,Draff Young");
const TAN = names('Erik Spoelstra,Kaleb Canales,James Borrego,Bill Berry,Ed Gregory,Rolland Todd,David Blatt,Jerry Tarkanian');
const BALD = names('Red Auerbach,Red Holzman,Jack Ramsay,Jerry Tarkanian,Byron Scott,Jacque Vaughn,Keith Smart,Mike Brown,Sam Mitchell,Tom Thibodeau,Chauncey Billups,Chris Finch,Kenny Atkinson,Scott Skiles,Jason Kidd,Al Attles,Monty Williams,Jamahl Mosley,Lloyd Pierce,George Karl,Tony Brown,Lindsey Hunter,Eddie Gottlieb,Earl Watson');
const BEARD = names('P.J. Carlesimo,Joe Mazzulla,Ime Udoka,Gregg Popovich,Mark Daigneault,Darko Rajaković,JJ Redick,Jordi Fernández,Phil Jackson,Paul Silas,Tuomas Iisalo,Tiago Splitter,Lionel Hollins,David Adelman,Mitch Johnson');
const GLASSES = names('Phil Jackson,Larry Brown,Del Harris,Jerry Tarkanian,Jack McKinney,Hubie Brown,Dick Motta,Tex Winter,John Kundla,Eddie Gottlieb,Joe Lapchick,Les Harrison');
const LIGHT_HAIR: Record<string, string> = { 'Will Hardy': '#a5562e', 'Mike Budenholzer': '#a5562e', 'Steve Kerr': '#b08a55', 'Danny Ainge': '#a88150', 'Larry Bird': '#d8b25a', 'Kurt Rambis': '#a88150', 'Paul Westphal': '#a88150', 'Cotton Fitzsimmons': '#c9a765', 'Luke Walton': '#6b4a2b', 'Scott Skiles': '#a88150' };

export interface CoachLikeness { skin: string; hair: string | null; bald: boolean; beard: boolean; glasses: boolean }
export function coachLikeness(name: string): CoachLikeness {
  return { skin: DARK.has(name) ? '#7a5038' : TAN.has(name) ? '#d6aa7b' : '#f1c49a', hair: DARK.has(name) ? '#1b1410' : LIGHT_HAIR[name] ?? null,
    bald: BALD.has(name), beard: BEARD.has(name), glasses: GLASSES.has(name) };
}
