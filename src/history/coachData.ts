/*
 * The real head coaches of every NBA (and BAA) team since 1946-47, kept as plain facts: who coached, each team's record
 * under him, and his year of birth. Written by scripts/nba-history/coaches; checked two ways (the season pages of
 * basketball-reference.com against Wikipedia's lists of head coaches) and against every team's win and loss total here.
 *
 * COACHES: "name birth-year tilt[s]". The tilt says whether his teams were better on offence (+) or defence (-) than
 * the league, on a -9 to 9 scale; "s" = they shot clearly more threes than their league did.
 * BENCH: by franchise, "END-year coach W-L W-L ...;" — each entry runs one season per record. A season with more than
 * one coach lists them in order, split by commas. "*" = won the title, "+" = Coach of the Year. A lone year = no team.
 */
export const COACHES =
    "Adam Caporn 1982+0;Adrian Griffin 1974+2;Al Attles 1936+0;Al Barthelme ?+0;Al Bianchi 1932+2;Al Cervi 1917-3;Albert Soar 1914+0;Alex Hannum 1923-3;Allan Bristow " +
    "1951+4;Alvin Gentry 1954+3;Alvin Julian 1901+0;Andrew Levane 1920+1;Andy Phillip 1922+0;Avery Johnson 1965+3;Bernie Bickerstaff 1944+0;Bill Berry ?+0;Bill Bertka " +
    "1927+0;Bill Blair 1942-2;Bill Cartwright 1957-2;Bill Fitch 1932-1;Bill Hanzlik 1957+1;Bill Musselman 1940+0;Bill Russell 1934-3;Bill Sharman 1926-2;Billy Cunningham " +
    "1943-2;Billy Donovan 1965+0;Bob Bass 1929+2;Bob Cousy 1928+4;Bob Feerick 1920+0;Bob Hill 1948+5;Bob Hopkins 1934-2;Bob Kauffman 1946+0;Bob Kloppenburg 1927+0;Bob Lanier " +
    "1948+1;Bob MacKinnon 1927-3;Bob Pettit 1932+1;Bob Staak 1947+0;Bob Weiss 1942+4;Bobby Leonard 1932+2s;Bobby Wanzer 1921-6;Bones McKinney 1919+0;Brad Stevens " +
    "1976-2;Brendan Malone 1935+0;Brett Brown 1961-5;Brian Hill 1947+4;Brian Keefe 1976-1;Brian Shaw 1966+1;Brian Winters 1952-4;Bruce Hale 1918+0;Bucky Buckwalter " +
    "1933+0;Buddy Jeannette 1917+4;Bumper Tormohlen 1937+0;Burl Friddle 1900+0;Butch Beard 1947-5;Butch Carter 1958+2;Butch van Breda Kolff 1922+2;Byron Scott 1961-2;Carl " +
    "Bennett 1915+0;Carl Braun 1927+5;Charles Lee 1984-1;Charles Wolf 1926+7;Charley Eckman 1921+1;Charley Shipp 1913+0;Chauncey Billups 1976-1;Chick Reiser 1914+0;Chris " +
    "Finch 1969-2;Chris Ford 1949+2;Chris Jent 1970+0;Chuck Daly 1930-2;Clair Bee 1896+3;Cliff Barker 1921+0;Cotton Fitzsimmons 1931+2;Curly Armstrong 1918+0;Dan Issel " +
    "1948-2;Danny Ainge 1959+2;Darko Rajaković 1979-2;Darrell Walker 1961+1;Darvin Ham 1973+0;Dave Cowens 1948+3;Dave DeBusschere 1940-6;Dave Joerger 1974-1;Dave MacMillan " +
    "1886-2;Dave Wohl 1949-2;David Adelman 1981+6;David Blatt 1959+4s;David Fizdale 1974-3;Del Harris 1937+2s;Dennis Johnson 1954+1;Derek Fisher 1974-1;Dick Fitzgerald " +
    "1920+0;Dick Harter 1930-1;Dick McGuire 1926+4;Dick Motta 1931+1s;Dick Van Arsdale 1943+1;Dick Versace 1940+5s;Dick Vitale 1939-1;Doc Rivers 1961-1;Dolph Schayes " +
    "1928+0;Don Casey 1937-2;Don Chaney 1946-2;Don Delaney 1936+1;Don Nelson 1940+4;Donnie Walsh 1941+2;Donnis Butcher 1936+2;Doug Christie 1970+2;Doug Collins 1951-2;Doug " +
    "Moe 1938+6;Doxie Moore 1911-3;Draff Young 1942+0;Dusty May 1976+0;Dutch Dehnert 1898+0;Dwane Casey 1957+0;Earl Lloyd 1928+2;Earl Watson 1979+0;Ed Badger 1932+0;Ed " +
    "Gregory 1931+0;Ed Jucker 1916+9;Ed Macauley 1928+3;Ed Sadowski 1915+0;Ed Tapscott 1953+2;Eddie Donovan 1922+3;Eddie Gottlieb 1898+1;Eddie Jordan 1955+3;Elgin Baylor " +
    "1934-3;Eric Musselman 1964+5;Erik Spoelstra 1970-2;Flip Saunders 1955+2;Frank Hamblen 1947+4s;Frank Johnson 1958-1;Frank Layden 1932-6;Frank McGuire 1913+0;Frank Vogel " +
    "1973-5;Fred Carter 1945-1s;Fred Hoiberg 1972-3;Fred Schaus 1925+3;Fred Scolari 1922+0;Gar Heard 1948+0;Garry St. Jean 1950-1;Gene Littles 1943-1;Gene Shue 1931-4s;George " +
    "Irvine 1948-4;George Karl 1951+4;George Lee 1936-5;George Mikan 1924+2;George Senesky 1922+3;Glenn Curtis 1894+0;Grady Lewis 1917+0;Gregg Popovich 1949-3;Harold Olsen " +
    "1895+0;Harry Gallatin 1927+0;Herb Brown 1936+2;Herb Williams 1958+2;Herm Schaefer 1918-3;Honey Russell 1902+0;Howie Schultz 1922+0;Hubie Brown 1933-3;Igor Kokoškov " +
    "1971+0;Ike Duffey 1906+0;Ime Udoka 1977-2;Isiah Thomas 1961+0;J.B. Bickerstaff 1979-3;JJ Redick 1984+2;Jack McCloskey 1925+5;Jack McKinney 1935-2s;Jack McMahon " +
    "1928+2;Jack Ramsay 1925+1;Jack Smiley 1922+0;Jacque Vaughn 1975-2;Jamahl Mosley 1978-7;James Borrego 1977+1;Jason Kidd 1973+0;Jay Triano 1958+4;Jeff Bower 1961+2;Jeff " +
    "Bzdelik 1952-6;Jeff Hornacek 1963+1;Jeff Van Gundy 1962-8;Jerry Colangelo 1939+5;Jerry Reynolds 1944+1s;Jerry Sloan 1942+2;Jerry Tarkanian 1930+0;Jerry West 1938+2;Jim " +
    "Boylan 1955-3;Jim Boylen 1965-3;Jim Brovelli 1942+0;Jim Cleamons 1949-3;Jim Lynam 1941+4;Jim O'Brien 1952-4s;Jim Pollard 1922-1;Jim Todd ?+0;Jimmy Darden 1922+0;Jimmy " +
    "Rodgers 1943+3;Joe Lapchick 1900+3;Joe Mazzulla 1988+3s;Joe Mullaney 1924+0;Joe Prunty 1969+1;John Beilein 1953+1;John Calipari 1959+3;John Carroll 1955+0;John " +
    "Castellani 1926-2;John Kuester 1955+3;John Kundla 1916-2;John Loyer 1964+1;John Lucas II 1953+0;John MacLeod 1937-2;John Wetzel 1944+2;Johnny Bach 1924+3;Johnny Davis " +
    "1955+4;Johnny Egan 1939+6;Johnny Kerr 1932+0;Johnny Logan 1921+0;Johnny McCarthy 1934+0;Jordan Ott 1985-2;Jordi Fernández 1982-4;K.C. Jones 1932+1s;Kaleb Canales " +
    "1978+1;Keith Smart 1964+4;Ken Loeffler 1902+0;Ken Suesens 1916+0;Kenny Atkinson 1967+0;Kenny Natt 1958+2;Kevin Loughery 1940-4;Kevin McHale 1957+3s;Kevin O'Neill " +
    "1957-6;Kevin Ollie 1972+0;Kevin Pritchard 1967+0;Kiki Vandeweghe 1958-3;Kim Hughes 1952-1;Kurt Rambis 1958+1;Larry Bird 1956+4s;Larry Brown 1940-5;Larry Costello " +
    "1931+0;Larry Drew 1958+0;Larry Krystkowiak 1964+3;Larry Staverman 1936+0;Lawrence Frank 1970-3;Lenny Wilkens 1937-2;Leonard Hamilton 1948+2;Les Harrison 1904+3;Lew " +
    "Hayman 1908+0;Lindsey Hunter 1970-1;Lionel Hollins 1953-1;Lloyd Pierce 1976+2;Lon Kruger 1952-2;Luke Walton 1980+0;M.L. Carr 1951+2;Mack Calvin 1947+0;Magic Johnson " +
    "1959+0;Marc Iavaroni 1956+0;Mark Daigneault 1985-4;Mark Jackson 1965+1;Matt Guokas 1944+1;Maurice Cheeks 1956+1;Mel Daniels 1944+0;Melvin Hunt 1969+0;Micah Nori " +
    "1974+0;Michael Cooper 1956+0;Michael Curry 1968-1;Michael Malone 1971+5;Mike Brown 1970+0;Mike Budenholzer 1969-1;Mike D'Antoni 1951+6s;Mike Dunlap 1957+1;Mike Dunleavy " +
    "1954-1;Mike Evans 1955+0;Mike Farmer 1936+0;Mike Fratello 1947-1;Mike Miller 1964-1;Mike Montgomery 1947-1s;Mike Schuler 1940-1;Mike Todorovich 1923-3;Mike Woodson " +
    "1958+3;Mitch Johnson 1986+1;Monty Williams 1971+1;Morris McHone 1943+3;Murray Mendenhall 1898-3;Nat Hickey 1902+0;Nate Bjorkgren 1975+0;Nate McMillan 1964+4;Neil Cohalan " +
    "1906+0;Neil Johnston 1929-5;Nick Nurse 1967-1;P.J. Carlesimo 1949-5;Pat Riley 1945-2;Paul Birch 1910+0;Paul Seymour 1928+1;Paul Silas 1943+0;Paul Westhead 1939+1;Paul " +
    "Westphal 1950+5s;Pete Myers 1963+0;Phil Jackson 1945+2;Phil Johnson 1941+2;Philip Brownstein 1906+0;Philip Sachs 1902+0;Quin Snyder 1966-1;Quinn Buckner 1954-2;Randy " +
    "Ayers 1956-3;Randy Pfund 1951+1;Randy Wittman 1959-4;Ray Scott 1938+1;Red Auerbach 1917-6;Red Holzman 1920-1;Red Rocha 1923-1;Reggie Theus 1957+2;Rex Hughes " +
    "1938-2;Richie Adubato 1937-2;Richie Guerin 1932+3;Rick Adelman 1946+1;Rick Carlisle 1959+1;Rick Pitino 1952-1s;Robert Morris 1902+0;Robert Rolfe 1908+0;Rod Thorn " +
    "1941+1;Roger Potter 1907+0;Rolland Todd 1934+1;Ron Rothstein 1942-7;Roy Clifford 1900+0;Roy Rubin 1925-2;Rudy Tomjanovich 1948+2s;Ryan Saunders 1986+1;Sam Mitchell " +
    "1963+5;Sam Vincent 1963-1;Scott Brooks 1965+2;Scott Skiles 1964-7;Scotty Robertson 1930-3;Sean Sweeney 1984+0;Sidney Lowe 1960-2;Slater Martin 1925+0;Stan Albeck " +
    "1931+4;Stan Van Gundy 1959-2s;Stephen Silas 1973+0;Steve Clifford 1961-4;Steve Kerr 1965+1;Steve Nash 1974+5;Stu Inman 1926+1;Stu Jackson 1955+0s;Tates Locke " +
    "1937+0;Taylor Jenkins 1984-3;Terry Dischinger 1940+0;Terry Porter 1963+7;Terry Stotts 1957+5;Tex Winter 1922-1;Tiago Splitter 1985-2;Tim Floyd 1954-6;Tom Barrise " +
    "1954+0;Tom Heinsohn 1934-3;Tom Marshall 1931+4;Tom Nissalke 1932+4;Tom Sanders 1938-1;Tom Thibodeau 1958-1;Tony Barone 1946+4;Tony Brown 1960+1;Tony DiLeo 1955+0;Tuomas " +
    "Iisalo 1982+0;Tyrone Corbin 1962+3;Tyronn Lue 1977+3;Vince Boryla 1927+4;Vinny Del Negro 1966+0;Wah Wah Jones 1926+0;Walt Budko 1925+0;Wes Unseld 1946-1;Wes Unseld Jr. " +
    "1975+1;Will Hardy 1988+5;Willie Green 1981+0;Willis Reed 1942-1";

/** Who runs the bench in 2026-27, a season still being played (Washington's is an interim). */
export const BENCH_NOW =
    "ATL Quin Snyder;BOS Joe Mazzulla;BRK Jordi Fernández;CHI Tiago Splitter;CHO Charles Lee;CLE Kenny Atkinson;DAL Dusty May;DEN David Adelman;DET J.B. Bickerstaff;GSW Steve " +
    "Kerr;HOU Ime Udoka;IND Rick Carlisle;LAC Tyronn Lue;LAL JJ Redick;MEM Tuomas Iisalo;MIA Erik Spoelstra;MIL Taylor Jenkins;MIN Chris Finch;NOP Jamahl Mosley;NYK Mike " +
    "Brown;OKC Mark Daigneault;ORL Sean Sweeney;PHI Nick Nurse;PHO Jordan Ott;POR Micah Nori;SAC Doug Christie;SAS Mitch Johnson;TOR Darko Rajaković;UTA Will Hardy;WAS Adam " +
    "Caporn";

/** Older abbreviations of today's franchises. */
export const FRANCHISE_ABBR = "GSW PHW SFW;DET FTW;LAL MNL;SAC ROC CIN KCO KCK;PHI SYR;ATL TRI MLH STL;WAS CHP CHZ BAL CAP WSB;HOU SDR;OKC SEA;LAC BUF SDC;UTA NOJ;BRK NYN NJN;CHO CHH CHA;MEM VAN;NOP " +
    "NOH NOK";

export const BENCH: Record<string, string> = {
  AND: "1950 Howie Schultz 21-14, Ike Duffey 1-2, Doxie Moore 15-11;1951",
  ATL: "1950 Roger Potter 1-4, Red Auerbach 28-31;1951 Dave MacMillan 9-14, Johnny Logan 2-1, Mike Todorovich 14-28;1952 Doxie Moore 17-49;1953 Andrew Levane 27-44;1954 Andrew " +
    "Levane 11-35, Red Holzman 10-16;1955 Red Holzman 26-46 33-39;1957 Red Holzman 14-19, Slater Martin 5-3, Alex Hannum 15-16;1958 Alex Hannum 41-31*;1959 Andy Phillip 6-4, " +
    "Ed Macauley 43-19;1960 Ed Macauley 46-29;1961 Paul Seymour 51-28;1962 Paul Seymour 5-9, Andrew Levane 20-40, Bob Pettit 4-2;1963 Harry Gallatin 48-32+ 46-34;1965 Harry " +
    "Gallatin 17-16, Richie Guerin 28-19;1966 Richie Guerin 36-44 39-42 56-26+ 48-34 48-34 36-46 36-46;1973 Cotton Fitzsimmons 46-36 35-47 31-51;1976 Cotton Fitzsimmons " +
    "28-46, Bumper Tormohlen 1-7;1977 Hubie Brown 31-51 41-41+ 46-36 50-32;1981 Hubie Brown 31-48, Mike Fratello 0-3;1982 Kevin Loughery 42-40 43-39;1984 Mike Fratello 40-42 " +
    "34-48 50-32+ 57-25 50-32 52-30 41-41;1991 Bob Weiss 43-39 38-44 43-39;1994 Lenny Wilkens 57-25+ 42-40 46-36 56-26 50-32 31-19 28-54;2001 Lon Kruger 25-57 33-49;2003 Lon " +
    "Kruger 11-16, Terry Stotts 24-31;2004 Terry Stotts 28-54;2005 Mike Woodson 13-69 26-56 30-52 37-45 47-35 53-29;2011 Larry Drew 44-38 40-26 44-38;2014 Mike Budenholzer " +
    "38-44 60-22+ 48-34 43-39 24-58;2019 Lloyd Pierce 29-53 20-47;2021 Lloyd Pierce 14-20, Nate McMillan 27-11;2022 Nate McMillan 43-39;2023 Nate McMillan 29-30, Joe Prunty " +
    "2-0, Quin Snyder 10-11;2024 Quin Snyder 36-46 40-42 46-36",
  BLB: "1948 Buddy Jeannette 28-20* 29-31 25-43;1951 Buddy Jeannette 14-23, Walt Budko 10-19;1952 Fred Scolari 12-27, Chick Reiser 8-19;1953 Chick Reiser 0-3, Clair Bee " +
    "16-51;1954 Clair Bee 16-56;1955 Clair Bee 2-9, Al Barthelme 1-2;1956",
  BOS: "1947 Honey Russell 22-38 20-28;1949 Alvin Julian 25-35 22-46;1951 Red Auerbach 39-30 39-27 46-25 42-30 36-36 39-33 44-28* 49-23 52-20* 59-16* 57-22* 60-20* 58-22* 59-21* " +
    "62-18*+ 54-26*;1967 Bill Russell 60-21 54-28* 48-34*;1970 Tom Heinsohn 34-48 44-38 56-26 68-14+ 56-26* 60-22 54-28* 44-38;1978 Tom Heinsohn 11-23, Tom Sanders 21-27;1979 " +
    "Tom Sanders 2-12, Dave Cowens 27-41;1980 Bill Fitch 61-21+ 62-20* 63-19 56-26;1984 K.C. Jones 62-20* 63-19 67-15* 59-23 57-25;1989 Jimmy Rodgers 42-40 52-30;1991 Chris " +
    "Ford 56-26 51-31 48-34 32-50 35-47;1996 M.L. Carr 33-49 15-67;1998 Rick Pitino 36-46 19-31 35-47;2001 Rick Pitino 12-22, Jim O'Brien 24-24;2002 Jim O'Brien 49-33 " +
    "44-38;2004 Jim O'Brien 22-24, John Carroll 14-22;2005 Doc Rivers 45-37 33-49 24-58 66-16* 62-20 50-32 56-26 39-27 41-40;2014 Brad Stevens 25-57 40-42 48-34 53-29 55-27 " +
    "49-33 48-24 36-36;2022 Ime Udoka 51-31;2023 Joe Mazzulla 57-25 64-18* 61-21 56-26+",
  BRK: "1977 Kevin Loughery 22-60 24-58 37-45 34-48;1981 Kevin Loughery 12-23, Bob MacKinnon 12-35;1982 Larry Brown 44-38;1983 Larry Brown 47-29, Bill Blair 2-4;1984 Stan Albeck " +
    "45-37 42-40;1986 Dave Wohl 39-43 24-58;1988 Dave Wohl 2-13, Bob MacKinnon 10-29, Willis Reed 7-21;1989 Willis Reed 26-56;1990 Bill Fitch 17-65 26-56 40-42;1993 Chuck " +
    "Daly 43-39 45-37;1995 Butch Beard 30-52 30-52;1997 John Calipari 26-56 43-39;1999 John Calipari 3-17, Don Casey 13-17;2000 Don Casey 31-51;2001 Byron Scott 26-56 52-30 " +
    "49-33;2004 Byron Scott 22-20, Lawrence Frank 25-15;2005 Lawrence Frank 42-40 49-33 41-41 34-48 34-48;2010 Lawrence Frank 0-16, Tom Barrise 0-2, Kiki Vandeweghe " +
    "12-52;2011 Avery Johnson 24-58 22-44;2013 Avery Johnson 14-14, P.J. Carlesimo 35-19;2014 Jason Kidd 44-38;2015 Lionel Hollins 38-44;2016 Lionel Hollins 10-27, Tony Brown " +
    "11-34;2017 Kenny Atkinson 20-62 28-54 42-40;2020 Kenny Atkinson 28-34, Jacque Vaughn 7-3;2021 Steve Nash 48-24 44-38;2023 Steve Nash 2-5, Jacque Vaughn 43-32;2024 Jacque " +
    "Vaughn 21-33, Kevin Ollie 11-17;2025 Jordi Fernández 26-56 20-62",
  CHI: "1967 Johnny Kerr 33-48+ 29-53;1969 Dick Motta 33-49 39-43 51-31+ 57-25 51-31 54-28 47-35 24-58;1977 Ed Badger 44-38 40-42;1979 Larry Costello 20-36, Scotty Robertson " +
    "11-15;1980 Jerry Sloan 30-52 45-37;1982 Jerry Sloan 19-32, Phil Johnson 0-1, Rod Thorn 15-15;1983 Paul Westhead 28-54;1984 Kevin Loughery 27-55 38-44;1986 Stan Albeck " +
    "30-52;1987 Doug Collins 40-42 50-32 47-35;1990 Phil Jackson 55-27 61-21* 67-15* 57-25* 55-27 47-35 72-10*+ 69-13* 62-20*;1999 Tim Floyd 13-37 17-65 15-67;2002 Tim Floyd " +
    "4-21, Bill Berry 0-2, Bill Cartwright 17-38;2003 Bill Cartwright 30-52;2004 Bill Cartwright 4-10, Pete Myers 0-2, Scott Skiles 19-47;2005 Scott Skiles 47-35 41-41 " +
    "49-33;2008 Scott Skiles 9-16, Pete Myers 0-1, Jim Boylan 24-32;2009 Vinny Del Negro 41-41 41-41;2011 Tom Thibodeau 62-20+ 50-16 45-37 48-34 50-32;2016 Fred Hoiberg 42-40 " +
    "41-41 27-55;2019 Fred Hoiberg 5-19, Jim Boylen 17-41;2020 Jim Boylen 22-43;2021 Billy Donovan 31-41 46-36 40-42 39-43 39-43 31-51",
  CHO: "1989 Dick Harter 20-62;1990 Dick Harter 8-32, Gene Littles 11-31;1991 Gene Littles 26-56;1992 Allan Bristow 31-51 44-38 41-41 50-32 41-41;1997 Dave Cowens 54-28 " +
    "51-31;1999 Dave Cowens 4-11, Paul Silas 22-13;2000 Paul Silas 49-33 46-36 44-38;2003;2005 Bernie Bickerstaff 18-64 26-56 33-49;2008 Sam Vincent 32-50;2009 Larry Brown " +
    "35-47 44-38;2011 Larry Brown 9-19, Paul Silas 25-29;2012 Paul Silas 7-59;2013 Mike Dunlap 21-61;2014 Steve Clifford 43-39 33-49 48-34 36-46 36-46;2019 James Borrego " +
    "39-43 23-42 33-39 43-39;2023 Steve Clifford 27-55 21-61;2025 Charles Lee 19-63 44-38",
  CHS: "1947 Harold Olsen 39-22 28-20;1949 Harold Olsen 28-21, Philip Brownstein 10-1;1950 Philip Brownstein 40-28;1951",
  CLE: "1971 Bill Fitch 15-67 23-59 32-50 29-53 40-42 49-33+ 43-39 43-39 30-52;1980 Stan Albeck 37-45;1981 Bill Musselman 25-46, Don Delaney 3-8;1982 Don Delaney 4-11, Bob " +
    "Kloppenburg 0-3, Chuck Daly 9-32, Bill Musselman 2-21;1983 Tom Nissalke 23-59 28-54;1985 George Karl 36-46;1986 George Karl 25-42, Gene Littles 4-11;1987 Lenny Wilkens " +
    "31-51 42-40 57-25 42-40 33-49 57-25 54-28;1994 Mike Fratello 47-35 43-39 47-35 42-40 47-35 22-28;2000 Randy Wittman 32-50 30-52;2002 John Lucas II 29-53;2003 John Lucas " +
    "II 8-34, Keith Smart 9-31;2004 Paul Silas 35-47;2005 Paul Silas 34-30, Brendan Malone 8-10;2006 Mike Brown 50-32 50-32 45-37 66-16+ 61-21;2011 Byron Scott 19-63 21-45 " +
    "24-58;2014 Mike Brown 33-49;2015 David Blatt 53-29;2016 David Blatt 30-11, Tyronn Lue 27-14*;2017 Tyronn Lue 51-31 50-32;2019 Tyronn Lue 0-6, Larry Drew 19-57;2020 John " +
    "Beilein 14-40, J.B. Bickerstaff 5-6;2021 J.B. Bickerstaff 22-50 44-38 51-31 48-34;2025 Kenny Atkinson 64-18+ 52-30",
  CLR: "1947 Dutch Dehnert 17-20, Roy Clifford 13-10;1948",
  DAL: "1981 Dick Motta 15-67 28-54 38-44 43-39 44-38 44-38 55-27;1988 John MacLeod 53-29 38-44;1990 John MacLeod 5-6, Richie Adubato 42-29;1991 Richie Adubato 28-54 22-60;1993 " +
    "Richie Adubato 2-27, Gar Heard 9-44;1994 Quinn Buckner 13-69;1995 Dick Motta 36-46 26-56;1997 Jim Cleamons 24-58;1998 Jim Cleamons 4-12, Don Nelson 16-50;1999 Don Nelson " +
    "19-31 40-42 53-29 57-25 60-22 52-30;2005 Don Nelson 42-22, Avery Johnson 16-2;2006 Avery Johnson 60-22+ 67-15 51-31;2009 Rick Carlisle 50-32 55-27 57-25* 36-30 41-41 " +
    "49-33 50-32 42-40 33-49 24-58 33-49 43-32 42-30;2022 Jason Kidd 52-30 38-44 50-32 39-43 26-56",
  DEN: "1977 Larry Brown 50-32 48-34;1979 Larry Brown 28-25, Donnie Walsh 19-10;1980 Donnie Walsh 30-52;1981 Donnie Walsh 11-20, Doug Moe 26-25;1982 Doug Moe 46-36 45-37 38-44 " +
    "52-30 47-35 37-45 54-28+ 44-38 43-39;1991 Paul Westhead 20-62 24-58;1993 Dan Issel 36-46 42-40;1995 Dan Issel 18-16, Gene Littles 3-13, Bernie Bickerstaff 20-12;1996 " +
    "Bernie Bickerstaff 35-47;1997 Bernie Bickerstaff 4-9, Dick Motta 17-52;1998 Bill Hanzlik 11-71;1999 Mike D'Antoni 14-36;2000 Dan Issel 35-47 40-42;2002 Dan Issel 9-17, " +
    "Mike Evans 18-38;2003 Jeff Bzdelik 17-65 43-39;2005 Jeff Bzdelik 13-15, Michael Cooper 4-10, George Karl 32-8;2006 George Karl 44-38 45-37 50-32 54-28 53-29 50-32 38-28 " +
    "57-25+;2014 Brian Shaw 36-46;2015 Brian Shaw 20-39, Melvin Hunt 10-13;2016 Michael Malone 33-49 40-42 46-36 54-28 46-27 47-25 48-34 53-29* 57-25;2025 Michael Malone " +
    "47-32, David Adelman 3-0;2026 David Adelman 54-28",
  DET: "1949 Carl Bennett 0-6, Curly Armstrong 22-32;1950 Murray Mendenhall 40-28 32-36;1952 Paul Birch 29-37 36-33 40-32;1955 Charley Eckman 43-29 37-35 34-38;1958 Charley " +
    "Eckman 9-16, Red Rocha 24-23;1959 Red Rocha 28-44;1960 Red Rocha 13-21, Dick McGuire 17-24;1961 Dick McGuire 34-45 37-43 34-46;1964 Charles Wolf 23-57;1965 Charles Wolf " +
    "2-9, Dave DeBusschere 29-40;1966 Dave DeBusschere 22-58;1967 Dave DeBusschere 28-45, Donnis Butcher 2-6;1968 Donnis Butcher 40-42;1969 Donnis Butcher 10-12, Paul Seymour " +
    "22-38;1970 Butch van Breda Kolff 31-51 45-37;1972 Butch van Breda Kolff 6-4, Terry Dischinger 0-2, Earl Lloyd 20-50;1973 Earl Lloyd 2-5, Ray Scott 38-37;1974 Ray Scott " +
    "52-30+ 40-42;1976 Ray Scott 17-25, Herb Brown 19-21;1977 Herb Brown 44-38;1978 Herb Brown 9-15, Bob Kauffman 29-29;1979 Dick Vitale 30-52;1980 Dick Vitale 4-8, Richie " +
    "Adubato 12-58;1981 Scotty Robertson 21-61 39-43 37-45;1984 Chuck Daly 49-33 46-36 46-36 52-30 54-28 63-19* 59-23* 50-32 48-34;1993 Ron Rothstein 40-42;1994 Don Chaney " +
    "20-62 28-54;1996 Doug Collins 46-36 54-28;1998 Doug Collins 21-24, Alvin Gentry 16-21;1999 Alvin Gentry 29-21;2000 Alvin Gentry 28-30, George Irvine 14-10;2001 George " +
    "Irvine 32-50;2002 Rick Carlisle 50-32+ 50-32;2004 Larry Brown 54-28* 54-28;2006 Flip Saunders 64-18 53-29 59-23;2009 Michael Curry 39-43;2010 John Kuester 27-55 " +
    "30-52;2012 Lawrence Frank 25-41 29-53;2014 Maurice Cheeks 21-29, John Loyer 8-24;2015 Stan Van Gundy 32-50 44-38 37-45 39-43;2019 Dwane Casey 41-41 20-46 20-52 23-59 " +
    "17-65;2024 Monty Williams 14-68;2025 J.B. Bickerstaff 44-38 60-22",
  DNN: "1950 Jimmy Darden 11-51;1951",
  DTF: "1947 Glenn Curtis 12-22, Philip Sachs 8-18;1948",
  GSW: "1947 Eddie Gottlieb 35-25* 27-21 28-32 26-42 40-26 33-33 12-57 29-43 33-39;1956 George Senesky 45-27* 37-35 37-35;1959 Al Cervi 32-40;1960 Neil Johnston 49-26 46-33;1962 " +
    "Frank McGuire 49-31;1963 Bob Feerick 31-49;1964 Alex Hannum 48-32+ 17-63 35-45;1967 Bill Sharman 44-37 43-39;1969 George Lee 41-41;1970 George Lee 22-30, Al Attles " +
    "8-22;1971 Al Attles 41-41 51-31 47-35 44-38 48-34* 59-23 46-36 43-39 38-44;1980 Al Attles 18-43, Johnny Bach 6-15;1981 Al Attles 39-43 45-37 30-52;1984 Johnny Bach 37-45 " +
    "22-60 30-52;1987 George Karl 42-40;1988 George Karl 16-48, Ed Gregory 4-14;1989 Don Nelson 43-39 37-45 44-38 55-27+ 34-48 50-32;1995 Don Nelson 14-31, Bob Lanier " +
    "12-25;1996 Rick Adelman 36-46 30-52;1998 P.J. Carlesimo 19-63 21-29;2000 P.J. Carlesimo 6-21, Garry St. Jean 13-42;2001 Dave Cowens 17-65;2002 Dave Cowens 8-15, Brian " +
    "Winters 13-46;2003 Eric Musselman 38-44 37-45;2005 Mike Montgomery 34-48 34-48;2007 Don Nelson 42-40 48-34 29-53 26-56;2011 Keith Smart 36-46;2012 Mark Jackson 23-43 " +
    "47-35 51-31;2015 Steve Kerr 67-15* 73-9+ 67-15* 58-24* 57-25 15-50 39-33 53-29* 44-38 46-36 48-34 37-45",
  HOU: "1968 Jack McMahon 15-67 37-45;1970 Jack McMahon 9-17, Alex Hannum 18-38;1971 Alex Hannum 40-42;1972 Tex Winter 34-48;1973 Tex Winter 17-30, Johnny Egan 16-19;1974 Johnny " +
    "Egan 32-50 41-41 40-42;1977 Tom Nissalke 49-33+ 28-54 47-35;1980 Del Harris 41-41 40-42 46-36 14-68;1984 Bill Fitch 29-53 48-34 51-31 42-40 46-36;1989 Don Chaney 45-37 " +
    "41-41 52-30+;1992 Don Chaney 26-26, Rudy Tomjanovich 16-14;1993 Rudy Tomjanovich 55-27 58-24* 47-35* 48-34 57-25 41-41 31-19 34-48 45-37 28-54 43-39;2004 Jeff Van Gundy " +
    "45-37 51-31 34-48 52-30;2008 Rick Adelman 55-27 53-29 42-40 43-39;2012 Kevin McHale 34-32 45-37 54-28 56-26;2016 Kevin McHale 4-7, J.B. Bickerstaff 37-34;2017 Mike " +
    "D'Antoni 55-27+ 65-17 53-29 44-28;2021 Stephen Silas 17-55 20-62 22-60;2024 Ime Udoka 41-41 52-30 52-30",
  IND: "1977 Bobby Leonard 36-46 31-51 38-44 37-45;1981 Jack McKinney 44-38+ 35-47 20-62 26-56;1985 George Irvine 22-60 26-56;1987 Jack Ramsay 41-41 38-44;1989 Jack Ramsay 0-7, " +
    "Mel Daniels 0-2, George Irvine 6-14, Dick Versace 22-31;1990 Dick Versace 42-40;1991 Dick Versace 9-16, Bob Hill 32-25;1992 Bob Hill 40-42 41-41;1994 Larry Brown 47-35 " +
    "52-30 52-30 39-43;1998 Larry Bird 58-24+ 33-17 56-26;2001 Isiah Thomas 41-41 42-40 48-34;2004 Rick Carlisle 61-21 44-38 41-41 35-47;2008 Jim O'Brien 36-46 36-46 " +
    "32-50;2011 Jim O'Brien 17-27, Frank Vogel 20-18;2012 Frank Vogel 42-24 49-32 56-26 38-44 45-37;2017 Nate McMillan 42-40 48-34 48-34 45-28;2021 Nate Bjorkgren 34-38;2022 " +
    "Rick Carlisle 25-57 35-47 47-35 50-32 19-63",
  INJ: "1949 Bruce Hale 4-13, Burl Friddle 14-29;1950",
  INO: "1950 Cliff Barker 39-25;1951 Cliff Barker 24-32, Wah Wah Jones 7-5;1952 Herm Schaefer 34-32 28-43;1954",
  LAC: "1971 Dolph Schayes 22-60;1972 Dolph Schayes 0-1, Johnny McCarthy 22-59;1973 Jack Ramsay 21-61 42-40 49-33 46-36;1977 Tates Locke 16-30, Bob MacKinnon 3-4, Joe Mullaney " +
    "11-18;1978 Cotton Fitzsimmons 27-55;1979 Gene Shue 43-39 35-47;1981 Paul Silas 36-46 17-65 25-57;1984 Jim Lynam 30-52;1985 Jim Lynam 22-39, Don Chaney 9-12;1986 Don " +
    "Chaney 32-50 12-70;1988 Gene Shue 17-65;1989 Gene Shue 10-28, Don Casey 11-33;1990 Don Casey 30-52;1991 Mike Schuler 31-51;1992 Mike Schuler 21-24, Mack Calvin 1-1, " +
    "Larry Brown 23-12;1993 Larry Brown 41-41;1994 Bob Weiss 27-55;1995 Bill Fitch 17-65 29-53 36-46 17-65;1999 Chris Ford 9-41;2000 Chris Ford 11-34, Jim Todd 4-33;2001 " +
    "Alvin Gentry 31-51 39-43;2003 Alvin Gentry 19-39, Dennis Johnson 8-16;2004 Mike Dunleavy 28-54 37-45 47-35 40-42 23-59 19-63;2010 Mike Dunleavy 21-28, Kim Hughes " +
    "8-25;2011 Vinny Del Negro 32-50 40-26 56-26;2014 Doc Rivers 57-25 56-26 53-29 51-31 42-40 48-34 49-23;2021 Tyronn Lue 47-25 42-40 44-38 51-31 50-32 42-40",
  LAL: "1949 John Kundla 44-16* 51-17* 44-24 40-26* 48-22* 46-26* 40-32 33-39 34-38;1958 George Mikan 9-30, John Kundla 10-23;1959 John Kundla 33-39;1960 John Castellani 11-25, " +
    "Jim Pollard 14-25;1961 Fred Schaus 36-43 54-26 53-27 42-38 49-31 45-35 36-45;1968 Butch van Breda Kolff 52-30 55-27;1970 Joe Mullaney 46-36 48-34;1972 Bill Sharman " +
    "69-13*+ 60-22 47-35 30-52 40-42;1977 Jerry West 53-29 45-37 47-35;1980 Jack McKinney 10-4, Paul Westhead 50-18*;1981 Paul Westhead 54-28;1982 Paul Westhead 7-4, Pat " +
    "Riley 50-21*;1983 Pat Riley 58-24 54-28 62-20* 62-20 65-17* 62-20* 57-25 63-19+;1991 Mike Dunleavy 58-24 43-39;1993 Randy Pfund 39-43;1994 Randy Pfund 27-37, Bill Bertka " +
    "1-1, Magic Johnson 5-11;1995 Del Harris 48-34+ 53-29 56-26 61-21;1999 Del Harris 6-6, Bill Bertka 1-0, Kurt Rambis 24-13;2000 Phil Jackson 67-15* 56-26* 58-24* 50-32 " +
    "56-26;2005 Rudy Tomjanovich 24-19, Frank Hamblen 10-29;2006 Phil Jackson 45-37 42-40 57-25 65-17* 57-25* 57-25;2012 Mike Brown 41-25;2013 Mike Brown 1-4, Bernie " +
    "Bickerstaff 4-1, Mike D'Antoni 40-32;2014 Mike D'Antoni 27-55;2015 Byron Scott 21-61 17-65;2017 Luke Walton 26-56 35-47 37-45;2020 Frank Vogel 52-19* 42-30 33-49;2023 " +
    "Darvin Ham 43-39 47-35;2025 JJ Redick 50-32 53-29",
  MEM: "1996 Brian Winters 15-67;1997 Brian Winters 8-35, Stu Jackson 6-33;1998 Brian Hill 19-63 8-42;2000 Brian Hill 4-18, Lionel Hollins 18-42;2001 Sidney Lowe 23-59 " +
    "23-59;2003 Sidney Lowe 0-8, Hubie Brown 28-46;2004 Hubie Brown 50-32+;2005 Hubie Brown 5-7, Lionel Hollins 0-4, Mike Fratello 40-26;2006 Mike Fratello 49-33;2007 Mike " +
    "Fratello 6-24, Tony Barone 16-36;2008 Marc Iavaroni 22-60;2009 Marc Iavaroni 11-30, Johnny Davis 0-2, Lionel Hollins 13-26;2010 Lionel Hollins 40-42 46-36 41-25 " +
    "56-26;2014 Dave Joerger 50-32 55-27 42-40;2017 David Fizdale 43-39;2018 David Fizdale 7-12, J.B. Bickerstaff 15-48;2019 J.B. Bickerstaff 33-49;2020 Taylor Jenkins 34-39 " +
    "38-34 56-26 51-31 27-55;2025 Taylor Jenkins 44-29, Tuomas Iisalo 4-5;2026 Tuomas Iisalo 25-57",
  MIA: "1989 Ron Rothstein 15-67 18-64 24-58;1992 Kevin Loughery 38-44 36-46 42-40;1995 Kevin Loughery 17-29, Alvin Gentry 15-21;1996 Pat Riley 42-40 61-21+ 55-27 33-17 52-30 " +
    "50-32 36-46 25-57;2004 Stan Van Gundy 42-40 59-23;2006 Stan Van Gundy 11-10, Pat Riley 41-20*;2007 Pat Riley 44-38 15-67;2009 Erik Spoelstra 43-39 47-35 58-24 46-20* " +
    "66-16* 54-28 37-45 48-34 41-41 44-38 39-43 44-29 40-32 53-29 44-38 46-36 37-45 43-39",
  MIL: "1969 Larry Costello 27-55 56-26 66-16* 63-19 60-22 59-23 38-44 38-44;1977 Larry Costello 3-15, Don Nelson 27-37;1978 Don Nelson 44-38 38-44 49-33 60-22 55-27 51-31+ " +
    "50-32 59-23+ 57-25 50-32;1988 Del Harris 42-40 49-33 44-38 48-34;1992 Del Harris 8-9, Frank Hamblen 23-42;1993 Mike Dunleavy 28-54 20-62 34-48 25-57;1997 Chris Ford " +
    "33-49 36-46;1999 George Karl 28-22 42-40 52-30 41-41 42-40;2004 Terry Porter 41-41 30-52;2006 Terry Stotts 40-42;2007 Terry Stotts 23-41, Larry Krystkowiak 5-13;2008 " +
    "Larry Krystkowiak 26-56;2009 Scott Skiles 34-48 46-36 35-47 31-35;2013 Scott Skiles 16-16, Jim Boylan 22-28;2014 Larry Drew 15-67;2015 Jason Kidd 41-41 33-49 42-40;2018 " +
    "Jason Kidd 23-22, Joe Prunty 21-16;2019 Mike Budenholzer 60-22+ 56-17 46-26* 51-31 58-24;2024 Adrian Griffin 30-13, Joe Prunty 2-1, Doc Rivers 17-19;2025 Doc Rivers " +
    "48-34 32-50",
  MIN: "1990 Bill Musselman 22-60 29-53;1992 Jimmy Rodgers 15-67;1993 Jimmy Rodgers 6-23, Sidney Lowe 13-40;1994 Sidney Lowe 20-62;1995 Bill Blair 21-61;1996 Bill Blair 6-14, " +
    "Flip Saunders 20-42;1997 Flip Saunders 40-42 45-37 25-25 50-32 47-35 50-32 51-31 58-24;2005 Flip Saunders 25-26, Kevin McHale 19-12;2006 Dwane Casey 33-49;2007 Dwane " +
    "Casey 20-20, Randy Wittman 12-30;2008 Randy Wittman 22-60;2009 Randy Wittman 4-15, Kevin McHale 20-43;2010 Kurt Rambis 15-67 17-65;2012 Rick Adelman 26-40 31-51 " +
    "40-42;2015 Flip Saunders 16-66;2016 Sam Mitchell 29-53;2017 Tom Thibodeau 31-51 47-35;2019 Tom Thibodeau 19-21, Ryan Saunders 17-25;2020 Ryan Saunders 19-45;2021 Ryan " +
    "Saunders 7-24, Chris Finch 16-25;2022 Chris Finch 46-36 42-40 56-26 49-33 49-33",
  NOP: "2003 Paul Silas 47-35;2004 Tim Floyd 41-41;2005 Byron Scott 18-64 38-44 39-43 56-26+ 49-33;2010 Byron Scott 3-6, Jeff Bower 34-39;2011 Monty Williams 46-36 21-45 27-55 " +
    "34-48 45-37;2016 Alvin Gentry 30-52 34-48 48-34 33-49 30-42;2021 Stan Van Gundy 31-41;2022 Willie Green 36-46 42-40 49-33 21-61;2026 Willie Green 2-10, James Borrego " +
    "24-46",
  NYK: "1947 Neil Cohalan 33-27;1948 Joe Lapchick 26-22 32-28 40-28 36-30 37-29 47-23 44-28 38-34;1956 Joe Lapchick 26-25, Vince Boryla 9-12;1957 Vince Boryla 36-36 35-37;1959 " +
    "Andrew Levane 40-32;1960 Andrew Levane 8-19, Carl Braun 19-29;1961 Carl Braun 21-58;1962 Eddie Donovan 29-51 21-59 22-58;1965 Eddie Donovan 12-26, Harry Gallatin " +
    "19-23;1966 Harry Gallatin 6-15, Dick McGuire 24-35;1967 Dick McGuire 36-45;1968 Dick McGuire 15-23, Red Holzman 28-16;1969 Red Holzman 54-28 60-22*+ 52-30 48-34 57-25* " +
    "49-33 40-42 38-44 40-42;1978 Willis Reed 43-39;1979 Willis Reed 6-8, Red Holzman 25-43;1980 Red Holzman 39-43 50-32 33-49;1983 Hubie Brown 44-38 47-35 24-58 23-59;1987 " +
    "Hubie Brown 4-12, Bob Hill 20-46;1988 Rick Pitino 38-44 52-30;1990 Stu Jackson 45-37;1991 Stu Jackson 7-8, John MacLeod 32-35;1992 Pat Riley 51-31 60-22+ 57-25 " +
    "55-27;1996 Don Nelson 34-25, Jeff Van Gundy 13-10;1997 Jeff Van Gundy 57-25 43-39 27-23 50-32 48-34;2002 Jeff Van Gundy 10-9, Don Chaney 20-43;2003 Don Chaney 37-45;2004 " +
    "Don Chaney 15-24, Herb Williams 1-0, Lenny Wilkens 23-19;2005 Lenny Wilkens 17-22, Herb Williams 16-27;2006 Larry Brown 23-59;2007 Isiah Thomas 33-49 23-59;2009 Mike " +
    "D'Antoni 32-50 29-53 42-40;2012 Mike D'Antoni 18-24, Mike Woodson 18-6;2013 Mike Woodson 54-28 37-45;2015 Derek Fisher 17-65;2016 Derek Fisher 23-31, Kurt Rambis " +
    "9-19;2017 Jeff Hornacek 31-51 29-53;2019 David Fizdale 17-65;2020 David Fizdale 4-18, Mike Miller 17-27;2021 Tom Thibodeau 41-31+ 37-45 47-35 50-32 51-31;2026 Mike Brown " +
    "53-29*",
  OKC: "1968 Al Bianchi 23-59 30-52;1970 Lenny Wilkens 36-46 38-44 47-35;1973 Tom Nissalke 13-32, Bucky Buckwalter 13-24;1974 Bill Russell 36-46 43-39 43-39 40-42;1978 Bob " +
    "Hopkins 5-17, Lenny Wilkens 42-18;1979 Lenny Wilkens 52-30* 56-26 34-48 52-30 48-34 42-40 31-51;1986 Bernie Bickerstaff 31-51 39-43 44-38 47-35 41-41;1991 K.C. Jones " +
    "41-41;1992 K.C. Jones 18-18, Bob Kloppenburg 2-2, George Karl 27-15;1993 George Karl 55-27 63-19 57-25 64-18 57-25 61-21;1999 Paul Westphal 25-25 45-37;2001 Paul " +
    "Westphal 6-9, Nate McMillan 38-29;2002 Nate McMillan 45-37 40-42 37-45 52-30;2006 Bob Weiss 13-17, Bob Hill 22-30;2007 Bob Hill 31-51;2008 P.J. Carlesimo 20-62;2009 P.J. " +
    "Carlesimo 1-12, Scott Brooks 22-47;2010 Scott Brooks 50-32+ 55-27 47-19 60-22 59-23 45-37;2016 Billy Donovan 55-27 47-35 48-34 49-33 44-28;2021 Mark Daigneault 22-50 " +
    "24-58 40-42 57-25+ 68-14* 64-18",
  ORL: "1990 Matt Guokas 18-64 31-51 21-61 41-41;1994 Brian Hill 50-32 57-25 60-22;1997 Brian Hill 24-25, Richie Adubato 21-12;1998 Chuck Daly 41-41 33-17;2000 Doc Rivers 41-41+ " +
    "43-39 44-38 42-40;2004 Doc Rivers 1-10, Johnny Davis 20-51;2005 Johnny Davis 31-33, Chris Jent 5-13;2006 Brian Hill 36-46 40-42;2008 Stan Van Gundy 52-30 59-23 59-23 " +
    "52-30 37-29;2013 Jacque Vaughn 20-62 23-59;2015 Jacque Vaughn 15-37, James Borrego 10-20;2016 Scott Skiles 35-47;2017 Frank Vogel 29-53 25-57;2019 Steve Clifford 42-40 " +
    "33-40 21-51;2022 Jamahl Mosley 22-60 34-48 47-35 41-41 45-37",
  PHI: "1950 Al Cervi 51-13 32-34 40-26 47-24 42-30 43-29* 35-37;1957 Al Cervi 4-8, Paul Seymour 34-26;1958 Paul Seymour 41-31 35-37 45-30;1961 Alex Hannum 38-41 41-39 " +
    "48-32;1964 Dolph Schayes 34-46 40-40 55-25+;1967 Alex Hannum 68-13* 62-20;1969 Jack Ramsay 55-27 42-40 47-35 30-52;1973 Roy Rubin 4-47, Kevin Loughery 5-26;1974 Gene " +
    "Shue 25-57 34-48 46-36 50-32;1978 Gene Shue 2-4, Billy Cunningham 53-23;1979 Billy Cunningham 47-35 59-23 62-20 58-24 65-17* 52-30 58-24;1986 Matt Guokas 54-28 " +
    "45-37;1988 Matt Guokas 20-23, Jim Lynam 16-23;1989 Jim Lynam 46-36 53-29 44-38 35-47;1993 Doug Moe 19-37, Fred Carter 7-19;1994 Fred Carter 25-57;1995 John Lucas II " +
    "24-58 18-64;1997 Johnny Davis 22-60;1998 Larry Brown 31-51 28-22 49-33 56-26+ 43-39 48-34;2004 Randy Ayers 21-31, Chris Ford 12-18;2005 Jim O'Brien 43-39;2006 Maurice " +
    "Cheeks 38-44 35-47 40-42;2009 Maurice Cheeks 9-14, Tony DiLeo 32-27;2010 Eddie Jordan 27-55;2011 Doug Collins 41-41 35-31 34-48;2014 Brett Brown 19-63 18-64 10-72 28-54 " +
    "52-30 51-31 43-30;2021 Doc Rivers 49-23 51-31 54-28;2024 Nick Nurse 47-35 24-58 45-37",
  PHO: "1969 Johnny Kerr 16-66;1970 Johnny Kerr 15-23, Jerry Colangelo 24-20;1971 Cotton Fitzsimmons 48-34 49-33;1973 Butch van Breda Kolff 3-4, Jerry Colangelo 35-40;1974 John " +
    "MacLeod 30-52 32-50 42-40 34-48 49-33 50-32 55-27 57-25 46-36 53-29 41-41 36-46 32-50;1987 John MacLeod 22-34, Dick Van Arsdale 14-12;1988 John Wetzel 28-54;1989 Cotton " +
    "Fitzsimmons 55-27+ 54-28 55-27 53-29;1993 Paul Westphal 62-20 56-26 59-23;1996 Paul Westphal 14-19, Cotton Fitzsimmons 27-22;1997 Cotton Fitzsimmons 0-8, Danny Ainge " +
    "40-34;1998 Danny Ainge 56-26 27-23;2000 Danny Ainge 13-7, Scott Skiles 40-22;2001 Scott Skiles 51-31;2002 Scott Skiles 25-26, Frank Johnson 11-20;2003 Frank Johnson " +
    "44-38;2004 Frank Johnson 8-13, Mike D'Antoni 21-40;2005 Mike D'Antoni 62-20+ 54-28 61-21 55-27;2009 Terry Porter 28-23, Alvin Gentry 18-13;2010 Alvin Gentry 54-28 40-42 " +
    "33-33;2013 Alvin Gentry 13-28, Lindsey Hunter 12-29;2014 Jeff Hornacek 48-34 39-43;2016 Jeff Hornacek 14-35, Earl Watson 9-24;2017 Earl Watson 24-58;2018 Earl Watson " +
    "0-3, Jay Triano 21-58;2019 Igor Kokoškov 19-63;2020 Monty Williams 34-39 51-21 64-18+ 45-37;2024 Frank Vogel 49-33;2025 Mike Budenholzer 36-46;2026 Jordan Ott 45-37",
  PIT: "1947 Paul Birch 15-45;1948",
  POR: "1971 Rolland Todd 29-53;1972 Rolland Todd 12-44, Stu Inman 6-20;1973 Jack McCloskey 21-61 27-55;1975 Lenny Wilkens 38-44 37-45;1977 Jack Ramsay 49-33* 58-24 45-37 38-44 " +
    "45-37 42-40 46-36 48-34 42-40 40-42;1987 Mike Schuler 49-33+ 53-29;1989 Mike Schuler 25-22, Rick Adelman 14-21;1990 Rick Adelman 59-23 63-19 57-25 51-31 47-35;1995 P.J. " +
    "Carlesimo 44-38 44-38 49-33;1998 Mike Dunleavy 46-36 35-15+ 59-23 50-32;2002 Maurice Cheeks 49-33 50-32 41-41;2005 Maurice Cheeks 22-33, Kevin Pritchard 5-22;2006 Nate " +
    "McMillan 21-61 32-50 41-41 54-28 50-32 48-34;2012 Nate McMillan 20-23, Kaleb Canales 8-15;2013 Terry Stotts 33-49 54-28 51-31 44-38 41-41 49-33 53-29 35-39 42-30;2022 " +
    "Chauncey Billups 27-55 33-49 21-61 36-46;2026 Chauncey Billups 0-1, Tiago Splitter 42-39",
  PRO: "1947 Robert Morris 28-32;1948 Albert Soar 2-17, Nat Hickey 4-25;1949 Ken Loeffler 12-48;1950",
  SAC: "1949 Les Harrison 45-15 51-17 41-27* 41-25 44-26 44-28 29-43;1956 Bobby Wanzer 31-41 31-41 33-39;1959 Bobby Wanzer 3-15, Tom Marshall 16-38;1960 Tom Marshall 19-56;1961 " +
    "Charles Wolf 33-46 43-37 42-38;1964 Jack McMahon 55-25 48-32 45-35 39-42;1968 Ed Jucker 39-43 41-41;1970 Bob Cousy 36-46 33-49 30-52 36-46;1974 Bob Cousy 6-14, Draff " +
    "Young 0-4, Phil Johnson 27-31;1975 Phil Johnson 44-38+ 31-51 40-42;1978 Phil Johnson 13-24, Larry Staverman 18-27;1979 Cotton Fitzsimmons 48-34+ 47-35 40-42 30-52 45-37 " +
    "38-44;1985 Jack McKinney 1-8, Phil Johnson 30-43;1986 Phil Johnson 37-45;1987 Phil Johnson 14-32, Jerry Reynolds 15-21;1988 Bill Russell 17-41, Jerry Reynolds 7-17;1989 " +
    "Jerry Reynolds 27-55;1990 Jerry Reynolds 7-21, Dick Motta 16-38;1991 Dick Motta 25-57;1992 Dick Motta 7-18, Rex Hughes 22-35;1993 Garry St. Jean 25-57 28-54 39-43 " +
    "39-43;1997 Garry St. Jean 28-39, Eddie Jordan 6-9;1998 Eddie Jordan 27-55;1999 Rick Adelman 27-23 44-38 55-27 61-21 59-23 55-27 50-32 44-38;2007 Eric Musselman " +
    "33-49;2008 Reggie Theus 38-44;2009 Reggie Theus 6-18, Kenny Natt 11-47;2010 Paul Westphal 25-57 24-58;2012 Paul Westphal 2-5, Keith Smart 20-39;2013 Keith Smart " +
    "28-54;2014 Michael Malone 28-54;2015 Michael Malone 11-13, Tyrone Corbin 7-21, George Karl 11-19;2016 George Karl 33-49;2017 Dave Joerger 32-50 27-55 39-43;2020 Luke " +
    "Walton 31-41 31-41;2022 Luke Walton 6-11, Alvin Gentry 24-41;2023 Mike Brown 48-34+ 46-36;2025 Mike Brown 13-18, Doug Christie 27-24;2026 Doug Christie 22-60",
  SAS: "1977 Doug Moe 44-38 52-30 48-34;1980 Doug Moe 33-33, Bob Bass 8-8;1981 Stan Albeck 52-30 48-34 53-29;1984 Morris McHone 11-20, Bob Bass 26-25;1985 Cotton Fitzsimmons " +
    "41-41 35-47;1987 Bob Weiss 28-54 31-51;1989 Larry Brown 21-61 56-26 55-27;1992 Larry Brown 21-17, Bob Bass 26-18;1993 Jerry Tarkanian 9-11, Rex Hughes 1-0, John Lucas II " +
    "39-22;1994 John Lucas II 55-27;1995 Bob Hill 62-20 59-23;1997 Bob Hill 3-15, Gregg Popovich 17-47;1998 Gregg Popovich 56-26 37-13* 53-29 58-24 58-24 60-22*+ 57-25 59-23* " +
    "63-19 58-24* 56-26 54-28 50-32 61-21 50-16+ 58-24 62-20*+ 55-27 67-15 61-21 47-35 48-34 32-39 33-39 34-48 22-60 22-60;2025 Gregg Popovich 2-3, Mitch Johnson 32-45;2026 " +
    "Mitch Johnson 62-20",
  SHE: "1950 Ken Suesens 22-40;1951",
  STB: "1947 Ken Loeffler 38-23 29-19;1949 Grady Lewis 29-31 26-42;1951",
  TOR: "1996 Brendan Malone 21-61;1997 Darrell Walker 30-52;1998 Darrell Walker 11-38, Butch Carter 5-28;1999 Butch Carter 23-27 45-37;2001 Lenny Wilkens 47-35 42-40 24-58;2004 " +
    "Kevin O'Neill 33-49;2005 Sam Mitchell 33-49 27-55 47-35+ 41-41;2009 Sam Mitchell 8-9, Jay Triano 25-40;2010 Jay Triano 40-42 22-60;2012 Dwane Casey 23-43 34-48 48-34 " +
    "49-33 56-26 51-31 59-23+;2019 Nick Nurse 58-24* 53-19+ 27-45 48-34 41-41;2024 Darko Rajaković 25-57 30-52 46-36",
  TRH: "1947 Ed Sadowski 3-9, Lew Hayman 0-1, Dick Fitzgerald 2-1, Robert Rolfe 17-27;1948",
  UTA: "1975 Scotty Robertson 1-14, Elgin Baylor 0-1, Butch van Breda Kolff 22-44;1976 Butch van Breda Kolff 38-44;1977 Butch van Breda Kolff 14-12, Elgin Baylor 21-35;1978 " +
    "Elgin Baylor 39-43 26-56;1980 Tom Nissalke 24-58 28-54;1982 Tom Nissalke 8-12, Frank Layden 17-45;1983 Frank Layden 30-52 45-37+ 41-41 42-40 44-38 47-35;1989 Frank " +
    "Layden 11-6, Jerry Sloan 40-25;1990 Jerry Sloan 55-27 54-28 55-27 47-35 53-29 60-22 55-27 64-18 62-20 37-13 55-27 53-29 44-38 47-35 42-40 26-56 41-41 51-31 54-28 48-34 " +
    "53-29;2011 Jerry Sloan 31-23, Tyrone Corbin 8-20;2012 Tyrone Corbin 36-30 43-39 25-57;2015 Quin Snyder 38-44 40-42 51-31 48-34 50-32 44-28 52-20 49-33;2023 Will Hardy " +
    "37-45 31-51 17-65 22-60",
  WAS: "1962 Jim Pollard 18-62;1963 Jack McMahon 12-26, Bobby Leonard 13-29;1964 Bobby Leonard 31-49;1965 Buddy Jeannette 37-43;1966 Paul Seymour 38-42;1967 Mike Farmer 1-8, " +
    "Buddy Jeannette 3-13, Gene Shue 16-40;1968 Gene Shue 36-46 57-25+ 50-32 42-40 38-44 52-30;1974 K.C. Jones 47-35 60-22 48-34;1977 Dick Motta 48-34 44-38* 54-28 39-43;1981 " +
    "Gene Shue 39-43 43-39+ 42-40 35-47 40-42;1986 Gene Shue 32-37, Kevin Loughery 7-6;1987 Kevin Loughery 42-40;1988 Kevin Loughery 8-19, Wes Unseld 30-25;1989 Wes Unseld " +
    "40-42 31-51 30-52 25-57 22-60 24-58;1995 Jim Lynam 21-61 39-43;1997 Jim Lynam 22-24, Bob Staak 0-1, Bernie Bickerstaff 22-13;1998 Bernie Bickerstaff 42-40;1999 Bernie " +
    "Bickerstaff 13-19, Jim Brovelli 5-13;2000 Gar Heard 14-30, Darrell Walker 15-23;2001 Leonard Hamilton 19-63;2002 Doug Collins 37-45 37-45;2004 Eddie Jordan 25-57 45-37 " +
    "42-40 41-41 43-39;2009 Eddie Jordan 1-10, Ed Tapscott 18-53;2010 Flip Saunders 26-56 23-59;2012 Flip Saunders 2-15, Randy Wittman 18-31;2013 Randy Wittman 29-53 44-38 " +
    "46-36 41-41;2017 Scott Brooks 49-33 43-39 32-50 25-47 34-38;2022 Wes Unseld Jr. 35-47 35-47;2024 Wes Unseld Jr. 7-36, Brian Keefe 8-31;2025 Brian Keefe 18-64 17-65",
  WAT: "1950 Charley Shipp 8-27, Jack Smiley 11-16;1951",
  WSC: "1947 Red Auerbach 49-11 28-20 38-22;1950 Bob Feerick 32-36;1951 Bones McKinney 10-25;1952",
};
