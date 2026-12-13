// Club directory, 2026 final tables, honours, and non-MLS clubs used in cups.
window.LEAGUE_DATA = (function () {
  const teams = [
    // abbr, region, name, conf, stadium, coach, primary, secondary
    ['ATL','Atlanta','Atlanta United','E','Mercedes-Benz Stadium','Gerardo Martino','#80000a','#a19060'],
    ['CLT','Charlotte','Charlotte FC','E','Bank of America Stadium','Dean Smith','#1a85c8','#0f1923'],
    ['CHI','Chicago','Chicago Fire FC','E','Soldier Field','Gregg Berhalter','#7ccdef','#ff0000'],
    ['CIN','Cincinnati','FC Cincinnati','E','TQL Stadium','Pat Noonan','#003087','#fe5000'],
    ['CLB','Columbus','Columbus Crew','E','ScottsMiracle-Gro Field','Laurent Courtois (interim)','#fedd00','#1c1c1c'],
    ['DC','Washington','D.C. United','E','Audi Field','Vacant','#1c1c1c','#ef3e42'],
    ['MIA','Miami','Inter Miami CF','E','Nu Stadium','Kily González','#f7b5cd','#231f20'],
    ['MTL','Montréal','CF Montréal','E','Stade Saputo','Philippe Eullaffroy (interim)','#0033a1','#1c1c1c'],
    ['NSH','Nashville','Nashville SC','E','Geodis Park','B.J. Callaghan','#ece83a','#1f1646'],
    ['NE','New England','New England Revolution','E','Gillette Stadium','Marko Mitrović','#0a2240','#ce0e2d'],
    ['NYC','New York','New York City FC','E','Etihad Park','Pascal Jansen','#6cace4','#041e42'],
    ['NYRB','New York','New York Red Bulls','E','Sports Illustrated Stadium','Michael Bradley','#ed1e36','#23326a'],
    ['ORL','Orlando','Orlando City SC','E','Inter&Co Stadium','Martín Perelman (interim)','#633492','#fde192'],
    ['PHI','Philadelphia','Philadelphia Union','E','Subaru Park','Ryan Richter (interim)','#071b2c','#b19b69'],
    ['TOR','Toronto','Toronto FC','E','BMO Field','Vacant','#b81137','#455560'],
    ['AUS','Austin','Austin FC','W','Q2 Stadium','Jim Curtin','#00b140','#1c1c1c'],
    ['COL','Colorado','Colorado Rapids','W',"Dick's Sporting Goods Park",'Matt Wells','#960a2c','#9cc2ea'],
    ['DAL','Dallas','FC Dallas','W','Toyota Stadium','Eric Quill','#e81f3e','#2a4076'],
    ['HOU','Houston','Houston Dynamo FC','W','Shell Energy Stadium','Ben Olsen','#ff6b00','#101820'],
    ['SKC','Kansas City','Sporting Kansas City','W',"Children's Mercy Park",'Vacant','#a7c6ed','#0c2340'],
    ['LAG','Los Angeles','LA Galaxy','W','Dignity Health Sports Park','Greg Vanney','#00245d','#ffd200'],
    ['LAFC','Los Angeles','Los Angeles FC','W','BMO Stadium','Marc Dos Santos','#1c1c1c','#c39e6d'],
    ['MIN','Minnesota','Minnesota United FC','W','Allianz Field','Cameron Knowles','#8cd2f4','#231f20'],
    ['POR','Portland','Portland Timbers','W','Providence Park','Martí Cifuentes','#00482b','#d69a00'],
    ['RSL','Salt Lake','Real Salt Lake','W','America First Field','Pablo Mastroeni','#b30838','#013a81'],
    ['SD','San Diego','San Diego FC','W','Snapdragon Stadium','Mikey Varas','#0b0b0b','#697a7c'],
    ['SJ','San Jose','San Jose Earthquakes','W','PayPal Park','Bruce Arena','#0067b1','#1c1c1c'],
    ['SEA','Seattle','Seattle Sounders FC','W','Lumen Field','Brian Schmetzer','#5d9741','#236192'],
    ['STL','St. Louis','St. Louis CITY SC','W','Energizer Park','Yoann Damet','#ec1458','#001544'],
    ['VAN','Vancouver','Vancouver Whitecaps FC','W','BC Place','Jesper Sørensen','#00245e','#9dc2ea']
  ].map(r => ({ abbr: r[0], region: r[1], name: r[2], conf: r[3], stadium: r[4], coach: r[5], c1: r[6], c2: r[7],
                canadian: ['TOR','MTL','VAN'].includes(r[0]) }));

  // Final 2026 regular season: abbr, W, D, L, GF, GA (34 games each)
  const table2026 = {
    E: [['NSH',23,8,3,71,25],['MIA',16,12,6,80,59],['NE',18,4,12,55,47],['CHI',16,7,11,64,54],['CLT',15,9,10,66,51],
        ['PHI',14,8,12,66,52],['CLB',14,5,15,59,52],['ORL',13,7,14,63,78],['CIN',12,10,12,67,75],['NYRB',12,6,16,48,62],
        ['NYC',10,12,12,49,45],['TOR',9,12,13,52,67],['ATL',9,6,19,43,60],['DC',7,12,15,39,61],['MTL',6,8,20,37,69]],
    W: [['VAN',19,7,8,74,34],['DAL',16,10,8,62,51],['STL',15,9,10,59,48],['SJ',14,10,10,57,51],['HOU',14,9,11,43,43],
        ['LAFC',12,11,11,52,40],['POR',13,7,14,62,61],['SEA',12,10,12,44,46],['RSL',13,6,15,53,52],['MIN',11,11,12,56,58],
        ['LAG',11,11,12,50,57],['COL',12,7,15,47,50],['SD',9,11,14,57,63],['AUS',8,10,16,42,65],['SKC',7,5,22,40,81]]
  };

  // Honours before the save starts. Club names as they were at the time.
  const honours = {
    mlsCup: [[1996,'D.C. United'],[1997,'D.C. United'],[1998,'Chicago Fire'],[1999,'D.C. United'],[2000,'Kansas City Wizards'],
      [2001,'San Jose Earthquakes'],[2002,'LA Galaxy'],[2003,'San Jose Earthquakes'],[2004,'D.C. United'],[2005,'LA Galaxy'],
      [2006,'Houston Dynamo'],[2007,'Houston Dynamo'],[2008,'Columbus Crew'],[2009,'Real Salt Lake'],[2010,'Colorado Rapids'],
      [2011,'LA Galaxy'],[2012,'LA Galaxy'],[2013,'Sporting Kansas City'],[2014,'LA Galaxy'],[2015,'Portland Timbers'],
      [2016,'Seattle Sounders FC'],[2017,'Toronto FC'],[2018,'Atlanta United'],[2019,'Seattle Sounders FC'],[2020,'Columbus Crew'],
      [2021,'New York City FC'],[2022,'Los Angeles FC'],[2023,'Columbus Crew'],[2024,'LA Galaxy'],[2025,'Inter Miami CF']],
    shield: [[1996,'Tampa Bay Mutiny'],[1997,'D.C. United'],[1998,'LA Galaxy'],[1999,'D.C. United'],[2000,'Kansas City Wizards'],
      [2001,'Miami Fusion'],[2002,'LA Galaxy'],[2003,'Chicago Fire'],[2004,'Columbus Crew'],[2005,'San Jose Earthquakes'],
      [2006,'D.C. United'],[2007,'D.C. United'],[2008,'Columbus Crew'],[2009,'Columbus Crew'],[2010,'LA Galaxy'],
      [2011,'LA Galaxy'],[2012,'San Jose Earthquakes'],[2013,'New York Red Bulls'],[2014,'Seattle Sounders FC'],[2015,'New York Red Bulls'],
      [2016,'FC Dallas'],[2017,'Toronto FC'],[2018,'New York Red Bulls'],[2019,'Los Angeles FC'],[2020,'Philadelphia Union'],
      [2021,'New England Revolution'],[2022,'Los Angeles FC'],[2023,'FC Cincinnati'],[2024,'Inter Miami CF'],[2025,'Philadelphia Union'],
      [2026,'Nashville SC']],
    usoc: [[2022,'Orlando City SC'],[2023,'Houston Dynamo FC'],[2024,'Los Angeles FC'],[2025,'Nashville SC'],[2026,'St. Louis CITY SC']],
    leaguesCup: [[2023,'Inter Miami CF'],[2024,'Columbus Crew'],[2025,'Seattle Sounders FC'],[2026,'Deportivo Toluca']],
    canChamp: [[2022,'Vancouver Whitecaps FC'],[2023,'Vancouver Whitecaps FC'],[2024,'Vancouver Whitecaps FC'],[2025,'Vancouver Whitecaps FC'],[2026,'Forge FC']]
  };

  // Non-MLS clubs: name, short, strength (team-level rating), country
  const ligaMX = [
    ['Club América','AME',73],['Guadalajara','GDL',69],['Cruz Azul','CAZ',72],['UNAM Pumas','PUM',68],['Tigres UANL','TIG',74],
    ['CF Monterrey','MTY',74],['Deportivo Toluca','TOL',75],['Club León','LEO',69],['CF Pachuca','PAC',69],['Santos Laguna','SAN',64],
    ['Atlas','ATS',65],['Club Puebla','PUE',62],['Querétaro','QRO',62],['Club Necaxa','NEC',64],['Club Tijuana','TIJ',66],
    ['FC Juárez','JUA',65],['Mazatlán FC','MAZ',61],['Atlético San Luis','ASL',65]
  ];
  const cpl = [['Cavalry FC','CAV',60],['Forge FC','FOR',60],['Pacific FC','PFC',57],['Atlético Ottawa','OTT',59],
    ['HFX Wanderers','HFX',56],['Vancouver FC','VFC',55],['Inter Toronto FC','ITO',56],['FC Supra du Québec','SUP',54]];
  const usl = [['Louisville City FC','LOU',61],['Sacramento Republic FC','SAC',60],['Tampa Bay Rowdies','TBR',60],
    ['Charleston Battery','CHS',59],['Colorado Springs Switchbacks','COS',58],['New Mexico United','NMU',58],
    ['Pittsburgh Riverhounds','PIT',58],['Detroit City FC','DET',58],['Orange County SC','OCSC',57],['Phoenix Rising FC','PHX',57],
    ['Indy Eleven','IND',57],['Hartford Athletic','HFD',58],['Birmingham Legion FC','BHM',57],['San Antonio FC','SA',57],
    ['El Paso Locomotive','ELP',56],['Oakland Roots','OAK',56],['Rhode Island FC','RI',57],['Brooklyn FC','BKN',55],
    ['Lexington SC','LEX',55],['Monterey Bay FC','MB',55],['Sporting Club Jacksonville','JAX',54],['Las Vegas Lights','LV',54]];
  const concacaf = [['LD Alajuelense','ALA',67],['Deportivo Saprissa','SAP',66],['CS Herediano','HER',65],['CD Olimpia','OLI',64],
    ['FC Motagua','MOT',62],['Real España','RES',61],['CSD Municipal','MUN',61],['Comunicaciones','COM',60],
    ['CA Independiente','CAI',59],['Plaza Amador','PLA',57],['Real Estelí','EST',58],['Cavalier SC','CAV2',55],
    ['Mount Pleasant FA','MPL',54],['Robinhood','ROB',53],['Portmore United','PMU',54],['CS Cartaginés','CTG',63],['CD Marathón','MAR',61]];

  return { teams, table2026, honours, ligaMX, cpl, usl, concacaf };
})();
